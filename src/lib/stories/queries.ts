import "server-only";

import { Query } from "node-appwrite";

import { normalizeLocalRegion } from "@/lib/preferences/regions";
import { getAppwriteIds, getReadTablesDB } from "@/lib/appwrite/server";
import { matchesLocalNewsRegion, resolveFollowedSubtopicIds } from "@/lib/stories/selection";
import {
  FEED_LIMIT_MAX,
  FEED_LIMIT_MIN,
  FEED_PAGE_SIZE,
  type FeedPage,
  type FeedStory,
  type FeedView,
} from "@/lib/stories/types";
import { getTaxonomy } from "@/lib/taxonomy/queries";

export type FeedQueryInput = {
  view: FeedView;
  topicIds?: readonly string[];
  subtopicIds?: readonly string[];
  localRegion?: string | null;
  cursor?: string | null;
  limit?: number;
};

type TaxonomyNames = {
  topicNames: Map<string, string>;
  subtopicNames: Map<string, string>;
};

function buildTaxonomyNames(taxonomy: Awaited<ReturnType<typeof getTaxonomy>>): TaxonomyNames {
  const topicNames = new Map(taxonomy.map((topic) => [topic.id, topic.name]));
  const subtopicNames = new Map<string, string>();

  for (const topic of taxonomy) {
    for (const subtopic of topic.subtopics) {
      subtopicNames.set(subtopic.id, subtopic.name);
    }
  }

  return { topicNames, subtopicNames };
}

function clampLimit(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) {
    return FEED_PAGE_SIZE;
  }

  return Math.min(FEED_LIMIT_MAX, Math.max(FEED_LIMIT_MIN, Math.floor(value)));
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((item): item is string => typeof item === "string");
}

function compactString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function mapStoryRow(row: Record<string, unknown>, names: TaxonomyNames): FeedStory | null {
  const id = compactString(row.$id);
  const title = compactString(row.title);
  const summary = compactString(row.summary);
  const url = compactString(row.url);
  const sourceName = compactString(row.sourceName);
  const publishedAt =
    typeof row.publishedAt === "string" && !Number.isNaN(Date.parse(row.publishedAt))
      ? row.publishedAt
      : null;
  const keyPoints = stringArray(row.keyPoints)
    .map((point) => point.trim())
    .filter((point) => point.length > 0);

  if (!id || !title || !summary || !url || !sourceName || !publishedAt || keyPoints.length === 0) {
    return null;
  }

  const topicId = typeof row.topicId === "string" ? row.topicId : "";
  const subtopicId = typeof row.subtopicId === "string" ? row.subtopicId : "";
  const imageUrl =
    typeof row.imageUrl === "string" && row.imageUrl.trim() !== "" ? row.imageUrl : null;

  return {
    id,
    title,
    summary,
    keyPoints,
    url,
    sourceName,
    imageUrl,
    topicName: names.topicNames.get(topicId) ?? "",
    subtopicName: names.subtopicNames.get(subtopicId) ?? "",
    publishedAt,
  };
}

export async function getReadyStoryById(storyId: string): Promise<FeedStory | null> {
  if (!/^[A-Za-z0-9._-]{1,36}$/.test(storyId)) {
    return null;
  }

  const ids = getAppwriteIds();
  let row: unknown;

  try {
    row = await getReadTablesDB().getRow({
      databaseId: ids.databaseId,
      tableId: ids.collections.stories,
      rowId: storyId,
    });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 404) {
      return null;
    }

    throw error;
  }

  const record = row as unknown as Record<string, unknown>;

  if (record.status !== "ready") {
    return null;
  }

  const taxonomy = await getTaxonomy();
  return mapStoryRow(record, buildTaxonomyNames(taxonomy));
}

