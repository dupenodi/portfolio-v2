"use client";

import { useEffect, useRef } from "react";
import { collectClientTelemetry } from "@/lib/booking-client-telemetry";

export function HackerNotice() {
  const sent = useRef(false);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    video.current?.play().catch(() => {});
  }, []);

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
        position: "fixed",
        inset: 0,
        overflow: "hidden",
        background: "var(--studio)",
      }}
    >
      <video
        ref={video}
        autoPlay
        muted
        loop
        playsInline
        src="https://media.tenor.com/UtC62ENB49YAAAPw/michael-scott-why-are-you-the-way-you-are.mp4"
        style={{
          width: "100%",
          height: "100%",
          objectFit: "contain",
          display: "block",
        }}
      />
    </section>
  );
}
