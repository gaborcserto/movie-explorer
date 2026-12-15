import { TtlCache } from './tmdb-ttl-cache';

describe('TtlCache', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('serves a stored value until its lifetime ends', async () => {
    const cache = new TtlCache<string>({ capacity: 10, ttlMs: 1000 });
    const loader = jest.fn(async () => 'value');

    await expect(cache.load('a', loader)).resolves.toBe('value');
    await expect(cache.load('a', loader)).resolves.toBe('value');
    expect(loader).toHaveBeenCalledTimes(1);

    await jest.advanceTimersByTimeAsync(1000);
    await cache.load('a', loader);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('shares one in-flight load between concurrent callers', async () => {
    const cache = new TtlCache<string>({ capacity: 10, ttlMs: 1000 });

    let resolveLoad: (value: string) => void = () => undefined;
    const loader = jest.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveLoad = resolve;
        }),
    );

    const first = cache.load('a', loader);
    const second = cache.load('a', loader);
    resolveLoad('shared');

    await expect(Promise.all([first, second])).resolves.toEqual([
      'shared',
      'shared',
    ]);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('never stores failed loads, so the next caller retries', async () => {
    const cache = new TtlCache<string>({ capacity: 10, ttlMs: 1000 });
    const loader = jest
      .fn<Promise<string>, []>()
      .mockRejectedValueOnce(new Error('upstream failure'))
      .mockResolvedValue('recovered');

    await expect(cache.load('a', loader)).rejects.toThrow('upstream failure');
    await expect(cache.load('a', loader)).resolves.toBe('recovered');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('does not store values rejected by the cacheable predicate', async () => {
    const cache = new TtlCache<{ complete: boolean }>({
      capacity: 10,
      ttlMs: 1000,
    });
    const loader = jest.fn(async () => ({ complete: false }));

    const cacheable = (value: { complete: boolean }) => value.complete;

    await cache.load('a', loader, cacheable);
    await cache.load('a', loader, cacheable);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('evicts the oldest entries beyond its capacity', async () => {
    const cache = new TtlCache<number>({ capacity: 2, ttlMs: 1000 });

    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('c', 3);

    const loader = jest.fn(async () => 0);
    await expect(cache.load('b', loader)).resolves.toBe(2);
    await expect(cache.load('c', loader)).resolves.toBe(3);
    expect(loader).not.toHaveBeenCalled();

    await cache.load('a', loader);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  describe('stale use', () => {
    it('answers from a stale entry when the refresh fails, without overwriting it', async () => {
      const cache = new TtlCache<string>({
        capacity: 10,
        ttlMs: 1000,
        staleMs: 4000,
      });
      cache.set('a', 'old');
      await jest.advanceTimersByTimeAsync(1000);
      const loader = jest.fn(async () => {
        throw new Error('upstream outage');
      });

      await expect(cache.load('a', loader)).resolves.toBe('old');
      await expect(cache.load('a', loader)).resolves.toBe('old');
      expect(loader).toHaveBeenCalledTimes(2);

      const recovering = jest.fn(async () => 'fresh');
      await expect(cache.load('a', recovering)).resolves.toBe('fresh');
    });

    it('never serves an entry beyond its maximum stale lifetime', async () => {
      const cache = new TtlCache<string>({
        capacity: 10,
        ttlMs: 1000,
        staleMs: 4000,
      });
      cache.set('a', 'old');
      await jest.advanceTimersByTimeAsync(5000);
      const loader = jest.fn(async () => {
        throw new Error('upstream outage');
      });

      await expect(cache.load('a', loader)).rejects.toThrow('upstream outage');
    });

    it('revalidates in the background: answers stale at once and shares one refresh', async () => {
      const cache = new TtlCache<string>({
        capacity: 10,
        ttlMs: 1000,
        staleMs: 4000,
        revalidate: true,
      });
      cache.set('a', 'old');
      await jest.advanceTimersByTimeAsync(1000);

      let finish: (value: string) => void = () => undefined;
      const loader = jest.fn(
        () =>
          new Promise<string>((resolve) => {
            finish = resolve;
          }),
      );

      const [first, second] = await Promise.all([
        cache.load('a', loader),
        cache.load('a', loader),
      ]);

      expect(first).toBe('old');
      expect(second).toBe('old');
      expect(loader).toHaveBeenCalledTimes(1);

      finish('fresh');
      await jest.advanceTimersByTimeAsync(0);
      await expect(cache.load('a', loader)).resolves.toBe('fresh');
      expect(loader).toHaveBeenCalledTimes(1);
    });

    it('keeps the stale value when a background refresh fails', async () => {
      const cache = new TtlCache<string>({
        capacity: 10,
        ttlMs: 1000,
        staleMs: 4000,
        revalidate: true,
      });
      cache.set('a', 'old');
      await jest.advanceTimersByTimeAsync(1000);
      const loader = jest.fn(async () => {
        throw new Error('upstream outage');
      });

      await expect(cache.load('a', loader)).resolves.toBe('old');
      await jest.advanceTimersByTimeAsync(0);
      await expect(cache.load('a', loader)).resolves.toBe('old');
    });

    it('bounds background refreshes in flight', async () => {
      const cache = new TtlCache<string>({
        capacity: 10,
        ttlMs: 1000,
        staleMs: 4000,
        revalidate: true,
        maxBackgroundRefreshes: 1,
      });
      cache.set('a', 'a');
      cache.set('b', 'b');
      await jest.advanceTimersByTimeAsync(1000);
      const loader = jest.fn(() => new Promise<string>(() => undefined));

      await cache.load('a', loader);
      await cache.load('b', loader);

      expect(loader).toHaveBeenCalledTimes(1);
    });
  });

  it('keeps memory bounded under many distinct keys', () => {
    const cache = new TtlCache<number>({
      capacity: 5,
      ttlMs: 1000,
      staleMs: 4000,
    });

    for (let index = 0; index < 100; index += 1) {
      cache.set(`key-${index}`, index);
    }

    expect(cache.size).toBe(5);
  });
});
