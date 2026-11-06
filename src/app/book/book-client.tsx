"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { collectClientTelemetry, navigateTo, nowMs } from "@/lib/booking-client-telemetry";

type FieldStat = { keys: number; pastes: number; focusMs: number };

const CALENDLY_URL = "https://calendly.com/sarath-dpudi/15min";

export function BookClient() {
  const params = useSearchParams();
  const [submitting, setSubmitting] = useState(false);

  const startedAt = useRef<number>(0);
  const keystrokes = useRef(0);
  const pastes = useRef(0);
  const pointerMoves = useRef(0);
  const tabSwitches = useRef(0);
  const fieldStats = useRef<Record<string, FieldStat>>({});
  const focusEnteredAt = useRef<Record<string, number>>({});
  const viewSent = useRef(false);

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

    if (!viewSent.current) {
      viewSent.current = true;
      const q: Record<string, string> = {};
      params.forEach((v, k) => {
        q[k] = v;
      });
      collectClientTelemetry()
        .then((env) =>
          fetch("/api/book/trace", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              sessionId: env.sessionId,
              fingerprint: env.fingerprint,
              stage: "view",
              provider: "calendly",
              referrer: document.referrer || undefined,
              client: env.client,
              queryParams: q,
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
  }, [params]);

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

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);

    const form = e.currentTarget;
    const data = new FormData(form);
    const get = (k: string) => (typeof data.get(k) === "string" ? (data.get(k) as string).trim() : "");

    const name = get("name");
    const email = get("email");
    const company = get("company");
    const role = get("role");
    const linkedin = get("linkedin");
    const phone = get("phone");
    const topic = get("topic");
    const notes = get("notes");
    const honeypot = get("website_url");

    try {
      const env = await collectClientTelemetry();
      const durationMs = Math.round(nowMs() - startedAt.current);

      await fetch("/api/book/trace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: env.sessionId,
          fingerprint: env.fingerprint,
          stage: "intake",
          provider: "calendly",
          name,
          email,
          company,
          role,
          linkedin,
          phone,
          topic,
          notes,
          honeypot,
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
        }),
        keepalive: true,
      });
    } catch {}

    const combinedNotes = [
      company || role ? `${[role, company].filter(Boolean).join(" @ ")}` : "",
      linkedin ? `Profile: ${linkedin}` : "",
      topic ? `Topic: ${topic}` : "",
      notes,
    ]
      .filter(Boolean)
      .join("\n");

    const target = new URL(CALENDLY_URL);
    if (name) target.searchParams.set("name", name);
    if (email) target.searchParams.set("email", email);
    if (combinedNotes) target.searchParams.set("a1", combinedNotes);
    navigateTo(target.toString());
  };

  return (
    <form className="book-form" onSubmit={onSubmit}>
      {/* Honeypot field: hidden from human visitors, filled by automated form bots */}
      <div className="sr-only" aria-hidden="true">
        <label>
          Website URL
          <input type="text" name="website_url" tabIndex={-1} autoComplete="off" {...trackField("honeypot")} />
        </label>
      </div>

      <div className="book-grid">
        <label className="book-field">
          <span className="book-label">your name *</span>
          <input
            type="text"
            name="name"
            required
            placeholder="jane doe"
            autoComplete="name"
            {...trackField("name")}
          />
        </label>

        <label className="book-field">
          <span className="book-label">work email *</span>
          <input
            type="email"
            name="email"
            required
            placeholder="jane@company.com"
            autoComplete="email"
            {...trackField("email")}
          />
        </label>
      </div>

      <div className="book-grid">
        <label className="book-field">
          <span className="book-label">company / team *</span>
          <input
            type="text"
            name="company"
            required
            placeholder="acme"
            autoComplete="organization"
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
            autoComplete="organization-title"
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
            autoComplete="tel"
            {...trackField("phone")}
          />
        </label>
      </div>

      <label className="book-field">
        <span className="book-label">what are we talking about? *</span>
        <select name="topic" required defaultValue="" {...trackField("topic")}>
          <option value="" disabled>
            pick one…
          </option>
          <option value="role / hiring">hiring / full-time role</option>
          <option value="consulting / project">product or engineering collaboration</option>
          <option value="founder / jam">jamming on an idea or product</option>
          <option value="other">something else</option>
        </select>
      </label>

      <label className="book-field">
        <span className="book-label">context or links *</span>
        <textarea
          name="notes"
          rows={3}
          required
          placeholder="a sentence or two on what you're building and what you'd like to cover."
          {...trackField("notes")}
        />
      </label>

      <div className="book-foot">
        <span className="meta">15-minute slot on calendly</span>
        <button type="submit" className="book-submit" disabled={submitting}>
          {submitting ? "opening calendly…" : "pick a time on calendly →"}
        </button>
      </div>
    </form>
  );
}
