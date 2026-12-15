import { Injectable, Logger } from '@nestjs/common';
import type {
  MovieDetails,
  RelatedTitleKind,
  MovieSection,
  MovieSectionResponse,
  SectionAvailability,
  MovieListResponse,
  MovieQueryParams,
  MovieSuggestionsResponse,
  RatingResult,
} from '@movie-explorer/contracts';

import { requireTmdbRecord, tmdbRecord } from './tmdb-record';
import { TmdbRelatedTitles } from './tmdb-related-titles';
import { TmdbCollections } from './tmdb-collection';
import { TmdbExternalIds } from './tmdb-external-ids';
import { normalizeTmdbRating } from './tmdb-ratings';
import type { MovieProvider } from '../../movies/movie-provider';
import { getTmdbConfig, TmdbConfig } from './tmdb.config';
import { TmdbMovieMapper } from './tmdb-movie.mapper';
import { TmdbMovieList } from './tmdb-movie-list';
import { mapMovieSection } from './tmdb-movie-section.mapper';
import { TmdbPeople } from './tmdb-people';
import {
  invalidResponse,
  logInvalidResponse,
  mediaLanguageQuery,
  TmdbTransport,
} from './tmdb.transport';
import { searchPage, searchRecord, searchText } from './tmdb-search.mapper';
import type { TmdbMovieDetails } from './tmdb.types';
import { mapWatchProviders } from './tmdb-watch-providers.mapper';

function isMovieDetails(value: unknown, id: number): value is TmdbMovieDetails {
  const movie = tmdbRecord(value);

  return (
    movie !== undefined &&
    movie.id === id &&
    typeof movie.title === 'string' &&
    Boolean(movie.title.trim()) &&
    typeof movie.overview === 'string' &&
    Array.isArray(movie.genres) &&
    movie.genres.every((value: unknown) => {
      const genre = tmdbRecord(value);

      return (
        genre !== undefined &&
        Number.isSafeInteger(genre.id) &&
        typeof genre.name === 'string'
      );
    })
  );
}

@Injectable()
export class TmdbMovieProvider implements MovieProvider {
  private readonly logger = new Logger(TmdbMovieProvider.name);
  private readonly config: TmdbConfig;
  private readonly mapper: TmdbMovieMapper;
  private readonly transport: TmdbTransport;
  private readonly collections: TmdbCollections;
  private readonly related: TmdbRelatedTitles;
  private readonly list: TmdbMovieList;
  private readonly people: TmdbPeople;

  constructor(
    config: TmdbConfig = getTmdbConfig(),
    private readonly externalIds?: TmdbExternalIds,
  ) {
    this.config = config;
    this.mapper = new TmdbMovieMapper(config.imageBaseUrl);
    this.transport = new TmdbTransport(config, this.logger);
    this.collections = new TmdbCollections(this.transport, config.imageBaseUrl);
    this.related = new TmdbRelatedTitles(this.transport, config.imageBaseUrl);
    this.list = new TmdbMovieList(
      this.transport,
      this.mapper,
      this.logger,
      config.language,
    );
    this.people = new TmdbPeople(
      this.transport,
      config.imageBaseUrl,
      this.logger,
    );
  }

  findRelated(id: number, kind: RelatedTitleKind) {
    return this.related.find('movie', id, kind);
  }

  findCollection(id: number) {
    return this.collections.find(id);
  }

  findAll(query: MovieQueryParams): Promise<MovieListResponse> {
    return this.list.find(query);
  }

  findPeople(query: string, page: number) {
    return this.people.findPeople(query, page);
  }

  findPerson(id: number) {
    return this.people.findPerson(id);
  }

  findFilmography(id: number) {
    return this.people.findFilmography(id);
  }

