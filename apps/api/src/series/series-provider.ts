import type {
  RelatedTitleKind,
  SeriesGenre,
  RelatedTitlesResponse,
  SeriesDetails,
  SearchResponse,
  SeasonDetails,
  EpisodeDetails,
  EpisodeCredits,
  SeriesCredits,
  SeriesImages,
  SeriesVideos,
  WatchProviders,
  RatingResult,
  WatchMonetizationType,
} from '@movie-explorer/contracts';

export const SERIES_PROVIDER = Symbol('SERIES_PROVIDER');

export interface SeriesProviderQuery {
  genre?: SeriesGenre[];
  page?: number;
  /** Legacy single first-air year; equivalent to releaseYearFrom and releaseYearTo. */
  year?: number;
  releaseYearFrom?: number;
  releaseYearTo?: number;
  minimumRating?: number;
  maximumRating?: number;
  /** Episode runtime bounds in minutes, matched by TMDB against episode lengths. */
  runtimeMin?: number;
  runtimeMax?: number;
  providers?: number[];
  watchRegion?: string;
  monetization?: WatchMonetizationType[];
  sort: 'popularity' | 'firstAirDate' | 'rating' | 'title';
  order: 'asc' | 'desc';
}

export interface SeriesProvider {
  findRelated(
    id: number,
    kind: RelatedTitleKind,
  ): Promise<RelatedTitlesResponse>;
  findPopular(query: SeriesProviderQuery): Promise<SearchResponse>;
  findImages(id: number): Promise<SeriesImages | undefined>;
  findVideos(id: number): Promise<SeriesVideos | undefined>;
  findCredits(id: number): Promise<SeriesCredits | undefined>;
  findOne(id: number): Promise<SeriesDetails | undefined>;
  findRatings?(id: number): Promise<RatingResult | undefined>;
  findSeason(id: number, season: number): Promise<SeasonDetails | undefined>;
  findEpisode(
    id: number,
    season: number,
    episode: number,
  ): Promise<EpisodeDetails | undefined>;
  findEpisodeCredits(
    id: number,
    season: number,
    episode: number,
  ): Promise<EpisodeCredits | undefined>;
  findWatchProviders(id: number): Promise<WatchProviders | undefined>;
}
