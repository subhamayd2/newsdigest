"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { StoryCard } from "@/components/feed/story-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { FEED_PAGE_SIZE, type FeedPage, type FeedStory, type FeedView } from "@/lib/stories/types";
import { cn } from "@/lib/utils";

const stateCardClassName =
  "flex h-dvh snap-start snap-always flex-col items-center justify-center gap-3 px-8 text-center";

const stateTitleClassName = "font-display text-3xl leading-tight font-medium text-balance";

const stateBodyClassName = "max-w-[34ch] text-sm leading-relaxed text-muted-foreground";

function mergeStories(current: FeedStory[], incoming: FeedStory[]): FeedStory[] {
  const seen = new Set(current.map((story) => story.id));
  const unique = incoming.filter((story) => !seen.has(story.id));
  return unique.length === 0 ? current : [...current, ...unique];
}

function EmptyState({ view }: { view: FeedView }) {
  if (view === "for-you") {
    return (
      <section className={stateCardClassName} aria-label="No stories in your topics yet">
        <h2 className={stateTitleClassName}>No fresh stories in your topics yet</h2>
        <p className={stateBodyClassName}>
          A broader selection helps fill your edition while new stories are processed.
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <Link
            href="/settings"
            className={cn(buttonVariants({ size: "lg" }), "h-11 rounded-lg px-5")}
          >
            Change topics in Settings
          </Link>
          <Link
            href="/?view=top"
            className={cn(
              buttonVariants({ variant: "outline", size: "lg" }),
              "h-11 rounded-lg px-5",
            )}
          >
            See Top Stories
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className={stateCardClassName} aria-label="No stories yet">
      <h2 className={stateTitleClassName}>No stories yet — check back soon</h2>
    </section>
  );
}

function LoadingCard() {
  return (
    <section className={stateCardClassName} role="status" aria-live="polite">
      <div className="w-full max-w-xs space-y-3 text-left">
        <Skeleton className="h-3 w-28 bg-foreground/10" />
        <Skeleton className="h-8 w-full bg-foreground/10" />
        <Skeleton className="h-8 w-3/4 bg-foreground/10" />
        <Skeleton className="h-16 w-full bg-foreground/10" />
      </div>
      <span className="sr-only">Loading more stories</span>
    </section>
  );
}

function EndCard({ view }: { view: FeedView }) {
  return (
    <section className={stateCardClassName} aria-label="End of feed">
      <h2 className={stateTitleClassName}>You&apos;re all caught up</h2>
      <p className={stateBodyClassName}>Check back later for the next edition.</p>
      {view === "for-you" ? (
        <Link
          href="/?view=top"
          className={cn(
            buttonVariants({ variant: "outline", size: "lg" }),
            "mt-2 h-11 rounded-lg px-5",
          )}
        >
          See Top Stories
        </Link>
      ) : null}
    </section>
  );
}

function ErrorCard({ onRetry }: { onRetry: () => void }) {
  return (
    <section className={stateCardClassName} role="alert" aria-label="Feed error">
      <h2 className={stateTitleClassName}>Couldn&apos;t load more stories</h2>
      <p className={stateBodyClassName}>Check your connection and try again.</p>
      <Button type="button" className="mt-2 h-11 rounded-lg px-5" onClick={onRetry}>
        Try again
      </Button>
    </section>
  );
}

export function Feed({ initialPage, view }: { initialPage: FeedPage; view: FeedView }) {
  const [stories, setStories] = useState<FeedStory[]>(initialPage.stories);
  const [nextCursor, setNextCursor] = useState<string | null>(initialPage.nextCursor);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const scrollRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const loadingRef = useRef(false);

  const loadMore = useCallback(async () => {
    if (!nextCursor || loadingRef.current) {
      return;
    }

    loadingRef.current = true;
    setStatus("loading");

    try {
      const params = new URLSearchParams({
        view,
        cursor: nextCursor,
        limit: String(FEED_PAGE_SIZE),
      });
      const response = await fetch(`/api/feed?${params.toString()}`, { cache: "no-store" });

      if (!response.ok) {
        throw new Error(`Feed request failed with ${response.status}`);
      }

      const page = (await response.json()) as FeedPage;

      setStories((current) => mergeStories(current, page.stories));
      setNextCursor(page.nextCursor);
      setStatus("idle");
    } catch {
      setStatus("error");
    } finally {
      loadingRef.current = false;
    }
  }, [nextCursor, view]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    const root = scrollRef.current;

    if (!sentinel || !root || !nextCursor || status !== "idle") {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void loadMore();
        }
      },
      { root, rootMargin: "1200px 0px", threshold: 0 },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [loadMore, nextCursor, status]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;

      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      let direction = 0;

      if (event.key === "ArrowDown" || event.key === "j") {
        direction = 1;
      } else if (event.key === "ArrowUp" || event.key === "k") {
        direction = -1;
      }

      if (direction === 0) {
        return;
      }

      const scroller = scrollRef.current;

      if (!scroller) {
        return;
      }

      event.preventDefault();
      const cardHeight = scroller.clientHeight;

      if (cardHeight <= 0) {
        return;
      }

      const currentIndex = Math.round(scroller.scrollTop / cardHeight);
      const targetIndex = Math.min(
        Math.max(stories.length - 1, 0),
        Math.max(0, currentIndex + direction),
      );
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      scroller.scrollTo({
        top: targetIndex * cardHeight,
        behavior: reduceMotion ? "auto" : "smooth",
      });
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [stories.length]);

  return (
    <div
      ref={scrollRef}
      tabIndex={0}
      aria-label="News feed"
      className="h-dvh snap-y snap-mandatory overflow-y-auto overscroll-contain [-ms-overflow-style:none] [scrollbar-width:none] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-foreground/40 [&::-webkit-scrollbar]:hidden"
    >
      {stories.length === 0 ? (
        <EmptyState view={view} />
      ) : (
        stories.map((story, index) => (
          <StoryCard
            key={story.id}
            story={story}
            index={index}
            total={stories.length}
            priority={index === 0}
          />
        ))
      )}

      {stories.length > 0 && status === "loading" ? <LoadingCard /> : null}
      {status === "error" ? <ErrorCard onRetry={() => void loadMore()} /> : null}

      {stories.length > 0 && status === "idle" && nextCursor ? (
        <div ref={sentinelRef} aria-hidden="true" className="h-px w-full" />
      ) : null}

      {stories.length > 0 && status === "idle" && !nextCursor ? <EndCard view={view} /> : null}
    </div>
  );
}
