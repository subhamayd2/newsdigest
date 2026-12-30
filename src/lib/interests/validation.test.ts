import assert from "node:assert/strict";
import test from "node:test";

import {
  normalizeInterestSlugList,
  slugifyInterestLabel,
  validateInterestLabel,
} from "@/lib/interests/validation";

test("canonicalizes free-form interest labels into slugs", () => {
  assert.deepEqual(validateInterestLabel("  Formula 1  "), {
    ok: true,
    label: "Formula 1",
    slug: "formula-1",
  });
  assert.equal(slugifyInterestLabel("C++"), "c");
  assert.deepEqual(validateInterestLabel("Kolkata Metro"), {
    ok: true,
    label: "Kolkata Metro",
    slug: "kolkata-metro",
  });
  assert.deepEqual(validateInterestLabel("Énergie solaire"), {
    ok: true,
    label: "Énergie solaire",
    slug: "energie-solaire",
  });
});

test("rejects invalid, unsafe, and linked interest labels", () => {
  assert.equal(validateInterestLabel("").ok, false);
  assert.equal(validateInterestLabel("a").ok, false);
  assert.equal(validateInterestLabel("a".repeat(61)).ok, false);
  assert.equal(validateInterestLabel("visit https://example.com").ok, false);
  assert.equal(validateInterestLabel("example.com").ok, false);
  assert.equal(validateInterestLabel('"AI" OR "ML"').ok, false);
  assert.equal(validateInterestLabel("porn").ok, false);
  assert.equal(validateInterestLabel("   ").ok, false);
});

test("normalizes and dedupes custom interest slug lists without a per-user cap", () => {
  assert.deepEqual(normalizeInterestSlugList(["formula-1", "ai-policy", "formula-1"]), {
    ok: true,
    slugs: ["formula-1", "ai-policy"],
  });
  assert.equal(normalizeInterestSlugList("formula-1").ok, false);
  assert.equal(normalizeInterestSlugList(["UPPER"]).ok, false);
  assert.equal(normalizeInterestSlugList(["bad slug"]).ok, false);

  const many = Array.from({ length: 12 }, (_, index) => `interest-${index}`);
  const normalized = normalizeInterestSlugList([...many, ...many]);
  assert.ok(normalized.ok);
  assert.equal(normalized.slugs.length, 12);
});
