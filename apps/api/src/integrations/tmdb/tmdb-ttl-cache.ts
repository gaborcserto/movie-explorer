export interface TtlCacheOptions {
  /** Maximum number of stored entries; the oldest are evicted first. */
  capacity: number;
  /** Lifetime of a fresh entry. */
  ttlMs: number;
  /**
   * How long an expired entry may still answer when its refresh fails or when it is
   * revalidated in the background. Zero disables stale use. The total lifetime is bounded
   * by ttlMs + staleMs.
   */
  staleMs?: number;
  /** Serve a stale entry at once and refresh it in the background, with bounded concurrency. */
  revalidate?: boolean;
  /** Maximum background refreshes in flight for this cache. */
  maxBackgroundRefreshes?: number;
}

/**
 * Bounded in-memory cache with a lifetime per entry. Concurrent callers for one key share a
 * single in-flight load. Values rejected by `cacheable` and failed loads are never stored,
 * so an incomplete or failed upstream answer cannot replace a valid entry.
 *
 * Stale use is opt-in. A stale value is returned only within `staleMs` of expiry, and only
 * when the refresh fails or when `revalidate` is set. Background refreshes have no timers,
 * so they start only from a request and end with their load or fail with the cache.
 */
export class TtlCache<T> {
  private readonly entries = new Map<string, { value: T; expiresAt: number }>();
  private readonly inFlight = new Map<string, Promise<T>>();
  private backgroundRefreshes = 0;

  constructor(private readonly options: TtlCacheOptions) {}

  load(
    key: string,
    loader: () => Promise<T>,
    cacheable: (value: T) => boolean = () => true,
  ): Promise<T> {
    const now = Date.now();
    const cached = this.entries.get(key);

    if (cached && cached.expiresAt > now) {
      return Promise.resolve(cached.value);
    }

    const stale =
      cached && this.isUsableStale(cached.expiresAt, now) ? cached : undefined;

    if (stale && this.options.revalidate) {
      // Answer at once; a refresh already in flight is not awaited by later callers.
      if (!this.inFlight.has(key)) {
        this.revalidateInBackground(key, loader, cacheable);
      }

      return Promise.resolve(stale.value);
    }

    const pending = this.inFlight.get(key);

    if (pending) {
      return pending;
    }

    return this.fetch(key, loader, cacheable, stale?.value);
  }

  set(key: string, value: T): void {
    this.prune();
    this.entries.delete(key);
    this.entries.set(key, {
      value,
      expiresAt: Date.now() + this.options.ttlMs,
    });

    while (this.entries.size > this.options.capacity) {
      const oldest = this.entries.keys().next().value;

      if (oldest === undefined) {
        break;
      }
      this.entries.delete(oldest);
    }
  }

  get size(): number {
    return this.entries.size;
  }

  private isUsableStale(expiresAt: number, now: number): boolean {
    return (
      (this.options.staleMs ?? 0) > 0 &&
      expiresAt + (this.options.staleMs ?? 0) > now
    );
  }

  private fetch(
    key: string,
    loader: () => Promise<T>,
    cacheable: (value: T) => boolean,
    stale: T | undefined,
  ): Promise<T> {
    const request = loader()
      .then(
        (value) => {
          if (cacheable(value)) {
            this.set(key, value);
          }

          return value;
        },
        (error: unknown) => {
          // A failed refresh keeps the stale entry in place and answers with it.
          if (stale !== undefined) {
            return stale;
          }

          throw error;
        },
      )
      .finally(() => this.inFlight.delete(key));
    this.inFlight.set(key, request);

    return request;
  }

  private revalidateInBackground(
    key: string,
    loader: () => Promise<T>,
    cacheable: (value: T) => boolean,
  ): void {
    const limit = this.options.maxBackgroundRefreshes ?? 2;

    if (this.backgroundRefreshes >= limit) {
      return;
    }

    this.backgroundRefreshes += 1;
    // The stale value is already answered, so a failed refresh only keeps the old entry.
    this.fetch(key, loader, cacheable, undefined)
      .catch(() => undefined)
      .finally(() => {
        this.backgroundRefreshes -= 1;
      });
  }

  // Opportunistic expiry keeps retention bounded without background timers.
  private prune(): void {
    const now = Date.now();
    const keepUntil = this.options.staleMs ?? 0;

    for (const [key, entry] of this.entries) {
      if (entry.expiresAt + keepUntil <= now) {
        this.entries.delete(key);
      }
    }
  }
}
