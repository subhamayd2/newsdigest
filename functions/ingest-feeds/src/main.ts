import { Client, TablesDB } from "node-appwrite";

import { resolveIngestConfig, runIngestion } from "./ingest.js";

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

function headerValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }

  return value;
}

function queryValue(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  const trimmed = raw?.trim();
  return trimmed ? trimmed : undefined;
}

export default async function main(context: FunctionContext) {
  const { req, res, log, error } = context;
  const apiKey =
    headerValue(req.headers["x-appwrite-key"]) ?? process.env.APPWRITE_FUNCTION_API_KEY;
  const projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID;
  const endpoint =
    process.env.APPWRITE_FUNCTION_API_ENDPOINT ??
    process.env.APPWRITE_ENDPOINT ??
    "https://cloud.appwrite.io/v1";

  if (!apiKey || !projectId) {
    error("Missing Appwrite function context (API key or project ID)");
    return res.json({ ok: false, error: "Function context is not configured" }, 500);
  }

  try {
    const client = new Client().setEndpoint(endpoint).setProject(projectId).setKey(apiKey);
    const tables = new TablesDB(client);
    const summary = await runIngestion({
      tables,
      config: resolveIngestConfig(process.env),
      fetchImpl: fetch,
      log: (line) => log(line),
      error: (line) => error(line),
      sourceId: queryValue(req.query.sourceId),
    });

    return res.json({ ok: true, ...summary });
  } catch (runError) {
    const message = runError instanceof Error ? runError.message : String(runError);
    error(`Ingestion run failed: ${message}`);
    return res.json({ ok: false, error: "Ingestion run failed" }, 500);
  }
}
