import "server-only";

import { parseServerEnv, type ServerEnv } from "@/lib/env-schema";

let cachedEnv: ServerEnv | undefined;

/**
 * Lazily validates the server environment. Kept lazy so the static app shell
 * can build and render before Appwrite credentials are configured.
 */
export function getServerEnv(): ServerEnv {
  cachedEnv ??= parseServerEnv(process.env);
  return cachedEnv;
}
