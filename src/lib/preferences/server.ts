import "server-only";

import { redirect } from "next/navigation";

import { requireUser } from "@/lib/appwrite/auth-server";
import { getAppwriteIds, getReadTablesDB } from "@/lib/appwrite/server";
import { TtlPromiseCache } from "@/lib/cache/ttl-cache";

const PREFERENCES_TTL_MS = 10_000;

const preferencesCache = new TtlPromiseCache<UserPreferences | null>(PREFERENCES_TTL_MS);

export function clearPreferencesCacheForUser(userId: string): void {
  preferencesCache.delete(userId);
}

export type UserPreferences = {
  topicIds: string[];
  subtopicIds: string[];
  localRegion: string | null;
  localRegionLabel: string | null;
  customInterestSlugs: string[];
  onboardingCompletedAt: string | null;
};

function isNotFoundError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 404
  );
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((item): item is string => typeof item === "string" && item.length > 0);
}

export async function getPreferencesForUser(userId: string): Promise<UserPreferences | null> {
  return preferencesCache.get(userId, async () => {
    const ids = getAppwriteIds();

    try {
      const tables = await getReadTablesDB();
      const row = await tables.getRow({
        databaseId: ids.databaseId,
        tableId: ids.collections.preferences,
        rowId: userId,
      });

      return {
        topicIds: toStringArray(row.topicIds),
        subtopicIds: toStringArray(row.subtopicIds),
        localRegion:
          typeof row.localRegion === "string" && row.localRegion.trim() !== ""
            ? row.localRegion.trim()
            : null,
        localRegionLabel:
          typeof row.localRegionLabel === "string" && row.localRegionLabel.trim() !== ""
            ? row.localRegionLabel.trim()
            : null,
        customInterestSlugs: toStringArray(row.customInterestSlugs),
        onboardingCompletedAt:
          typeof row.onboardingCompletedAt === "string" ? row.onboardingCompletedAt : null,
      };
    } catch (error) {
      if (isNotFoundError(error)) {
        return null;
      }

      throw error;
    }
  });
}

/**
 * Use on app routes that need a real reader account (settings, saved, feed).
 * Signed-in readers who have not finished onboarding are sent through it first.
 */
export async function requireOnboardedUser(nextPath: string) {
  const user = await requireUser(nextPath);
  const preferences = await getPreferencesForUser(user.$id);

  if (!preferences || !preferences.onboardingCompletedAt) {
    redirect("/onboarding");
  }

  return { user, preferences };
}

/**
 * Use on the onboarding page itself. A reader who already has preferences
 * should edit them in Settings instead of repeating onboarding.
 */
export async function requireOnboardingFlow() {
  const user = await requireUser("/onboarding");
  const preferences = await getPreferencesForUser(user.$id);

  if (preferences?.onboardingCompletedAt) {
    redirect("/");
  }

  return { user, preferences };
}
