import type { WatchMonetizationType } from '@movie-explorer/contracts';

type DiscoverParams = Record<string, string | undefined>;

export interface DiscoverFilterInput {
  releaseYearFrom?: number;
  releaseYearTo?: number;
  maximumRating?: number;
  runtimeMin?: number;
  runtimeMax?: number;
  providers?: number[];
  monetization?: WatchMonetizationType[];
  watchRegion?: string;
}

/** True when a request needs TMDB discover (not the popular or search endpoints). */
export function hasDiscoverFilters(query: DiscoverFilterInput): boolean {
  return (
    query.releaseYearFrom !== undefined ||
    query.releaseYearTo !== undefined ||
    query.maximumRating !== undefined ||
    query.runtimeMin !== undefined ||
    query.runtimeMax !== undefined ||
    Boolean(query.providers?.length || query.monetization?.length)
  );
}

/**
 * Inclusive year bounds as TMDB date filters. Years expand to whole years;
 * `upperBound` (an ISO date) further limits the upper end, e.g. release-date sorting.
 */
export function releaseDateParams(
  field: 'primary_release_date' | 'first_air_date',
  fromYear: number | undefined,
  toYear: number | undefined,
  upperBound?: string,
): DiscoverParams {
  const yearEnd = toYear === undefined ? undefined : `${toYear}-12-31`;
  const latest = [yearEnd, upperBound]
    .filter((date): date is string => date !== undefined)
    .sort()[0];

  return {
    [`${field}.gte`]: fromYear === undefined ? undefined : `${fromYear}-01-01`,
    [`${field}.lte`]: latest,
  };
}

/**
 * Runtime bounds in minutes for movie or TV discover. TV requests match episode
 * runtime through the same `with_runtime` parameters.
 */
export function runtimeParams(
  query: Pick<DiscoverFilterInput, 'runtimeMin' | 'runtimeMax'>,
): DiscoverParams {
  return {
    'with_runtime.gte':
      query.runtimeMin === undefined ? undefined : String(query.runtimeMin),
    'with_runtime.lte':
      query.runtimeMax === undefined ? undefined : String(query.runtimeMax),
  };
}

/** Rating and runtime bounds shared by discover requests. */
export function ratingAndRuntimeParams(
  query: Pick<
    DiscoverFilterInput,
    'maximumRating' | 'runtimeMin' | 'runtimeMax'
  >,
): DiscoverParams {
  return {
    'vote_average.lte':
      query.maximumRating === undefined
        ? undefined
        : String(query.maximumRating),
    ...runtimeParams(query),
  };
}

/**
 * Provider and monetization filters use one watch region. Multiple providers
 * or types are OR-joined with pipes; TMDB treats an omitted list as no filter.
 */
export function watchParams(
  query: Pick<
    DiscoverFilterInput,
    'providers' | 'monetization' | 'watchRegion'
  >,
): DiscoverParams {
  const providers = query.providers?.length ? query.providers : undefined;
  const monetization = query.monetization?.length
    ? query.monetization
    : undefined;

  if (!query.watchRegion || (!providers && !monetization)) {
    return {};
  }

  return {
    watch_region: query.watchRegion,
    with_watch_providers: providers?.join('|'),
    with_watch_monetization_types: monetization?.join('|'),
  };
}
