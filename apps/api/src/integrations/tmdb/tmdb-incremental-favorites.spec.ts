import { Logger } from '@nestjs/common';

import { RecommendationsService } from '../../recommendations/recommendations.service';
import { TmdbDiscoveryProvider } from './tmdb-discovery.provider';

const config = {
  accessToken: 'offline-placeholder',
  apiBaseUrl: 'https://provider.invalid/3',
  imageBaseUrl: 'https://images.invalid/w500',
  language: 'en-US',
  requestTimeoutMs: 8000,
};

const listBody = (seedId: number) =>
  Response.json({
    page: 1,
    total_pages: 1,
    total_results: 3,
    results: [1, 2, 3].map((index) => ({
      id: seedId * 10 + index,
      title: `Movie ${seedId * 10 + index}`,
      poster_path: '/poster.jpg',
    })),
  });

// Seed paths are /movie/<id>, /movie/<id>/similar and /movie/<id>/recommendations.
const seedPath = /^\/3\/movie\/(\d+)(\/similar|\/recommendations)?$/;

describe('Incremental Favorites reuse', () => {
  const originalFetch = global.fetch;
  const fetchMock = jest.fn();

  const route = async (url: URL) => {
    if (url.pathname === '/3/movie/popular') {
      return Response.json({
        page: 1,
        total_pages: 1,
        total_results: 1,
        results: [{ id: 900, title: 'Popular', poster_path: '/p.jpg' }],
      });
    }

    const match = seedPath.exec(url.pathname);

    if (!match) {
      return Response.json({ message: 'unexpected' }, { status: 404 });
    }

    const id = Number(match[1]);

    if (match[2]) {
      return listBody(id);
    }

    return Response.json({
      id,
      genres: [{ id: 28 }],
      keywords: { keywords: [{ id: 1 }] },
      vote_average: 7,
      vote_count: 100,
    });
  };

  const seedRequestsFor = (ids: number[]) =>
    fetchMock.mock.calls
      .map(([url]) => url as URL)
      .filter(
        (url) =>
          seedPath.exec(url.pathname)?.[1] !== undefined &&
          ids.includes(Number(seedPath.exec(url.pathname)?.[1])),
      )
      .map((url) => url.pathname);

  beforeEach(() => {
    global.fetch = (input) => fetchMock(new URL(String(input)));
    fetchMock.mockReset().mockImplementation(route);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('fetches only the newly added Favorite when the other seeds are unchanged', async () => {
    const service = new RecommendationsService(
      new TmdbDiscoveryProvider(config),
    );
    await service.personalize({
      mediaType: 'movie',
      favoriteIds: [1, 2, 3],
      excludedIds: [],
    });
    fetchMock.mockClear();

    // Favorite 3 is replaced by 4 in the deterministic seed selection.
    await service.personalize({
      mediaType: 'movie',
      favoriteIds: [1, 2, 4],
      excludedIds: [],
    });

    expect(seedRequestsFor([1, 2])).toEqual([]);
    expect(seedRequestsFor([4])).toEqual(
      expect.arrayContaining([
        '/3/movie/4/similar',
        '/3/movie/4/recommendations',
        '/3/movie/4',
      ]),
    );
    expect(
      fetchMock.mock.calls.some(
        ([url]) => (url as URL).pathname === '/3/movie/popular',
      ),
    ).toBe(false);
  });

  it('makes no upstream request when only exclusions change', async () => {
    const service = new RecommendationsService(
      new TmdbDiscoveryProvider(config),
    );
    await service.personalize({
      mediaType: 'movie',
      favoriteIds: [1],
      excludedIds: [],
    });
    fetchMock.mockClear();

    await service.personalize({
      mediaType: 'movie',
      favoriteIds: [1],
      excludedIds: [11],
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
