import { createHash } from "node:crypto";

import { ID, Query, type TablesDB } from "node-appwrite";

import { extractGoogleNewsCandidates } from "./adapters/googleNews.js";
import { extractHackerNewsCandidates } from "./adapters/hackerNews.js";
import { extractRssCandidates } from "./adapters/rss.js";
import { fetchSourceDocument, resolveGoogleNewsUrl } from "./fetch.js";
import { parseFeed } from "./feed.js";
import { hashUrl, truncateText } from "./normalize.js";
import type {
  AdapterOptions,
  AdapterResult,
  CandidateItem,
  FetchLike,
  SourceRow,
} from "./types.js";

export type IngestConfig = {
  databaseId: string;
  sourcesTableId: string;
  storiesTableId: string;
  preferencesTableId: string;
  interestsTableId: string;
  itemLimit: number;
  maxAgeHours: number;
  feedTimeoutMs: number;
  resolveTimeoutMs: number;
  resolveConcurrency: number;
  rateLimitCooldownMinutes: number;
  userAgent: string;
};

export type SourceIngestSummary = {
  sourceId: string;
  source: string;
  kind: string;
  fetched: number;
  considered: number;
  inserted: number;
  skipped: number;
  errors: number;
  capped: number;
  cooldown?: boolean;
  resolvedGoogleLinks?: number;
  unresolvedGoogleLinks?: number;
  error?: string;
  durationMs: number;
};

export type IngestTotals = {
  fetched: number;
  considered: number;
  inserted: number;
  skipped: number;
  errors: number;
  cooldown: number;
};

export type IngestRunSummary = {
  runAt: string;
  sourceFilter: string | null;
  sources: SourceIngestSummary[];
  totals: IngestTotals;
};

export type IngestTables = Pick<TablesDB, "listRows" | "createRow" | "updateRow">;

export type RunIngestionOptions = {
  tables: IngestTables;
  config: IngestConfig;
  now?: Date;
  fetchImpl?: FetchLike;
  log?: (line: string) => void;
  error?: (line: string) => void;
  sourceId?: string;
};

function positiveInt(
  value: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  if (!value) {
    return fallback;
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return fallback;
  }

  return Math.floor(parsed);
}

export function resolveIngestConfig(
  env: Record<string, string | undefined> = process.env,
): IngestConfig {
  return {
    databaseId: env.APPWRITE_DATABASE_ID?.trim() || "news_digest",
    sourcesTableId: env.APPWRITE_SOURCES_COLLECTION_ID?.trim() || "sources",
    storiesTableId: env.APPWRITE_STORIES_COLLECTION_ID?.trim() || "stories",
    preferencesTableId: env.APPWRITE_PREFERENCES_COLLECTION_ID?.trim() || "preferences",
    interestsTableId: env.APPWRITE_INTERESTS_COLLECTION_ID?.trim() || "interests",
    itemLimit: positiveInt(env.FEED_ITEM_LIMIT, 8, 1, 50),
    maxAgeHours: positiveInt(env.MAX_AGE_HOURS, 48, 1, 720),
    feedTimeoutMs: positiveInt(env.FETCH_TIMEOUT_MS, 15_000, 1_000, 120_000),
    resolveTimeoutMs: positiveInt(env.GOOGLE_RESOLVE_TIMEOUT_MS, 8_000, 500, 60_000),
    resolveConcurrency: positiveInt(env.GOOGLE_RESOLVE_CONCURRENCY, 4, 1, 10),
    rateLimitCooldownMinutes: positiveInt(env.RATE_LIMIT_COOLDOWN_MINUTES, 30, 0, 1_440),
    userAgent: env.FEED_USER_AGENT?.trim() || "NewsDigestBot/0.1 (+https://newsdigest.local)",
  };
}

function safeErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return typeof error === "string" ? error : "Unknown error";
}

