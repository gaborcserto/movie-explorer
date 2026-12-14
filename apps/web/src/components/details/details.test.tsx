import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useParams as originalUseParams } from 'react-router';
import type { MovieDetails } from '@movie-explorer/contracts';

import Details from './details';
import { DetailsLowerContent } from './detailsContent';
import { useLibraryStore } from '../../features/library/libraryStore';
import {
  installMovieDetailsMocks,
  mockData,
} from '../../testUtils/movieDetailsSetup';
import {
  getMovie as originalGetMovie,
  getWatchProviders as originalGetWatchProviders,
  isNotFoundError as originalIsNotFoundError,
} from '../../util/apiUtils';

const getMovie = vi.mocked(originalGetMovie);
const getWatchProviders = vi.mocked(originalGetWatchProviders);
const isNotFoundError = vi.mocked(originalIsNotFoundError);
const useParams = vi.mocked(originalUseParams);

vi.mock('../../util/apiUtils');
vi.mock('react-router', async () => ({
  ...(await vi.importActual<typeof import('react-router')>('react-router')),
  useParams: vi.fn(),
  useNavigate: vi.fn(() => vi.fn()),
  Link: vi.fn(() => null),
}));

installMovieDetailsMocks();

describe('<Details />', () => {
  it('renders Movie actions and refreshes only an existing saved snapshot', async () => {
    useLibraryStore.getState().add(
      {
        mediaType: 'movie',
        id: mockData.id,
        title: 'Old title',
        posterUrl: '/old.jpg',
        releaseDate: '2010-01-01',
      },
      'watched'
    );
    useLibraryStore.getState().add(
      {
        mediaType: 'movie',
        id: mockData.id,
        title: 'Old title',
        posterUrl: '/old.jpg',
        releaseDate: '2010-01-01',
      },
      'favorites'
    );
    useParams.mockReturnValue({ movieId: '1234' });
    getMovie.mockResolvedValueOnce(mockData);

    render(
      <MemoryRouter>
        <Details />
      </MemoryRouter>
    );

    expect(
      await screen.findByRole('button', {
        name: 'Favorites: Sample Movie',
      })
    ).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByRole('button', { name: 'Watched: Sample Movie' })
    ).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(
      screen.getByRole('button', { name: 'Watchlist: Sample Movie' })
    );
    expect(
      screen.getByRole('button', { name: 'Watchlist: Sample Movie' })
    ).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(
      screen.getByRole('button', { name: 'Watchlist: Sample Movie' })
    );
    expect(
      screen.getByRole('button', { name: 'Watchlist: Sample Movie' })
    ).toHaveAttribute('aria-pressed', 'false');

    await waitFor(() =>
      expect(useLibraryStore.getState().items['movie:1234']).toMatchObject({
        title: 'Sample Movie',
        posterUrl: '/sample.jpg',
        year: 2021,
        collections: { watched: true, favorites: true },
      })
    );
  });

  it('displays the loading component while fetching data', async () => {
    useParams.mockReturnValue({ movieId: '1234' });
    let resolveMovie!: (movie: MovieDetails) => void;
    getMovie.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveMovie = resolve;
      })
    );

    const { unmount } = render(
      <MemoryRouter>
        <Details />
      </MemoryRouter>
    );

    expect(screen.getByLabelText('Loading movie details')).toHaveAttribute(
      'aria-busy',
      'true'
    );
    expect(
      screen.getByLabelText('Loading movie details').querySelector('.skeleton')
    ).toBeInTheDocument();
    expect(document.title).toBe('Loading movie | Movie Explorer');
    expect(screen.getByRole('main')).toHaveFocus();
    unmount();
    await act(async () => resolveMovie(mockData));
  });

  it('displays movie data once it is fetched', async () => {
    useParams.mockReturnValue({ movieId: '1234' });
    getMovie.mockResolvedValueOnce(mockData);
    getWatchProviders.mockResolvedValueOnce({
      providers: [
        {
          id: 8,
          name: 'Netflix',
          category: 'streaming',
          region: 'US',
        },
      ],
    });

    render(
      <MemoryRouter>
        <Details />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Sample Movie')).toBeInTheDocument();
      expect(screen.getByText(8.5)).toBeInTheDocument();
      expect(screen.getByText('Drama, Action')).toBeInTheDocument();
      expect(screen.getByText('2021')).toBeInTheDocument();
      expect(screen.getByText('120 min')).toBeInTheDocument();
    });

    expect(screen.getByRole('heading', { name: 'Overview' })).toBeVisible();

    const movieTitle = screen.getByRole('heading', { name: mockData.title });
    const actions = screen.getByRole('button', {
      name: 'Favorites: Sample Movie',
    });
    const firstFact = screen.getByText('2021');
    const overview = screen.getByRole('heading', { name: 'Overview' });
    const information = screen.getByRole('heading', {
      name: 'Movie information',
    });
    const providers = screen.getByRole('heading', { name: /Where to watch/i });

    expect(movieTitle.compareDocumentPosition(actions)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(movieTitle.compareDocumentPosition(firstFact)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(firstFact.compareDocumentPosition(actions)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(firstFact.compareDocumentPosition(overview)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(overview.compareDocumentPosition(information)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(information.compareDocumentPosition(providers)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(screen.queryByText('Director Name')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Actor One' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Credits' })).toBeNull();
    expect(getMovie).toHaveBeenCalledWith(1234, expect.any(AbortSignal));
    expect(screen.getAllByRole('main')).toHaveLength(1);

    const main = screen.getByRole('main');

    expect(main).toHaveFocus();
    expect(
      within(main).getByRole('heading', { name: mockData.title })
    ).toBeVisible();
    expect(
      within(main).getByRole('heading', { name: 'Overview' })
    ).toBeVisible();
    expect(
      within(main).queryByRole('button', {
        name: 'Search movies, series and people',
      })
    ).toBeNull();

    await waitFor(() =>
      expect(document.title).toBe('Sample Movie | Movie Explorer')
    );
  });

  it('keeps a long title readable and omits an empty genre row', async () => {
    const description =
      'A complete overview with enough text to remain uncut. '.repeat(12);
    useParams.mockReturnValue({ movieId: '1234' });
    getMovie.mockResolvedValueOnce({
      ...mockData,
      title: 'A Movie Title That Needs To Wrap Across Several Lines',
      genres: [],
      description,
    });

    render(
      <MemoryRouter>
        <Details />
      </MemoryRouter>
    );

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'A Movie Title That Needs To Wrap Across Several Lines',
      })
    ).toBeInTheDocument();
    expect(document.querySelector('.movie-details__genre')).toBeNull();
    expect(
      document.querySelector('.movie-details__overview')?.textContent
    ).toBe(description);
    expect(
      screen.queryByRole('button', { name: /^(Show more|Show less)$/i })
    ).toBeNull();
  });

  it('handles errors and shows an error message when fetching fails', async () => {
    useParams.mockReturnValue({ movieId: '12' });
    getMovie.mockRejectedValueOnce(new Error('Failed to fetch'));
    render(
      <MemoryRouter>
        <Details />
      </MemoryRouter>
    );
    await waitFor(() =>
      expect(screen.getByText('Something went wrong')).toBeInTheDocument()
    );

    expect(
      screen.getByText("We couldn't load this information. Please try again.")
    ).toBeInTheDocument();
    expect(screen.queryByText('Failed to fetch')).not.toBeInTheDocument();
  });

  it('shows a not-found state for missing movies', async () => {
    useParams.mockReturnValue({ movieId: '404' });
    isNotFoundError.mockReturnValue(true);
    getMovie.mockRejectedValueOnce(new Error('Movie not found'));

    render(
      <MemoryRouter>
        <Details />
      </MemoryRouter>
    );

    expect(await screen.findByText('Movie not found')).toBeInTheDocument();
    expect(
      screen.getByText('We could not find that movie.')
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /try again/i })).toBeNull();
  });

  it.each([
    'unknown',
    '1e3',
    '0x10',
    '-1',
    '1.5',
    '0',
    '9007199254740992',
    ' 42',
  ])('shows an invalid-ID state for %s', async (movieId) => {
    useParams.mockReturnValue({ movieId });

    render(
      <MemoryRouter>
        <Details />
      </MemoryRouter>
    );

    expect(await screen.findByText('Invalid movie ID')).toBeInTheDocument();
    expect(getMovie).not.toHaveBeenCalled();
  });

  it('retries loading movie details from a generic error state', async () => {
    const user = userEvent.setup();

    useParams.mockReturnValue({ movieId: '1234' });
    getMovie
      .mockRejectedValueOnce(new Error('Failed to fetch'))
      .mockResolvedValueOnce(mockData);

    render(
      <MemoryRouter>
        <Details />
      </MemoryRouter>
    );

    await screen.findByText('Something went wrong');
    await user.click(screen.getByRole('button', { name: /try again/i }));

    expect(await screen.findByText('Sample Movie')).toBeInTheDocument();
    expect(getMovie).toHaveBeenCalledTimes(2);
  });

  it('shows a failed media response as an error and restores media on manual retry', async () => {
    const user = userEvent.setup();
    useParams.mockReturnValue({ movieId: '969681' });
    getMovie
      .mockRejectedValueOnce(new Error('API request failed with status 502'))
      .mockResolvedValueOnce({
        ...mockData,
        photos: [{ thumbnailUrl: '/still.jpg', fullUrl: '/original.jpg' }],
        videos: [{ name: 'Trailer', url: 'https://www.youtube.com/watch?v=1' }],
      });

    render(
      <MemoryRouter>
        <Details />
      </MemoryRouter>
    );

    expect(await screen.findByText('Something went wrong')).toBeVisible();
    expect(screen.queryByRole('tab', { name: 'Backdrops' })).toBeNull();
    expect(getMovie).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: /try again/i }));

    expect(
      await screen.findByRole('tab', { name: 'Backdrops' })
    ).toHaveAttribute('aria-selected', 'true');

    await user.click(screen.getByRole('tab', { name: 'Videos & Trailers' }));

    expect(screen.getByRole('link', { name: 'Trailer' })).toBeVisible();
    expect(getMovie).toHaveBeenCalledTimes(2);
  });

  it('ignores stale details when navigating to another movie', async () => {
    let resolvePrevious: (movie: MovieDetails) => void = () => {};
    useParams.mockReturnValue({ movieId: '1234' });
    getMovie.mockReturnValueOnce(
      new Promise((resolve) => {
        resolvePrevious = resolve;
      })
    );
    const { rerender } = render(
      <MemoryRouter>
        <Details />
      </MemoryRouter>
    );

    useParams.mockReturnValue({ movieId: '969681' });
    getMovie.mockResolvedValueOnce({
      ...mockData,
      id: 969681,
      title: 'Current movie',
      photos: [{ thumbnailUrl: '/current.jpg', fullUrl: '/original.jpg' }],
    });
    rerender(
      <MemoryRouter>
        <Details />
      </MemoryRouter>
    );
    await screen.findByRole('heading', { name: 'Current movie' });

    await act(async () => resolvePrevious(mockData));

    expect(
      screen.getByRole('heading', { name: 'Current movie' })
    ).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Backdrops' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.queryByRole('heading', { name: 'Sample Movie' })).toBeNull();
    expect(document.title).toBe('Current movie | Movie Explorer');
    expect(screen.getByRole('main')).toHaveFocus();
  });
});

