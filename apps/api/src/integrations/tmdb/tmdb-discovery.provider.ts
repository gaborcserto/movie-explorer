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
import { TtlCache, type TtlCacheOptions } from './tmdb-ttl-cache';
import { mapSearch, searchPage, searchRecord } from './tmdb-search.mapper';
import { rankingSignals } from './tmdb-ranking-signals';
import { TmdbCrossMediaCandidates } from './tmdb-cross-media';
import { TmdbRecommendationPools } from './tmdb-recommendation-pools';
import { TmdbRelatedTitles } from './tmdb-related-titles';
import { identityKey, rankStreaming } from './tmdb-streaming-ranking';
import {
  providerCatalogResults,
  validateProviderCatalog,
  type CatalogProvider,
} from './tmdb-provider-catalog.mapper';
import type { TitleSignals } from '../../recommendations/title-ranking';

// Discovery feeds and streaming pools change within minutes. An expired entry may answer for
// half an hour while it is refreshed, so a slow or failing TMDB call does not blank a row.
const SEARCH_CACHE: TtlCacheOptions = {
  capacity: 100,
  ttlMs: 5 * 60 * 1000,
  staleMs: 30 * 60 * 1000,
  revalidate: true,
  maxBackgroundRefreshes: 2,
};
// Regional provider catalogs change rarely; a stale catalog is preferred to none for an hour.
const PROVIDER_CACHE: TtlCacheOptions = {
  capacity: 32,
  ttlMs: 5 * 60 * 1000,
  staleMs: 60 * 60 * 1000,
};
// TMDB trending lists return one page of 20 titles.
const TRENDING_LIST_SIZE = 20;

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
  private readonly crossMedia: TmdbCrossMediaCandidates;
  private readonly cache = new TtlCache<SearchResponse>(SEARCH_CACHE);
  private readonly providerCache = new TtlCache<StreamingProviderInfo[]>(
    PROVIDER_CACHE,
  );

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
    this.crossMedia = new TmdbCrossMediaCandidates(
      this.transport,
      config.imageBaseUrl,
      (mediaType, id) => this.related.titleSignals(mediaType, id),
    );
  }

  findRecommendationPool(category: RecommendationCategory) {
    return this.recommendationPools.find(category);
  }

  findFavoriteCandidates(mediaType: 'movie' | 'tv', id: number) {
    // Same provider mapper as detail lists; a tighter budget leaves fallback time.
    return this.related.findSeedPool(mediaType, id, 6000);
  }

  findCrossMediaCandidates(
    sourceMediaType: 'movie' | 'tv',
    id: number,
    targetMediaType: 'movie' | 'tv',
  ) {
    return this.crossMedia.findSeedPool(sourceMediaType, id, targetMediaType);
  }

  findTitleSignals(mediaType: 'movie' | 'tv', id: number) {
    return this.related.titleSignals(mediaType, id);
  }

  async find(section: DiscoverySection, page = 1): Promise<SearchResponse> {
    return this.cachedSearch(`${section}:${page}`, () =>
      this.load(section, page),
    );
  }

  findStreamingProviders(region: string): Promise<StreamingProviderInfo[]> {
    return this.providerCache.load(localizationKey(region), () =>
      this.loadStreamingProviders(region),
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
    return this.cache.load(localizationKey(key), load);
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
    const activeRoute = {
      ...seriesRoute,
      query: { ...query, 'air_date.gte': since, 'air_date.lte': today },
    } as const;
    const [movies, series, active, onTheAir, trendingSeries, trendingMovies] =
      await Promise.all([
        this.fetchRawPage('streaming-movies', 1, movieRoute),
        this.fetchRawPage('streaming-series', 1, seriesRoute),
        this.fetchRawPage('streaming-series', 1, activeRoute),
        this.listTitleKeys('tv', '/tv/on_the_air', 'streaming-on-the-air', 2),
        this.listTitleKeys(
          'tv',
          '/trending/tv/week',
          'streaming-trending-series',
          1,
        ),
        this.listTitleKeys(
          'movie',
          '/trending/movie/week',
          'streaming-trending-movies',
          1,
        ),
      ]);
    const extras = await Promise.all([
      ...(movies.response.totalPages > 1
        ? [this.fetchRawPage('streaming-movies', 2, movieRoute)]
        : []),
      ...(series.response.totalPages > 1
        ? [this.fetchRawPage('streaming-series', 2, seriesRoute)]
        : []),
    ]);
    const pages = [movies, series, active, ...extras];
    const results = rankStreaming(
      pages.flatMap((page) => page.response.results),
      {
        now: Date.now(),
        onTheAir: new Set(onTheAir),
        recentEpisodes: new Set(
          active.response.results.map((item) => identityKey(item)),
        ),
        trendingRank: trendingRanks([...trendingSeries, ...trendingMovies]),
        signals: new Map(pages.flatMap((page) => [...page.signals])),
        trendingSlots: TRENDING_LIST_SIZE,
      },
    );

    return {
      results,
      page: 1,
      totalPages: results.length ? 1 : 0,
      totalResults: results.length,
    };
  }

  /**
   * Optional current-relevance lists. A failed list leaves its signal absent rather than
   * failing the whole streaming pool.
   */
  private async listTitleKeys(
    mediaType: 'movie' | 'tv',
    path: string,
    operation: string,
    pages: number,
  ): Promise<string[]> {
    const bodies = await Promise.allSettled(
      Array.from({ length: pages }, (_, index) =>
        this.transport.request({
          path,
          operation,
          query: { page: String(index + 1) },
          validateBody: (value) => {
            searchPage(value);
          },
        }),
      ),
    );

    return bodies.flatMap((body) =>
      body.status === 'fulfilled'
        ? searchPage(body.value).results.flatMap((entry) => {
            const id = searchRecord(entry)?.id;

            return typeof id === 'number' && Number.isSafeInteger(id) && id > 0
              ? [`${mediaType}:${id}`]
              : [];
          })
        : [],
    );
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
    route: DiscoveryRoute,
  ): Promise<SearchResponse> {
    return (await this.fetchRawPage(section, page, route)).response;
  }

  private async fetchRawPage(
    section: DiscoverySection,
    page: number,
    { path, mediaType, query = {} }: DiscoveryRoute,
  ): Promise<RawPage> {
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

    return {
      response: mapSearch(body, mediaType, this.config.imageBaseUrl),
      signals: rawSignals(body, mediaType),
    };
  }
}

/** Mapped page plus internal ranking metadata keyed by mediaType:id. */
interface RawPage {
  response: SearchResponse;
  signals: Map<string, TitleSignals>;
}

function rawSignals(
  body: unknown,
  mediaType: DiscoveryRoute['mediaType'],
): Map<string, TitleSignals> {
  const signals = new Map<string, TitleSignals>();

  if (mediaType === 'all') {
    return signals;
  }

  for (const entry of searchPage(body).results) {
    const id = searchRecord(entry)?.id;

    if (typeof id === 'number') {
      signals.set(`${mediaType}:${id}`, rankingSignals(entry, mediaType));
    }
  }

  return signals;
}

function trendingRanks(keys: readonly string[]): Map<string, number> {
  return new Map(keys.map((key, index) => [key, index]));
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
