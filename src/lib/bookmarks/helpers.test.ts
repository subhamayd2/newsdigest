import assert from "node:assert/strict";
import test from "node:test";

import { isValidStoryId, orderBookmarkedStories } from "@/lib/bookmarks/helpers";

const stories = [
  { id: "story-a", title: "A" },
  { id: "story-b", title: "B" },
];

test("validates story IDs", () => {
  assert.equal(isValidStoryId("6b3397880036a6c6c691"), true);
  assert.equal(isValidStoryId("fixture-local-library-hours"), true);
  assert.equal(isValidStoryId(""), false);
  assert.equal(isValidStoryId("bad id"), false);
  assert.equal(isValidStoryId("a".repeat(37)), false);
  assert.equal(isValidStoryId(42), false);
});

test("orders saved stories newest-saved first and skips orphans", () => {
  const result = orderBookmarkedStories(
    [
      { storyId: "story-b", createdAt: "2026-01-02T00:00:00.000Z" },
      { storyId: "missing-story", createdAt: "2026-01-01T12:00:00.000Z" },
      { storyId: "story-a", createdAt: "2026-01-01T00:00:00.000Z" },
    ],
    stories,
  );

  assert.deepEqual(result, [
    { story: stories[1], savedAt: "2026-01-02T00:00:00.000Z" },
    { story: stories[0], savedAt: "2026-01-01T00:00:00.000Z" },
  ]);
});

test("returns no saved entries for an empty bookmark list", () => {
  assert.deepEqual(orderBookmarkedStories([], stories), []);
});
