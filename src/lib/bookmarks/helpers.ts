export const STORY_ID_PATTERN = /^[A-Za-z0-9._-]{1,36}$/;

export function isValidStoryId(value: unknown): value is string {
  return typeof value === "string" && STORY_ID_PATTERN.test(value);
}

export type SetBookmarkResult =
  | { ok: true; bookmarked: boolean }
  | {
      ok: false;
      reason: "unauthenticated" | "unavailable" | "invalid" | "failed";
      error: string;
    };

export type BookmarkReference = {
  storyId: string;
  createdAt: string;
};

/**
 * Joins bookmark rows to ready stories newest-saved-first and silently skips
 * bookmarks whose story was removed or is no longer ready.
 */
export function orderBookmarkedStories<T extends { id: string }>(
  bookmarks: readonly BookmarkReference[],
  stories: readonly T[],
): { story: T; savedAt: string }[] {
  const storyById = new Map(stories.map((story) => [story.id, story]));

  return bookmarks.flatMap((bookmark) => {
    const story = storyById.get(bookmark.storyId);
    return story ? [{ story, savedAt: bookmark.createdAt }] : [];
  });
}
