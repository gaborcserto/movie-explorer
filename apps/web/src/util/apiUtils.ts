// Public API client boundary. UI code and module mocks import from here; the
// resource modules own the requests and response validation.
export {
  ApiRequestError,
  API_REQUEST_TIMEOUT_MS,
  classifyHttpStatus,
  isNotFoundError,
} from './apiErrors';
export type { ApiErrorCategory } from './apiErrors';
export {
  defaultSortOrder,
  getMovie,
  getMovies,
  getMovieSection,
  getMovieSuggestions,
  sortOrderParams,
  sortParams,
} from './movieApi';
export {
  getCombinedFilmography,
  getFilmography,
  getPeople,
  getPerson,
} from './personApi';
export {
  getMovieCollection,
  getPersonalizedRecommendations,
  getRecommendations,
  getRelatedTitles,
  RECOMMENDATION_REQUEST_TIMEOUT_MS,
} from './recommendationsApi';
export {
  getDiscoverySection,
  getSearchResults,
  getSearchSuggestions,
  getStreamingProviders,
  getStreamingProviderSection,
} from './searchApi';
export {
  getEpisode,
  getEpisodeCredits,
  getPopularSeries,
  getSeason,
  getSeries,
  getSeriesCredits,
  getSeriesImages,
  getSeriesVideos,
} from './seriesApi';
export { getRatings, getWatchProviders } from './titleApi';