export async function getReadyStoriesByIds(ids: readonly string[]): Promise<FeedStory[]> {
  const uniqueIds = [...new Set(ids.filter((id) => /^[A-Za-z0-9._-]{1,36}$/.test(id)))];

  if (uniqueIds.length === 0) {
    return [];
  }

  const taxonomy = await getTaxonomy();
  const names = buildTaxonomyNames(taxonomy);
  const tables = getReadTablesDB();
  const appwriteIds = getAppwriteIds();
  const stories: FeedStory[] = [];

  for (let index = 0; index < uniqueIds.length; index += 20) {
    const chunk = uniqueIds.slice(index, index + 20);
    const result = await tables.listRows({
      databaseId: appwriteIds.databaseId,
      tableId: appwriteIds.collections.stories,
      queries: [
        Query.equal("status", "ready"),
        Query.equal("$id", chunk),
        Query.limit(chunk.length),
      ],
    });

    for (const row of result.rows) {
      const story = mapStoryRow(row as unknown as Record<string, unknown>, names);

      if (story) {
        stories.push(story);
      }
    }
  }

  return stories;
}

export async function getFeedPage(input: FeedQueryInput): Promise<FeedPage> {
  const limit = clampLimit(input.limit);
  const taxonomy = await getTaxonomy();
  const names = buildTaxonomyNames(taxonomy);

  let followedSubtopicIds: string[] | null = null;
  let localNewsSubtopicIds = new Set<string>();
  const readerRegion = normalizeLocalRegion(input.localRegion);

  if (input.view === "for-you") {
    followedSubtopicIds = resolveFollowedSubtopicIds(taxonomy, {
      topicIds: input.topicIds ?? [],
      subtopicIds: input.subtopicIds ?? [],
    });

    if (followedSubtopicIds.length === 0) {
      return { stories: [], nextCursor: null };
    }

    const localNewsTopic = taxonomy.find(
      (topic) => topic.id === "local-news" || topic.name === "Local News",
    );
    localNewsSubtopicIds = new Set(
      (localNewsTopic?.subtopics ?? []).map((subtopic) => subtopic.id),
    );
  }

  const queries = [Query.equal("status", "ready")];

  if (followedSubtopicIds) {
    queries.push(Query.equal("subtopicId", followedSubtopicIds));
  }

  queries.push(Query.orderDesc("publishedAt"));

  const ids = getAppwriteIds();
  const tables = getReadTablesDB();
  const chunkSize = input.view === "for-you" ? 100 : limit + 1;
  const maxScanIterations = input.view === "for-you" ? 10 : 1;
  const collected: { story: FeedStory; rowId: string }[] = [];
  let scanCursor = input.cursor;
  let exhausted = false;

  for (let iteration = 0; iteration < maxScanIterations; iteration += 1) {
    if (collected.length > limit || exhausted) {
      break;
    }

    const pageQueries = [...queries];

    if (scanCursor) {
      pageQueries.push(Query.cursorAfter(scanCursor));
    }

    pageQueries.push(Query.limit(chunkSize));

    const result = await tables.listRows({
      databaseId: ids.databaseId,
      tableId: ids.collections.stories,
      queries: pageQueries,
    });
    const rows = result.rows;

    if (rows.length === 0) {
      exhausted = true;
      break;
    }

    for (const row of rows) {
      const record = row as unknown as Record<string, unknown>;
      const story = mapStoryRow(record, names);

      if (!story) {
        continue;
      }

      const subtopicId = typeof record.subtopicId === "string" ? record.subtopicId : "";

      if (
        localNewsSubtopicIds.has(subtopicId) &&
        !matchesLocalNewsRegion(
          typeof record.region === "string" ? record.region : null,
          readerRegion,
        )
      ) {
        continue;
      }

      collected.push({ story, rowId: row.$id });

      if (collected.length > limit) {
        break;
      }
    }

    scanCursor = rows[rows.length - 1].$id;

    if (rows.length < chunkSize) {
      exhausted = true;
    }
  }

  const pageEntries = collected.slice(0, limit);
  const hasMore = collected.length > limit;
  const lastEntry = pageEntries[pageEntries.length - 1];

  return {
    stories: pageEntries.map((entry) => entry.story),
    nextCursor: hasMore && lastEntry ? lastEntry.rowId : null,
  };
}
