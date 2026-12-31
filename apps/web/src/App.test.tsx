import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  BrowserRouter,
  MemoryRouter,
  useLocation,
  useNavigate,
} from 'react-router';
import type {
  MovieDetails,
  MovieListResponse,
  PersonListResponse,
  SearchResponse,
  StreamingProviderInfo,
} from '@movie-explorer/contracts';

import App from './App';
import getNews from './features/news/newsApi';
import usePreferencesStore from './features/preferences/preferencesStore';
import { defaultPreferences } from './features/preferences/preferencesStorage';
import {
  getMovie as originalGetMovie,
  getMovies as originalGetMovies,
  getWatchProviders as originalGetWatchProviders,
  getRatings as originalGetRatings,
  getDiscoverySection as originalGetDiscoverySection,
  getStreamingProviders as originalGetStreamingProviders,
  getPeople as originalGetPeople,
} from './util/apiUtils';

vi.mock('./util/apiUtils');
vi.mock('./features/news/newsApi', () => ({ default: vi.fn() }));
vi.mock('./pages/seriesPage', () => ({
  default: () => <h1>Series page</h1>,
}));
vi.mock('./pages/seriesPage/seasonPage', () => ({
  default: () => <h1>Season page</h1>,
}));
vi.mock('./pages/seriesPage/episodePage', () => ({
  default: () => <h1>Episode page</h1>,
}));

const getMovie = vi.mocked(originalGetMovie);
const getMovies = vi.mocked(originalGetMovies);
const getWatchProviders = vi.mocked(originalGetWatchProviders);
const getRatings = vi.mocked(originalGetRatings);
const getDiscoverySection = vi.mocked(originalGetDiscoverySection);
const getStreamingProviders = vi.mocked(originalGetStreamingProviders);
const getPeople = vi.mocked(originalGetPeople);

const movie: MovieDetails = {
  cast: ['Actor One'],
  id: 1234,
  title: 'Sample Movie',
  releaseDate: '2021-01-01',
  posterUrl: '/sample.jpg',
  genres: ['Drama', 'Action'],
  rating: 8.5,
  runtimeMinutes: 120,
  description: 'A sample movie for testing purposes.',
};

const moviesResponse: MovieListResponse = {
  movies: [movie],
  page: 1,
  totalPages: 1,
  totalResults: 1,
};

const emptyDiscoveryResponse: SearchResponse = {
  results: [],
  page: 1,
  totalPages: 1,
  totalResults: 0,
};
const streamingProviders: StreamingProviderInfo[] = [];

const emptyPeopleResponse: PersonListResponse = {
  people: [],
  page: 1,
  totalPages: 1,
  totalResults: 0,
};

function RouteLocation() {
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <>
      <output aria-label="Current route">
        {location.pathname + location.search + location.hash}
      </output>
      <button type="button" onClick={() => navigate(-1)}>
        Back
      </button>
      <button type="button" onClick={() => navigate(1)}>
        Forward
      </button>
    </>
  );
}

const renderApp = (initialEntry = '/search') => {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <RouteLocation />
      <App />
    </MemoryRouter>
  );
};

