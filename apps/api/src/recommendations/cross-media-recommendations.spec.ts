import type { RecommendationTitle } from '@movie-explorer/contracts';

import type { SeedCandidatePool } from './recommendation-provider';
import { RecommendationsService } from './recommendations.service';

function title(id: number, mediaType: 'movie' | 'tv'): RecommendationTitle {
  return { id, mediaType, title: `Title ${id}`, posterUrl: '/poster.jpg' };
}

function seed(
  results: RecommendationTitle[],
  availability: 'available' | 'partial' = 'available',
): SeedCandidatePool {
  return {
    results,
    ranks: new Map(results.map((item, rank) => [item.id, rank])),
    availability,
  };
}

describe('Cross-media recommendations', () => {
  const provider = {
    findRecommendationPool: jest.fn(),
    findFavoriteCandidates: jest.fn(),
    findCrossMediaCandidates: jest.fn(),
    findTitleSignals: jest.fn(),
  };
  const service = new RecommendationsService(provider);

  beforeEach(() => {
    jest.resetAllMocks();
    provider.findFavoriteCandidates.mockResolvedValue(seed([]));
    provider.findCrossMediaCandidates.mockResolvedValue(seed([]));
    provider.findRecommendationPool.mockResolvedValue(seed([]));
    provider.findTitleSignals.mockRejectedValue(
      new Error('detail unavailable'),
    );
  });

  it('asks for target-media candidates from at most two other-media Favorites, in ascending order', async () => {
    await service.personalize({
      mediaType: 'tv',
      favoriteIds: [],
      excludedIds: [],
      crossMediaFavoriteIds: [9, 3, 5],
    });

    expect(provider.findCrossMediaCandidates.mock.calls).toEqual([
      ['movie', 3, 'tv'],
      ['movie', 5, 'tv'],
    ]);
    expect(provider.findFavoriteCandidates).not.toHaveBeenCalled();
  });

  it('keeps a Movie-only library useful for Series', async () => {
    provider.findCrossMediaCandidates.mockResolvedValue(
      seed([title(41, 'tv'), title(42, 'tv')]),
    );

    const result = await service.personalize({
      mediaType: 'tv',
      favoriteIds: [],
      excludedIds: [],
      crossMediaFavoriteIds: [7],
    });

    expect(result.results.map(({ id }) => id)).toEqual([41, 42]);
    expect(result.results.every(({ mediaType }) => mediaType === 'tv')).toBe(
      true,
    );
    expect(result.availability).toBe('available');
  });

  it('ranks an equally matched same-media candidate above a cross-media one', async () => {
    provider.findFavoriteCandidates.mockResolvedValue(seed([title(8, 'tv')]));
    provider.findCrossMediaCandidates.mockResolvedValue(seed([title(9, 'tv')]));

    const result = await service.personalize({
      mediaType: 'tv',
      favoriteIds: [1],
      excludedIds: [],
      crossMediaFavoriteIds: [2],
    });

    expect(result.results.map(({ id }) => id)).toEqual([8, 9]);
  });

  it('marks the response partial when a cross-media seed fails, and keeps the other seeds', async () => {
    provider.findFavoriteCandidates.mockResolvedValue(seed([title(8, 'tv')]));
    provider.findCrossMediaCandidates.mockRejectedValue(
      new Error('discover unavailable'),
    );

    const result = await service.personalize({
      mediaType: 'tv',
      favoriteIds: [1],
      excludedIds: [],
      crossMediaFavoriteIds: [2],
    });

    expect(result.results.map(({ id }) => id)).toEqual([8]);
    expect(result.availability).toBe('partial');
  });

  it('propagates the failure when no seed and no fallback can supply titles', async () => {
    const failure = new Error('discover unavailable');
    provider.findCrossMediaCandidates.mockRejectedValue(failure);
    provider.findRecommendationPool.mockRejectedValue(failure);

    await expect(
      service.personalize({
        mediaType: 'movie',
        favoriteIds: [],
        excludedIds: [],
        crossMediaFavoriteIds: [2],
      }),
    ).rejects.toBe(failure);
  });
});
