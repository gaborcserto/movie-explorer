import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router';
import type { MovieDetails, PersonDetails } from '@movie-explorer/contracts';

import Details from '../../components/details/details';
import PersonPage from '../../pages/personPage/personPage';
import {
  installMovieDetailsMocks,
  mockData,
} from '../../testUtils/movieDetailsSetup';
import { ApiRequestError } from '../../util/apiErrors';
import { getMovie, getPerson, isNotFoundError } from '../../util/apiUtils';
import useRecentlyViewedStore from './recentlyViewedStore';

vi.mock('../../util/apiUtils');

installMovieDetailsMocks();

const person: PersonDetails = {
  id: 42,
  name: 'Ada Example',
  knownForDepartment: 'Acting',
  profileUrl: '/ada.jpg',
  filmography: [],
};

function renderDetailRoutes(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Link to="/movie/2">Second movie</Link>
      <Routes>
        <Route path="/movie/:movieId" element={<Details />} />
        <Route path="/person/:id" element={<PersonPage />} />
      </Routes>
    </MemoryRouter>
  );
}

function historyIds() {
  return useRecentlyViewedStore
    .getState()
    .items.map((item) => `${item.mediaType}:${item.id}`);
}

beforeEach(() => {
  localStorage.clear();
  useRecentlyViewedStore.setState({ items: [] });
});

describe('recording detail pages in recently viewed', () => {
  it('records a loaded Movie with only the fields its card renders', async () => {
    vi.mocked(getMovie).mockResolvedValue(mockData);

    renderDetailRoutes('/movie/1234');

    await waitFor(() =>
      expect(useRecentlyViewedStore.getState().items).toHaveLength(1)
    );
    expect(useRecentlyViewedStore.getState().items).toEqual([
      {
        mediaType: 'movie',
        id: 1234,
        title: 'Sample Movie',
        posterUrl: '/sample.jpg',
        releaseDate: '2021-01-01',
        rating: 8.5,
        language: 'en-US',
      },
    ]);
  });

  it('records a loaded Person as a person entry', async () => {
    vi.mocked(getPerson).mockResolvedValue(person);

    renderDetailRoutes('/person/42');

    await waitFor(() =>
      expect(useRecentlyViewedStore.getState().items).toEqual([
        {
          mediaType: 'person',
          id: 42,
          name: 'Ada Example',
          profileUrl: '/ada.jpg',
          knownForDepartment: 'Acting',
          language: 'en-US',
        },
      ])
    );
  });

  it('does not record a Movie that is not found', async () => {
    vi.mocked(getMovie).mockRejectedValue(
      new ApiRequestError('not-found', 404)
    );
    vi.mocked(isNotFoundError).mockReturnValue(true);

    renderDetailRoutes('/movie/999');

    expect(await screen.findAllByText('Movie not found')).not.toHaveLength(0);
    expect(useRecentlyViewedStore.getState().items).toEqual([]);
  });

  it('does not record a Movie whose request failed', async () => {
    vi.mocked(getMovie).mockRejectedValue(new ApiRequestError('network'));

    renderDetailRoutes('/movie/1234');

    expect(
      await screen.findByRole('button', { name: 'Try again' })
    ).toBeVisible();
    expect(useRecentlyViewedStore.getState().items).toEqual([]);
  });

  it('does not request or record an invalid Movie identifier', () => {
    renderDetailRoutes('/movie/not-a-number');

    expect(getMovie).not.toHaveBeenCalled();
    expect(useRecentlyViewedStore.getState().items).toEqual([]);
  });

  it('ignores a late response for a Movie the reader already navigated away from', async () => {
    const pendingMovies = new Map<number, (movie: MovieDetails) => void>();
    vi.mocked(getMovie).mockImplementation(
      (id) =>
        new Promise<MovieDetails>((resolve) => {
          pendingMovies.set(id, resolve);
        })
    );
    const user = userEvent.setup();
    renderDetailRoutes('/movie/1234');

    await user.click(screen.getByRole('link', { name: 'Second movie' }));
    await act(async () => {
      pendingMovies.get(2)?.({ ...mockData, id: 2, title: 'Second movie' });
    });
    await act(async () => {
      pendingMovies.get(1234)?.(mockData);
    });

    expect(historyIds()).toEqual(['movie:2']);
  });
});
