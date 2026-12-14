import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { season, series } from '../../testUtils/seriesFixtures';
import * as apiUtils from '../../util/apiUtils';
import {
  fetchMock,
  installSeriesPageMocks,
  setup,
} from '../../testUtils/seriesPageSetup';

vi.mock('../../components/search/headerSearch', () => ({
  default: () => null,
}));

installSeriesPageMocks();

describe('Series page', () => {
  it.each([
    {
      name: 'Season 1 before Specials in an unordered list',
      seasons: [
        { ...season, id: 50, seasonNumber: 5 },
        { ...season, id: 10, seasonNumber: 0 },
        { ...season, id: 20, seasonNumber: 1 },
      ],
      requestedSeason: null,
      selectedSeason: 1,
    },
    {
      name: 'Season 1 when Specials are absent',
      seasons: [
        { ...season, id: 50, seasonNumber: 5 },
        { ...season, id: 20, seasonNumber: 1 },
      ],
      requestedSeason: null,
      selectedSeason: 1,
    },
    {
      name: 'the lowest regular season when Season 1 is absent',
      seasons: [
        { ...season, id: 50, seasonNumber: 5 },
        { ...season, id: 10, seasonNumber: 0 },
        { ...season, id: 20, seasonNumber: 2 },
      ],
      requestedSeason: null,
      selectedSeason: 2,
    },
    {
      name: 'Specials when no regular seasons exist',
      seasons: [{ ...season, seasonNumber: 0 }],
      requestedSeason: null,
      selectedSeason: 0,
    },
    {
      name: 'an explicitly requested available season',
      seasons: [
        { ...season, seasonNumber: 0 },
        { ...season, id: 20, seasonNumber: 1 },
        { ...season, id: 50, seasonNumber: 5 },
      ],
      requestedSeason: '0',
      selectedSeason: 0,
    },
  ])(
    'selects $name by season number',
    async ({ seasons, requestedSeason, selectedSeason }) => {
      fetchMock.mockResolvedValue(Response.json({ ...series, seasons }));
      setup(`/series/1${requestedSeason ? `?season=${requestedSeason}` : ''}`);

      const selectedTab = await screen.findByRole('tab', {
        name:
          selectedSeason === 0
            ? 'Specials, Season 0'
            : `Season ${selectedSeason}`,
      });

      expect(selectedTab).toHaveAttribute('aria-selected', 'true');
      expect(
        screen.getByRole('link', { name: 'View season details' })
      ).toHaveAttribute('href', `/series/1/seasons/${selectedSeason}`);
    }
  );

  it('uses the selected regular season and does not retain episodes when navigating to another series', async () => {
    const firstSeries = {
      ...series,
      seasons: [
        { ...season, id: 20, seasonNumber: 1 },
        { ...season, seasonNumber: 0 },
      ],
    };
    const secondSeries = {
      ...series,
      id: 2,
      title: 'Another Journey',
      seasons: [
        { ...season, seriesId: 2, id: 60, seasonNumber: 3 },
        { ...season, seriesId: 2, id: 70, seasonNumber: 0 },
      ],
    };
    fetchMock.mockImplementation(async (input) => {
      const path = new URL(String(input)).pathname;

      if (path.includes('/seasons/')) {
        const pathParts = path.split('/');
        const seriesIdNumber = Number(pathParts[4]);
        const seasonNumber = Number(pathParts[6]);

        return Response.json({
          ...season,
          id: seriesIdNumber * 100 + seasonNumber,
          seriesId: seriesIdNumber,
          seasonNumber,
          episodeCount: 0,
          episodes: [],
        });
      }

      return Response.json(path.endsWith('/2') ? secondSeries : firstSeries);
    });
    const user = userEvent.setup();
    setup('/series/1');

    const firstSeasonTab = await screen.findByRole('tab', { name: 'Season 1' });

    expect(firstSeasonTab).toHaveAttribute('aria-selected', 'true');
    expect(
      await screen.findByText('No episodes available for this season yet.')
    ).toBeVisible();

    await user.click(screen.getByRole('link', { name: 'Other series' }));

    const secondSeasonTab = await screen.findByRole('tab', {
      name: 'Season 3',
    });

    expect(secondSeasonTab).toHaveAttribute('aria-selected', 'true');
    expect(
      await screen.findByText('No episodes available for this season yet.')
    ).toBeVisible();
    expect(screen.queryByText('The Journey episode')).toBeNull();
  });

  it.each([
    { airDate: '2025-04-01', hasYear: true },
    { airDate: null, hasYear: false },
  ])(
    'shows available season year and episode count in one compact row',
    async ({ airDate, hasYear }) => {
      fetchMock.mockResolvedValue(
        Response.json({
          ...series,
          seasons: [{ ...season, airDate, episodeCount: 10 }],
        })
      );
      setup('/series/1');

      await screen.findByRole('link', { name: 'View season details' });

      const facts = document.querySelector('.season-preview__facts');

      expect(facts).toHaveTextContent(
        hasYear ? '2025·10 Episodes' : '10 Episodes'
      );

      const year = facts?.querySelector('.season-preview__year');

      if (hasYear) {
        expect(year).toHaveTextContent('2025');
      } else {
        expect(year).not.toBeInTheDocument();
      }

      expect(
        facts?.querySelector('.season-preview__episode-count')
      ).toHaveTextContent('10 Episodes');
      expect(facts).not.toHaveTextContent('Year');
    }
  );

  it.each(['network', 'http', 'invalid-response'] as const)(
    'keeps series details available when the Watch Providers client fails: %s',
    async (failure) => {
      vi.mocked(apiUtils.getWatchProviders).mockRestore();
      fetchMock.mockImplementation(async (input) => {
        if (String(input).endsWith('/watch-providers')) {
          if (failure === 'network') {
            throw new TypeError('private network details');
          }

          return failure === 'http'
            ? new Response('private server error', { status: 502 })
            : Response.json({ providers: [{ id: 'invalid' }] });
        }

        return Response.json(series);
      });

      try {
        await act(async () => {
          setup('/series/1');
        });

        expect(fetchMock).toHaveBeenCalledWith(
          'http://localhost:4000/api/v1/series/1/watch-providers',
          { signal: expect.any(AbortSignal) }
        );
        expect(
          screen.getByRole('heading', { name: series.title })
        ).toBeVisible();
        expect(
          screen.queryByRole('heading', { name: 'Where to watch' })
        ).toBeNull();
        expect(screen.queryByRole('alert')).toBeNull();
        expect(screen.queryByText(/private/)).toBeNull();
      } finally {
        vi.spyOn(apiUtils, 'getWatchProviders').mockResolvedValue({
          providers: [],
        });
      }
    }
  );

  it.each([
    ['/series/1', 'The Journey'],
    ['/series/1/seasons/0', 'Special stories'],
    ['/series/1/seasons/0/episodes/3', 'Arrival'],
  ])(
    'uses the Movie page, hero and content framework at %s',
    async (path, title) => {
      const { container } = setup(path);
      const heading = await screen.findByRole('heading', {
        level: 1,
        name: title,
      });
      const detailSelector =
        path === '/series/1'
          ? '.movie-details__metadata dt'
          : '.series-detail__metadata';
      const expectedSelector = path.includes('/episodes/')
        ? '.series-detail__context'
        : detailSelector;

      expect(heading).toHaveClass('movie-details__title');
      expect(heading.closest('.movie-details__container')).not.toBeNull();
      expect(
        heading.closest('.detail-page__hero > .movie-details.container')
      ).not.toBeNull();
      expect(container.querySelector('header')).toBeNull();
      expect(container.querySelector(expectedSelector)).not.toBeNull();

      if (path !== '/series/1') {
        expect(container.querySelector('.personal-library-actions')).toBeNull();
      }

      expect(
        container
          .querySelector('.movie-details__lower-content .details-section')
          ?.closest('.container')
      ).toHaveClass('movie-details__lower-content');
      expect(screen.getAllByRole('main')).toHaveLength(1);
      expect(screen.queryByRole('contentinfo')).toBeNull();
    }
  );

  it('presents Retry-After guidance through the shared error state', async () => {
    fetchMock.mockResolvedValue(
      new Response('', { status: 429, headers: { 'Retry-After': '12' } })
    );
    setup('/series/1');

    expect(
      await screen.findByRole('heading', { name: 'Please try again shortly' })
    ).toBeInTheDocument();
    expect(screen.getByText(/wait about 12 seconds/)).toBeInTheDocument();
  });

  it('wraps a long series title and omits genres when none are available', async () => {
    const title = 'A Very Long Series Title That Needs To Wrap Across Lines';
    fetchMock.mockResolvedValue(
      Response.json({ ...series, title, genres: [' ', ''] })
    );

    setup('/series/1');

    expect(
      await screen.findByRole('heading', { level: 1, name: title })
    ).toBeInTheDocument();
    expect(document.querySelector('.movie-details__genre')).toBeNull();
  });

  it('renders the complete Series overview without truncation controls', async () => {
    const description = 'A complete series overview that stays intact. '.repeat(
      12
    );
    fetchMock.mockResolvedValue(Response.json({ ...series, description }));

    setup('/series/1');

    await screen.findByRole('heading', { level: 1, name: series.title });

    expect(
      document.querySelector('.movie-details__overview')?.textContent
    ).toBe(description);
    expect(
      screen.queryByRole('button', { name: /^(Show more|Show less)$/i })
    ).toBeNull();
  });

  it.each(['', '   '])(
    'preserves empty Series overview text (%j)',
    async (description) => {
      fetchMock.mockResolvedValue(Response.json({ ...series, description }));

      setup('/series/1');

      await screen.findByRole('heading', { level: 1, name: series.title });

      expect(
        document.querySelector('.movie-details__overview')?.textContent
      ).toBe(description);
    }
  );

  it('keeps zero counts highlighted and Last aired in Series Information', async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        ...series,
        originalTitle: series.title,
        seasonCount: 0,
        episodeCount: 0,
        lastAirDate: '2026-02-03',
      })
    );

    setup('/series/1');

    await screen.findByRole('heading', { level: 1, name: series.title });
    const seasons = screen.getByText('0 seasons');
    const episodes = screen.getByText('0 episodes');
    const informationSection = screen
      .getByRole('heading', { name: 'Series Information' })
      .closest('.series-information');

    expect(seasons.parentElement).toHaveClass('movie-details__data');
    expect(episodes.parentElement).toBe(seasons.parentElement);
    expect(screen.getAllByText('0 seasons')).toHaveLength(1);
    expect(screen.getAllByText('0 episodes')).toHaveLength(1);
    expect(informationSection).toHaveTextContent('2/3/2026');
    expect(informationSection).toHaveTextContent('Returning Series');
    expect(informationSection).not.toHaveTextContent('0 seasons');
    expect(informationSection).not.toHaveTextContent('0 episodes');
    expect(
      screen.queryByText(series.title, { selector: '.series-original-title' })
    ).toBeNull();
  });

  it.each([
    '/series/0',
    '/series/1/seasons/-1',
    '/series/1/seasons/0/episodes/0',
    '/series/1/seasons/-1/episodes/1',
  ])('rejects invalid coordinates at %s without requests', async (path) => {
    setup(path);

    expect(
      await screen.findByText(/Invalid .* coordinates/)
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByText(/NaN/)).not.toBeInTheDocument();
  });

  it('shows loading then a missing-resource response', async () => {
    let resolve: (response: Response) => void = () => undefined;
    fetchMock.mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done;
        })
    );
    setup('/series/1');

    expect(screen.getByLabelText('Loading Series')).toHaveAttribute(
      'aria-busy',
      'true'
    );

    await act(async () => resolve(new Response('', { status: 404 })));

    expect(await screen.findByText('Series not found')).toBeInTheDocument();
  });

  it('supports provider error recovery', async () => {
    fetchMock.mockResolvedValueOnce(new Response('', { status: 502 }));
    setup('/series/1');
    const retry = await screen.findByRole('button', { name: /try again/i });
    fireEvent.click(retry);

    expect(
      await screen.findByRole('heading', { name: 'The Journey', level: 1 })
    ).toBeInTheDocument();
  });

  it('cancels obsolete series work and ignores its late response', async () => {
    let resolve: (response: Response) => void = () => undefined;
    let signal: AbortSignal | null | undefined;
    fetchMock.mockImplementationOnce((_url, init) => {
      signal = init?.signal;

      return new Promise((done) => {
        resolve = done;
      });
    });
    setup('/series/1');
    fetchMock.mockResolvedValue(
      Response.json({ ...series, id: 2, title: 'Second series' })
    );
    fireEvent.click(screen.getByRole('link', { name: 'Other series' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Second series' })
    ).toBeInTheDocument();

    await act(async () => resolve(Response.json(series)));

    expect(signal?.aborted).toBe(true);

    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { level: 1, name: 'The Journey' })
      ).not.toBeInTheDocument()
    );
  });
});

