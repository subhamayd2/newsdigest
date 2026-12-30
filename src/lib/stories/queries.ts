import "server-only";

import { Query } from "node-appwrite";

import { getAppwriteIds, getReadTablesDB } from "@/lib/appwrite/server";
import { getActiveInterests, type ActiveInterest } from "@/lib/interests/queries";
import { DEFAULT_LOCAL_REGION } from "@/lib/preferences/regions";
import { decodeFeedCursor, encodeFeedCursor } from "@/lib/stories/cursor";
import { mergeFeedStreams, type MergeEntry } from "@/lib/stories/merge";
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
  customInterestSlugs?: readonly string[];
  cursor?: string | null;
  limit?: number;
};

type StoryNames = {
  topicNames: Map<string, string>;
  subtopicNames: Map<string, string>;
  interestNames: Map<string, string>;
};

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

function buildTaxonomyNames(taxonomy: Awaited<ReturnType<typeof getTaxonomy>>): {
  topicNames: Map<string, string>;
  subtopicNames: Map<string, string>;
} {
  const topicNames = new Map(taxonomy.map((topic) => [topic.id, topic.name]));
  const subtopicNames = new Map<string, string>();

  for (const topic of taxonomy) {
    for (const subtopic of topic.subtopics) {
      subtopicNames.set(subtopic.id, subtopic.name);
    }
  }

  return { topicNames, subtopicNames };
}

async function loadStoryNames(
  taxonomy: Awaited<ReturnType<typeof getTaxonomy>>,
): Promise<{ names: StoryNames; activeInterests: ActiveInterest[] }> {
  const taxonomyNames = buildTaxonomyNames(taxonomy);
  const activeInterests = await getActiveInterests();

  return {
    names: {
      ...taxonomyNames,
      interestNames: new Map(activeInterests.map((interest) => [interest.slug, interest.label])),
    },
    activeInterests,
  };
}

