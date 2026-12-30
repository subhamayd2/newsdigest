"use client";

import { Bookmark, Settings } from "lucide-react";
import Link from "next/link";

import { AccountMenu } from "@/components/layout/account-menu";
import { Brand } from "@/components/layout/brand";
import { cn } from "@/lib/utils";
import type { FeedView } from "@/lib/stories/types";

const iconLinkClassName =
  "inline-flex size-9 items-center justify-center rounded-lg text-foreground/80 transition-[color,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] outline-none hover:bg-foreground/10 hover:text-foreground focus-visible:ring-2 focus-visible:ring-foreground/60";

function FeedViewSwitch({
  view,
  onViewChange,
  onViewPrefetch,
}: {
  view: FeedView;
  onViewChange: (view: FeedView) => void;
  onViewPrefetch?: (view: FeedView) => void;
}) {
  const buttonClassName =
    "rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] outline-none focus-visible:ring-2 focus-visible:ring-foreground/60";

  return (
    <nav aria-label="Feed view" className="flex items-center gap-0.5">
      <button
        type="button"
        aria-current={view === "for-you" ? "page" : undefined}
        onClick={() => onViewChange("for-you")}
        onPointerEnter={() => {
          if (view !== "for-you") {
            onViewPrefetch?.("for-you");
          }
        }}
        onFocus={() => {
          if (view !== "for-you") {
            onViewPrefetch?.("for-you");
          }
        }}
        className={cn(
          buttonClassName,
          view === "for-you"
            ? "bg-foreground/10 text-foreground"
            : "text-foreground/65 hover:text-foreground",
        )}
      >
        For you
      </button>
      <button
        type="button"
        aria-current={view === "top" ? "page" : undefined}
        onClick={() => onViewChange("top")}
        onPointerEnter={() => {
          if (view !== "top") {
            onViewPrefetch?.("top");
          }
        }}
        onFocus={() => {
          if (view !== "top") {
            onViewPrefetch?.("top");
          }
        }}
        className={cn(
          buttonClassName,
          view === "top"
            ? "bg-foreground/10 text-foreground"
            : "text-foreground/65 hover:text-foreground",
        )}
      >
        Top
      </button>
    </nav>
  );
}

export function FeedHeader({
  view,
  signedIn,
  onViewChange,
  onViewPrefetch,
}: {
  view: FeedView;
  signedIn: boolean;
  onViewChange: (view: FeedView) => void;
  onViewPrefetch?: (view: FeedView) => void;
}) {
  return (
    <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 px-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
      <Link
        href="/"
        aria-label="News Digest home"
        className="pointer-events-auto shrink-0 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-foreground/60"
      >
        <Brand wordmarkClassName="hidden min-[420px]:inline" />
      </Link>

      <div className="pointer-events-auto flex items-center gap-1">
        {signedIn ? (
          <>
            <FeedViewSwitch
              view={view}
              onViewChange={onViewChange}
              onViewPrefetch={onViewPrefetch}
            />
            <Link href="/settings" aria-label="Settings" className={iconLinkClassName}>
              <Settings aria-hidden="true" className="size-4.5" />
            </Link>
            <Link href="/saved" aria-label="Saved stories" className={iconLinkClassName}>
              <Bookmark aria-hidden="true" className="size-4.5" />
            </Link>
          </>
        ) : null}
        <AccountMenu />
      </div>
    </header>
  );
}
