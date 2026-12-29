import { DigestPreviewCard } from "@/components/digest/digest-preview-card";
import { AppHeader } from "@/components/layout/app-header";
import { guardOnboardingOnHome } from "@/lib/preferences/server";

const notes = [
  "One story per screen — scroll through the day, not through clutter.",
  "Short summaries that give you the point in seconds.",
  "Pick up to five topics from fifteen curated desks.",
];

export const instant = false;

export default async function Home() {
  await guardOnboardingOnHome();

  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-background text-foreground">
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-8 lg:px-12">
        <AppHeader />

        <section className="grid flex-1 items-center gap-12 py-10 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-16 lg:py-16">
          <div className="max-w-xl">
            <p className="text-sm font-medium text-muted-foreground">Today&apos;s edition</p>
            <h1 className="mt-4 font-display text-5xl leading-[0.98] font-medium tracking-[-0.025em] text-balance sm:text-6xl xl:text-7xl">
              The day&apos;s news, one story at a time.
            </h1>
            <p className="mt-6 max-w-[42ch] text-base leading-relaxed text-muted-foreground sm:text-lg">
              News Digest turns the day&apos;s important stories into short, source-linked summaries
              you can read one screen at a time.
            </p>
          </div>

          <div className="flex w-full justify-center lg:justify-end">
            <DigestPreviewCard className="max-w-md" />
          </div>
        </section>

        <section className="border-t border-border pt-6 pb-8">
          <p className="text-sm font-medium text-foreground">How it reads</p>
          <ul className="mt-4 grid gap-4 sm:grid-cols-3 sm:gap-6">
            {notes.map((note) => (
              <li
                key={note}
                className="border-t border-border pt-4 text-sm leading-relaxed text-muted-foreground sm:border-t-0 sm:pt-0"
              >
                {note}
              </li>
            ))}
          </ul>
        </section>

        <footer className="flex items-center justify-between gap-4 border-t border-border pt-4 pb-2 text-sm text-muted-foreground">
          <span>News Digest</span>
          <span>Daily edition</span>
        </footer>
      </div>
    </main>
  );
}
