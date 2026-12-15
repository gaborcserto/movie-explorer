import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { RecommendationTitle } from '@movie-explorer/contracts';

import type {
  SeedCandidatePool,
  RecommendationPool,
} from '../recommendation-provider';
import {
  buildPersonalPool,
  DEFAULT_RANKING,
  enrichmentTargets,
  personalWeights,
  rankFavorites,
  rankPopularFallback,
  type PersonalSeed,
  type RankingOptions,
} from '../personalized-ranking';
import {
  chooseKeywords,
  type KeywordEvidence,
  type KeywordPolicy,
} from '../keyword-selection';
import type { TitleSignals } from '../title-ranking';
import { DEFAULT_SELECTION } from '../seed-selection';

/**
 * Deterministic ranking benchmark. Fixtures are captured provider outputs (see
 * benchmark/README.md); judgments are relevance grades written before any variant was
 * evaluated. Only the ranking module runs here, so no network is involved.
 */

const FIXTURES = join(__dirname, 'fixtures');
const JUDGMENTS = join(__dirname, 'judgments');

type Serialized = {
  results: RecommendationTitle[];
  ranks?: [number, number][];
  signals?: [number, TitleSignals][];
  sourceSignals?: TitleSignals;
  availability: 'available' | 'partial';
};

interface Fixture {
  profile: string;
  description: string;
  target: 'movie' | 'tv';
  request: {
    mediaType: 'movie' | 'tv';
    favoriteIds: number[];
    crossMediaFavoriteIds: number[];
    excludedIds: number[];
  };
  same: { id: number; pool: Serialized }[];
  cross: { id: number; pool: Serialized }[];
  keywordEvidence: Record<string, KeywordEvidence[]>;
  discover: Record<string, Serialized>;
  details: Record<string, TitleSignals>;
  popular: Serialized;
}

function load<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

function toPool(pool: Serialized): SeedCandidatePool {
  return {
    results: pool.results,
    ranks: new Map(pool.ranks ?? []),
    signals: new Map(pool.signals ?? []),
    sourceSignals: pool.sourceSignals,
    availability: pool.availability,
  };
}

function profiles(): { fixture: Fixture; judged: Record<string, number> }[] {
  return readdirSync(FIXTURES)
    .filter((file) => file.endsWith('.json'))
    .map((file) => {
      const name = file.replace(/\.json$/, '');
      const judgmentPath = join(JUDGMENTS, `${name}.json`);

      return {
        fixture: load<Fixture>(join(FIXTURES, file)),
        judged: existsSync(judgmentPath)
          ? load<Record<string, number>>(judgmentPath)
          : {},
      };
    })
    .sort((a, b) => a.fixture.profile.localeCompare(b.fixture.profile));
}

export interface Variant {
  name: string;
  ranking: RankingOptions;
  /** How many captured cross-media seeds to use (production: 2). */
  crossSeeds: number;
  keywords: { policy: KeywordPolicy; limit: number } | 'production';
  /** Whether the strongest candidates receive captured detail metadata. */
  enrich: boolean;
}

export const PRODUCTION: Variant = {
  name: 'production',
  ranking: DEFAULT_RANKING,
  crossSeeds: 2,
  keywords: 'production',
  enrich: true,
};

const withRanking = (
  name: string,
  change: Partial<RankingOptions>,
): Variant => ({
  ...PRODUCTION,
  name,
  ranking: { ...DEFAULT_RANKING, ...change },
});

/** Provisional constants varied one at a time against the production baseline. */
export const SWEEP: Variant[] = [
  PRODUCTION,
  { ...PRODUCTION, name: 'same-media only', crossSeeds: 0 },
  withRanking('cross weight 0.6', { crossMediaWeight: 0.6 }),
  withRanking('cross weight 1.0', { crossMediaWeight: 1 }),
  { ...PRODUCTION, name: 'one cross seed', crossSeeds: 1 },
  {
    ...PRODUCTION,
    name: 'keywords specific x3',
    keywords: { policy: 'specific', limit: 3 },
  },
  {
    ...PRODUCTION,
    name: 'keywords specific x2',
    keywords: { policy: 'specific', limit: 2 },
  },
  {
    ...PRODUCTION,
    name: 'keywords specific x5',
    keywords: { policy: 'specific', limit: 5 },
  },
  {
    ...PRODUCTION,
    name: 'keywords TMDB order x2',
    keywords: { policy: 'tmdb-order', limit: 2 },
  },
  {
    ...PRODUCTION,
    name: 'keywords TMDB order x5',
    keywords: { policy: 'tmdb-order', limit: 5 },
  },
  { ...PRODUCTION, name: 'no enrichment', enrich: false },
  withRanking('enrichment limit 5', { enrichmentLimit: 5 }),
  withRanking('enrichment limit 20', { enrichmentLimit: 20 }),
  withRanking('diversity penalty 0', {
    selection: { ...DEFAULT_SELECTION, penalty: 0 },
  }),
  withRanking('diversity penalty 0.02', {
    selection: { ...DEFAULT_SELECTION, penalty: 0.02 },
  }),
  withRanking('diversity penalty 0.08', {
    selection: { ...DEFAULT_SELECTION, penalty: 0.08 },
  }),
  withRanking('diversity floor 0.7', {
    selection: { ...DEFAULT_SELECTION, floor: 0.7 },
  }),
  withRanking('diversity floor 0.95', {
    selection: { ...DEFAULT_SELECTION, floor: 0.95 },
  }),
  withRanking('vote half-point 50', { scoring: { voteHalfPoint: 50 } }),
  withRanking('vote half-point 200', { scoring: { voteHalfPoint: 200 } }),
  withRanking('support bonus 0', { supportBonus: 0 }),
];

