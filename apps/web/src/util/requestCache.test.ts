import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vite-plus/test';

import { createRequestCache } from './requestCache';

function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;

  let reject: (reason: unknown) => void = () => undefined;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

describe('createRequestCache', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shares one in-flight request among concurrent consumers', async () => {
    const cache = createRequestCache<string>({ ttlMs: 1000, capacity: 4 });
    const response = deferred<string>();
    const start = vi.fn(() => response.promise);

    const first = cache.load('a', start);
    const second = cache.load('a', start);
    response.resolve('value');

    await expect(Promise.all([first, second])).resolves.toEqual([
      'value',
      'value',
    ]);
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('serves a successful response while it is fresh, then requests it again', async () => {
    const cache = createRequestCache<string>({ ttlMs: 1000, capacity: 4 });
    const start = vi.fn(async () => 'value');

    await cache.load('a', start);
    await cache.load('a', start);
    expect(start).toHaveBeenCalledTimes(1);
    expect(cache.peek('a')).toBe('value');

    await vi.advanceTimersByTimeAsync(1000);
    expect(cache.peek('a')).toBeUndefined();
    await cache.load('a', start);
    expect(start).toHaveBeenCalledTimes(2);
  });

  it('never stores a failed response, so the next consumer retries', async () => {
    const cache = createRequestCache<string>({ ttlMs: 1000, capacity: 4 });
    const start = vi
      .fn<(signal: AbortSignal) => Promise<string>>()
      .mockRejectedValueOnce(new Error('upstream failure'))
      .mockResolvedValue('recovered');

    await expect(cache.load('a', start)).rejects.toThrow('upstream failure');
    expect(cache.peek('a')).toBeUndefined();
    await expect(cache.load('a', start)).resolves.toBe('recovered');
    expect(start).toHaveBeenCalledTimes(2);
  });

  it('aborts the network request when its last consumer leaves', async () => {
    const cache = createRequestCache<string>({ ttlMs: 1000, capacity: 4 });
    let requestSignal: AbortSignal | undefined;
    const start = vi.fn(
      (signal: AbortSignal) =>
        new Promise<string>(() => {
          requestSignal = signal;
        })
    );
    const consumer = new AbortController();

    const pending = cache.load('a', start, consumer.signal);
    consumer.abort();

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(requestSignal?.aborted).toBe(true);
  });

  it('keeps the request running while another consumer still awaits it', async () => {
    const cache = createRequestCache<string>({ ttlMs: 1000, capacity: 4 });
    const response = deferred<string>();
    let requestSignal: AbortSignal | undefined;
    const start = vi.fn((signal: AbortSignal) => {
      requestSignal = signal;

      return response.promise;
    });
    const leaving = new AbortController();

    const abandoned = cache.load('a', start, leaving.signal);
    const kept = cache.load('a', start);
    leaving.abort();
    response.resolve('value');

    await expect(abandoned).rejects.toMatchObject({ name: 'AbortError' });
    await expect(kept).resolves.toBe('value');
    expect(requestSignal?.aborted).toBe(false);
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('starts a new request after an aborted one, rather than joining it', async () => {
    const cache = createRequestCache<string>({ ttlMs: 1000, capacity: 4 });
    const start = vi
      .fn<(signal: AbortSignal) => Promise<string>>()
      .mockImplementationOnce(
        () =>
          new Promise<string>(() => {
            // Never settles, like a request that hangs.
          })
      )
      .mockResolvedValue('fresh');
    const consumer = new AbortController();

    const pending = cache.load('a', start, consumer.signal);
    consumer.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });

    await expect(cache.load('a', start)).resolves.toBe('fresh');
    expect(start).toHaveBeenCalledTimes(2);
  });

  it('rejects immediately for a signal that is already aborted, without starting a request', async () => {
    const cache = createRequestCache<string>({ ttlMs: 1000, capacity: 4 });
    const start = vi.fn(async () => 'value');
    const consumer = new AbortController();
    consumer.abort();

    await expect(cache.load('a', start, consumer.signal)).rejects.toMatchObject(
      { name: 'AbortError' }
    );
    expect(start).not.toHaveBeenCalled();
  });

  it('bounds storage by evicting the oldest response first', async () => {
    const cache = createRequestCache<number>({ ttlMs: 1000, capacity: 2 });

    await cache.load('a', async () => 1);
    await cache.load('b', async () => 2);
    await cache.load('c', async () => 3);

    expect(cache.peek('a')).toBeUndefined();
    expect(cache.peek('b')).toBe(2);
    expect(cache.peek('c')).toBe(3);
  });

  it('does not let a superseded response overwrite a newer one', async () => {
    const cache = createRequestCache<string>({ ttlMs: 1000, capacity: 4 });
    const stale = deferred<string>();
    const consumer = new AbortController();
    // This request ignores its signal, so it can still resolve after its last consumer left.
    const superseded = cache.load('a', () => stale.promise, consumer.signal);
    consumer.abort();
    await expect(superseded).rejects.toMatchObject({ name: 'AbortError' });

    await cache.load('a', async () => 'newer');
    stale.resolve('older');
    await stale.promise;
    await Promise.resolve();

    expect(cache.peek('a')).toBe('newer');
  });

  it('does not start a request for a signal that is already aborted', async () => {
    const cache = createRequestCache<string>({ ttlMs: 1000, capacity: 4 });
    const start = vi.fn(async () => 'value');
    const consumer = new AbortController();
    consumer.abort();

    await expect(cache.load('a', start, consumer.signal)).rejects.toMatchObject(
      {
        name: 'AbortError',
      }
    );
    expect(start).not.toHaveBeenCalled();
  });

  it('gives a consumer that arrives right after the last one aborted its own request', async () => {
    const cache = createRequestCache<string>({ ttlMs: 1000, capacity: 4 });
    const first = deferred<string>();
    const second = deferred<string>();
    const start = vi
      .fn<(signal: AbortSignal) => Promise<string>>()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const leaving = new AbortController();

    const abandoned = cache.load('a', start, leaving.signal);
    leaving.abort();
    const remounted = cache.load('a', start);

    expect(start).toHaveBeenCalledTimes(2);
    first.resolve('stale');
    second.resolve('fresh');

    await expect(abandoned).rejects.toMatchObject({ name: 'AbortError' });
    await expect(remounted).resolves.toBe('fresh');
    expect(cache.peek('a')).toBe('fresh');
  });
});