function isAlreadyExistsError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  const code = "code" in error ? (error as { code?: unknown }).code : undefined;
  const type = "type" in error ? (error as { type?: unknown }).type : undefined;

  return code === 409 || type === "row_already_exists" || type === "document_already_exists";
}

function isRateLimitError(message: string): boolean {
  return /(^|\b)429(\b|$)|rate[\s_-]?limit/i.test(message);
}

function inRateLimitCooldown(source: SourceRow, now: Date, minutes: number): boolean {
  if (minutes <= 0 || !source.lastFetchedAt || !source.lastError) {
    return false;
  }

  if (!isRateLimitError(source.lastError)) {
    return false;
  }

  const lastAttempt = Date.parse(source.lastFetchedAt);

  if (Number.isNaN(lastAttempt)) {
    return false;
  }

  return now.getTime() - lastAttempt < minutes * 60_000;
}

function buildStoryData(
  candidate: CandidateItem,
  source: SourceRow,
  urlHash: string,
  nowIso: string,
) {
  const sourceRegion = typeof source.region === "string" ? source.region.trim() : "";
  const sourceInterestSlug =
    typeof source.interestSlug === "string" ? source.interestSlug.trim() : "";

  return {
    url: candidate.url,
    urlHash,
    sourceId: source.$id,
    sourceName: candidate.sourceName,
    ...(sourceRegion ? { region: sourceRegion.slice(0, 40) } : {}),
    ...(sourceInterestSlug ? { interestSlug: sourceInterestSlug.slice(0, 60) } : {}),
    title: candidate.title,
    ...(candidate.rawExcerpt ? { rawExcerpt: candidate.rawExcerpt } : {}),
    ...(candidate.imageUrl ? { imageUrl: candidate.imageUrl } : {}),
    publishedAt: candidate.publishedAt,
    ingestedAt: nowIso,
    status: "pending",
    attempts: 0,
    nextAttemptAt: nowIso,
  };
}

async function findExistingHashes(
  tables: IngestTables,
  config: IngestConfig,
  hashes: string[],
): Promise<Set<string>> {
  const existing = new Set<string>();
  const chunkSize = 100;

  for (let index = 0; index < hashes.length; index += chunkSize) {
    const chunk = hashes.slice(index, index + chunkSize);

    if (chunk.length === 0) {
      continue;
    }

    const result = await tables.listRows({
      databaseId: config.databaseId,
      tableId: config.storiesTableId,
      queries: [Query.equal("urlHash", chunk), Query.limit(chunk.length)],
    });

    for (const row of result.rows) {
      if (typeof row.urlHash === "string") {
        existing.add(row.urlHash);
      }
    }
  }

  return existing;
}

async function updateSourceRow(
  tables: IngestTables,
  config: IngestConfig,
  sourceId: string,
  data: { lastFetchedAt: string; lastError: string },
  error: (line: string) => void,
): Promise<void> {
  try {
    await tables.updateRow({
      databaseId: config.databaseId,
      tableId: config.sourcesTableId,
      rowId: sourceId,
      data,
    });
  } catch (updateError) {
    error(
      JSON.stringify({
        event: "source_update_error",
        sourceId,
        error: safeErrorMessage(updateError),
      }),
    );
  }
}

const LOCAL_NEWS_SUBTOPIC_ID = "local-news-city";
const DEFAULT_LOCAL_REGION = "india";
const LOCAL_REGION_SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,39}$/;

function localRegionDisplayLabel(region: string): string {
  return region
    .split("-")
    .filter(Boolean)
    .map((part) => `${part[0]?.toUpperCase() ?? ""}${part.slice(1)}`)
    .join(" ")
    .slice(0, 120);
}

type LocalSourceTemplate = {
  suffix: string;
  nameSuffix: string;
  itemLimit: number;
  query: (label: string) => string;
};

/**
 * Every reader-selected city gets the same four query profiles, so city
 * coverage scales without hand-adding publisher/region-specific sources.
 */
