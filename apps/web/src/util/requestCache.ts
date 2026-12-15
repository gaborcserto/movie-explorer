// Every cache created here, so test setup can isolate them between tests. Production code
// never clears them.
const registry = new Set<{ clear(): void }>();

export function clearRequestCaches(): void {
  for (const cache of registry) {
    cache.clear();
  }
}

export interface RequestCacheOptions {
  /** Lifetime of a successful response. Failures are never stored. */
  ttlMs: number;
  /** Maximum stored responses; the oldest are evicted first. */
  capacity: number;
}

interface StoredResponse<T> {
  value: T;
  expiresAt: number;
}

interface InFlightRequest<T> {
  promise: Promise<T>;
  controller: AbortController;
  subscribers: number;
}

export interface RequestCache<T> {
  /** Removes every stored response and forgets requests in flight. Used by test isolation. */
  clear(): void;
  /** The stored response for the key, if fresh. Does not start a request. */
  peek(key: string): T | undefined;
  /**
   * Returns the fresh stored response, joins the request already in flight for the key, or
   * starts one. Aborting `signal` leaves the request; the network call is aborted only when
   * its last subscriber leaves, so a request another consumer still awaits keeps running.
   */
  load(
    key: string,
    start: (signal: AbortSignal) => Promise<T>,
    signal?: AbortSignal
  ): Promise<T>;
}

/**
 * Small in-memory cache for browser requests. It shares one in-flight request among
 * concurrent consumers and keeps successful responses for a short time, so components that
 * mount again (for example after navigation or a drawer reopen) reuse them instead of
 * requesting the same data again.
 */
export function createRequestCache<T>({
  ttlMs,
  capacity,
}: RequestCacheOptions): RequestCache<T> {
  const stored = new Map<string, StoredResponse<T>>();
  const inFlight = new Map<string, InFlightRequest<T>>();

  function store(key: string, value: T): void {
    const now = Date.now();

    for (const [existing, entry] of stored) {
      if (entry.expiresAt <= now) {
        stored.delete(existing);
      }
    }

    stored.delete(key);
    stored.set(key, { value, expiresAt: now + ttlMs });

    for (const oldest of stored.keys()) {
      if (stored.size <= capacity) {
        break;
      }
      stored.delete(oldest);
    }
  }

  function begin(
    key: string,
    start: (signal: AbortSignal) => Promise<T>
  ): InFlightRequest<T> {
    const controller = new AbortController();
    const promise = start(controller.signal)
      .then((value) => {
        // A request superseded after its last consumer left must not overwrite a newer one.
        if (inFlight.get(key)?.promise === promise) {
          store(key, value);
        }

        return value;
      })
      .finally(() => {
        if (inFlight.get(key)?.promise === promise) {
          inFlight.delete(key);
        }
      });
    // Subscribers handle their own rejections; this keeps an abandoned request from being
    // reported as unhandled.
    promise.catch(() => undefined);

    const request = { promise, controller, subscribers: 0 };
    inFlight.set(key, request);

    return request;
  }

  function subscribe(
    key: string,
    request: InFlightRequest<T>,
    signal?: AbortSignal
  ): Promise<T> {
    let settled = false;

    let resolveSubscriber: (value: T) => void = () => undefined;

    let rejectSubscriber: (reason: unknown) => void = () => undefined;
    const subscriber = new Promise<T>((resolve, reject) => {
      resolveSubscriber = resolve;
      rejectSubscriber = reject;
    });

    // Marks this subscriber as finished, so exactly one outcome is delivered to it.
    function leave(): boolean {
      if (settled) {
        return false;
      }

      settled = true;
      request.subscribers -= 1;

      return true;
    }

    function onAbort() {
      if (!leave()) {
        return;
      }

      if (request.subscribers === 0 && inFlight.get(key) === request) {
        inFlight.delete(key);
        request.controller.abort();
      }

      rejectSubscriber(
        new DOMException('The request was aborted.', 'AbortError')
      );
    }

    if (signal?.aborted) {
      onAbort();
    } else {
      signal?.addEventListener('abort', onAbort, { once: true });
      request.promise.then(
        (value) => {
          if (leave()) {
            signal?.removeEventListener('abort', onAbort);
            resolveSubscriber(value);
          }
        },
        (error: unknown) => {
          if (leave()) {
            signal?.removeEventListener('abort', onAbort);
            rejectSubscriber(error);
          }
        }
      );
    }

    return subscriber;
  }

  function peek(key: string): T | undefined {
    const entry = stored.get(key);

    return entry && entry.expiresAt > Date.now() ? entry.value : undefined;
  }

  const cache: RequestCache<T> = {
    peek,
    clear() {
      stored.clear();
      inFlight.clear();
    },

    load(key, start, signal) {
      const fresh = peek(key);

      if (fresh !== undefined) {
        return Promise.resolve(fresh);
      }

      if (signal?.aborted) {
        return Promise.reject(
          new DOMException('The request was aborted.', 'AbortError')
        );
      }

      const request = inFlight.get(key) ?? begin(key, start);
      request.subscribers += 1;

      return subscribe(key, request, signal);
    },
  };

  registry.add(cache);

  return cache;
}