  public async findSuggestions(
    query: string,
    limit: number,
  ): Promise<MovieSuggestionsResponse> {
    const response = await this.transport.request({
      path: '/search/movie',
      operation: 'movie-suggestions',
      query: { query: query.trim(), include_adult: 'false', page: '1' },
      validateBody: searchPage,
    });

    const suggestions = searchPage(response).results.flatMap((value) => {
      const movie = searchRecord(value);
      const title = searchText(movie?.title);

      if (
        !movie ||
        !title ||
        (movie.media_type && movie.media_type !== 'movie')
      ) {
        return [];
      }

      return [
        this.mapper.toMovieSuggestion({
          id: Number(movie.id),
          title,
          release_date: searchText(movie.release_date),
          poster_path: searchText(movie.poster_path)?.startsWith('/')
            ? (searchText(movie.poster_path) ?? null)
            : null,
        }),
      ];
    });

    return {
      suggestions: [
        ...new Map(suggestions.map((movie) => [movie.id, movie])).values(),
      ].slice(0, limit),
    };
  }

  public async findOne(id: number): Promise<MovieDetails | undefined> {
    const movie = await this.transport.requestDetail(
      `/movie/${id}`,
      'movie-detail',
      {
        append_to_response: 'credits,images,videos,keywords',
        ...mediaLanguageQuery(this.config.language),
      },
    );

    if (movie === undefined) {
      return undefined;
    }

    if (!isMovieDetails(movie, id)) {
      throw invalidResponse(this.logger, 'movie-detail');
    }

    if ('imdb_id' in movie) {
      this.externalIds?.remember('movie', id, movie.imdb_id);
    }

    if ('belongs_to_collection' in movie) {
      this.collections.remember(id, movie.belongs_to_collection);
    }
    this.related.remember('movie', id, movie);

    let details: MovieDetails;

    try {
      details = this.mapper.toMovieDetails({
        ...movie,
        credits: undefined,
        images: undefined,
        videos: undefined,
      });
    } catch {
      throw invalidResponse(this.logger, 'movie-detail');
    }

    const sections: Record<MovieSection, SectionAvailability> = {
      credits: { status: 'unavailable' },
      photos: { status: 'unavailable' },
      posters: { status: 'unavailable' },
      videos: { status: 'unavailable' },
    };

    for (const section of ['credits', 'videos', 'photos', 'posters'] as const) {
      try {
        Object.assign(
          details,
          mapMovieSection(
            section,
            section === 'photos' || section === 'posters'
              ? movie.images
              : movie[section],
            this.mapper,
          ),
        );
        sections[section] = { status: 'available' };
      } catch {
        logInvalidResponse(this.logger, `movie-${section}`);
        sections[section] = { status: 'unavailable' };
      }
    }

    return { ...details, sections };
  }

  public async findRatings(id: number): Promise<RatingResult | undefined> {
    const movie = await this.transport.request({
      path: `/movie/${id}`,
      operation: 'movie-ratings',
      allowNotFound: true,
      validateBody: (value) => {
        const row = tmdbRecord(value);

        if (
          !row ||
          row.id !== id ||
          typeof row.title !== 'string' ||
          !row.title.trim()
        ) {
          throw new Error('Invalid movie identity');
        }
      },
    });

    const row = tmdbRecord(movie);

    if (!row) {
      return undefined;
    }

    if ('imdb_id' in row) {
      this.externalIds?.remember('movie', id, row.imdb_id);
    }

    return normalizeTmdbRating(row.vote_average, row.vote_count);
  }

  public async findWatchProviders(id: number) {
    const body = await this.transport.request({
      path: `/movie/${id}/watch/providers`,
      operation: 'movie-watch-providers',
      allowNotFound: true,
      validateBody: requireTmdbRecord,
    });

    return mapWatchProviders(body, this.config.imageBaseUrl);
  }

  public async findMovieSection(
    id: number,
    section: MovieSection,
  ): Promise<MovieSectionResponse> {
    const source =
      section === 'photos' || section === 'posters' ? 'images' : section;
    const value = await this.transport.request({
      path: `/movie/${id}/${source}`,
      operation: 'movie-detail',
      query:
        source === 'images' || section === 'videos'
          ? mediaLanguageQuery(this.config.language)
          : {},
      allowNotFound: true,
      validateBody: requireTmdbRecord,
    });

    try {
      return mapMovieSection(section, value, this.mapper);
    } catch {
      throw invalidResponse(
        this.logger,
        `movie-${section}`,
        'Movie section response was invalid',
      );
    }
  }
}
