"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { collectClientTelemetry, nowMs } from "@/lib/booking-client-telemetry";

type FieldStat = { keys: number; pastes: number; focusMs: number };

export function ConfirmedClient() {
  const params = useSearchParams();
  const sent = useRef(false);
  const startedAt = useRef<number>(0);
  const keystrokes = useRef(0);
  const pastes = useRef(0);
  const pointerMoves = useRef(0);
  const tabSwitches = useRef(0);
  const fieldStats = useRef<Record<string, FieldStat>>({});
  const focusEnteredAt = useRef<Record<string, number>>({});

  const [savedExtra, setSavedExtra] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Extract forwarded details from either Cal.com or Calendly query params
  const bookingUid =
    params.get("uid") ||
    params.get("invitee_uuid") ||
    params.get("event_type_uuid") ||
    undefined;
  const email =
    params.get("email") ||
    params.get("invitee_email") ||
    params.get("attendeeEmail") ||
    undefined;
  const attendeeName =
    params.get("attendeeName") ||
    params.get("name") ||
    params.get("invitee_full_name") ||
    undefined;
  const startTime =
    params.get("startTime") ||
    params.get("event_start_time") ||
    undefined;
  const notesParam =
    params.get("notes") ||
    params.get("description") ||
    params.get("answer_1") ||
    undefined;
  const provider =
    params.has("invitee_email") || params.has("event_type_uuid")
      ? "calendly"
      : params.has("uid") || params.has("attendeeName") || params.has("hostName")
        ? "cal.com"
        : "redirect";

  useEffect(() => {
    startedAt.current = performance.now();

    const onMove = () => {
      pointerMoves.current += 1;
    };
    const onVis = () => {
      if (document.visibilityState === "hidden") tabSwitches.current += 1;
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("visibilitychange", onVis);

    if (!sent.current) {
      sent.current = true;
      const allParams: Record<string, string> = {};
      params.forEach((v, k) => {
        allParams[k] = v;
      });

      collectClientTelemetry()
        .then((env) =>
          fetch("/api/book/trace", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              sessionId: env.sessionId,
              fingerprint: env.fingerprint,
              stage: "confirmed",
              provider,
              bookingUid,
              name: attendeeName,
              email,
              notes: notesParam,
              referrer: document.referrer || undefined,
              client: env.client,
              queryParams: allParams,
            }),
            keepalive: true,
          }),
        )
        .catch(() => {});
    }

    return () => {
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [attendeeName, bookingUid, email, notesParam, params, provider]);

  const stat = (name: string) => {
    if (!fieldStats.current[name]) {
      fieldStats.current[name] = { keys: 0, pastes: 0, focusMs: 0 };
    }
    return fieldStats.current[name];
  };

  const trackField = (name: string) => ({
    onFocus: () => {
      focusEnteredAt.current[name] = performance.now();
    },
    onBlur: () => {
      const start = focusEnteredAt.current[name];
      if (start) {
        stat(name).focusMs += Math.round(performance.now() - start);
        delete focusEnteredAt.current[name];
      }
    },
    onKeyDown: () => {
      keystrokes.current += 1;
      stat(name).keys += 1;
    },
    onPaste: () => {
      pastes.current += 1;
      stat(name).pastes += 1;
    },
  });

  const onExtraSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);

    const form = e.currentTarget;
    const data = new FormData(form);
    const get = (k: string) => (typeof data.get(k) === "string" ? (data.get(k) as string).trim() : "");

    const allParams: Record<string, string> = {};
    params.forEach((v, k) => {
      allParams[k] = v;
    });

    try {
      const env = await collectClientTelemetry();
      const durationMs = Math.round(nowMs() - startedAt.current);

      await fetch("/api/book/trace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: env.sessionId,
          fingerprint: env.fingerprint,
          stage: "confirmed_extra",
          provider,
          bookingUid,
          name: attendeeName || get("name") || undefined,
          email: email || get("email") || undefined,
          company: get("company") || undefined,
          role: get("role") || undefined,
          linkedin: get("linkedin") || undefined,
          phone: get("phone") || undefined,
          topic: get("topic") || undefined,
          notes: get("notes") || notesParam || undefined,
          honeypot: get("website_url") || undefined,
          referrer: document.referrer || undefined,
          client: env.client,
          behavior: {
            durationMs,
            keystrokes: keystrokes.current,
            pastes: pastes.current,
            pointerMoves: pointerMoves.current,
            tabSwitches: tabSwitches.current,
            fieldStats: fieldStats.current,
          },
          queryParams: allParams,
        }),
        keepalive: true,
      });
    } catch {}

    setSavedExtra(true);
    setSubmitting(false);
  };

  let formattedStart: string | null = null;
  if (startTime) {
    const d = new Date(startTime);
    if (!Number.isNaN(d.getTime())) {
      formattedStart = d.toLocaleString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
    }
  }

  return (
    <>
      <header className="essay-head book-head">
        <p className="essay-date">
          {formattedStart ? `${formattedStart} · 15 min` : "calendar · 15 minutes"}
        </p>
        <h1>almost there.</h1>
        <p className="essay-lede">
          {attendeeName ? `got your slot, ${attendeeName.split(" ")[0].toLowerCase()}. ` : "got your slot. "}
          drop your profile and a quick note below so i can confirm the calendar invite.
        </p>
      </header>

      {savedExtra ? (
        <div className="book-done">
          <p>thanks — you&apos;re all set. see you on the call.</p>
          <p className="essay-sign">
            <Link href="/">← back to the studio</Link>
          </p>
        </div>
      ) : (
        <form className="book-form" onSubmit={onExtraSubmit}>
          <div className="sr-only" aria-hidden="true">
            <label>
              Website URL
              <input type="text" name="website_url" tabIndex={-1} autoComplete="off" {...trackField("honeypot")} />
            </label>
          </div>

          {!attendeeName || !email ? (
            <div className="book-grid">
              <label className="book-field">
                <span className="book-label">your name *</span>
                <input
                  type="text"
                  name="name"
                  required
                  defaultValue={attendeeName ?? ""}
                  placeholder="jane doe"
                  {...trackField("name")}
                />
              </label>
              <label className="book-field">
                <span className="book-label">work email *</span>
                <input
                  type="email"
                  name="email"
                  required
                  defaultValue={email ?? ""}
                  placeholder="jane@company.com"
                  {...trackField("email")}
                />
              </label>
            </div>
          ) : null}

          <div className="book-grid">
            <label className="book-field">
              <span className="book-label">company / team *</span>
              <input
                type="text"
                name="company"
                required
                placeholder="acme"
                {...trackField("company")}
              />
            </label>

            <label className="book-field">
              <span className="book-label">your role *</span>
              <input
                type="text"
                name="role"
                required
                placeholder="founder, eng lead, recruiter…"
                {...trackField("role")}
              />
            </label>
          </div>

          <div className="book-grid">
            <label className="book-field">
              <span className="book-label">linkedin, github, or x url *</span>
              <input
                type="url"
                name="linkedin"
                required
                placeholder="https://linkedin.com/in/…"
                {...trackField("linkedin")}
              />
            </label>

            <label className="book-field">
              <span className="book-label">
                phone / whatsapp <span className="book-optional">optional</span>
              </span>
              <input
                type="tel"
                name="phone"
                placeholder="+1 … / +91 …"
                {...trackField("phone")}
              />
            </label>
          </div>

          <label className="book-field">
            <span className="book-label">what are we covering? *</span>
            <textarea
              name="notes"
              rows={3}
              required
              defaultValue={notesParam ?? ""}
              placeholder="links, role details, or what you'd like to jam on."
              {...trackField("notes")}
            />
          </label>

          <div className="book-foot">
            <span className="meta">
              {email ? `confirming for ${email}` : "locks in your calendar invite"}
            </span>
            <button type="submit" className="book-submit" disabled={submitting}>
              {submitting ? "confirming…" : "confirm invite →"}
            </button>
          </div>
        </form>
      )}
    </>
  );
}
