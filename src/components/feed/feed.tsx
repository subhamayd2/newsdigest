"use client";

import Link from "next/link";
import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";

import { StoryCard } from "@/components/feed/story-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { FEED_PAGE_SIZE, type FeedPage, type FeedStory, type FeedView } from "@/lib/stories/types";
import { cn } from "@/lib/utils";

const PULL_THRESHOLD = 64;
const PULL_MAX = 96;

const stateCardClassName =
  "flex h-dvh snap-start snap-always flex-col items-center justify-center gap-3 px-8 text-center";

const stateTitleClassName = "font-display text-3xl leading-tight font-medium text-balance";

const stateBodyClassName = "max-w-[34ch] text-sm leading-relaxed text-muted-foreground";

type RefreshState = "idle" | "refreshing" | "done" | "error";

function mergeStories(current: FeedStory[], incoming: FeedStory[]): FeedStory[] {
  const seen = new Set(current.map((story) => story.id));
  const unique = incoming.filter((story) => !seen.has(story.id));
  return unique.length === 0 ? current : [...current, ...unique];
}

type StoryMediaLayerProps = {
  stories: FeedStory[];
};

const StoryMediaLayer = memo(
  forwardRef<HTMLDivElement, StoryMediaLayerProps>(function StoryMediaLayer({ stories }, ref) {
    return (
      <div
        ref={ref}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-background"
      >
        {stories.map((story, index) => (
          <div
            key={story.id}
            data-story-slide
            className="absolute top-0 right-0 left-0 h-[calc(100%+1px)] overflow-hidden bg-[linear-gradient(180deg,#1b1714_0%,#0d0c0b_100%)]"
            style={{ transform: `translate3d(0, ${index * 100}%, 0)` }}
          >
            {story.imageUrl ? (
              // Publisher images are hotlinked without the Next.js optimizer; failed loads fall back to ink.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={story.imageUrl}
                alt=""
                loading={index === 0 ? "eager" : "lazy"}
                fetchPriority={index === 0 ? "high" : "auto"}
                decoding="async"
                draggable={false}
                referrerPolicy="no-referrer"
                onError={(event) => {
                  event.currentTarget.style.display = "none";
                }}
                className="absolute inset-0 size-full object-cover"
              />
            ) : null}
          </div>
        ))}
      </div>
    );
  }),
);

