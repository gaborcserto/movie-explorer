import { Logger } from '@nestjs/common';
import type {
  GuestPreferences,
  PersonalizedRecommendationRequest,
} from '@movie-explorer/contracts';

import { localization } from '../localization';
import { TmdbDiscoveryProvider } from '../integrations/tmdb/tmdb-discovery.provider';
import { RecommendationsService } from './recommendations.service';

const config = {
  accessToken: 'offline-placeholder',
  apiBaseUrl: 'https://provider.invalid/3',
  imageBaseUrl: 'https://images.invalid/w500',
  language: 'en-US',
  requestTimeoutMs: 8000,
};

const en: GuestPreferences = { language: 'en-US', region: 'US' };
const hu: GuestPreferences = { language: 'hu-HU', region: 'HU' };

const seedPath = /^\/3\/(movie|tv)\/(\d+)(\/similar|\/recommendations)?$/;

/** Lists carry localized titles; details carry only language-neutral metadata. */
function route(url: URL): Response {
  const language = url.searchParams.get('language') ?? 'en-US';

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

  const id = Number(match[2]);
  const mediaType = match[1];

  if (match[3]) {
    return Response.json({
      page: 1,
      total_pages: 1,
      total_results: 3,
      results: [1, 2, 3].map((index) => ({
        id: id * 10 + index,
        title: `Title ${id * 10 + index} ${language}`,
        name: `Title ${id * 10 + index} ${language}`,
        poster_path: '/poster.jpg',
        genre_ids: [28],
      })),
    });
  }

  return Response.json({
    id,
    genres: [{ id: 28 }],
    keywords: { keywords: [{ id: 1 }] },
    vote_average: 7,
    vote_count: 100,
    media_type: mediaType,
  });
}

