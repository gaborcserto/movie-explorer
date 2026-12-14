import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { MovieSummary } from '@movie-explorer/contracts';

import Card, { CardRating } from './card';

const mockMovie: MovieSummary = {
  id: 1234,
  title: 'Glenroy Brothers (Comic Boxing)',
  releaseDate: '1894-10-06',
  posterUrl: '/sample.jpg',
  posterSrcSet: '/small.jpg 1x, /large.jpg 2x, /original.jpg 3x',
  genres: ['Documentary', 'Comedy'],
};

function posterImage(title: string) {
  const image = screen
    .getByRole('link', { name: title })
    .closest('article')
    ?.querySelector('img');

  if (!image) {
    throw new Error(`No poster image for ${title}`);
  }

  return image;
}

describe('<Card />', () => {
  it('preserves search context and genre navigation by default', () => {
    render(
      <MemoryRouter initialEntries={['/search?sorting=title&filter=comedy']}>
        <Card movie={mockMovie} />
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: mockMovie.title })).toHaveAttribute(
      'href',
      '/movie/1234?sorting=title&filter=comedy'
    );
    expect(screen.getByRole('link', { name: 'Documentary' })).toHaveAttribute(
      'href',
      '/search?sorting=title&filter=documentary'
    );
  });

  it('accepts an explicit destination, subtitle, and static genres', () => {
    render(
      <MemoryRouter
        initialEntries={[
          '/person/42?personView=crew&personRole=job%3ADirector',
        ]}
      >
        <Card
          movie={mockMovie}
          destination="/movie/1234"
          subtitle="Director"
          genreNavigation={false}
        />
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: mockMovie.title })).toHaveAttribute(
      'href',
      '/movie/1234'
    );
    expect(screen.getByText('Director')).toBeVisible();
    expect(screen.getByText('Documentary, Comedy')).toBeVisible();
    expect(screen.getByText('Documentary, Comedy')).toHaveClass(
      'card__type--static'
    );
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('renders long titles, year, and genres without mutation actions', () => {
    render(
      <MemoryRouter>
        <Card movie={mockMovie} />
      </MemoryRouter>
    );

    const movieLink = screen.getByRole('link', { name: mockMovie.title });

    expect(movieLink).toBeVisible();
    expect(movieLink).toHaveAttribute('href', '/movie/1234');
    expect(screen.getByText('1894')).toBeVisible();
    expect(screen.getByText('Documentary')).toBeVisible();
    expect(screen.getByText('Comedy')).toBeVisible();
    expect(screen.queryByRole('button')).toBeNull();
    expect(posterImage(mockMovie.title)).toHaveAttribute(
      'srcset',
      '/small.jpg 1x, /large.jpg 2x'
    );
    expect(posterImage(mockMovie.title)).toHaveAttribute('loading', 'lazy');
    expect(posterImage(mockMovie.title)).toHaveAttribute(
      'sizes',
      'auto, 300px'
    );
    expect(posterImage(mockMovie.title)).toHaveAttribute('decoding', 'async');
  });

  it('keeps the critical poster eager with a bounded display source', () => {
    render(
      <MemoryRouter>
        <Card movie={mockMovie} loading="eager" />
      </MemoryRouter>
    );

    const image = posterImage(mockMovie.title);

    expect(image).toHaveAttribute('loading', 'eager');
    expect(image).toHaveAttribute('sizes', '300px');
    expect(image.getAttribute('srcset')).not.toContain('/original.jpg');
  });

  it('renders a movie without optional release date metadata', () => {
    const { releaseDate: _releaseDate, ...movieWithoutReleaseDate } = mockMovie;

    render(
      <MemoryRouter>
        <Card movie={movieWithoutReleaseDate} />
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: mockMovie.title })).toBeVisible();
    expect(screen.getByText(mockMovie.title)).toBeVisible();
    expect(screen.queryByText('1894')).not.toBeInTheDocument();
  });
});

test.each([0, -1, 10.1, Number.NaN, Number.POSITIVE_INFINITY, null, undefined])(
  'does not render invalid or unavailable card rating %s',
  (rating) => {
    const { container } = render(<CardRating rating={rating} />);

    expect(container).toBeEmptyDOMElement();
  }
);

test('renders a star and one-decimal accessible TMDB rating', () => {
  render(<CardRating rating={7.5} />);

  expect(screen.getByText('TMDB rating: 7.5 out of 10')).toBeVisible();
  expect(screen.getByText('7.5')).toBeVisible();
  expect(
    screen
      .getByText('TMDB rating: 7.5 out of 10')
      .closest('p')
      ?.querySelector('svg')
  ).toHaveAttribute('aria-hidden', 'true');
});
