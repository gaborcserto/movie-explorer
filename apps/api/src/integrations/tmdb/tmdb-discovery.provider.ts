import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
} from '@nestjs/common';
import type {
  DiscoverySection,
  SearchResponse,
  SearchResult,
  StreamingProviderInfo,
  RecommendationCategory,
} from '@movie-explorer/contracts';

import { localizationKey, contentRegion } from '../../localization';
import { getTmdbConfig, TmdbConfig } from './tmdb.config';
import { TmdbTransport } from './tmdb.transport';
import { mapSearch, searchPage } from './tmdb-search.mapper';
import { TmdbRecommendationPools } from './tmdb-recommendation-pools';
import { TmdbRelatedTitles } from './tmdb-related-titles';
import { rankStreaming } from './tmdb-streaming-ranking';

const CACHE_TTL_MS = 5 * 60 * 1000;
const SEARCH_CACHE_CAPACITY = 100;
const PROVIDER_CACHE_CAPACITY = 32;

// Opportunistic expiry and FIFO eviction bound retention without background timers.
function pruneCache<T extends { expiresAt: number }>(
  cache: Map<string, T>,
  capacity: number,
) {
  const now = Date.now();

  for (const [key, entry] of cache) {
    if (entry.expiresAt <= now) {
      cache.delete(key);
    }
  }

  while (cache.size > capacity) {
    const oldest = cache.keys().next().value;

    if (oldest !== undefined) {
      cache.delete(oldest);
    }
  }
}

type CacheEntry<T> = { expiresAt: number; value: T };

// Concurrent callers share one in-flight load; failures are never cached.
async function cachedLoad<T>(
  cache: Map<string, CacheEntry<T>>,
  requests: Map<string, Promise<T>>,
  capacity: number,
  key: string,
  load: () => Promise<T>,
): Promise<T> {
  pruneCache(cache, capacity);
  const cached = cache.get(key);

  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const pending = requests.get(key);

  if (pending) {
    return pending;
  }

  const request = load();
  requests.set(key, request);

  try {
    const value = await request;
    cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
    pruneCache(cache, capacity);

    return value;
  } finally {
    requests.delete(key);
  }
}

type DiscoveryRoute = {
  path: string;
  mediaType: 'all' | 'movie' | 'tv';
  query?: Record<string, string>;
};

@Injectable()
export class TmdbDiscoveryProvider {
  private readonly transport: TmdbTransport;
  private readonly recommendationPools: TmdbRecommendationPools;
  private readonly related: TmdbRelatedTitles;
  private readonly cache = new Map<string, CacheEntry<SearchResponse>>();
  private readonly requests = new Map<string, Promise<SearchResponse>>();
  private readonly providerCache = new Map<
    string,
    CacheEntry<StreamingProviderInfo[]>
  >();
  private readonly providerRequests = new Map<
    string,
    Promise<StreamingProviderInfo[]>
  >();

  constructor(private readonly config: TmdbConfig = getTmdbConfig()) {
    this.transport = new TmdbTransport(
      config,
      new Logger(TmdbDiscoveryProvider.name),
    );
    this.recommendationPools = new TmdbRecommendationPools(
      this.transport,
      config,
    );
    this.related = new TmdbRelatedTitles(this.transport, config.imageBaseUrl);
  }

  findRecommendationPool(category: RecommendationCategory) {
    return this.recommendationPools.find(category);
  }

  findFavoriteSimilar(mediaType: 'movie' | 'tv', id: number) {
    // Same provider mapper as detail Similar; a tighter budget leaves fallback time.
    return this.related.find(mediaType, id, 'similar', 6000);
  }

  async find(section: DiscoverySection, page = 1): Promise<SearchResponse> {
    return this.cachedSearch(`${section}:${page}`, () =>
      this.load(section, page),
    );
  }

  findStreamingProviders(region: string): Promise<StreamingProviderInfo[]> {
    return cachedLoad(
      this.providerCache,
      this.providerRequests,
      PROVIDER_CACHE_CAPACITY,
      localizationKey(region),
      () => this.loadStreamingProviders(region),
    );
  }

  async findStreaming(
    providerId: number,
    region: string,
    page: number,
  ): Promise<SearchResponse> {
    const providers = await this.findStreamingProviders(region);

    if (!providers.some((provider) => provider.id === providerId)) {
      throw new BadRequestException('Streaming provider is not available');
    }

    const pool = await this.cachedSearch(
      `streaming-ranked:${region}:${providerId}`,
      () => this.loadStreamingPool(providerId, region),
    );

    return {
      ...pool,
      results: page === 1 ? pool.results : [],
      page,
    };
  }

