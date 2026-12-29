import { Query } from "node-appwrite";

import type { ProcessConfig } from "./config.js";
import type {
  ProcessTables,
  SourceRef,
  Taxonomy,
  TaxonomySubtopic,
  TaxonomyTopic,
} from "./types.js";

export async function loadTaxonomy(
  tables: ProcessTables,
  config: ProcessConfig,
): Promise<Taxonomy> {
  const [topicResult, subtopicResult] = await Promise.all([
    tables.listRows({
      databaseId: config.databaseId,
      tableId: config.topicsTableId,
      queries: [Query.equal("active", true), Query.orderAsc("sortOrder"), Query.limit(100)],
    }),
    tables.listRows({
      databaseId: config.databaseId,
      tableId: config.subtopicsTableId,
      queries: [Query.equal("active", true), Query.orderAsc("sortOrder"), Query.limit(100)],
    }),
  ]);

  const topics: TaxonomyTopic[] = [];
  const topicById = new Map<string, TaxonomyTopic>();
  const subtopicById = new Map<string, TaxonomySubtopic>();

  for (const row of topicResult.rows) {
    if (row.active !== true || typeof row.name !== "string") {
      continue;
    }

    const topic: TaxonomyTopic = {
      id: row.$id,
      name: row.name,
      description: typeof row.description === "string" ? row.description : "",
      subtopics: [],
    };
    topics.push(topic);
    topicById.set(topic.id, topic);
  }

  for (const row of subtopicResult.rows) {
    if (row.active !== true || typeof row.name !== "string" || typeof row.topicId !== "string") {
      continue;
    }

    const parent = topicById.get(row.topicId);

    if (!parent) {
      continue;
    }

    const subtopic: TaxonomySubtopic = {
      id: row.$id,
      name: row.name,
      description: typeof row.description === "string" ? row.description : "",
      keywords: Array.isArray(row.keywords)
        ? row.keywords.filter((keyword): keyword is string => typeof keyword === "string")
        : [],
      topicId: row.topicId,
    };

    parent.subtopics.push(subtopic);
    subtopicById.set(subtopic.id, subtopic);
  }

  return { topics, topicById, subtopicById };
}

export async function loadSources(
  tables: ProcessTables,
  config: ProcessConfig,
): Promise<Map<string, SourceRef>> {
  const result = await tables.listRows({
    databaseId: config.databaseId,
    tableId: config.sourcesTableId,
    queries: [Query.limit(100)],
  });
  const sources = new Map<string, SourceRef>();

  for (const row of result.rows) {
    if (typeof row.name !== "string" || typeof row.defaultSubtopicId !== "string") {
      continue;
    }

    sources.set(row.$id, {
      id: row.$id,
      name: row.name,
      defaultSubtopicId: row.defaultSubtopicId,
      active: row.active === true,
    });
  }

  return sources;
}
