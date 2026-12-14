import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { MemoryRouter, useParams as originalUseParams } from 'react-router';
import type { MovieDetails } from '@movie-explorer/contracts';

import Details from './details';
import {
  installMovieDetailsMocks,
  mockData,
} from '../../testUtils/movieDetailsSetup';
import {
  getMovie as originalGetMovie,
  getWatchProviders as originalGetWatchProviders,
  getRatings as originalGetRatings,
} from '../../util/apiUtils';

const getMovie = vi.mocked(originalGetMovie);
const getWatchProviders = vi.mocked(originalGetWatchProviders);
const getRatings = vi.mocked(originalGetRatings);
const useParams = vi.mocked(originalUseParams);

vi.mock('../../util/apiUtils');
vi.mock('react-router', async () => ({
  ...(await vi.importActual<typeof import('react-router')>('react-router')),
  useParams: vi.fn(),
  useNavigate: vi.fn(() => vi.fn()),
  Link: vi.fn(() => null),
}));

describe('<Details /> providers and ratings', () => {
  installMovieDetailsMocks();

  it.each(['network', 'http', 'invalid-response'] as const)(
    'keeps movie details available when the Watch Providers client fails: %s',
    async (failure) => {
      const actual = await vi.importActual<
        typeof import('../../util/apiUtils')
      >('../../util/apiUtils');
      getWatchProviders.mockImplementationOnce(actual.getWatchProviders);
      useParams.mockReturnValue({ movieId: '1234' });
      getMovie.mockResolvedValueOnce(mockData);
      const fetchMock = vi.fn<typeof fetch>();

      if (failure === 'network') {
        fetchMock.mockRejectedValue(new TypeError('private network details'));
      } else {
        fetchMock.mockResolvedValue(
          failure === 'http'
            ? new Response('private server error', { status: 502 })
            : Response.json({ providers: [{ id: 'invalid' }] })
        );
      }
      vi.stubGlobal('fetch', fetchMock);

      try {
        await act(async () => {
          render(
            <MemoryRouter>
              <Details />
            </MemoryRouter>
          );
        });

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(fetchMock).toHaveBeenCalledWith(
          'http://localhost:4000/api/v1/movies/1234/watch-providers',
          { signal: expect.any(AbortSignal) }
        );
        expect(
          screen.getByRole('heading', { name: mockData.title })
        ).toBeVisible();
        expect(
          screen.queryByRole('heading', { name: 'Where to watch' })
        ).toBeNull();
        expect(screen.queryByRole('alert')).toBeNull();
        expect(screen.queryByText(/private/)).toBeNull();
      } finally {
        vi.unstubAllGlobals();
      }
    }
  );

  it('starts providers independently and replaces only their skeleton when ready', async () => {
    useParams.mockReturnValue({ movieId: '1234' });
    let resolveMovie!: (movie: MovieDetails) => void;
    let resolveProviders!: (result: { providers: [] }) => void;
    getMovie.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveMovie = resolve;
      })
    );
    getWatchProviders.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveProviders = resolve;
      })
    );
    render(
      <MemoryRouter>
        <Details />
      </MemoryRouter>
    );

    expect(getWatchProviders).toHaveBeenCalledWith(
      'movies',
      1234,
      expect.any(AbortSignal)
    );

    await act(async () => resolveMovie(mockData));

    expect(screen.getByRole('heading', { name: mockData.title })).toBeVisible();
    expect(screen.getByLabelText('Loading watch providers')).toHaveAttribute(
      'aria-busy',
      'true'
    );
    expect(screen.queryByLabelText('Loading movie details')).toBeNull();

    await act(async () => resolveProviders({ providers: [] }));

    expect(screen.queryByLabelText('Loading watch providers')).toBeNull();
    expect(screen.getByRole('heading', { name: mockData.title })).toBeVisible();
  });

  it('retries a failed provider section without reloading metadata and retains focus during retry', async () => {
    useParams.mockReturnValue({ movieId: '1234' });
    getMovie.mockResolvedValueOnce(mockData);
    let resolveRetry!: (result: { providers: [] }) => void;
    getWatchProviders
      .mockRejectedValueOnce(new Error('Unavailable'))
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveRetry = resolve;
        })
      );
    render(
      <MemoryRouter>
        <Details />
      </MemoryRouter>
    );
    const retry = await screen.findByRole('button', {
      name: 'Retry watch providers',
    });
    retry.focus();
    fireEvent.click(retry);

    expect(retry).toHaveFocus();
    expect(retry).toHaveAttribute('aria-disabled', 'true');

    fireEvent.click(retry);

    expect(getWatchProviders).toHaveBeenCalledTimes(2);

    await act(async () => resolveRetry({ providers: [] }));

    expect(
      screen.queryByRole('button', { name: 'Retry watch providers' })
    ).toBeNull();
    expect(screen.getByRole('main')).toHaveFocus();
    expect(getMovie).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('heading', { name: mockData.title })).toBeVisible();
  });

  it('aborts an old provider request on navigation and ignores its late failure', async () => {
    useParams.mockReturnValue({ movieId: '1234' });
    getMovie.mockResolvedValue(mockData);
    let rejectOld!: (error: Error) => void;
    getWatchProviders.mockReturnValueOnce(
      new Promise((_, reject) => {
        rejectOld = reject;
      })
    );
    const { rerender } = render(
      <MemoryRouter>
        <Details />
      </MemoryRouter>
    );
    await screen.findByRole('heading', { name: mockData.title });
    const oldSignal = getWatchProviders.mock.calls[0][2];
    useParams.mockReturnValue({ movieId: '969681' });
    getMovie.mockResolvedValueOnce({
      ...mockData,
      id: 969681,
      title: 'New movie',
    });
    rerender(
      <MemoryRouter>
        <Details />
      </MemoryRouter>
    );
    await screen.findByRole('heading', { name: 'New movie' });

    expect(oldSignal.aborted).toBe(true);

    await act(async () => rejectOld(new Error('Late failure')));

    expect(screen.getByRole('heading', { name: 'New movie' })).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Retry watch providers' })
    ).toBeNull();
    expect(screen.queryByLabelText('Loading watch providers')).toBeNull();
  });

  it('loads unified ratings independently and silently keeps primary ratings after a request failure', async () => {
    useParams.mockReturnValue({ movieId: '1234' });
    getMovie.mockResolvedValue(mockData);
    getRatings
      .mockRejectedValueOnce(new Error('ratings unavailable'))
      .mockResolvedValueOnce({
        tmdb: { status: 'available', score: 8.5, voteCount: null },
        imdb: { status: 'available', score: 7.9, voteCount: null },
      });

    render(
      <MemoryRouter>
        <Details />
      </MemoryRouter>
    );
    await screen.findByRole('heading', { name: 'Sample Movie' });

    expect(
      await screen.findByLabelText('TMDB rating: 8.5 out of 10')
    ).toBeInTheDocument();
    expect(getMovie).toHaveBeenCalledTimes(1);
    expect(getRatings).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Retry ratings' })).toBeNull();
    expect(screen.queryByText(/ratings could not be loaded/i)).toBeNull();
    expect(getMovie).toHaveBeenCalledTimes(1);
    expect(getRatings).toHaveBeenCalledTimes(1);
  });

  it('hides ratings from the previous movie while the next rating request is pending', async () => {
    useParams.mockReturnValue({ movieId: '1234' });
    getMovie.mockImplementation(async (id) => ({
      ...mockData,
      id,
      title: `Movie ${id}`,
      rating: new Map([
        [1234, 8.5],
        [5678, 6.2],
        [7890, 9.1],
      ]).get(id),
    }));
    let finishObsolete:
      | ((value: {
          tmdb: { status: 'missing' };
          imdb: { status: 'available'; score: number; voteCount: null };
        }) => void)
      | undefined;
    getRatings
      .mockResolvedValueOnce({
        tmdb: { status: 'available', score: 8.5, voteCount: null },
        imdb: { status: 'available', score: 7.9, voteCount: null },
      })
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finishObsolete = resolve;
        })
      )
      .mockReturnValueOnce(new Promise(() => {}));

    const { rerender } = render(
      <MemoryRouter>
        <Details />
      </MemoryRouter>
    );

    expect(
      await screen.findByLabelText('IMDb rating: 7.9 out of 10')
    ).toBeInTheDocument();

    useParams.mockReturnValue({ movieId: '5678' });
    rerender(
      <MemoryRouter>
        <Details />
      </MemoryRouter>
    );

    await waitFor(() => expect(getRatings).toHaveBeenCalledTimes(2));
    const obsoleteSignal = getRatings.mock.calls[1][2];

    useParams.mockReturnValue({ movieId: '7890' });
    rerender(
      <MemoryRouter>
        <Details />
      </MemoryRouter>
    );

    await waitFor(() => expect(getRatings).toHaveBeenCalledTimes(3));
    await screen.findByRole('heading', { name: 'Movie 7890' });

    expect(screen.getByLabelText('TMDB rating: 9.1 out of 10')).toBeVisible();
    expect(screen.queryByLabelText('TMDB rating: 8.5 out of 10')).toBeNull();
    expect(obsoleteSignal.aborted).toBe(true);

    await act(async () => {
      finishObsolete?.({
        tmdb: { status: 'missing' },
        imdb: { status: 'available', score: 5, voteCount: null },
      });
    });

    expect(screen.queryByLabelText(/^IMDb rating:/)).not.toBeInTheDocument();
  });
});
