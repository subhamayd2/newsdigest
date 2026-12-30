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

export function getClientIp(request: Request): string {
  const clientIp = request.headers.get("cf-connecting-ip")?.trim();

  if (clientIp) {
    return clientIp;
  }

  const realIp = request.headers.get("x-real-ip")?.trim();

  if (realIp) {
    return realIp;
  }

  const forwardedFor = request.headers.get("x-forwarded-for");

  if (forwardedFor) {
    const first = forwardedFor.split(",")[0]?.trim();

    if (first) {
      return first;
    }
  }

  return "unknown";
}

export const feedRateLimiter = new FixedWindowRateLimiter({ limit: 120, windowMs: 60_000 });
export const authRateLimiter = new FixedWindowRateLimiter({ limit: 30, windowMs: 60_000 });

export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  return {
    "X-RateLimit-Remaining": String(result.remaining),
    ...(result.allowed ? {} : { "Retry-After": String(result.retryAfterSeconds) }),
  };
}
