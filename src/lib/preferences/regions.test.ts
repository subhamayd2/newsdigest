import assert from "node:assert/strict";
import test from "node:test";

import { isLocalRegionSlug, resolveLocalRegion } from "@/lib/preferences/regions";

test("maps known cities and aliases to canonical curated slugs", () => {
  assert.deepEqual(resolveLocalRegion("Bengaluru", "Karnataka"), {
    region: "bengaluru",
    label: "Bengaluru",
  });
  assert.deepEqual(resolveLocalRegion("Bangalore", "Karnataka"), {
    region: "bengaluru",
    label: "Bengaluru",
  });
  assert.deepEqual(resolveLocalRegion("New Delhi", "Delhi"), {
    region: "delhi",
    label: "Delhi NCR",
  });
});

test("creates city-state slugs and labels for any other Indian city", () => {
  assert.deepEqual(resolveLocalRegion("Coimbatore", "Tamil Nadu"), {
    region: "coimbatore-tamil-nadu",
    label: "Coimbatore, Tamil Nadu",
  });
  assert.deepEqual(resolveLocalRegion("  Jaipur ", "Rajasthan"), {
    region: "jaipur-rajasthan",
    label: "Jaipur, Rajasthan",
  });
  assert.equal(isLocalRegionSlug("coimbatore-tamil-nadu"), true);
});

test("keeps generated slugs within the 40-character stored limit", () => {
  const resolved = resolveLocalRegion("Thiruvananthapuram", "Kerala");
  assert.ok(resolved);
  assert.ok(resolved.region.length <= 40);
  assert.equal(isLocalRegionSlug(resolved.region), true);
  assert.equal(resolveLocalRegion("   "), null);
});
