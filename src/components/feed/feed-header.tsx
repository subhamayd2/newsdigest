import { Bookmark, Settings } from "lucide-react";
import Link from "next/link";

import { AccountMenu } from "@/components/layout/account-menu";
import { Brand } from "@/components/layout/brand";
import { cn } from "@/lib/utils";
import type { FeedView } from "@/lib/stories/types";

const iconLinkClassName =
  "inline-flex size-9 items-center justify-center rounded-lg text-foreground/80 transition-[color,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] outline-none hover:bg-foreground/10 hover:text-foreground focus-visible:ring-2 focus-visible:ring-foreground/60";

function FeedViewSwitch({ view }: { view: FeedView }) {
  const linkClassName =
    "px-2.5 py-1.5 text-xs font-medium transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] outline-none focus-visible:ring-2 focus-visible:ring-foreground/60 rounded-md";

  return (
    <nav aria-label="Feed view" className="flex items-center gap-0.5">
      <Link
        href="/"
        aria-current={view === "for-you" ? "page" : undefined}
        className={cn(
          linkClassName,
          view === "for-you"
            ? "bg-foreground/10 text-foreground"
            : "text-foreground/65 hover:text-foreground",
        )}
      >
        For you
      </Link>
      <Link
        href="/?view=top"
        aria-current={view === "top" ? "page" : undefined}
        className={cn(
          linkClassName,
          view === "top"
            ? "bg-foreground/10 text-foreground"
            : "text-foreground/65 hover:text-foreground",
        )}
      >
        Top
      </Link>
    </nav>
  );
}

export function FeedHeader({ view, signedIn }: { view: FeedView; signedIn: boolean }) {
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
            <FeedViewSwitch view={view} />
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
