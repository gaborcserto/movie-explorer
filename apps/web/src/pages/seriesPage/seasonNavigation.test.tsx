import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vite-plus/test';

import { episode, season, series } from '../../testUtils/seriesFixtures';
import { useLibraryStore } from '../../features/library/libraryStore';
import * as apiUtils from '../../util/apiUtils';
import {
  fetchMock,
  installSeriesPageMocks,
  setup,
  stubSeasonTabWidths,
} from '../../testUtils/seriesPageSetup';

installSeriesPageMocks();

describe('Season navigation', () => {
  it('selects many seasons locally with keyboard navigation and keeps Specials reachable', async () => {
    const user = userEvent.setup();
    const manySeasons = Array.from({ length: 25 }, (_, index) => ({
      ...season,
      id: 100 + index,
      seasonNumber: index + 1,
      title: `Book ${index + 1}`,
    }));
    fetchMock.mockResolvedValue(
      Response.json({ ...series, seasons: [...manySeasons, season] })
    );
    stubSeasonTabWidths(() => 1800);
    setup('/series/1');
    const first = await screen.findByRole('tab', { name: 'Season 1' });
    const seasonTabs = within(screen.getByRole('tablist', { name: 'Seasons' }));

    expect(first).toHaveTextContent('1');
    expect(seasonTabs.getAllByRole('tab')).toHaveLength(26);
    expect(first).toHaveAttribute('aria-selected', 'true');

    first.focus();
    await user.keyboard('{End}');
    const specials = seasonTabs.getByRole('tab', {
      name: 'Specials, Season 0',
    });

    expect(specials).toHaveTextContent('Specials');
    expect(specials).toHaveFocus();
    expect(specials).toHaveAttribute('aria-selected', 'true');
    expect(
      screen.getByRole('tabpanel', { name: 'Specials, Season 0' })
    ).toBeVisible();
    expect(
      screen.getByRole('link', { name: /^View season details/ })
    ).toHaveAttribute('href', '/series/1/seasons/0');

    await user.keyboard('{ArrowRight}');

    expect(first).toHaveFocus();
    expect(
      screen.getByRole('link', { name: /^View season details/ })
    ).toHaveAttribute('href', '/series/1/seasons/1');

    await user.click(screen.getByRole('button', { name: 'Next season' }));

    expect(first).toHaveAttribute('aria-selected', 'true');
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('shows season arrows from measured overflow and updates them after resize and scrolling', async () => {
    const manySeasons = Array.from({ length: 15 }, (_, index) => ({
      ...season,
      id: 200 + index,
      seasonNumber: index + 1,
      title: `Season ${index + 1}`,
    }));
    const observers: {
      callback: ResizeObserverCallback;
      observed: Set<Element>;
    }[] = [];
    const disconnect = vi.fn();

    class ResizeObserverMock {
      private readonly observed = new Set<Element>();

      constructor(callback: ResizeObserverCallback) {
        observers.push({ callback, observed: this.observed });
      }

      observe(element: Element) {
        this.observed.add(element);
      }

      disconnect() {
        disconnect();
        this.observed.clear();
      }

      unobserve(element: Element) {
        this.observed.delete(element);
      }
    }

    vi.stubGlobal('ResizeObserver', ResizeObserverMock);
    stubSeasonTabWidths((list) =>
      list.dataset.overflow === 'yes' ? 1200 : 400
    );
    fetchMock.mockResolvedValue(
      Response.json({ ...series, seasons: manySeasons })
    );
    const addEventListener = vi.spyOn(
      HTMLElement.prototype,
      'addEventListener'
    );
    const view = setup('/series/1');
    const first = await screen.findByRole('tab', { name: 'Season 1' });
    // The tabs can commit before the passive effect registers the observer.
    const list = screen.getByRole('tablist', { name: 'Seasons' });
    await waitFor(() =>
      expect(observers.some(({ observed }) => observed.has(list))).toBe(true)
    );

    expect(screen.queryByRole('button', { name: 'Next season' })).toBeNull();

    list.setAttribute('data-overflow', 'yes');
    const seasonObserver = observers.find(({ observed }) => observed.has(list));
    act(() => seasonObserver?.callback([], {} as ResizeObserver));
    const next = screen.getByRole('button', { name: 'Next season' });
    const previous = screen.getByRole('button', { name: 'Previous season' });

    expect(previous).toBeDisabled();
    expect(next).toBeEnabled();
    expect(
      addEventListener.mock.calls.filter(
        ([type], index) =>
          type === 'scroll' && addEventListener.mock.contexts[index] === list
      )
    ).toHaveLength(1);

    await userEvent.click(next);

    expect(first).toHaveAttribute('aria-selected', 'true');

    (list as HTMLDivElement).scrollLeft = 400;
    fireEvent.scroll(list);

    expect(previous).toBeEnabled();
    expect(next).toBeEnabled();

    (list as HTMLDivElement).scrollLeft = 800;
    fireEvent.scroll(list);

    expect(next).toBeDisabled();

    view.unmount();

    expect(disconnect).toHaveBeenCalledTimes(observers.length);

    addEventListener.mockRestore();
  });

  it('opens the season selector accessibly and navigates without duplicate requests', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(async (input) => {
      const path = new URL(String(input), 'http://localhost').pathname;

      return Response.json(
        path.includes('/seasons/')
          ? {
              ...season,
              seasonNumber: Number(path.split('/').at(-1)),
              title:
                Number(path.split('/').at(-1)) === 5
                  ? 'Book Five'
                  : season.title,
              episodes: [],
              episodeCount: 0,
            }
          : series
      );
    });
    setup('/series/1/seasons/0', true);
    const selector = await screen.findByRole('button', {
      name: 'Specials: Special stories',
    });

    expect(selector).toHaveAttribute('aria-expanded', 'false');

    await user.click(selector);

    expect(selector).toHaveAttribute('aria-expanded', 'true');
    expect(
      document.querySelector(
        '.series-season-selector__options [aria-current="page"]'
      )
    ).toHaveTextContent('Specials: Special stories');

    await user.keyboard('{Escape}');

    expect(selector).toHaveAttribute('aria-expanded', 'false');
    expect(selector).toHaveFocus();

    await user.click(selector);
    fireEvent.pointerDown(document.body);

    expect(selector).toHaveAttribute('aria-expanded', 'false');

    await user.click(selector);
    await user.tab();

    expect(
      screen.getByRole('link', { name: /^Season 5: Book Five/ })
    ).toHaveFocus();

    await user.keyboard('{Enter}');

    expect(
      await screen.findByRole('heading', { name: 'Book Five' })
    ).toBeVisible();
    expect(screen.getByTestId('current-route')).toHaveTextContent(
      '/series/1/seasons/5'
    );
    expect(fetchMock).toHaveBeenCalledTimes(3);

    await user.click(screen.getByRole('button', { name: 'History back' }));
    await waitFor(() =>
      expect(screen.getByTestId('current-route')).toHaveTextContent(
        '/series/1/seasons/0'
      )
    );
    await user.click(screen.getByRole('button', { name: 'History forward' }));
    await waitFor(() =>
      expect(screen.getByTestId('current-route')).toHaveTextContent(
        '/series/1/seasons/5'
      )
    );
  });

  it('shows the selected season overview above its full-width episode rows', async () => {
    fetchMock.mockImplementation(async (input) =>
      String(input).includes('/seasons/')
        ? Response.json({ ...season, description: 'A season overview.' })
        : Response.json(series)
    );
    setup('/series/1?season=0');

    const firstEpisode = await screen.findByRole('link', {
      name: /^1\. Beginning/,
    });
    const overview = screen.getByText('A season overview.');
    const episodesHeading = screen.getByRole('heading', { name: 'Episodes' });

    expect(overview.compareDocumentPosition(episodesHeading)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(firstEpisode).toHaveAttribute(
      'href',
      '/series/1/seasons/0/episodes/1'
    );
    expect(
      fetchMock.mock.calls
        .map(([url]) => String(url))
        .filter((url) => url.includes('/seasons/'))
    ).toEqual(['/api/v1/series/1/seasons/0']);
  });

  it('shows the Season title with compact year and episode-count facts', async () => {
    fetchMock.mockImplementation(async (input) =>
      String(input).includes('/seasons/')
        ? Response.json({
            ...season,
            id: 11,
            seasonNumber: 1,
            title: 'Season 1',
            airDate: '2021-04-01',
            episodeCount: 8,
            episodes: Array.from({ length: 8 }, (_, index) => ({
              ...season.episodes[index % season.episodes.length],
              id: 100 + index,
              episodeNumber: index + 1,
              seasonNumber: 1,
            })),
          })
        : Response.json(series)
    );
    setup('/series/1/seasons/1');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Season 1' })
    ).toBeVisible();

    const facts = screen.getByText('2021').closest('p');

    if (!facts) {
      throw new Error('Expected season facts to be inside a paragraph.');
    }

    expect(facts).toHaveTextContent('2021');
    expect(facts).toHaveTextContent('8 Episodes');

    const breadcrumb = screen.getByRole('navigation', { name: 'Breadcrumb' });
    const title = screen.getByRole('heading', { level: 1, name: 'Season 1' });

    expect(title.compareDocumentPosition(breadcrumb)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(
      within(breadcrumb).getByRole('link', { name: /^The Journey/ })
    ).toHaveAttribute('href', '/series/1');
    expect(within(breadcrumb).getByText('Season 1')).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(facts.parentElement).toBe(breadcrumb.parentElement);
  });

  it('renders every selected-season episode without an episode Show more button', async () => {
    const episodes = Array.from({ length: 10 }, (_, index) => ({
      ...episode,
      id: index + 1,
      episodeNumber: index + 1,
      title: `Episode ${index + 1}`,
    }));
    fetchMock.mockImplementation(async (input) =>
      String(input).includes('/seasons/')
        ? Response.json({ ...season, episodeCount: episodes.length, episodes })
        : Response.json(series)
    );
    setup('/series/1?season=0');

    expect(
      await screen.findByRole('link', { name: /^10\. Episode 10/ })
    ).toHaveAttribute('href', '/series/1/seasons/0/episodes/10');
    expect(
      screen.getAllByRole('link', { name: /^\d+\. Episode \d+/ })
    ).toHaveLength(10);
    expect(screen.queryByRole('button', { name: /^Show more$/ })).toBeNull();
  });

  it('updates the complete episode list when switching seasons', async () => {
    fetchMock.mockImplementation(async (input) => {
      const path = new URL(String(input), 'http://localhost').pathname;

      if (path.includes('/seasons/')) {
        const seasonNumber = Number(path.split('/').at(-1));

        return Response.json(
          seasonNumber === 0
            ? {
                ...season,
                episodeCount: 10,
                episodes: Array.from({ length: 10 }, (_, index) => ({
                  ...episode,
                  id: index + 1,
                  episodeNumber: index + 1,
                  title: `Special ${index + 1}`,
                })),
              }
            : {
                ...season,
                seasonNumber,
                episodeCount: 2,
                episodes: [
                  {
                    ...episode,
                    id: 51,
                    seasonNumber,
                    episodeNumber: 1,
                    title: 'Book Five 1',
                  },
                  {
                    ...episode,
                    id: 52,
                    seasonNumber,
                    episodeNumber: 2,
                    title: 'Book Five 2',
                  },
                ],
              }
        );
      }

      return Response.json(series);
    });
    setup('/series/1?season=0');

    expect(
      await screen.findByRole('link', { name: /^10\. Special 10/ })
    ).toBeVisible();

    await userEvent.click(screen.getByRole('tab', { name: 'Season 5' }));

    expect(
      await screen.findByRole('link', { name: /^2\. Book Five 2/ })
    ).toHaveAttribute('href', '/series/1/seasons/5/episodes/2');
    expect(screen.queryByRole('link', { name: /^1\. Special 1/ })).toBeNull();
    expect(
      screen.getAllByRole('link', { name: /^\d+\. Book Five \d+/ })
    ).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /^Show more$/ })).toBeNull();
  });

  it('ignores a stale season response after rapidly switching season tabs', async () => {
    const pendingSeasons = new Map<number, (response: Response) => void>();
    let firstSeasonSignal: AbortSignal | undefined;
    fetchMock.mockImplementation((input, init) => {
      const path = new URL(String(input), 'http://localhost').pathname;

      if (path.includes('/seasons/')) {
        const seasonNumber = Number(path.split('/').at(-1));

        if (seasonNumber === 5) {
          firstSeasonSignal = init?.signal ?? undefined;
        }

        return new Promise<Response>((resolve) => {
          pendingSeasons.set(seasonNumber, resolve);
        });
      }

      return Promise.resolve(Response.json(series));
    });
    setup('/series/1');

    expect(await screen.findByText('Loading episodes…')).toBeVisible();

    await waitFor(() => expect(pendingSeasons.has(5)).toBe(true));
    await userEvent.click(
      screen.getByRole('tab', { name: 'Specials, Season 0' })
    );
    await waitFor(() => expect(pendingSeasons.has(0)).toBe(true));

    await act(async () =>
      pendingSeasons.get(0)?.(
        Response.json({
          ...season,
          episodeCount: 1,
          episodes: [
            {
              ...episode,
              id: 1,
              episodeNumber: 1,
              title: 'Current season episode',
            },
          ],
        })
      )
    );

    expect(
      await screen.findByRole('link', { name: /^1\. Current season episode/ })
    ).toBeVisible();

    await act(async () =>
      pendingSeasons.get(5)?.(
        Response.json({
          ...season,
          seasonNumber: 5,
          episodeCount: 1,
          episodes: [
            {
              ...episode,
              id: 51,
              seasonNumber: 5,
              episodeNumber: 1,
              title: 'Stale episode',
            },
          ],
        })
      )
    );

    expect(firstSeasonSignal?.aborted).toBe(true);
    expect(
      screen.queryByRole('link', { name: /^1\. Stale episode/ })
    ).toBeNull();
  });

  it('shows selected-season empty and error states', async () => {
    fetchMock.mockImplementation(async (input) => {
      const path = new URL(String(input), 'http://localhost').pathname;

      if (path.includes('/seasons/')) {
        return Response.json({ ...season, episodeCount: 0, episodes: [] });
      }

      return Response.json(series);
    });
    const view = setup('/series/1?season=0');

    expect(
      await screen.findByText('No episodes available for this season yet.')
    ).toBeVisible();

    view.unmount();
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (input) =>
      String(input).includes('/seasons/')
        ? new Response('', { status: 500 })
        : Response.json(series)
    );
    setup('/series/1?season=0');

    expect(await screen.findByText(/Episodes unavailable\./)).toBeVisible();
  });

  it('loads only the selected season while rendering named seasons and Specials', async () => {
    vi.mocked(apiUtils.getWatchProviders).mockResolvedValueOnce({
      providers: [
        {
          id: 8,
          name: 'Netflix',
          category: 'streaming',
          region: 'US',
        },
      ],
    });
    useLibraryStore.getState().add(
      {
        mediaType: 'tv',
        id: series.id,
        title: 'Old series name',
        posterUrl: '/old-poster.jpg',
        firstAirDate: '2010-01-01',
      },
      'favorites'
    );
    setup('/series/1?season=0');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'The Journey' })
    ).toBeInTheDocument();
    expect(
      screen.getByText('Original Journey').closest('.series-information')
    ).not.toBeNull();
    expect(screen.getByText('No overview available.')).toBeInTheDocument();

    const seriesTitle = screen.getByRole('heading', {
      level: 1,
      name: 'The Journey',
    });
    const firstAired = screen.getByText('2025');
    const actions = screen.getByRole('button', {
      name: 'Favorites: The Journey',
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Watchlist: The Journey' })
    );
    expect(
      screen.getByRole('button', { name: 'Watchlist: The Journey' })
    ).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(
      screen.getByRole('button', { name: 'Watchlist: The Journey' })
    );
    expect(useLibraryStore.getState().has('tv:1', 'favorites')).toBe(true);

    expect(actions.closest('.personal-library-actions')).toHaveClass(
      'personal-library-actions--expanded'
    );

    const overview = screen.getByRole('heading', { name: 'Overview' });
    const information = screen.getByRole('heading', {
      name: 'Series Information',
    });
    const providers = screen.getByRole('heading', { name: /Where to watch/i });

    expect(seriesTitle.compareDocumentPosition(actions)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(firstAired.parentElement).toHaveClass('movie-details__data');
    expect(screen.getByText('2 seasons')).toBeInTheDocument();
    expect(screen.getByText('12 episodes')).toBeInTheDocument();
    expect(firstAired.compareDocumentPosition(actions)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(firstAired.compareDocumentPosition(overview)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(actions.compareDocumentPosition(overview)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(overview.compareDocumentPosition(information)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(information.compareDocumentPosition(providers)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(
      screen.getByText('Returning Series').closest('.series-information')
    ).not.toBeNull();
    expect(screen.getByText('Network')).toBeInTheDocument();
    expect(screen.getByText('US')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Favorites: The Journey' })
    ).toHaveAttribute('aria-pressed', 'true');

    await waitFor(() =>
      expect(useLibraryStore.getState().items['tv:1']).toMatchObject({
        title: 'The Journey',
        year: 2025,
        collections: { favorites: true },
      })
    );

    expect(
      screen.getByLabelText('TMDB rating: 8.5 out of 10 from 200 votes')
    ).toBeInTheDocument();
    expect(screen.queryByText('200 votes')).toBeNull();
    expect(document.querySelector('.series-rating')).toBeNull();
    expect(screen.getByRole('link', { name: /^Creator/ })).toHaveAttribute(
      'href',
      '/person/7'
    );
    expect(
      screen.getByRole('link', { name: /^View season details/ })
    ).toHaveAttribute('href', '/series/1/seasons/0');

    await userEvent.click(screen.getByRole('tab', { name: 'Season 5' }));

    expect(screen.getByRole('heading', { name: 'Season 5' })).toBeVisible();
    expect(
      screen.getByRole('link', { name: /^View season details/ })
    ).toHaveAttribute('href', '/series/1/seasons/5');
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(document.title).toBe('The Journey | Movie Explorer');
  });
});