describe('Recommendation cache behavior', () => {
  const originalFetch = global.fetch;
  const fetchMock = jest.fn();
  let service: RecommendationsService;

  const requests = () => fetchMock.mock.calls.map(([url]) => url as URL);

  const pathsMatching = (pattern: RegExp) =>
    requests().filter((url) => pattern.test(url.pathname));

  const recommend = (
    context: GuestPreferences,
    body: PersonalizedRecommendationRequest,
  ) => localization.run(context, () => service.personalize(body));

  beforeEach(() => {
    global.fetch = (input) => {
      const url = new URL(String(input));
      fetchMock(url);

      return Promise.resolve(route(url));
    };
    fetchMock.mockReset();
    service = new RecommendationsService(new TmdbDiscoveryProvider(config));
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('shares title metadata across languages while keeping lists localized', async () => {
    const body = {
      mediaType: 'movie' as const,
      favoriteIds: [1],
      excludedIds: [],
    };

    const english = await recommend(en, body);
    const hungarian = await recommend(hu, body);

    expect(pathsMatching(/^\/3\/movie\/1$/)).toHaveLength(1);
    expect(pathsMatching(/^\/3\/movie\/1\/similar$/)).toHaveLength(2);
    expect(english.results[0].title).toMatch(/en-US$/);
    expect(hungarian.results[0].title).toMatch(/hu-HU$/);
  });

  it('keeps popular pools isolated by region', async () => {
    const body = {
      mediaType: 'movie' as const,
      favoriteIds: [],
      excludedIds: [],
    };

    await recommend(en, body);
    await recommend(en, body);
    expect(pathsMatching(/^\/3\/movie\/popular$/)).toHaveLength(1);

    await recommend(hu, body);
    expect(pathsMatching(/^\/3\/movie\/popular$/)).toHaveLength(2);
  });

  it('answers equivalent Favorite collections in any order from one fetch', async () => {
    const first = await recommend(en, {
      mediaType: 'movie',
      favoriteIds: [3, 1, 2],
      excludedIds: [],
    });
    const calls = fetchMock.mock.calls.length;
    const second = await recommend(en, {
      mediaType: 'movie',
      favoriteIds: [1, 2, 3],
      excludedIds: [],
    });

    expect(second).toEqual(first);
    expect(fetchMock.mock.calls.length).toBe(calls);
  });

  it('reuses remaining seeds when a Favorite is removed', async () => {
    await recommend(en, {
      mediaType: 'movie',
      favoriteIds: [1, 2, 3],
      excludedIds: [],
    });
    fetchMock.mockClear();

    await recommend(en, {
      mediaType: 'movie',
      favoriteIds: [1, 2],
      excludedIds: [],
    });

    expect(pathsMatching(/^\/3\/movie\/[12](\/|$)/)).toHaveLength(0);
  });

  it('requests only the new cross-media seed when a Series Favorite is added', async () => {
    await recommend(en, {
      mediaType: 'movie',
      favoriteIds: [1],
      excludedIds: [],
    });
    fetchMock.mockClear();

    await recommend(en, {
      mediaType: 'movie',
      favoriteIds: [1],
      excludedIds: [],
      crossMediaFavoriteIds: [5],
    });

    expect(pathsMatching(/^\/3\/movie\/1(\/|$)/)).toHaveLength(0);
    expect(pathsMatching(/^\/3\/tv\/5$/)).toHaveLength(1);
  });

  describe('incremental equivalence', () => {
    // A fresh service has empty caches, so its result is the reference calculation.
    const fresh = (
      context: GuestPreferences,
      body: PersonalizedRecommendationRequest,
    ) =>
      localization.run(context, () =>
        new RecommendationsService(
          new TmdbDiscoveryProvider(config),
        ).personalize(body),
      );

    it('matches a fresh calculation after a Favorite is added', async () => {
      await recommend(en, {
        mediaType: 'movie',
        favoriteIds: [1, 2],
        excludedIds: [],
      });
      const incremental = await recommend(en, {
        mediaType: 'movie',
        favoriteIds: [1, 2, 3],
        excludedIds: [],
      });

      expect(incremental).toEqual(
        await fresh(en, {
          mediaType: 'movie',
          favoriteIds: [1, 2, 3],
          excludedIds: [],
        }),
      );
    });

    it('matches a fresh calculation after a Favorite is removed, with no contribution left behind', async () => {
      await recommend(en, {
        mediaType: 'movie',
        favoriteIds: [1, 2, 3],
        excludedIds: [],
      });
      const incremental = await recommend(en, {
        mediaType: 'movie',
        favoriteIds: [1, 2],
        excludedIds: [],
      });

      expect(incremental).toEqual(
        await fresh(en, {
          mediaType: 'movie',
          favoriteIds: [1, 2],
          excludedIds: [],
        }),
      );
    });

    it('keeps exclusion-only changes equal to a fresh calculation without upstream requests', async () => {
      await recommend(en, {
        mediaType: 'movie',
        favoriteIds: [1],
        excludedIds: [],
      });
      fetchMock.mockClear();
      const incremental = await recommend(en, {
        mediaType: 'movie',
        favoriteIds: [1],
        excludedIds: [11, 12],
      });

      expect(fetchMock).not.toHaveBeenCalled();
      expect(incremental).toEqual(
        await fresh(en, {
          mediaType: 'movie',
          favoriteIds: [1],
          excludedIds: [11, 12],
        }),
      );
    });

    it('matches a fresh calculation after a cross-media Favorite changes', async () => {
      await recommend(en, {
        mediaType: 'movie',
        favoriteIds: [1],
        excludedIds: [],
        crossMediaFavoriteIds: [5],
      });
      const incremental = await recommend(en, {
        mediaType: 'movie',
        favoriteIds: [1],
        excludedIds: [],
        crossMediaFavoriteIds: [6, 5],
      });

      expect(incremental).toEqual(
        await fresh(en, {
          mediaType: 'movie',
          favoriteIds: [1],
          excludedIds: [],
          crossMediaFavoriteIds: [5, 6],
        }),
      );
    });

    it('refreshes expired lists and details instead of reusing them past their lifetime', async () => {
      const now = jest.spyOn(Date, 'now');
      now.mockReturnValue(1_000_000);
      const body = {
        mediaType: 'movie' as const,
        favoriteIds: [1],
        excludedIds: [],
      };
      await recommend(en, body);
      fetchMock.mockClear();

      now.mockReturnValue(1_000_000 + 13 * 60 * 60 * 1000);
      const refreshed = await recommend(en, body);

      expect(pathsMatching(/^\/3\/movie\/1(\/|$)/).length).toBeGreaterThan(0);
      expect(refreshed).toEqual(await fresh(en, body));
      now.mockRestore();
    });
  });
});
