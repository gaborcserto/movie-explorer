import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vite-plus/test';
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router';

import LibraryPage from './libraryPage';
import { useLibraryStore } from '../../features/library/libraryStore';
import { mockData } from '../../testUtils/movieDetailsSetup';
import { getMovie } from '../../util/movieApi';

// Library visits fill in missing metadata; tests here control those answers.
vi.mock('../../util/movieApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../util/movieApi')>()),
  getMovie: vi.fn(() => Promise.reject(new Error('offline'))),
}));
vi.mock('../../util/seriesApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../util/seriesApi')>()),
  getSeries: vi.fn(() => Promise.reject(new Error('offline'))),
}));

function RouteControls() {
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <>
      <output aria-label="Current route">{location.search}</output>
      <output aria-label="Current pathname">{location.pathname}</output>
      <button type="button" onClick={() => navigate(-1)}>
        Back
      </button>
      <button type="button" onClick={() => navigate(1)}>
        Forward
      </button>
    </>
  );
}

function renderLibrary(path = '/library') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <RouteControls />
      <Routes>
        <Route path="/library" element={<LibraryPage />} />
        <Route path="/" element={<h1>Homepage destination</h1>} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  useLibraryStore.setState({ items: {}, persistenceWarning: null });
  vi.mocked(getMovie).mockClear();
});

