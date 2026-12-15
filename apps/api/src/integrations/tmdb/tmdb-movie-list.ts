import type { Logger } from '@nestjs/common';
import type {
  MovieListResponse,
  MovieQueryParams,
  MovieSortField,
  MovieSortOrder,
} from '@movie-explorer/contracts';

import type { TmdbMovieMapper } from './tmdb-movie.mapper';
import { normalizeGenreFilter, TmdbMovieGenres } from './tmdb-movie-genres';
import {
  hasDiscoverFilters,
  ratingAndRuntimeParams,
  releaseDateParams,
  watchParams,
} from './tmdb-discover-filters';
import { tmdbRecord } from './tmdb-record';
import { searchPage } from './tmdb-search.mapper';
import type { TmdbMovieListItem } from './tmdb.types';
import { invalidResponse, TmdbTransport } from './tmdb.transport';

type MoviePage = ReturnType<typeof searchPage>;

function isPositiveId(value: unknown): boolean {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

// Checks the fields the summary mapper and search filters read.
function isListItem(value: unknown): value is TmdbMovieListItem {
  const movie = tmdbRecord(value);

  return (
    movie !== undefined &&
    isPositiveId(movie.id) &&
    typeof movie.title === 'string' &&
    Boolean(movie.title.trim()) &&
    (movie.poster_path === undefined ||
      movie.poster_path === null ||
      typeof movie.poster_path === 'string') &&
    (movie.release_date === undefined ||
      typeof movie.release_date === 'string') &&
    (movie.genre_ids === undefined ||
      (Array.isArray(movie.genre_ids) &&
        movie.genre_ids.every(isPositiveId))) &&
    (movie.vote_average === undefined ||
      (typeof movie.vote_average === 'number' &&
        Number.isFinite(movie.vote_average)))
  );
}

function matchesSearchFilters(
  movie: TmdbMovieListItem,
  minimumRating: number | undefined,
  genreNamesById: ReadonlyMap<number, string>,
  requestedGenres: ReadonlySet<string>,
): boolean {
  const matchesGenres =
    requestedGenres.size === 0 ||
    (movie.genre_ids !== undefined &&
      movie.genre_ids.some((genreId) => {
        const genreName = genreNamesById.get(genreId);

        return genreName ? requestedGenres.has(genreName) : false;
      }));

  return (
    matchesGenres &&
    (minimumRating === undefined || movie.vote_average >= minimumRating)
  );
}

const sortByContractField = {
  popularity: 'popularity',
  title: 'title',
  releaseDate: 'primary_release_date',
  rating: 'vote_average',
} satisfies Record<MovieSortField, string>;

function tmdbSort(sort?: MovieSortField, sortOrder?: MovieSortOrder): string {
  const field = sort ? sortByContractField[sort] : 'popularity';
  const direction = sortOrder ?? (sort === 'title' ? 'asc' : 'desc');

  return `${field}.${direction}`;
}

/** Movie listing: popular, discover filters, and search with local filters. */
export class TmdbMovieList {
  private readonly genres: TmdbMovieGenres;

  constructor(
    private readonly transport: TmdbTransport,
    private readonly mapper: TmdbMovieMapper,
    private readonly logger: Pick<Logger, 'warn'>,
    language: string,
  ) {
    this.genres = new TmdbMovieGenres(transport, language);
  }

  async find(query: MovieQueryParams): Promise<MovieListResponse> {
    const response = await this.fetchPage(query, Number(query.page ?? 1));
    const results = response.results;

    if (!results.every(isListItem)) {
      // Reject the page consistently rather than publish corrupt domain entries.
      throw invalidResponse(this.logger, 'movie-list');
    }

    const genres = await this.genres.list();
    const requestedGenres = new Set(normalizeGenreFilter(query.genre));
    const filterGenres = query.genre?.length
      ? await this.genres.list('en-US')
      : genres;
    const genreNamesById = new Map(
      filterGenres.map((genre) => [genre.id, genre.name.toLowerCase()]),
    );
    let movies: MovieListResponse['movies'];

    try {
      movies = results
        .filter(
          (movie) =>
            !query.search ||
            matchesSearchFilters(
              movie,
              query.minimumRating,
              genreNamesById,
              requestedGenres,
            ),
        )
        .map((movie) => this.mapper.toMovieSummary(movie, genres));
    } catch {
      throw invalidResponse(this.logger, 'movie-list');
    }

    return {
      movies,
      page: response.page,
      totalPages: response.total_pages,
      totalResults: response.total_results,
    };
  }

  private async fetchPage(
    query: MovieQueryParams,
    page: number,
  ): Promise<MoviePage> {
    if (query.search) {
      return this.request('/search/movie', {
        query: query.search,
        include_adult: 'false',
        page: String(page),
        primary_release_year: query.releaseYear
          ? String(query.releaseYear)
          : undefined,
      });
    }

    if (
      !query.genre &&
      !query.releaseYear &&
      query.minimumRating === undefined &&
      !query.sort &&
      !hasDiscoverFilters(query)
    ) {
      return this.request('/movie/popular', { page: String(page) });
    }

    const genreIds = await this.genres.idsFor(query.genre);

    if (query.genre && genreIds.length === 0) {
      return { page, results: [], total_pages: 0, total_results: 0 };
    }

    const today = new Date().toISOString().slice(0, 10);

    return this.request('/discover/movie', {
      include_adult: 'false',
      include_video: 'false',
      page: String(page),
      ...releaseDateParams(
        'primary_release_date',
        query.releaseYearFrom,
        query.releaseYearTo,
        query.sort === 'releaseDate' ? today : undefined,
      ),
      sort_by: tmdbSort(query.sort, query.sortOrder),
      with_genres: genreIds.join(',') || undefined,
      primary_release_year: query.releaseYear
        ? String(query.releaseYear)
        : undefined,
      'vote_average.gte':
        query.minimumRating !== undefined
          ? String(query.minimumRating)
          : undefined,
      ...ratingAndRuntimeParams(query),
      ...watchParams(query),
    });
  }

  private async request(
    path: string,
    query: Record<string, string | undefined>,
  ): Promise<MoviePage> {
    const body = await this.transport.request({
      path,
      query,
      operation: 'movie-list',
      validateBody: searchPage,
    });

    return searchPage(body);
  }
}
