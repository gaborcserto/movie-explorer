import type {
  MovieCollectionResponse,
  PersonalizedRecommendationRequest,
  PersonalizedRecommendationResponse,
  RecommendationCategory,
  RecommendationResponse,
  RelatedTitleKind,
  RelatedTitlesResponse,
} from '@movie-explorer/contracts';

import scheduleRecommendation from './recommendationRequests';
import {
  personalizedRecommendationResponse,
  recommendationResponse,
  relatedTitlesResponse,
  movieCollectionResponse,
} from './recommendationValidation';
import { apiBaseUrl, requestValid } from './apiTransport';

// A cold pool takes two default eight-second upstream rounds, plus cold start.
export const RECOMMENDATION_REQUEST_TIMEOUT_MS = 25_000;

export async function getRecommendations(
  category: RecommendationCategory,
  signal?: AbortSignal
): Promise<RecommendationResponse> {
  return scheduleRecommendation(async () => {
    return requestValid(
      `${apiBaseUrl}/api/v1/recommendations/${category}`,
      (body): body is RecommendationResponse =>
        recommendationResponse(body, category),
      { signal },
      RECOMMENDATION_REQUEST_TIMEOUT_MS
    );
  }, signal);
}

export async function getRelatedTitles(
  resource: 'movies' | 'series',
  id: number,
  kind: RelatedTitleKind,
  signal?: AbortSignal
): Promise<RelatedTitlesResponse> {
  return requestValid(
    `${apiBaseUrl}/api/v1/${resource}/${id}/${kind}`,
    (body): body is RelatedTitlesResponse =>
      relatedTitlesResponse(body, resource === 'movies' ? 'movie' : 'tv'),
    { signal },
    resource === 'movies' && kind === 'similar'
      ? RECOMMENDATION_REQUEST_TIMEOUT_MS
      : undefined
  );
}

export async function getMovieCollection(
  id: number,
  signal?: AbortSignal
): Promise<MovieCollectionResponse> {
  // Membership and collection details require two sequential provider requests.
  return requestValid(
    `${apiBaseUrl}/api/v1/movies/${id}/collection`,
    (body): body is MovieCollectionResponse =>
      movieCollectionResponse(body, id),
    { signal },
    RECOMMENDATION_REQUEST_TIMEOUT_MS
  );
}

export async function getPersonalizedRecommendations(
  preferences: PersonalizedRecommendationRequest,
  signal?: AbortSignal
): Promise<PersonalizedRecommendationResponse> {
  return scheduleRecommendation(async () => {
    return requestValid(
      `${apiBaseUrl}/api/v1/recommendations/personalized`,
      (body): body is PersonalizedRecommendationResponse =>
        personalizedRecommendationResponse(body, preferences.mediaType),
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...preferences,
          excludedIds: preferences.excludedIds.slice(0, 1000),
        }),
        signal,
        cache: 'no-store',
      },
      RECOMMENDATION_REQUEST_TIMEOUT_MS
    );
  }, signal);
}
