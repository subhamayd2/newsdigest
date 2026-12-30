import type { FeedStory } from "@/lib/stories/types";

export type MergeEntry = {
  story: FeedStory;
  rowId: string;
  publishedAt: number;
  stream: "a" | "b";
};

export type MergeCursor = {
  a: string | null;
  b: string | null;
};

export type MergedFeedPage = {
  stories: FeedStory[];
  nextCursor: MergeCursor | null;
};

/**
 * Merges two independently paged streams (non-local stories and regional
 * Local News stories) newest-first. Ties preserve each stream's own Appwrite
 * order and put stream A first, so per-stream cursorAfter pagination never
 * drops a same-timestamp row.
 */
export function mergeFeedStreams(
  nonLocalEntries: readonly MergeEntry[],
  localEntries: readonly MergeEntry[],
  limit: number,
  previousCursor: MergeCursor,
): MergedFeedPage {
  const merged = [...nonLocalEntries, ...localEntries].sort((left, right) => {
    if (left.publishedAt !== right.publishedAt) {
      return right.publishedAt - left.publishedAt;
    }

    if (left.stream !== right.stream) {
      return left.stream === "a" ? -1 : 1;
    }

    return 0;
  });

  const pageEntries = merged.slice(0, limit);
  const hasMore = merged.length > limit;
  let lastA = previousCursor.a;
  let lastB = previousCursor.b;

  for (const entry of pageEntries) {
    if (entry.stream === "a") {
      lastA = entry.rowId;
    } else {
      lastB = entry.rowId;
    }
  }

  return {
    stories: pageEntries.map((entry) => entry.story),
    nextCursor: hasMore ? { a: lastA, b: lastB } : null,
  };
}
