import { z } from "zod";

import { isValidFeedCursorToken } from "@/lib/stories/cursor";
import { FEED_LIMIT_MAX, FEED_LIMIT_MIN, FEED_PAGE_SIZE, type FeedView } from "@/lib/stories/types";

const cursorSchema = z
  .string()
  .trim()
  .max(200)
  .refine(isValidFeedCursorToken, { message: "Invalid cursor" });

const feedQuerySchema = z.object({
  view: z.enum(["for-you", "top"]).optional(),
  cursor: cursorSchema.optional(),
  limit: z.coerce.number().int().min(FEED_LIMIT_MIN).max(FEED_LIMIT_MAX).optional(),
});

export type FeedQuery = {
  view: FeedView | undefined;
  cursor: string | null;
  limit: number;
};

export type ParsedFeedQuery = { ok: true; query: FeedQuery } | { ok: false; error: string };

function readParam(params: URLSearchParams, key: string): string | undefined {
  const value = params.get(key);
  return value !== null && value.trim() !== "" ? value.trim() : undefined;
}

export function parseFeedQuery(params: URLSearchParams): ParsedFeedQuery {
  const parsed = feedQuerySchema.safeParse({
    view: readParam(params, "view"),
    cursor: readParam(params, "cursor"),
    limit: readParam(params, "limit"),
  });

  if (!parsed.success) {
    return { ok: false, error: "Invalid feed query parameters." };
  }

  return {
    ok: true,
    query: {
      view: parsed.data.view,
      cursor: parsed.data.cursor ?? null,
      limit: parsed.data.limit ?? FEED_PAGE_SIZE,
    },
  };
}
