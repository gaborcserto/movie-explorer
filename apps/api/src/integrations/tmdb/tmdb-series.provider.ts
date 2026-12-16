import { Injectable, Logger } from '@nestjs/common';
import type {
  RatingResult,
  RelatedTitleKind,
  SeriesDetails,
} from '@movie-explorer/contracts';

import {
  releaseDateParams,
  runtimeParams,
  watchParams,
} from './tmdb-discover-filters';
import { requireTmdbRecord, tmdbRecord } from './tmdb-record';
import { TmdbRelatedTitles } from './tmdb-related-titles';
import { TmdbExternalIds } from './tmdb-external-ids';
import { normalizeTmdbRating } from './tmdb-ratings';
import { mapWatchProviders } from './tmdb-watch-providers.mapper';
import type { SeriesProviderQuery } from '../../series/series-provider';
import { mapSearch, searchPage } from './tmdb-search.mapper';
import type { SeriesProvider } from '../../series/series-provider';
import { getTmdbConfig, TmdbConfig } from './tmdb.config';
import { mediaLanguageQuery, TmdbTransport } from './tmdb.transport';
import { TmdbSeriesMediaMapper } from './tmdb-series-media.mapper';
import { TmdbSeriesCreditsMapper } from './tmdb-series-credits.mapper';
import { TmdbSeriesMapper } from './tmdb-series.mapper';
import {
  validateTmdbSeriesDetails,
  validateTmdbSeason,
  validateTmdbEpisode,
  seriesPositiveId,
} from './tmdb-series.validation';

const seriesGenreIds = {
  'action & adventure': 10759,
  animation: 16,
  comedy: 35,
  crime: 80,
  documentary: 99,
  drama: 18,
  family: 10751,
  kids: 10762,
  mystery: 9648,
  news: 10763,
  reality: 10764,
  'sci-fi & fantasy': 10765,
  soap: 10766,
  talk: 10767,
  'war & politics': 10768,
  western: 37,
};

@Injectable()
export class TmdbSeriesProvider implements SeriesProvider {
  private readonly transport: TmdbTransport;
  private readonly mapper: TmdbSeriesMapper;
  private readonly related: TmdbRelatedTitles;

  private readonly imageBaseUrl: string;
  private readonly language: string;

  constructor(
    config: TmdbConfig = getTmdbConfig(),
    private readonly externalIds?: TmdbExternalIds,
  ) {
    this.imageBaseUrl = config.imageBaseUrl;
    this.language = config.language;
    this.transport = new TmdbTransport(
      config,
      new Logger(TmdbSeriesProvider.name),
    );
    this.mapper = new TmdbSeriesMapper(config.imageBaseUrl);
    this.related = new TmdbRelatedTitles(this.transport, config.imageBaseUrl);
  }

  async findRelated(id: number, kind: RelatedTitleKind) {
    const { results, availability } = await this.related.find('tv', id, kind);

    return { results, availability };
  }

  async findPopular(query: SeriesProviderQuery) {
    const sortFields = {
      popularity: 'popularity',
      firstAirDate: 'first_air_date',
      rating: 'vote_average',
      title: 'name',
    };
    const body = await this.transport.request({
      path: '/discover/tv',
      operation: 'series-list',
      query: {
        page: String(query.page),
        include_adult: 'false',
        ...(query.genre?.length && {
          with_genres: query.genre
            .map((genre) => seriesGenreIds[genre])
            .join(','),
        }),
        sort_by: `${sortFields[query.sort]}.${query.order}`,
        ...releaseDateParams(
          'first_air_date',
          query.releaseYearFrom ?? query.year,
          query.releaseYearTo ?? query.year,
        ),
        ...(query.minimumRating !== undefined && {
          'vote_average.gte': String(query.minimumRating),
        }),
        ...(query.maximumRating !== undefined && {
          'vote_average.lte': String(query.maximumRating),
        }),
        ...runtimeParams(query),
        ...watchParams(query),
      },
      validateBody: (value) => {
        if (searchPage(value).page !== query.page) {
          throw new Error('Invalid series listing page');
        }
      },
    });

    return mapSearch(body, 'tv', this.imageBaseUrl);
  }

  async findOne(id: number): Promise<SeriesDetails | undefined> {
    const body = await this.transport.request({
      path: `/tv/${id}`,
      query: {
        append_to_response:
          'aggregate_credits,images,videos,external_ids,keywords',
        ...mediaLanguageQuery(this.language),
      },
      operation: 'series-details',
      allowNotFound: true,
      validateBody: (value) => validateTmdbSeriesDetails(value, id),
    });

    if (body === undefined) {
      return undefined;
    }

    validateTmdbSeriesDetails(body, id);
    this.related.remember('tv', id, body);

    this.rememberImdbId(id, body.external_ids);

    return {
      ...this.mapper.toSeriesDetails(body),
      credits: new TmdbSeriesCreditsMapper(this.imageBaseUrl).map(
        this.appended(body.aggregate_credits, id),
      ),
      images: new TmdbSeriesMediaMapper(this.imageBaseUrl).images(
        this.appended(body.images, id),
      ),
      videos: new TmdbSeriesMediaMapper(this.imageBaseUrl).videos(
        this.appended(body.videos, id),
      ),
    };
  }

