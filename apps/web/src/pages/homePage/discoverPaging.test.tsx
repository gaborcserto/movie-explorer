import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import {
  emptyResponse,
  installDiscoverMocks,
  renderDiscover,
} from '../../testUtils/discoverPageSetup';
import { getDiscoverySection } from '../../util/apiUtils';

vi.mock('../../features/news/newsApi', () => ({
  default: vi.fn().mockResolvedValue({
    articles: [],
    page: 1,
    limit: 12,
    hasMore: false,
    status: 'empty',
  }),
}));
vi.mock('../../util/apiUtils');
// Recommendation composition has its own integration coverage.
vi.mock('./homeRecommendations', () => ({ default: () => null }));

describe('Discover feed paging', () => {
  installDiscoverMocks();

  it('filters incomplete new series, fills five slots across pages, and keeps unrated titles', async () => {
    const user = userEvent.setup();
    vi.mocked(getDiscoverySection).mockImplementation(
      async (section, _signal, page = 1) => {
        if (section !== 'new-series') {
          return emptyResponse;
        }

        const results =
          page === 1
            ? [
                {
                  id: 1,
                  mediaType: 'tv' as const,
                  title: '   ',
                  posterUrl: '/blank-title.jpg',
                },
                {
                  id: 2,
                  mediaType: 'tv' as const,
                  title: 'Missing Poster',
                  posterUrl: '',
                },
                {
                  id: 3,
                  mediaType: 'tv' as const,
                  title: 'Unrated Upcoming Series',
                  posterUrl: '/unrated.jpg',
                  rating: 0,
                },
                {
                  id: 4,
                  mediaType: 'tv' as const,
                  title: 'New Series 4',
                  posterUrl: '/4.jpg',
                },
              ]
            : [
                {
                  id: 5,
                  mediaType: 'tv' as const,
                  title: 'New Series 5',
                  posterUrl: '/5.jpg',
                },
                {
                  id: 6,
                  mediaType: 'tv' as const,
                  title: 'New Series 6',
                  posterUrl: '/6.jpg',
                },
                {
                  id: 7,
                  mediaType: 'tv' as const,
                  title: 'New Series 7',
                  posterUrl: '/7.jpg',
                },
                {
                  id: 0,
                  mediaType: 'tv' as const,
                  title: 'Invalid Identity',
                  posterUrl: '/invalid.jpg',
                },
              ];

        return { results, page, totalPages: 2, totalResults: 8 };
      }
    );

    renderDiscover();
    await user.click(
      within(
        screen.getByRole('tablist', { name: 'Series discovery categories' })
      ).getByRole('tab', { name: 'New' })
    );

    const grid = await screen.findByRole('region', { name: 'New Series' });

    expect(grid.querySelectorAll('.discover-row__card')).toHaveLength(5);
    expect(
      screen.getByRole('link', { name: 'Unrated Upcoming Series' })
    ).toHaveAttribute('href', '/series/3');
    expect(screen.queryByRole('link', { name: 'Missing Poster' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Invalid Identity' })).toBeNull();
    expect(screen.queryByText(/0\.0 \/ 10/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
    expect(getDiscoverySection).toHaveBeenCalledWith(
      'new-series',
      expect.any(AbortSignal),
      2
    );
  });

  it('shows fewer than five eligible results when pagination is exhausted', async () => {
    const user = userEvent.setup();
    vi.mocked(getDiscoverySection).mockImplementation(
      async (section, _signal, page = 1) => {
        if (section !== 'popular-movies') {
          return emptyResponse;
        }

        return {
          results: [
            {
              id: page,
              mediaType: 'movie',
              title: `Eligible ${page}`,
              posterUrl: `/eligible-${page}.jpg`,
            },
          ],
          page,
          totalPages: 2,
          totalResults: 2,
        };
      }
    );

    renderDiscover();
    await user.click(
      within(
        screen.getByRole('tablist', { name: 'Movie discovery categories' })
      ).getByRole('tab', { name: 'Popular' })
    );

    const grid = await screen.findByRole('region', { name: 'Popular Movies' });

    expect(grid.querySelectorAll('.discover-row__card')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
    expect(getDiscoverySection).toHaveBeenCalledWith(
      'popular-movies',
      expect.any(AbortSignal),
      2
    );
  });

  it('bounds page scans for feeds with no eligible results', async () => {
    const user = userEvent.setup();
    vi.mocked(getDiscoverySection).mockImplementation(
      async (section, _signal, page = 1) =>
        section === 'popular-movies'
          ? { ...emptyResponse, page, totalPages: 500 }
          : emptyResponse
    );

    renderDiscover();
    await user.click(
      within(
        screen.getByRole('tablist', { name: 'Movie discovery categories' })
      ).getByRole('tab', { name: 'Popular' })
    );
    const panel = await screen.findByRole('tabpanel', {
      name: 'Popular Movies',
    });

    expect(panel).toHaveClass('tab-panel-stable');

    await within(panel).findByText('No titles are available right now.');

    const pagesRequested = () =>
      vi
        .mocked(getDiscoverySection)
        .mock.calls.filter(([section]) => section === 'popular-movies')
        .map(([, , page]) => page);

    await waitFor(() => expect(pagesRequested()).toEqual([1, 2, 3]));
    await user.click(screen.getByRole('button', { name: 'Show more' }));
    await waitFor(() => expect(pagesRequested()).toEqual([1, 2, 3, 4, 5, 6]));
  });

  it('shows five items, reveals cached items in batches of five, and appends unique page results', async () => {
    const user = userEvent.setup();
    const firstPage = Array.from({ length: 20 }, (_, index) => ({
      id: index + 1,
      mediaType: 'movie' as const,
      title: `Popular ${index + 1}`,
      posterUrl: `/poster-${index + 1}.jpg`,
    }));
    vi.mocked(getDiscoverySection).mockImplementation(
      async (section, _signal, page = 1) => {
        if (section === 'popular-movies') {
          return {
            results:
              page === 1
                ? firstPage
                : [
                    firstPage[0],
                    {
                      id: 21,
                      mediaType: 'movie' as const,
                      title: 'Popular 21',
                      posterUrl: '/poster-21.jpg',
                    },
                  ],
            page,
            totalPages: 2,
            totalResults: 21,
          };
        }

        return emptyResponse;
      }
    );

    const { container } = renderDiscover();
    await user.click(
      within(
        screen.getByRole('tablist', { name: 'Movie discovery categories' })
      ).getByRole('tab', { name: 'Popular' })
    );

    const grid = await screen.findByRole('region', { name: 'Popular Movies' });

    expect(grid.querySelectorAll('.discover-row__card')).toHaveLength(5);
    expect(container.querySelector('.discover-featured')).toBeInTheDocument();
    expect(grid.closest('.discover-featured')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Show more' }));

    expect(grid.querySelectorAll('.discover-row__card')).toHaveLength(10);

    await user.click(screen.getByRole('button', { name: 'Show more' }));

    expect(grid.querySelectorAll('.discover-row__card')).toHaveLength(15);

    await user.click(screen.getByRole('button', { name: 'Show more' }));

    expect(grid.querySelectorAll('.discover-row__card')).toHaveLength(20);

    await user.click(screen.getByRole('button', { name: 'Show more' }));

    expect(
      await screen.findByRole('link', { name: 'Popular 21' })
    ).toBeInTheDocument();
    expect(grid.querySelectorAll('.discover-row__card')).toHaveLength(21);
    expect(getDiscoverySection).toHaveBeenCalledWith(
      'popular-movies',
      expect.any(AbortSignal),
      2
    );
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });

  it('filters incomplete results before filling five positions and paginating', async () => {
    const user = userEvent.setup();

    const result = (
      id: number,
      posterUrl?: string,
      title = `Popular ${id}`
    ) => ({
      id,
      mediaType: 'movie' as const,
      title,
      ...(posterUrl !== undefined && { posterUrl }),
    });
    vi.mocked(getDiscoverySection).mockImplementation(
      async (section, _signal, page = 1) => {
        if (section !== 'popular-movies') {
          return emptyResponse;
        }

        const pages: Record<number, ReturnType<typeof result>[]> = {
          1: [
            result(1, '/1.jpg'),
            result(2, ''),
            result(3, '/3.jpg'),
            result(10, '/10.jpg', '   '),
            result(0, '/0.jpg'),
          ],
          2: [result(1, '/1-duplicate.jpg'), result(4, '/4.jpg')],
          3: [result(5, '/5.jpg'), result(6, '/6.jpg')],
          4: [result(7)],
          5: [result(7, '/7.jpg'), result(8, '/8.jpg'), result(9, '/9.jpg')],
        };

        return {
          results: pages[page] ?? [],
          page,
          totalPages: 5,
          totalResults: 9,
        };
      }
    );

    renderDiscover();
    await user.click(
      within(
        screen.getByRole('tablist', { name: 'Movie discovery categories' })
      ).getByRole('tab', { name: 'Popular' })
    );

    const grid = await screen.findByRole('region', { name: 'Popular Movies' });

    expect(grid.querySelectorAll('.discover-row__card')).toHaveLength(5);
    expect(screen.queryByRole('link', { name: 'Popular 2' })).toBeNull();
    expect(screen.queryByRole('link', { name: '   ' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Popular 0' })).toBeNull();
    expect(getDiscoverySection).toHaveBeenCalledWith(
      'popular-movies',
      expect.any(AbortSignal),
      3
    );

    await user.click(screen.getByRole('button', { name: 'Show more' }));

    expect(grid.querySelectorAll('.discover-row__card')).toHaveLength(8);
    expect(screen.getAllByRole('link', { name: 'Popular 1' })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
    expect(getDiscoverySection).toHaveBeenCalledWith(
      'popular-movies',
      expect.any(AbortSignal),
      5
    );
  });

  it('keeps Show more errors local and retries the same page', async () => {
    const user = userEvent.setup();
    let pageTwoFails = true;
    vi.mocked(getDiscoverySection).mockImplementation(
      async (section, _signal, page = 1) => {
        if (section !== 'popular-movies') {
          return emptyResponse;
        }

        if (page === 2 && pageTwoFails) {
          pageTwoFails = false;

          throw new Error('temporary failure');
        }

        return {
          results:
            page === 1
              ? Array.from({ length: 10 }, (_, index) => ({
                  id: index + 1,
                  mediaType: 'movie' as const,
                  title: `Popular ${index + 1}`,
                  posterUrl: `/poster-${index + 1}.jpg`,
                }))
              : [
                  {
                    id: 11,
                    mediaType: 'movie' as const,
                    title: 'Popular 11',
                    posterUrl: '/poster-11.jpg',
                  },
                ],
          page,
          totalPages: 2,
          totalResults: 11,
        };
      }
    );

    renderDiscover();
    await user.click(
      within(
        screen.getByRole('tablist', { name: 'Movie discovery categories' })
      ).getByRole('tab', { name: 'Popular' })
    );
    await user.click(await screen.findByRole('button', { name: 'Show more' }));
    await user.click(await screen.findByRole('button', { name: 'Show more' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'More titles could not load.'
    );

    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(
      await screen.findByRole('link', { name: 'Popular 11' })
    ).toBeInTheDocument();
    // The featured and series Trending loads share one request. Page two fails once, then the retry requests it again.
    expect(getDiscoverySection).toHaveBeenCalledTimes(4);
    expect(getDiscoverySection).toHaveBeenLastCalledWith(
      'popular-movies',
      expect.any(AbortSignal),
      2
    );
  });
});
