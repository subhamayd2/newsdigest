import { loadEnvConfig } from "@next/env";
import { Client, TablesDB } from "node-appwrite";
import { z } from "zod";

import { resolveIngestConfig, runIngestion } from "../functions/ingest-feeds/src/ingest.js";
import { resolveAppwriteIds } from "../src/lib/appwrite/ids";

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

function sourceIdFromArgs(): string | undefined {
  const argument = process.argv.find((value) => value.startsWith("--source-id="));
  const sourceId = argument?.slice("--source-id=".length).trim();
  return sourceId || undefined;
}

async function main() {
  const env = parseSetupEnv();
  const ids = resolveAppwriteIds(process.env);
  const config = {
    ...resolveIngestConfig(process.env),
    databaseId: ids.databaseId,
    sourcesTableId: ids.collections.sources,
    storiesTableId: ids.collections.stories,
  };
  const tables = new TablesDB(
    new Client()
      .setEndpoint(env.NEXT_PUBLIC_APPWRITE_ENDPOINT)
      .setProject(env.NEXT_PUBLIC_APPWRITE_PROJECT_ID)
      .setKey(env.APPWRITE_SETUP_API_KEY),
  );
  const sourceId = sourceIdFromArgs();
  const summary = await runIngestion({
    tables,
    config,
    fetchImpl: fetch,
    sourceId,
    log: (line) => console.log(line),
    error: (line) => console.error(line),
  });

  console.log(
    `Ingest complete: ${summary.totals.inserted} inserted, ${summary.totals.skipped} skipped, ${summary.totals.errors} errors across ${summary.sources.length} sources.`,
  );

  if (summary.sources.length === 0) {
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error(`\nIngestion failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
