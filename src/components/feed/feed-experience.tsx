"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Feed } from "@/components/feed/feed";
import { FeedHeader } from "@/components/feed/feed-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { FEED_PAGE_SIZE, type FeedPage, type FeedView } from "@/lib/stories/types";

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
}: {
  signedIn: boolean;
  initialView: FeedView;
  initialPage: FeedPage;
}) {
  const [view, setView] = useState<FeedView>(initialView);
  const [activePage, setActivePage] = useState<FeedPage | null>(initialPage);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const cacheRef = useRef<Partial<Record<FeedView, FeedPage>>>({ [initialView]: initialPage });
  const inFlightRef = useRef<Partial<Record<FeedView, Promise<FeedPage>>>>({});
  const latestViewRef = useRef<FeedView>(initialView);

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

  useEffect(() => {
    if (!signedIn) {
      return;
    }

    const other: FeedView = initialView === "for-you" ? "top" : "for-you";

    if (cacheRef.current[other]) {
      return;
    }

    void loadPage(other).catch(() => {});
  }, [initialView, loadPage, signedIn]);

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
        <FeedHeader view={view} signedIn={signedIn} onViewChange={handleViewChange} />
        {loading ? <FeedLoadingState /> : null}
        {!loading && failed ? <FeedLoadError onRetry={() => void changeView(view, false)} /> : null}
        {!loading && !failed && activePage ? (
          <Feed
            key={view}
            initialPage={activePage}
            view={view}
            onPageRefreshed={handlePageRefreshed}
            onViewChange={signedIn ? handleViewChange : undefined}
          />
        ) : null}
      </div>

      <p className="pointer-events-none fixed right-6 bottom-4 hidden text-xs text-muted-foreground lg:block">
        ↑ ↓ or j k to move between stories
      </p>
    </main>
  );
}
