"use client";

import { ArrowUp, Bookmark, Share2 } from "lucide-react";
import { useEffect, useState } from "react";

import type { FeedStory } from "@/lib/stories/types";
import { cn } from "@/lib/utils";

function formatShortDate(iso: string): string {
  const published = Date.parse(iso);

  if (Number.isNaN(published)) {
    return "";
  }

  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(
    new Date(published),
  );
}

function formatRelative(iso: string, now: number): string {
  const published = Date.parse(iso);

  if (Number.isNaN(published)) {
    return "";
  }

  const seconds = Math.max(0, Math.round((now - published) / 1000));

  if (seconds < 60) {
    return "Just now";
  }

  const minutes = Math.floor(seconds / 60);

  if (minutes < 60) {
    return `${minutes}m ago`;
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 24) {
    return `${hours}h ago`;
  }

  const days = Math.floor(hours / 24);

  if (days < 7) {
    return `${days}d ago`;
  }

  return formatShortDate(iso);
}

function formatAbsolute(iso: string): string {
  const published = Date.parse(iso);

  if (Number.isNaN(published)) {
    return iso;
  }

  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(published));
}

export function RelativeTime({ iso }: { iso: string }) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const timeout = window.setTimeout(() => setNow(Date.now()), 0);
    const interval = window.setInterval(() => setNow(Date.now()), 60_000);

    return () => {
      window.clearTimeout(timeout);
      window.clearInterval(interval);
    };
  }, []);

  return (
    <time dateTime={iso} title={formatAbsolute(iso)} suppressHydrationWarning>
      {now === null ? formatShortDate(iso) : formatRelative(iso, now)}
    </time>
  );
}

function StoryBackground({ story, priority }: { story: FeedStory; priority: boolean }) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(story.imageUrl) && !failed;

  if (!showImage) {
    return (
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[linear-gradient(180deg,#1b1714_0%,#0d0c0b_100%)]"
      />
    );
  }

  return (
    // Publisher images are hotlinked without the Next.js optimizer so third-party
    // sites do not see a proxied image request; failed loads fall back to ink.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={story.imageUrl ?? undefined}
      alt=""
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      decoding="async"
      draggable={false}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="absolute inset-0 size-full object-cover"
    />
  );
}

const actionButtonClassName =
  "inline-flex size-11 items-center justify-center rounded-full border border-foreground/15 bg-background/80 text-foreground/80 transition-[color,background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] outline-none hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-foreground/60 active:translate-y-px";

export function StoryCard({
  story,
  priority,
  bookmarked,
  showBackToTop = false,
  onToggleBookmark,
  onShare,
  onBackToTop,
}: {
  story: FeedStory;
  priority: boolean;
  bookmarked: boolean;
  showBackToTop?: boolean;
  onToggleBookmark: () => void;
  onShare: () => void;
  onBackToTop?: () => void;
}) {
  const chip = story.interestName || story.subtopicName || story.topicName;

  return (
    <article
      aria-label={story.title}
      data-story-card
      className="relative flex h-dvh snap-start snap-always flex-col justify-end overflow-hidden rounded-[22px] bg-card text-foreground shadow-[0_24px_60px_rgba(0,0,0,0.45)]"
    >
      <StoryBackground story={story} priority={priority} />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-background via-background/85 to-background/10"
      />
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-background/85 to-transparent"
      />

      <div className="absolute top-1/2 right-3 z-20 flex -translate-y-1/2 flex-col gap-2">
        <button
          type="button"
          aria-pressed={bookmarked}
          aria-label={bookmarked ? "Remove from saved" : "Save story"}
          onClick={onToggleBookmark}
          className={cn(
            actionButtonClassName,
            bookmarked && "border-ember/40 text-ember hover:text-ember",
          )}
        >
          <Bookmark aria-hidden="true" className={cn("size-5", bookmarked && "fill-current")} />
        </button>
        <button
          type="button"
          aria-label="Share story"
          onClick={onShare}
          className={actionButtonClassName}
        >
          <Share2 aria-hidden="true" className="size-5" />
        </button>
      </div>

      <div className="relative z-10 px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-24 [@media(max-height:700px)]:pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div
          className="story-reveal flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-foreground/65"
          data-stagger="0"
        >
          {chip ? <span className="text-foreground/90">{chip}</span> : null}
          {chip ? <span aria-hidden="true">·</span> : null}
          <span>{story.sourceName}</span>
          <span aria-hidden="true">·</span>
          <RelativeTime iso={story.publishedAt} />
        </div>

        <h2
          className="story-reveal mt-3 line-clamp-4 font-display text-[1.75rem] leading-[1.18] font-medium tracking-[-0.01em] text-balance [@media(max-height:700px)]:mt-2.5 [@media(max-height:700px)]:text-[1.375rem] sm:text-[2rem]"
          data-stagger="1"
        >
          {story.title}
        </h2>

        <p
          className="story-reveal mt-4 line-clamp-3 text-[0.9375rem] leading-relaxed text-foreground/85 [@media(max-height:700px)]:mt-2.5 [@media(max-height:700px)]:text-sm"
          data-stagger="2"
        >
          {story.summary}
        </p>

        <ul
          className="story-reveal mt-4 space-y-2 border-t border-foreground/15 pt-4 text-sm leading-relaxed text-foreground/85 [@media(max-height:700px)]:mt-3 [@media(max-height:700px)]:space-y-1.5 [@media(max-height:700px)]:pt-3 [@media(max-height:700px)]:text-[0.8125rem]"
          data-stagger="3"
        >
          {story.keyPoints.slice(0, 3).map((point) => (
            <li key={point} className="flex gap-2.5">
              <span
                aria-hidden="true"
                className="mt-2 size-1 shrink-0 rounded-full bg-foreground/45"
              />
              <span className="line-clamp-2">{point}</span>
            </li>
          ))}
        </ul>

        <div
          className="story-reveal mt-5 flex items-center justify-between gap-3 [@media(max-height:700px)]:mt-4"
          data-stagger="4"
        >
          <a
            href={story.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center gap-1.5 rounded-lg text-sm font-medium text-foreground underline decoration-foreground/40 underline-offset-4 transition-[color,text-decoration-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] outline-none hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-foreground/60"
          >
            Read full story
            <span aria-hidden="true">↗</span>
          </a>
          <div className="flex items-center gap-2.5">
            <span className="text-xs text-foreground/55">AI summary</span>
            {showBackToTop && onBackToTop ? (
              <button
                type="button"
                aria-label="Back to top"
                title="Back to top"
                onClick={onBackToTop}
                className={actionButtonClassName}
              >
                <ArrowUp aria-hidden="true" className="size-5" />
              </button>
            ) : null}
          </div>
        </div>
      </div>

      <div aria-hidden="true" className="deck-dim absolute inset-0 z-30 bg-black" />
    </article>
  );
}
