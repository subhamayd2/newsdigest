import "server-only";

import { Query } from "node-appwrite";

import { DEFAULT_LOCAL_REGION } from "@/lib/preferences/regions";
import { getAppwriteIds, getReadTablesDB } from "@/lib/appwrite/server";
import { decodeFeedCursor, encodeFeedCursor } from "@/lib/stories/cursor";
import { resolveFollowedSubtopicIds } from "@/lib/stories/selection";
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

type StreamEntry = {
  story: FeedStory;
  rowId: string;
  publishedAt: number;
  stream: "a" | "b";
};

function mapStreamEntry(row: unknown, names: TaxonomyNames, stream: "a" | "b"): StreamEntry | null {
  const story = mapStoryRow(row as Record<string, unknown>, names);

  if (!story) {
    return null;
  }

  return {
    story,
    rowId: story.id,
    publishedAt: Date.parse(story.publishedAt),
    stream,
  };
}

function compareStreamEntries(left: StreamEntry, right: StreamEntry): number {
  if (left.publishedAt !== right.publishedAt) {
    return right.publishedAt - left.publishedAt;
  }

  return right.story.id.localeCompare(left.story.id);
}

async function fetchStoryStream(options: {
  queries: string[];
  cursor: string | null;
  chunkSize: number;
  names: TaxonomyNames;
  stream: "a" | "b";
}): Promise<StreamEntry[]> {
  const ids = getAppwriteIds();
  const queries = [...options.queries, Query.orderDesc("publishedAt")];

  if (options.cursor) {
    queries.push(Query.cursorAfter(options.cursor));
  }

  queries.push(Query.limit(options.chunkSize));

  const result = await getReadTablesDB().listRows({
    databaseId: ids.databaseId,
    tableId: ids.collections.stories,
    queries,
  });

  return result.rows.flatMap((row) => {
    const entry = mapStreamEntry(row, options.names, options.stream);
    return entry ? [entry] : [];
  });
}

export async function getFeedPage(input: FeedQueryInput): Promise<FeedPage> {
  const limit = clampLimit(input.limit);
  const taxonomy = await getTaxonomy();
  const names = buildTaxonomyNames(taxonomy);
  const parsedCursor = input.cursor ? decodeFeedCursor(input.cursor) : null;

  if (input.view === "top") {
    const entries = await fetchStoryStream({
      queries: [Query.equal("status", "ready")],
      cursor: parsedCursor?.a ?? null,
      chunkSize: limit + 1,
      names,
      stream: "a",
    });
    const page = entries.slice(0, limit);
    const hasMore = entries.length > limit;
    const last = page[page.length - 1];

    return {
      stories: page.map((entry) => entry.story),
      nextCursor: hasMore && last ? encodeFeedCursor({ a: last.rowId, b: null }) : null,
    };
  }

  const followedSubtopicIds = resolveFollowedSubtopicIds(taxonomy, {
    topicIds: input.topicIds ?? [],
    subtopicIds: input.subtopicIds ?? [],
  });

  if (followedSubtopicIds.length === 0) {
    return { stories: [], nextCursor: null };
  }

  const localNewsTopic = taxonomy.find(
    (topic) => topic.id === "local-news" || topic.name === "Local News",
  );
  const localNewsSubtopicIds = new Set(
    (localNewsTopic?.subtopics ?? []).map((subtopic) => subtopic.id),
  );
  const localSubtopicIds = followedSubtopicIds.filter((id) => localNewsSubtopicIds.has(id));
  const nonLocalSubtopicIds = followedSubtopicIds.filter((id) => !localNewsSubtopicIds.has(id));
  const readerRegion =
    typeof input.localRegion === "string" && input.localRegion.trim() !== ""
      ? input.localRegion.trim()
      : DEFAULT_LOCAL_REGION;

  if (nonLocalSubtopicIds.length === 0) {
    const entries = await fetchStoryStream({
      queries: [
        Query.equal("status", "ready"),
        Query.equal("subtopicId", localSubtopicIds),
        Query.equal("region", readerRegion),
      ],
      cursor: parsedCursor?.b ?? null,
      chunkSize: limit + 1,
      names,
      stream: "b",
    });
    const page = entries.slice(0, limit);
    const hasMore = entries.length > limit;
    const last = page[page.length - 1];

    return {
      stories: page.map((entry) => entry.story),
      nextCursor: hasMore && last ? encodeFeedCursor({ a: null, b: last.rowId }) : null,
    };
  }

  if (localSubtopicIds.length === 0) {
    const entries = await fetchStoryStream({
      queries: [Query.equal("status", "ready"), Query.equal("subtopicId", nonLocalSubtopicIds)],
      cursor: parsedCursor?.a ?? null,
      chunkSize: limit + 1,
      names,
      stream: "a",
    });
    const page = entries.slice(0, limit);
    const hasMore = entries.length > limit;
    const last = page[page.length - 1];

    return {
      stories: page.map((entry) => entry.story),
      nextCursor: hasMore && last ? encodeFeedCursor({ a: last.rowId, b: null }) : null,
    };
  }

  const [nonLocalEntries, localEntries] = await Promise.all([
    fetchStoryStream({
      queries: [Query.equal("status", "ready"), Query.equal("subtopicId", nonLocalSubtopicIds)],
      cursor: parsedCursor?.a ?? null,
      chunkSize: limit + 1,
      names,
      stream: "a",
    }),
    fetchStoryStream({
      queries: [
        Query.equal("status", "ready"),
        Query.equal("subtopicId", localSubtopicIds),
        Query.equal("region", readerRegion),
      ],
      cursor: parsedCursor?.b ?? null,
      chunkSize: limit + 1,
      names,
      stream: "b",
    }),
  ]);

  const merged = [...nonLocalEntries, ...localEntries].sort(compareStreamEntries);
  const pageEntries = merged.slice(0, limit);
  const hasMore = merged.length > limit;
  let lastA = parsedCursor?.a ?? null;
  let lastB = parsedCursor?.b ?? null;

  for (const entry of pageEntries) {
    if (entry.stream === "a") {
      lastA = entry.rowId;
    } else {
      lastB = entry.rowId;
    }
  }

  return {
    stories: pageEntries.map((entry) => entry.story),
    nextCursor: hasMore ? encodeFeedCursor({ a: lastA, b: lastB }) : null,
  };
}
