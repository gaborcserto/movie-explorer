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

test('passes responsive poster candidates to the shared card image', () => {
  const { container } = renderCard({
    mediaType: 'movie',
    id: 3,
    title: 'Responsive film',
    posterUrl: 'https://image.test/w500/poster.jpg',
    posterSrcSet:
      'https://image.test/w342/poster.jpg 342w, https://image.test/w780/poster.jpg 780w',
  });
  const image = container.querySelector('.card__image__img');

  expect(image).toHaveAttribute(
    'srcset',
    'https://image.test/w342/poster.jpg 342w, https://image.test/w500/poster.jpg 500w, https://image.test/w780/poster.jpg 780w'
  );
  expect(image).toHaveAttribute('sizes', 'auto, 300px');
});

test('passes responsive profile candidates to the shared card image', () => {
  const { container } = renderCard({
    mediaType: 'person',
    id: 4,
    name: 'Responsive person',
    profileUrl: 'https://image.test/w500/profile.jpg',
    profileSrcSet:
      'https://image.test/w185/profile.jpg 1x, https://image.test/h632/profile.jpg 2x',
  });
  const image = container.querySelector('.card__image__img');

  expect(image).toHaveAttribute(
    'srcset',
    'https://image.test/w185/profile.jpg 1x, https://image.test/h632/profile.jpg 2x'
  );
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
