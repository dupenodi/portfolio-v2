import { HackerNotice } from "@/components/hacker-notice";
import { geist, serif } from "@/lib/fonts";

export default function HomePage() {
  return (
    <main className={`${geist.className} ${serif.variable}`}>
      <HackerNotice />
    </main>
  );
}
