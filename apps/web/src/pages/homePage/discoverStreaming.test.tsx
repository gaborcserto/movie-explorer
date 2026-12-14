import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import {
  emptyResponse,
  installDiscoverMocks,
  renderDiscover,
} from '../../testUtils/discoverPageSetup';
import useBrowsingPreferences from '../../features/preferences/browsingPreferences';
import {
  getStreamingProviderSection,
  getStreamingProviders,
} from '../../util/apiUtils';

vi.mock('../../util/apiUtils');
// Recommendation composition has its own integration coverage.
vi.mock('./homeRecommendations', () => ({ default: () => null }));

describe('Discover streaming providers', () => {
  installDiscoverMocks();

  it('filters streaming titles by media type and restores the All feed', async () => {
    const user = userEvent.setup();
    vi.mocked(getStreamingProviderSection).mockResolvedValue({
      ...emptyResponse,
      totalResults: 2,
      results: [
        {
          id: 901,
          mediaType: 'movie',
          title: 'Stream Movie',
          posterUrl: '/movie.jpg',
        },
        {
          id: 902,
          mediaType: 'tv',
          title: 'Stream Series',
          posterUrl: '/series.jpg',
        },
      ],
    });
    renderDiscover();

    const section = screen.getByRole('region', { name: 'Streaming' });
    await within(section).findByText('Stream Movie');
    const control = within(section).getByRole('group', {
      name: 'Streaming media type',
    });
    expect(within(control).getAllByRole('button')).toHaveLength(3);
    expect(
      within(control).getByRole('button', { name: 'All' })
    ).toHaveAttribute('aria-pressed', 'true');
    const seriesButton = within(control).getByRole('button', {
      name: 'Series',
    });
    seriesButton.focus();
    await user.keyboard('{Enter}');
    expect(seriesButton).toHaveFocus();
    expect(seriesButton).toHaveAttribute('aria-pressed', 'true');

    await waitFor(() =>
      expect(
        within(section).queryByText('Stream Movie')
      ).not.toBeInTheDocument()
    );
    expect(await within(section).findByText('Stream Series')).toBeVisible();

    await user.click(within(control).getByRole('button', { name: 'Movies' }));
    expect(await within(section).findByText('Stream Movie')).toBeVisible();
    expect(within(section).queryByText('Stream Series')).toBeNull();
    await user.click(within(control).getByRole('button', { name: 'All' }));

    expect(await within(section).findByText('Stream Movie')).toBeVisible();
    expect(within(section).getByText('Stream Series')).toBeVisible();
  });

  it('shows mixed provider results with the proper detail routes and keyboard tabs', async () => {
    const user = userEvent.setup();
    vi.mocked(getStreamingProviderSection).mockImplementation(
      async (providerId) =>
        providerId === 101
          ? {
              results: [
                {
                  id: 50,
                  mediaType: 'movie',
                  title: 'Stream Movie',
                  posterUrl: '/stream-movie.jpg',
                },
                {
                  id: 51,
                  mediaType: 'tv',
                  title: 'Stream Series',
                  posterUrl: '/stream-series.jpg',
                },
              ],
              page: 1,
              totalPages: 1,
              totalResults: 2,
            }
          : emptyResponse
    );

    renderDiscover();

    expect(getStreamingProviders).toHaveBeenCalledWith(
      'US',
      expect.any(AbortSignal)
    );
    expect(
      await screen.findByRole('link', { name: 'Stream Movie' })
    ).toHaveAttribute('href', '/movie/50');
    expect(screen.getByRole('link', { name: 'Stream Series' })).toHaveAttribute(
      'href',
      '/series/51'
    );

    const providerTabs = screen.getByRole('tablist', {
      name: 'Streaming providers available in the selected region',
    });
    const netflixTab = within(providerTabs).getByRole('tab', {
      name: 'Netflix',
    });
    netflixTab.focus();
    await user.keyboard('{ArrowRight}');

    const skyShowtimeTab = within(providerTabs).getByRole('tab', {
      name: 'SkyShowtime',
    });

    expect(skyShowtimeTab).toHaveFocus();
    expect(skyShowtimeTab).toHaveAttribute('aria-selected', 'true');
    expect(
      screen.queryByRole('link', { name: 'Stream Movie' })
    ).not.toBeInTheDocument();
  });

  it('scrolls the selected provider fully into view within its own tab strip', async () => {
    const user = userEvent.setup();

    renderDiscover();

    const providerTabs = await screen.findByRole('tablist', {
      name: 'Streaming providers available in the selected region',
    });
    const appleTab = within(providerTabs).getByRole('tab', {
      name: 'Apple TV+',
    });
    const cardRail = document.querySelector<HTMLElement>(
      '.discover-row__viewport'
    );

    if (!cardRail) {
      throw new Error('The Movies card rail was not rendered.');
    }

    const providerTabsBounds = vi
      .spyOn(providerTabs, 'getBoundingClientRect')
      .mockReturnValue({
        x: 0,
        y: 0,
        width: 250,
        height: 44,
        top: 0,
        right: 250,
        bottom: 44,
        left: 0,
        toJSON: () => ({}),
      });
    const appleTabBounds = vi
      .spyOn(appleTab, 'getBoundingClientRect')
      .mockReturnValue({
        x: 310,
        y: 0,
        width: 80,
        height: 44,
        top: 0,
        right: 390,
        bottom: 44,
        left: 310,
        toJSON: () => ({}),
      });
    const pageScroll = vi
      .spyOn(window, 'scrollTo')
      .mockImplementation(() => {});
    providerTabs.scrollLeft = 0;
    cardRail.scrollLeft = 24;

    await user.click(appleTab);

    await waitFor(() => {
      expect(providerTabs.scrollLeft).toBe(140);
      expect(getStreamingProviderSection).toHaveBeenCalledWith(
        106,
        'US',
        1,
        expect.any(AbortSignal)
      );
    });

    expect(appleTab).toHaveAttribute('aria-selected', 'true');
    expect(cardRail.scrollLeft).toBe(24);
    expect(pageScroll).not.toHaveBeenCalled();

    providerTabsBounds.mockRestore();
    appleTabBounds.mockRestore();
    pageScroll.mockRestore();
  });

  it('offers only regional providers that exist in the catalog', async () => {
    vi.mocked(getStreamingProviders).mockResolvedValue([
      { id: 901, name: 'Netflix' },
    ]);

    renderDiscover();

    const providerTabs = await screen.findByRole('tablist', {
      name: 'Streaming providers available in the selected region',
    });

    expect(within(providerTabs).getAllByRole('tab')).toHaveLength(1);

    await waitFor(() =>
      expect(
        within(providerTabs).getByRole('tab', { name: 'Netflix' })
      ).toHaveAttribute('aria-selected', 'true')
    );

    await waitFor(() =>
      expect(getStreamingProviderSection).toHaveBeenCalledWith(
        901,
        'US',
        1,
        expect.any(AbortSignal)
      )
    );
  });

  it('hides streaming results that do not have a usable poster', async () => {
    vi.mocked(getStreamingProviderSection).mockResolvedValue({
      results: [
        {
          id: 71,
          mediaType: 'movie',
          title: 'Posterless Stream',
        },
        {
          id: 72,
          mediaType: 'tv',
          title: '   ',
          posterUrl: '/blank-title.jpg',
        },
        {
          id: 0,
          mediaType: 'movie',
          title: 'Invalid Identity',
          posterUrl: '/invalid.jpg',
        },
      ],
      page: 1,
      totalPages: 1,
      totalResults: 1,
    });

    renderDiscover();

    const streaming = screen.getByRole('region', { name: 'Streaming' });

    expect(
      await within(streaming).findByText('No titles are available right now.')
    ).toBeInTheDocument();
    expect(
      within(streaming).queryByRole('link', { name: 'Posterless Stream' })
    ).toBeNull();
  });
  test('reflects provider selection changes in the Streaming tabs immediately', async () => {
    vi.mocked(getStreamingProviders).mockResolvedValue([
      { id: 8, name: 'Netflix' },
      { id: 9, name: 'Hulu' },
    ]);

    renderDiscover();

    const tabLabels = () => {
      const providerTabs = screen.getByRole('tablist', {
        name: 'Streaming providers available in the selected region',
      });

      return within(providerTabs)
        .queryAllByRole('tab')
        .map((tab) => tab.textContent);
    };

    await waitFor(() => expect(tabLabels()).toEqual(['Netflix', 'Hulu']));

    act(() => useBrowsingPreferences.getState().toggleService('US', 8));

    await waitFor(() => expect(tabLabels()).toEqual(['Hulu']));
    expect(
      within(
        screen.getByRole('tablist', {
          name: 'Streaming providers available in the selected region',
        })
      ).getByRole('tab', { name: 'Hulu' })
    ).toHaveAttribute('aria-selected', 'true');

    act(() => useBrowsingPreferences.getState().toggleService('US', 8));

    await waitFor(() => expect(tabLabels()).toEqual(['Netflix', 'Hulu']));
  });

  test('explains how to choose services without restoring the defaults when none are selected', async () => {
    vi.mocked(getStreamingProviders).mockResolvedValue([
      { id: 8, name: 'Netflix' },
    ]);
    useBrowsingPreferences.setState({ servicesByRegion: { US: [] } });

    renderDiscover();

    expect(
      await screen.findByText(
        'Choose streaming services under My Services in the menu to see them here.'
      )
    ).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Netflix' })).toBeNull();
  });
});
