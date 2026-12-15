import type {
  SeriesGenre,
  WatchMonetizationType,
} from '@movie-explorer/contracts';

import { genresFilter } from '../../data';
import type { RangeBounds } from '../rangeControl';
import { sortParams, sortOrderParams } from '../../util/apiUtils';

export const seriesGenres = [
  'action & adventure',
  'animation',
  'comedy',
  'crime',
  'documentary',
  'drama',
  'family',
  'kids',
  'mystery',
  'news',
  'reality',
  'sci-fi & fantasy',
  'soap',
  'talk',
  'war & politics',
  'western',
] satisfies SeriesGenre[];

export const ratingOptions = Array.from({ length: 20 }, (_, index) =>
  String((index + 1) / 2)
);

export const isSeriesGenre = (
  genre: string
): genre is (typeof seriesGenres)[number] =>
  seriesGenres.some((item) => item === genre);

export const watchMonetizationTypes = [
  'flatrate',
  'free',
  'ads',
  'rent',
  'buy',
] as const satisfies readonly WatchMonetizationType[];

export const RUNTIME_MINIMUM = 1;
export const RUNTIME_MAXIMUM = 1000;
export const MAX_PROVIDER_SELECTIONS = 20;

/** Every URL parameter the Filters & Sort state can write, for bulk clearing. */
export const FILTER_PARAM_KEYS = [
  'filter',
  'seriesGenre',
  'year',
  'yearFrom',
  'yearTo',
  'rating',
  'ratingMax',
  'runtimeMin',
  'runtimeMax',
  'providers',
  'providerRegion',
  'services',
  'availability',
  'sorting',
  'order',
] as const;

const FIRST_RELEASE_YEAR = 1870;
const UPCOMING_YEARS = 10;

// Whole years from 1870 through ten years after the current year. The outer
// positions mean "no bound", so the scale never excludes a title by itself.
export function releaseYearBounds(): RangeBounds {
  return {
    min: FIRST_RELEASE_YEAR,
    max: new Date().getFullYear() + UPCOMING_YEARS,
    step: 1,
  };
}

export const validYear = (value: string) =>
  /^\d{4}$/.test(value) && Number(value) >= 1870 && Number(value) <= 9999;

const validRuntime = (value: string) =>
  /^\d+$/.test(value) &&
  Number(value) >= RUNTIME_MINIMUM &&
  Number(value) <= RUNTIME_MAXIMUM;

export function readSearchView(params: URLSearchParams) {
  const view = params.get('view');

  return view === 'discover' ||
    view === 'all' ||
    view === 'tv' ||
    view === 'people'
    ? view
    : 'movies';
}

interface Range {
  from: string;
  to: string;
}

// Invalid bounds are dropped; a reversed range is dropped entirely.
function orderedRange(
  from: string,
  to: string,
  isValid: (value: string) => boolean
): Range {
  const validFrom = isValid(from) ? from : '';
  const validTo = isValid(to) ? to : '';

  if (validFrom && validTo && Number(validFrom) > Number(validTo)) {
    return { from: '', to: '' };
  }

  return { from: validFrom, to: validTo };
}

function readYearRange(params: URLSearchParams, isSearch: boolean): Range {
  const year = params.get('year') ?? '';

  // Text search keeps its single-year `year` parameter.
  if (isSearch) {
    const singleYear = validYear(year) ? year : '';

    return { from: singleYear, to: singleYear };
  }

  // `year` predates the range and still means one whole year when present.
  return orderedRange(
    params.get('yearFrom') ?? year,
    params.get('yearTo') ?? year,
    validYear
  );
}

function readRatingRange(params: URLSearchParams, isSearch: boolean): Range {
  const minimum = params.get('rating') ?? '';
  const validMinimum = ratingOptions.includes(minimum) ? minimum : '';

  if (isSearch) {
    return { from: validMinimum, to: '' };
  }

  const maximum = params.get('ratingMax') ?? '';

  return orderedRange(validMinimum, maximum, (value) =>
    ratingOptions.includes(value)
  );
}

function readRuntimeRange(params: URLSearchParams): Range {
  return orderedRange(
    params.get('runtimeMin') ?? '',
    params.get('runtimeMax') ?? '',
    validRuntime
  );
}

function readProviders(params: URLSearchParams) {
  const ids = params
    .getAll('providers')
    .flatMap((value) => value.split(','))
    .map((token) => token.trim())
    .filter((token) => /^\d+$/.test(token) && Number(token) > 0)
    .map(Number);

  return Array.from(new Set(ids))
    .sort((first, second) => first - second)
    .slice(0, MAX_PROVIDER_SELECTIONS);
}

// Provider IDs belong to one streaming region; the region is kept with them.
function readProviderRegion(params: URLSearchParams) {
  const region = params.get('providerRegion') ?? '';

  return /^[A-Z]{2}$/.test(region) ? region : '';
}

export const isWatchMonetizationType = (
  token: string
): token is WatchMonetizationType =>
  watchMonetizationTypes.some((type) => type === token);

/** Canonical availability types from comma-separated tokens; unknown tokens drop. */
export function availabilityFromTokens(tokens: readonly string[]) {
  const requested = new Set(tokens.map((token) => token.trim()));

  return watchMonetizationTypes.filter((type) => requested.has(type));
}

