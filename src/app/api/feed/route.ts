import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/appwrite/auth-server";
import { getPreferencesForUser } from "@/lib/preferences/server";
import { feedRateLimiter, getClientIp, rateLimitHeaders } from "@/lib/rate-limit";
import { parseFeedQuery } from "@/lib/stories/params";
import { getFeedPage } from "@/lib/stories/queries";
import { getCachedTopFeedPage } from "@/lib/stories/top-cache";
import type { FeedView } from "@/lib/stories/types";

const PUBLIC_TOP_CACHE_CONTROL = "public, s-maxage=60, stale-while-revalidate=300";
const PRIVATE_FEED_CACHE_CONTROL = "private, no-store";

export async function GET(request: Request) {
  const rateLimit = feedRateLimiter.check(getClientIp(request));

  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Try again shortly." },
      { status: 429, headers: rateLimitHeaders(rateLimit) },
    );
  }

  const parsed = parseFeedQuery(new URL(request.url).searchParams);

  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const rateHeaders = rateLimitHeaders(rateLimit);

  try {
    if (parsed.query.view === "top") {
      const page = await getCachedTopFeedPage({
        cursor: parsed.query.cursor,
        limit: parsed.query.limit,
      });

      return NextResponse.json(page, {
        headers: { "Cache-Control": PUBLIC_TOP_CACHE_CONTROL, ...rateHeaders },
      });
    }

    const user = await getCurrentUser();
    let view: FeedView = "top";
    let topicIds: string[] = [];
    let subtopicIds: string[] = [];
    let localRegion: string | null = null;
    let customInterestSlugs: string[] = [];

    if (user) {
      const preferences = await getPreferencesForUser(user.$id);
      const onboarded = Boolean(preferences?.onboardingCompletedAt);

      if (onboarded) {
        view = "for-you";
        topicIds = preferences?.topicIds ?? [];
        subtopicIds = preferences?.subtopicIds ?? [];
        localRegion = preferences?.localRegion ?? null;
        customInterestSlugs = preferences?.customInterestSlugs ?? [];
      } else if (parsed.query.view === "for-you") {
        return NextResponse.json({ error: "onboarding_required" }, { status: 403 });
      }
    }

    const page =
      view === "top"
        ? await getCachedTopFeedPage({
            cursor: parsed.query.cursor,
            limit: parsed.query.limit,
          })
        : await getFeedPage({
            view: "for-you",
            topicIds,
            subtopicIds,
            localRegion,
            customInterestSlugs,
            cursor: parsed.query.cursor,
            limit: parsed.query.limit,
          });

    const cacheControl = view === "for-you" ? PRIVATE_FEED_CACHE_CONTROL : PUBLIC_TOP_CACHE_CONTROL;

    return NextResponse.json(page, {
      headers: { "Cache-Control": cacheControl, ...rateHeaders },
    });
  } catch (error) {
    console.error(
      "Failed to load feed page:",
      error instanceof Error ? error.message : String(error),
    );
    return NextResponse.json({ error: "Failed to load feed" }, { status: 500 });
  }
}
