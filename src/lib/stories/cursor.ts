import { z } from "zod";

const rowIdSchema = z.string().regex(/^[A-Za-z0-9._-]{1,36}$/);

const cursorPayloadSchema = z
  .object({
    a: rowIdSchema.nullable(),
    b: rowIdSchema.nullable(),
  })
  .strict();

export type FeedCursor = {
  /** Last consumed row ID of the non-local / Top stream. */
  a: string | null;
  /** Last consumed row ID of the regional Local News stream. */
  b: string | null;
};

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{1,200}$/;

export function encodeFeedCursor(cursor: FeedCursor): string {
  return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
}

export function decodeFeedCursor(token: string): FeedCursor | null {
  if (!TOKEN_PATTERN.test(token)) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(Buffer.from(token, "base64url").toString("utf8"));
    const result = cursorPayloadSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function isValidFeedCursorToken(token: string): boolean {
  return decodeFeedCursor(token) !== null;
}
