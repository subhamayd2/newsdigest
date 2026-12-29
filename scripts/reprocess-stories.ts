import { loadEnvConfig } from "@next/env";
import { Client, Query, TablesDB } from "node-appwrite";
import { z } from "zod";

import { resolveAppwriteIds } from "../src/lib/appwrite/ids";

loadEnvConfig(process.cwd());

const STORY_ID_PATTERN = /^[A-Za-z0-9._-]{1,36}$/;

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

function argument(name: string): string | undefined {
  const prefix = `--${name}=`;
  const value = process.argv.find((entry) => entry.startsWith(prefix))?.slice(prefix.length);
  return value?.trim() || undefined;
}

function parseIds(): string[] | undefined {
  const raw = argument("ids");

  if (!raw) {
    return undefined;
  }

  const ids = raw
    .split(",")
    .map((id) => id.trim())
    .filter((id) => id.length > 0);

  if (ids.length === 0) {
    throw new Error("--ids must include at least one story ID.");
  }

  for (const id of ids) {
    if (!STORY_ID_PATTERN.test(id)) {
      throw new Error(`Invalid story ID "${id}".`);
    }
  }

  return [...new Set(ids)];
}

function parseLimit(): number {
  const raw = argument("limit");
  const parsed = raw ? Number(raw) : 20;

  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100) {
    throw new Error("--limit must be an integer between 1 and 100.");
  }

  return parsed;
}

function resetData(nowIso: string): Record<string, unknown> {
  return {
    status: "pending",
    attempts: 0,
    nextAttemptAt: nowIso,
    processingStartedAt: null,
    lastError: null,
    summary: null,
    keyPoints: null,
    topicId: null,
    subtopicId: null,
    summarySource: null,
    classificationSource: null,
    classificationConfidence: null,
    llmModel: null,
    promptVersion: null,
    contentHash: null,
    processedAt: null,
    llmInputTokens: null,
    llmOutputTokens: null,
  };
}

async function main() {
  const env = parseSetupEnv();
  const ids = resolveAppwriteIds(process.env);
  const tables = new TablesDB(
    new Client()
      .setEndpoint(env.NEXT_PUBLIC_APPWRITE_ENDPOINT)
      .setProject(env.NEXT_PUBLIC_APPWRITE_PROJECT_ID)
      .setKey(env.APPWRITE_SETUP_API_KEY),
  );
  const explicitIds = parseIds();
  const sourceId = argument("source-id");
  const limit = parseLimit();
  const dryRun = process.argv.includes("--dry-run");

  if (!explicitIds && !sourceId) {
    throw new Error(
      "Provide at least one selector: --ids=id1,id2 or --source-id=<sourceId> (optional --limit=20, --dry-run).",
    );
  }

  if (explicitIds && sourceId) {
    throw new Error("Use either --ids or --source-id, not both.");
  }

  let rows: { $id: string; status?: string }[] = [];

  if (explicitIds) {
    if (explicitIds.length > limit) {
      throw new Error(`--ids has ${explicitIds.length} entries; --limit is ${limit}.`);
    }

    for (const rowId of explicitIds) {
      rows.push(
        await tables.getRow({
          databaseId: ids.databaseId,
          tableId: ids.collections.stories,
          rowId,
        }),
      );
    }
  } else if (sourceId) {
    const result = await tables.listRows({
      databaseId: ids.databaseId,
      tableId: ids.collections.stories,
      queries: [
        Query.equal("sourceId", sourceId),
        Query.equal("status", "ready"),
        Query.limit(limit),
      ],
    });
    rows = result.rows;
  }

  if (rows.length === 0) {
    console.log("No matching stories found.");
    process.exitCode = 1;
    return;
  }

  const nowIso = new Date().toISOString();

  if (dryRun) {
    console.log(
      JSON.stringify(
        {
          dryRun: true,
          now: nowIso,
          stories: rows.map((row) => ({ id: row.$id, status: row.status ?? "" })),
        },
        null,
        2,
      ),
    );
    return;
  }

  for (const row of rows) {
    await tables.updateRow({
      databaseId: ids.databaseId,
      tableId: ids.collections.stories,
      rowId: row.$id,
      data: resetData(nowIso),
    });
  }

  console.log(
    JSON.stringify(
      {
        reset: rows.length,
        now: nowIso,
        stories: rows.map((row) => ({ id: row.$id, previousStatus: row.status ?? "" })),
      },
      null,
      2,
    ),
  );
}

main().catch((error: unknown) => {
  console.error(
    `\nReprocess reset failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