function EmptyState({
  view,
  onViewChange,
}: {
  view: FeedView;
  onViewChange?: (view: FeedView) => void;
}) {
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
          {onViewChange ? (
            <button
              type="button"
              onClick={() => onViewChange("top")}
              className={cn(
                buttonVariants({ variant: "outline", size: "lg" }),
                "h-11 rounded-lg px-5",
              )}
            >
              See Top Stories
            </button>
          ) : (
            <Link
              href="/?view=top"
              className={cn(
                buttonVariants({ variant: "outline", size: "lg" }),
                "h-11 rounded-lg px-5",
              )}
            >
              See Top Stories
            </Link>
          )}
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

function EndCard({
  view,
  onViewChange,
}: {
  view: FeedView;
  onViewChange?: (view: FeedView) => void;
}) {
  return (
    <section className={stateCardClassName} aria-label="End of feed">
      <h2 className={stateTitleClassName}>You&apos;re all caught up</h2>
      <p className={stateBodyClassName}>Check back later for the next edition.</p>
      {view === "for-you" && onViewChange ? (
        <button
          type="button"
          onClick={() => onViewChange("top")}
          className={cn(
            buttonVariants({ variant: "outline", size: "lg" }),
            "mt-2 h-11 rounded-lg px-5",
          )}
        >
          See Top Stories
        </button>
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

export function Feed({
  initialPage,
  view,
  onPageRefreshed,
  onViewChange,
  bookmarkedIds,
  onToggleBookmark,
  onShare,
}: {
  initialPage: FeedPage;
  view: FeedView;
  onPageRefreshed?: (page: FeedPage) => void;
  onViewChange?: (view: FeedView) => void;
  bookmarkedIds?: ReadonlySet<string>;
  onToggleBookmark?: (story: FeedStory) => void;
  onShare?: (story: FeedStory) => void;
}) {
  const [stories, setStories] = useState<FeedStory[]>(initialPage.stories);
  const [nextCursor, setNextCursor] = useState<string | null>(initialPage.nextCursor);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [pull, setPull] = useState(0);
  const [refreshState, setRefreshState] = useState<RefreshState>("idle");
  const [dragging, setDragging] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const loadingRef = useRef(false);
  const restoreSnapRef = useRef<(() => void) | null>(null);
  const railHandleRef = useRef<HTMLSpanElement>(null);
  const mediaLayerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startY: number;
    startScrollTop: number;
    startIndex: number;
    lastY: number;
    lastTime: number;
    velocity: number;
    pull: number;
    active: boolean;
  } | null>(null);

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

  const moveByCards = useCallback((direction: number) => {
    const scroller = scrollRef.current;

    if (!scroller) {
      return;
    }

    const cardHeight = scroller.clientHeight;

    if (cardHeight <= 0) {
      return;
    }

    const currentIndex = Math.round(scroller.scrollTop / cardHeight);
    const lastIndex = Math.max(
      0,
      Math.round((scroller.scrollHeight - scroller.clientHeight) / cardHeight),
    );
    const targetIndex = Math.min(lastIndex, Math.max(0, currentIndex + direction));
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    restoreSnapRef.current?.();
    scroller.scrollTo({
      top: targetIndex * cardHeight,
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }, []);

  const refreshFeed = useCallback(async () => {
    setRefreshState("refreshing");

    try {
      const params = new URLSearchParams({ view, limit: String(FEED_PAGE_SIZE) });
      const response = await fetch(`/api/feed?${params.toString()}`, { cache: "no-store" });

      if (!response.ok) {
        throw new Error(`Feed request failed with ${response.status}`);
      }

      const page = (await response.json()) as FeedPage;

      setStories(page.stories);
      setNextCursor(page.nextCursor);
      setStatus("idle");
      onPageRefreshed?.(page);
      restoreSnapRef.current?.();
      scrollRef.current?.scrollTo({ top: 0 });
      setShowBackToTop(false);
      setRefreshState("done");
      window.setTimeout(() => setRefreshState("idle"), 1200);
    } catch {
      setRefreshState("error");
      window.setTimeout(() => setRefreshState("idle"), 2000);
    }
  }, [onPageRefreshed, view]);

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" || event.button !== 0) {
      return;
    }

    const target = event.target as Element | null;

    if (target?.closest("a, button, input, textarea, select, [contenteditable='true']")) {
      return;
    }

    const scroller = scrollRef.current;

    if (!scroller) {
      return;
    }

    const cardHeight = scroller.clientHeight;

    if (cardHeight <= 0) {
      return;
    }

    const now = performance.now();
    dragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startScrollTop: scroller.scrollTop,
      startIndex: Math.round(scroller.scrollTop / cardHeight),
      lastY: event.clientY,
      lastTime: now,
      velocity: 0,
      pull: 0,
      active: false,
    };

    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is best-effort.
    }
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    const scroller = scrollRef.current;

    if (!drag || !scroller || drag.pointerId !== event.pointerId) {
      return;
    }

    const deltaY = event.clientY - drag.startY;

    if (!drag.active) {
      if (Math.abs(deltaY) < 6) {
        return;
      }

      drag.active = true;
      setDragging(true);
      restoreSnapRef.current?.();
      scroller.style.scrollSnapType = "none";
      scroller.style.userSelect = "none";
    }

    event.preventDefault();
    const now = performance.now();
    const elapsed = Math.max(1, now - drag.lastTime);
    drag.velocity = (event.clientY - drag.lastY) / elapsed;
    drag.lastY = event.clientY;
    drag.lastTime = now;

    const pulling =
      drag.startScrollTop <= 0 && deltaY > 0 && scroller.scrollTop <= 0 && refreshState === "idle";

    if (pulling) {
      drag.pull = Math.min(PULL_MAX, deltaY * 0.5);
      setPull(drag.pull);
    } else {
      if (drag.pull > 0) {
        drag.pull = 0;
        setPull(0);
      }
      scroller.scrollTop = drag.startScrollTop - deltaY;
    }
  }

  function finishDrag(event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) {
    const drag = dragRef.current;
    const scroller = scrollRef.current;

    if (!drag || !scroller || drag.pointerId !== event.pointerId) {
      return;
    }

    dragRef.current = null;

    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Pointer capture is best-effort.
    }

    if (!drag.active) {
      return;
    }

    setDragging(false);
    scroller.style.userSelect = "";

    const pulledDistance = drag.pull;
    setPull(0);

    if (!cancelled && pulledDistance >= PULL_THRESHOLD) {
      restoreSnapRef.current?.();
      scroller.style.scrollSnapType = "";
      scroller.scrollTop = 0;
      void refreshFeed();
      return;
    }

    const cardHeight = scroller.clientHeight || 1;
    const lastIndex = Math.max(
      0,
      Math.round((scroller.scrollHeight - scroller.clientHeight) / cardHeight),
    );
    const totalDelta = drag.startY - event.clientY;
    const far = Math.abs(totalDelta) >= cardHeight * 0.2;
    const fast = Math.abs(drag.velocity) >= 0.45 && Math.abs(totalDelta) >= 16;
    const direction = !cancelled && (far || fast) ? (totalDelta > 0 ? 1 : -1) : 0;
    const targetIndex = Math.min(lastIndex, Math.max(0, drag.startIndex + direction));
    const targetTop = targetIndex * cardHeight;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Keep scroll-snap disabled while the card settles so re-enabling mandatory
    // snap does not jump back to the origin, and carry release momentum into a
    // spring that glides to the target card.
    restoreSnapRef.current?.();
    let restored = false;
    let rafId = 0;

    const restoreSnap = () => {
      if (restored) {
        return;
      }

      restored = true;
      window.cancelAnimationFrame(rafId);
      if (restoreSnapRef.current === restoreSnap) {
        restoreSnapRef.current = null;
      }
      scroller.style.scrollSnapType = "";
    };

    restoreSnapRef.current = restoreSnap;

    if (reduceMotion || Math.abs(targetTop - scroller.scrollTop) < 1) {
      scroller.scrollTo({ top: targetTop, behavior: "auto" });
      restoreSnap();
      return;
    }

    const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    const omega = 12;
    const zeta = 1;
    const stiffness = omega * omega;
    const damping = 2 * zeta * omega;
    let position = scroller.scrollTop;
    let velocity = Math.max(-5000, Math.min(5000, -drag.velocity * 1000));
    let lastTime = performance.now();

    const step = (now: number) => {
      if (restored) {
        return;
      }

      const dt = Math.min(0.032, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const acceleration = -stiffness * (position - targetTop) - damping * velocity;
      velocity += acceleration * dt;
      position += velocity * dt;

      if (position < 0) {
        position = 0;
        velocity = 0;
      } else if (position > maxScroll) {
        position = maxScroll;
        velocity = 0;
      }

      scroller.scrollTop = position;

      if (Math.abs(position - targetTop) < 0.5 && Math.abs(velocity) < 20) {
        scroller.scrollTop = targetTop;
        restoreSnap();
        return;
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
  }

  useEffect(() => {
    const scroller = scrollRef.current;

    if (!scroller) {
      return;
    }

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let settleTimer: number | null = null;
    const update = () => {
      const cardHeight = scroller.clientHeight || 1;
      const scrollTop = scroller.scrollTop;
      const active = scrollTop / cardHeight;
      const maxScroll = Math.max(1, scroller.scrollHeight - scroller.clientHeight);
      const progress = Math.min(1, Math.max(0, scrollTop / maxScroll));
      const fractional = active - Math.floor(active);
      const parallax = reduceMotion ? 0 : Math.sin(Math.PI * fractional) * 0.2;

      if (railHandleRef.current) {
        railHandleRef.current.style.transform = `translate3d(0, ${(progress * 80).toFixed(1)}px, 0)`;
      }

      const cards = scroller.querySelectorAll<HTMLElement>("[data-story-card]");
      const start = Math.max(0, Math.floor(active) - 1);
      const end = Math.min(cards.length - 1, Math.ceil(active) + 1);

      for (let index = start; index <= end; index += 1) {
        const card = cards[index];

        if (!card) {
          continue;
        }

        const reveal = Math.max(0, Math.min(1, 1 - Math.abs(index - active) / 0.85));
        card.style.setProperty("--reveal", reveal.toFixed(3));
      }

      const slides =
        mediaLayerRef.current?.querySelectorAll<HTMLElement>("[data-story-slide]") ?? [];
      const slideStart = Math.max(0, Math.floor(active) - 1);
      const slideEnd = Math.min(slides.length - 1, Math.ceil(active) + 1);

      for (let index = slideStart; index <= slideEnd; index += 1) {
        const slide = slides[index];

        if (!slide) {
          continue;
        }

        const translate = (index - active - parallax) * cardHeight;
        slide.style.transform = `translate3d(0, ${translate.toFixed(1)}px, 0)`;
      }

      if (settleTimer !== null) {
        window.clearTimeout(settleTimer);
      }

      settleTimer = window.setTimeout(() => {
        settleTimer = null;
        const currentCardHeight = scroller.clientHeight || 1;
        const currentScrollTop = scroller.scrollTop;
        setShowBackToTop(currentScrollTop > Math.max(80, currentCardHeight * 0.35));
        setActiveIndex(Math.round(currentScrollTop / currentCardHeight));
      }, 120);
    };
    const handleScroll = () => {
      update();
    };

    update();
    scroller.addEventListener("scroll", handleScroll, { passive: true });

    return () => {
      scroller.removeEventListener("scroll", handleScroll);
      if (settleTimer !== null) {
        window.clearTimeout(settleTimer);
      }
    };
  }, [stories.length]);

  const scrollToTop = useCallback(() => {
    const scroller = scrollRef.current;

    if (!scroller) {
      return;
    }

    restoreSnapRef.current?.();
    scroller.scrollTo({ top: 0, behavior: "auto" });
  }, []);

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

      if (event.key === "ArrowDown" || event.key === "j") {
        event.preventDefault();
        moveByCards(1);
      } else if (event.key === "ArrowUp" || event.key === "k") {
        event.preventDefault();
        moveByCards(-1);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [moveByCards]);

  useEffect(() => {
    const scroller = scrollRef.current;

    if (!scroller) {
      return;
    }

    let delta = 0;
    let lastEventAt = 0;
    let lockedUntil = 0;

    function handleWheel(event: WheelEvent) {
      if (event.ctrlKey || event.metaKey || Math.abs(event.deltaY) < 1) {
        return;
      }

      event.preventDefault();
      const now = performance.now();

      if (now < lockedUntil) {
        return;
      }

      if (now - lastEventAt > 180) {
        delta = 0;
      }

      lastEventAt = now;
      delta += event.deltaY;

      if (Math.abs(delta) < 24) {
        return;
      }

      const direction = delta > 0 ? 1 : -1;
      delta = 0;
      lockedUntil = now + 420;
      moveByCards(direction);
    }

    scroller.addEventListener("wheel", handleWheel, { passive: false });
    return () => scroller.removeEventListener("wheel", handleWheel);
  }, [moveByCards]);

  useEffect(() => {
    const root = scrollRef.current;

    if (!root) {
      return;
    }

    const scroller: HTMLDivElement = root;
    let startY: number | null = null;
    let distance = 0;

    function updateDistance(value: number) {
      distance = value;
      setPull(value);
    }

    function handleTouchStart(event: TouchEvent) {
      if (refreshState !== "idle" || scroller.scrollTop > 0 || event.touches.length !== 1) {
        startY = null;
        return;
      }

      startY = event.touches[0].clientY;
    }

    function handleTouchMove(event: TouchEvent) {
      if (startY === null || refreshState !== "idle") {
        return;
      }

      if (scroller.scrollTop > 0) {
        startY = null;
        updateDistance(0);
        return;
      }

      const currentY = event.touches[0]?.clientY;

      if (currentY === undefined) {
        return;
      }

      const deltaY = currentY - startY;

      if (deltaY <= 0) {
        if (distance > 0) {
          updateDistance(0);
        }
        return;
      }

      event.preventDefault();
      updateDistance(Math.min(PULL_MAX, deltaY * 0.5));
    }

    function handleTouchEnd() {
      if (startY === null) {
        return;
      }

      const shouldRefresh = distance >= PULL_THRESHOLD;
      startY = null;
      updateDistance(0);

      if (shouldRefresh) {
        void refreshFeed();
      }
    }

    function handleTouchCancel() {
      startY = null;
      updateDistance(0);
    }

    scroller.addEventListener("touchstart", handleTouchStart, { passive: true });
    scroller.addEventListener("touchmove", handleTouchMove, { passive: false });
    scroller.addEventListener("touchend", handleTouchEnd, { passive: true });
    scroller.addEventListener("touchcancel", handleTouchCancel, { passive: true });

    return () => {
      scroller.removeEventListener("touchstart", handleTouchStart);
      scroller.removeEventListener("touchmove", handleTouchMove);
      scroller.removeEventListener("touchend", handleTouchEnd);
      scroller.removeEventListener("touchcancel", handleTouchCancel);
    };
  }, [refreshFeed, refreshState]);

  const pullLabel =
    refreshState === "refreshing"
      ? "Refreshing…"
      : refreshState === "done"
        ? "Updated"
        : refreshState === "error"
          ? "Couldn't refresh"
          : pull >= PULL_THRESHOLD
            ? "Release to refresh"
            : pull > 0
              ? "Pull to refresh"
              : null;
  const indicatorVisible = refreshState !== "idle" || pull > 0;

  return (
    <>
      <StoryMediaLayer ref={mediaLayerRef} stories={stories} />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[5]">
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/85 to-background/10" />
        <div className="absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-background/85 to-transparent" />
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 z-20 h-24 w-[3px] -translate-y-1/2 overflow-hidden rounded-full bg-foreground/15"
      >
        <span
          ref={railHandleRef}
          className="absolute top-0 left-0 h-4 w-full rounded-full bg-ember transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
        />
      </div>

      <div
        aria-live="polite"
        className={cn(
          "pointer-events-none absolute inset-x-0 top-16 z-30 flex justify-center transition-opacity duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]",
          indicatorVisible ? "opacity-100" : "opacity-0",
        )}
      >
        <span
          className="rounded-full border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground/80"
          style={
            refreshState === "idle"
              ? { transform: `translateY(${Math.min(pull, PULL_MAX) - PULL_MAX}px)` }
              : undefined
          }
        >
          {pullLabel ?? "Pull to refresh"}
        </span>
      </div>

      <div
        ref={scrollRef}
        tabIndex={0}
        aria-label="News feed"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(event) => finishDrag(event, false)}
        onPointerCancel={(event) => finishDrag(event, true)}
        className={cn(
          "relative z-10 h-dvh snap-y snap-mandatory overflow-y-auto overscroll-contain [-ms-overflow-style:none] [scrollbar-width:none] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-foreground/40 [&::-webkit-scrollbar]:hidden",
          dragging ? "cursor-grabbing select-none" : "cursor-grab",
        )}
      >
        {stories.length === 0 ? (
          <EmptyState view={view} onViewChange={onViewChange} />
        ) : (
          stories.map((story, index) => (
            <StoryCard
              key={story.id}
              story={story}
              bookmarked={Boolean(bookmarkedIds?.has(story.id))}
              showBackToTop={showBackToTop && index === activeIndex}
              onToggleBookmark={() => onToggleBookmark?.(story)}
              onShare={() => onShare?.(story)}
              onBackToTop={scrollToTop}
            />
          ))
        )}

        {stories.length > 0 && status === "loading" ? <LoadingCard /> : null}
        {status === "error" ? <ErrorCard onRetry={() => void loadMore()} /> : null}

        {stories.length > 0 && status === "idle" && nextCursor ? (
          <div ref={sentinelRef} aria-hidden="true" className="h-px w-full" />
        ) : null}

        {stories.length > 0 && status === "idle" && !nextCursor ? (
          <EndCard view={view} onViewChange={onViewChange} />
        ) : null}
      </div>
    </>
  );
}
