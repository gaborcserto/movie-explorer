import type { RecommendationTitle } from '@movie-explorer/contracts';

/** At most this many returned titles may be led by one Favorite, so one seed cannot fill the list. */
export const MAX_TITLES_PER_SEED = 4;
/** The first visible cards, where the interest-diversity adjustment applies. */
export const DIVERSITY_WINDOW = 5;
/** Score reduction per earlier pick in the window that represents the same interest. */
// Chosen on the captured benchmark: 0.04 cost top-five relevance with no coverage gain.
export const DIVERSITY_PENALTY = 0.02;
// Diversity may reorder only titles scoring at least this share of the best remaining one.
const DIVERSITY_FLOOR = 0.85;
// Two titles sharing at least half of their genres are treated as one interest.
const SIMILAR_GENRE_OVERLAP = 0.5;

export interface SelectionOptions {
  maxPerSeed: number;
  window: number;
  penalty: number;
  floor: number;
  similarGenreOverlap: number;
}

export const DEFAULT_SELECTION: SelectionOptions = {
  maxPerSeed: MAX_TITLES_PER_SEED,
  window: DIVERSITY_WINDOW,
  penalty: DIVERSITY_PENALTY,
  floor: DIVERSITY_FLOOR,
  similarGenreOverlap: SIMILAR_GENRE_OVERLAP,
};

export interface RankedCandidate {
  title: RecommendationTitle;
  score: number;
  /** Best list position across the seeds; used only for deterministic ties. */
  rank: number;
  /** Index of the Favorite that matches this title most strongly. */
  primarySeed: number;
  genreIds: readonly number[];
}

function compareByScore(a: RankedCandidate, b: RankedCandidate): number {
  return b.score - a.score || a.rank - b.rank || a.title.id - b.title.id;
}

/**
 * Greedy selection. Inside the first visible window each pick is discounted for every
 * earlier pick that represents the same interest: the same Favorite, or mostly the same
 * genres. Strong single-interest runs keep their place without a fixed quota. Titles
 * beyond the per-seed cap are deferred and only fill slots that would otherwise stay
 * empty, so the result count is kept when candidates allow.
 */
export function selectCandidates(
  candidates: RankedCandidate[],
  limit: number,
  options: SelectionOptions = DEFAULT_SELECTION,
): RecommendationTitle[] {
  const remaining = [...candidates].sort(compareByScore);
  const selected: RankedCandidate[] = [];
  const deferred: RankedCandidate[] = [];
  const perSeed = new Map<number, number>();

  while (remaining.length && selected.length < limit) {
    const window = selected.length < options.window ? selected : [];
    const index = bestIndex(remaining, window, options);
    const [candidate] = remaining.splice(index, 1);
    const used = perSeed.get(candidate.primarySeed) ?? 0;

    if (used < options.maxPerSeed) {
      perSeed.set(candidate.primarySeed, used + 1);
      selected.push(candidate);
    } else {
      deferred.push(candidate);
    }
  }

  return [...selected, ...deferred].slice(0, limit).map((item) => item.title);
}

function bestIndex(
  remaining: RankedCandidate[],
  window: RankedCandidate[],
  options: SelectionOptions,
): number {
  const floor = options.floor * remaining[0].score;
  let best = 0;
  let bestValue = Number.NEGATIVE_INFINITY;

  remaining.forEach((candidate, index) => {
    if (candidate.score < floor) {
      return;
    }

    const repeats = window.filter((picked) =>
      representsSameInterest(picked, candidate, options),
    ).length;
    const value = candidate.score - options.penalty * repeats;

    if (value > bestValue) {
      best = index;
      bestValue = value;
    }
  });

  return best;
}

function representsSameInterest(
  a: RankedCandidate,
  b: RankedCandidate,
  options: SelectionOptions,
): boolean {
  return (
    a.primarySeed === b.primarySeed ||
    genreOverlap(a.genreIds, b.genreIds, options.similarGenreOverlap)
  );
}

function genreOverlap(
  a: readonly number[],
  b: readonly number[],
  threshold: number,
): boolean {
  if (!a.length || !b.length) {
    return false;
  }

  const other = new Set(b);
  const shared = a.filter((genre) => other.has(genre)).length;
  const union = new Set([...a, ...b]).size;

  return shared / union >= threshold;
}
