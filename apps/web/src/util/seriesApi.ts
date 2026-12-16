import type {
  SearchResponse,
  SeriesDetails,
  SeriesCredits,
  SeriesImages,
  SeriesVideos,
  SeasonDetails,
  EpisodeDetails,
  EpisodeCredits,
  WatchMonetizationType,
} from '@movie-explorer/contracts';

import {
  seriesDetails,
  seriesCredits,
  seriesImages,
  seriesVideos,
  seasonDetails,
  episodeDetails,
  episodeCredits,
} from './seriesValidation';
import { searchPageOf } from './searchValidation';
import { apiBaseUrl, requestValid } from './apiTransport';

// Series, season, and episode resources plus the series listing.
export async function getSeries(
  id: number,
  signal?: AbortSignal
): Promise<SeriesDetails> {
  const body = await requestValid(
    `${apiBaseUrl}/api/v1/series/${id}`,
    (value): value is SeriesDetails => seriesDetails(value, id),
    { signal }
  );

  return {
    ...body,
    credits: seriesCredits(body.credits) ? body.credits : undefined,
    images: seriesImages(body.images) ? body.images : undefined,
    videos: seriesVideos(body.videos) ? body.videos : undefined,
  };
}

export async function getSeason(
  id: number,
  season: number,
  signal?: AbortSignal
): Promise<SeasonDetails> {
  return requestValid(
    `${apiBaseUrl}/api/v1/series/${id}/seasons/${season}`,
    (body): body is SeasonDetails => seasonDetails(body, id, season),
    { signal }
  );
}

export async function getEpisode(
  id: number,
  season: number,
  episode: number,
  signal?: AbortSignal
): Promise<EpisodeDetails> {
  return requestValid(
    `${apiBaseUrl}/api/v1/series/${id}/seasons/${season}/episodes/${episode}`,
    (body): body is EpisodeDetails => episodeDetails(body, id, season, episode),
    { signal }
  );
}

export async function getEpisodeCredits(
  id: number,
  season: number,
  episode: number,
  signal?: AbortSignal
): Promise<EpisodeCredits> {
  return requestValid(
    `${apiBaseUrl}/api/v1/series/${id}/seasons/${season}/episodes/${episode}/credits`,
    episodeCredits,
    { signal }
  );
}

export interface SeriesBrowseFilters {
  genre?: string;
  yearFrom?: string;
  yearTo?: string;
  rating?: string;
  ratingMax?: string;
  runtimeMin?: string;
  runtimeMax?: string;
  providers?: number[];
  monetization?: WatchMonetizationType[];
  watchRegion?: string;
  sorting?: string;
  order?: string;
}

export async function getPopularSeries(
  page: number,
  filters: SeriesBrowseFilters,
  signal?: AbortSignal
): Promise<SearchResponse> {
  const params = new URLSearchParams({ page: String(page) });

  if (filters.genre) {
    params.set('genre', filters.genre);
  }
  if (filters.yearFrom) {
    params.set('releaseYearFrom', filters.yearFrom);
  }
  if (filters.yearTo) {
    params.set('releaseYearTo', filters.yearTo);
  }
  if (filters.rating) {
    params.set('minimumRating', filters.rating);
  }
  if (filters.ratingMax) {
    params.set('maximumRating', filters.ratingMax);
  }
  if (filters.runtimeMin) {
    params.set('runtimeMin', filters.runtimeMin);
  }
  if (filters.runtimeMax) {
    params.set('runtimeMax', filters.runtimeMax);
  }
  if (filters.watchRegion && filters.providers?.length) {
    params.set('watchRegion', filters.watchRegion);
    params.set('providers', filters.providers.join(','));
  }
  if (filters.watchRegion && filters.monetization?.length) {
    params.set('watchRegion', filters.watchRegion);
    params.set('monetization', filters.monetization.join(','));
  }
  if (filters.sorting) {
    params.set(
      'sort',
      filters.sorting === 'releaseDate' ? 'firstAirDate' : filters.sorting
    );
  }
  if (filters.order) {
    params.set('order', filters.order);
  }

  return requestValid(
    `${apiBaseUrl}/api/v1/series?${params}`,
    searchPageOf(page, 'tv'),
    { signal }
  );
}

export async function getSeriesCredits(
  id: number,
  signal?: AbortSignal
): Promise<SeriesCredits> {
  return requestValid(
    `${apiBaseUrl}/api/v1/series/${id}/credits`,
    seriesCredits,
    { signal }
  );
}

export async function getSeriesImages(
  id: number,
  signal?: AbortSignal
): Promise<SeriesImages> {
  return requestValid(
    `${apiBaseUrl}/api/v1/series/${id}/images`,
    seriesImages,
    { signal }
  );
}

export async function getSeriesVideos(
  id: number,
  signal?: AbortSignal
): Promise<SeriesVideos> {
  return requestValid(
    `${apiBaseUrl}/api/v1/series/${id}/videos`,
    seriesVideos,
    { signal }
  );
}
