import type { SearchResult } from '@movie-explorer/contracts';

import type { TitleSignals } from '../../recommendations/title-ranking';
import { seriesDate } from './tmdb-series.validation';

// Current relevance, popularity, trending, and rating confidence; the weights sum to one.
const WEIGHTS = {
  popularity: 0.4,
  currentness: 0.25,
  trending: 0.15,
  confidence: 0.2,
} as const;
// Two-year decay lets established recent titles compete with popular older ones.
const RECENCY_DECAY_DAYS = 730;
const MS_PER_DAY = 86400000;
// Live TMDB sorts put Series popularity at roughly 3.4–4.4x Movie popularity, so Series
// values are divided by this factor before scoring. Popularity saturates at the reference.
const TV_POPULARITY_DIVISOR = 4;
const POPULARITY_REFERENCE = 400;
// Vote certainty reaches one half at this many votes.
const VOTE_CERTAINTY_HALF = 500;
// Series with an episode in the past year get partial currentness; airing now gets full.
const RECENT_EPISODE_CREDIT = 0.5;
// A balancing pick may trail the best remaining title by at most 15%.
const BALANCE_FLOOR = 0.85;

/** Upstream facts used for current relevance; every field is optional and may be absent. */
export interface StreamingContext {
  now: number;
  /** Series airing now or within the next week (TMDB on-the-air list). */
  onTheAir: ReadonlySet<string>;
  /** Series with an episode in the past year. Common among active shows, so a weaker signal. */
  recentEpisodes: ReadonlySet<string>;
  /** Position in the weekly trending list, keyed by mediaType:id. */
  trendingRank: ReadonlyMap<string, number>;
  /** Vote and rating metadata, keyed by mediaType:id. */
  signals: ReadonlyMap<string, TitleSignals>;
  /** Trending list length; sets the slope of the trending credit. */
  trendingSlots: number;
}

type ScoredResult = { item: SearchResult; score: number };

/**
 * Ranks Movies and Series separately, then merges them. Popularity is scaled per media
 * type, because TMDB values are not comparable across types. The score also rewards
 * current signals (airing, recent episodes, trending) and rating confidence, so a title
 * with a high historical popularity alone ranks lower. Scores stay absolute, so a weak
 * group cannot look strong. The merge alternates media types only when the other type's
 * best title is close in score.
 */
export function rankStreaming(
  items: SearchResult[],
  context: StreamingContext,
): SearchResult[] {
  const unique = uniqueByIdentity(items);
  const movies = rankGroup(
    unique.filter((item) => item.mediaType === 'movie'),
    context,
  );
  const series = rankGroup(
    unique.filter((item) => item.mediaType === 'tv'),
    context,
  );

  return mergeBalanced(movies, series);
}

export function identityKey(item: { mediaType: string; id: number }): string {
  return `${item.mediaType}:${item.id}`;
}

function uniqueByIdentity(items: SearchResult[]): SearchResult[] {
  const unique = new Map<string, SearchResult>();

  for (const item of items) {
    const key = identityKey(item);

    if (!unique.has(key)) {
      unique.set(key, item);
    }
  }

  return [...unique.values()];
}

function popularityScore(item: SearchResult): number {
  const popularity = Number.isFinite(item.popularity)
    ? (item.popularity ?? 0)
    : 0;
  const scaled =
    Math.max(0, popularity) /
    (item.mediaType === 'tv' ? TV_POPULARITY_DIVISOR : 1);

  return Math.min(1, Math.log1p(scaled) / Math.log1p(POPULARITY_REFERENCE));
}

function releaseRecency(item: SearchResult, now: number): number {
  const date = item.mediaType === 'movie' ? item.releaseDate : undefined;
  const timestamp = date && seriesDate(date) ? Date.parse(date) : NaN;
  const age = (now - timestamp) / MS_PER_DAY;

  return Number.isFinite(age) && age >= 0
    ? Math.exp(-age / RECENCY_DECAY_DAYS)
    : 0;
}

/** Movies: recency of release. Series: broadcast activity, weighted by audience evidence. */
function currentness(item: SearchResult, context: StreamingContext): number {
  if (item.mediaType === 'movie') {
    return releaseRecency(item, context.now);
  }

  const key = identityKey(item);
  const activity = context.onTheAir.has(key)
    ? 1
    : context.recentEpisodes.has(key)
      ? RECENT_EPISODE_CREDIT
      : 0;

  return activity * voteEvidence(context.signals.get(key));
}

function trendingCredit(item: SearchResult, context: StreamingContext): number {
  const rank = context.trendingRank.get(identityKey(item));

  return rank === undefined || context.trendingSlots <= 0
    ? 0
    : Math.max(0, 1 - rank / context.trendingSlots);
}

/** Share of audience evidence: 0 when the vote count is unknown. */
function voteEvidence(signals: TitleSignals | undefined): number {
  const votes = signals?.voteCount;

  return votes === undefined ? 0 : votes / (votes + VOTE_CERTAINTY_HALF);
}

/** Vote certainty times rating: a high rating from few votes earns little. */
function ratingConfidence(
  item: SearchResult,
  context: StreamingContext,
): number {
  const rating = context.signals.get(identityKey(item))?.rating;

  return rating === undefined
    ? 0
    : voteEvidence(context.signals.get(identityKey(item))) * (rating / 10);
}

function rankGroup(
  items: SearchResult[],
  context: StreamingContext,
): ScoredResult[] {
  return items
    .map((item) => ({
      item,
      score:
        WEIGHTS.popularity * popularityScore(item) +
        WEIGHTS.currentness * currentness(item, context) +
        WEIGHTS.trending * trendingCredit(item, context) +
        WEIGHTS.confidence * ratingConfidence(item, context),
    }))
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.item.mediaType.localeCompare(b.item.mediaType) ||
        a.item.id - b.item.id,
    );
}

/** Each group keeps its internal order; only the interleaving is decided here. */
function mergeBalanced(
  movies: ScoredResult[],
  series: ScoredResult[],
): SearchResult[] {
  const merged: SearchResult[] = [];
  let movieIndex = 0;
  let seriesIndex = 0;

  while (movieIndex < movies.length || seriesIndex < series.length) {
    const movieHead = movies[movieIndex];
    const seriesHead = series[seriesIndex];
    const pick = nextMediaType(movieHead, seriesHead, movieIndex, seriesIndex);

    if (pick === 'movie') {
      merged.push(movieHead.item);
      movieIndex += 1;
    } else {
      merged.push(seriesHead.item);
      seriesIndex += 1;
    }
  }

  return merged;
}

function nextMediaType(
  movieHead: ScoredResult | undefined,
  seriesHead: ScoredResult | undefined,
  movieCount: number,
  seriesCount: number,
): 'movie' | 'series' {
  if (!movieHead) {
    return 'series';
  }
  if (!seriesHead) {
    return 'movie';
  }

  const best = movieHead.score >= seriesHead.score ? 'movie' : 'series';
  const bestScore = Math.max(movieHead.score, seriesHead.score);
  // The type with fewer picks so far is "behind" and may claim the next slot.
  const behind =
    movieCount === seriesCount
      ? undefined
      : movieCount < seriesCount
        ? 'movie'
        : 'series';

  if (behind && behind !== best) {
    const behindScore = behind === 'movie' ? movieHead.score : seriesHead.score;

    if (behindScore >= BALANCE_FLOOR * bestScore) {
      return behind;
    }
  }

  return best;
}