const LOCAL_SOURCE_TEMPLATES: readonly LocalSourceTemplate[] = [
  {
    suffix: "",
    nameSuffix: "",
    itemLimit: 20,
    query: (label) => `${label} (local OR city OR civic OR police OR municipal) news when:2d`,
  },
  {
    suffix: "-civic",
    nameSuffix: " · Civic",
    itemLimit: 12,
    query: (label) => `${label} (municipal OR corporation OR ward OR civic) news when:2d`,
  },
  {
    suffix: "-police",
    nameSuffix: " · Police",
    itemLimit: 12,
    query: (label) => `${label} (police OR crime OR court OR arrests) news when:2d`,
  },
  {
    suffix: "-city",
    nameSuffix: " · City life",
    itemLimit: 12,
    query: (label) =>
      `${label} (metro OR traffic OR roads OR water OR weather OR services) news when:2d`,
  },
];

function localSourceRowId(region: string, suffix: string): string {
  const maxRegionLength = 36 - "google-local-".length - suffix.length;

  if (region.length <= maxRegionLength) {
    return `google-local-${region}${suffix}`;
  }

  const hash = createHash("sha256").update(region).digest("hex").slice(0, 6);
  const shortened = region.slice(0, Math.max(0, maxRegionLength - 7));
  return `google-local-${shortened}-${hash}${suffix}`;
}

type ReaderPreferences = {
  localRegions: Map<string, string>;
  followedInterestSlugs: Set<string>;
};

async function loadReaderPreferences(
  tables: IngestTables,
  config: IngestConfig,
): Promise<ReaderPreferences> {
  const localRegions = new Map<string, string>();
  const followedInterestSlugs = new Set<string>();
  const pageSize = 100;

  for (let offset = 0; offset < 1000; offset += pageSize) {
    const result = await tables.listRows({
      databaseId: config.databaseId,
      tableId: config.preferencesTableId,
      queries: [Query.limit(pageSize), Query.offset(offset)],
    });

    for (const row of result.rows as unknown as {
      localRegion?: unknown;
      localRegionLabel?: unknown;
      customInterestSlugs?: unknown;
    }[]) {
      const region = typeof row.localRegion === "string" ? row.localRegion.trim() : "";

      if (region && region !== DEFAULT_LOCAL_REGION && LOCAL_REGION_SLUG_PATTERN.test(region)) {
        const rawLabel =
          typeof row.localRegionLabel === "string" ? row.localRegionLabel.trim() : "";
        localRegions.set(
          region,
          rawLabel ? rawLabel.slice(0, 120) : localRegionDisplayLabel(region),
        );
      }

      if (Array.isArray(row.customInterestSlugs)) {
        for (const slug of row.customInterestSlugs) {
          if (typeof slug === "string" && INTEREST_SLUG_PATTERN.test(slug.trim())) {
            followedInterestSlugs.add(slug.trim());
          }
        }
      }
    }

    if (result.rows.length < pageSize) {
      break;
    }
  }

  return { localRegions, followedInterestSlugs };
}

/**
 * Readers can pick any Indian city in Settings; create the city's Google News
 * RSS source on demand so it starts producing region-tagged Local News stories.
 */
