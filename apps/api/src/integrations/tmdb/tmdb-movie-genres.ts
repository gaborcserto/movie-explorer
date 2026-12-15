import { contentLanguage } from '../../localization';
import { tmdbRecord } from './tmdb-record';
import type { TmdbGenre, TmdbGenreListResponse } from './tmdb.types';
import type { TmdbTransport } from './tmdb.transport';
import { TtlCache } from './tmdb-ttl-cache';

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
  // One entry per language; capacity covers every supported content language.
  private readonly cache = new TtlCache<TmdbGenre[]>({
    capacity: 4,
    ttlMs: GENRE_CACHE_TTL_MS,
    staleMs: GENRE_CACHE_TTL_MS,
  });

  constructor(
    private readonly transport: TmdbTransport,
    private readonly language: string,
  ) {}

  list(language = contentLanguage(this.language)): Promise<TmdbGenre[]> {
    return this.cache.load(language, () =>
      this.transport
        .request({
          path: '/genre/movie/list',
          operation: 'movie-genres',
          query: { language },
          validateBody: validateGenres,
        })
        .then((body) => (body as TmdbGenreListResponse).genres),
    );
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
