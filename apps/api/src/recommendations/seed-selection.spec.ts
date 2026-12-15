import type { RecommendationTitle } from '@movie-explorer/contracts';

import {
  DIVERSITY_PENALTY,
  MAX_TITLES_PER_SEED,
  selectCandidates,
} from './seed-selection';
import type { RankedCandidate } from './seed-selection';

const title = (id: number): RecommendationTitle => ({
  id,
  mediaType: 'movie',
  title: `Title ${id}`,
  posterUrl: '/poster.jpg',
});

function candidate(
  id: number,
  primarySeed: number,
  score: number,
  rank = 0,
): RankedCandidate {
  return { title: title(id), score, rank, primarySeed, genreIds: [] };
}

const ids = (titles: RecommendationTitle[]) => titles.map((item) => item.id);

describe('seed selection', () => {
  it('orders by score and breaks ties by rank, then ID', () => {
    const selected = selectCandidates(
      [
        candidate(3, 0, 0.5, 1),
        candidate(2, 1, 0.5, 0),
        candidate(1, 2, 0.5, 0),
        candidate(4, 0, 0.9, 5),
      ],
      10,
    );

    expect(ids(selected)).toEqual([4, 1, 2, 3]);
  });

  it('limits how many titles one primary seed can lead', () => {
    const dominant = Array.from({ length: 8 }, (_, index) =>
      candidate(index + 1, 0, 0.9 - index * 0.01, index),
    );
    const other = [candidate(100, 1, 0.5, 0), candidate(101, 2, 0.4, 0)];

    const selected = ids(selectCandidates([...dominant, ...other], 10));

    // The cap shapes the leading picks; deferred titles only backfill the count.
    expect(
      selected.slice(0, MAX_TITLES_PER_SEED + 2).filter((id) => id <= 8),
    ).toHaveLength(MAX_TITLES_PER_SEED);
    expect(selected).toContain(100);
    expect(selected).toContain(101);
    expect(selected).toHaveLength(10);
  });

  it('discounts repeated picks from one Favorite inside the visible window', () => {
    const selected = ids(
      selectCandidates(
        [
          candidate(1, 0, 0.8),
          candidate(2, 0, 0.79),
          candidate(3, 0, 0.78),
          candidate(4, 1, 0.79 - DIVERSITY_PENALTY / 2),
        ],
        4,
      ),
    );

    // After 1 is chosen, 2 drops by the full penalty, so the other Favorite title wins.
    expect(selected).toEqual([1, 4, 2, 3]);
    expect(DIVERSITY_PENALTY).toBeGreaterThan(0);
  });

  it('keeps a clearly stronger single-interest run at the top', () => {
    const selected = ids(
      selectCandidates(
        [candidate(1, 0, 0.95), candidate(2, 0, 0.94), candidate(3, 1, 0.5)],
        3,
      ),
    );

    expect(selected).toEqual([1, 2, 3]);
  });

  it('backfills capped candidates when no other seed supplies enough titles', () => {
    const onlySeed = Array.from({ length: 6 }, (_, index) =>
      candidate(index + 1, 0, 0.9 - index * 0.1, index),
    );

    expect(ids(selectCandidates(onlySeed, 10))).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('keeps the result count when candidates exceed the limit', () => {
    const many = Array.from({ length: 20 }, (_, index) =>
      candidate(index + 1, index % 2, 0.9 - index * 0.01, index),
    );

    expect(selectCandidates(many, 10)).toHaveLength(10);
  });

  it('returns no titles for an empty candidate set', () => {
    expect(selectCandidates([], 10)).toEqual([]);
  });
});

describe('interest diversity by genre', () => {
  it('spaces out titles that share most genres even when they come from different Favorites', () => {
    const family = [16, 10751, 35, 12];
    const superhero = [28, 12, 878];
    const selected = ids(
      selectCandidates(
        [
          { ...candidate(1, 0, 0.9), genreIds: superhero },
          { ...candidate(2, 1, 0.89), genreIds: superhero },
          { ...candidate(3, 2, 0.82 + DIVERSITY_PENALTY), genreIds: superhero },
          { ...candidate(4, 2, 0.82), genreIds: family },
        ],
        4,
      ),
    );

    expect(selected.indexOf(4)).toBeLessThan(selected.indexOf(3));
  });
});
