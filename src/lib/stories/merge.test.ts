import assert from "node:assert/strict";
import test from "node:test";

import { mergeFeedStreams, type MergeEntry } from "@/lib/stories/merge";
import type { FeedStory } from "@/lib/stories/types";

function story(id: string): FeedStory {
  return {
    id,
    title: id,
    summary: id,
    keyPoints: [id],
    url: `https://example.com/${id}`,
    sourceName: "Source",
    imageUrl: null,
    topicName: "Topic",
    subtopicName: "Subtopic",
    publishedAt: "2026-01-01T00:00:00.000Z",
  };
}

function entry(id: string, publishedAt: number, stream: "a" | "b"): MergeEntry {
  const item = story(id);
  return {
    story: { ...item, publishedAt: new Date(publishedAt).toISOString() },
    rowId: id,
    publishedAt,
    stream,
  };
}

test("merges streams newest first and advances each stream cursor", () => {
  const result = mergeFeedStreams(
    [entry("a1", 300, "a"), entry("a2", 100, "a")],
    [entry("b1", 200, "b")],
    2,
    { a: null, b: null },
  );

  assert.deepEqual(
    result.stories.map((item) => item.id),
    ["a1", "b1"],
  );
  assert.deepEqual(result.nextCursor, { a: "a1", b: "b1" });
});

test("keeps same-timestamp entries stable within a stream and puts stream A first", () => {
  const result = mergeFeedStreams(
    [entry("a1", 100, "a"), entry("a2", 100, "a")],
    [entry("b1", 100, "b")],
    1,
    { a: null, b: null },
  );

  assert.deepEqual(
    result.stories.map((item) => item.id),
    ["a1"],
  );
  assert.deepEqual(result.nextCursor, { a: "a1", b: null });

  const next = mergeFeedStreams(
    [entry("a2", 100, "a")],
    [entry("b1", 100, "b")],
    10,
    result.nextCursor ?? { a: null, b: null },
  );
  assert.deepEqual(
    next.stories.map((item) => item.id),
    ["a2", "b1"],
  );
  assert.equal(next.nextCursor, null);
});

test("preserves the cursor of a stream that contributed no rows to the page", () => {
  const result = mergeFeedStreams([entry("a1", 300, "a"), entry("a2", 200, "a")], [], 1, {
    a: "old-a",
    b: "old-b",
  });

  assert.deepEqual(
    result.stories.map((item) => item.id),
    ["a1"],
  );
  assert.deepEqual(result.nextCursor, { a: "a1", b: "old-b" });
});

test("returns no next cursor when everything fits on one page", () => {
  const result = mergeFeedStreams([entry("a1", 200, "a")], [entry("b1", 100, "b")], 10, {
    a: null,
    b: null,
  });

  assert.deepEqual(
    result.stories.map((item) => item.id),
    ["a1", "b1"],
  );
  assert.equal(result.nextCursor, null);
});
