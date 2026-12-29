import { createAppwriteHandlers } from "@appwrite.io/react/handlers/next";

import { getServerEnv } from "@/lib/env";

function handlers() {
  const env = getServerEnv();

  return createAppwriteHandlers({
    endpoint: env.NEXT_PUBLIC_APPWRITE_ENDPOINT,
    projectId: env.NEXT_PUBLIC_APPWRITE_PROJECT_ID,
    apiKey: env.APPWRITE_API_KEY,
    basePath: "/api/appwrite",
    // The default is secure=true. Relax it only for local HTTP development.
    cookieOptions: { secure: process.env.NODE_ENV === "production" },
  });
}

export async function GET(request: Request) {
  return handlers().GET(request);
}

export async function POST(request: Request) {
  return handlers().POST(request);
}