describe('<App />', () => {
  afterEach(() => vi.restoreAllMocks());

  beforeEach(() => {
    localStorage.clear();
    usePreferencesStore.setState({
      preferences: { ...defaultPreferences },
      persistenceFailed: false,
    });
    getWatchProviders.mockResolvedValue({ providers: [] });
    vi.clearAllMocks();
    getMovies.mockResolvedValue(moviesResponse);
    getMovie.mockResolvedValue(movie);
    getRatings.mockResolvedValue({
      tmdb: { status: 'available', score: 8.5, voteCount: null },
      imdb: { status: 'missing' },
    });
    getDiscoverySection.mockResolvedValue(emptyDiscoveryResponse);
    getStreamingProviders.mockResolvedValue(streamingProviders);
    getPeople.mockResolvedValue(emptyPeopleResponse);
    vi.mocked(getNews).mockResolvedValue({
      articles: [],
      page: 1,
      limit: 12,
      hasMore: false,
      status: 'empty',
    });
  });

  test('renders the original search homepage before discovery content', async () => {
    renderApp('/');

    expect(
      screen.getByRole('heading', { name: 'FIND YOUR NEXT STORY' })
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText('What do you want to watch?')
    ).toBeInTheDocument();
    expect(
      screen.getByRole('navigation', { name: 'Main navigation' })
    ).toBeInTheDocument();
    expect(
      Array.from(
        screen
          .getByRole('navigation', { name: 'Main navigation' })
          .querySelectorAll('a')
      ).map((link) => link.textContent)
    ).toEqual(['Home', 'Movies', 'Series', 'News', 'Library']);
    expect(
      await screen.findByRole('heading', { name: 'Movies', level: 2 })
    ).toBeInTheDocument();

    const homeLink = screen.getByRole('link', { name: 'Home' });

    expect(homeLink).toHaveAttribute('href', '/');
    expect(homeLink.querySelector('svg')).toHaveAttribute(
      'aria-hidden',
      'true'
    );
    expect(homeLink).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByText('10 movies loaded')).not.toBeInTheDocument();
    expect(
      screen.getByRole('navigation', { name: 'Main navigation' })
    ).toBeInTheDocument();
    expect(getMovies).not.toHaveBeenCalled();
    // The featured hero and the Trending rows share one request for the same endpoint.
    expect(getDiscoverySection).toHaveBeenCalledTimes(1);
  });

  test('the skip link moves keyboard focus to the route main landmark', async () => {
    const user = userEvent.setup();
    renderApp('/');

    const skipLink = screen.getByRole('link', {
      name: 'Skip to main content',
    });

    expect(skipLink).toHaveAttribute('href', '#main-content');

    skipLink.focus();
    await user.keyboard('{Enter}');

    expect(screen.getByRole('main')).toHaveFocus();
  });

  test('removes News navigation and the full homepage section immediately when disabled', async () => {
    const user = userEvent.setup();
    vi.mocked(getNews).mockImplementation(
      (_page, _limit, signal) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () => reject(new Error('aborted')));
        })
    );
    renderApp('/');
    const newsLink = await screen.findByRole('link', { name: 'News' });

    expect(newsLink.querySelectorAll('svg')).toHaveLength(1);
    expect(
      await screen.findByRole('heading', { name: 'Latest News' })
    ).toBeVisible();
    const newsRequestSignal = vi.mocked(getNews).mock.calls[0]?.[2];

    await user.click(screen.getByRole('button', { name: 'Menu' }));
    await user.click(
      screen.getByRole('button', {
        name: 'News: show or hide Latest News',
      })
    );

    expect(
      screen.queryByRole('link', { name: 'News' })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Latest News' })
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Latest News' })).toBeNull();
    expect(newsRequestSignal?.aborted).toBe(true);
    expect(getNews).toHaveBeenCalledTimes(1);
  });

  test('returns Home immediately when News is disabled on the News page', async () => {
    const user = userEvent.setup();
    vi.mocked(getNews).mockImplementation(
      (_page, _limit, signal) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () => reject(new Error('aborted')));
        })
    );
    renderApp('/news');

    expect(
      await screen.findByRole('heading', { name: 'Movie & Series News' })
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Menu' }));
    await user.click(
      screen.getByRole('button', {
        name: 'News: show or hide Latest News',
      })
    );

    expect(await screen.findByLabelText('Current route')).toHaveTextContent(
      '/'
    );
    expect(
      screen.queryByRole('heading', { name: 'Movie & Series News' })
    ).not.toBeInTheDocument();
    expect(vi.mocked(getNews).mock.calls[0]?.[2]?.aborted).toBe(true);
  });

  test('redirects disabled direct News visits without leaving a browser history loop', async () => {
    const user = userEvent.setup();
    usePreferencesStore.getState().updatePreferences({ newsEnabled: false });
    render(
      <MemoryRouter initialEntries={['/search', '/news']} initialIndex={1}>
        <RouteLocation />
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByLabelText('Current route')).toHaveTextContent(
      '/'
    );
    expect(getNews).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByLabelText('Current route')).toHaveTextContent('/search');
    await user.click(screen.getByRole('button', { name: 'Forward' }));
    expect(screen.getByLabelText('Current route')).toHaveTextContent('/');
    expect(getNews).not.toHaveBeenCalled();
  });

  test('renders bounded Latest News and keeps the dedicated page in navigation', async () => {
    vi.mocked(getNews).mockResolvedValue({
      articles: [
        {
          id: 'latest-news-link',
          title: 'A new film announcement',
          summary: null,
          url: 'https://variety.com/a-new-film-announcement',
          imageUrl: 'https://variety.com/a-new-film-announcement.jpg',
          sourceId: 'variety',
          sourceName: 'Variety',
          publishedAt: null,
          language: 'en-US',
          mediaTypes: ['movie'],
        },
      ],
      page: 1,
      limit: 12,
      hasMore: false,
      status: 'available',
    });
    const user = userEvent.setup();
    renderApp('/');

    await waitFor(() =>
      expect(getNews).toHaveBeenCalledWith(1, 12, expect.any(AbortSignal), true)
    );
    const latestNewsHeading = await screen.findByRole('heading', {
      name: 'Latest News',
    });
    expect(latestNewsHeading.closest('section')).toHaveTextContent(
      'A new film announcement'
    );
    expect(
      screen.queryByRole('link', { name: 'Show more' })
    ).not.toBeInTheDocument();
    expect(getNews).toHaveBeenCalledWith(1, 12, expect.any(AbortSignal), true);

    await user.click(
      within(
        screen.getByRole('navigation', { name: 'Main navigation' })
      ).getByRole('link', { name: 'News' })
    );

    expect(await screen.findByLabelText('Current route')).toHaveTextContent(
      '/news'
    );
    expect(
      await screen.findByRole('heading', { name: 'Movie & Series News' })
    ).toBeVisible();
  });

  test('hides homepage discovery when a search or browsing tab is active', async () => {
    const { unmount } = renderApp('/search/Inception');

    expect(await screen.findByText('Sample Movie')).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Movies', level: 2 })
    ).not.toBeInTheDocument();

    unmount();
    renderApp('/?view=people');

    expect(
      await screen.findByRole('navigation', { name: 'Main navigation' })
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Persons' })).toBeNull();
    expect(
      await screen.findByRole('region', { name: 'People results' })
    ).toBeInTheDocument();
    expect(getPeople).toHaveBeenCalledWith('', 1, expect.any(AbortSignal));
    expect(
      screen.queryByRole('heading', { name: 'Movies', level: 2 })
    ).not.toBeInTheDocument();
  });

  test('switches between Home and browsing while preserving browser history', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const user = userEvent.setup();
    renderApp('/');

    await user.click(screen.getByRole('link', { name: 'Movies' }));

    expect(await screen.findByText('Sample Movie')).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Movies', level: 2 })
    ).not.toBeInTheDocument();

    const homeLink = screen.getByRole('link', { name: 'Home' });

    expect(homeLink).toHaveAttribute('href', '/');

    await user.click(homeLink);

    expect(
      await screen.findByRole('heading', { name: 'Movies', level: 2 })
    ).toBeInTheDocument();
    expect(screen.queryByText('Sample Movie')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Back' }));

    expect(await screen.findByText('Sample Movie')).toBeInTheDocument();
    expect(scrollTo).toHaveBeenCalled();
  });

  test('renders the search route and loaded movie results', async () => {
    renderApp('/search');

    const header = document.querySelector<HTMLElement>('.app-header');

    if (!header) {
      throw new Error('The application header was not rendered.');
    }

    expect(document.querySelector('.app-header')).toBeInTheDocument();
    expect(screen.getByTestId('search-component')).toBeVisible();
    expect(
      screen.getByPlaceholderText('What do you want to watch?')
    ).toBeInTheDocument();
    expect(
      within(header).getByRole('link', {
        name: 'MovieExplorer',
      })
    ).toHaveAttribute('href', '/');
    expect(
      within(screen.getByRole('contentinfo')).getByRole('link', {
        name: 'MovieExplorer',
      })
    ).toHaveAttribute('href', '/search');
    expect(await screen.findByText('Sample Movie')).toBeInTheDocument();
  });

  test('restores the shared search hero on News and searches from that route', async () => {
    const user = userEvent.setup();
    renderApp('/news');

    expect(document.querySelector('.app-header')).toBeInTheDocument();
    expect(screen.getByTestId('search-component')).toBeVisible();
    expect(
      screen.getByRole('heading', { name: 'FIND YOUR NEXT STORY' })
    ).toBeVisible();
    expect(
      screen.getByPlaceholderText('What do you want to watch?')
    ).toBeVisible();
    expect(screen.getByRole('button', { name: /^search$/i })).toBeVisible();
    expect(
      screen
        .getByRole('navigation', { name: 'Main navigation' })
        .querySelector('a[aria-current="page"]')
    ).toHaveTextContent('News');

    await user.type(
      screen.getByPlaceholderText('What do you want to watch?'),
      'Inception'
    );
    await user.click(screen.getByRole('button', { name: /^search$/i }));

    expect(screen.getByLabelText('Current route')).toHaveTextContent(
      '/search/Inception'
    );
  });

  test('updates the route when a user searches', async () => {
    const user = userEvent.setup();

    renderApp('/search');

    await user.type(
      screen.getByPlaceholderText('What do you want to watch?'),
      'Inception'
    );
    await user.click(screen.getByRole('button', { name: /^search$/i }));

    expect(getMovies).toHaveBeenLastCalledWith(
      {
        sort: null,
        sortOrder: null,
        search: 'Inception',
        genres: null,
        releaseYear: null,
        minimumRating: null,
        page: 1,
      },
      expect.any(AbortSignal)
    );
  });

  test('renders movie details for movie routes', async () => {
    renderApp('/movie/1234');

    expect(screen.queryByTestId('search-component')).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Search movies, series and people' })
    ).toHaveAttribute('aria-expanded', 'false');
    expect(
      await screen.findByRole('heading', { name: 'Sample Movie' })
    ).toBeInTheDocument();
    expect(screen.getByText('Drama, Action')).toBeInTheDocument();
    expect(getMovie).toHaveBeenCalledWith(1234, expect.any(AbortSignal));
    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(screen.getByRole('main')).toContainElement(
      screen.getByRole('heading', { name: movie.title })
    );
    expect(document.querySelector('.app-header')?.closest('main')).toBeNull();
    expect(screen.getAllByRole('contentinfo')).toHaveLength(1);
    expect(screen.getByRole('contentinfo').closest('main')).toBeNull();
  });

  test.each([
    ['/tv/42', '/series/42'],
    ['/tv/42/seasons/3', '/series/42/seasons/3'],
    ['/tv/42/seasons/3/episodes/7', '/series/42/seasons/3/episodes/7'],
  ])('replaces legacy route %s with %s', async (legacyPath, seriesPath) => {
    renderApp(`${legacyPath}?view=details#episode`);

    expect(await screen.findByLabelText('Current route')).toHaveTextContent(
      `${seriesPath}?view=details#episode`
    );
  });

  test('legacy redirects preserve browser back and forward navigation', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter
        initialEntries={['/search', '/tv/42?view=details#episode']}
        initialIndex={1}
      >
        <RouteLocation />
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByLabelText('Current route')).toHaveTextContent(
      '/series/42?view=details#episode'
    );

    await user.click(screen.getByRole('button', { name: 'Back' }));

    expect(screen.getByLabelText('Current route')).toHaveTextContent('/search');

    await user.click(screen.getByRole('button', { name: 'Forward' }));

    expect(screen.getByLabelText('Current route')).toHaveTextContent(
      '/series/42?view=details#episode'
    );
  });

  test.each([
    ['/tv/42', '/series/42', 'Series page'],
    ['/tv/42/seasons/3', '/series/42/seasons/3', 'Season page'],
    [
      '/tv/42/seasons/3/episodes/7',
      '/series/42/seasons/3/episodes/7',
      'Episode page',
    ],
  ])(
    'BrowserRouter preserves direct entry, replacement and history for %s',
    async (legacyPath, seriesPath, heading) => {
      const user = userEvent.setup();
      window.history.replaceState(null, '', `${legacyPath}?view=details#media`);
      const initialHistoryLength = window.history.length;
      const { unmount } = render(
        <BrowserRouter>
          <RouteLocation />
          <App />
        </BrowserRouter>
      );

      try {
        const appHeader = document.querySelector<HTMLElement>('.app-header');

        if (!appHeader) {
          throw new Error('The shared application header was not rendered.');
        }

        expect(
          await screen.findByRole('heading', { name: heading })
        ).toBeVisible();
        expect(
          window.location.pathname +
            window.location.search +
            window.location.hash
        ).toBe(`${seriesPath}?view=details#media`);
        expect(window.history.length).toBe(initialHistoryLength);

        await user.click(
          within(appHeader).getByRole('link', { name: 'MovieExplorer' })
        );

        expect(window.location.pathname).toBe('/');
        expect(window.history.length).toBe(initialHistoryLength + 1);

        await user.click(screen.getByRole('button', { name: 'Back' }));
        await waitFor(() => expect(window.location.pathname).toBe(seriesPath));

        expect(
          await screen.findByRole('heading', { name: heading })
        ).toBeVisible();
        expect(window.location.search + window.location.hash).toBe(
          '?view=details#media'
        );

        await user.click(screen.getByRole('button', { name: 'Forward' }));
        await waitFor(() => expect(window.location.pathname).toBe('/'));
      } finally {
        unmount();
        window.history.replaceState(null, '', '/');
      }
    }
  );

  test('displays the 404 error page for non-existent routes', async () => {
    renderApp('/non-existent-route');

    expect(await screen.findByText('404')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Page not found' })
    ).toBeInTheDocument();
    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(document.querySelector('.app-header')).toBeInTheDocument();
    expect(screen.getByTestId('search-component')).toBeVisible();
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Back to Search' })
    ).toHaveAttribute('href', '/search');
    expect(getMovies).not.toHaveBeenCalled();
  });

  test('renders the fatal fallback outside the route layout after a root render failure', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      render(<App />);

      expect(
        screen.getByRole('heading', { name: 'Something went wrong' })
      ).toBeVisible();
      expect(
        screen.getByText('An unexpected error interrupted this scene.')
      ).toBeVisible();
      expect(
        document.querySelector('svg.popcorn-illustration')
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Reload page' })).toBeVisible();
      expect(
        screen.getByRole('link', { name: 'Back to Search' })
      ).toHaveAttribute('href', '/search');
      expect(screen.queryByRole('banner')).not.toBeInTheDocument();
      expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument();
    } finally {
      // eslint-disable-next-line no-console
      vi.mocked(console.error).mockRestore();
    }
  });
});
