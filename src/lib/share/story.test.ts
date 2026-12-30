import assert from "node:assert/strict";
import test from "node:test";

import { buildStoryPath, buildStoryUrl, shareStoryLink } from "@/lib/share/story";

const sample = {
  title: "Story title",
  text: "Short summary",
  url: "https://newsdigest.example/story/abc123",
};

test("builds story paths and absolute share URLs safely", () => {
  assert.equal(buildStoryPath("abc123"), "/story/abc123");
  assert.equal(buildStoryPath("a/b"), "/story/a%2Fb");
  assert.equal(
    buildStoryUrl("abc123", "https://newsdigest.example"),
    "https://newsdigest.example/story/abc123",
  );
  assert.equal(
    buildStoryUrl("abc123", "http://localhost:3100/"),
    "http://localhost:3100/story/abc123",
  );
});

test("uses native share when available", async () => {
  let sharedWith: unknown = null;
  const outcome = await shareStoryLink(sample, {
    share: async (data) => {
      sharedWith = data;
    },
  });

  assert.equal(outcome, "shared");
  assert.deepEqual(sharedWith, sample);
});

test("treats a native share cancel as cancelled", async () => {
  const outcome = await shareStoryLink(sample, {
    share: async () => {
      const error = new Error("cancelled");
      error.name = "AbortError";
      throw error;
    },
    writeClipboard: async () => {},
  });

  assert.equal(outcome, "cancelled");
});

test("falls back to copying the story URL when sharing fails or is unavailable", async () => {
  let copied = "";
  const copiedOutcome = await shareStoryLink(sample, {
    share: async () => {
      throw new Error("share unsupported");
    },
    writeClipboard: async (text) => {
      copied = text;
    },
  });
  assert.equal(copiedOutcome, "copied");
  assert.equal(copied, sample.url);

  const clipboardOnly = await shareStoryLink(sample, {
    writeClipboard: async () => {},
  });
  assert.equal(clipboardOnly, "copied");
});

test("returns failed when neither share nor clipboard works", async () => {
  assert.equal(
    await shareStoryLink(sample, {
      writeClipboard: async () => {
        throw new Error("denied");
      },
    }),
    "failed",
  );
  assert.equal(await shareStoryLink(sample), "failed");
});
