import { connection } from "next/server";
import { redirect } from "next/navigation";

import { FeedExperience } from "@/components/feed/feed-experience";
import { getCurrentUser } from "@/lib/appwrite/auth-server";
import { getBookmarkedStoryIdsForUser } from "@/lib/bookmarks/queries";
import { getPreferencesForUser } from "@/lib/preferences/server";
import { getFeedPage } from "@/lib/stories/queries";
import { getCachedTopFeedPage } from "@/lib/stories/top-cache";
import { FEED_PAGE_SIZE, type FeedView } from "@/lib/stories/types";

export const instant = false;

export default async function Home({ searchParams }: PageProps<"/">) {
  await connection();
  const user = await getCurrentUser();
  const params = await searchParams;
  const rawView = Array.isArray(params.view) ? params.view[0] : params.view;

  let view: FeedView = "top";
  let topicIds: string[] = [];
  let subtopicIds: string[] = [];
  let localRegion: string | null = null;
  let customInterestSlugs: string[] = [];
  let initialBookmarkedIds: string[] = [];

  if (user) {
    const preferences = await getPreferencesForUser(user.$id);

    if (!preferences || !preferences.onboardingCompletedAt) {
      redirect("/onboarding");
    }

    view = rawView === "top" ? "top" : "for-you";
    topicIds = preferences.topicIds;
    subtopicIds = preferences.subtopicIds;
    localRegion = preferences.localRegion;
    customInterestSlugs = preferences.customInterestSlugs;

    const [bookmarkedIds, page] = await Promise.all([
      getBookmarkedStoryIdsForUser(user.$id),
      view === "top"
        ? getCachedTopFeedPage({ limit: FEED_PAGE_SIZE })
        : getFeedPage({
            view,
            topicIds,
            subtopicIds,
            localRegion,
            customInterestSlugs,
            limit: FEED_PAGE_SIZE,
          }),
    ]);
    initialBookmarkedIds = bookmarkedIds;

    return (
      <FeedExperience
        signedIn
        initialView={view}
        initialPage={page}
        initialBookmarkedIds={initialBookmarkedIds}
      />
    );
  }

  const initialPage = await getCachedTopFeedPage({ limit: FEED_PAGE_SIZE });

  return (
    <FeedExperience
      signedIn={false}
      initialView={view}
      initialPage={initialPage}
      initialBookmarkedIds={initialBookmarkedIds}
    />
  );
}