function mapStoryRow(row: Record<string, unknown>, names: StoryNames): FeedStory | null {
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
  const interestSlug =
    typeof row.interestSlug === "string" && row.interestSlug.trim() !== ""
      ? row.interestSlug.trim()
      : null;
  const imageUrl =
    typeof row.imageUrl === "string" && row.imageUrl.trim() !== "" ? row.imageUrl : null;
  const interestName = interestSlug ? names.interestNames.get(interestSlug) : undefined;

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
    ...(interestName ? { interestName } : {}),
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
    const tables = await getReadTablesDB();
    row = await tables.getRow({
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
  const { names } = await loadStoryNames(taxonomy);
  return mapStoryRow(record, names);
}

export async function getReadyStoriesByIds(ids: readonly string[]): Promise<FeedStory[]> {
  const uniqueIds = [...new Set(ids.filter((id) => /^[A-Za-z0-9._-]{1,36}$/.test(id)))];

  if (uniqueIds.length === 0) {
    return [];
  }

  const taxonomy = await getTaxonomy();
  const { names } = await loadStoryNames(taxonomy);
  const tables = await getReadTablesDB();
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

function mapStreamEntry(
  row: unknown,
  names: StoryNames,
  stream: "a" | "b" | "c",
): MergeEntry | null {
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

async function fetchStoryStream(options: {
  queries: string[];
  cursor: string | null;
  chunkSize: number;
  names: StoryNames;
  stream: "a" | "b" | "c";
  skipInactiveInterest?: boolean;
}): Promise<MergeEntry[]> {
  const ids = getAppwriteIds();
  const queries = [...options.queries, Query.orderDesc("publishedAt")];

  if (options.cursor) {
    queries.push(Query.cursorAfter(options.cursor));
  }

  queries.push(Query.limit(options.chunkSize));

  const tables = await getReadTablesDB();
  const result = await tables.listRows({
    databaseId: ids.databaseId,
    tableId: ids.collections.stories,
    queries,
  });

  return result.rows.flatMap((row) => {
    if (options.skipInactiveInterest) {
      const interestSlug = typeof row.interestSlug === "string" ? row.interestSlug.trim() : "";

      if (interestSlug && !options.names.interestNames.has(interestSlug)) {
        return [];
      }
    }

    const entry = mapStreamEntry(row, options.names, options.stream);
    return entry ? [entry] : [];
  });
}

export async function getFeedPage(input: FeedQueryInput): Promise<FeedPage> {
  const limit = clampLimit(input.limit);
  const taxonomy = await getTaxonomy();
  const { names, activeInterests } = await loadStoryNames(taxonomy);
  const parsedCursor = input.cursor ? decodeFeedCursor(input.cursor) : null;

  if (input.view === "top") {
    const entries = await fetchStoryStream({
      queries: [Query.equal("status", "ready")],
      cursor: parsedCursor?.a ?? null,
      chunkSize: limit + 1,
      names,
      stream: "a",
      skipInactiveInterest: true,
    });
    const page = entries.slice(0, limit);
    const hasMore = entries.length > limit;
    const last = page[page.length - 1];

    return {
      stories: page.map((entry) => entry.story),
      nextCursor: hasMore && last ? encodeFeedCursor({ a: last.rowId, b: null, c: null }) : null,
    };
  }

  const followedSubtopicIds = resolveFollowedSubtopicIds(taxonomy, {
    topicIds: input.topicIds ?? [],
    subtopicIds: input.subtopicIds ?? [],
  });
  const followedCustomSlugs = new Set(
    (input.customInterestSlugs ?? [])
      .map((slug) => (typeof slug === "string" ? slug.trim() : ""))
      .filter((slug) => slug.length > 0),
  );
  const customSourceIds = [
    ...new Set(
      activeInterests.flatMap((interest) =>
        followedCustomSlugs.has(interest.slug) && interest.sourceId ? [interest.sourceId] : [],
      ),
    ),
  ];

  if (followedSubtopicIds.length === 0 && customSourceIds.length === 0) {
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
  const previousCursor = {
    a: parsedCursor?.a ?? null,
    b: parsedCursor?.b ?? null,
    c: parsedCursor?.c ?? null,
  };
  const fetches: Promise<MergeEntry[]>[] = [];
  const streamEntries: MergeEntry[] = [];

  if (nonLocalSubtopicIds.length > 0) {
    fetches.push(
      fetchStoryStream({
        queries: [
          Query.equal("status", "ready"),
          Query.equal("subtopicId", nonLocalSubtopicIds),
          Query.isNull("interestSlug"),
        ],
        cursor: previousCursor.a,
        chunkSize: limit + 1,
        names,
        stream: "a",
      }).then((entries) => {
        streamEntries.push(...entries);
        return entries;
      }),
    );
  }

  if (localSubtopicIds.length > 0) {
    fetches.push(
      fetchStoryStream({
        queries: [
          Query.equal("status", "ready"),
          Query.equal("subtopicId", localSubtopicIds),
          Query.equal("region", readerRegion),
          Query.isNull("interestSlug"),
        ],
        cursor: previousCursor.b,
        chunkSize: limit + 1,
        names,
        stream: "b",
      }).then((entries) => {
        streamEntries.push(...entries);
        return entries;
      }),
    );
  }

  if (customSourceIds.length > 0) {
    fetches.push(
      fetchStoryStream({
        queries: [Query.equal("status", "ready"), Query.equal("sourceId", customSourceIds)],
        cursor: previousCursor.c,
        chunkSize: limit + 1,
        names,
        stream: "c",
      }).then((entries) => {
        streamEntries.push(...entries);
        return entries;
      }),
    );
  }

  if (fetches.length === 0) {
    return { stories: [], nextCursor: null };
  }

  await Promise.all(fetches);

  const merged = mergeFeedStreams(streamEntries, limit, previousCursor);

  return {
    stories: merged.stories,
    nextCursor: merged.nextCursor ? encodeFeedCursor(merged.nextCursor) : null,
  };
}
