import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/appwrite/auth-server";
import { parseFeedQuery } from "@/lib/stories/params";
import { getFeedPage } from "@/lib/stories/queries";
import type { FeedView } from "@/lib/stories/types";
import { getPreferencesForUser } from "@/lib/preferences/server";

export async function GET(request: Request) {
  const parsed = parseFeedQuery(new URL(request.url).searchParams);

  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const user = await getCurrentUser();
  let view: FeedView = "top";
  let topicIds: string[] = [];
  let subtopicIds: string[] = [];
  let localRegion: string | null = null;

  if (user) {
    const preferences = await getPreferencesForUser(user.$id);
    const onboarded = Boolean(preferences?.onboardingCompletedAt);

    if (onboarded && parsed.query.view !== "top") {
      view = "for-you";
      topicIds = preferences?.topicIds ?? [];
      subtopicIds = preferences?.subtopicIds ?? [];
      localRegion = preferences?.localRegion ?? null;
    } else if (!onboarded && parsed.query.view === "for-you") {
      return NextResponse.json({ error: "onboarding_required" }, { status: 403 });
    }
  }

  try {
    const page = await getFeedPage({
      view,
      topicIds,
      subtopicIds,
      localRegion,
      cursor: parsed.query.cursor,
      limit: parsed.query.limit,
    });

    const cacheControl =
      view === "for-you" ? "private, no-store" : "public, s-maxage=60, stale-while-revalidate=300";

    return NextResponse.json(page, {
      headers: { "Cache-Control": cacheControl },
    });
  } catch (error) {
    console.error(
      "Failed to load feed page:",
      error instanceof Error ? error.message : String(error),
    );
    return NextResponse.json({ error: "Failed to load feed" }, { status: 500 });
  }
}
