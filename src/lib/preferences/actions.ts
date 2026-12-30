"use server";

import { Permission, Role, TablesDB } from "node-appwrite";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getCurrentUser, getServerAuthHelpers } from "@/lib/appwrite/auth-server";
import { getAppwriteIds } from "@/lib/appwrite/server";
import { getActiveInterests, getInterestBySlug } from "@/lib/interests/queries";
import { normalizeInterestSlugList } from "@/lib/interests/validation";
import { isLocalRegionSlug } from "@/lib/preferences/regions";
import {
  normalizeSelection,
  ONBOARDING_MAX_TOPICS,
  SELECTION_ERRORS,
  type NormalizedSelection,
} from "@/lib/preferences/selection";
import { clearPreferencesCacheForUser, getPreferencesForUser } from "@/lib/preferences/server";
import { getTaxonomy } from "@/lib/taxonomy/queries";

export type SavePreferencesInput = {
  topicIds: string[];
  subtopicIds: string[];
  customInterestSlugs?: string[];
};

export type SavePreferencesResult = { ok: true } | { ok: false; error: string };

const selectionSchema = z.object({
  topicIds: z.array(z.string().trim().min(1).max(36)).max(50),
  subtopicIds: z.array(z.string().trim().min(1).max(36)).max(150),
  customInterestSlugs: z.array(z.string().trim().min(1).max(60)).max(50).optional(),
});

const localRegionSchema = z.object({
  region: z
    .string()
    .trim()
    .refine((value) => isLocalRegionSlug(value), { message: "Invalid local region." }),
  label: z.string().trim().min(1).max(120),
});

function isNotFoundError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 404
  );
}

export async function savePreferences(input: SavePreferencesInput): Promise<SavePreferencesResult> {
  const parsed = selectionSchema.safeParse(input);

  if (!parsed.success) {
    return { ok: false, error: SELECTION_ERRORS.invalid };
  }

  try {
    const user = await getCurrentUser();

    if (!user) {
      return {
        ok: false,
        error: "Your session has expired. Sign in again to save your topics.",
      };
    }

    const catalog = await getTaxonomy();
    const existingPreferences = await getPreferencesForUser(user.$id);
    const maxTopics = existingPreferences?.onboardingCompletedAt
      ? catalog.length
      : ONBOARDING_MAX_TOPICS;
    const normalized = normalizeSelection(parsed.data, catalog, { maxTopics });

    if (!normalized.ok) {
      return { ok: false, error: normalized.error };
    }

    const customInterests = normalizeInterestSlugList(
      parsed.data.customInterestSlugs ?? existingPreferences?.customInterestSlugs ?? [],
    );

    if (!customInterests.ok) {
      return { ok: false, error: customInterests.error };
    }

    if (customInterests.slugs.length > 0) {
      const activeInterests = await getActiveInterests();
      const activeSlugs = new Set(activeInterests.map((interest) => interest.slug));

      // The active-interest cache is per process; a just-created interest may
      // not be cached here yet. Fall back to a direct lookup before rejecting.
      for (const slug of customInterests.slugs) {
        if (activeSlugs.has(slug)) {
          continue;
        }

        const found = await getInterestBySlug(slug);

        if (found?.status === "active") {
          activeSlugs.add(slug);
        }
      }

      if (customInterests.slugs.some((slug) => !activeSlugs.has(slug))) {
        return {
          ok: false,
          error: "Some interests are no longer available. Refresh and try again.",
        };
      }
    }

    const session = await getServerAuthHelpers().createSessionClient();

    if (!session) {
      return {
        ok: false,
        error: "Your session has expired. Sign in again to save your topics.",
      };
    }

    const selection: NormalizedSelection = normalized.selection;
    const tables = new TablesDB(session.client);
    const ids = getAppwriteIds();
    const rowId = user.$id;
    const now = new Date().toISOString();
    let existing: unknown = null;

    try {
      existing = await tables.getRow({
        databaseId: ids.databaseId,
        tableId: ids.collections.preferences,
        rowId,
      });
    } catch (error) {
      if (!isNotFoundError(error)) {
        throw error;
      }
    }

    const existingCompletedAt =
      typeof existing === "object" &&
      existing !== null &&
      "onboardingCompletedAt" in existing &&
      typeof (existing as { onboardingCompletedAt?: unknown }).onboardingCompletedAt === "string"
        ? (existing as { onboardingCompletedAt: string }).onboardingCompletedAt
        : now;

    const data = {
      topicIds: selection.topicIds,
      subtopicIds: selection.subtopicIds,
      customInterestSlugs: customInterests.slugs,
      onboardingCompletedAt: existingCompletedAt,
      updatedAt: now,
    };

    if (existing) {
      await tables.updateRow({
        databaseId: ids.databaseId,
        tableId: ids.collections.preferences,
        rowId,
        data,
      });
    } else {
      await tables.createRow({
        databaseId: ids.databaseId,
        tableId: ids.collections.preferences,
        rowId,
        data,
        permissions: [
          Permission.read(Role.user(user.$id)),
          Permission.update(Role.user(user.$id)),
          Permission.delete(Role.user(user.$id)),
        ],
      });
    }

    clearPreferencesCacheForUser(user.$id);
    revalidatePath("/onboarding");
    revalidatePath("/settings");
    revalidatePath("/");

    return { ok: true };
  } catch (error) {
    console.error(
      "Failed to save topic preferences:",
      error instanceof Error ? error.message : String(error),
    );
    return { ok: false, error: "We couldn't save your topics. Try again." };
  }
}

export async function updateLocalRegion(input: {
  region: string;
  label: string;
}): Promise<SavePreferencesResult> {
  const parsed = localRegionSchema.safeParse(input);

  if (!parsed.success) {
    return { ok: false, error: "Choose a valid Local News region." };
  }

  try {
    const user = await getCurrentUser();

    if (!user) {
      return { ok: false, error: "Your session has expired. Sign in again to change your region." };
    }

    const preferences = await getPreferencesForUser(user.$id);

    if (!preferences || !preferences.onboardingCompletedAt) {
      return { ok: false, error: "Finish onboarding before changing your region." };
    }

    const session = await getServerAuthHelpers().createSessionClient();

    if (!session) {
      return { ok: false, error: "Your session has expired. Sign in again to change your region." };
    }

    const ids = getAppwriteIds();
    const tables = new TablesDB(session.client);

    await tables.updateRow({
      databaseId: ids.databaseId,
      tableId: ids.collections.preferences,
      rowId: user.$id,
      data: {
        localRegion: parsed.data.region,
        localRegionLabel: parsed.data.label,
        updatedAt: new Date().toISOString(),
      },
    });

    clearPreferencesCacheForUser(user.$id);
    revalidatePath("/settings");
    revalidatePath("/");

    return { ok: true };
  } catch (error) {
    console.error(
      "Failed to save local region:",
      error instanceof Error ? error.message : String(error),
    );
    return { ok: false, error: "We couldn't save your region. Try again." };
  }
}
