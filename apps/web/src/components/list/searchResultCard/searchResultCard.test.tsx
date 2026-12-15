import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { SearchResult } from '@movie-explorer/contracts';

import SearchResultCard, { hasMixedMovieAndSeries } from '.';

function renderCard(item: SearchResult, showMediaType = false) {
  return render(
    <MemoryRouter>
      <SearchResultCard item={item} showMediaType={showMediaType} />
    </MemoryRouter>
  );
}

test('shows the rating and the media type label in a mixed collection', () => {
  renderCard(
    {
      mediaType: 'movie',
      id: 1,
      title: 'Sample film',
      releaseDate: '2020-01-01',
      rating: 7.5,
    },
    true
  );

  expect(screen.getByText('7.5')).toBeInTheDocument();
  expect(screen.getByText('Movie')).toBeInTheDocument();
});

test('shows a person department without a media type label or genres', () => {
  const { container } = renderCard({
    mediaType: 'person',
    id: 2,
    name: 'Sample person',
    knownForDepartment: 'Acting',
  });

  expect(screen.getByText('Person / Acting')).toBeInTheDocument();
  expect(container.querySelector('.card__rating')).toBeNull();
});

test('labels Movie and Series only when one collection mixes both', () => {
  expect(
    hasMixedMovieAndSeries([{ mediaType: 'movie' }, { mediaType: 'tv' }])
  ).toBe(true);
  expect(
    hasMixedMovieAndSeries([{ mediaType: 'movie' }, { mediaType: 'movie' }])
  ).toBe(false);
  expect(
    hasMixedMovieAndSeries([{ mediaType: 'movie' }, { mediaType: 'person' }])
  ).toBe(false);
});
