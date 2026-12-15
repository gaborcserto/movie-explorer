import type {
  RecommendationCategory,
  RecommendationResponse,
  RecommendationTitle,
} from '@movie-explorer/contracts';

import type { TitleSignals } from './title-ranking';

/** Ordered application data; provider pagination and cache details stay private. */
export interface RecommendationPool {
  results: readonly RecommendationTitle[];
  availability: RecommendationResponse['availability'];
  signals?: ReadonlyMap<number, TitleSignals>;
}

/** Title-detail lists: scored with title-ranking.ts (unchanged by the homepage work). */
export interface RankedRecommendationPool extends RecommendationPool {
  results: RecommendationTitle[];
  sourceSignals?: TitleSignals;
  scores?: ReadonlyMap<number, number>;
}

/** One Favorite's TMDB Similar and Recommendations titles, in best-list order. */
export interface SeedCandidatePool extends RecommendationPool {
  /** Best (lowest) position of each title across the seed's lists. */
  ranks: ReadonlyMap<number, number>;
  sourceSignals?: TitleSignals;
}

export interface RecommendationProvider {
  findFavoriteCandidates(
    mediaType: 'movie' | 'tv',
    id: number,
  ): Promise<SeedCandidatePool>;
  /** Target-media titles that share thematic keywords with a Favorite of the other media type. */
  findCrossMediaCandidates(
    sourceMediaType: 'movie' | 'tv',
    id: number,
    targetMediaType: 'movie' | 'tv',
  ): Promise<SeedCandidatePool>;
  /** Detail metadata (keywords, collection) for one candidate; fails softly. */
  findTitleSignals(
    mediaType: 'movie' | 'tv',
    id: number,
  ): Promise<TitleSignals>;
  findRecommendationPool(
    category: RecommendationCategory,
  ): Promise<RecommendationPool>;
}
