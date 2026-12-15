import { localizationKey } from '../../localization';
import type {
  RecommendationPool,
  SeedCandidatePool,
} from '../../recommendations/recommendation-provider';
import type { TitleSignals } from '../../recommendations/title-ranking';
import { equivalentGenreIds } from './tmdb-genre-equivalence';
import { searchPage } from './tmdb-search.mapper';
import { mapRelatedPage } from './tmdb-related-titles';
import { TmdbTransport } from './tmdb.transport';
import { TtlCache } from './tmdb-ttl-cache';

// Keywords are TMDB's thematic tags and are shared by Movie and Series. Three keep the
// discover query focused without requiring every tag to match.
export const CROSS_MEDIA_KEYWORD_LIMIT = 3;
// Votes filter out obscure titles that match one keyword by accident.
const MIN_VOTE_COUNT = 20;
const DISCOVER_TIMEOUT_MS = 6000;
const DISCOVER_TTL_MS = 6 * 60 * 60 * 1000;
const DISCOVER_CAPACITY = 200;

/**
 * Cross-media seed candidates: titles of the target media type that share thematic
 * keywords with a Favorite of the other media type. One keyword discover request per
 * seed, reused across users and requests through the keyword query.
 */
export class TmdbCrossMediaCandidates {
  private readonly pools = new TtlCache<RecommendationPool>({
    capacity: DISCOVER_CAPACITY,
    ttlMs: DISCOVER_TTL_MS,
    staleMs: DISCOVER_TTL_MS,
  });

  constructor(
    private readonly transport: TmdbTransport,
    private readonly imageBaseUrl: string,
    private readonly sourceSignals: (
      mediaType: 'movie' | 'tv',
      id: number,
    ) => Promise<TitleSignals>,
  ) {}

  /**
   * The seed's genres are rewritten into the target media's genre IDs so the shared
   * scoring can compare them. A Favorite without keywords yields no candidates rather
   * than an unrelated list.
   */
  async findSeedPool(
    sourceMediaType: 'movie' | 'tv',
    id: number,
    targetMediaType: 'movie' | 'tv',
  ): Promise<SeedCandidatePool> {
    const source = await this.sourceSignals(sourceMediaType, id);
    const sourceSignals: TitleSignals = {
      ...source,
      genreIds: equivalentGenreIds(source.genreIds ?? [], targetMediaType),
    };
    const keywords = (source.keywordIds ?? []).slice(
      0,
      CROSS_MEDIA_KEYWORD_LIMIT,
    );

    if (!keywords.length) {
      return {
        results: [],
        ranks: new Map(),
        signals: new Map(),
        sourceSignals,
        availability: 'available',
      };
    }

    const keywordQuery = [...new Set(keywords)].sort((a, b) => a - b).join('|');
    const pool = await this.pools.load(
      localizationKey(`${targetMediaType}:keywords:${keywordQuery}`),
      () => this.discover(targetMediaType, keywordQuery),
      (loaded) => loaded.availability === 'available',
    );

    return {
      results: pool.results,
      ranks: new Map(pool.results.map((title, rank) => [title.id, rank])),
      signals: pool.signals ?? new Map(),
      sourceSignals,
      availability: pool.availability,
    };
  }

  private async discover(
    targetMediaType: 'movie' | 'tv',
    keywordQuery: string,
  ): Promise<RecommendationPool> {
    const body = await this.transport.request({
      path: `/discover/${targetMediaType}`,
      operation: `discover-keyword-${targetMediaType}`,
      query: {
        with_keywords: keywordQuery,
        sort_by: 'popularity.desc',
        'vote_count.gte': String(MIN_VOTE_COUNT),
        page: '1',
      },
      timeoutMs: DISCOVER_TIMEOUT_MS,
      validateBody: (value) => {
        if (searchPage(value).page !== 1) {
          throw new Error('Unexpected discover page');
        }
      },
    });
    // No seed id is excluded here: a Favorite of the other media type may share its id.
    const page = mapRelatedPage(body, targetMediaType, this.imageBaseUrl);

    return {
      results: page.results,
      signals: page.signals,
      availability: page.malformed ? 'partial' : 'available',
    };
  }
}
