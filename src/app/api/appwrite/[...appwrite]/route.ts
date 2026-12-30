import { createAppwriteHandlers } from "@appwrite.io/react/handlers/next";

import { getServerEnv } from "@/lib/env";
import { authRateLimiter, getClientIp, rateLimitHeaders } from "@/lib/rate-limit";

function apiKeyFor(request: Request): string {
  return (
    request.headers.get("x-appwrite-key")?.trim() ||
    getServerEnv().APPWRITE_API_KEY?.trim() ||
    process.env.APPWRITE_SITE_API_KEY?.trim() ||
    ""
  );
}

function handlers(apiKey: string) {
  const env = getServerEnv();

  return createAppwriteHandlers({
    endpoint: env.NEXT_PUBLIC_APPWRITE_ENDPOINT,
    projectId: env.NEXT_PUBLIC_APPWRITE_PROJECT_ID,
    apiKey,
    basePath: "/api/appwrite",
    // The default is secure=true. Relax it only for local HTTP development.
    cookieOptions: { secure: process.env.NODE_ENV === "production" },
  });
}

function rateLimited(request: Request): Response | null {
  const result = authRateLimiter.check(getClientIp(request));

  if (result.allowed) {
    return null;
  }

  return Response.json(
    { error: "Too many authentication attempts. Try again shortly." },
    { status: 429, headers: rateLimitHeaders(result) },
  );
}

export async function GET(request: Request) {
  const limited = rateLimited(request);

  if (limited) {
    return limited;
  }

  return handlers(apiKeyFor(request)).GET(request);
}

export async function POST(request: Request) {
  const limited = rateLimited(request);

  if (limited) {
    return limited;
  }

  return handlers(apiKeyFor(request)).POST(request);
}