  async findRatings(id: number): Promise<RatingResult | undefined> {
    const body = await this.transport.request({
      path: `/tv/${id}`,
      query: { append_to_response: 'external_ids' },
      operation: 'series-ratings',
      allowNotFound: true,
      validateBody: (value) => {
        const row = tmdbRecord(value);

        if (!row || row.id !== id || typeof row.name !== 'string') {
          throw new Error('Invalid series identity');
        }
      },
    });

    const row = tmdbRecord(body);

    if (!row) {
      return undefined;
    }

    this.rememberImdbId(id, row.external_ids);

    return normalizeTmdbRating(row.vote_average, row.vote_count);
  }

  async findWatchProviders(id: number) {
    const body = await this.transport.request({
      path: `/tv/${id}/watch/providers`,
      operation: 'series-watch-providers',
      allowNotFound: true,
      validateBody: requireTmdbRecord,
    });

    return mapWatchProviders(body, this.imageBaseUrl);
  }

  private rememberImdbId(id: number, externalIds: unknown) {
    const external = this.appended(externalIds, id);

    if (external) {
      this.externalIds?.remember('series', id, external.imdb_id);
    }
  }

  private appended(value: unknown, parentId: number) {
    const row = tmdbRecord(value);

    // TMDB omits IDs inside appended namespaces; the validated parent owns identity.
    return row &&
      row.success !== false &&
      (row.id === undefined || row.id === parentId)
      ? row
      : undefined;
  }

  private async mediaSection(id: number, section: 'images' | 'videos') {
    return this.transport.request({
      path: `/tv/${id}/${section}`,
      query: mediaLanguageQuery(this.language),
      operation: `series-${section}`,
      allowNotFound: true,
      validateBody: (value) => {
        const row = tmdbRecord(value);

        if (!row || row.success === false || row.id !== id) {
          throw new Error('Invalid series media identity');
        }
      },
    });
  }

  async findImages(id: number) {
    const body = await this.mediaSection(id, 'images');

    return body === undefined
      ? undefined
      : new TmdbSeriesMediaMapper(this.imageBaseUrl).images(body);
  }

  async findVideos(id: number) {
    const body = await this.mediaSection(id, 'videos');

    return body === undefined
      ? undefined
      : new TmdbSeriesMediaMapper(this.imageBaseUrl).videos(body);
  }

  async findCredits(id: number) {
    const body = await this.transport.request({
      path: `/tv/${id}/aggregate_credits`,
      operation: 'series-credits',
      allowNotFound: true,
      validateBody: (value) => {
        const row = tmdbRecord(value);

        if (!row || row.success === false || row.id !== id) {
          throw new Error('Invalid series credits identity');
        }
      },
    });

    return body === undefined
      ? undefined
      : new TmdbSeriesCreditsMapper(this.imageBaseUrl).map(body);
  }

  async findSeason(id: number, season: number) {
    const body = await this.transport.request({
      path: `/tv/${id}/season/${season}`,
      operation: 'series-season',
      allowNotFound: true,
      validateBody: (value) => validateTmdbSeason(value, id, season),
    });

    if (body === undefined) {
      return undefined;
    }

    validateTmdbSeason(body, id, season);

    return this.mapper.toSeasonDetails(body, id);
  }

  async findEpisode(id: number, season: number, episode: number) {
    // One bounded compound request. No automatic atomic fallback; recovery is explicit.
    const body = await this.transport.request({
      path: `/tv/${id}/season/${season}/episode/${episode}`,
      query: { append_to_response: 'credits' },
      operation: 'series-episode',
      allowNotFound: true,
      validateBody: (value) => validateTmdbEpisode(value, id, season, episode),
    });

    if (body === undefined) {
      return undefined;
    }

    validateTmdbEpisode(body, id, season, episode);

    return {
      ...this.mapper.toEpisodeSummary(body, id),
      credits: this.mapper.toEpisodeCredits(body.credits, body),
    };
  }

  async findEpisodeCredits(id: number, season: number, episode: number) {
    const body = await this.transport.request({
      path: `/tv/${id}/season/${season}/episode/${episode}/credits`,
      operation: 'series-episode-credits',
      allowNotFound: true,
      validateBody: (value) => {
        const record = tmdbRecord(value);

        if (
          !record ||
          record.success === false ||
          !seriesPositiveId(record.id)
        ) {
          throw new Error('Invalid episode credits');
        }
      },
    });

    if (body === undefined) {
      return undefined;
    }

    return this.mapper.toEpisodeCredits(body);
  }
}
