import { loadEnvConfig } from "@next/env";
import { Client, TablesDB } from "node-appwrite";
import { z } from "zod";

import { resolveAppwriteIds } from "../src/lib/appwrite/ids";
import { TAXONOMY_SEED } from "./seed-data/taxonomy";

loadEnvConfig(process.cwd());

const setupEnvSchema = z.object({
  NEXT_PUBLIC_APPWRITE_ENDPOINT: z.url(),
  NEXT_PUBLIC_APPWRITE_PROJECT_ID: z.string().trim().min(1),
  APPWRITE_SETUP_API_KEY: z.string().trim().min(1),
});

type SetupEnv = z.infer<typeof setupEnvSchema>;

function parseSetupEnv(): SetupEnv {
  const parsed = setupEnvSchema.safeParse({
    NEXT_PUBLIC_APPWRITE_ENDPOINT: process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT,
    NEXT_PUBLIC_APPWRITE_PROJECT_ID: process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID,
    APPWRITE_SETUP_API_KEY: process.env.APPWRITE_SETUP_API_KEY,
  });

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid setup environment. Check .env.local against .env.example. ${details}`);
  }

  return parsed.data;
}

function validateSeed(): { topicCount: number; subtopicCount: number } {
  if (TAXONOMY_SEED.length !== 15) {
    throw new Error(`Expected 15 topics, found ${TAXONOMY_SEED.length}.`);
  }

  const topicSlugs = new Set<string>();
  const subtopicIds = new Set<string>();
  const slugPattern = /^[a-z0-9-]+$/;

  for (const [topicIndex, topic] of TAXONOMY_SEED.entries()) {
    if (!slugPattern.test(topic.slug)) {
      throw new Error(`Invalid topic slug "${topic.slug}".`);
    }
    if (topicSlugs.has(topic.slug)) {
      throw new Error(`Duplicate topic slug "${topic.slug}".`);
    }
    if (topic.name.length > 80) {
      throw new Error(`Topic name too long: "${topic.name}".`);
    }
    if (topic.description.length > 500) {
      throw new Error(`Topic description too long: "${topic.name}".`);
    }
    if (topic.subtopics.length === 0) {
      throw new Error(`Topic "${topic.slug}" has no subtopics.`);
    }

    topicSlugs.add(topic.slug);

    for (const [subtopicIndex, subtopic] of topic.subtopics.entries()) {
      if (!slugPattern.test(subtopic.slug)) {
        throw new Error(`Invalid subtopic slug "${subtopic.slug}".`);
      }
      if (subtopic.name.length > 80) {
        throw new Error(`Subtopic name too long: "${subtopic.name}".`);
      }
      if (subtopic.description.length > 500) {
        throw new Error(`Subtopic description too long: "${subtopic.name}".`);
      }
      if (
        subtopic.keywords.length === 0 ||
        subtopic.keywords.some((keyword) => keyword.length > 80)
      ) {
        throw new Error(`Invalid keywords for subtopic "${subtopic.slug}".`);
      }

      const subtopicId = `${topic.slug}-${subtopic.slug}`;
      if (subtopicId.length > 36) {
        throw new Error(`Subtopic ID too long: "${subtopicId}".`);
      }
      if (subtopicIds.has(subtopicId)) {
        throw new Error(`Duplicate subtopic ID "${subtopicId}".`);
      }
      if (topicIndex < 0 || subtopicIndex < 0) {
        throw new Error("Invalid ordering.");
      }

      subtopicIds.add(subtopicId);
    }
  }

  return { topicCount: TAXONOMY_SEED.length, subtopicCount: subtopicIds.size };
}

function isNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 404
  );
}

async function rowExists(
  tables: TablesDB,
  databaseId: string,
  tableId: string,
  rowId: string,
): Promise<boolean> {
  try {
    await tables.getRow({ databaseId, tableId, rowId });
    return true;
  } catch (error) {
    if (isNotFound(error)) {
      return false;
    }
    throw error;
  }
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  const { topicCount, subtopicCount } = validateSeed();
  const ids = resolveAppwriteIds(process.env);

  if (dryRun) {
    console.log("Taxonomy seed dry run (no API calls were made)");
    console.log(`  ${topicCount} topics, ${subtopicCount} subtopics`);
    console.log(`  Database: ${ids.databaseId}`);
    console.log(`  Tables: ${ids.collections.topics}, ${ids.collections.subtopics}`);
    console.log("Seed validation passed.");
    return;
  }

  const env = parseSetupEnv();
  const tables = new TablesDB(
    new Client()
      .setEndpoint(env.NEXT_PUBLIC_APPWRITE_ENDPOINT)
      .setProject(env.NEXT_PUBLIC_APPWRITE_PROJECT_ID)
      .setKey(env.APPWRITE_SETUP_API_KEY),
  );
  const topicsTable = ids.collections.topics;
  const subtopicsTable = ids.collections.subtopics;

  let topicsCreated = 0;
  let topicsUpdated = 0;
  let subtopicsCreated = 0;
  let subtopicsUpdated = 0;

  for (const [topicIndex, topic] of TAXONOMY_SEED.entries()) {
    const topicData = {
      name: topic.name,
      slug: topic.slug,
      description: topic.description,
      sortOrder: topicIndex,
      active: true,
    };

    if (await rowExists(tables, ids.databaseId, topicsTable, topic.slug)) {
      await tables.updateRow({
        databaseId: ids.databaseId,
        tableId: topicsTable,
        rowId: topic.slug,
        data: topicData,
      });
      topicsUpdated += 1;
    } else {
      await tables.createRow({
        databaseId: ids.databaseId,
        tableId: topicsTable,
        rowId: topic.slug,
        data: topicData,
      });
      topicsCreated += 1;
    }

    for (const [subtopicIndex, subtopic] of topic.subtopics.entries()) {
      const subtopicId = `${topic.slug}-${subtopic.slug}`;
      const subtopicData = {
        name: subtopic.name,
        slug: subtopicId,
        topicId: topic.slug,
        description: subtopic.description,
        keywords: subtopic.keywords,
        sortOrder: subtopicIndex,
        active: true,
      };

      if (await rowExists(tables, ids.databaseId, subtopicsTable, subtopicId)) {
        await tables.updateRow({
          databaseId: ids.databaseId,
          tableId: subtopicsTable,
          rowId: subtopicId,
          data: subtopicData,
        });
        subtopicsUpdated += 1;
      } else {
        await tables.createRow({
          databaseId: ids.databaseId,
          tableId: subtopicsTable,
          rowId: subtopicId,
          data: subtopicData,
        });
        subtopicsCreated += 1;
      }
    }
  }

  console.log(
    `Taxonomy seeded: ${topicsCreated} topics created, ${topicsUpdated} updated; ${subtopicsCreated} subtopics created, ${subtopicsUpdated} updated.`,
  );
}

main().catch((error: unknown) => {
  console.error(
    `\nTaxonomy seed failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
