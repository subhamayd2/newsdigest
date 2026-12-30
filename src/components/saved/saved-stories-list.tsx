"use client";

import { BookmarkMinus, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { RelativeTime } from "@/components/feed/story-card";
import { buttonVariants } from "@/components/ui/button";
import { setBookmark } from "@/lib/bookmarks/actions";
import type { FeedStory } from "@/lib/stories/types";
import { cn } from "@/lib/utils";

type SavedEntry = {
  story: FeedStory;
  savedAt: string;
};

export function SavedStoriesList({ initialStories }: { initialStories: SavedEntry[] }) {
  const [entries, setEntries] = useState(initialStories);
  const [isPending, startTransition] = useTransition();

  function handleRemove(entry: SavedEntry) {
    const previous = entries;
    setEntries((current) => current.filter((item) => item.story.id !== entry.story.id));

    startTransition(async () => {
      try {
        const result = await setBookmark({ storyId: entry.story.id, bookmarked: false });

        if (!result.ok) {
          setEntries(previous);
          toast.error(result.error);
          return;
        }

        toast.success("Removed from saved");
      } catch {
        setEntries(previous);
        toast.error("Couldn't remove this story. Try again.");
      }
    });
  }

  if (entries.length === 0) {
    return (
      <section className="mt-10 rounded-2xl border border-border bg-card p-6 sm:p-8">
        <h2 className="font-display text-3xl leading-tight font-medium text-balance">
          Nothing saved yet
        </h2>
        <p className="mt-3 max-w-[40ch] text-sm leading-relaxed text-muted-foreground">
          Tap the bookmark on any story in your feed and it will appear here for later.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href="/" className={cn(buttonVariants({ size: "lg" }), "h-11 rounded-lg px-5")}>
            Back to feed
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
    <ul className="mt-8 space-y-4">
      {entries.map(({ story }) => {
        const chip = story.interestName || story.subtopicName || story.topicName;

        return (
          <li key={story.id} className="rounded-2xl border border-border bg-card p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-muted-foreground">
              {chip ? <span className="text-foreground/90">{chip}</span> : null}
              {chip ? <span aria-hidden="true">·</span> : null}
              <span>{story.sourceName}</span>
              <span aria-hidden="true">·</span>
              <RelativeTime iso={story.publishedAt} />
            </div>

            <Link
              href={`/story/${story.id}`}
              className="mt-3 block rounded-sm font-display text-2xl leading-[1.15] font-medium text-balance outline-none transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-paper focus-visible:ring-2 focus-visible:ring-foreground/60"
            >
              {story.title}
            </Link>

            <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
              {story.summary}
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <a
                href={story.url}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                  "h-9 rounded-lg px-3.5",
                )}
              >
                Read original
                <ExternalLink aria-hidden="true" />
              </a>
              <Link
                href={`/story/${story.id}`}
                className={cn(
                  buttonVariants({ variant: "ghost", size: "sm" }),
                  "h-9 rounded-lg px-3",
                )}
              >
                Open story
              </Link>
              <button
                type="button"
                onClick={() => handleRemove({ story, savedAt: "" })}
                disabled={isPending}
                className={cn(
                  buttonVariants({ variant: "ghost", size: "sm" }),
                  "ml-auto h-9 rounded-lg px-3 text-muted-foreground hover:text-destructive",
                )}
              >
                <BookmarkMinus aria-hidden="true" />
                Remove
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
