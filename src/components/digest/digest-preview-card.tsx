import { StoryRail } from "@/components/digest/story-rail";
import { cn } from "@/lib/utils";

const sampleStory = {
  topic: "Technology",
  source: "Edition preview",
  headline: "The quiet race to build the next generation of chips",
  summary:
    "Governments and manufacturers are spending heavily to bring advanced production closer to home. The effects could reach everything from phone prices to car supply chains.",
  keyPoints: [
    "New plants are expected to shorten lead times for device makers.",
    "The investment follows years of pressure on global supply chains.",
    "Analysts expect the first output to reach the market later this decade.",
  ],
};

export function DigestPreviewCard({ className }: { className?: string }) {
  return (
    <figure
      className={cn("flex w-full gap-4", className)}
      aria-label="Preview of a News Digest story card"
    >
      <StoryRail active={1} />
      <article className="w-full min-w-0 rounded-2xl border border-paper-foreground/10 bg-paper p-5 text-paper-foreground shadow-[0_24px_60px_-24px_rgba(0,0,0,0.8)] sm:p-6">
        <div className="flex items-center justify-between gap-3 text-xs font-medium text-paper-foreground/55">
          <span>{sampleStory.topic}</span>
          <span>{sampleStory.source}</span>
        </div>
        <p className="mt-4 font-display text-2xl leading-[1.08] font-medium text-balance sm:text-[1.75rem]">
          {sampleStory.headline}
        </p>
        <p className="mt-3 text-sm leading-relaxed text-paper-foreground/70">
          {sampleStory.summary}
        </p>
        <ul className="mt-4 space-y-2 border-t border-paper-foreground/10 pt-4 text-sm leading-relaxed text-paper-foreground/80">
          {sampleStory.keyPoints.map((point) => (
            <li key={point} className="flex gap-2.5">
              <span
                aria-hidden="true"
                className="mt-2 size-1 shrink-0 rounded-full bg-paper-foreground/35"
              />
              <span>{point}</span>
            </li>
          ))}
        </ul>
      </article>
    </figure>
  );
}
