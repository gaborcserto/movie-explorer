import { Logger } from '@nestjs/common';

import { TmdbDiscoveryProvider } from './tmdb-discovery.provider';

const config = {
  accessToken: 'isolated-test-token',
  apiBaseUrl: 'https://api.example/3',
  imageBaseUrl: 'https://images.example',
  language: 'en-US',
  requestTimeoutMs: 8000,
};

const sourceBody = (
  id: number,
  keywordIds: number[],
  genreIds: number[] = [28, 12],
) => ({
  id,
  genres: genreIds.map((genreId) => ({ id: genreId })),
  keywords: { keywords: keywordIds.map((keywordId) => ({ id: keywordId })) },
  vote_average: 7.5,
  vote_count: 900,
});

const discoverBody = (mediaType: 'movie' | 'tv', ids: number[]) =>
  Response.json({
    page: 1,
    total_pages: 1,
    total_results: ids.length,
    results: ids.map((id) => ({
      id,
      ...(mediaType === 'tv'
        ? { name: `Series ${id}`, first_air_date: '2020-01-01' }
        : { title: `Movie ${id}`, release_date: '2020-01-01' }),
      poster_path: '/poster.jpg',
      genre_ids: [10759],
      vote_average: 7,
      vote_count: 200,
      popularity: 50,
    })),
  });

describe('Cross-media candidate integration', () => {
  const originalFetch = global.fetch;
  const fetchMock = jest.fn();

  // Keyword discover returns fixed target titles; any other path is a source detail.
  const route = (url: URL) => {
    if (url.pathname.startsWith('/3/discover/')) {
      return discoverBody(
        url.pathname.endsWith('/tv') ? 'tv' : 'movie',
        [1005, 1006],
      );
    }

    const id = Number(url.pathname.split('/').pop());

    return Response.json(sourceBody(id, [30, 10, 20, 40]));
  };

  beforeEach(() => {
    global.fetch = (input) => fetchMock(new URL(String(input)));
    fetchMock.mockReset().mockImplementation(async (url: URL) => route(url));
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  const discoverCalls = () =>
    fetchMock.mock.calls
      .map(([url]) => url as URL)
      .filter((url) => url.pathname.startsWith('/3/discover/'));

  it('queries target-media titles by the first three source keywords, in one request', async () => {
    const provider = new TmdbDiscoveryProvider(config);

    const pool = await provider.findCrossMediaCandidates('movie', 5, 'tv');

    expect(discoverCalls()).toHaveLength(1);
    expect(discoverCalls()[0].pathname).toBe('/3/discover/tv');
    expect(discoverCalls()[0].searchParams.get('with_keywords')).toBe(
      '10|20|30',
    );
    expect(pool.results.map((title) => title.mediaType)).toEqual(['tv', 'tv']);
    expect(pool.results.map((title) => title.id)).toEqual([1005, 1006]);
    expect([...pool.ranks.values()]).toEqual([0, 1]);
    expect(pool.availability).toBe('available');
  });

  it('expresses the source genres in the target media genre list', async () => {
    const provider = new TmdbDiscoveryProvider(config);

    const pool = await provider.findCrossMediaCandidates('movie', 5, 'tv');

    expect(pool.sourceSignals?.genreIds).toEqual([10759]);
  });

  it('reuses one discover request for the same keyword query', async () => {
    const provider = new TmdbDiscoveryProvider(config);

    await provider.findCrossMediaCandidates('movie', 5, 'tv');
    await provider.findCrossMediaCandidates('movie', 5, 'tv');

    expect(discoverCalls()).toHaveLength(1);
  });

  it('returns no candidates, and no discover request, when the source has no keywords', async () => {
    fetchMock.mockImplementation(async (url: URL) =>
      url.pathname.startsWith('/3/discover/')
        ? route(url)
        : Response.json(sourceBody(7, [])),
    );
    const provider = new TmdbDiscoveryProvider(config);

    const pool = await provider.findCrossMediaCandidates('movie', 7, 'tv');

    expect(pool).toMatchObject({ results: [], availability: 'available' });
    expect(discoverCalls()).toHaveLength(0);
  });

  it('does not exclude a target title that shares the source id', async () => {
    fetchMock.mockImplementation(async (url: URL) =>
      url.pathname.startsWith('/3/discover/')
        ? discoverBody('tv', [5, 6])
        : Response.json(sourceBody(5, [30])),
    );
    const provider = new TmdbDiscoveryProvider(config);

    const pool = await provider.findCrossMediaCandidates('movie', 5, 'tv');

    expect(pool.results.map((title) => title.id)).toEqual([5, 6]);
  });
});