test('movie retry requests cannot change the title or focus after leaving', async () => {
  document.title = 'Movie Explorer';
  useParams.mockReturnValue({ movieId: '1234' });
  let resolveRetry!: (movie: MovieDetails) => void;
  getMovie
    .mockRejectedValueOnce(new Error('Network failed'))
    .mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRetry = resolve;
      })
    );
  const { unmount } = render(
    <MemoryRouter>
      <Details />
    </MemoryRouter>
  );
  await screen.findByText('Something went wrong');

  expect(document.title).toBe('Something went wrong | Movie Explorer');
  expect(screen.getByRole('main')).toHaveFocus();

  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

  expect(document.title).toBe('Loading movie | Movie Explorer');

  unmount();
  const destination = document.createElement('button');
  document.body.append(destination);
  destination.focus();
  await act(async () => {
    resolveRetry(mockData);
  });

  expect(document.title).toBe('Movie Explorer');
  expect(destination).toHaveFocus();

  destination.remove();
});

test('photo names and full-image viewing survive missing or failed thumbnails', async () => {
  render(
    <DetailsLowerContent
      movieData={{
        ...mockData,
        photos: [
          { thumbnailUrl: '/broken.jpg', fullUrl: '/full.jpg', alt: '' },
          { thumbnailUrl: '', fullUrl: '/second-full.jpg' },
          { thumbnailUrl: '/orphan.jpg', fullUrl: '' },
        ],
      }}
    />
  );
  const photo = screen.getByRole('button', {
    name: 'View Sample Movie backdrop 1',
  });
  fireEvent.error(photo.querySelector('img')!);

  expect(photo.querySelector('img')).toBeNull();
  expect(photo.querySelector('.image-placeholder')).not.toBeNull();
  expect(
    screen.getByRole('button', { name: 'View Sample Movie backdrop 2' })
  ).toBeVisible();
  expect(document.querySelector('img[src="/orphan.jpg"]')).toBeNull();

  await userEvent.click(photo);

  expect(screen.getByRole('dialog').querySelector('img')).toHaveAttribute(
    'src',
    '/full.jpg'
  );
});

test('missing movies keep a useful landmark and document title', async () => {
  useParams.mockReturnValue({ movieId: '404' });
  isNotFoundError.mockReturnValue(true);
  getMovie.mockRejectedValueOnce(new Error('Not found'));
  render(
    <MemoryRouter>
      <Details />
    </MemoryRouter>
  );
  await screen.findByText('Movie not found');
  await waitFor(() =>
    expect(document.title).toBe('Movie not found | Movie Explorer')
  );

  expect(screen.getByRole('main')).toHaveFocus();
});
