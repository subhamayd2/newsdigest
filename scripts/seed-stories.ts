import { loadEnvConfig } from "@next/env";
import { Client, TablesDB } from "node-appwrite";
import { z } from "zod";

import { hashUrl } from "../functions/ingest-feeds/src/normalize.js";
import { resolveAppwriteIds } from "../src/lib/appwrite/ids";
import { STORY_SEED } from "./seed-data/stories";
import { TAXONOMY_SEED } from "./seed-data/taxonomy";

loadEnvConfig(process.cwd());

const FIXTURE_SOURCE_ID = "news-digest-edition";
const FIXTURE_SOURCE_NAME = "News Digest";

const setupEnvSchema = z.object({
  NEXT_PUBLIC_APPWRITE_ENDPOINT: z.url(),
  NEXT_PUBLIC_APPWRITE_PROJECT_ID: z.string().trim().min(1),
  APPWRITE_SETUP_API_KEY: z.string().trim().min(1),
});

function parseSetupEnv() {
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

function validateSeed() {
  const idPattern = /^[a-z0-9][a-z0-9-]*$/;
  const topicBySubtopic = new Map<string, string>();

  for (const topic of TAXONOMY_SEED) {
    for (const subtopic of topic.subtopics) {
      topicBySubtopic.set(`${topic.slug}-${subtopic.slug}`, topic.slug);
    }
  }

  const ids = new Set<string>();
  const urls = new Set<string>();
  const coveredTopics = new Set<string>();

  for (const story of STORY_SEED) {
    if (!idPattern.test(story.id) || story.id.length > 36) {
      throw new Error(`Invalid story id "${story.id}".`);
    }
    if (ids.has(story.id)) {
      throw new Error(`Duplicate story id "${story.id}".`);
    }
    ids.add(story.id);

    if (!story.title.trim() || story.title.length > 300) {
      throw new Error(`Invalid title for "${story.id}".`);
    }
    if (!story.summary.trim() || story.summary.length > 240) {
      throw new Error(`Summary must be 240 characters or fewer for "${story.id}".`);
    }
    if (story.keyPoints.length < 2 || story.keyPoints.length > 3) {
      throw new Error(`Story "${story.id}" needs two or three key points.`);
    }

    const seenPoints = new Set<string>();

    for (const point of story.keyPoints) {
      const trimmed = point.trim();
      if (!trimmed || trimmed.length > 120) {
        throw new Error(`Key point must be 120 characters or fewer for "${story.id}".`);
      }
      if (seenPoints.has(trimmed)) {
        throw new Error(`Duplicate key point for "${story.id}".`);
      }
      seenPoints.add(trimmed);
    }

    const topicId = topicBySubtopic.get(story.subtopicId);
    if (!topicId || topicId !== story.topicId) {
      throw new Error(
        `Subtopic "${story.subtopicId}" does not belong to topic "${story.topicId}" for "${story.id}".`,
      );
    }
    coveredTopics.add(story.topicId);
    urls.add(`https://newsdigest.example/fixtures/${story.id}`);

    if (!Number.isFinite(story.hoursAgo) || story.hoursAgo < 0) {
      throw new Error(`Invalid hoursAgo for "${story.id}".`);
    }
  }

  if (urls.size !== STORY_SEED.length) {
    throw new Error("Fixture story URLs must be unique.");
  }

  return {
    total: STORY_SEED.length,
    coveredTopics: coveredTopics.size,
  };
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
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: unknown }).code === 404
    ) {
      return false;
    }
    throw error;
  }
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const counts = validateSeed();
  const ids = resolveAppwriteIds(process.env);

  if (dryRun) {
    console.log("Fixture story seed dry run (no API calls were made)");
    console.log(`  ${counts.total} ready stories covering ${counts.coveredTopics} topics`);
    console.log(`  Database: ${ids.databaseId}`);
    console.log(`  Table: ${ids.collections.stories}`);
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
  const now = new Date();
  let created = 0;
  let updated = 0;

  for (const story of STORY_SEED) {
    const url = `https://newsdigest.example/fixtures/${story.id}`;
    const publishedAt = new Date(now.getTime() - story.hoursAgo * 3_600_000).toISOString();
    const timestamp = now.toISOString();
    const data = {
      url,
      urlHash: hashUrl(url),
      sourceId: FIXTURE_SOURCE_ID,
      sourceName: FIXTURE_SOURCE_NAME,
      title: story.title,
      publishedAt,
      ingestedAt: timestamp,
      status: "ready",
      attempts: 0,
      summary: story.summary,
      keyPoints: story.keyPoints,
      topicId: story.topicId,
      subtopicId: story.subtopicId,
      ...(story.topicId === "local-news" ? { region: "india" } : {}),
      summarySource: "llm",
      classificationSource: "llm",
      llmModel: "fixture",
      promptVersion: "fixture-v1",
      processedAt: timestamp,
    };
    const exists = await rowExists(tables, ids.databaseId, ids.collections.stories, story.id);

    if (exists) {
      await tables.updateRow({
        databaseId: ids.databaseId,
        tableId: ids.collections.stories,
        rowId: story.id,
        data,
      });
      updated += 1;
    } else {
      await tables.createRow({
        databaseId: ids.databaseId,
        tableId: ids.collections.stories,
        rowId: story.id,
        data,
      });
      created += 1;
    }
  }

  console.log(`Fixture stories seeded: ${created} created, ${updated} updated.`);
}

main().catch((error: unknown) => {
  console.error(
    `\nFixture story seed failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
