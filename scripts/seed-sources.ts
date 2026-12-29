import { loadEnvConfig } from "@next/env";
import { Client, TablesDB } from "node-appwrite";
import { z } from "zod";

import { resolveAppwriteIds } from "../src/lib/appwrite/ids";
import { isLocalRegion } from "../src/lib/preferences/regions";
import { SOURCE_SEED } from "./seed-data/sources";
import { TAXONOMY_SEED } from "./seed-data/taxonomy";

loadEnvConfig(process.cwd());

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
  const allowedKinds = new Set(["google_news", "hn_algolia", "rss"]);
  const topicBySubtopic = new Map<string, string>();

  for (const topic of TAXONOMY_SEED) {
    for (const subtopic of topic.subtopics) {
      topicBySubtopic.set(`${topic.slug}-${subtopic.slug}`, topic.slug);
    }
  }

  const ids = new Set<string>();
  const feedUrls = new Set<string>();
  const googleTopicCoverage = new Set<string>();
  const kindCounts: Record<string, number> = { google_news: 0, hn_algolia: 0, rss: 0 };

  for (const source of SOURCE_SEED) {
    if (!idPattern.test(source.id) || source.id.length > 36) {
      throw new Error(`Invalid source id "${source.id}".`);
    }
    if (ids.has(source.id)) {
      throw new Error(`Duplicate source id "${source.id}".`);
    }
    ids.add(source.id);

    if (!source.name.trim() || source.name.length > 120) {
      throw new Error(`Invalid source name for "${source.id}".`);
    }
    if (!allowedKinds.has(source.kind)) {
      throw new Error(`Invalid source kind for "${source.id}".`);
    }
    for (const [field, value] of [
      ["feedUrl", source.feedUrl],
      ["siteUrl", source.siteUrl],
    ] as const) {
      try {
        const url = new URL(value);
        if ((url.protocol !== "http:" && url.protocol !== "https:") || value.length > 2048) {
          throw new Error("not an http(s) URL");
        }
      } catch {
        throw new Error(`Invalid ${field} for "${source.id}".`);
      }
    }
    if (feedUrls.has(source.feedUrl)) {
      throw new Error(`Duplicate feed URL for "${source.id}".`);
    }
    feedUrls.add(source.feedUrl);
    if (
      source.maxAgeHours !== undefined &&
      (!Number.isInteger(source.maxAgeHours) || source.maxAgeHours < 1 || source.maxAgeHours > 8760)
    ) {
      throw new Error(`Invalid maxAgeHours for "${source.id}".`);
    }
    if (source.region !== undefined && !isLocalRegion(source.region)) {
      throw new Error(`Unknown region "${source.region}" for "${source.id}".`);
    }
    if (
      source.itemLimit !== undefined &&
      (!Number.isInteger(source.itemLimit) || source.itemLimit < 1 || source.itemLimit > 50)
    ) {
      throw new Error(`Invalid itemLimit for "${source.id}".`);
    }

    const topicId = topicBySubtopic.get(source.defaultSubtopicId);
    if (!topicId) {
      throw new Error(`Unknown default subtopic "${source.defaultSubtopicId}" for "${source.id}".`);
    }

    kindCounts[source.kind] += 1;

    if (source.kind === "google_news") {
      googleTopicCoverage.add(topicId);
    }
  }

  for (const topic of TAXONOMY_SEED) {
    if (!googleTopicCoverage.has(topic.slug)) {
      throw new Error(`No Google News source covers the topic "${topic.slug}".`);
    }
  }

  if (kindCounts.hn_algolia === 0 || kindCounts.rss === 0) {
    throw new Error("The source seed must include Hacker News Algolia and direct RSS sources.");
  }

  return {
    total: SOURCE_SEED.length,
    googleNews: kindCounts.google_news,
    hnAlgolia: kindCounts.hn_algolia,
    rss: kindCounts.rss,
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
    console.log("Source seed dry run (no API calls were made)");
    console.log(
      `  ${counts.total} sources: ${counts.googleNews} Google News, ${counts.hnAlgolia} Hacker News Algolia, ${counts.rss} RSS`,
    );
    console.log(`  Database: ${ids.databaseId}`);
    console.log(`  Table: ${ids.collections.sources}`);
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

  let created = 0;
  let updated = 0;

  for (const source of SOURCE_SEED) {
    const baseData = {
      name: source.name,
      feedUrl: source.feedUrl,
      kind: source.kind,
      siteUrl: source.siteUrl,
      defaultSubtopicId: source.defaultSubtopicId,
      ...(source.region !== undefined ? { region: source.region } : {}),
      ...(source.maxAgeHours !== undefined ? { maxAgeHours: source.maxAgeHours } : {}),
      ...(source.itemLimit !== undefined ? { itemLimit: source.itemLimit } : {}),
    };
    const exists = await rowExists(tables, ids.databaseId, ids.collections.sources, source.id);

    if (exists) {
      await tables.updateRow({
        databaseId: ids.databaseId,
        tableId: ids.collections.sources,
        rowId: source.id,
        data: baseData,
      });
      updated += 1;
    } else {
      await tables.createRow({
        databaseId: ids.databaseId,
        tableId: ids.collections.sources,
        rowId: source.id,
        data: { ...baseData, active: true },
      });
      created += 1;
    }
  }

  console.log(`Sources seeded: ${created} created, ${updated} updated.`);
}

main().catch((error: unknown) => {
  console.error(`\nSource seed failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
