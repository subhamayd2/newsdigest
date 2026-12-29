import { loadEnvConfig } from "@next/env";
import { Client, Query, TablesDB } from "node-appwrite";
import { z } from "zod";

import { mapWithConcurrency } from "../functions/ingest-feeds/src/async.js";
import { resolveGoogleNewsUrl } from "../functions/ingest-feeds/src/fetch.js";
import { resolveIngestConfig } from "../functions/ingest-feeds/src/ingest.js";
import {
  canonicalizeUrl,
  hashUrl,
  publisherNameFromUrl,
} from "../functions/ingest-feeds/src/normalize.js";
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

function argument(name: string): string | undefined {
  const prefix = `--${name}=`;
  const value = process.argv.find((entry) => entry.startsWith(prefix))?.slice(prefix.length);
  return value?.trim() || undefined;
}

function parseLimit(): number {
  const raw = argument("limit");
  const parsed = raw ? Number(raw) : 1000;

  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 5000) {
    throw new Error("--limit must be an integer between 1 and 5000.");
  }

  return parsed;
}

function isGoogleNewsStoryUrl(value: unknown): boolean {
  return typeof value === "string" && value.startsWith("https://news.google.com/");
}

type StoryRow = {
  $id: string;
  url?: string;
  urlHash?: string;
  sourceName?: string;
  status?: string;
};

type SourceRow = {
  $id: string;
  name: string;
  kind: string;
};

type PlannedUpdate = {
  row: StoryRow;
  url: string;
  urlHash: string;
  sourceName?: string;
};

async function main() {
  const env = parseSetupEnv();
  const ids = resolveAppwriteIds(process.env);
  const ingestConfig = resolveIngestConfig(process.env);
  const tables = new TablesDB(
    new Client()
      .setEndpoint(env.NEXT_PUBLIC_APPWRITE_ENDPOINT)
      .setProject(env.NEXT_PUBLIC_APPWRITE_PROJECT_ID)
      .setKey(env.APPWRITE_SETUP_API_KEY),
  );
  const dryRun = process.argv.includes("--dry-run");
  const limit = parseLimit();
  const nowIso = new Date().toISOString();

  const sourcesResult = await tables.listRows({
    databaseId: ids.databaseId,
    tableId: ids.collections.sources,
    queries: [Query.equal("kind", "google_news"), Query.limit(100)],
  });
  const googleSources = sourcesResult.rows as unknown as SourceRow[];

  const rows: StoryRow[] = [];

  for (const source of googleSources) {
    let cursor: string | undefined;

    while (rows.length < limit) {
      const page = await tables.listRows({
        databaseId: ids.databaseId,
        tableId: ids.collections.stories,
        queries: [
          Query.equal("sourceId", source.$id),
          Query.orderAsc("$id"),
          Query.limit(Math.min(100, limit - rows.length)),
          ...(cursor ? [Query.cursorAfter(cursor)] : []),
        ],
      });

      for (const row of page.rows as unknown as StoryRow[]) {
        if (
          isGoogleNewsStoryUrl(row.url) &&
          (row.status === "pending" || row.status === "failed")
        ) {
          rows.push(row);
        }
      }

      if (page.rows.length < 100) {
        break;
      }

      cursor = page.rows[page.rows.length - 1].$id;
    }
  }

  console.log(
    JSON.stringify({
      dryRun,
      googleSources: googleSources.length,
      candidateRows: rows.length,
      statuses: rows.reduce<Record<string, number>>((accumulator, row) => {
        const status = row.status ?? "unknown";
        accumulator[status] = (accumulator[status] ?? 0) + 1;
        return accumulator;
      }, {}),
    }),
  );

  const resolved = await mapWithConcurrency(rows, ingestConfig.resolveConcurrency, async (row) => {
    const resolvedUrl = await resolveGoogleNewsUrl(row.url ?? "", {
      timeoutMs: ingestConfig.resolveTimeoutMs,
      userAgent: ingestConfig.userAgent,
    });
    const canonical = resolvedUrl !== row.url ? canonicalizeUrl(resolvedUrl) : null;

    if (!canonical || isGoogleNewsStoryUrl(canonical)) {
      return { row, update: null };
    }

    const publisherName = publisherNameFromUrl(canonical);
    const shouldReplaceSourceName =
      !row.sourceName || /^google news/i.test(row.sourceName) || row.sourceName === "Google News";

    return {
      row,
      update: {
        row,
        url: canonical,
        urlHash: hashUrl(canonical),
        ...(shouldReplaceSourceName && publisherName ? { sourceName: publisherName } : {}),
      } satisfies PlannedUpdate,
    };
  });

  const unresolved = resolved.filter((entry) => !entry.update).map((entry) => entry.row.$id);
  const updates = resolved.flatMap((entry) => (entry.update ? [entry.update] : []));

  const existingHashes = new Set<string>();
  const uniqueUpdates: PlannedUpdate[] = [];
  let duplicateInBatch = 0;

  for (const update of updates) {
    if (existingHashes.has(update.urlHash)) {
      duplicateInBatch += 1;
      continue;
    }

    existingHashes.add(update.urlHash);
    uniqueUpdates.push(update);
  }

  const existingCollision = new Set<string>();

  for (let index = 0; index < uniqueUpdates.length; index += 20) {
    const chunk = uniqueUpdates.slice(index, index + 20);
    const result = await tables.listRows({
      databaseId: ids.databaseId,
      tableId: ids.collections.stories,
      queries: [
        Query.equal(
          "urlHash",
          chunk.map((entry) => entry.urlHash),
        ),
        Query.limit(20),
      ],
    });

    for (const row of result.rows) {
      if (typeof row.urlHash === "string") {
        existingCollision.add(row.urlHash);
      }
    }
  }

  const writable = uniqueUpdates.filter((entry) => !existingCollision.has(entry.urlHash));
  const alreadyExisting = uniqueUpdates.length - writable.length;

  console.log(
    JSON.stringify({
      dryRun,
      resolved: updates.length,
      unresolved: unresolved.length,
      duplicateInBatch,
      alreadyExisting,
      writable: writable.length,
      sample: writable.slice(0, 5).map((entry) => ({
        id: entry.row.$id,
        from: entry.row.url,
        to: entry.url,
      })),
    }),
  );

  if (dryRun) {
    return;
  }

  let updated = 0;
  let updateErrors = 0;

  for (const entry of writable) {
    try {
      await tables.updateRow({
        databaseId: ids.databaseId,
        tableId: ids.collections.stories,
        rowId: entry.row.$id,
        data: {
          url: entry.url,
          urlHash: entry.urlHash,
          ...(entry.sourceName ? { sourceName: entry.sourceName } : {}),
          status: "pending",
          attempts: 0,
          nextAttemptAt: nowIso,
          processingStartedAt: null,
          lastError: null,
        },
      });
      updated += 1;
    } catch (updateError) {
      updateErrors += 1;
      console.error(
        JSON.stringify({
          event: "story_update_error",
          storyId: entry.row.$id,
          error: updateError instanceof Error ? updateError.message : String(updateError),
        }),
      );
    }
  }

  console.log(JSON.stringify({ updated, updateErrors }));
}

main().catch((error: unknown) => {
  console.error(
    `\nGoogle News story resolution failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
