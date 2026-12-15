import { Inject, Injectable } from '@nestjs/common';
import type {
  RecommendationCategory,
  RecommendationResponse,
  PersonalizedRecommendationRequest,
  PersonalizedRecommendationResponse,
  RecommendationTitle,
} from '@movie-explorer/contracts';

import { DISCOVERY_PROVIDER } from '../discovery/discovery.tokens';
import type {
  RecommendationProvider,
  SeedCandidatePool,
} from './recommendation-provider';
import {
  buildPersonalPool,
  DEFAULT_RANKING,
  enrichmentTargets,
  personalWeights,
  rankFavorites,
  rankPopularFallback,
  type PersonalPool,
  type PersonalSeed,
} from './personalized-ranking';
import { sampleTitles } from './sample-titles';

const SEED_LIMIT = 3;
// Cross-media seeds are bounded separately so the total upstream fan-out stays fixed.
const CROSS_MEDIA_SEED_LIMIT = 2;

/** Distinct IDs in ascending order, bounded. The client sends a deterministic subset. */
function seedIds(ids: readonly number[], limit: number): number[] {
  return [...new Set(ids)].sort((a, b) => a - b).slice(0, limit);
}

interface SeedLoad {
  seeds: PersonalSeed[];
  partial: boolean;
  failure?: unknown;
}

@Injectable()
export class RecommendationsService {
  constructor(
    @Inject(DISCOVERY_PROVIDER)
    private readonly provider: RecommendationProvider,
  ) {}

  async find(
    category: RecommendationCategory,
  ): Promise<RecommendationResponse> {
    const pool = await this.provider.findRecommendationPool(category);

    return {
      category,
      results: sampleTitles(pool.results),
      availability: pool.availability,
      candidateCount: pool.results.length,
    };
  }

  async personalize(
    preferences: PersonalizedRecommendationRequest,
  ): Promise<PersonalizedRecommendationResponse> {
    const { mediaType, favoriteIds, excludedIds } = preferences;
    const excluded = new Set([...favoriteIds, ...excludedIds]);

    const eligible = (title: RecommendationTitle) =>
      title.mediaType === mediaType &&
      Number.isSafeInteger(title.id) &&
      title.id > 0 &&
      Boolean(title.title.trim()) &&
      Boolean(title.posterUrl?.trim()) &&
      !excluded.has(title.id);

    const loaded = await this.loadSeeds(preferences);
    const pool = buildPersonalPool(loaded.seeds, eligible, DEFAULT_RANKING);
    const weights = personalWeights(pool);
    let partial = loaded.partial;
    let failure = loaded.failure;

    await this.enrich(mediaType, pool, weights);

    const results = rankFavorites(pool, weights, DEFAULT_RANKING);
    const personalizedCount = results.length;

    if (results.length < DEFAULT_RANKING.resultLimit) {
      try {
        const popular = await this.provider.findRecommendationPool(
          mediaType === 'movie' ? 'popular-movies' : 'popular-series',
        );
        partial ||= popular.availability === 'partial';

        results.push(
          ...rankPopularFallback(
            popular,
            eligible,
            new Set(results.map((title) => title.id)),
            pool,
            weights,
            DEFAULT_RANKING,
          ).slice(0, DEFAULT_RANKING.resultLimit - results.length),
        );
      } catch (error: unknown) {
        partial = true;
        failure ??= error;
      }
    }

    if (!results.length && failure) {
      throw failure;
    }

    return {
      mediaType,
      results,
      availability: partial ? 'partial' : 'available',
      source:
        personalizedCount === 0
          ? 'popular'
          : results.length > personalizedCount
            ? 'mixed'
            : 'favorites',
    };
  }

  /**
   * Loads each seed's candidates, same-media first. A failed seed is skipped and marks the
   * result partial; the others still contribute.
   */
  private async loadSeeds(
    preferences: PersonalizedRecommendationRequest,
  ): Promise<SeedLoad> {
    const { mediaType, favoriteIds } = preferences;
    const otherMediaType = mediaType === 'movie' ? 'tv' : 'movie';
    const requests: {
      crossMedia: boolean;
      load: Promise<SeedCandidatePool>;
    }[] = [
      ...seedIds(favoriteIds, SEED_LIMIT).map((id) => ({
        crossMedia: false,
        load: this.provider.findFavoriteCandidates(mediaType, id),
      })),
      ...seedIds(
        preferences.crossMediaFavoriteIds ?? [],
        CROSS_MEDIA_SEED_LIMIT,
      ).map((id) => ({
        crossMedia: true,
        load: this.provider.findCrossMediaCandidates(
          otherMediaType,
          id,
          mediaType,
        ),
      })),
    ];
    const settled = await Promise.allSettled(
      requests.map((request) => request.load),
    );
    const load: SeedLoad = { seeds: [], partial: false };

    settled.forEach((seed, index) => {
      if (seed.status === 'rejected') {
        load.partial = true;
        load.failure ??= seed.reason;

        return;
      }

      load.partial ||= seed.value.availability === 'partial';
      load.seeds.push({
        candidates: seed.value,
        crossMedia: requests[index].crossMedia,
      });
    });

    return load;
  }

  /** Replaces list metadata with detail metadata for the strongest preliminary candidates. */
  private async enrich(
    mediaType: 'movie' | 'tv',
    pool: PersonalPool,
    weights: ReadonlyMap<number, number>,
  ): Promise<void> {
    await Promise.allSettled(
      enrichmentTargets(pool, weights, DEFAULT_RANKING).map(async (entry) => {
        entry.signals = await this.provider.findTitleSignals(
          mediaType,
          entry.title.id,
        );
      }),
    );
  }
}
