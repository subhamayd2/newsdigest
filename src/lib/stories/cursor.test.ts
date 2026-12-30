import assert from "node:assert/strict";
import test from "node:test";

import { decodeFeedCursor, encodeFeedCursor, isValidFeedCursorToken } from "@/lib/stories/cursor";

test("encodes and decodes feed stream cursors", () => {
  const cursor = { a: "story-1", b: "story-2", c: "story-3" };
  const token = encodeFeedCursor(cursor);
  assert.deepEqual(decodeFeedCursor(token), cursor);
  assert.equal(isValidFeedCursorToken(token), true);
  assert.deepEqual(decodeFeedCursor(encodeFeedCursor({ a: null, b: null, c: null })), {
    a: null,
    b: null,
    c: null,
  });
  // Legacy two-stream cursors decode with an empty custom-interest cursor.
  const legacy = Buffer.from(JSON.stringify({ a: "story-1", b: null })).toString("base64url");
  assert.deepEqual(decodeFeedCursor(legacy), { a: "story-1", b: null, c: null });
});

test("rejects malformed or old-style cursor tokens", () => {
  assert.equal(decodeFeedCursor("plain-row-id"), null);
  assert.equal(decodeFeedCursor(""), null);
  assert.equal(decodeFeedCursor("not base64!"), null);
  assert.equal(
    decodeFeedCursor(Buffer.from(JSON.stringify({ a: "bad id", b: null })).toString("base64url")),
    null,
  );
});
