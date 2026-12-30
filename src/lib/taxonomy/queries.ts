import "server-only";

import { Query } from "node-appwrite";

import { getAppwriteIds, getReadTablesDB } from "@/lib/appwrite/server";
import type { CatalogSubtopic, CatalogTopic } from "@/lib/preferences/selection";

const TAXONOMY_TTL_MS = 5 * 60_000;

let cachedTaxonomy: { value: CatalogTopic[]; expiresAt: number } | null = null;
let taxonomyInFlight: Promise<CatalogTopic[]> | null = null;

async function loadTaxonomy(): Promise<CatalogTopic[]> {
  const ids = getAppwriteIds();
  const tables = await getReadTablesDB();

  const [topicResult, subtopicResult] = await Promise.all([
    tables.listRows({
      databaseId: ids.databaseId,
      tableId: ids.collections.topics,
      queries: [Query.equal("active", true), Query.orderAsc("sortOrder"), Query.limit(100)],
    }),
    tables.listRows({
      databaseId: ids.databaseId,
      tableId: ids.collections.subtopics,
      queries: [Query.equal("active", true), Query.orderAsc("sortOrder"), Query.limit(100)],
    }),
  ]);

  const subtopicsByTopic = new Map<string, { sortOrder: number; subtopic: CatalogSubtopic }[]>();

  for (const row of subtopicResult.rows) {
    if (row.active !== true || typeof row.topicId !== "string" || typeof row.name !== "string") {
      continue;
    }

    const list = subtopicsByTopic.get(row.topicId) ?? [];
    list.push({
      sortOrder: typeof row.sortOrder === "number" ? row.sortOrder : 0,
      subtopic: {
        id: row.$id,
        name: row.name,
        description: typeof row.description === "string" ? row.description : "",
      },
    });
    subtopicsByTopic.set(row.topicId, list);
  }

  return topicResult.rows
    .filter((row) => row.active === true && typeof row.name === "string")
    .map((row) => ({
      id: row.$id,
      name: row.name,
      description: typeof row.description === "string" ? row.description : "",
      subtopics: (subtopicsByTopic.get(row.$id) ?? [])
        .sort((left, right) => left.sortOrder - right.sortOrder)
        .map((entry) => entry.subtopic),
    }));
}

export async function getTaxonomy(): Promise<CatalogTopic[]> {
  if (cachedTaxonomy && cachedTaxonomy.expiresAt > Date.now()) {
    return cachedTaxonomy.value;
  }

  if (!taxonomyInFlight) {
    taxonomyInFlight = loadTaxonomy()
      .then((value) => {
        cachedTaxonomy = { value, expiresAt: Date.now() + TAXONOMY_TTL_MS };
        return value;
      })
      .finally(() => {
        taxonomyInFlight = null;
      });
  }

  return taxonomyInFlight;
}
