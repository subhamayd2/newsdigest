import "server-only";

import { headers } from "next/headers";
import { Client, TablesDB } from "node-appwrite";

import { getServerEnv } from "@/lib/env";

import { resolveAppwriteIds, type AppwriteIds } from "./ids";

async function resolveReadKey(): Promise<string> {
  // On Appwrite Sites every SSR request carries a short-lived key with the
  // site's granted scopes. Use it per request rather than sharing a client.
  try {
    const requestKey = (await headers()).get("x-appwrite-key")?.trim();

    if (requestKey) {
      return requestKey;
    }
  } catch {
    // Outside a request scope; fall back to configured/build-time keys.
  }

  const envKey = getServerEnv().APPWRITE_API_KEY?.trim();
  const siteBuildKey = process.env.APPWRITE_SITE_API_KEY?.trim();
  const key = envKey || siteBuildKey;

  if (!key) {
    throw new Error(
      "Missing Appwrite API key: expected x-appwrite-key header or APPWRITE_API_KEY.",
    );
  }

  return key;
}

/**
 * Server-only client for content reads. On Appwrite Sites this uses the
 * per-request ephemeral key; locally it falls back to APPWRITE_API_KEY.
 * Never import this module from a client component.
 */
export async function getReadTablesDB(): Promise<TablesDB> {
  const env = getServerEnv();
  const key = await resolveReadKey();
  const client = new Client()
    .setEndpoint(env.NEXT_PUBLIC_APPWRITE_ENDPOINT)
    .setProject(env.NEXT_PUBLIC_APPWRITE_PROJECT_ID)
    .setKey(key);

  return new TablesDB(client);
}

export function getAppwriteIds(): AppwriteIds {
  return resolveAppwriteIds(process.env);
}
