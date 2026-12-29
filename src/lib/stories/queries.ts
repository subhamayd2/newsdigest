import "server-only";

import { Query } from "node-appwrite";

import { getAppwriteIds, getReadTablesDB } from "@/lib/appwrite/server";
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
  cursor?: string | null;
  limit?: number;
};

type TaxonomyNames = {
  topicNames: Map<string, string>;
  subtopicNames: Map<string, string>;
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

export async function getFeedPage(input: FeedQueryInput): Promise<FeedPage> {
  const limit = clampLimit(input.limit);
  const taxonomy = await getTaxonomy();
  const topicNames = new Map(taxonomy.map((topic) => [topic.id, topic.name]));
  const subtopicNames = new Map<string, string>();

  for (const topic of taxonomy) {
    for (const subtopic of topic.subtopics) {
      subtopicNames.set(subtopic.id, subtopic.name);
    }
  }

  let followedSubtopicIds: string[] | null = null;

  if (input.view === "for-you") {
    followedSubtopicIds = resolveFollowedSubtopicIds(taxonomy, {
      topicIds: input.topicIds ?? [],
      subtopicIds: input.subtopicIds ?? [],
    });

    if (followedSubtopicIds.length === 0) {
      return { stories: [], nextCursor: null };
    }
  }

  const queries = [Query.equal("status", "ready")];

  if (followedSubtopicIds) {
    queries.push(Query.equal("subtopicId", followedSubtopicIds));
  }

  queries.push(Query.orderDesc("publishedAt"));

  if (input.cursor) {
    queries.push(Query.cursorAfter(input.cursor));
  }

  queries.push(Query.limit(limit + 1));

  const ids = getAppwriteIds();
  const result = await getReadTablesDB().listRows({
    databaseId: ids.databaseId,
    tableId: ids.collections.stories,
    queries,
  });

  const rows = result.rows.slice(0, limit);
  const names: TaxonomyNames = { topicNames, subtopicNames };
  const stories = rows.flatMap((row) => {
    const story = mapStoryRow(row as unknown as Record<string, unknown>, names);
    return story ? [story] : [];
  });
  const hasMore = result.rows.length > limit;
  const lastRow = rows[rows.length - 1];

  return {
    stories,
    nextCursor: hasMore && lastRow ? lastRow.$id : null,
  };
}
