export type RateLimitRule = {
  limit: number;
  windowMs: number;
};

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

type Bucket = {
  count: number;
  resetAt: number;
};

export class FixedWindowRateLimiter {
  private readonly buckets = new Map<string, Bucket>();
  private lastSweepAt = 0;

  constructor(
    private readonly rule: RateLimitRule,
    private readonly maxBuckets = 10_000,
  ) {}

  check(key: string, now: number = Date.now()): RateLimitResult {
    if (now - this.lastSweepAt > this.rule.windowMs) {
      this.sweep(now);
      this.lastSweepAt = now;
    }

    let bucket = this.buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      if (!bucket) {
        this.makeRoom(now);
      }

      bucket = { count: 0, resetAt: now + this.rule.windowMs };
      this.buckets.set(key, bucket);
    }

    bucket.count += 1;
    const allowed = bucket.count <= this.rule.limit;

    return {
      allowed,
      remaining: Math.max(0, this.rule.limit - bucket.count),
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }

  private makeRoom(now: number): void {
    if (this.buckets.size < this.maxBuckets) {
      return;
    }

    this.sweep(now);

    while (this.buckets.size >= this.maxBuckets) {
      const oldestKey = this.buckets.keys().next().value;

      if (oldestKey === undefined) {
        break;
      }

      this.buckets.delete(oldestKey);
    }
  }

  private sweep(now: number): void {
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) {
        this.buckets.delete(key);
      }
    }
  }
}

function lastForwardedIp(forwardedFor: string | null): string | null {
  if (!forwardedFor) {
    return null;
  }

  const parts = forwardedFor
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

  return parts[parts.length - 1] ?? null;
}

/**
 * Resolves the client IP behind Appwrite Sites'/proxies' headers. Defaults to
 * the rightmost X-Forwarded-For hop (the one appended by the trusted proxy) so
 * a client-supplied leftmost value cannot spoof the rate-limit key. Set
 * CLIENT_IP_HEADER (e.g. x-real-ip or cf-connecting-ip) if the host provides a
 * single trusted header instead.
 */
export function getClientIp(request: Request, trustedHeader?: string): string {
  const configuredHeader = (trustedHeader ?? process.env.CLIENT_IP_HEADER ?? "x-forwarded-for")
    .trim()
    .toLowerCase();

  if (configuredHeader === "x-forwarded-for") {
    return (
      lastForwardedIp(request.headers.get("x-forwarded-for")) ??
      request.headers.get("x-real-ip")?.trim() ??
      "unknown"
    );
  }

  const configuredValue = request.headers.get(configuredHeader)?.split(",")[0]?.trim();

  if (configuredValue) {
    return configuredValue;
  }

  return (
    lastForwardedIp(request.headers.get("x-forwarded-for")) ??
    request.headers.get("x-real-ip")?.trim() ??
    "unknown"
  );
}

export const feedRateLimiter = new FixedWindowRateLimiter({ limit: 120, windowMs: 60_000 });
export const authRateLimiter = new FixedWindowRateLimiter({ limit: 30, windowMs: 60_000 });

export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  return {
    "X-RateLimit-Remaining": String(result.remaining),
    ...(result.allowed ? {} : { "Retry-After": String(result.retryAfterSeconds) }),
  };
}
