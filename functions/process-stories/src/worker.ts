import { Query } from "node-appwrite";

import { classifyStoryWithJev } from "./classify.js";
import type { ProcessConfig } from "./config.js";
import { LlmError, StoryError } from "./errors.js";
import { ArticleExtractor } from "./extract.js";
import { isJevDecisionModel } from "./llm/jev.js";
import { PROMPT_VERSION } from "./prompts.js";
import { summarizeStory } from "./summarize.js";
import { loadSources, loadTaxonomy } from "./taxonomy.js";
import type {
  JevClient,
  LlmClient,
  LlmUsage,
  ProcessTables,
  SourceRef,
  StoryRow,
  Taxonomy,
} from "./types.js";
import { addUsage, emptyUsage } from "./types.js";

const RETRY_DELAYS_MINUTES = [1, 5, 15, 60];

export function retryDelayMinutes(attempt: number): number {
  if (!Number.isFinite(attempt) || attempt < 1) {
    return RETRY_DELAYS_MINUTES[0];
  }

  return RETRY_DELAYS_MINUTES[Math.min(Math.floor(attempt) - 1, RETRY_DELAYS_MINUTES.length - 1)];
}

export function isStaleLock(
  processingStartedAt: string | null | undefined,
  now: Date,
  staleLockMinutes: number,
): boolean {
  if (!processingStartedAt) {
    return true;
  }

  const startedAt = Date.parse(processingStartedAt);

  if (!Number.isFinite(startedAt)) {
    return true;
  }

  return now.getTime() - startedAt >= staleLockMinutes * 60_000;
}

export type StoryOutcome = "ready" | "failed" | "retried" | "skipped" | "config_released";

export type StoryErrorClass = "config" | "permanent" | "transient";

export type StoryResult = {
  storyId: string;
  urlHash: string;
  outcome: StoryOutcome;
  stage: string;
  attempts: number;
  errorCode?: string;
  errorClass?: StoryErrorClass;
  model: string;
  classificationModel: string;
  classificationInputTokens: number;
  classificationOutputTokens: number;
  inputTokens: number;
  outputTokens: number;
  contentSource?: "article" | "excerpt";
  classificationSource?: "llm" | "source_default";
  classificationConfidence?: number;
  durationMs: number;
};

export type ProcessConfigError = {
  code: string;
  message: string;
};

export type ProcessRunSummary = {
  runAt: string;
  model: string;
  classifyModel: string;
  reclaimed: number;
  selected: number;
  counts: {
    ready: number;
    failed: number;
    retried: number;
    skipped: number;
    configReleased: number;
  };
  configError: ProcessConfigError | null;
  totals: LlmUsage;
  stories: StoryResult[];
};

export type ProcessRunOptions = {
  tables: ProcessTables;
  config: ProcessConfig;
  llm: LlmClient;
  jevClient: JevClient;
  fetchImpl?: typeof fetch;
  now?: Date;
  clock?: () => Date;
  log?: (line: string) => void;
  error?: (line: string) => void;
  storyIds?: string[];
};

type RunState = {
  configError: ProcessConfigError | null;
};

function isNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 404
  );
}

