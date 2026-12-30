import "server-only";

import { Query } from "node-appwrite";

import { getAppwriteIds, getReadTablesDB } from "@/lib/appwrite/server";
import { orderBookmarkedStories, type BookmarkReference } from "@/lib/bookmarks/helpers";
import { getReadyStoriesByIds } from "@/lib/stories/queries";
import type { FeedStory } from "@/lib/stories/types";

export type SavedStoryEntry = {
  story: FeedStory;
  savedAt: string;
};

async function listBookmarkRowsForUser(userId: string): Promise<BookmarkReference[]> {
  const ids = getAppwriteIds();
  const tables = await getReadTablesDB();
  const references: BookmarkReference[] = [];
  let cursor: string | undefined;

  for (let page = 0; page < 20; page += 1) {
    const result = await tables.listRows({
      databaseId: ids.databaseId,
      tableId: ids.collections.bookmarks,
      queries: [
        Query.equal("userId", userId),
        Query.orderDesc("createdAt"),
        Query.limit(100),
        ...(cursor ? [Query.cursorAfter(cursor)] : []),
      ],
    });

    for (const row of result.rows) {
      if (typeof row.storyId === "string" && typeof row.createdAt === "string") {
        references.push({ storyId: row.storyId, createdAt: row.createdAt });
      }
    }

    if (result.rows.length < 100) {
      break;
    }

    cursor = result.rows[result.rows.length - 1].$id;
  }

  return references;
}

export async function getBookmarkedStoryIdsForUser(userId: string): Promise<string[]> {
  const references = await listBookmarkRowsForUser(userId);
  return references.map((reference) => reference.storyId);
}

export async function getSavedStoriesForUser(userId: string): Promise<SavedStoryEntry[]> {
  const references = await listBookmarkRowsForUser(userId);

  if (references.length === 0) {
    return [];
  }

  const stories = await getReadyStoriesByIds(references.map((reference) => reference.storyId));
  return orderBookmarkedStories(references, stories);
}
