type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

/**
 * Small per-instance TTL cache with in-flight deduplication. Suitable for
 * hot read helpers (taxonomy, Top Stories pages) where a short staleness
 * window is acceptable; not for personalized data.
 */
export class TtlPromiseCache<T> {
  private readonly entries = new Map<string, CacheEntry<T>>();
  private readonly inFlight = new Map<string, Promise<T>>();

  constructor(
    private readonly ttlMs: number,
    private readonly now: () => number = () => Date.now(),
    private readonly maxEntries = 200,
  ) {}

  private store(key: string, value: T): void {
    if (!this.entries.has(key) && this.entries.size >= this.maxEntries) {
      const currentTime = this.now();

      for (const [entryKey, entry] of this.entries) {
        if (entry.expiresAt <= currentTime) {
          this.entries.delete(entryKey);
        }
      }

      while (this.entries.size >= this.maxEntries) {
        const oldestKey = this.entries.keys().next().value;

        if (oldestKey === undefined) {
          break;
        }

        this.entries.delete(oldestKey);
      }
    }

    this.entries.set(key, { value, expiresAt: this.now() + this.ttlMs });
  }

  async get(key: string, loader: () => Promise<T>): Promise<T> {
    const entry = this.entries.get(key);

    if (entry && entry.expiresAt > this.now()) {
      return entry.value;
    }

    const existing = this.inFlight.get(key);

    if (existing) {
      return existing;
    }

    const request = loader()
      .then((value) => {
        this.store(key, value);
        return value;
      })
      .finally(() => {
        this.inFlight.delete(key);
      });

    this.inFlight.set(key, request);
    return request;
  }

  delete(key: string): void {
    this.entries.delete(key);
  }

  clear(): void {
    this.entries.clear();
  }
}
