import { Logger } from '@nestjs/common';

import { TmdbDiscoveryProvider } from './tmdb-discovery.provider';

const config = {
  accessToken: 'test-token',
  apiBaseUrl: 'https://api.example/3',
  imageBaseUrl: 'https://images.example/w500',
  language: 'hu-HU',
  region: 'HU',
  requestTimeoutMs: 50,
};

describe('TmdbDiscoveryProvider', () => {
  const originalFetch = global.fetch;
  const fetchMock = jest.fn();
  let provider: TmdbDiscoveryProvider;

  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock;
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    provider = new TmdbDiscoveryProvider(config);
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('returns the complete ranked pool for stable client Load More without detail requests', async () => {
    fetchMock.mockImplementation((url: string) => {
      const request = new URL(url);

      if (request.pathname.includes('/watch/providers/')) {
        return Promise.resolve(
          Response.json({
            results: [{ provider_id: 8, provider_name: 'Netflix' }],
          }),
        );
      }

      const movie = request.pathname.endsWith('/movie');
      const page = Number(request.searchParams.get('page'));

      return Promise.resolve(
        Response.json({
          page,
          total_pages: 2,
          total_results: 40,
          results: Array.from({ length: 20 }, (_, index) => ({
            id: (page - 1) * 20 + index + 1,
            title: movie ? 'Movie' : undefined,
            name: movie ? undefined : 'Series',
            popularity: index + 1,
            release_date: '2025-01-01',
            first_air_date: '2005-01-01',
          })),
        }),
      );
    });
    const first = await provider.findStreaming(8, 'HU', 1);
    const count = fetchMock.mock.calls.length;
    const second = await provider.findStreaming(8, 'HU', 2);

    expect(first.totalResults).toBe(80);
    expect(first.totalPages).toBe(1);
    expect(first.results).toHaveLength(80);
    expect(second.results).toHaveLength(0);
    expect(
      new Set(
        [...first.results, ...second.results].map(
          (item) => `${item.mediaType}:${item.id}`,
        ),
      ).size,
    ).toBe(80);
    expect(fetchMock).toHaveBeenCalledTimes(count);
    // Providers, five discovery pages, and four current-relevance lists (on-air x2, trending x2).
    expect(count).toBe(11);
    expect(
      fetchMock.mock.calls.every(([url]) =>
        /\/(discover|watch\/providers|tv\/on_the_air|trending)(\/|$)/.test(
          new URL(String(url)).pathname,
        ),
      ),
    ).toBe(true);
  });

  it('expires unused search entries and deduplicates concurrent refetches', async () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(1000);
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        Response.json({
          page: 1,
          total_pages: 1,
          total_results: 0,
          results: [],
        }),
      ),
    );

    await provider.find('popular-movies');
    await provider.find('popular-series');

    expect(provider['cache'].size).toBe(2);

    now.mockReturnValue(1000 + 5 * 60 * 1000);
    const [first, second] = await Promise.all([
      provider.find('popular-movies'),
      provider.find('popular-movies'),
    ]);

    // The expired popular-series entry is still usable as stale for thirty minutes.
    expect(first).toBe(second);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(provider['cache'].size).toBe(2);

    now.mockReturnValue(1000 + 36 * 60 * 1000);
    await provider.find('popular-movies');
    await new Promise((resolve) => setImmediate(resolve));

    expect(provider['cache'].size).toBe(1);
  });

  it('evicts the oldest search page at capacity while retaining recent pages', async () => {
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(
        Response.json({
          page: Number(new URL(url).searchParams.get('page')),
          total_pages: 500,
          total_results: 0,
          results: [],
        }),
      ),
    );

    for (let page = 1; page <= 101; page += 1) {
      await provider.find('popular-movies', page);
    }

    expect(provider['cache'].size).toBe(100);

    await provider.find('popular-movies', 101);

    expect(fetchMock).toHaveBeenCalledTimes(101);

    await provider.find('popular-movies', 1);

    expect(fetchMock).toHaveBeenCalledTimes(102);
    expect(provider['cache'].size).toBe(100);
  });

  it('bounds regional catalogs, deduplicates refetches and removes expired regions', async () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(1000);
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        Response.json({
          results: [{ provider_id: 8, provider_name: 'Netflix' }],
        }),
      ),
    );

    for (let index = 0; index < 33; index += 1) {
      await provider.findStreamingProviders(String(index));
    }

    expect(provider['providerCache'].size).toBe(32);

    await provider.findStreamingProviders('32');

    expect(fetchMock).toHaveBeenCalledTimes(66);

    await Promise.all([
      provider.findStreamingProviders('0'),
      provider.findStreamingProviders('0'),
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(68);

    now.mockReturnValue(1000 + 5 * 60 * 1000);
    await Promise.all([
      provider.findStreamingProviders('0'),
      provider.findStreamingProviders('0'),
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(70);
    // Expired regions stay bounded at capacity; they are usable as stale for an hour.
    expect(provider['providerCache'].size).toBe(32);

    now.mockReturnValue(1000 + 70 * 60 * 1000);
    await provider.findStreamingProviders('0');

    expect(fetchMock).toHaveBeenCalledTimes(72);
    expect(provider['providerCache'].size).toBe(1);
  });

  it('maps trending movie and series records with backdrop URLs and caches the feed', async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        page: 1,
        total_pages: 1,
        total_results: 2,
        results: [
          {
            id: 4,
            media_type: 'movie',
            title: 'Film',
            release_date: '2025-03-01',
            overview: 'Overview',
            poster_path: '/poster.jpg',
            backdrop_path: '/backdrop.jpg',
            vote_average: 8.1,
          },
          {
            id: 5,
            media_type: 'tv',
            name: 'Series',
            first_air_date: '2024-02-01',
            backdrop_path: '/series-backdrop.jpg',
          },
        ],
      }),
    );

    const first = await provider.find('trending');
    const second = await provider.find('trending');

    expect(first.results).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 4,
          mediaType: 'movie',
          backdropUrl: 'https://images.example/w1280/backdrop.jpg',
        }),
        expect.objectContaining({
          id: 5,
          mediaType: 'tv',
          backdropUrl: 'https://images.example/w1280/series-backdrop.jpg',
        }),
      ]),
    );
    expect(second).toBe(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(new URL(fetchMock.mock.calls[0][0]).pathname).toBe(
      '/3/trending/all/week',
    );
  });

  it('requests the requested discovery page and keeps page caches separate', async () => {
    fetchMock.mockImplementation((url: string) => {
      const page = Number(new URL(url).searchParams.get('page'));

      return Promise.resolve(
        Response.json({
          page,
          total_pages: 2,
          total_results: 0,
          results: [],
        }),
      );
    });

    await provider.find('popular-movies', 1);
    const secondPage = await provider.find('popular-movies', 2);
    await provider.find('popular-movies', 2);

    expect(secondPage.page).toBe(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(
      fetchMock.mock.calls.map(([url]) =>
        new URL(url).searchParams.get('page'),
      ),
    ).toEqual(['1', '2']);
  });

  it('resolves providers from both regional catalogs and discovers mixed media', async () => {
    fetchMock.mockImplementation((url: string) => {
      const requestUrl = new URL(url);

      if (requestUrl.pathname.endsWith('/watch/providers/movie')) {
        return Promise.resolve(
          Response.json({
            results: [
              { provider_id: 8, provider_name: 'Netflix', display_priority: 0 },
              {
                provider_id: 9,
                provider_name: 'Movie Provider',
                logo_path: '/logo.png',
                display_priorities: { HU: 1, US: 10 },
              },
            ],
          }),
        );
      }
      if (requestUrl.pathname.endsWith('/watch/providers/tv')) {
        return Promise.resolve(
          Response.json({
            results: [
              { provider_id: 8, provider_name: 'Netflix', display_priority: 3 },
              { provider_id: 10, provider_name: 'TV Provider' },
            ],
          }),
        );
      }

      const isMovie = requestUrl.pathname.endsWith('/discover/movie');

      return Promise.resolve(
        Response.json({
          page: 1,
          total_pages: 1,
          total_results: 1,
          results: [
            isMovie
              ? { id: 1, title: 'Movie', release_date: '2025-01-01' }
              : { id: 2, name: 'Series', first_air_date: '2025-01-01' },
          ],
        }),
      );
    });

    const providers = await provider.findStreamingProviders('HU');
    const results = await provider.findStreaming(8, 'HU', 1);

    expect(providers).toEqual([
      { id: 8, name: 'Netflix' },
      {
        id: 9,
        name: 'Movie Provider',
        logoUrl: `${config.imageBaseUrl.replace(/\/t\/p\/[^/]+\/?$/, '/t/p/w92')}/logo.png`,
      },
      { id: 10, name: 'TV Provider' },
    ]);
    expect(results.results.map((item) => item.mediaType)).toEqual([
      'tv',
      'movie',
    ]);

    const discoveryCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes('/discover/'),
    );

    expect(discoveryCalls).toHaveLength(3);

    discoveryCalls.forEach(([url]) => {
      const requestUrl = new URL(url);

      expect(requestUrl.searchParams.get('watch_region')).toBe('HU');
      expect(requestUrl.searchParams.get('with_watch_providers')).toBe('8');
      expect(requestUrl.searchParams.get('with_watch_monetization_types')).toBe(
        'flatrate',
      );
    });
  });

  it('rejects provider IDs absent from the selected region catalog', async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        Response.json({
          results: [{ provider_id: 8, provider_name: 'Netflix' }],
        }),
      ),
    );

    await expect(provider.findStreaming(999, 'HU', 1)).rejects.toMatchObject({
      status: 400,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('uses a bounded recent release window and Hungarian theatrical release filters', async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        page: 1,
        total_pages: 1,
        total_results: 0,
        results: [],
      }),
    );

    await provider.find('new-movies');

    const url = new URL(fetchMock.mock.calls[0][0]);

    expect(url.searchParams.get('region')).toBe('HU');
    expect(url.searchParams.get('with_release_type')).toBe('2|3');
    expect(url.searchParams.get('release_date.gte')).toMatch(
      /^\d{4}-\d{2}-\d{2}$/,
    );
    expect(url.searchParams.get('release_date.lte')).toMatch(
      /^\d{4}-\d{2}-\d{2}$/,
    );
    expect(url.searchParams.get('sort_by')).toBe('release_date.desc');
  });

  it.each([
    ['streaming-movies', '/3/discover/movie'],
    ['streaming-series', '/3/discover/tv'],
  ] as const)(
    'filters %s to subscription streaming available in Hungary',
    async (section, path) => {
      fetchMock.mockResolvedValue(
        Response.json({
          page: 1,
          total_pages: 1,
          total_results: 0,
          results: [],
        }),
      );

      await provider.find(section);

      const url = new URL(fetchMock.mock.calls[0][0]);

      expect(url.pathname).toBe(path);
      expect(url.searchParams.get('watch_region')).toBe('HU');
      expect(url.searchParams.get('with_watch_monetization_types')).toBe(
        'flatrate',
      );
      expect(url.searchParams.get('sort_by')).toBe('popularity.desc');
    },
  );

  it('combines upcoming movie and series premieres in date order', async () => {
    fetchMock
      .mockResolvedValueOnce(
        Response.json({
          page: 1,
          total_pages: 1,
          total_results: 1,
          results: [
            { id: 10, title: 'Upcoming Movie', release_date: '2026-12-01' },
          ],
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          page: 1,
          total_pages: 1,
          total_results: 1,
          results: [
            { id: 11, name: 'Upcoming Series', first_air_date: '2026-11-01' },
          ],
        }),
      );

    const result = await provider.find('coming-soon');

    expect(result.results.map((item) => item.mediaType)).toEqual([
      'tv',
      'movie',
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(
      fetchMock.mock.calls.map(([request]) => new URL(request).pathname),
    ).toEqual(['/3/discover/movie', '/3/discover/tv']);
  });
});
