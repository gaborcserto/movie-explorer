import type {
  DiscoverySection,
  SearchResponse,
  SearchResult,
} from '@movie-explorer/contracts';

import usePreferencesStore from '../../features/preferences/preferencesStore';
import {
  getDiscoverySection,
  getStreamingProviderSection,
} from '../../util/apiUtils';
import { createRequestCache } from '../../util/requestCache';

// Short on purpose: the API keeps discovery for five minutes, and this layer only absorbs
// bursts of remounts, such as Home, Movies, and back. Combined fresh age is at most six minutes.
const feedPageCache = createRequestCache<SearchResponse>({
  ttlMs: 60 * 1000,
  capacity: 60,
});

// Discovery feed paging: eligible poster titles, gathered in bounded batches.
export const RESULTS_PER_BATCH = 5;
export const MAX_INITIAL_PAGES = 3;
export const MAX_PAGES_PER_LOAD_MORE = 3;
export const MAX_DISCOVERY_PAGES = 20;

export interface StreamingProviderSelection {
  id: number;
  region: string;
}

export type DiscoveryMediaType = 'movie' | 'tv';

/** A discovery section or a streaming provider, optionally one media type. */
export interface DiscoverFeed {
  section: DiscoverySection | null;
  provider?: StreamingProviderSelection;
  mediaType?: DiscoveryMediaType;
}

function isEligibleDiscoveryResult(
  result: SearchResult,
  mediaType?: DiscoveryMediaType
) {
  if (
    (result.mediaType !== 'movie' && result.mediaType !== 'tv') ||
    (mediaType && result.mediaType !== mediaType) ||
    !Number.isSafeInteger(result.id) ||
    result.id < 1
  ) {
    return false;
  }

  const { title, posterUrl } = result;

  // Dates and ratings remain optional for valid upcoming or unrated titles.
  return (
    title.trim().length > 0 &&
    typeof posterUrl === 'string' &&
    posterUrl.trim().length > 0
  );
}

export function eligibleResults(
  results: SearchResult[],
  mediaType?: DiscoveryMediaType
) {
  return results.filter((result) =>
    isEligibleDiscoveryResult(result, mediaType)
  );
}

function appendUniqueResults(
  current: SearchResult[],
  incoming: SearchResult[]
) {
  const resultsById = new Map(
    current.map((result) => [`${result.mediaType}:${result.id}`, result])
  );

  incoming.forEach((result) => {
    const key = `${result.mediaType}:${result.id}`;

    if (!resultsById.has(key)) {
      resultsById.set(key, result);
    }
  });

  return [...resultsById.values()];
}

export function feedKey({ section, provider, mediaType }: DiscoverFeed) {
  if (provider) {
    return `streaming:${provider.region}:${provider.id}:${mediaType ?? 'all'}`;
  }

  if (section && mediaType) {
    return `${section}:${mediaType}`;
  }

  return section;
}

export function fetchFeedPage(
  { section, provider }: DiscoverFeed,
  page: number,
  signal: AbortSignal
) {
  // Feeds are keyed by endpoint, not by media type: a media type only filters the results.
  const { language, region } = usePreferencesStore.getState().preferences;

  if (provider) {
    return feedPageCache.load(
      `${language}:${region}:streaming:${provider.region}:${provider.id}:${page}`,
      (requestSignal) =>
        getStreamingProviderSection(
          provider.id,
          provider.region,
          page,
          requestSignal
        ),
      signal
    );
  }

  if (section) {
    return feedPageCache.load(
      `${language}:${region}:section:${section}:${page}`,
      (requestSignal) => getDiscoverySection(section, requestSignal, page),
      signal
    );
  }

  return Promise.reject(new Error('A discovery feed is required'));
}

interface FeedPagesRequest {
  nextPage: number;
  totalPages: number;
  pageLimit: number;
  resultsNeeded: number;
  results: SearchResult[];
}

/**
 * Fetches following pages until enough unique eligible results exist, the
 * page limit is reached, or the feed ends. Returns the last fetched response.
 */
export async function fetchFeedResults(
  feed: DiscoverFeed,
  signal: AbortSignal,
  { nextPage, totalPages, pageLimit, resultsNeeded, results }: FeedPagesRequest
): Promise<{ response?: SearchResponse; results: SearchResult[] }> {
  if (
    nextPage > totalPages ||
    pageLimit <= 0 ||
    results.length >= resultsNeeded
  ) {
    return { results };
  }

  const response = await fetchFeedPage(feed, nextPage, signal);
  const nextResults = appendUniqueResults(
    results,
    eligibleResults(response.results, feed.mediaType)
  );
  const followingPages = await fetchFeedResults(feed, signal, {
    nextPage: response.page + 1,
    totalPages,
    pageLimit: pageLimit - 1,
    resultsNeeded,
    results: nextResults,
  });

  return {
    response: followingPages.response ?? response,
    results: followingPages.results,
  };
}

/** Loads page one, then up to two more pages to fill the first batch. */
export async function fetchInitialFeedResults(
  feed: DiscoverFeed,
  signal: AbortSignal
): Promise<{ response: SearchResponse; results: SearchResult[] }> {
  const response = await fetchFeedPage(feed, 1, signal);
  const initialResults = eligibleResults(response.results, feed.mediaType);

  if (initialResults.length >= RESULTS_PER_BATCH) {
    return { response, results: initialResults };
  }

  const additionalPages = await fetchFeedResults(feed, signal, {
    nextPage: response.page + 1,
    totalPages: Math.min(response.totalPages, MAX_DISCOVERY_PAGES),
    pageLimit: MAX_INITIAL_PAGES - 1,
    resultsNeeded: RESULTS_PER_BATCH,
    results: initialResults,
  });

  return {
    response: additionalPages.response ?? response,
    results: additionalPages.results,
  };
}
