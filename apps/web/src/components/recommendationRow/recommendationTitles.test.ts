import type { RecommendationTitle } from '@movie-explorer/contracts';

import visibleRecommendationTitles from './recommendationTitles';
import type { RecommendationSource } from './useRecommendationResource';

const movie = (id: number, posterUrl = `/movie-${id}.jpg`) =>
  ({
    mediaType: 'movie',
    id,
    title: `Movie ${id}`,
    posterUrl,
  }) satisfies RecommendationTitle;

const series = (id: number, posterUrl = `/series-${id}.jpg`) =>
  ({
    mediaType: 'tv',
    id,
    title: `Series ${id}`,
    posterUrl,
  }) satisfies RecommendationTitle;

const popularMovies: RecommendationSource = { category: 'popular-movies' };

function idsOf(titles: RecommendationTitle[]) {
  return titles.map((title) => `${title.mediaType}:${title.id}`);
}

it('keeps a Series whose numeric ID matches an excluded Movie', () => {
  const source: RecommendationSource = {
    category: 'popular-series',
    preferences: {
      mediaType: 'movie',
      favoriteIds: [],
      excludedIds: [5],
    },
  };

  const visible = visibleRecommendationTitles(
    [movie(5), series(5)],
    source,
    false
  );

  expect(idsOf(visible)).toEqual(['tv:5']);
});

it('hides a same-numbered Movie only when the source is that Movie', () => {
  const source: RecommendationSource = {
    resource: 'series',
    id: 5,
    kind: 'similar',
  };

  const visible = visibleRecommendationTitles(
    [movie(5), series(5)],
    source,
    false
  );

  expect(idsOf(visible)).toEqual(['movie:5']);
});

it('keeps each duplicate identity once at its first ranked position', () => {
  const visible = visibleRecommendationTitles(
    [movie(2), movie(1), movie(2), series(2), series(2)],
    popularMovies,
    false
  );

  expect(idsOf(visible)).toEqual(['movie:2', 'movie:1', 'tv:2']);
});

it('drops poster-less titles unless the source allows missing posters', () => {
  const titles = [movie(1, ''), movie(2, '   '), movie(3)];

  expect(
    idsOf(visibleRecommendationTitles(titles, popularMovies, false))
  ).toEqual(['movie:3']);
  expect(
    idsOf(visibleRecommendationTitles(titles, popularMovies, true))
  ).toEqual(['movie:1', 'movie:2', 'movie:3']);
});

it('keeps poster-less collection members', () => {
  const source: RecommendationSource = {
    resource: 'movies',
    id: 1,
    kind: 'collection',
  };

  const visible = visibleRecommendationTitles(
    [movie(2, ''), movie(3)],
    source,
    false
  );

  expect(idsOf(visible)).toEqual(['movie:2', 'movie:3']);
});

it('returns an empty list when there is nothing to show', () => {
  expect(visibleRecommendationTitles([], popularMovies, false)).toEqual([]);
});
