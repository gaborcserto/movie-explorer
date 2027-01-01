import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach } from 'vite-plus/test';

import {
  emptyResponse,
  installDiscoverMocks,
  renderDiscover,
} from '../../testUtils/discoverPageSetup';
import {
  getDiscoverySection,
  getStreamingProviderSection,
} from '../../util/apiUtils';

vi.mock('../../util/apiUtils');
// Recommendation composition has its own integration coverage.
vi.mock('./homeRecommendations', () => ({ default: () => null }));

describe('Discover page', () => {
  installDiscoverMocks();

  beforeEach(() => {
    vi.stubGlobal(
      'Image',
      class {
        complete = true;
        source = '';
        onerror: ((this: GlobalEventHandlers, ev: Event) => unknown) | null =
          null;
        onload: ((this: GlobalEventHandlers, ev: Event) => unknown) | null =
          null;

        set src(url: string) {
          this.source = url;
        }
      }
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders featured content and consolidated movie and series categories', async () => {
    const user = userEvent.setup();
    const { container } = renderDiscover();

    expect(
      container.querySelector('.discover-page.container')
    ).toBeInTheDocument();
    expect(
      container.querySelector('.discover-page__content.container')
    ).toBeNull();

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Trending Feature' })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Explore title/ })).toHaveAttribute(
      'href',
      '/movie/12'
    );

    await user.click(
      screen.getByRole('button', { name: 'Next featured title' })
    );

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Featured Series' })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Explore title/ })).toHaveAttribute(
      'href',
      '/series/13'
    );
    expect(
      await screen.findByRole('link', { name: 'Featured Series' })
    ).toHaveAttribute('href', '/series/13');
    expect(screen.getByRole('heading', { name: 'Movies' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Series' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Favorites: Trending Feature' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Movies' }).querySelector('svg')
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Series' }).querySelector('svg')
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Streaming' }).querySelector('svg')
    ).toBeInTheDocument();
    expect(
      within(
        screen.getByRole('tablist', { name: 'Movie discovery categories' })
      ).getByRole('tab', { name: 'Trending' })
    ).toHaveAttribute('aria-selected', 'true');
    expect(
      screen.getByRole('group', { name: 'Scroll Trending Movies cards' })
    ).toBeInTheDocument();
    // Trending is requested once for the featured hero and both Trending rows, then shared.
    expect(getDiscoverySection).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Your Library')).not.toBeInTheDocument();
    expect(screen.queryByText('Popular People')).not.toBeInTheDocument();
    expect(getDiscoverySection).toHaveBeenCalledWith(
      'trending',
      expect.any(AbortSignal),
      1
    );
  });

  it('loads the selected movie and series categories without losing each selection', async () => {
    const user = userEvent.setup();
    renderDiscover();

    await user.click(
      within(
        screen.getByRole('tablist', { name: 'Movie discovery categories' })
      ).getByRole('tab', { name: 'Popular' })
    );

    expect(getDiscoverySection).toHaveBeenCalledWith(
      'popular-movies',
      expect.any(AbortSignal),
      1
    );

    await user.click(
      within(
        screen.getByRole('tablist', { name: 'Series discovery categories' })
      ).getByRole('tab', { name: 'New' })
    );

    expect(getDiscoverySection).toHaveBeenCalledWith(
      'new-series',
      expect.any(AbortSignal),
      1
    );

    const providerTabs = await screen.findByRole('tablist', {
      name: 'Streaming providers available in the selected region',
    });
    const skyShowtimeTab = within(providerTabs).getByRole('tab', {
      name: 'SkyShowtime',
    });
    await user.click(skyShowtimeTab);

    expect(skyShowtimeTab).toHaveAttribute('aria-selected', 'true');
    expect(getStreamingProviderSection).toHaveBeenCalledWith(
      102,
      'US',
      1,
      expect.any(AbortSignal)
    );

    await user.click(
      within(
        screen.getByRole('tablist', { name: 'Movie discovery categories' })
      ).getByRole('tab', { name: 'Trending' })
    );

    expect(
      within(
        screen.getByRole('tablist', { name: 'Series discovery categories' })
      ).getByRole('tab', { name: 'New' })
    ).toHaveAttribute('aria-selected', 'true');
  });

  it('supports arrow key selection and focus movement for movie category tabs', async () => {
    const user = userEvent.setup();
    renderDiscover();

    const movieTabs = screen.getByRole('tablist', {
      name: 'Movie discovery categories',
    });
    const trendingTab = within(movieTabs).getByRole('tab', {
      name: 'Trending',
    });
    trendingTab.focus();
    await user.keyboard('{ArrowRight}');

    const popularTab = within(movieTabs).getByRole('tab', { name: 'Popular' });

    expect(popularTab).toHaveFocus();
    expect(popularTab).toHaveAttribute('aria-selected', 'true');
    expect(getDiscoverySection).toHaveBeenCalledWith(
      'popular-movies',
      expect.any(AbortSignal),
      1
    );
  });

  it('keeps section failures local without rendering removed homepage rows', async () => {
    vi.mocked(getDiscoverySection).mockRejectedValue(new Error('offline'));

    renderDiscover();

    expect(
      await screen.findAllByText('This collection could not load.')
    ).toHaveLength(2);
    expect(screen.queryByText('Your Library')).not.toBeInTheDocument();
    expect(screen.queryByText('Popular People')).not.toBeInTheDocument();
  });

  it('keeps successful discovery rows visible when another section fails', async () => {
    const user = userEvent.setup();
    vi.mocked(getDiscoverySection).mockImplementation(async (section) => {
      if (section === 'new-movies') {
        throw new Error('temporary failure');
      }

      return section === 'trending'
        ? {
            results: [
              {
                id: 12,
                mediaType: 'movie',
                title: 'Trending Feature',
                posterUrl: '/poster.jpg',
                backdropUrl: '/backdrop.jpg',
              },
            ],
            page: 1,
            totalPages: 1,
            totalResults: 1,
          }
        : emptyResponse;
    });

    renderDiscover();

    await user.click(
      within(
        screen.getByRole('tablist', { name: 'Movie discovery categories' })
      ).getByRole('tab', { name: 'New' })
    );

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Trending Feature' })
    ).toBeInTheDocument();
    expect(
      await screen.findAllByText('This collection could not load.')
    ).toHaveLength(1);
  });

  it('retries only the failed discovery section', async () => {
    const user = userEvent.setup();
    vi.mocked(getDiscoverySection).mockImplementation(async (section) => {
      if (section === 'new-movies') {
        throw new Error('temporary failure');
      }

      return emptyResponse;
    });

    renderDiscover();
    await user.click(
      within(
        screen.getByRole('tablist', { name: 'Movie discovery categories' })
      ).getByRole('tab', { name: 'New' })
    );
    await user.click(await screen.findByRole('button', { name: 'Try again' }));

    // Initial loads share trending; the retry requests only the failed section again.
    expect(getDiscoverySection).toHaveBeenCalledTimes(3);
    expect(getDiscoverySection).toHaveBeenLastCalledWith(
      'new-movies',
      expect.any(AbortSignal),
      1
    );
  });

  it('keeps a stable category content viewport when switching into an empty feed', async () => {
    const user = userEvent.setup();
    renderDiscover();

    const movieSection = screen.getByRole('region', { name: 'Movies' });
    const moviePanel = within(movieSection).getByRole('tabpanel', {
      name: 'Trending Movies',
    });

    expect(
      moviePanel.querySelector('.discover-row__viewport')
    ).toBeInTheDocument();

    await user.click(
      within(
        screen.getByRole('tablist', { name: 'Movie discovery categories' })
      ).getByRole('tab', { name: 'Upcoming' })
    );

    const upcomingPanel = await within(movieSection).findByRole('tabpanel', {
      name: 'Upcoming Movies',
    });

    expect(
      upcomingPanel.querySelector('.discover-row__viewport')
    ).toBeInTheDocument();
    expect(
      await within(upcomingPanel).findByText(
        'No titles are available right now.'
      )
    ).toBeInTheDocument();
  });
});