describe('Series details polish edge cases', () => {
  it('opens the series poster first and navigates the available poster collection', async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        ...series,
        posterUrl: '/series-poster.jpg',
        posterSrcSet: '/series-large.jpg 2x, /series-original.jpg 3x',
        images: {
          posters: [
            {
              thumbnailUrl: '/series-poster.jpg',
              fullUrl: '/series-original.jpg',
            },
            {
              thumbnailUrl: '/alternate-poster.jpg',
              fullUrl: '/alternate-original.jpg',
            },
          ],
          backdrops: [
            {
              thumbnailUrl: '/backdrop.jpg',
              fullUrl: '/backdrop-original.jpg',
            },
          ],
          sections: {
            posters: { status: 'available' },
            backdrops: { status: 'available' },
          },
        },
      })
    );
    setup('/series/1');

    const poster = await screen.findByRole('img', {
      name: `Poster for ${series.title}`,
    });

    expect(poster).toHaveAttribute('src', '/series-poster.jpg');

    fireEvent.load(poster);
    const trigger = screen.getByRole('button', {
      name: `Open poster gallery for ${series.title}`,
    });
    await userEvent.click(trigger);

    const dialog = screen.getByRole('dialog', {
      name: `${series.title} photo viewer`,
    });

    expect(dialog.querySelector('img')).toHaveAttribute(
      'src',
      '/series-original.jpg'
    );
    expect(screen.getByText('1 / 2')).toBeInTheDocument();

    await userEvent.keyboard('{ArrowRight}');

    expect(dialog.querySelector('img')).toHaveAttribute(
      'src',
      '/alternate-original.jpg'
    );
    expect(dialog.querySelector('img')).not.toHaveAttribute(
      'src',
      '/backdrop-original.jpg'
    );

    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('keeps the series hero dark when a backdrop image is available', async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        ...series,
        backdropUrl: 'https://images.test/w500/series-backdrop.jpg',
      })
    );
    setup('/series/1');

    expect(
      await screen.findByRole('heading', { name: series.title, level: 1 })
    ).toBeVisible();
    expect(document.querySelector('.detail-page__backdrop')).toBeNull();
    expect(
      screen.getByRole('img', { name: `Poster for ${series.title}` })
    ).toBeInTheDocument();
  });

  it.each([
    { seasons: [] },
    { seasons: [season] },
    { seasons: [{ ...season, seasonNumber: 9, title: 'Season Nine' }] },
  ])(
    'handles empty, Specials-only and single sparse seasons %#',
    async ({ seasons }) => {
      fetchMock.mockResolvedValue(Response.json({ ...series, seasons }));
      setup('/series/1');
      await screen.findByRole('heading', { level: 1, name: series.title });
      if (!seasons.length) {
        expect(
          screen.getByText('No season information available.')
        ).toBeVisible();
        expect(screen.queryByRole('tablist', { name: 'Seasons' })).toBeNull();
      } else {
        const seasonTabs = within(
          screen.getByRole('tablist', { name: 'Seasons' })
        );

        expect(seasonTabs.getAllByRole('tab')).toHaveLength(1);
        expect(seasonTabs.getByRole('tab')).toHaveAttribute(
          'aria-selected',
          'true'
        );
        expect(
          screen.queryByRole('button', { name: 'Next season' })
        ).toBeNull();
        expect(
          screen.getByRole('link', { name: 'View season details' })
        ).toHaveAttribute(
          'href',
          `/series/1/seasons/${seasons[0].seasonNumber}`
        );

        const panel = screen.getByRole('tabpanel', {
          name:
            seasons[0].seasonNumber === 0
              ? 'Specials, Season 0'
              : `Season ${seasons[0].seasonNumber}`,
        });

        expect(panel).not.toHaveTextContent('Air date');
        expect(panel).not.toHaveTextContent('undefined');
        expect(panel).not.toHaveTextContent('null');
      }

      expect(fetchMock).toHaveBeenCalledTimes(seasons.length ? 2 : 1);
    }
  );

  it('discloses every creator and network through native summaries', async () => {
    const user = userEvent.setup();
    const creators = Array.from({ length: 15 }, (_, index) => ({
      id: 100 + index,
      name: `Creator ${index}`,
    }));
    const networks = Array.from({ length: 12 }, (_, index) => ({
      id: 200 + index,
      name: `Network ${index}`,
      logoUrl: null,
      originCountry: null,
    }));
    fetchMock.mockResolvedValue(
      Response.json({ ...series, creators, networks })
    );
    setup('/series/1');
    await screen.findByRole('heading', { level: 1, name: series.title });
    const creatorSummary = screen.getByLabelText(
      'Creators: 15, expand or collapse'
    );
    const disclosure = creatorSummary.closest('details');

    expect(disclosure).not.toHaveAttribute('open');
    expect(screen.getByRole('link', { name: 'Creator 14' })).not.toBeVisible();

    creatorSummary.focus();
    await user.click(creatorSummary);

    expect(disclosure).toHaveAttribute('open');
    expect(screen.getByRole('link', { name: 'Creator 14' })).toHaveAttribute(
      'href',
      '/person/114'
    );

    await user.click(creatorSummary);

    expect(disclosure).not.toHaveAttribute('open');
    expect(creatorSummary).toHaveFocus();

    const networkSummary = screen.getByLabelText(
      'Networks: 12, expand or collapse'
    );
    await user.click(networkSummary);

    expect(networkSummary.closest('details')).toHaveAttribute('open');
    expect(screen.getByText('Network 11')).toBeVisible();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
