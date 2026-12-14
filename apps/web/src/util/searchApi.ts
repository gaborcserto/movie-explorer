import type {
  SearchSuggestionsResponse,
  SearchResponse,
  SearchType,
  DiscoverySection,
  StreamingProviderInfo,
} from '@movie-explorer/contracts';

import { record, availability, availabilityMap } from './partialValidation';
import { searchResult, searchPageOf } from './searchValidation';
import { apiBaseUrl, requestValid } from './apiTransport';

// Unified search, suggestions, discovery sections, and streaming providers.
function searchSuggestionsResponse(
  value: unknown
): value is SearchSuggestionsResponse {
  if (!record(value)) {
    return false;
  }

  const { groups } = value;

  return (
    (groups === undefined ||
      (record(groups) &&
        availabilityMap(groups, ['movie', 'person']) &&
        (groups.tv === undefined || availability(groups.tv)))) &&
    Array.isArray(value.suggestions) &&
    value.suggestions.every(searchResult)
  );
}

export const getSearchSuggestions = async (
  query: string,
  signal?: AbortSignal
): Promise<SearchSuggestionsResponse> => {
  const params = new URLSearchParams({
    query,
    limit: '6',
    includeSeries: 'true',
  });

  return requestValid(
    `${apiBaseUrl}/api/v1/search/suggestions?${params}`,
    searchSuggestionsResponse,
    { signal }
  );
};

export async function getSearchResults(
  query: string,
  type: SearchType,
  page: number,
  signal?: AbortSignal,
  year?: string
): Promise<SearchResponse> {
  const params = new URLSearchParams({ query, type, page: String(page) });

  if (year) {
    params.set('year', year);
  }

  return requestValid(
    `${apiBaseUrl}/api/v1/search?${params}`,
    searchPageOf(page, type === 'all' ? undefined : type),
    { signal }
  );
}

export async function getDiscoverySection(
  section: DiscoverySection,
  signal?: AbortSignal,
  page = 1
): Promise<SearchResponse> {
  const params = new URLSearchParams({ page: String(page) });

  return requestValid(
    `${apiBaseUrl}/api/v1/discover/${section}?${params}`,
    searchPageOf(page),
    { signal }
  );
}

export async function getStreamingProviders(
  region: string,
  signal?: AbortSignal
): Promise<StreamingProviderInfo[]> {
  const params = new URLSearchParams({ region });

  return requestValid(
    `${apiBaseUrl}/api/v1/discover/providers?${params}`,
    (body): body is StreamingProviderInfo[] =>
      Array.isArray(body) &&
      body.every(
        (provider) =>
          record(provider) &&
          Number.isSafeInteger(provider.id) &&
          typeof provider.id === 'number' &&
          provider.id > 0 &&
          typeof provider.name === 'string' &&
          provider.name.trim().length > 0 &&
          (provider.logoUrl === undefined ||
            typeof provider.logoUrl === 'string')
      ),
    { signal }
  );
}

export async function getStreamingProviderSection(
  providerId: number,
  region: string,
  page: number,
  signal?: AbortSignal
): Promise<SearchResponse> {
  const params = new URLSearchParams({ region, page: String(page) });

  return requestValid(
    `${apiBaseUrl}/api/v1/discover/streaming/${providerId}?${params}`,
    searchPageOf(page),
    { signal }
  );
}
