"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Feed } from "@/components/feed/feed";
import { FeedHeader } from "@/components/feed/feed-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { setBookmark } from "@/lib/bookmarks/actions";
import { buildStoryUrl, shareStoryInBrowser } from "@/lib/share/story";
import { FEED_PAGE_SIZE, type FeedPage, type FeedStory, type FeedView } from "@/lib/stories/types";
import { cn } from "@/lib/utils";

const PENDING_BOOKMARK_KEY = "newsdigest:pending-bookmark";

async function requestFeedPage(view: FeedView): Promise<FeedPage> {
  const params = new URLSearchParams({ view, limit: String(FEED_PAGE_SIZE) });
  const response = await fetch(`/api/feed?${params.toString()}`, { cache: "no-store" });

  if (!response.ok) {
    throw new Error(`Feed request failed with ${response.status}`);
  }

  return (await response.json()) as FeedPage;
}

function FeedLoadingState() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex h-dvh flex-col justify-end px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
    >
      <div className="space-y-3">
        <Skeleton className="h-3 w-32 bg-foreground/10" />
        <Skeleton className="h-9 w-full bg-foreground/10" />
        <Skeleton className="h-9 w-3/4 bg-foreground/10" />
        <Skeleton className="mt-4 h-16 w-full bg-foreground/10" />
        <Skeleton className="h-14 w-full bg-foreground/10" />
      </div>
      <span className="sr-only">Loading stories</span>
    </div>
  );
}

function FeedLoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="flex h-dvh flex-col items-center justify-center gap-3 px-8 text-center"
    >
      <h1 className="font-display text-3xl leading-tight font-medium text-balance">
        Couldn&apos;t load the feed
      </h1>
      <p className="max-w-[34ch] text-sm leading-relaxed text-muted-foreground">
        Check your connection and try again.
      </p>
      <Button type="button" className="mt-2 h-11 rounded-lg px-5" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

