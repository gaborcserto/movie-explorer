import { BadGatewayException, type Logger } from '@nestjs/common';
import type {
  PersonDetails,
  PersonListResponse,
} from '@movie-explorer/contracts';

import {
  isTmdbPersonMovieCredits,
  isTmdbPersonProfile,
  TmdbPersonMapper,
} from './tmdb-person.mapper';
import { requireTmdbRecord, tmdbRecord } from './tmdb-record';
import { mapPeople, searchPage } from './tmdb-search.mapper';
import {
  invalidResponse,
  logInvalidResponse,
  TmdbTransport,
} from './tmdb.transport';

/** Movie-only people endpoints: listing, profile, and movie filmography. */
export class TmdbPeople {
  private readonly mapper: TmdbPersonMapper;

  constructor(
    private readonly transport: TmdbTransport,
    private readonly imageBaseUrl: string,
    private readonly logger: Pick<Logger, 'warn'>,
  ) {
    this.mapper = new TmdbPersonMapper(imageBaseUrl);
  }

  async findPeople(query: string, page: number): Promise<PersonListResponse> {
    const search = query.trim();
    const response = await this.transport.request({
      path: search ? '/search/person' : '/person/popular',
      operation: 'people-list',
      query: {
        ...(search && { query: search }),
        include_adult: 'false',
        page: String(page),
      },
      validateBody: searchPage,
    });

    return mapPeople(response, this.imageBaseUrl);
  }

  async findPerson(id: number): Promise<PersonDetails | undefined> {
    const person = await this.transport.requestDetail(
      `/person/${id}`,
      'person-detail',
      { append_to_response: 'movie_credits,images' },
    );

    if (person === undefined) {
      return undefined;
    }

    const record = tmdbRecord(person);

    if (!isTmdbPersonProfile(record) || record.id !== id) {
      throw invalidResponse(
        this.logger,
        'person-detail',
        'Person provider response was invalid',
      );
    }

    const mapped: PersonDetails = {
      ...this.mapper.toPersonProfile(record),
      filmography: [],
    };

    try {
      mapped.filmography = this.mapFilmography(id, record.movie_credits);
      mapped.filmographyAvailability = { status: 'available' };
    } catch {
      logInvalidResponse(this.logger, 'person-filmography');
      mapped.filmographyAvailability = { status: 'unavailable' };
    }

    return mapped;
  }

  async findFilmography(id: number) {
    const value = await this.transport.request({
      path: `/person/${id}/movie_credits`,
      operation: 'person-detail',
      allowNotFound: true,
      validateBody: requireTmdbRecord,
    });

    try {
      return { filmography: this.mapFilmography(id, value) };
    } catch {
      throw invalidResponse(
        this.logger,
        'person-filmography',
        'Filmography response was invalid',
      );
    }
  }

  private mapFilmography(id: number, value: unknown) {
    if (
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      !isTmdbPersonMovieCredits(value)
    ) {
      throw new BadGatewayException('Filmography response was invalid');
    }

    return this.mapper.toFilmography(value);
  }
}