/** Runs one variant on one captured profile with the production ranking pipeline. */
export function runVariant(
  fixture: Fixture,
  variant: Variant,
): RecommendationTitle[] {
  const target = fixture.target;
  const seeds: PersonalSeed[] = [
    ...fixture.same.map(({ pool }) => ({
      candidates: toPool(pool),
      crossMedia: false,
    })),
    ...fixture.cross.slice(0, variant.crossSeeds).map(({ id, pool }) => ({
      candidates:
        variant.keywords === 'production'
          ? toPool(pool)
          : toPool(captured(fixture, id, variant.keywords)),
      crossMedia: true,
    })),
  ];

  const eligible = (title: RecommendationTitle) =>
    title.mediaType === target &&
    Boolean(title.posterUrl) &&
    !fixture.request.excludedIds.includes(title.id);
  const pool = buildPersonalPool(seeds, eligible, variant.ranking);
  const weights = personalWeights(pool);

  if (variant.enrich) {
    for (const entry of enrichmentTargets(pool, weights, variant.ranking)) {
      const detail = fixture.details[`${target}:${entry.title.id}`];

      if (detail) {
        entry.signals = detail;
      }
    }
  }

  const results = rankFavorites(pool, weights, variant.ranking);

  if (results.length < variant.ranking.resultLimit) {
    const popular: RecommendationPool = {
      results: fixture.popular.results,
      availability: fixture.popular.availability,
      signals: new Map(fixture.popular.signals ?? []),
    };
    results.push(
      ...rankPopularFallback(
        popular,
        eligible,
        new Set(results.map((title) => title.id)),
        pool,
        weights,
        variant.ranking,
      ).slice(0, variant.ranking.resultLimit - results.length),
    );
  }

  return results;
}

/** Discover pool for a keyword policy, from the keyword probes captured per cross seed. */
function captured(
  fixture: Fixture,
  crossId: number,
  keywords: { policy: KeywordPolicy; limit: number },
): Serialized {
  const evidence = fixture.keywordEvidence[String(crossId)] ?? [];
  const ids = chooseKeywords(evidence, keywords.limit, keywords.policy);
  const key = `${fixture.target}:${ids.join('|')}`;
  const pool =
    fixture.discover[key] ??
    (ids.length === 1
      ? fixture.discover[`${fixture.target}:${ids[0]}`]
      : undefined);

  if (!pool) {
    throw new Error(
      `No captured discover pool for ${fixture.profile} seed ${crossId} keys ${key}`,
    );
  }

  return pool;
}

export interface Metrics {
  top5: number | undefined;
  top10: number | undefined;
  ungraded: number;
  weakInTop10: number;
  seedCoverage: number;
  franchiseShare: number;
  crossShare: number;
  duplicates: number;
}