function shortMessage(value: string, max = 500): string {
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

function classifyFailure(error: unknown): {
  kind: StoryErrorClass;
  code: string;
  message: string;
} {
  if (error instanceof LlmError) {
    return {
      kind: error.kind === "config" ? "config" : "transient",
      code: error.code,
      message: error.message,
    };
  }

  if (error instanceof StoryError) {
    return {
      kind: error.permanent ? "permanent" : "transient",
      code: error.code,
      message: error.message,
    };
  }

  return {
    kind: "transient",
    code: "unexpected_error",
    message: error instanceof Error ? error.message : String(error),
  };
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function runWorker(): Promise<void> {
    for (;;) {
      const index = nextIndex;
      nextIndex += 1;

      if (index >= items.length) {
        return;
      }

      results[index] = await worker(items[index], index);
    }
  }

  const workers = Array.from({ length: Math.max(1, Math.min(concurrency, items.length)) }, () =>
    runWorker(),
  );

  await Promise.all(workers);
  return results;
}

async function reclaimStaleLocks(
  tables: ProcessTables,
  config: ProcessConfig,
  now: Date,
): Promise<number> {
  const result = await tables.listRows({
    databaseId: config.databaseId,
    tableId: config.storiesTableId,
    queries: [Query.equal("status", "processing"), Query.limit(100)],
  });
  const nowIso = now.toISOString();
  let reclaimed = 0;

  for (const row of result.rows) {
    const story = row as unknown as StoryRow;

    if (!isStaleLock(story.processingStartedAt, now, config.staleLockMinutes)) {
      continue;
    }

    const attempts = Number(story.attempts ?? 0);
    const exhausted = attempts >= config.maxAttempts;
    const data: Record<string, unknown> = {
      status: exhausted ? "failed" : "pending",
      processingStartedAt: null,
      nextAttemptAt: exhausted ? null : nowIso,
      lastError: exhausted ? "stale_lock" : "stale_lock_reclaimed",
    };

    if (exhausted) {
      data.processedAt = nowIso;
    }

    await tables.updateRow({
      databaseId: config.databaseId,
      tableId: config.storiesTableId,
      rowId: story.$id,
      data,
    });
    reclaimed += 1;
  }

  return reclaimed;
}

async function selectStories(
  tables: ProcessTables,
  config: ProcessConfig,
  nowIso: string,
  storyIds: string[] | undefined,
): Promise<StoryRow[]> {
  if (storyIds && storyIds.length > 0) {
    const selected: StoryRow[] = [];
    const seen = new Set<string>();

    for (const storyId of storyIds) {
      if (seen.has(storyId)) {
        continue;
      }

      seen.add(storyId);

      if (selected.length >= config.batchSize) {
        break;
      }

      try {
        const row = await tables.getRow({
          databaseId: config.databaseId,
          tableId: config.storiesTableId,
          rowId: storyId,
        });

        if (row.status === "pending") {
          selected.push(row as unknown as StoryRow);
        }
      } catch (error) {
        if (!isNotFound(error)) {
          throw error;
        }
      }
    }

    return selected;
  }

  const result = await tables.listRows({
    databaseId: config.databaseId,
    tableId: config.storiesTableId,
    queries: [
      Query.equal("status", "pending"),
      Query.lessThanEqual("nextAttemptAt", nowIso),
      Query.orderAsc("nextAttemptAt"),
      Query.limit(config.batchSize),
    ],
  });

  return result.rows as unknown as StoryRow[];
}

type ProcessStoryArgs = {
  story: StoryRow;
  tables: ProcessTables;
  config: ProcessConfig;
  extractor: ArticleExtractor;
  taxonomy: Taxonomy;
  sources: Map<string, SourceRef>;
  llm: LlmClient;
  jevClient: JevClient;
  classifyModel: string;
  clock: () => Date;
  deadlineAt: number;
  state: RunState;
  log?: (line: string) => void;
  error?: (line: string) => void;
};

async function processStory(args: ProcessStoryArgs): Promise<StoryResult> {
  const { story, tables, config, state } = args;
  const startedAt = Date.now();
  const originalAttempts = Number(story.attempts ?? 0);
  let usage = emptyUsage();
  let classificationUsage = emptyUsage();
  let contentSource: "article" | "excerpt" | undefined;
  let classificationSource: "llm" | "source_default" | undefined;
  let classificationConfidence: number | undefined;
  let contentHash: string | undefined;

  const baseResult = (): Omit<StoryResult, "outcome" | "stage" | "attempts"> => ({
    storyId: story.$id,
    urlHash: story.urlHash,
    model: config.llmModel,
    classificationModel: args.classifyModel,
    classificationInputTokens: classificationUsage.inputTokens,
    classificationOutputTokens: classificationUsage.outputTokens,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    ...(contentSource ? { contentSource } : {}),
    ...(classificationSource ? { classificationSource } : {}),
    ...(classificationConfidence !== undefined ? { classificationConfidence } : {}),
    durationMs: Date.now() - startedAt,
  });

  const logStory = (result: StoryResult, extra: { message?: string } = {}): void => {
    const line = JSON.stringify({ event: "story", ...result, ...extra });
    const isError =
      result.outcome === "failed" ||
      result.outcome === "retried" ||
      result.outcome === "config_released";

    if (isError) {
      args.error?.(line);
    } else {
      args.log?.(line);
    }
  };

  if (state.configError) {
    return {
      ...baseResult(),
      outcome: "skipped",
      stage: "skipped",
      attempts: originalAttempts,
    };
  }

  if (args.clock().getTime() >= args.deadlineAt) {
    const result: StoryResult = {
      ...baseResult(),
      outcome: "skipped",
      stage: "skipped",
      attempts: originalAttempts,
      errorCode: "run_budget_exhausted",
    };
    logStory(result);
    return result;
  }

  const attempt = originalAttempts + 1;
  let stage = "claim";

  try {
    await tables.updateRow({
      databaseId: config.databaseId,
      tableId: config.storiesTableId,
      rowId: story.$id,
      data: {
        status: "processing",
        processingStartedAt: args.clock().toISOString(),
        attempts: attempt,
        nextAttemptAt: null,
        lastError: "",
      },
    });

    stage = "extract";
    const extracted = await args.extractor.extract({
      url: story.url,
      title: story.title,
      rawExcerpt: story.rawExcerpt,
      imageUrl: story.imageUrl,
    });
    contentSource = extracted.source;
    contentHash = extracted.contentHash;

    stage = "classify";
    const source = args.sources.get(story.sourceId);
    const sourceName = story.sourceName || source?.name || "Unknown source";
    const sourceDefaultSubtopicId = source?.defaultSubtopicId ?? "";
    const classification = await classifyStoryWithJev({
      jev: args.jevClient,
      model: args.classifyModel,
      taxonomy: args.taxonomy,
      sourceName,
      sourceDefaultSubtopicId,
      title: story.title,
      content: extracted.text.slice(0, config.classifyMaxChars),
      confidenceThreshold: config.confidenceThreshold,
    });
    usage = addUsage(usage, classification.usage);
    classificationUsage = classification.usage;
    classificationSource = classification.classificationSource;
    classificationConfidence = classification.classificationConfidence;

    stage = "summarize";
    const topicName =
      args.taxonomy.topicById.get(classification.topicId)?.name ?? classification.topicId;
    const subtopicName =
      args.taxonomy.subtopicById.get(classification.subtopicId)?.name ?? classification.subtopicId;
    const summarized = await summarizeStory({
      llm: args.llm,
      model: config.llmModel,
      maxOutputTokens: config.llmMaxOutputTokens,
      title: story.title,
      sourceName,
      topicName,
      subtopicName,
      content: extracted.text.slice(0, config.summarizeMaxChars),
    });
    usage = addUsage(usage, summarized.usage);

    const storedInputTokens = Number(story.llmInputTokens ?? 0) + usage.inputTokens;
    const storedOutputTokens = Number(story.llmOutputTokens ?? 0) + usage.outputTokens;
    const completedAt = args.clock();

    stage = "publish";
    await tables.updateRow({
      databaseId: config.databaseId,
      tableId: config.storiesTableId,
      rowId: story.$id,
      data: {
        status: "ready",
        summary: summarized.summary,
        keyPoints: summarized.keyPoints,
        topicId: classification.topicId,
        subtopicId: classification.subtopicId,
        ...(classification.topicId === "local-news" && !story.region ? { region: "india" } : {}),
        summarySource: "llm",
        classificationSource: classification.classificationSource,
        ...(classificationConfidence !== undefined ? { classificationConfidence } : {}),
        llmModel: config.llmModel,
        promptVersion: PROMPT_VERSION,
        contentHash,
        processedAt: completedAt.toISOString(),
        llmInputTokens: storedInputTokens,
        llmOutputTokens: storedOutputTokens,
        lastError: "",
        processingStartedAt: null,
        nextAttemptAt: null,
        ...(extracted.imageUrl ? { imageUrl: extracted.imageUrl } : {}),
      },
    });

    const result: StoryResult = {
      ...baseResult(),
      outcome: "ready",
      stage: "complete",
      attempts: attempt,
    };
    logStory(result);
    return result;
  } catch (error) {
    const failure = classifyFailure(error);
    const attemptsUsed = failure.kind === "config" ? originalAttempts : attempt;

    if (stage === "claim") {
      const result: StoryResult = {
        ...baseResult(),
        outcome: "skipped",
        stage,
        attempts: originalAttempts,
        errorCode: failure.code,
        errorClass: failure.kind,
      };
      logStory(result, { message: shortMessage(failure.message) });
      return result;
    }

    const storedInputTokens = Number(story.llmInputTokens ?? 0) + usage.inputTokens;
    const storedOutputTokens = Number(story.llmOutputTokens ?? 0) + usage.outputTokens;
    const failedAt = args.clock();
    const commonData: Record<string, unknown> = {
      processingStartedAt: null,
      lastError: failure.code,
      llmModel: config.llmModel,
      llmInputTokens: storedInputTokens,
      llmOutputTokens: storedOutputTokens,
      ...(contentHash ? { contentHash } : {}),
    };

    if (failure.kind === "config") {
      state.configError = { code: failure.code, message: failure.message };
      args.error?.(
        JSON.stringify({
          event: "llm_config_error",
          code: failure.code,
          message: shortMessage(failure.message),
        }),
      );

      try {
        await tables.updateRow({
          databaseId: config.databaseId,
          tableId: config.storiesTableId,
          rowId: story.$id,
          data: {
            ...commonData,
            status: "pending",
            attempts: originalAttempts,
            nextAttemptAt: failedAt.toISOString(),
          },
        });
      } catch (updateError) {
        args.error?.(
          JSON.stringify({
            event: "story_error",
            storyId: story.$id,
            stage: "release",
            errorCode: "db_update_failed",
            message: shortMessage(
              updateError instanceof Error ? updateError.message : String(updateError),
            ),
          }),
        );
      }

      const result: StoryResult = {
        ...baseResult(),
        outcome: "config_released",
        stage,
        attempts: attemptsUsed,
        errorCode: failure.code,
        errorClass: failure.kind,
      };
      logStory(result, { message: shortMessage(failure.message) });
      return result;
    }

    const failed = failure.kind === "permanent" || attempt >= config.maxAttempts;
    const nextAttemptAt = failed
      ? null
      : new Date(failedAt.getTime() + retryDelayMinutes(attempt) * 60_000).toISOString();

    try {
      await tables.updateRow({
        databaseId: config.databaseId,
        tableId: config.storiesTableId,
        rowId: story.$id,
        data: {
          ...commonData,
          status: failed ? "failed" : "pending",
          nextAttemptAt,
          ...(failed ? { processedAt: failedAt.toISOString() } : {}),
        },
      });
    } catch (updateError) {
      args.error?.(
        JSON.stringify({
          event: "story_error",
          storyId: story.$id,
          stage: "failure_update",
          errorCode: "db_update_failed",
          message: shortMessage(
            updateError instanceof Error ? updateError.message : String(updateError),
          ),
        }),
      );
    }

    const result: StoryResult = {
      ...baseResult(),
      outcome: failed ? "failed" : "retried",
      stage,
      attempts: attemptsUsed,
      errorCode: failure.code,
      errorClass: failure.kind,
    };
    logStory(result, { message: shortMessage(failure.message) });
    return result;
  }
}

export async function runProcessStories(options: ProcessRunOptions): Promise<ProcessRunSummary> {
  const { tables, config, llm, storyIds } = options;
  const fixedNow = options.now;
  const clock = options.clock ?? (fixedNow ? () => fixedNow : () => new Date());
  const now = options.now ?? clock();
  const nowIso = now.toISOString();
  const runAt = nowIso;
  const deadlineAt = now.getTime() + config.runBudgetMs;

  if (!config.llmModel) {
    throw new Error("LLM_MODEL is not configured.");
  }

  const classifyModel = config.llmClassifyModel;

  if (isJevDecisionModel(config.llmModel)) {
    throw new Error("LLM_MODEL must be a text generation model; use LLM_CLASSIFY_MODEL for Jev.");
  }

  if (!classifyModel) {
    throw new Error("LLM_CLASSIFY_MODEL is not configured.");
  }

  if (!isJevDecisionModel(classifyModel)) {
    throw new Error(
      "LLM_CLASSIFY_MODEL must be a Jev decisions model (for example typesafe/jev-1.16).",
    );
  }

  const reclaimed = await reclaimStaleLocks(tables, config, now);
  const selectedStories = await selectStories(tables, config, nowIso, storyIds);

  if (selectedStories.length === 0) {
    const emptySummary: ProcessRunSummary = {
      runAt,
      model: config.llmModel,
      classifyModel,
      reclaimed,
      selected: 0,
      counts: { ready: 0, failed: 0, retried: 0, skipped: 0, configReleased: 0 },
      configError: null,
      totals: emptyUsage(),
      stories: [],
    };
    options.log?.(JSON.stringify({ event: "run_complete", ...emptySummary }));
    return emptySummary;
  }

  const [taxonomy, sources] = await Promise.all([
    loadTaxonomy(tables, config),
    loadSources(tables, config),
  ]);

  if (taxonomy.topics.length === 0 || taxonomy.subtopicById.size === 0) {
    throw new Error("No active taxonomy is available.");
  }

  const extractor = new ArticleExtractor({
    fetchImpl: options.fetchImpl,
    timeoutMs: config.fetchTimeoutMs,
    userAgent: config.userAgent,
  });
  const state: RunState = { configError: null };
  const selected = selectedStories.slice(0, config.batchSize);
  const stories = await mapWithConcurrency(selected, config.concurrency, (story) =>
    processStory({
      story,
      tables,
      config,
      extractor,
      taxonomy,
      sources,
      llm,
      jevClient: options.jevClient,
      classifyModel,
      clock,
      deadlineAt,
      state,
      log: options.log,
      error: options.error,
    }),
  );

  const counts = {
    ready: stories.filter((story) => story.outcome === "ready").length,
    failed: stories.filter((story) => story.outcome === "failed").length,
    retried: stories.filter((story) => story.outcome === "retried").length,
    skipped: stories.filter((story) => story.outcome === "skipped").length,
    configReleased: stories.filter((story) => story.outcome === "config_released").length,
  };
  const totals = stories.reduce<LlmUsage>(
    (sum, story) => ({
      inputTokens: sum.inputTokens + story.inputTokens,
      outputTokens: sum.outputTokens + story.outputTokens,
    }),
    emptyUsage(),
  );
  const summary: ProcessRunSummary = {
    runAt,
    model: config.llmModel,
    classifyModel,
    reclaimed,
    selected: selected.length,
    counts,
    configError: state.configError,
    totals,
    stories,
  };

  options.log?.(JSON.stringify({ event: "run_complete", ...summary }));
  return summary;
}
