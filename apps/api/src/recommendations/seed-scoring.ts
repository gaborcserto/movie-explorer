import type { TitleSignals } from './title-ranking';

/**
 * Personalized (homepage) scoring. Title pages keep the scoring in title-ranking.ts.
 * Missing metadata earns no credit: a candidate is never rewarded for what is unknown.
 */
export const SEED_WEIGHTS = {
  genre: 0.15,
  thematic: 0.25,
  collection: 0.15,
  relevance: 0.2,
  quality: 0.1,
  proximity: 0.05,
  era: 0.05,
  popularity: 0.05,
} as const;

export type SeedScoreComponents = Record<keyof typeof SEED_WEIGHTS, number>;

// A genre shared by nearly every candidate says little about one candidate.
const MIN_GENRE_WEIGHT = 0.2;
// Keyword overlap saturates once a seed's most distinctive keywords are matched.
const KEYWORD_SATURATION = 6;

export interface ScoringOptions {
  /** Vote count at which vote certainty reaches one half. */
  voteHalfPoint: number;
}

export const DEFAULT_SCORING: ScoringOptions = { voteHalfPoint: 100 };

/** Per-genre weight from how common the genre is across the candidate set. */
export function genreWeights(
  titles: readonly TitleSignals[],
): ReadonlyMap<number, number> {
  const counts = new Map<number, number>();

  for (const title of titles) {
    for (const genre of new Set(title.genreIds)) {
      counts.set(genre, (counts.get(genre) ?? 0) + 1);
    }
  }

  const total = Math.max(1, titles.length);

  return new Map(
    [...counts].map(([genre, count]) => [
      genre,
      Math.max(MIN_GENRE_WEIGHT, 1 - count / total),
    ]),
  );
}

function genreOverlap(
  source: TitleSignals,
  candidate: TitleSignals,
  weights: ReadonlyMap<number, number>,
): number {
  const sourceGenres = [...new Set(source.genreIds)];
  const candidateGenres = new Set(candidate.genreIds);

  if (!sourceGenres.length || !candidateGenres.size) {
    return 0;
  }

  const weightOf = (genre: number) => weights.get(genre) ?? 1;
  const shared = sourceGenres
    .filter((genre) => candidateGenres.has(genre))
    .reduce((sum, genre) => sum + weightOf(genre), 0);
  const sourceWeight = sourceGenres.reduce(
    (sum, genre) => sum + weightOf(genre),
    0,
  );
  const candidateWeight = [...candidateGenres].reduce(
    (sum, genre) => sum + weightOf(genre),
    0,
  );

  // Normalizing by at least one unit keeps a common genre worth only its small weight.
  return (
    0.7 * (shared / Math.max(1, sourceWeight)) +
    0.3 * (shared / Math.max(1, candidateWeight))
  );
}

function thematicOverlap(
  source: TitleSignals,
  candidate: TitleSignals,
): number {
  const sourceKeywords = source.keywordIds ?? [];
  const candidateKeywords = new Set(candidate.keywordIds);

  if (!sourceKeywords.length || !candidateKeywords.size) {
    return 0;
  }

  const shared = sourceKeywords.filter((id) =>
    candidateKeywords.has(id),
  ).length;

  return Math.min(
    1,
    shared / Math.min(sourceKeywords.length, KEYWORD_SATURATION),
  );
}

function certainty(signals: TitleSignals, voteHalfPoint: number): number {
  const votes = signals.voteCount;

  return votes !== undefined && Number.isFinite(votes) && votes >= 0
    ? votes / (votes + voteHalfPoint)
    : 0;
}

function validRating(signals: TitleSignals): number | undefined {
  const rating = signals.rating;

  return rating !== undefined &&
    Number.isFinite(rating) &&
    rating > 0 &&
    rating <= 10
    ? rating
    : undefined;
}

function popularityShare(signals: TitleSignals): number {
  const popularity = signals.popularity;

  return popularity !== undefined &&
    Number.isFinite(popularity) &&
    popularity >= 0
    ? popularity / (popularity + 100)
    : 0;
}

/**
 * Weighted components of how well one candidate matches one Favorite seed.
 * `rank` is the candidate's best position in the seed's TMDB lists.
 */
export function scoreSeedMatch(
  source: TitleSignals,
  candidate: TitleSignals,
  rank: number,
  weights: ReadonlyMap<number, number>,
  options: ScoringOptions = DEFAULT_SCORING,
): SeedScoreComponents & { total: number } {
  const rating = validRating(candidate);
  const sourceRating = validRating(source);
  const confidence = certainty(candidate, options.voteHalfPoint);
  const sharedConfidence = Math.min(
    confidence,
    certainty(source, options.voteHalfPoint),
  );
  const sameCollection =
    source.collectionId !== undefined &&
    source.collectionId === candidate.collectionId;
  const yearGap =
    source.year !== undefined && candidate.year !== undefined
      ? Math.abs(source.year - candidate.year)
      : undefined;

  const components: SeedScoreComponents = {
    genre: genreOverlap(source, candidate, weights),
    thematic: thematicOverlap(source, candidate),
    collection: sameCollection ? 1 : 0,
    relevance: 1 / (1 + Math.max(0, rank) / 10),
    quality: rating === undefined ? 0 : confidence * (rating / 10),
    proximity:
      rating === undefined || sourceRating === undefined
        ? 0
        : sharedConfidence *
          Math.max(0, 1 - Math.abs(sourceRating - rating) / 5),
    era: yearGap === undefined ? 0 : 1 / (1 + yearGap / 20),
    popularity: 0.7 * confidence + 0.3 * popularityShare(candidate),
  };
  const total = (
    Object.keys(SEED_WEIGHTS) as (keyof SeedScoreComponents)[]
  ).reduce((sum, key) => sum + SEED_WEIGHTS[key] * components[key], 0);

  return { ...components, total };
}
