import assert from "node:assert/strict";
import test from "node:test";

import { decodeFeedCursor, encodeFeedCursor, isValidFeedCursorToken } from "@/lib/stories/cursor";

test("encodes and decodes feed stream cursors", () => {
  const cursor = { a: "story-1", b: "story-2" };
  const token = encodeFeedCursor(cursor);
  assert.deepEqual(decodeFeedCursor(token), cursor);
  assert.equal(isValidFeedCursorToken(token), true);
  assert.deepEqual(decodeFeedCursor(encodeFeedCursor({ a: null, b: null })), {
    a: null,
    b: null,
  });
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
