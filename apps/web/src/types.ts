import type { WatchMonetizationType } from '@movie-explorer/contracts';

export interface URLParams {
  sort?: string | null;
  sortOrder?: string | null;
  search?: string;
  genres?: string | string[] | null;
  /** Single-year text search value. */
  releaseYear?: string | null;
  releaseYearFrom?: string | null;
  releaseYearTo?: string | null;
  minimumRating?: string | null;
  maximumRating?: string | null;
  runtimeMin?: string | null;
  runtimeMax?: string | null;
  providers?: number[] | null;
  watchRegion?: string | null;
  monetization?: WatchMonetizationType[] | null;
  page?: number;
}
