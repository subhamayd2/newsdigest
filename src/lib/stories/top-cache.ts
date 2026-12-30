import "server-only";

import { TtlPromiseCache } from "@/lib/cache/ttl-cache";
import { getFeedPage } from "@/lib/stories/queries";
import type { FeedPage } from "@/lib/stories/types";

const TOP_FEED_TTL_MS = 60_000;

const topFeedCache = new TtlPromiseCache<FeedPage>(TOP_FEED_TTL_MS);

export async function getCachedTopFeedPage(input: {
  cursor?: string | null;
  limit?: number;
}): Promise<FeedPage> {
  const key = `${input.cursor ?? ""}:${input.limit ?? "default"}`;
  return topFeedCache.get(key, () =>
    getFeedPage({ view: "top", cursor: input.cursor, limit: input.limit }),
  );
}

export function clearTopFeedCache(): void {
  topFeedCache.clear();
}