async function ensureReaderLocalSources(
  tables: IngestTables,
  config: IngestConfig,
  sources: SourceRow[],
  wanted: Map<string, string>,
  log: (line: string) => void,
  error: (line: string) => void,
): Promise<void> {
  if (wanted.size === 0) {
    return;
  }

  const existingSourceIds = new Set(sources.map((source) => source.$id));

  for (const [region, label] of wanted) {
    for (const template of LOCAL_SOURCE_TEMPLATES) {
      const rowId = localSourceRowId(region, template.suffix);

      if (existingSourceIds.has(rowId)) {
        continue;
      }

      const name = `Google News · Local · ${label}${template.nameSuffix}`.slice(0, 120);
      const feedUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(template.query(label))}&hl=en-IN&gl=IN&ceid=IN:en`;
      const sourceData = {
        name,
        feedUrl,
        kind: "google_news",
        siteUrl: "https://news.google.com/",
        defaultSubtopicId: LOCAL_NEWS_SUBTOPIC_ID,
        region,
        itemLimit: template.itemLimit,
        active: true,
      };

      try {
        await tables.createRow({
          databaseId: config.databaseId,
          tableId: config.sourcesTableId,
          rowId,
          data: sourceData,
        });
      } catch (createError) {
        if (!isAlreadyExistsError(createError)) {
          error(
            JSON.stringify({
              event: "local_source_create_error",
              region,
              sourceId: rowId,
              error: safeErrorMessage(createError),
            }),
          );
          continue;
        }

        try {
          await tables.updateRow({
            databaseId: config.databaseId,
            tableId: config.sourcesTableId,
            rowId,
            data: sourceData,
          });
        } catch (updateError) {
          error(
            JSON.stringify({
              event: "local_source_update_error",
              region,
              sourceId: rowId,
              error: safeErrorMessage(updateError),
            }),
          );
          continue;
        }
      }

      sources.push({
        $id: rowId,
        name,
        feedUrl,
        kind: "google_news",
        siteUrl: "https://news.google.com/",
        defaultSubtopicId: LOCAL_NEWS_SUBTOPIC_ID,
        region,
        itemLimit: template.itemLimit,
        active: true,
      });
      existingSourceIds.add(rowId);
      log(
        JSON.stringify({
          event: "local_source_created",
          region,
          sourceId: rowId,
          variant: template.suffix || "main",
        }),
      );
    }
  }
}

const INTEREST_SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,59}$/;

type InterestRow = {
  $id: string;
  slug?: unknown;
  label?: unknown;
  query?: unknown;
  sourceId?: unknown;
  status?: unknown;
};

function interestSourceRowId(slug: string): string {
  if (slug.length <= 27) {
    return `interest-${slug}`;
  }

  const hash = createHash("sha256").update(slug).digest("hex").slice(0, 6);
  return `interest-${slug.slice(0, 20)}-${hash}`;
}

async function ensureReaderInterestSources(
  tables: IngestTables,
  config: IngestConfig,
  sources: SourceRow[],
  followedInterestSlugs: Set<string>,
  log: (line: string) => void,
  error: (line: string) => void,
): Promise<void> {
  const interestRows: InterestRow[] = [];

  try {
    const pageSize = 500;

    for (let offset = 0; offset < 2000; offset += pageSize) {
      const result = await tables.listRows({
        databaseId: config.databaseId,
        tableId: config.interestsTableId,
        queries: [Query.limit(pageSize), Query.offset(offset)],
      });
      interestRows.push(...(result.rows as unknown as InterestRow[]));

      if (result.rows.length < pageSize) {
        break;
      }
    }
  } catch (interestsError) {
    error(
      JSON.stringify({
        event: "interests_read_error",
        error: safeErrorMessage(interestsError),
      }),
    );
    return;
  }

  const activeInterestSlugs = new Set<string>();
  const existingSourceIds = new Set(sources.map((source) => source.$id));

  for (const row of interestRows) {
    const slug = typeof row.slug === "string" ? row.slug.trim() : "";
    const label = typeof row.label === "string" ? row.label.trim() : "";

    if (
      row.status !== "active" ||
      !INTEREST_SLUG_PATTERN.test(slug) ||
      !followedInterestSlugs.has(slug) ||
      !label
    ) {
      continue;
    }

    activeInterestSlugs.add(slug);

    if (typeof row.sourceId === "string" && sources.some((source) => source.$id === row.sourceId)) {
      continue;
    }

    const rowId =
      typeof row.sourceId === "string" && row.sourceId.trim() !== ""
        ? row.sourceId.trim().slice(0, 36)
        : interestSourceRowId(slug);

    if (!existingSourceIds.has(rowId)) {
      const name = `Interest · ${label}`.slice(0, 120);
      const query =
        typeof row.query === "string" && row.query.trim() !== ""
          ? row.query.trim()
          : `${label} when:2d`;
      const feedUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-IN&gl=IN&ceid=IN:en`;
      const sourceData = {
        name,
        feedUrl,
        kind: "google_news",
        siteUrl: "https://news.google.com/",
        defaultSubtopicId: "world-geopolitics",
        interestSlug: slug,
        itemLimit: 8,
        active: true,
      };

      try {
        await tables.createRow({
          databaseId: config.databaseId,
          tableId: config.sourcesTableId,
          rowId,
          data: sourceData,
        });
      } catch (createError) {
        if (!isAlreadyExistsError(createError)) {
          error(
            JSON.stringify({
              event: "interest_source_create_error",
              slug,
              sourceId: rowId,
              error: safeErrorMessage(createError),
            }),
          );
          continue;
        }

        try {
          await tables.updateRow({
            databaseId: config.databaseId,
            tableId: config.sourcesTableId,
            rowId,
            data: sourceData,
          });
        } catch (updateError) {
          error(
            JSON.stringify({
              event: "interest_source_update_error",
              slug,
              sourceId: rowId,
              error: safeErrorMessage(updateError),
            }),
          );
          continue;
        }
      }

      sources.push({
        $id: rowId,
        name,
        feedUrl,
        kind: "google_news",
        siteUrl: "https://news.google.com/",
        defaultSubtopicId: "world-geopolitics",
        interestSlug: slug,
        itemLimit: 8,
        active: true,
      });
      existingSourceIds.add(rowId);
      log(JSON.stringify({ event: "interest_source_created", slug, sourceId: rowId }));
    }

    if (row.sourceId !== rowId) {
      try {
        await tables.updateRow({
          databaseId: config.databaseId,
          tableId: config.interestsTableId,
          rowId: row.$id,
          data: { sourceId: rowId, updatedAt: new Date().toISOString() },
        });
      } catch (updateError) {
        error(
          JSON.stringify({
            event: "interest_source_link_error",
            slug,
            error: safeErrorMessage(updateError),
          }),
        );
      }
    }
  }

  const deactivatedIds = new Set<string>();

  for (const source of sources) {
    const slug = typeof source.interestSlug === "string" ? source.interestSlug.trim() : "";

    if (!slug || activeInterestSlugs.has(slug)) {
      continue;
    }

    deactivatedIds.add(source.$id);

    try {
      await tables.updateRow({
        databaseId: config.databaseId,
        tableId: config.sourcesTableId,
        rowId: source.$id,
        data: { active: false },
      });
      log(JSON.stringify({ event: "interest_source_deactivated", slug, sourceId: source.$id }));
    } catch (deactivateError) {
      error(
        JSON.stringify({
          event: "interest_source_deactivate_error",
          slug,
          sourceId: source.$id,
          error: safeErrorMessage(deactivateError),
        }),
      );
    }
  }

  if (deactivatedIds.size > 0) {
    const remaining = sources.filter((source) => !deactivatedIds.has(source.$id));
    sources.length = 0;
    sources.push(...remaining);
  }
}

