import assert from "node:assert/strict";
import test from "node:test";

import { TtlPromiseCache } from "@/lib/cache/ttl-cache";

test("caches values until the TTL expires and then reloads", async () => {
  let now = 1_000;
  const cache = new TtlPromiseCache<number>(5_000, () => now);
  let loads = 0;
  const load = async () => {
    loads += 1;
    return loads;
  };

  assert.equal(await cache.get("k", load), 1);
  assert.equal(await cache.get("k", load), 1);
  assert.equal(loads, 1);

  now += 5_001;
  assert.equal(await cache.get("k", load), 2);
  assert.equal(loads, 2);
});

test("dedupes concurrent loads for the same key and isolates keys", async () => {
  let loads = 0;
  const cache = new TtlPromiseCache<string>(1_000, () => 0);
  const loader = async (value: string) => {
    loads += 1;
    await new Promise((resolve) => setTimeout(resolve, 10));
    return value;
  };

  const [first, second, other] = await Promise.all([
    cache.get("a", () => loader("a")),
    cache.get("a", () => loader("a")),
    cache.get("b", () => loader("b")),
  ]);

  assert.equal(first, "a");
  assert.equal(second, "a");
  assert.equal(other, "b");
  assert.equal(loads, 2);
});

test("clear removes cached entries", async () => {
  const now = 0;
  const cache = new TtlPromiseCache<number>(10_000, () => now);
  let loads = 0;
  const load = async () => {
    loads += 1;
    return loads;
  };

  await cache.get("k", load);
  cache.clear();
  assert.equal(await cache.get("k", load), 2);
});

test("delete invalidates one key only", async () => {
  const cache = new TtlPromiseCache<number>(10_000, () => 0);
  let loads = 0;
  const load = async () => {
    loads += 1;
    return loads;
  };

  await cache.get("a", load);
  await cache.get("b", load);
  cache.delete("a");
  assert.equal(await cache.get("a", load), 3);
  assert.equal(await cache.get("b", load), 2);
});

test("bounds stored entries and evicts the oldest key", async () => {
  const now = 0;
  const cache = new TtlPromiseCache<number>(10_000, () => now, 2);
  let loads = 0;
  const load = async () => {
    loads += 1;
    return loads;
  };

  await cache.get("a", load);
  await cache.get("b", load);
  await cache.get("c", load);
  assert.equal(await cache.get("a", load), 4);
  assert.equal(loads, 4);
  assert.equal(await cache.get("c", load), 3);
  assert.equal(loads, 4);
});
