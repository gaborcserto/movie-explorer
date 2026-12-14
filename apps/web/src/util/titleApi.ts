import type { WatchProviders, Ratings } from '@movie-explorer/contracts';

import { record } from './partialValidation';
import { apiBaseUrl, requestValid } from './apiTransport';

// Detail resources shared by movies and series.
function watchProvidersResponse(value: unknown): value is WatchProviders {
  return (
    record(value) &&
    Array.isArray(value.providers) &&
    value.providers.every((item: unknown) => {
      if (!record(item)) {
        return false;
      }

      return (
        Number.isSafeInteger(item.id) &&
        typeof item.id === 'number' &&
        item.id > 0 &&
        typeof item.name === 'string' &&
        item.name.trim().length > 0 &&
        ['streaming', 'rent', 'buy'].includes(String(item.category)) &&
        typeof item.region === 'string' &&
        /^[A-Z]{2}$/.test(item.region) &&
        (item.logoUrl === undefined || typeof item.logoUrl === 'string') &&
        (item.watchUrl === undefined || typeof item.watchUrl === 'string')
      );
    })
  );
}

export async function getWatchProviders(
  kind: 'movies' | 'series',
  id: number,
  signal: AbortSignal
): Promise<WatchProviders> {
  return requestValid(
    `${apiBaseUrl}/api/v1/${kind}/${id}/watch-providers`,
    watchProvidersResponse,
    { signal }
  );
}

function ratingResult(value: unknown): value is Ratings['tmdb'] {
  if (!record(value)) {
    return false;
  }

  if (value.status === 'missing') {
    return true;
  }

  if (value.status === 'available') {
    return (
      typeof value.score === 'number' &&
      Number.isFinite(value.score) &&
      value.score >= 0 &&
      value.score <= 10 &&
      (value.voteCount === null ||
        (typeof value.voteCount === 'number' &&
          Number.isSafeInteger(value.voteCount) &&
          value.voteCount >= 0))
    );
  }

  return (
    value.status === 'unavailable' &&
    [
      'timeout',
      'upstream-error',
      'invalid-response',
      'not-configured',
    ].includes(String(value.reason)) &&
    (value.retryAfterSeconds === undefined ||
      (Number.isSafeInteger(value.retryAfterSeconds) &&
        Number(value.retryAfterSeconds) > 0))
  );
}

export async function getRatings(
  kind: 'movie' | 'series',
  id: number,
  signal: AbortSignal
): Promise<Ratings> {
  const body = await requestValid(
    `${apiBaseUrl}/api/v1/${kind === 'movie' ? 'movies' : 'series'}/${id}/ratings`,
    (value): value is Ratings =>
      record(value) && ratingResult(value.tmdb) && ratingResult(value.imdb),
    { signal }
  );

  return { tmdb: body.tmdb, imdb: body.imdb };
}