async function loadActiveSources(tables: IngestTables, config: IngestConfig): Promise<SourceRow[]> {
  const sources: SourceRow[] = [];
  const pageSize = 100;

  for (let offset = 0; offset < 1000; offset += pageSize) {
    const result = await tables.listRows({
      databaseId: config.databaseId,
      tableId: config.sourcesTableId,
      queries: [Query.equal("active", true), Query.limit(pageSize), Query.offset(offset)],
    });
    sources.push(...(result.rows as unknown as SourceRow[]));

    if (result.rows.length < pageSize) {
      break;
    }
  }

  return sources;
}

export async function runIngestion(options: RunIngestionOptions): Promise<IngestRunSummary> {
  const { tables, config } = options;
  const now = options.now ?? new Date();
  const nowIso = now.toISOString();
  const fetchImpl = options.fetchImpl ?? fetch;
  const log = options.log ?? (() => {});
  const error = options.error ?? (() => {});

  let sources = await loadActiveSources(tables, config);
  let readerPreferences: ReaderPreferences = {
    localRegions: new Map(),
    followedInterestSlugs: new Set(),
  };

  try {
    readerPreferences = await loadReaderPreferences(tables, config);
  } catch (preferencesError) {
    error(
      JSON.stringify({
        event: "reader_preferences_read_error",
        error: safeErrorMessage(preferencesError),
      }),
    );
  }

  await ensureReaderLocalSources(
    tables,
    config,
    sources,
    readerPreferences.localRegions,
    log,
    error,
  );
  await ensureReaderInterestSources(
    tables,
    config,
    sources,
    readerPreferences.followedInterestSlugs,
    log,
    error,
  );

  if (options.sourceId) {
    sources = sources.filter((source) => source.$id === options.sourceId);

    if (sources.length === 0) {
      log(
        JSON.stringify({
          event: "source_not_found",
          sourceId: options.sourceId,
        }),
      );
    }
  }

  const summaries: SourceIngestSummary[] = [];

  for (const source of sources) {
    const startedAt = Date.now();

    if (inRateLimitCooldown(source, now, config.rateLimitCooldownMinutes)) {
      const summary: SourceIngestSummary = {
        sourceId: source.$id,
        source: source.name,
        kind: source.kind,
        fetched: 0,
        considered: 0,
        inserted: 0,
        skipped: 0,
        errors: 0,
        capped: 0,
        cooldown: true,
        durationMs: Date.now() - startedAt,
      };
      summaries.push(summary);
      log(JSON.stringify({ event: "source", ...summary }));
      continue;
    }

    let fetched = 0;
    let considered = 0;
    let inserted = 0;
    let skipped = 0;
    let errors = 0;
    let resolvedGoogleLinks: number | undefined;
    let unresolvedGoogleLinks: number | undefined;
    let sourceError: string | undefined;

    try {
      const documentText = await fetchSourceDocument(source.feedUrl, {
        fetchImpl,
        timeoutMs: config.feedTimeoutMs,
        userAgent: config.userAgent,
      });

      const sourceItemLimit =
        typeof source.itemLimit === "number" && source.itemLimit > 0
          ? Math.min(50, Math.floor(source.itemLimit))
          : config.itemLimit;
      const adapterOptions: AdapterOptions = {
        limit: sourceItemLimit,
        now,
        maxAgeHours:
          typeof source.maxAgeHours === "number" && source.maxAgeHours > 0
            ? source.maxAgeHours
            : config.maxAgeHours,
      };
      let adapterResult: AdapterResult;

      if (source.kind === "hn_algolia") {
        let payload: unknown;

        try {
          payload = JSON.parse(documentText);
        } catch {
          throw new Error("Hacker News response was not valid JSON");
        }

        adapterResult = extractHackerNewsCandidates(source, payload, adapterOptions);
      } else {
        const feed = parseFeed(documentText);

        if (source.kind === "google_news") {
          adapterResult = await extractGoogleNewsCandidates(source, feed, {
            ...adapterOptions,
            resolveGoogleUrl: (url) =>
              resolveGoogleNewsUrl(url, {
                fetchImpl,
                timeoutMs: config.resolveTimeoutMs,
                userAgent: config.userAgent,
              }),
            resolveConcurrency: config.resolveConcurrency,
          });
        } else if (source.kind === "rss") {
          adapterResult = extractRssCandidates(source, feed, adapterOptions);
        } else {
          throw new Error(`Unsupported source kind "${source.kind}"`);
        }
      }

      fetched = adapterResult.stats.fetched;
      considered = adapterResult.stats.considered;
      skipped += adapterResult.stats.skipped;
      errors += adapterResult.stats.errors;
      resolvedGoogleLinks = adapterResult.stats.resolvedGoogleLinks;
      unresolvedGoogleLinks = adapterResult.stats.unresolvedGoogleLinks;

      const uniqueCandidates: { candidate: CandidateItem; urlHash: string }[] = [];
      const seenHashes = new Set<string>();

      for (const candidate of adapterResult.candidates) {
        const urlHash = hashUrl(candidate.url);

        if (seenHashes.has(urlHash)) {
          skipped += 1;
          continue;
        }

        seenHashes.add(urlHash);
        uniqueCandidates.push({ candidate, urlHash });
      }

      const existingHashes = await findExistingHashes(tables, config, [...seenHashes]);

      for (const entry of uniqueCandidates) {
        if (existingHashes.has(entry.urlHash)) {
          skipped += 1;
          continue;
        }

        try {
          await tables.createRow({
            databaseId: config.databaseId,
            tableId: config.storiesTableId,
            rowId: ID.unique(),
            data: buildStoryData(entry.candidate, source, entry.urlHash, nowIso),
          });
          inserted += 1;
        } catch (insertError) {
          if (isAlreadyExistsError(insertError)) {
            skipped += 1;
            continue;
          }

          errors += 1;
          error(
            JSON.stringify({
              event: "story_insert_error",
              sourceId: source.$id,
              urlHash: entry.urlHash,
              error: safeErrorMessage(insertError),
            }),
          );
        }
      }

      await updateSourceRow(
        tables,
        config,
        source.$id,
        { lastFetchedAt: nowIso, lastError: "" },
        error,
      );
    } catch (sourceFailure) {
      errors += 1;
      sourceError = safeErrorMessage(sourceFailure);
      error(
        JSON.stringify({
          event: "source_error",
          sourceId: source.$id,
          kind: source.kind,
          error: sourceError,
        }),
      );
      await updateSourceRow(
        tables,
        config,
        source.$id,
        { lastFetchedAt: nowIso, lastError: truncateText(sourceError, 500) },
        error,
      );
    }

    const summary: SourceIngestSummary = {
      sourceId: source.$id,
      source: source.name,
      kind: source.kind,
      fetched,
      considered,
      inserted,
      skipped,
      errors,
      capped: Math.max(0, fetched - considered),
      ...(resolvedGoogleLinks !== undefined ? { resolvedGoogleLinks } : {}),
      ...(unresolvedGoogleLinks !== undefined ? { unresolvedGoogleLinks } : {}),
      ...(sourceError ? { error: truncateText(sourceError, 300) } : {}),
      durationMs: Date.now() - startedAt,
    };

    summaries.push(summary);
    log(JSON.stringify({ event: "source", ...summary }));
  }

  const totals = summaries.reduce<IngestTotals>(
    (accumulator, summary) => ({
      fetched: accumulator.fetched + summary.fetched,
      considered: accumulator.considered + summary.considered,
      inserted: accumulator.inserted + summary.inserted,
      skipped: accumulator.skipped + summary.skipped,
      errors: accumulator.errors + summary.errors,
      cooldown: accumulator.cooldown + (summary.cooldown ? 1 : 0),
    }),
    { fetched: 0, considered: 0, inserted: 0, skipped: 0, errors: 0, cooldown: 0 },
  );

  const result: IngestRunSummary = {
    runAt: nowIso,
    sourceFilter: options.sourceId ?? null,
    sources: summaries,
    totals,
  };

  log(
    JSON.stringify({
      event: "run_complete",
      runAt: nowIso,
      sourcesProcessed: summaries.length,
      ...totals,
    }),
  );

  return result;
}
