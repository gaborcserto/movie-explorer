import type { TitleSignals } from './title-ranking';
import { genreWeights, scoreSeedMatch } from './seed-scoring';

const noWeights = new Map<number, number>();

const seed: TitleSignals = {
  genreIds: [18],
  keywordIds: [1, 2, 3, 4, 5, 6, 7, 8],
  collectionId: 900,
  rating: 7.4,
  voteCount: 8000,
  year: 2015,
  popularity: 60,
};

describe('seed match scoring', () => {
  it('rewards shared distinctive keywords above a shared generic genre alone', () => {
    const genreOnly: TitleSignals = { genreIds: [18], keywordIds: [99] };
    const thematic: TitleSignals = {
      genreIds: [18],
      keywordIds: [1, 2, 3],
    };

    expect(scoreSeedMatch(seed, thematic, 5, noWeights).total).toBeGreaterThan(
      scoreSeedMatch(seed, genreOnly, 0, noWeights).total,
    );
  });

  it('gives no credit for missing metadata instead of a neutral midpoint', () => {
    const unknown = scoreSeedMatch(seed, {}, 9, noWeights);

    expect(unknown.genre).toBe(0);
    expect(unknown.thematic).toBe(0);
    expect(unknown.quality).toBe(0);
    expect(unknown.proximity).toBe(0);
    expect(unknown.era).toBe(0);
    expect(unknown.popularity).toBe(0);
    expect(unknown.total).toBeCloseTo(unknown.relevance * 0.2, 10);
  });

  it('does not reward a title with few votes for a high rating', () => {
    const fewVotes = scoreSeedMatch(
      seed,
      { genreIds: [18], rating: 9.5, voteCount: 3 },
      0,
      noWeights,
    );
    const manyVotes = scoreSeedMatch(
      seed,
      { genreIds: [18], rating: 7.5, voteCount: 5000 },
      0,
      noWeights,
    );

    expect(manyVotes.quality).toBeGreaterThan(fewVotes.quality);
  });

  it('credits a shared TMDB collection as franchise affinity', () => {
    const sameFranchise = scoreSeedMatch(
      seed,
      { genreIds: [18], collectionId: 900 },
      0,
      noWeights,
    );
    const otherFranchise = scoreSeedMatch(
      seed,
      { genreIds: [18], collectionId: 901 },
      0,
      noWeights,
    );

    expect(sameFranchise.collection).toBe(1);
    expect(otherFranchise.collection).toBe(0);
  });

  it('weights a genre by how rarely it appears across candidates', () => {
    const common = Array.from({ length: 9 }, () => ({ genreIds: [18] }));
    const weights = genreWeights([...common, { genreIds: [878] }]);

    expect(weights.get(18)).toBeLessThan(weights.get(878) ?? 1);
    expect(weights.get(18)).toBeGreaterThanOrEqual(0.2);
  });

  it('keeps the weighted total within the 0-1 range', () => {
    const perfect = scoreSeedMatch(seed, seed, 0, noWeights);

    expect(perfect.total).toBeGreaterThan(0);
    expect(perfect.total).toBeLessThanOrEqual(1);
  });
});
