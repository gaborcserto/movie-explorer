import { GatewayTimeoutException, Logger } from '@nestjs/common';

import { TmdbDiscoveryProvider } from './tmdb-discovery.provider';

const config = {
  accessToken: 'isolated-test-token',
  apiBaseUrl: 'https://api.example/3',
  imageBaseUrl: 'https://images.example',
  language: 'hu-HU',
  requestTimeoutMs: 8000,
};

const listBody = (results: unknown[]) =>
  Response.json({
    page: 1,
    total_pages: 5,
    total_results: 100,
    results,
  });

describe('Favorite candidate integration', () => {
  const originalFetch = global.fetch;
  const fetchMock = jest.fn();
  const sourceMock = jest.fn();

  beforeEach(() => {
    global.fetch = (input, init) => {
      const url = new URL(String(input));

      return /\/(movie|tv)\/\d+$/.test(url.pathname)
        ? sourceMock(input, init)
        : fetchMock(input, init);
    };
    fetchMock.mockReset();
    sourceMock.mockReset().mockImplementation(async (url: URL) =>
      Response.json({
        id: Number(url.pathname.split('/').pop()),
        genres: [],
      }),
    );
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it.each(['movie', 'tv'] as const)(
    'merges first-page %s Similar and Recommendations without credentials or raw provider models',
    async (mediaType) => {
      fetchMock.mockResolvedValue(
        listBody([
          {
            id: 2,
            title: 'Movie',
            name: 'Series',
            poster_path: '/poster.jpg',
          },
          { id: 3, title: 'No poster', name: 'No poster' },
          { id: -1, title: 'Invalid', name: 'Invalid' },
        ]),
      );

      const result = await new TmdbDiscoveryProvider(
        config,
      ).findFavoriteCandidates(mediaType, 1);

      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(sourceMock).toHaveBeenCalledTimes(1);

      const paths = fetchMock.mock.calls.map(([url]) => url.pathname);

      expect(paths).toEqual(
        expect.arrayContaining([
          `/3/${mediaType}/1/similar`,
          `/3/${mediaType}/1/recommendations`,
        ]),
      );
      expect(fetchMock.mock.calls[0][0].searchParams.get('page')).toBe('1');
      expect(fetchMock.mock.calls[0][0].searchParams.get('language')).toBe(
        'hu-HU',
      );
      expect(result.availability).toBe('partial');
      expect(result.results[0]).toMatchObject({
        id: 2,
        mediaType,
        posterUrl: 'https://images.example/poster.jpg',
      });
      expect(JSON.stringify(result)).not.toContain(config.accessToken);
      expect(JSON.stringify(result)).not.toContain('poster_path');
    },
  );

  it('keeps a title once with its best score when Similar and Recommendations both return it', async () => {
    fetchMock.mockImplementation(async (url: URL) =>
      url.pathname.endsWith('/similar')
        ? listBody([
            { id: 10, title: 'A', poster_path: '/a.jpg', vote_average: 7 },
            { id: 11, title: 'B', poster_path: '/b.jpg', vote_average: 7 },
          ])
        : listBody([
            { id: 11, title: 'B', poster_path: '/b.jpg', vote_average: 7 },
            { id: 12, title: 'C', poster_path: '/c.jpg', vote_average: 7 },
          ]),
    );

    const result = await new TmdbDiscoveryProvider(
      config,
    ).findFavoriteCandidates('movie', 1);
    const ids = result.results.map((title) => title.id);

    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.sort()).toEqual([10, 11, 12]);
    expect(result.availability).toBe('available');
  });

  it.each([8000, 30])(
    'caps the seed timeout at the lower of six seconds and configured %s ms, without retry',
    async (requestTimeoutMs) => {
      jest.useFakeTimers();
      fetchMock.mockImplementation(
        (_url, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener(
              'abort',
              () => reject(new Error('aborted')),
              { once: true },
            );
          }),
      );
      const provider = new TmdbDiscoveryProvider({
        ...config,
        requestTimeoutMs,
      });
      const pending = provider.findFavoriteCandidates('movie', 123);
      const assertion = expect(pending).rejects.toBeInstanceOf(
        GatewayTimeoutException,
      );
      await jest.advanceTimersByTimeAsync(Math.min(6000, requestTimeoutMs));
      await assertion;

      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(Logger.prototype.warn).toHaveBeenCalledWith({
        operation: 'movie-similar',
        failure: 'timeout',
        applicationStatus: 504,
        upstreamStatus: undefined,
      });
      expect(Logger.prototype.warn).toHaveBeenCalledWith(
        expect.objectContaining({ operation: 'movie-recommendations' }),
      );
      expect(
        JSON.stringify(jest.mocked(Logger.prototype.warn).mock.calls),
      ).not.toContain('123');
    },
  );

  it('reports a partial seed when only one list fails', async () => {
    const provider = new TmdbDiscoveryProvider(config);
    fetchMock.mockImplementation(async (url: URL) => {
      if (url.pathname.endsWith('/similar')) {
        throw new Error('outage');
      }

      return listBody([
        { id: 20, name: 'Kept', poster_path: '/kept.jpg', vote_average: 7 },
      ]);
    });

    const result = await provider.findFavoriteCandidates('tv', 1);

    expect(result.availability).toBe('partial');
    expect(result.results.map((title) => title.id)).toEqual([20]);
  });

  it('does not cache failed seed lists and permits immediate recovery', async () => {
    const provider = new TmdbDiscoveryProvider(config);
    let outage = true;
    fetchMock.mockImplementation(async () => {
      if (outage) {
        throw new Error('outage');
      }

      return listBody([]);
    });

    await expect(provider.findFavoriteCandidates('tv', 1)).rejects.toThrow(
      'Movie provider request failed',
    );
    outage = false;

    expect(await provider.findFavoriteCandidates('tv', 1)).toEqual({
      results: [],
      availability: 'available',
      signals: new Map(),
      ranks: new Map(),
      sourceSignals: {
        genreIds: [],
        rating: undefined,
        voteCount: undefined,
        popularity: undefined,
        year: undefined,
      },
    });
  });
});
