import { render, screen, waitFor, within } from '@testing-library/react';
import type { MovieListResponse } from '@movie-explorer/contracts';
import { MemoryRouter, Route, Routes } from 'react-router';

import List from './list';
import usePreferencesStore from '../../features/preferences/preferencesStore';
import useBrowsingPreferences from '../../features/preferences/browsingPreferences';
import { useLibraryStore } from '../../features/library/libraryStore';
import { getMovies, getStreamingProviders } from '../../util/apiUtils';

vi.mock('../../util/apiUtils');

const movieId = (page: number, index: number) => (page - 1) * 10 + index + 1;

const page = (number: number, totalPages = 3): MovieListResponse => ({
  movies: Array.from({ length: 10 }, (_, index) => ({
    id: movieId(number, index),
    title: `Film ${movieId(number, index)}`,
    posterUrl: `/poster-${movieId(number, index)}.jpg`,
    genres: [],
  })),
  totalResults: 30,
  page: number,
  totalPages,
});

function renderMovies(initialEntry: string) {
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/search/:searchQuery?" element={<List />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  localStorage.clear();
  usePreferencesStore.setState({
    preferences: { language: 'en-US', region: 'HU', newsEnabled: true },
  });
  useBrowsingPreferences.setState({
    hideWatched: false,
    servicesByRegion: {},
    persistenceFailed: false,
  });
  useLibraryStore.setState({ items: {}, persistenceWarning: null });
  vi.mocked(getMovies).mockReset();
  vi.mocked(getStreamingProviders).mockReset();
  vi.mocked(getStreamingProviders).mockResolvedValue([]);
});

test('hides watched movies and fetches the next page when they leave a short page', async () => {
  for (const id of [1, 2, 3, 4]) {
    useLibraryStore
      .getState()
      .add({ mediaType: 'movie', id, title: `Film ${id}` }, 'watched');
  }
  useBrowsingPreferences.setState({ hideWatched: true });
  vi.mocked(getMovies).mockImplementation(async (params) =>
    params.page === 2 ? page(2) : page(1)
  );

  renderMovies('/search?sorting=popularity');

  expect(await screen.findByRole('link', { name: 'Film 11' })).toBeVisible();
  expect(screen.queryByRole('link', { name: 'Film 1' })).toBeNull();
  expect(screen.queryByRole('link', { name: 'Film 5' })).not.toBeNull();
  expect(getMovies).toHaveBeenCalledWith(
    expect.objectContaining({ page: 2 }),
    expect.any(AbortSignal)
  );
});

test('sends manual provider picks with the header region they were chosen in', async () => {
  vi.mocked(getMovies).mockResolvedValue(page(1));

  renderMovies('/search?providers=337,8&providerRegion=HU&availability=ads');

  await screen.findByRole('link', { name: 'Film 1' });

  expect(getMovies).toHaveBeenCalledWith(
    expect.objectContaining({
      providers: [8, 337],
      monetization: ['ads'],
      watchRegion: 'HU',
    }),
    expect.any(AbortSignal)
  );
});

test('ignores provider picks chosen for another region instead of applying them', async () => {
  vi.mocked(getMovies).mockResolvedValue(page(1));

  renderMovies('/search?providers=8&providerRegion=US');

  await screen.findByRole('link', { name: 'Film 1' });

  expect(vi.mocked(getMovies).mock.calls[0][0]).not.toHaveProperty('providers');
  expect(vi.mocked(getMovies).mock.calls[0][0]).not.toHaveProperty(
    'watchRegion'
  );
});

test('My Services scopes the request to the saved services for the header region', async () => {
  useBrowsingPreferences.setState({ servicesByRegion: { HU: [8] } });
  vi.mocked(getMovies).mockResolvedValue(page(1));

  renderMovies('/search?services=mine');

  await screen.findByRole('link', { name: 'Film 1' });

  expect(getMovies).toHaveBeenCalledWith(
    expect.objectContaining({ providers: [8], watchRegion: 'HU' }),
    expect.any(AbortSignal)
  );
});

test('an empty My Services selection shows guidance and never requests unfiltered movies', async () => {
  useBrowsingPreferences.setState({ servicesByRegion: { HU: [] } });

  renderMovies('/search?services=mine');

  expect(
    await screen.findByText(
      'No services are saved for HU. Choose services under My services in the menu.'
    )
  ).toBeVisible();
  expect(getMovies).not.toHaveBeenCalled();
});

test('My Services waits for the regional catalog when the region has no saved list yet', async () => {
  vi.mocked(getStreamingProviders).mockResolvedValue([
    { id: 8, name: 'Netflix' },
  ]);
  vi.mocked(getMovies).mockResolvedValue(page(1));

  renderMovies('/search?services=mine');

  await waitFor(() =>
    expect(getStreamingProviders).toHaveBeenCalledWith(
      'HU',
      expect.any(AbortSignal)
    )
  );
  expect(await screen.findByRole('link', { name: 'Film 1' })).toBeVisible();
  expect(useBrowsingPreferences.getState().servicesByRegion.HU).toEqual([8]);
  expect(within(document.body).queryByText(/No services are saved/)).toBeNull();
});

test('sends release year bounds only for the ends that are explicitly restricted', async () => {
  vi.mocked(getMovies).mockResolvedValue(page(1));

  renderMovies('/search?yearFrom=1918&yearTo=2030');

  await screen.findByRole('link', { name: 'Film 1' });

  expect(getMovies).toHaveBeenCalledWith(
    expect.objectContaining({ releaseYearFrom: '1918', releaseYearTo: '2030' }),
    expect.any(AbortSignal)
  );
});

test('an unrestricted year range sends neither bound', async () => {
  vi.mocked(getMovies).mockResolvedValue(page(1));

  renderMovies('/search');

  await screen.findByRole('link', { name: 'Film 1' });

  expect(vi.mocked(getMovies).mock.calls[0][0]).not.toHaveProperty(
    'releaseYearFrom'
  );
  expect(vi.mocked(getMovies).mock.calls[0][0]).not.toHaveProperty(
    'releaseYearTo'
  );
});
