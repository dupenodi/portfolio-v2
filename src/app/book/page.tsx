import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { geist, serif } from "@/lib/fonts";
import { site } from "@/lib/site";
import { BookClient } from "./book-client";

export const metadata: Metadata = {
  title: `book a call — ${site.identity.primary}`,
  description: "grab 15 minutes on the calendar.",
  robots: { index: false, follow: false },
};

export default function BookPage() {
  return (
    <main className={`${geist.className} ${serif.variable} essay-page book-page`}>
      <nav className="essay-nav">
        <Link href="/" data-cuelume-hover="tick">
          ← sharath
        </Link>
        <span>15 min</span>
      </nav>

      <header className="essay-head book-head">
        <p className="essay-date">calendar · 15 minutes</p>
        <h1>let&apos;s talk.</h1>
        <p className="essay-lede">
          a quick intro before picking a slot so i know who i&apos;m meeting and what to read up on beforehand.
        </p>
      </header>

      <Suspense fallback={null}>
        <BookClient />
      </Suspense>
    </main>
  );
}
