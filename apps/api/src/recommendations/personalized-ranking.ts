import type { RecommendationTitle } from '@movie-explorer/contracts';

import type {
  RecommendationPool,
  SeedCandidatePool,
} from './recommendation-provider';
import {
  DEFAULT_SCORING,
  genreWeights,
  scoreSeedMatch,
  type ScoringOptions,
} from './seed-scoring';
import {
  DEFAULT_SELECTION,
  selectCandidates,
  type RankedCandidate,
  type SelectionOptions,
} from './seed-selection';
import type { TitleSignals } from './title-ranking';

/** Every tunable of the personalized ranking, passed explicitly so benchmarks can vary them. */
export interface RankingOptions {
  resultLimit: number;
  /** Detail lookups are made only for this many strongest preliminary candidates. */
  enrichmentLimit: number;
  /** Bonus per additional supporting seed; the mean keeps large gaps intact. */
  supportBonus: number;
  /** Multiplier on the score of a seed of the other media type. */
  crossMediaWeight: number;
  scoring: ScoringOptions;
  selection: SelectionOptions;
}

export const DEFAULT_RANKING: RankingOptions = {
  resultLimit: 10,
  // Benchmark: 20 raised top-five and top-ten relevance with no weak-result increase.
  enrichmentLimit: 20,
  supportBonus: 0.12,
  crossMediaWeight: 0.85,
  scoring: DEFAULT_SCORING,
  selection: DEFAULT_SELECTION,
};

export interface SeedProfile {
  signals: TitleSignals;
  weight: number;
}

export interface SeedMatch {
  profile: number;
  rank: number;
}

export interface PoolEntry {
  title: RecommendationTitle;
  signals: TitleSignals;
  matches: SeedMatch[];
}

/** Candidates from every loaded seed, keyed by title, with one profile per seed. */
export interface PersonalPool {
  profiles: SeedProfile[];
  entries: Map<number, PoolEntry>;
}

export interface PersonalSeed {
  candidates: SeedCandidatePool;
  crossMedia: boolean;
}

interface CandidateScore {
  score: number;
  rank: number;
  primarySeed: number;
}

export function buildPersonalPool(
  seeds: readonly PersonalSeed[],
  isEligible: (title: RecommendationTitle) => boolean,
  options: RankingOptions = DEFAULT_RANKING,
): PersonalPool {
  const pool: PersonalPool = { profiles: [], entries: new Map() };

  for (const seed of seeds) {
    const weight = seed.crossMedia ? options.crossMediaWeight : 1;
    addSeed(pool, seed.candidates, weight, isEligible);
  }

  return pool;
}

function addSeed(
  pool: PersonalPool,
  seed: SeedCandidatePool,
  weight: number,
  isEligible: (title: RecommendationTitle) => boolean,
): void {
  const profile = pool.profiles.length;
  pool.profiles.push({ signals: seed.sourceSignals ?? {}, weight });

  for (const title of seed.results) {
    if (!isEligible(title)) {
      continue;
    }

    const entry: PoolEntry = pool.entries.get(title.id) ?? {
      title,
      signals: seed.signals?.get(title.id) ?? { rating: title.rating },
      matches: [],
    };
    entry.matches.push({ profile, rank: seed.ranks.get(title.id) ?? 0 });
    pool.entries.set(title.id, entry);
  }
}

/** Weights are computed once from the pre-enrichment signals, then reused for every score. */
export function personalWeights(
  pool: PersonalPool,
): ReadonlyMap<number, number> {
  return genreWeights([
    ...[...pool.entries.values()].map((entry) => entry.signals),
    ...pool.profiles.map((profile) => profile.signals),
  ]);
}

function scoreEntry(
  entry: PoolEntry,
  pool: PersonalPool,
  weights: ReadonlyMap<number, number>,
  options: RankingOptions,
): CandidateScore {
  const scored = entry.matches.map((match) => {
    const profile = pool.profiles[match.profile];

    return {
      profile: match.profile,
      rank: match.rank,
      score:
        profile.weight *
        scoreSeedMatch(
          profile.signals,
          entry.signals,
          match.rank,
          weights,
          options.scoring,
        ).total,
    };
  });
  const mean =
    scored.reduce((sum, match) => sum + match.score, 0) / scored.length;
  const best = scored.reduce((top, match) =>
    match.score > top.score ? match : top,
  );

  return {
    score: mean + options.supportBonus * (scored.length - 1),
    rank: Math.min(...scored.map((match) => match.rank)),
    primarySeed: best.profile,
  };
}

/** Titles most worth enriching: the strongest preliminary candidates, deterministic on ties. */
export function enrichmentTargets(
  pool: PersonalPool,
  weights: ReadonlyMap<number, number>,
  options: RankingOptions,
): PoolEntry[] {
  return [...pool.entries.values()]
    .map((entry) => ({
      entry,
      score: scoreEntry(entry, pool, weights, options).score,
    }))
    .sort((a, b) => b.score - a.score || a.entry.title.id - b.entry.title.id)
    .slice(0, options.enrichmentLimit)
    .map(({ entry }) => entry);
}

/** Selects the personalized titles, in order, from the scored pool. */
export function rankFavorites(
  pool: PersonalPool,
  weights: ReadonlyMap<number, number>,
  options: RankingOptions,
): RecommendationTitle[] {
  const finalists: RankedCandidate[] = [...pool.entries.values()].map(
    (entry) => ({
      title: entry.title,
      genreIds: entry.signals.genreIds ?? [],
      ...scoreEntry(entry, pool, weights, options),
    }),
  );

  return selectCandidates(finalists, options.resultLimit, options.selection);
}

/** Ranks Popular titles by weighted mean match to the seed profiles. Nothing is enriched here. */
export function rankPopularFallback(
  popular: RecommendationPool,
  isEligible: (title: RecommendationTitle) => boolean,
  taken: ReadonlySet<number>,
  pool: PersonalPool,
  weights: ReadonlyMap<number, number>,
  options: RankingOptions,
): RecommendationTitle[] {
  const profiles: readonly SeedProfile[] = pool.profiles.length
    ? pool.profiles
    : [{ signals: {}, weight: 1 }];
  const seen = new Set(taken);

  return popular.results
    .flatMap((title, rank) => {
      if (!isEligible(title) || seen.has(title.id)) {
        return [];
      }

      seen.add(title.id);
      const signals = popular.signals?.get(title.id) ?? {
        rating: title.rating,
      };
      const score =
        profiles.reduce(
          (sum, profile) =>
            sum +
            profile.weight *
              scoreSeedMatch(
                profile.signals,
                signals,
                rank,
                weights,
                options.scoring,
              ).total,
          0,
        ) / profiles.length;

      return [{ title, rank, score }];
    })
    .sort(
      (a, b) => b.score - a.score || a.rank - b.rank || a.title.id - b.title.id,
    )
    .map(({ title }) => title);
}
