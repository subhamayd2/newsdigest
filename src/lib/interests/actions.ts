"use server";

import { ID, Permission, Query, Role, TablesDB } from "node-appwrite";
import { revalidatePath } from "next/cache";

import { getCurrentUser, getServerAuthHelpers } from "@/lib/appwrite/auth-server";
import { getAppwriteIds, getReadTablesDB } from "@/lib/appwrite/server";
import { clearInterestsCache, getInterestBySlug } from "@/lib/interests/queries";
import { GLOBAL_ACTIVE_INTEREST_CAP, validateInterestLabel } from "@/lib/interests/validation";
import { FixedWindowRateLimiter } from "@/lib/rate-limit";

export type CreateInterestResult =
  { ok: true; interest: { slug: string; label: string } } | { ok: false; error: string };

const createInterestLimiter = new FixedWindowRateLimiter({ limit: 10, windowMs: 60_000 });

export async function createOrGetInterest(rawLabel: string): Promise<CreateInterestResult> {
  const validated = validateInterestLabel(rawLabel);

  if (!validated.ok) {
    return { ok: false, error: validated.error };
  }

  try {
    const user = await getCurrentUser();

    if (!user) {
      return { ok: false, error: "Sign in to add interests." };
    }

    const rate = createInterestLimiter.check(user.$id);

    if (!rate.allowed) {
      return { ok: false, error: "You're adding interests too quickly. Try again in a minute." };
    }

    const existing = await getInterestBySlug(validated.slug);

    if (existing) {
      if (existing.status !== "active") {
        return { ok: false, error: "That interest is unavailable." };
      }

      return { ok: true, interest: { slug: existing.slug, label: existing.label } };
    }

    const ids = getAppwriteIds();
    const readTables = await getReadTablesDB();
    const activeCount = await readTables.listRows({
      databaseId: ids.databaseId,
      tableId: ids.collections.interests,
      queries: [Query.equal("status", "active"), Query.limit(1)],
    });

    if (activeCount.total >= GLOBAL_ACTIVE_INTEREST_CAP) {
      return {
        ok: false,
        error:
          "We're at capacity for new interests right now. Try an existing one or check back later.",
      };
    }

    const session = await getServerAuthHelpers().createSessionClient();

    if (!session) {
      return { ok: false, error: "Your session has expired. Sign in again to add interests." };
    }

    const tables = new TablesDB(session.client);
    const now = new Date().toISOString();

    try {
      await tables.createRow({
        databaseId: ids.databaseId,
        tableId: ids.collections.interests,
        rowId: ID.unique(),
        data: {
          slug: validated.slug,
          label: validated.label,
          query: `${validated.label} when:2d`,
          status: "active",
          createdBy: user.$id,
          createdAt: now,
          updatedAt: now,
        },
        permissions: [Permission.read(Role.any())],
      });
    } catch (createError) {
      const raced = await getInterestBySlug(validated.slug);

      if (raced && raced.status === "active") {
        return { ok: true, interest: { slug: raced.slug, label: raced.label } };
      }

      console.error(
        "Failed to create custom interest:",
        createError instanceof Error ? createError.message : String(createError),
      );
      return { ok: false, error: "We couldn't add that interest. Try again." };
    }

    clearInterestsCache();
    revalidatePath("/onboarding");
    revalidatePath("/settings");
    revalidatePath("/");

    return { ok: true, interest: { slug: validated.slug, label: validated.label } };
  } catch (error) {
    console.error(
      "Failed to add custom interest:",
      error instanceof Error ? error.message : String(error),
    );
    return { ok: false, error: "We couldn't add that interest. Try again." };
  }
}
