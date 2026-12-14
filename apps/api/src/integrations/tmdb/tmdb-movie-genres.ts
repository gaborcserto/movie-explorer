import { contentLanguage } from '../../localization';
import { tmdbRecord } from './tmdb-record';
import type { TmdbGenre, TmdbGenreListResponse } from './tmdb.types';
import type { TmdbTransport } from './tmdb.transport';

const GENRE_CACHE_TTL_MS = 60 * 60 * 1000;

function validateGenres(body: unknown): void {
  const record = tmdbRecord(body);

  if (
    !record ||
    !Array.isArray(record.genres) ||
    !record.genres.every((genre: unknown) => {
      const value = tmdbRecord(genre);

      return (
        value &&
        Number.isSafeInteger(value.id) &&
        typeof value.name === 'string'
      );
    })
  ) {
    throw new Error('Invalid TMDB genre list');
  }
}

export function normalizeGenreFilter(genre?: string | string[]): string[] {
  if (!genre || !genre.length) {
    return [];
  }

  const genres = typeof genre === 'string' ? [genre] : genre;

  return genres.map((genre) => genre.toLowerCase());
}

/** Per-language movie genre lists, cached for an hour with in-flight dedupe. */
export class TmdbMovieGenres {
  private readonly cache = new Map<
    string,
    { genres: TmdbGenre[]; expiresAt: number }
  >();
  private readonly requests = new Map<string, Promise<TmdbGenre[]>>();

  constructor(
    private readonly transport: TmdbTransport,
    private readonly language: string,
  ) {}

  async list(language = contentLanguage(this.language)): Promise<TmdbGenre[]> {
    const cached = this.cache.get(language);

    if (cached && cached.expiresAt > Date.now()) {
      return cached.genres;
    }

    const inFlight = this.requests.get(language);

    if (inFlight) {
      return inFlight;
    }

    const request = this.transport
      .request({
        path: '/genre/movie/list',
        operation: 'movie-genres',
        query: { language },
        validateBody: validateGenres,
      })
      .then((body) => {
        const { genres } = body as TmdbGenreListResponse;

        this.cache.set(language, {
          genres,
          expiresAt: Date.now() + GENRE_CACHE_TTL_MS,
        });

        return genres;
      });
    this.requests.set(language, request);
    try {
      return await request;
    } finally {
      if (this.requests.get(language) === request) {
        this.requests.delete(language);
      }
    }
  }

  /** Resolves English genre names to TMDB ids; unknown names are dropped. */
  async idsFor(genre?: string | string[]): Promise<number[]> {
    const requestedGenres = normalizeGenreFilter(genre);

    if (requestedGenres.length === 0) {
      return [];
    }

    const genres = await this.list('en-US');

    return genres
      .filter((genre) => requestedGenres.includes(genre.name.toLowerCase()))
      .map((genre) => genre.id);
  }
}