export function score(
  fixture: Fixture,
  judged: Record<string, number>,
  results: RecommendationTitle[],
): Metrics {
  const grades = results.map((title) => judged[String(title.id)]);

  const graded = (slice: (number | undefined)[]) =>
    slice.filter((grade): grade is number => grade !== undefined);

  const mean = (values: number[]) =>
    values.length
      ? values.reduce((sum, value) => sum + value, 0) / values.length
      : undefined;
  const seedPools = [...fixture.same, ...fixture.cross].map(
    ({ pool }) => new Set(pool.results.map((title) => title.id)),
  );
  const covered = seedPools.filter((ids) =>
    results.some((title) => ids.has(title.id)),
  ).length;
  const collections = results.map(
    (title) => fixture.details[`${fixture.target}:${title.id}`]?.collectionId,
  );
  const franchise = Math.max(
    0,
    ...collections.map((id) =>
      id === undefined ? 0 : collections.filter((other) => other === id).length,
    ),
  );
  const crossOnly = new Set(
    fixture.cross.flatMap(({ pool }) => pool.results.map((title) => title.id)),
  );
  const sameIds = new Set(
    fixture.same.flatMap(({ pool }) => pool.results.map((title) => title.id)),
  );
  const cross = results.filter(
    (title) => crossOnly.has(title.id) && !sameIds.has(title.id),
  ).length;

  return {
    top5: mean(graded(grades.slice(0, 5))),
    top10: mean(graded(grades.slice(0, 10))),
    ungraded: grades.filter((grade) => grade === undefined).length,
    weakInTop10: grades.slice(0, 10).filter((grade) => grade === 0).length,
    seedCoverage: seedPools.length ? covered / seedPools.length : 0,
    franchiseShare: franchise / Math.max(1, results.length),
    crossShare: fixture.cross.length ? cross / Math.max(1, results.length) : 0,
    duplicates: results.length - new Set(results.map((title) => title.id)).size,
  };
}

describe('ranking benchmark fixtures', () => {
  const all = profiles();

  it('captures every representative profile with a relevance grading set', () => {
    expect(all.map(({ fixture }) => fixture.profile)).toEqual(
      expect.arrayContaining([
        'superheroes',
        'family-animation',
        'boxing-sports',
        'crime-series',
        'fantasy-mythology',
        'historical-adventure',
        'mixed-unrelated',
        'single-favorite',
        'movie-only',
        'series-only',
        'cross-movie-from-series',
        'cross-series-from-movie',
        'niche',
        'upcoming',
        'empty-library',
        'large-collection',
      ]),
    );
  });

  it.each(all.map((item) => [item.fixture.profile, item] as const))(
    'produces deterministic, duplicate-free top ten for %s',
    (_name, { fixture }) => {
      const first = runVariant(fixture, PRODUCTION);
      const again = runVariant(fixture, PRODUCTION);
      const reversed = runVariant(
        { ...fixture, same: [...fixture.same].reverse() },
        PRODUCTION,
      );

      expect(again).toEqual(first);
      expect(first.length).toBeLessThanOrEqual(10);
      expect(new Set(first.map((title) => title.id)).size).toBe(first.length);
      expect(new Set(reversed.map((title) => title.id)).size).toBe(
        reversed.length,
      );
    },
  );
});

describe('sensitivity report', () => {
  const reportPath = process.env.BENCHMARK_REPORT;

  (reportPath ? it : it.skip)(
    'writes per-variant metrics to BENCHMARK_REPORT',
    () => {
      const graded = profiles().filter(
        ({ fixture, judged }) =>
          Object.keys(judged).length > 0 && fixture.profile !== 'empty-library',
      );
      const rows = SWEEP.map((variant) => {
        const perProfile = graded.map(({ fixture, judged }) => ({
          profile: fixture.profile,
          ...score(fixture, judged, runVariant(fixture, variant)),
        }));

        const average = (values: number[]) =>
          values.reduce((sum, value) => sum + value, 0) / values.length;

        const defined = (values: (number | undefined)[]) =>
          values.filter((value): value is number => value !== undefined);

        return {
          variant: variant.name,
          top5: average(defined(perProfile.map((row) => row.top5))),
          top10: average(defined(perProfile.map((row) => row.top10))),
          weakInTop10: average(perProfile.map((row) => row.weakInTop10)),
          ungradedTop10: perProfile.reduce((sum, row) => sum + row.ungraded, 0),
          seedCoverage: average(perProfile.map((row) => row.seedCoverage)),
          franchiseShare: average(perProfile.map((row) => row.franchiseShare)),
          crossShare: average(perProfile.map((row) => row.crossShare)),
          duplicates: perProfile.reduce((sum, row) => sum + row.duplicates, 0),
          profiles: perProfile.map((row) => ({
            profile: row.profile,
            top5: row.top5,
            top10: row.top10,
          })),
        };
      });

      writeFileSync(reportPath as string, JSON.stringify(rows, null, 2));
    },
  );
});

describe('ranking variants on captured fixtures', () => {
  const all = profiles();

  it('reports production metrics for every graded profile', () => {
    const rows = all
      .filter(
        ({ fixture, judged }) =>
          Object.keys(judged).length > 0 && fixture.profile !== 'empty-library',
      )
      .map(({ fixture, judged }) => ({
        profile: fixture.profile,
        ...score(fixture, judged, runVariant(fixture, PRODUCTION)),
      }));

    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.duplicates).toBe(0);
    }
  });
});
