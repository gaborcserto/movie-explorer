import { BadGatewayException } from '@nestjs/common';
import type {
  RecommendationCategory,
  RecommendationTitle,
} from '@movie-explorer/contracts';

import { contentLanguage, contentRegion } from '../../localization';
import type { RecommendationPool } from '../../recommendations/recommendation-provider';
import type { TitleSignals } from '../../recommendations/title-ranking';
import { rankingSignals } from './tmdb-ranking-signals';
import type { TmdbConfig } from './tmdb.config';
import { mapSearch, searchPage } from './tmdb-search.mapper';
import { TmdbTransport } from './tmdb.transport';
import { TtlCache } from './tmdb-ttl-cache';

const POOL_TTL_MS = 30 * 60 * 1000;
const POOL_STALE_MS = 30 * 60 * 1000;
const POOL_CAPACITY = 4;
const routes: Record<
  RecommendationCategory,
  { path: string; mediaType: 'movie' | 'tv' }
> = {
  'popular-movies': { path: '/movie/popular', mediaType: 'movie' },
  'top-rated-movies': { path: '/movie/top_rated', mediaType: 'movie' },
  'popular-series': { path: '/tv/popular', mediaType: 'tv' },
  'top-rated-series': { path: '/tv/top_rated', mediaType: 'tv' },
};

/** Instance-local, fixed-locale pools shared by warm requests, including waiters. */
export class TmdbRecommendationPools {
  private readonly cache = new TtlCache<RecommendationPool>({
    capacity: POOL_CAPACITY,
    ttlMs: POOL_TTL_MS,
    // A stale pool answers only when TMDB fails; partial pools are never stored.
    staleMs: POOL_STALE_MS,
  });

  constructor(
    private readonly transport: TmdbTransport,
    private readonly config: TmdbConfig,
  ) {}

  find(category: RecommendationCategory): Promise<RecommendationPool> {
    const key = JSON.stringify([
      category,
      contentLanguage(this.config.language),
      contentRegion(this.config.region),
    ]);

    // Partial data must not hide an upstream outage for the full pool TTL.
    return this.cache.load(
      key,
      () => this.load(category),
      (pool) => pool.availability === 'available',
    );
  }

  private async load(
    category: RecommendationCategory,
  ): Promise<RecommendationPool> {
    const first = await this.fetchPage(category, 1);
    const pageCount = Math.min(5, first.totalPages);

    const pages = await Promise.allSettled(
      Array.from({ length: Math.max(0, pageCount - 1) }, (_, index) =>
        this.fetchPage(category, index + 2),
      ),
    );

    const candidates = new Map<string, RecommendationTitle>();
    const signals = new Map<number, TitleSignals>();
    const responses = [
      first,
      ...pages.flatMap((page) =>
        page.status === 'fulfilled' ? [page.value] : [],
      ),
    ];

    // allSettled retains page order even when upstream completion order differs.
    for (const response of responses) {
      for (const title of response.results) {
        const key = `${title.mediaType}:${title.id}`;

        if (
          title.mediaType !== 'person' &&
          !candidates.has(key) &&
          candidates.size < 100
        ) {
          candidates.set(key, title);
          const metadata = response.signals.get(title.id);

          if (metadata) {
            signals.set(title.id, metadata);
          }
        }
      }
    }

    const failure = pages.find((page) => page.status === 'rejected');

    if (failure && candidates.size === 0) {
      throw failure.reason;
    }

    return {
      results: [...candidates.values()],
      signals,
      availability: failure ? 'partial' : 'available',
    };
  }

  private async fetchPage(category: RecommendationCategory, page: number) {
    const route = routes[category];
    const body = await this.transport.request({
      path: route.path,
      operation: `recommendations-${category}`,
      query: { page: String(page) },
      validateBody: (value) => {
        const parsed = searchPage(value);

        if (
          parsed.page !== page ||
          (parsed.total_pages === 0 && parsed.results.length > 0)
        ) {
          throw new BadGatewayException(
            'Recommendation provider response was invalid',
          );
        }
      },
    });

    const mapped = mapSearch(body, route.mediaType, this.config.imageBaseUrl);
    const signals = new Map<number, TitleSignals>();
    const eligibleIds = new Set(
      mapped.results.slice(0, 100).map((title) => title.id),
    );

    for (const entry of searchPage(body).results) {
      if (
        entry &&
        typeof entry === 'object' &&
        'id' in entry &&
        typeof entry.id === 'number' &&
        eligibleIds.has(entry.id) &&
        !signals.has(entry.id)
      ) {
        signals.set(entry.id, rankingSignals(entry, route.mediaType));
      }
    }

    return { ...mapped, signals };
  }
}
