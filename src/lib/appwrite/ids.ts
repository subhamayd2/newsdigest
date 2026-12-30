export const DEFAULT_DATABASE_ID = "news_digest";

export const DEFAULT_COLLECTION_IDS = {
  topics: "topics",
  subtopics: "subtopics",
  interests: "interests",
  sources: "sources",
  stories: "stories",
  preferences: "preferences",
  bookmarks: "bookmarks",
} as const;

export type CollectionKey = keyof typeof DEFAULT_COLLECTION_IDS;

export type AppwriteIds = {
  databaseId: string;
  collections: Record<CollectionKey, string>;
};

const COLLECTION_ENV_KEYS: Record<CollectionKey, string> = {
  topics: "APPWRITE_TOPICS_COLLECTION_ID",
  subtopics: "APPWRITE_SUBTOPICS_COLLECTION_ID",
  interests: "APPWRITE_INTERESTS_COLLECTION_ID",
  sources: "APPWRITE_SOURCES_COLLECTION_ID",
  stories: "APPWRITE_STORIES_COLLECTION_ID",
  preferences: "APPWRITE_PREFERENCES_COLLECTION_ID",
  bookmarks: "APPWRITE_BOOKMARKS_COLLECTION_ID",
};

/**
 * Resolves database/table IDs, falling back to the defaults provisioned by
 * scripts/setup-appwrite.ts. Kept free of server-only imports so setup scripts
 * can share it.
 */
export function resolveAppwriteIds(
  source: Record<string, string | undefined> = process.env,
): AppwriteIds {
  const collections = {} as Record<CollectionKey, string>;

  for (const key of Object.keys(DEFAULT_COLLECTION_IDS) as CollectionKey[]) {
    collections[key] = source[COLLECTION_ENV_KEYS[key]]?.trim() || DEFAULT_COLLECTION_IDS[key];
  }

  return {
    databaseId: source.APPWRITE_DATABASE_ID?.trim() || DEFAULT_DATABASE_ID,
    collections,
  };
}
