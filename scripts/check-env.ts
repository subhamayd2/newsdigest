import { loadEnvConfig } from "@next/env";

import { resolveAppwriteIds } from "../src/lib/appwrite/ids";
import { parseServerEnv } from "../src/lib/env-schema";

// Next.js loads .env.local, .env, etc. This script runs outside the Next.js
// runtime, so load the same files explicitly before validating.
loadEnvConfig(process.cwd());

try {
  const env = parseServerEnv(process.env);
  const ids = resolveAppwriteIds(process.env);

  console.log("Environment OK");
  console.log(`  Appwrite endpoint: ${env.NEXT_PUBLIC_APPWRITE_ENDPOINT}`);
  console.log(`  Appwrite project: ${env.NEXT_PUBLIC_APPWRITE_PROJECT_ID}`);
  console.log(`  App URL: ${env.NEXT_PUBLIC_APP_URL}`);
  console.log(`  Database: ${ids.databaseId}`);
  console.log(`  Tables: ${Object.values(ids.collections).join(", ")}`);
  console.log("  Server API key: configured");
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