describe('Personal Library page', () => {
  it('renders Movie and Series Watchlist cards, removes independently and restores tab history', async () => {
    const movie = { mediaType: 'movie' as const, id: 9, title: 'Plan film' };
    const series = { mediaType: 'tv' as const, id: 9, title: 'Plan series' };
    useLibraryStore.getState().add(movie, 'watchlist');
    useLibraryStore.getState().add(series, 'watchlist');
    useLibraryStore.getState().add(movie, 'favorites');
    const user = userEvent.setup();
    renderLibrary('/library?collection=watchlist');

    expect(screen.getByRole('link', { name: 'Plan film' })).toHaveAttribute(
      'href',
      '/movie/9'
    );
    expect(screen.getByRole('link', { name: 'Plan series' })).toHaveAttribute(
      'href',
      '/series/9'
    );
    expect(
      screen.getByRole('link', { name: 'Plan series' }).closest('article')
    ).toBeVisible();
    const remove = screen.getByRole('button', {
      name: 'Watchlist: Plan film',
    });

    expect(remove.closest('a')).toBeNull();
    expect(remove.closest('button')).toBe(remove);
    await user.click(remove);

    expect(screen.queryByRole('link', { name: 'Plan film' })).toBeNull();
    expect(useLibraryStore.getState().has('movie:9', 'favorites')).toBe(true);
    expect(screen.getByRole('link', { name: /Watchlist \(1\)/ })).toHaveFocus();
    await user.click(screen.getByRole('link', { name: /Favorites \(1\)/ }));
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('link', { name: /Watchlist/ })).toHaveAttribute(
      'aria-current',
      'page'
    );
    await user.click(screen.getByRole('button', { name: 'Forward' }));
    expect(screen.getByRole('link', { name: /Favorites/ })).toHaveAttribute(
      'aria-current',
      'page'
    );
  });
  it('opens Watchlist directly with its own empty state', () => {
    renderLibrary('/library?collection=watchlist');

    expect(screen.getByRole('link', { name: /Watchlist/ })).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(screen.getByText('Your Watchlist is empty.')).toHaveAttribute(
      'role',
      'status'
    );
  });

  it('keeps the active collection tabs and saved browse links in the Library page', () => {
    renderLibrary();

    const navigation = screen.getByRole('navigation', {
      name: 'Library collections',
    });
    expect(
      within(navigation).getByRole('link', { name: /Favorites/ })
    ).toHaveAttribute('aria-current', 'page');
    expect(
      within(navigation).getByRole('link', { name: /Watchlist/ })
    ).toHaveAttribute('href', '/library?collection=watchlist');
  });

  it('defaults to Favorites and reflects collection counts and membership changes', async () => {
    useLibraryStore.getState().add(
      {
        mediaType: 'movie',
        id: 11,
        title: 'Saved film',
        posterUrl: '/film.jpg',
        releaseDate: '2021-04-02',
      },
      'favorites'
    );
    useLibraryStore.getState().add(
      {
        mediaType: 'tv',
        id: 11,
        title: 'Saved series',
        posterUrl: null,
        firstAirDate: null,
      },
      'favorites'
    );

    const user = userEvent.setup();
    renderLibrary();

    expect(
      screen.getByRole('heading', { name: 'Personal Library' })
    ).toBeVisible();

    expect(document.querySelector('.library-page__hero')).toBeNull();
    expect(
      document.querySelector('.library-page__content.list__container')
    ).toBeInTheDocument();
    expect(
      screen.getByText('Your saved movies and series, all in one place.')
    ).toBeVisible();

    expect(
      screen.getByRole('link', { name: /Favorites \(2\)/ })
    ).toHaveAttribute('aria-current', 'page');
    expect(
      screen
        .getByRole('link', { name: 'Saved film' })
        .closest('article')
        ?.querySelector('img')
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Saved film' })).toHaveAttribute(
      'href',
      '/movie/11'
    );
    expect(screen.getByRole('link', { name: 'Saved series' })).toHaveAttribute(
      'href',
      '/series/11'
    );
    expect(screen.getByText('2021')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Favorites: Saved film' })
    );

    expect(screen.queryByRole('link', { name: 'Saved film' })).toBeNull();
    expect(useLibraryStore.getState().has('movie:11', 'favorites')).toBe(false);
    expect(screen.getByRole('link', { name: /Favorites \(1\)/ })).toHaveFocus();
  });

  it('switches collections through the URL and supports Back and Forward', async () => {
    useLibraryStore
      .getState()
      .add(
        { mediaType: 'movie', id: 7, title: 'Favorite', releaseDate: '2020' },
        'watched'
      );
    const user = userEvent.setup();
    renderLibrary('/library?collection=invalid');

    expect(
      document.querySelector('.library-page__collection-panel')
    ).toHaveClass('tab-panel-stable');

    expect(screen.getByRole('link', { name: /Favorites/ })).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(
      screen.getByText(/Favorites collection is empty/)
    ).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /Watched/ }));

    expect(screen.getByLabelText('Current route')).toHaveTextContent(
      'collection=watched'
    );
    expect(screen.getByRole('link', { name: /Watched/ })).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(screen.getByRole('link', { name: 'Favorite' })).toHaveAttribute(
      'href',
      '/movie/7'
    );

    await user.click(screen.getByRole('button', { name: 'Back' }));

    expect(screen.getByRole('link', { name: /Favorites/ })).toHaveAttribute(
      'aria-current',
      'page'
    );

    await user.click(screen.getByRole('button', { name: 'Forward' }));

    expect(screen.getByRole('link', { name: /Watched/ })).toHaveAttribute(
      'aria-current',
      'page'
    );
  });

  it('shows collection-specific empty states and keeps memberships independent', async () => {
    useLibraryStore
      .getState()
      .add(
        { mediaType: 'tv', id: 9, title: 'Series', firstAirDate: '2019-01-01' },
        'favorites'
      );
    useLibraryStore
      .getState()
      .add(
        { mediaType: 'tv', id: 9, title: 'Series', firstAirDate: '2019-01-01' },
        'watched'
      );
    const user = userEvent.setup();
    renderLibrary('/library?collection=watched');

    await user.click(screen.getByRole('button', { name: 'Watched: Series' }));

    expect(
      screen.getByText(/not marked any movies or series as watched/i)
    ).toBeInTheDocument();
    expect(useLibraryStore.getState().has('tv:9', 'favorites')).toBe(true);
    expect(useLibraryStore.getState().has('tv:9', 'watched')).toBe(false);
  });

  it('fills in a missing rating for legacy entries on open, without repeating the request on later visits', async () => {
    useLibraryStore.setState({
      items: {
        'movie:5': {
          mediaType: 'movie',
          id: 5,
          title: 'Legacy film',
          collections: { watched: true, favorites: false, watchlist: false },
        },
      },
    });
    vi.mocked(getMovie).mockResolvedValueOnce({
      ...mockData,
      id: 5,
      rating: 7.5,
    });

    const first = renderLibrary('/library?collection=watched');

    expect(await screen.findByText('7.5')).toBeInTheDocument();
    expect(getMovie).toHaveBeenCalledTimes(1);
    first.unmount();

    renderLibrary('/library?collection=watched');

    expect(await screen.findByText('7.5')).toBeInTheDocument();
    expect(getMovie).toHaveBeenCalledTimes(1);
  });

  it('shows saved ratings on cards and leaves unknown ratings out', () => {
    useLibraryStore
      .getState()
      .add(
        { mediaType: 'movie', id: 5, title: 'Rated film', rating: 7.5 },
        'watched'
      );
    useLibraryStore
      .getState()
      .add({ mediaType: 'tv', id: 6, title: 'Unrated series' }, 'watched');
    renderLibrary('/library?collection=watched');

    const rated = screen
      .getByRole('link', { name: 'Rated film' })
      .closest('article');
    const unrated = screen
      .getByRole('link', { name: 'Unrated series' })
      .closest('article');

    expect(rated).toHaveTextContent('7.5');
    expect(unrated?.querySelector('.tmdb-rating')).toBeNull();
  });
  it('labels Movie and Series in a collection that mixes both', () => {
    useLibraryStore
      .getState()
      .add({ mediaType: 'movie', id: 7, title: 'Mixed film' }, 'watched');
    useLibraryStore
      .getState()
      .add({ mediaType: 'tv', id: 8, title: 'Mixed show' }, 'watched');
    renderLibrary('/library?collection=watched');

    expect(
      screen.getByText('Movie', { selector: '.card__subtitle' })
    ).toBeInTheDocument();
    expect(
      screen.getByText('Series', { selector: '.card__subtitle' })
    ).toBeInTheDocument();
  });

  it('omits type labels when a collection holds one media type', () => {
    useLibraryStore
      .getState()
      .add({ mediaType: 'movie', id: 7, title: 'Only film' }, 'watched');
    renderLibrary('/library?collection=watched');

    expect(
      screen.queryByText('Movie', { selector: '.card__subtitle' })
    ).toBeNull();
  });
});
