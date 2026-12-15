import {
  hasDiscoverFilters,
  ratingAndRuntimeParams,
  releaseDateParams,
  watchParams,
} from './tmdb-discover-filters';

describe('tmdb discover filter parameters', () => {
  describe('releaseDateParams', () => {
    it('expands year bounds to whole years', () => {
      expect(releaseDateParams('primary_release_date', 2010, 2015)).toEqual({
        'primary_release_date.gte': '2010-01-01',
        'primary_release_date.lte': '2015-12-31',
      });
    });

    it('leaves an unspecified boundary unrestricted', () => {
      expect(releaseDateParams('first_air_date', undefined, 2015)).toEqual({
        'first_air_date.gte': undefined,
        'first_air_date.lte': '2015-12-31',
      });
      expect(releaseDateParams('first_air_date', 2010, undefined)).toEqual({
        'first_air_date.gte': '2010-01-01',
        'first_air_date.lte': undefined,
      });
    });

    it('keeps the earlier of the year bound and a release-date upper bound', () => {
      expect(
        releaseDateParams(
          'primary_release_date',
          undefined,
          2030,
          '2026-12-15',
        )['primary_release_date.lte'],
      ).toBe('2026-12-15');
      expect(
        releaseDateParams(
          'primary_release_date',
          undefined,
          2015,
          '2026-12-15',
        )['primary_release_date.lte'],
      ).toBe('2015-12-31');
    });
  });

  describe('watchParams', () => {
    it('OR-joins providers and monetization types for one region', () => {
      expect(
        watchParams({
          watchRegion: 'HU',
          providers: [8, 337],
          monetization: ['flatrate', 'free'],
        }),
      ).toEqual({
        watch_region: 'HU',
        with_watch_providers: '8|337',
        with_watch_monetization_types: 'flatrate|free',
      });
    });

    it('sends no watch parameters without a provider or availability selection', () => {
      expect(watchParams({ watchRegion: 'HU', providers: [] })).toEqual({});
    });
  });

  it('maps rating and runtime bounds', () => {
    expect(
      ratingAndRuntimeParams({
        maximumRating: 8,
        runtimeMin: 90,
        runtimeMax: 120,
      }),
    ).toEqual({
      'vote_average.lte': '8',
      'with_runtime.gte': '90',
      'with_runtime.lte': '120',
    });
  });

  it('detects requests that need discover instead of popular or search endpoints', () => {
    expect(hasDiscoverFilters({})).toBe(false);
    expect(hasDiscoverFilters({ providers: [] })).toBe(false);
    expect(hasDiscoverFilters({ releaseYearTo: 2020 })).toBe(true);
    expect(hasDiscoverFilters({ runtimeMin: 1 })).toBe(true);
    expect(hasDiscoverFilters({ monetization: ['rent'] })).toBe(true);
  });
});
