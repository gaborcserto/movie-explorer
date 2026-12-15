import type {
  MovieDetails,
  MovieSection,
  MovieSectionResponse,
  MovieListResponse,
  MovieQueryParams,
  MovieSortField,
  MovieSortOrder,
  MovieSuggestionsResponse,
} from '@movie-explorer/contracts';

import type { URLParams } from '../types';
import {
  availability,
  availabilityMap,
  movieSection,
} from './partialValidation';
import { movieCore, movieList, movieSuggestions } from './movieValidation';
import { ApiRequestError } from './apiErrors';
import request, { apiBaseUrl, requestValid } from './apiTransport';

// Movie details, sections, listing, and the sort parameters the list URL uses.
const moviesUrl = `${apiBaseUrl}/api/v1/movies`;

function parseMovieResponse(body: unknown, id: number): MovieDetails {
  if (!movieCore(body, id)) {
    throw new ApiRequestError('invalid-response');
  }
  // Optional metadata must not turn an otherwise usable movie into an error.
  (['originalTitle', 'status', 'originalLanguage'] as const).forEach((key) => {
    if (typeof body[key] !== 'string') {
      delete body[key];
    }
  });

  (['budget', 'revenue'] as const).forEach((key) => {
    const value = body[key];

    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      delete body[key];
    }
  });
  if (body.sections !== undefined) {
    if (
      !availabilityMap(body.sections, ['credits', 'videos', 'photos']) ||
      (body.sections.posters !== undefined &&
        !availability(body.sections.posters))
    ) {
      throw new ApiRequestError('invalid-response');
    }

    const { sections } = body;
    (['credits', 'videos', 'photos', 'posters'] as const).forEach((section) => {
      if (!sections[section]) {
        return;
      }
      if (
        sections[section].status === 'available' &&
        !movieSection(body, section)
      ) {
        throw new ApiRequestError('invalid-response');
      }
      if (sections[section].status === 'unavailable') {
        if (section === 'credits') {
          body.cast = [];
          body.castMembers = [];
          body.director = undefined;
          body.directors = [];
          body.writers = [];
          body.producers = [];
        } else if (section === 'photos') {
          body.backdrops = [];
          body.photos = [];
        } else {
          body[section] = [];
        }
      }
    });
  }

  if (
    (!body.sections && !movieSection(body, 'credits')) ||
    ['photos', 'posters', 'videos'].some((section) => {
      const present =
        section === 'photos'
          ? body.backdrops !== undefined || body.photos !== undefined
          : body[section as 'posters' | 'videos'] !== undefined;

      const status =
        body.sections?.[section as 'photos' | 'posters' | 'videos'];

      return !status && present && !movieSection(body, section);
    })
  ) {
    throw new ApiRequestError('invalid-response');
  }

  return body;
}

export const getMovie = async (
  id: number,
  signal?: AbortSignal
): Promise<MovieDetails> => {
  const body = await request<unknown>(`${moviesUrl}/${id}`, { signal });

  return parseMovieResponse(body, id);
};

export const getMovieSection = async (
  id: number,
  section: MovieSection,
  signal: AbortSignal
): Promise<MovieSectionResponse> => {
  const body = await requestValid(
    `${moviesUrl}/${id}/${section}`,
    (value): value is MovieSectionResponse => movieSection(value, section),
    { signal }
  );

  if (section === 'photos' && body.backdrops === undefined && body.photos) {
    body.backdrops = body.photos;
  }

  return body;
};

export const sortParams = (
  data: string | undefined | null
): MovieSortField | undefined => {
  switch (data) {
    case null:
    case undefined:
    case '':
    case 'Popularity':
    case 'popularity':
      return 'popularity';
    case 'Relevance':
    case 'relevance':
      return undefined;
    case 'Release Date':
    case 'releaseDate':
      return 'releaseDate';
    case 'Rating':
    case 'rating':
      return 'rating';
    case 'Title':
    case 'title':
      return 'title';
    default:
      return 'popularity';
  }
};

export const defaultSortOrder = (sort: MovieSortField): MovieSortOrder =>
  sort === 'title' ? 'asc' : 'desc';

export function sortOrderParams(
  data: string | undefined | null,
  sort: MovieSortField
): MovieSortOrder;
export function sortOrderParams(
  data: string | undefined | null,
  sort: undefined
): undefined;
export function sortOrderParams(
  data: string | undefined | null,
  sort: MovieSortField | undefined
): MovieSortOrder | undefined;
export function sortOrderParams(
  data: string | undefined | null,
  sort: MovieSortField | undefined
): MovieSortOrder | undefined {
  if (!sort) {
    return undefined;
  }
  if (data === 'asc' || data === 'desc') {
    return data;
  }

  return defaultSortOrder(sort);
}

function integerParam(
  value: string | null | undefined,
  min: number,
  max: number
): number | undefined {
  const number = Number(value);

  return value && Number.isInteger(number) && number >= min && number <= max
    ? number
    : undefined;
}

function ratingParam(value: string | null | undefined): number | undefined {
  const rating = Number(value);

  return value && Number.isFinite(rating) && rating >= 0 && rating <= 10
    ? rating
    : undefined;
}

export const getMovies = async (
  urlParams: URLParams,
  signal?: AbortSignal
): Promise<MovieListResponse> => {
  const sort = urlParams.search ? undefined : sortParams(urlParams.sort);
  const params: MovieQueryParams = {};

  if (sort) {
    params.sort = sort;
    params.sortOrder = sortOrderParams(urlParams.sortOrder, sort);
  }

  if (urlParams.search) {
    params.search = urlParams.search;
  }

  if (urlParams.genres) {
    params.genre = urlParams.genres;
  }

  const releaseYear = integerParam(urlParams.releaseYear, 1870, 9999);

  if (releaseYear !== undefined) {
    params.releaseYear = releaseYear;
  }

  const releaseYearFrom = integerParam(urlParams.releaseYearFrom, 1870, 9999);
  const releaseYearTo = integerParam(urlParams.releaseYearTo, 1870, 9999);
  const runtimeMin = integerParam(urlParams.runtimeMin, 1, 1000);
  const runtimeMax = integerParam(urlParams.runtimeMax, 1, 1000);

  params.releaseYearFrom = releaseYearFrom;
  params.releaseYearTo = releaseYearTo;
  params.runtimeMin = runtimeMin;
  params.runtimeMax = runtimeMax;
  params.minimumRating = ratingParam(urlParams.minimumRating);
  params.maximumRating = ratingParam(urlParams.maximumRating);

  if (urlParams.providers?.length && urlParams.watchRegion) {
    params.providers = urlParams.providers;
    params.watchRegion = urlParams.watchRegion;
  }

  if (urlParams.monetization?.length && urlParams.watchRegion) {
    params.monetization = urlParams.monetization;
    params.watchRegion = urlParams.watchRegion;
  }

  if (urlParams.page && urlParams.page > 1) {
    params.page = urlParams.page;
  }

  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined) {
      return;
    }

    if (key === 'genre' && Array.isArray(value)) {
      value.forEach((genre) => query.append(key, genre));

      return;
    }

    query.set(key, String(value));
  });

  const queryString = query.toString();

  return requestValid(
    queryString ? `${moviesUrl}?${queryString}` : moviesUrl,
    movieList,
    { signal }
  );
};

export const getMovieSuggestions = async (
  query: string,
  signal?: AbortSignal
): Promise<MovieSuggestionsResponse> => {
  const params = new URLSearchParams({ query, limit: '6' });

  return requestValid(
    `${moviesUrl}/suggestions?${params.toString()}`,
    movieSuggestions,
    { signal }
  );
};
