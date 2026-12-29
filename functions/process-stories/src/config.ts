export type ProcessConfig = {
  databaseId: string;
  storiesTableId: string;
  sourcesTableId: string;
  topicsTableId: string;
  subtopicsTableId: string;
  llmProvider: string;
  llmModel: string;
  llmClassifyModel: string;
  llmApiKey: string;
  llmBaseUrl: string;
  llmTimeoutMs: number;
  llmMaxOutputTokens: number;
  batchSize: number;
  concurrency: number;
  maxAttempts: number;
  confidenceThreshold: number;
  staleLockMinutes: number;
  runBudgetMs: number;
  fetchTimeoutMs: number;
  classifyMaxChars: number;
  summarizeMaxChars: number;
  userAgent: string;
};

function integer(value: string | undefined, fallback: number, min: number, max: number): number {
  if (!value) {
    return fallback;
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return fallback;
  }

  return Math.floor(parsed);
}

function float(value: string | undefined, fallback: number, min: number, max: number): number {
  if (!value) {
    return fallback;
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return fallback;
  }

  return parsed;
}

function required(value: string | undefined, name: string): string {
  const trimmed = value?.trim();

  if (!trimmed) {
    throw new Error(`${name} is not configured.`);
  }

  return trimmed;
}

export function resolveProcessConfig(
  env: Record<string, string | undefined> = process.env,
): ProcessConfig {
  return {
    databaseId: env.APPWRITE_DATABASE_ID?.trim() || "news_digest",
    storiesTableId: env.APPWRITE_STORIES_COLLECTION_ID?.trim() || "stories",
    sourcesTableId: env.APPWRITE_SOURCES_COLLECTION_ID?.trim() || "sources",
    topicsTableId: env.APPWRITE_TOPICS_COLLECTION_ID?.trim() || "topics",
    subtopicsTableId: env.APPWRITE_SUBTOPICS_COLLECTION_ID?.trim() || "subtopics",
    llmProvider: env.LLM_PROVIDER?.trim().toLowerCase() || "openrouter",
    llmModel: env.LLM_MODEL?.trim() || "",
    llmClassifyModel: env.LLM_CLASSIFY_MODEL?.trim() || "",
    llmApiKey: required(env.LLM_API_KEY, "LLM_API_KEY"),
    llmBaseUrl: env.LLM_BASE_URL?.trim() || "https://openrouter.ai/api/v1",
    llmTimeoutMs: integer(env.LLM_TIMEOUT_MS, 60_000, 5_000, 180_000),
    llmMaxOutputTokens: integer(env.LLM_MAX_OUTPUT_TOKENS, 1_200, 200, 8_000),
    batchSize: integer(env.PROCESS_BATCH_SIZE, 5, 1, 200),
    concurrency: integer(env.PROCESS_CONCURRENCY, 2, 1, 5),
    maxAttempts: integer(env.MAX_ATTEMPTS, 5, 1, 10),
    confidenceThreshold: float(env.CLASSIFY_CONFIDENCE_THRESHOLD, 0.6, 0, 1),
    staleLockMinutes: integer(env.STALE_LOCK_MINUTES, 10, 1, 240),
    runBudgetMs: integer(env.PROCESS_RUN_BUDGET_MS, 150_000, 10_000, 290_000),
    fetchTimeoutMs: integer(env.FETCH_TIMEOUT_MS, 15_000, 1_000, 60_000),
    classifyMaxChars: integer(env.CLASSIFY_MAX_CHARS, 2_000, 500, 10_000),
    summarizeMaxChars: integer(env.SUMMARIZE_MAX_CHARS, 20_000, 2_000, 60_000),
    userAgent: env.ARTICLE_USER_AGENT?.trim() || "NewsDigestBot/0.1 (+https://newsdigest.local)",
  };
}