  private cachedSearch(
    key: string,
    load: () => Promise<SearchResponse>,
  ): Promise<SearchResponse> {
    return cachedLoad(
      this.cache,
      this.requests,
      SEARCH_CACHE_CAPACITY,
      localizationKey(key),
      load,
    );
  }

  private async loadStreamingPool(
    providerId: number,
    region: string,
  ): Promise<SearchResponse> {
    const today = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const since = new Date(Date.now() - 365 * 86400000)
      .toISOString()
      .slice(0, 10);
    const query = {
      watch_region: region,
      with_watch_providers: String(providerId),
      with_watch_monetization_types: 'flatrate',
      sort_by: 'popularity.desc',
    };
    const movieRoute = {
      path: '/discover/movie',
      mediaType: 'movie',
      query,
    } as const;
    const seriesRoute = {
      path: '/discover/tv',
      mediaType: 'tv',
      query,
    } as const;
    const [movies, series, active] = await Promise.all([
      this.fetchPage('streaming-movies', 1, movieRoute),
      this.fetchPage('streaming-series', 1, seriesRoute),
      this.fetchPage('streaming-series', 1, {
        ...seriesRoute,
        query: { ...query, 'air_date.gte': since, 'air_date.lte': today },
      }),
    ]);
    const extras = await Promise.all([
      ...(movies.totalPages > 1
        ? [this.fetchPage('streaming-movies', 2, movieRoute)]
        : []),
      ...(series.totalPages > 1
        ? [this.fetchPage('streaming-series', 2, seriesRoute)]
        : []),
    ]);
    const results = rankStreaming(
      [
        ...movies.results,
        ...series.results,
        ...extras.flatMap((response) => response.results),
        ...active.results,
      ],
      new Set(
        active.results
          .filter((item) => item.mediaType === 'tv')
          .map((item) => item.id),
      ),
      Date.now(),
    );

    return {
      results,
      page: 1,
      totalPages: results.length ? 1 : 0,
      totalResults: results.length,
    };
  }

  private async loadStreamingProviders(
    region: string,
  ): Promise<StreamingProviderInfo[]> {
    const [movies, series] = await Promise.all([
      this.transport.request({
        path: '/watch/providers/movie',
        operation: 'discover-streaming-providers-movies',
        query: { watch_region: region },
        validateBody: validateProviderCatalog,
      }),
      this.transport.request({
        path: '/watch/providers/tv',
        operation: 'discover-streaming-providers-series',
        query: { watch_region: region },
        validateBody: validateProviderCatalog,
      }),
    ]);

    const providersById = new Map<number, CatalogProvider>();

    [
      ...providerCatalogResults(movies, this.config.imageBaseUrl, region),
      ...providerCatalogResults(series, this.config.imageBaseUrl, region),
    ].forEach((provider) => {
      const previous = providersById.get(provider.id);

      if (!previous || provider.priority < previous.priority) {
        providersById.set(provider.id, {
          ...provider,
          logoUrl: provider.logoUrl ?? previous?.logoUrl,
        });
      } else if (!previous.logoUrl && provider.logoUrl) {
        providersById.set(provider.id, {
          ...previous,
          logoUrl: provider.logoUrl,
        });
      }
    });

    return [...providersById.values()]
      .sort(
        (first, second) =>
          first.priority - second.priority ||
          first.name.localeCompare(second.name) ||
          first.id - second.id,
      )
      .map(({ id, name, logoUrl }) => ({
        id,
        name,
        ...(logoUrl && { logoUrl }),
      }));
  }

