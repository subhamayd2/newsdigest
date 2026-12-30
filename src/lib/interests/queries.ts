import "server-only";

import { Query } from "node-appwrite";

import { getAppwriteIds, getReadTablesDB } from "@/lib/appwrite/server";
import { TtlPromiseCache } from "@/lib/cache/ttl-cache";

export type ActiveInterest = {
  slug: string;
  label: string;
  sourceId: string | null;
};

export type InterestLookup = {
  slug: string;
  label: string;
  status: string;
  sourceId: string | null;
};

const interestsCache = new TtlPromiseCache<ActiveInterest[]>(60_000);

export function clearInterestsCache(): void {
  interestsCache.clear();
}

export async function getActiveInterests(): Promise<ActiveInterest[]> {
  return interestsCache.get("active", async () => {
    const ids = getAppwriteIds();
    const tables = await getReadTablesDB();
    const result = await tables.listRows({
      databaseId: ids.databaseId,
      tableId: ids.collections.interests,
      queries: [Query.equal("status", "active"), Query.orderAsc("createdAt"), Query.limit(500)],
    });

    return result.rows.flatMap((row) => {
      if (typeof row.slug !== "string" || typeof row.label !== "string") {
        return [];
      }

      return [
        {
          slug: row.slug,
          label: row.label,
          sourceId: typeof row.sourceId === "string" ? row.sourceId : null,
        },
      ];
    });
  });
}

export async function getInterestBySlug(slug: string): Promise<InterestLookup | null> {
  const ids = getAppwriteIds();
  const tables = await getReadTablesDB();
  const result = await tables.listRows({
    databaseId: ids.databaseId,
    tableId: ids.collections.interests,
    queries: [Query.equal("slug", slug), Query.limit(1)],
  });
  const row = result.rows[0];

  if (!row || typeof row.slug !== "string" || typeof row.label !== "string") {
    return null;
  }

  return {
    slug: row.slug,
    label: row.label,
    status: typeof row.status === "string" ? row.status : "disabled",
    sourceId: typeof row.sourceId === "string" ? row.sourceId : null,
  };
}
