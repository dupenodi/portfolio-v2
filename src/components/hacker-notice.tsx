"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { collectClientTelemetry } from "@/lib/booking-client-telemetry";

export function HackerNotice() {
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;

    collectClientTelemetry()
      .then((env) =>
        fetch("/api/book/trace", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId: env.sessionId,
            fingerprint: env.fingerprint,
            stage: "view",
            provider: "homepage",
            referrer: document.referrer || undefined,
            client: env.client,
          }),
          keepalive: true,
        }),
      )
      .catch(() => {});
  }, []);

  return (
    <section
      style={{
        minHeight: "100svh",
        display: "grid",
        placeItems: "center",
        padding: "24px",
        boxSizing: "border-box",
      }}
    >
      <div style={{ display: "grid", gap: "20px", justifyItems: "center", textAlign: "center" }}>
        <h1
          style={{
            margin: 0,
            fontFamily: "var(--serif), serif",
            fontSize: "clamp(36px, 6vw, 60px)",
            fontWeight: 400,
            lineHeight: 1,
            letterSpacing: "-0.02em",
          }}
        >
          don&apos;t mess with me.
        </h1>

        <p style={{ margin: 0, fontSize: "0.95rem", color: "var(--ink-soft)" }}>
          actually want to talk?{" "}
          <Link
            href="/book"
            style={{
              color: "var(--ink)",
              textDecoration: "underline",
              textDecorationColor: "var(--ink-line)",
              textUnderlineOffset: "3px",
            }}
          >
            book 15 min →
          </Link>
        </p>
      </div>
    </section>
  );
}
