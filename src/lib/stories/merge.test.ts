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

function entry(id: string, publishedAt: number, stream: "a" | "b" | "c"): MergeEntry {
  const item = story(id);
  return {
    story: { ...item, publishedAt: new Date(publishedAt).toISOString() },
    rowId: id,
    publishedAt,
    stream,
  };
}

const emptyCursor = { a: null, b: null, c: null };

test("merges streams newest first and advances each stream cursor", () => {
  const result = mergeFeedStreams(
    [entry("a1", 300, "a"), entry("a2", 100, "a"), entry("b1", 200, "b"), entry("c1", 250, "c")],
    3,
    emptyCursor,
  );

  assert.deepEqual(
    result.stories.map((item) => item.id),
    ["a1", "c1", "b1"],
  );
  assert.deepEqual(result.nextCursor, { a: "a1", b: "b1", c: "c1" });
});

test("keeps same-timestamp entries stable within a stream and puts A then B then C", () => {
  const result = mergeFeedStreams(
    [entry("a1", 100, "a"), entry("a2", 100, "a"), entry("b1", 100, "b"), entry("c1", 100, "c")],
    2,
    emptyCursor,
  );

  assert.deepEqual(
    result.stories.map((item) => item.id),
    ["a1", "a2"],
  );
  assert.deepEqual(result.nextCursor, { a: "a2", b: null, c: null });
});

test("dedupes duplicate story IDs across streams and advances the skipped stream cursor", () => {
  const duplicateA = entry("shared-story", 200, "a");
  const duplicateC = entry("shared-story", 200, "c");
  const result = mergeFeedStreams(
    [duplicateA, entry("a2", 100, "a"), entry("a3", 50, "a"), duplicateC, entry("c1", 150, "c")],
    3,
    emptyCursor,
  );

  assert.deepEqual(
    result.stories.map((item) => item.id),
    ["shared-story", "c1", "a2"],
  );
  assert.deepEqual(result.nextCursor, { a: "a2", b: null, c: "c1" });
});

test("preserves the cursor of a stream that contributed no rows to the page", () => {
  const result = mergeFeedStreams([entry("a1", 300, "a"), entry("a2", 200, "a")], 1, {
    a: "old-a",
    b: "old-b",
    c: "old-c",
  });

  assert.deepEqual(
    result.stories.map((item) => item.id),
    ["a1"],
  );
  assert.deepEqual(result.nextCursor, { a: "a1", b: "old-b", c: "old-c" });
});

test("returns no next cursor when everything fits on one page", () => {
  const result = mergeFeedStreams(
    [entry("a1", 200, "a"), entry("b1", 100, "b"), entry("c1", 150, "c")],
    10,
    emptyCursor,
  );

  assert.deepEqual(
    result.stories.map((item) => item.id),
    ["a1", "c1", "b1"],
  );
  assert.equal(result.nextCursor, null);
});
