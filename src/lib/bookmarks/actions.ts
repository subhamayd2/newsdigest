"use server";

import { ID, Permission, Query, Role, TablesDB } from "node-appwrite";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getCurrentUser, getServerAuthHelpers } from "@/lib/appwrite/auth-server";
import { getAppwriteIds, getReadTablesDB } from "@/lib/appwrite/server";
import { isValidStoryId, type SetBookmarkResult } from "@/lib/bookmarks/helpers";

const bookmarkInputSchema = z.object({
  storyId: z.string().refine(isValidStoryId, { message: "Invalid story." }),
  bookmarked: z.boolean(),
});

function isNotFoundError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 404
  );
}

function isAlreadyExistsError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  const code = "code" in error ? (error as { code?: unknown }).code : undefined;
  const type = "type" in error ? (error as { type?: unknown }).type : undefined;

  return code === 409 || type === "row_already_exists" || type === "document_already_exists";
}

export async function setBookmark(input: {
  storyId: string;
  bookmarked: boolean;
}): Promise<SetBookmarkResult> {
  const parsed = bookmarkInputSchema.safeParse(input);

  if (!parsed.success) {
    return { ok: false, reason: "invalid", error: "Invalid story." };
  }

  const { storyId, bookmarked } = parsed.data;

  try {
    const user = await getCurrentUser();

    if (!user) {
      return { ok: false, reason: "unauthenticated", error: "Sign in to save stories." };
    }

    const ids = getAppwriteIds();
    let storyRow: unknown;

    try {
      const readTables = await getReadTablesDB();
      storyRow = await readTables.getRow({
        databaseId: ids.databaseId,
        tableId: ids.collections.stories,
        rowId: storyId,
      });
    } catch (error) {
      if (isNotFoundError(error)) {
        return { ok: false, reason: "unavailable", error: "This story is no longer available." };
      }

      throw error;
    }

    if (
      typeof storyRow !== "object" ||
      storyRow === null ||
      (storyRow as { status?: unknown }).status !== "ready"
    ) {
      return { ok: false, reason: "unavailable", error: "This story is no longer available." };
    }

    const session = await getServerAuthHelpers().createSessionClient();

    if (!session) {
      return {
        ok: false,
        reason: "unauthenticated",
        error: "Your session has expired. Sign in again to save stories.",
      };
    }

    const tables = new TablesDB(session.client);
    const existing = await tables.listRows({
      databaseId: ids.databaseId,
      tableId: ids.collections.bookmarks,
      queries: [Query.equal("userId", user.$id), Query.equal("storyId", storyId), Query.limit(5)],
    });

    if (bookmarked) {
      if (existing.rows.length === 0) {
        try {
          await tables.createRow({
            databaseId: ids.databaseId,
            tableId: ids.collections.bookmarks,
            rowId: ID.unique(),
            data: {
              userId: user.$id,
              storyId,
              createdAt: new Date().toISOString(),
            },
            permissions: [
              Permission.read(Role.user(user.$id)),
              Permission.update(Role.user(user.$id)),
              Permission.delete(Role.user(user.$id)),
            ],
          });
        } catch (error) {
          if (!isAlreadyExistsError(error)) {
            throw error;
          }
        }
      }
    } else {
      for (const row of existing.rows) {
        await tables.deleteRow({
          databaseId: ids.databaseId,
          tableId: ids.collections.bookmarks,
          rowId: row.$id,
        });
      }
    }

    revalidatePath("/saved");
    revalidatePath("/");
    revalidatePath(`/story/${storyId}`);

    return { ok: true, bookmarked };
  } catch (error) {
    console.error(
      "Failed to update bookmark:",
      error instanceof Error ? error.message : String(error),
    );
    return {
      ok: false,
      reason: "failed",
      error: "We couldn't update your saved stories. Try again.",
    };
  }
}