  private async load(
    section: DiscoverySection,
    page: number,
  ): Promise<SearchResponse> {
    const today = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

    const daysAgo = (days: number) => {
      const date = new Date(`${today}T00:00:00Z`);
      date.setUTCDate(date.getUTCDate() - days);

      return date.toISOString().slice(0, 10);
    };

    if (section === 'coming-soon') {
      const [movies, series] = await Promise.all([
        this.fetchPage(section, page, {
          path: '/discover/movie',
          mediaType: 'movie',
          query: {
            region: contentRegion('HU'),
            'primary_release_date.gte': today,
            'primary_release_date.lte': daysAhead(90),
            sort_by: 'primary_release_date.asc',
          },
        }),
        this.fetchPage(section, page, {
          path: '/discover/tv',
          mediaType: 'tv',
          query: {
            'first_air_date.gte': today,
            'first_air_date.lte': daysAhead(90),
            sort_by: 'first_air_date.asc',
          },
        }),
      ]);

      const results = [...movies.results, ...series.results].sort(
        (left, right) => {
          const leftDate = discoveryDate(left);
          const rightDate = discoveryDate(right);

          return (leftDate ?? '').localeCompare(rightDate ?? '');
        },
      );

      return {
        results,
        page,
        totalPages: Math.max(movies.totalPages, series.totalPages),
        totalResults: movies.totalResults + series.totalResults,
      };
    }

    const routes: Record<DiscoverySection, DiscoveryRoute> = {
      trending: { path: '/trending/all/week', mediaType: 'all' },
      'new-movies': {
        path: '/discover/movie',
        mediaType: 'movie',
        query: {
          region: contentRegion('HU'),
          'release_date.gte': daysAgo(30),
          'release_date.lte': today,
          with_release_type: '2|3',
          sort_by: 'release_date.desc',
        },
      },
      'new-series': {
        path: '/discover/tv',
        mediaType: 'tv',
        query: {
          'first_air_date.gte': daysAgo(60),
          'first_air_date.lte': today,
          sort_by: 'first_air_date.desc',
        },
      },
      'popular-movies': { path: '/movie/popular', mediaType: 'movie' },
      'popular-series': { path: '/tv/popular', mediaType: 'tv' },
      cinema: {
        path: '/movie/now_playing',
        mediaType: 'movie',
        query: { region: contentRegion('HU') },
      },
      'coming-soon': { path: '/discover/movie', mediaType: 'movie' },
      'streaming-movies': {
        path: '/discover/movie',
        mediaType: 'movie',
        query: {
          watch_region: contentRegion('HU'),
          with_watch_monetization_types: 'flatrate',
          sort_by: 'popularity.desc',
        },
      },
      'streaming-series': {
        path: '/discover/tv',
        mediaType: 'tv',
        query: {
          watch_region: contentRegion('HU'),
          with_watch_monetization_types: 'flatrate',
          sort_by: 'popularity.desc',
        },
      },
    };

    return this.fetchPage(section, page, routes[section]);
  }

  private async fetchPage(
    section: DiscoverySection,
    page: number,
    { path, mediaType, query = {} }: DiscoveryRoute,
  ): Promise<SearchResponse> {
    const body = await this.transport.request({
      path,
      operation: `discover-${section}`,
      query: { ...query, page: String(page) },
      validateBody: (value) => {
        if (searchPage(value).page !== page) {
          throw new BadGatewayException(
            'Discovery provider response was invalid',
          );
        }
      },
    });

    return mapSearch(body, mediaType, this.config.imageBaseUrl);
  }
}

function validateProviderCatalog(value: unknown): void {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    !Array.isArray((value as Record<string, unknown>).results)
  ) {
    throw new BadGatewayException('Streaming provider response was invalid');
  }
}

type CatalogProvider = StreamingProviderInfo & { priority: number };

function providerCatalogResults(
  value: unknown,
  imageBaseUrl: string,
  region: string,
): CatalogProvider[] {
  const results = (value as { results: unknown[] }).results;

  return results.flatMap((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return [];
    }

    const provider = entry as Record<string, unknown>;

    if (
      !Number.isSafeInteger(provider.provider_id) ||
      typeof provider.provider_id !== 'number' ||
      provider.provider_id < 1 ||
      typeof provider.provider_name !== 'string' ||
      !provider.provider_name.trim()
    ) {
      return [];
    }

    const logoUrl =
      typeof provider.logo_path === 'string' &&
      provider.logo_path.startsWith('/')
        ? `${imageBaseUrl.replace(/\/t\/p\/[^/]+\/?$/, '/t/p/w92')}${provider.logo_path}`
        : undefined;
    const priorities = provider.display_priorities;
    const regionalPriority =
      priorities && typeof priorities === 'object' && !Array.isArray(priorities)
        ? (priorities as Record<string, unknown>)[region]
        : undefined;
    const priority =
      typeof regionalPriority === 'number' &&
      Number.isFinite(regionalPriority) &&
      regionalPriority >= 0
        ? regionalPriority
        : typeof provider.display_priority === 'number' &&
            Number.isFinite(provider.display_priority) &&
            provider.display_priority >= 0
          ? provider.display_priority
          : Number.MAX_SAFE_INTEGER;

    return [
      {
        id: provider.provider_id,
        name: provider.provider_name.trim(),
        priority,
        ...(logoUrl && { logoUrl }),
      },
    ];
  });
}

function discoveryDate(item: SearchResult): string | undefined {
  if (item.mediaType === 'movie') {
    return item.releaseDate;
  }
  if (item.mediaType === 'tv') {
    return item.firstAirDate;
  }

  return undefined;
}

function daysAhead(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);

  return date.toISOString().slice(0, 10);
}
