import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { geist, serif } from "@/lib/fonts";
import { site } from "@/lib/site";
import { ConfirmedClient } from "./confirmed-client";

export const metadata: Metadata = {
  title: `booking confirmed — ${site.identity.primary}`,
  description: "your call is on the calendar.",
  robots: { index: false, follow: false },
};

export default function BookingConfirmedPage() {
  return (
    <main className={`${geist.className} ${serif.variable} essay-page book-page`}>
      <nav className="essay-nav">
        <Link href="/" data-cuelume-hover="tick">
          ← sharath
        </Link>
        <span>confirmed</span>
      </nav>

      <Suspense fallback={null}>
        <ConfirmedClient />
      </Suspense>
    </main>
  );
}