export function FeedExperience({
  signedIn,
  initialView,
  initialPage,
  initialBookmarkedIds = [],
}: {
  signedIn: boolean;
  initialView: FeedView;
  initialPage: FeedPage;
  initialBookmarkedIds?: string[];
}) {
  const [view, setView] = useState<FeedView>(initialView);
  const [activePage, setActivePage] = useState<FeedPage | null>(initialPage);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(
    () => new Set(initialBookmarkedIds),
  );
  const [promptStory, setPromptStory] = useState<FeedStory | null>(null);
  const cacheRef = useRef<Partial<Record<FeedView, FeedPage>>>({ [initialView]: initialPage });
  const inFlightRef = useRef<Partial<Record<FeedView, Promise<FeedPage>>>>({});
  const latestViewRef = useRef<FeedView>(initialView);
  const pendingBookmarksRef = useRef<Set<string>>(new Set());

  function rememberPendingBookmark(storyId: string) {
    try {
      window.localStorage.setItem(PENDING_BOOKMARK_KEY, storyId);
    } catch {
      // Private mode or storage disabled; the prompt still works without auto-save.
    }
  }

  async function handleToggleBookmark(story: FeedStory) {
    if (!signedIn) {
      rememberPendingBookmark(story.id);
      setPromptStory(story);
      return;
    }

    if (pendingBookmarksRef.current.has(story.id)) {
      return;
    }

    const nextBookmarked = !bookmarkedIds.has(story.id);
    pendingBookmarksRef.current.add(story.id);
    setBookmarkedIds((current) => {
      const next = new Set(current);
      if (nextBookmarked) {
        next.add(story.id);
      } else {
        next.delete(story.id);
      }
      return next;
    });

    try {
      const result = await setBookmark({ storyId: story.id, bookmarked: nextBookmarked });

      if (!result.ok) {
        setBookmarkedIds((current) => {
          const next = new Set(current);
          if (nextBookmarked) {
            next.delete(story.id);
          } else {
            next.add(story.id);
          }
          return next;
        });

        if (result.reason === "unauthenticated") {
          rememberPendingBookmark(story.id);
          setPromptStory(story);
        } else {
          toast.error(result.error);
        }
        return;
      }

      toast.success(nextBookmarked ? "Saved to your stories" : "Removed from saved");
    } catch {
      setBookmarkedIds((current) => {
        const next = new Set(current);
        if (nextBookmarked) {
          next.delete(story.id);
        } else {
          next.add(story.id);
        }
        return next;
      });
      toast.error("We couldn't update your saved stories. Try again.");
    } finally {
      pendingBookmarksRef.current.delete(story.id);
    }
  }

  async function handleShare(story: FeedStory) {
    try {
      const outcome = await shareStoryInBrowser({
        title: story.title,
        text: story.summary,
        url: buildStoryUrl(story.id, window.location.origin),
      });

      if (outcome === "copied") {
        toast.success("Link copied");
      } else if (outcome === "failed") {
        toast.error("Couldn't share this story.");
      }
    } catch {
      toast.error("Couldn't share this story.");
    }
  }

  useEffect(() => {
    if (!signedIn) {
      return;
    }

    let pendingId: string | null = null;

    try {
      pendingId = window.localStorage.getItem(PENDING_BOOKMARK_KEY);
      if (pendingId) {
        window.localStorage.removeItem(PENDING_BOOKMARK_KEY);
      }
    } catch {
      return;
    }

    if (!pendingId || pendingBookmarksRef.current.has(pendingId)) {
      return;
    }

    const id = pendingId;
    pendingBookmarksRef.current.add(id);

    void setBookmark({ storyId: id, bookmarked: true })
      .then((result) => {
        if (result.ok) {
          setBookmarkedIds((current) => new Set(current).add(id));
          toast.success("Saved to your stories");
        }
      })
      .catch(() => {})
      .finally(() => {
        pendingBookmarksRef.current.delete(id);
      });
  }, [signedIn]);

  const loadPage = useCallback((target: FeedView): Promise<FeedPage> => {
    const existing = inFlightRef.current[target];

    if (existing) {
      return existing;
    }

    const request = requestFeedPage(target).then(
      (page) => {
        cacheRef.current[target] = page;
        delete inFlightRef.current[target];
        return page;
      },
      (error: unknown) => {
        delete inFlightRef.current[target];
        throw error;
      },
    );

    inFlightRef.current[target] = request;
    return request;
  }, []);

  const changeView = useCallback(
    async (target: FeedView, updateUrl: boolean) => {
      latestViewRef.current = target;

      if (updateUrl) {
        window.history.pushState(null, "", target === "top" ? "/?view=top" : "/");
      }

      setView(target);
      setFailed(false);

      const cached = cacheRef.current[target];

      if (cached) {
        setActivePage(cached);
        setLoading(false);
        return;
      }

      setActivePage(null);
      setLoading(true);

      try {
        const page = await loadPage(target);

        if (latestViewRef.current === target) {
          setActivePage(page);
          setLoading(false);
        }
      } catch {
        if (latestViewRef.current === target) {
          setLoading(false);
          setFailed(true);
        }
      }
    },
    [loadPage],
  );

  const prefetchView = useCallback(
    (target: FeedView) => {
      if (!signedIn || target === latestViewRef.current || cacheRef.current[target]) {
        return;
      }

      void loadPage(target).catch(() => {});
    },
    [loadPage, signedIn],
  );

  useEffect(() => {
    function handlePopState() {
      const params = new URLSearchParams(window.location.search);
      const next: FeedView = signedIn && params.get("view") !== "top" ? "for-you" : "top";
      void changeView(next, false);
    }

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [changeView, signedIn]);

  const handleViewChange = useCallback(
    (next: FeedView) => {
      if (next === latestViewRef.current) {
        return;
      }

      void changeView(next, true);
    },
    [changeView],
  );

  const handlePageRefreshed = useCallback((page: FeedPage) => {
    cacheRef.current[latestViewRef.current] = page;
  }, []);

  return (
    <main className="relative h-dvh overflow-hidden bg-background text-foreground">
      <div className="relative mx-auto h-dvh w-full max-w-[480px] sm:border-x sm:border-border">
        <FeedHeader
          view={view}
          signedIn={signedIn}
          onViewChange={handleViewChange}
          onViewPrefetch={signedIn ? prefetchView : undefined}
        />
        {loading ? <FeedLoadingState /> : null}
        {!loading && failed ? <FeedLoadError onRetry={() => void changeView(view, false)} /> : null}
        {!loading && !failed && activePage ? (
          <Feed
            key={view}
            initialPage={activePage}
            view={view}
            onPageRefreshed={handlePageRefreshed}
            onViewChange={signedIn ? handleViewChange : undefined}
            bookmarkedIds={bookmarkedIds}
            onToggleBookmark={(story) => void handleToggleBookmark(story)}
            onShare={(story) => void handleShare(story)}
          />
        ) : null}
      </div>

      <p className="pointer-events-none fixed right-6 bottom-4 hidden text-xs text-muted-foreground lg:block">
        ↑ ↓ or j k to move between stories
      </p>

      {!signedIn && promptStory ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-5"
          role="presentation"
          onClick={() => setPromptStory(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="save-story-prompt-title"
            className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 text-foreground"
            onClick={(event) => event.stopPropagation()}
          >
            <h2
              id="save-story-prompt-title"
              className="font-display text-2xl leading-tight font-medium text-balance"
            >
              Save this story
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Sign in to save stories and return to them later.
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <Link
                href="/login?next=/"
                onClick={() => {
                  rememberPendingBookmark(promptStory.id);
                  setPromptStory(null);
                }}
                className={cn(buttonVariants({ size: "lg" }), "h-11 rounded-lg px-5")}
              >
                Sign in
              </Link>
              <Link
                href="/signup"
                onClick={() => {
                  rememberPendingBookmark(promptStory.id);
                  setPromptStory(null);
                }}
                className={cn(
                  buttonVariants({ variant: "outline", size: "lg" }),
                  "h-11 rounded-lg px-5",
                )}
              >
                Create account
              </Link>
              <button
                type="button"
                onClick={() => setPromptStory(null)}
                className="h-10 rounded-lg text-sm font-medium text-muted-foreground transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-foreground/60"
              >
                Not now
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
