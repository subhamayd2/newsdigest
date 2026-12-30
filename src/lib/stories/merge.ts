import type { FeedStory } from "@/lib/stories/types";

export type FeedStreamKey = "a" | "b" | "c";

const STREAM_ORDER: Record<FeedStreamKey, number> = { a: 0, b: 1, c: 2 };

export type MergeEntry = {
  story: FeedStory;
  rowId: string;
  publishedAt: number;
  stream: FeedStreamKey;
};

export type MergeCursor = Record<FeedStreamKey, string | null>;

export type MergedFeedPage = {
  stories: FeedStory[];
  nextCursor: MergeCursor | null;
};

/**
 * Merges independently paged streams (curated non-local, regional Local News,
 * custom interests) newest-first. Ties preserve each stream's own Appwrite
 * order and follow A → B → C priority, so per-stream cursorAfter pagination
 * never drops a same-timestamp row. Duplicate story IDs are skipped globally
 * while their stream cursors still advance past the skipped row.
 */
export function mergeFeedStreams(
  entries: readonly MergeEntry[],
  limit: number,
  previousCursor: MergeCursor,
): MergedFeedPage {
  const merged = [...entries].sort((left, right) => {
    if (left.publishedAt !== right.publishedAt) {
      return right.publishedAt - left.publishedAt;
    }

    if (left.stream !== right.stream) {
      return STREAM_ORDER[left.stream] - STREAM_ORDER[right.stream];
    }

    return 0;
  });

  const cursor: MergeCursor = { ...previousCursor };
  const seen = new Set<string>();
  const page: FeedStory[] = [];
  let consumed = 0;

  for (const entry of merged) {
    if (page.length >= limit) {
      break;
    }

    consumed += 1;
    cursor[entry.stream] = entry.rowId;

    if (seen.has(entry.story.id)) {
      continue;
    }

    seen.add(entry.story.id);
    page.push(entry.story);
  }

  return {
    stories: page,
    nextCursor: consumed < merged.length ? cursor : null,
  };
}
