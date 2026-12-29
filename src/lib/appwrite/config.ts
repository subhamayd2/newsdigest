import { parsePublicEnv, type PublicEnv } from "@/lib/env-schema";

let cachedConfig: PublicEnv | undefined;

/**
 * Client-safe public configuration. Each NEXT_PUBLIC_* value is read with a
 * literal `process.env.X` access so Next.js can inline it into browser bundles.
 */
export function getAppwritePublicConfig(): PublicEnv {
  cachedConfig ??= parsePublicEnv({
    NEXT_PUBLIC_APPWRITE_ENDPOINT: process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT,
    NEXT_PUBLIC_APPWRITE_PROJECT_ID: process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  });

  return cachedConfig;
}
