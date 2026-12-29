import "server-only";

import { Client, TablesDB } from "node-appwrite";

import { getServerEnv } from "@/lib/env";

import { resolveAppwriteIds, type AppwriteIds } from "./ids";

function createBaseClient(): Client {
  const env = getServerEnv();

  return new Client()
    .setEndpoint(env.NEXT_PUBLIC_APPWRITE_ENDPOINT)
    .setProject(env.NEXT_PUBLIC_APPWRITE_PROJECT_ID);
}

let readClient: Client | undefined;

/**
 * Server-only client for public reads with the least-privilege read key.
 * Never import this module from a client component.
 */
export function getReadClient(): Client {
  readClient ??= createBaseClient().setKey(getServerEnv().APPWRITE_API_KEY);
  return readClient;
}

export function getReadTablesDB(): TablesDB {
  return new TablesDB(getReadClient());
}

export function getAppwriteIds(): AppwriteIds {
  return resolveAppwriteIds(process.env);
}