function readAvailability(params: URLSearchParams) {
  return availabilityFromTokens(
    params.getAll('availability').flatMap((value) => value.split(','))
  );
}

export function readFilters(params: URLSearchParams, isSearch: boolean) {
  const genres = Array.from(
    new Set(
      params
        .getAll('filter')
        .flatMap((value) => value.split(','))
        .map((genre) => genre.trim().toLowerCase())
        .filter((genre) => genresFilter.includes(genre))
    )
  ).sort(
    (first, second) =>
      genresFilter.indexOf(first) - genresFilter.indexOf(second)
  );
  const sorting = sortParams(params.get('sorting')) ?? 'popularity';
  const series = readSearchView(params) === 'tv';
  const years = readYearRange(params, isSearch);
  const ratings = readRatingRange(params, isSearch);
  // Advanced filters are browse-only: TMDB search endpoints accept none of them.
  const advanced = !isSearch;
  const runtime = advanced && !series ? readRuntimeRange(params) : undefined;

  return {
    seriesGenre: Array.from(
      new Set(
        params
          .getAll('seriesGenre')
          .flatMap((value) => value.split(','))
          .map((genre) => genre.trim().toLowerCase())
          .filter(isSeriesGenre)
      )
    ).sort(
      (first, second) =>
        seriesGenres.indexOf(first) - seriesGenres.indexOf(second)
    ),
    filter: genres,
    yearFrom: years.from,
    yearTo: years.to,
    rating: ratings.from,
    ratingMax: ratings.to,
    runtimeMin: runtime?.from ?? '',
    runtimeMax: runtime?.to ?? '',
    providers: advanced ? readProviders(params) : [],
    providerRegion: advanced ? readProviderRegion(params) : '',
    myServices: advanced && params.get('services') === 'mine',
    availability: advanced ? readAvailability(params) : [],
    sorting: isSearch ? 'popularity' : sorting,
    order: isSearch ? 'desc' : sortOrderParams(params.get('order'), sorting),
  };
}

export type FilterValues = ReturnType<typeof readFilters>;

function joined(values: readonly string[] | readonly number[]) {
  return values.join(',');
}

export function writeFilters(
  params: URLSearchParams,
  values: FilterValues,
  isSearch: boolean
) {
  const next = new URLSearchParams(params);
  const omitSorting =
    isSearch || (values.sorting === 'popularity' && values.order === 'desc');
  const yearParams = isSearch
    ? { year: values.yearFrom, yearFrom: '', yearTo: '' }
    : { year: '', yearFrom: values.yearFrom, yearTo: values.yearTo };
  const entries: Record<string, string> = {
    filter: joined(values.filter),
    seriesGenre: joined(values.seriesGenre),
    ...yearParams,
    rating: values.rating,
    ratingMax: isSearch ? '' : values.ratingMax,
    runtimeMin: isSearch ? '' : values.runtimeMin,
    runtimeMax: isSearch ? '' : values.runtimeMax,
    providers: isSearch ? '' : joined(values.providers),
    providerRegion:
      isSearch || !values.providers.length ? '' : values.providerRegion,
    services: !isSearch && values.myServices ? 'mine' : '',
    availability: isSearch ? '' : joined(values.availability),
    sorting: omitSorting ? '' : values.sorting,
    order: omitSorting ? '' : values.order,
  };

  Object.entries(entries).forEach(([key, value]) => {
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
  });

  return next;
}

/** Manual provider picks apply only in the region they were chosen for. */
export function manualProviderIds(
  values: Pick<FilterValues, 'providers' | 'providerRegion'>,
  region: string
) {
  return values.providerRegion === region ? values.providers : [];
}

/** Count shown on the Filters & Sort trigger for committed, applied values. */
export function countActiveFilters(
  values: FilterValues,
  { series, isSearch }: { series: boolean; isSearch: boolean }
) {
  const yearCount = Number(Boolean(values.yearFrom || values.yearTo));

  if (series && isSearch) {
    return yearCount;
  }

  const genreCount = series ? values.seriesGenre.length : values.filter.length;
  const ratingCount = Number(Boolean(values.rating || values.ratingMax));
  const runtimeCount = Number(Boolean(values.runtimeMin || values.runtimeMax));
  const providerCount = values.myServices ? 1 : values.providers.length;
  const sortingCount = Number(!isSearch && values.sorting !== 'popularity');
  const orderCount = Number(
    !isSearch && values.order !== (values.sorting === 'title' ? 'asc' : 'desc')
  );

  return (
    genreCount +
    yearCount +
    ratingCount +
    runtimeCount +
    providerCount +
    values.availability.length +
    sortingCount +
    orderCount
  );
}

export function normalizeFilters(params: URLSearchParams, isSearch: boolean) {
  return writeFilters(params, readFilters(params, isSearch), isSearch);
}

export function normalizeSearchFilters(
  params: URLSearchParams,
  isSearch: boolean
) {
  const next = normalizeFilters(params, isSearch);
  const view = readSearchView(params);

  if (view === 'movies' || (view === 'all' && !isSearch)) {
    next.delete('view');
  } else {
    next.set('view', view);
  }

  return next;
}
