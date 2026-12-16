import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { GetMoviesQuery } from '../movies/movies.dto';
import { SeriesListQuery } from '../series/series-list.dto';
import {
  assertDiscoveryFilters,
  MAX_PROVIDER_FILTERS,
} from './discovery-filters.dto';

async function validateMovieQuery(input: Record<string, unknown>) {
  const query = plainToInstance(GetMoviesQuery, input);
  const errors = await validate(query);

  return { query, errors };
}

describe('discovery filter DTOs', () => {
  it('parses comma-separated provider IDs and availability types', async () => {
    const { query, errors } = await validateMovieQuery({
      watchRegion: 'HU',
      providers: '8,337',
      monetization: 'flatrate,free',
    });

    expect(errors).toHaveLength(0);
    expect(query.providers).toEqual([8, 337]);
    expect(query.monetization).toEqual(['flatrate', 'free']);
  });

  it('accepts repeated provider keys', async () => {
    const { query, errors } = await validateMovieQuery({
      watchRegion: 'US',
      providers: ['8', '9'],
    });

    expect(errors).toHaveLength(0);
    expect(query.providers).toEqual([8, 9]);
  });

  it('accepts the earliest TMDB release year and rejects the year before it', async () => {
    await expect(
      validateMovieQuery({ releaseYearFrom: '1870' }).then((r) => r.errors),
    ).resolves.toHaveLength(0);
    await expect(
      validateMovieQuery({ releaseYearFrom: '1869' }).then((r) => r.errors),
    ).resolves.not.toHaveLength(0);
  });

  it.each([
    ['malformed provider IDs', { providers: '8,abc' }],
    ['duplicate provider IDs', { providers: '8,8' }],
    [
      'too many provider IDs',
      {
        providers: Array.from(
          { length: MAX_PROVIDER_FILTERS + 1 },
          (_, index) => index + 1,
        ).join(','),
      },
    ],
    ['unknown availability types', { monetization: 'subscription' }],
    ['malformed watch regions', { watchRegion: 'hu' }],
    ['release years outside TMDB bounds', { releaseYearFrom: '1800' }],
    ['ratings above 10', { maximumRating: '10.5' }],
    ['runtime below one minute', { runtimeMin: '0' }],
  ])('rejects %s', async (_name, input) => {
    const { errors } = await validateMovieQuery(input);

    expect(errors.length).toBeGreaterThan(0);
  });

  it('keeps the series list DTO aligned with shared filters', async () => {
    const query = plainToInstance(SeriesListQuery, {
      releaseYearFrom: '2010',
      releaseYearTo: '2015',
      watchRegion: 'GB',
      providers: '8',
    });

    await expect(validate(query)).resolves.toHaveLength(0);
    expect(query).toMatchObject({
      releaseYearFrom: 2010,
      releaseYearTo: 2015,
      providers: [8],
    });
  });
  it('parses series episode runtime bounds as whole minutes', async () => {
    const query = plainToInstance(SeriesListQuery, {
      runtimeMin: '30',
      runtimeMax: '60',
    });

    await expect(validate(query)).resolves.toHaveLength(0);
    expect(query).toMatchObject({ runtimeMin: 30, runtimeMax: 60 });
  });

  it.each([
    ['runtime below one minute', { runtimeMin: '0' }],
    ['runtime above the shared maximum', { runtimeMax: '1001' }],
    ['fractional runtime', { runtimeMin: '30.5' }],
  ])('rejects %s on the series list', async (_name, input) => {
    const query = plainToInstance(SeriesListQuery, input);

    await expect(validate(query)).resolves.not.toHaveLength(0);
  });
});

describe('assertDiscoveryFilters', () => {
  it('allows unrestricted and valid combinations', () => {
    expect(() =>
      assertDiscoveryFilters({
        releaseYearFrom: 2010,
        releaseYearTo: 2010,
        minimumRating: 5,
        maximumRating: 8,
        runtimeMin: 60,
        runtimeMax: 120,
        providers: [8],
        monetization: ['flatrate'],
        watchRegion: 'HU',
      }),
    ).not.toThrow();
    expect(() =>
      assertDiscoveryFilters({ releaseYearFrom: 2010 }),
    ).not.toThrow();
  });

  it.each([
    ['reversed release years', { releaseYearFrom: 2020, releaseYearTo: 2010 }],
    ['reversed ratings', { minimumRating: 8, maximumRating: 6 }],
    ['reversed runtime', { runtimeMin: 120, runtimeMax: 60 }],
    ['provider filters without a region', { providers: [8] }],
    [
      'availability filters without a region',
      { monetization: ['free' as const] },
    ],
  ])('rejects %s', (_name, input) => {
    expect(() => assertDiscoveryFilters(input)).toThrow(BadRequestException);
  });

  it('rejects advanced filters combined with text search', () => {
    expect(() =>
      assertDiscoveryFilters({
        search: 'Alpha',
        releaseYearFrom: 2010,
      }),
    ).toThrow(BadRequestException);
  });

  it('keeps the legacy single release year and rating with text search', () => {
    expect(() =>
      assertDiscoveryFilters({ search: 'Alpha', minimumRating: 7 }),
    ).not.toThrow();
  });
});
