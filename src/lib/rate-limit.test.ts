import assert from "node:assert/strict";
import test from "node:test";

import { FixedWindowRateLimiter, getClientIp } from "@/lib/rate-limit";

test("allows requests up to the limit and rejects the next one until reset", () => {
  const limiter = new FixedWindowRateLimiter({ limit: 2, windowMs: 10_000 });

  assert.deepEqual(limiter.check("ip-1", 1_000), {
    allowed: true,
    remaining: 1,
    retryAfterSeconds: 10,
  });
  assert.deepEqual(limiter.check("ip-1", 2_000), {
    allowed: true,
    remaining: 0,
    retryAfterSeconds: 9,
  });
  assert.deepEqual(limiter.check("ip-1", 3_000), {
    allowed: false,
    remaining: 0,
    retryAfterSeconds: 8,
  });
  assert.deepEqual(limiter.check("ip-2", 3_000), {
    allowed: true,
    remaining: 1,
    retryAfterSeconds: 10,
  });
  assert.equal(limiter.check("ip-1", 11_000).allowed, true);
});

test("extracts the trusted client IP from proxy headers", () => {
  const makeRequest = (headers: Record<string, string>) =>
    new Request("http://localhost/api/feed", { headers });

  // Rightmost X-Forwarded-For entry is the hop appended by the trusted proxy.
  assert.equal(getClientIp(makeRequest({ "x-forwarded-for": "1.1.1.1, 2.2.2.2" })), "2.2.2.2");
  assert.equal(getClientIp(makeRequest({ "x-real-ip": "3.3.3.3" })), "3.3.3.3");
  // Client-supplied cf-connecting-ip is ignored unless explicitly configured.
  assert.equal(
    getClientIp(
      makeRequest({
        "x-forwarded-for": "1.1.1.1, 2.2.2.2",
        "x-real-ip": "3.3.3.3",
        "cf-connecting-ip": "4.4.4.4",
      }),
    ),
    "2.2.2.2",
  );
  assert.equal(
    getClientIp(
      makeRequest({ "x-forwarded-for": "1.1.1.1", "cf-connecting-ip": "4.4.4.4" }),
      "cf-connecting-ip",
    ),
    "4.4.4.4",
  );
  assert.equal(
    getClientIp(makeRequest({ "x-forwarded-for": "1.1.1.1", "x-real-ip": "3.3.3.3" }), "x-real-ip"),
    "3.3.3.3",
  );
  assert.equal(getClientIp(makeRequest({})), "unknown");
});
