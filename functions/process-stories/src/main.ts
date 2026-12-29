import { Client, TablesDB } from "node-appwrite";

import { resolveProcessConfig } from "./config.js";
import { isJevDecisionModel, OpenRouterJevClient } from "./llm/jev.js";
import { OpenRouterClient } from "./llm/openrouter.js";
import { runProcessStories } from "./worker.js";

type FunctionContext = {
  req: {
    method: string;
    headers: Record<string, string | string[] | undefined>;
    query: Record<string, string | string[] | undefined>;
    bodyText?: string;
  };
  res: {
    json: (body: unknown, statusCode?: number) => unknown;
  };
  log: (message: string) => void;
  error: (message: string) => void;
};

const MODEL_PATTERN = /^[A-Za-z0-9._:/~-]+$/;
const STORY_ID_PATTERN = /^[A-Za-z0-9._-]{1,36}$/;

function headerValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }

  return value;
}

function queryValues(value: string | string[] | undefined): string[] {
  if (!value) {
    return [];
  }

  const raw = Array.isArray(value) ? value : [value];
  return raw
    .flatMap((entry) => entry.split(","))
    .map((entry) => {
      const trimmed = entry.trim();

      try {
        return decodeURIComponent(trimmed);
      } catch {
        return trimmed;
      }
    })
    .filter((entry) => entry.length > 0);
}

function parseModelOverride(value: string | string[] | undefined): string | undefined {
  const [model] = queryValues(value);

  if (!model) {
    return undefined;
  }

  if (!MODEL_PATTERN.test(model)) {
    throw new Error("The model override contains invalid characters.");
  }

  return model;
}

function parseStoryIds(value: string | string[] | undefined): string[] | undefined {
  const storyIds = queryValues(value);

  if (storyIds.length === 0) {
    return undefined;
  }

  for (const storyId of storyIds) {
    if (!STORY_ID_PATTERN.test(storyId)) {
      throw new Error("The storyIds override contains an invalid story ID.");
    }
  }

  return storyIds;
}

export default async function main(context: FunctionContext) {
  const { req, res, log, error } = context;
  const apiKey =
    headerValue(req.headers["x-appwrite-key"]) ?? process.env.APPWRITE_FUNCTION_API_KEY;
  const projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID;
  const endpoint =
    process.env.APPWRITE_FUNCTION_API_ENDPOINT ??
    process.env.APPWRITE_ENDPOINT ??
    "https://sgp.cloud.appwrite.io/v1";

  if (!apiKey || !projectId) {
    error("Missing Appwrite function context (API key or project ID)");
    return res.json({ ok: false, error: "Function context is not configured" }, 500);
  }

  try {
    const config = resolveProcessConfig(process.env);

    if (config.llmProvider !== "openrouter") {
      throw new Error(`Unsupported LLM_PROVIDER "${config.llmProvider}".`);
    }

    const model = parseModelOverride(req.query.model) ?? config.llmModel;
    const classifyModel = parseModelOverride(req.query.classifyModel) ?? config.llmClassifyModel;

    if (!model) {
      throw new Error(
        "LLM_MODEL is not configured. Set LLM_MODEL on the Function or pass ?model=...",
      );
    }

    if (!MODEL_PATTERN.test(model)) {
      throw new Error("LLM_MODEL contains invalid characters.");
    }

    if (!classifyModel) {
      throw new Error("LLM_CLASSIFY_MODEL is not configured.");
    }

    if (!MODEL_PATTERN.test(classifyModel)) {
      throw new Error("LLM_CLASSIFY_MODEL contains invalid characters.");
    }

    if (!isJevDecisionModel(classifyModel)) {
      throw new Error(
        "LLM_CLASSIFY_MODEL must be a Jev decisions model such as typesafe/jev-1.16.",
      );
    }

    const storyIds = parseStoryIds(req.query.storyIds);
    const client = new Client().setEndpoint(endpoint).setProject(projectId).setKey(apiKey);
    const tables = new TablesDB(client);
    const llm = new OpenRouterClient({
      apiKey: config.llmApiKey,
      baseUrl: config.llmBaseUrl,
      timeoutMs: config.llmTimeoutMs,
      referer: "https://newsdigest.example",
      title: "News Digest",
    });
    const jev = new OpenRouterJevClient({
      apiKey: config.llmApiKey,
      baseUrl: config.llmBaseUrl,
      timeoutMs: config.llmTimeoutMs,
      referer: "https://newsdigest.example",
      title: "News Digest",
    });

    log(
      JSON.stringify({
        event: "run_start",
        model,
        classifyModel,
        storyIds: storyIds ?? null,
        batchSize: config.batchSize,
        concurrency: config.concurrency,
      }),
    );

    const summary = await runProcessStories({
      tables,
      config: { ...config, llmModel: model, llmClassifyModel: classifyModel },
      llm,
      jevClient: jev,
      fetchImpl: fetch,
      log: (line) => log(line),
      error: (line) => error(line),
      storyIds,
    });

    return res.json({ ok: !summary.configError, ...summary }, summary.configError ? 500 : 200);
  } catch (runError) {
    const message = runError instanceof Error ? runError.message : String(runError);
    error(`Processing run failed: ${message}`);
    return res.json({ ok: false, error: "Processing run failed" }, 500);
  }
}
