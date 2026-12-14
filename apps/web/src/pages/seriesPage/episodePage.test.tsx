import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  credits,
  episode,
  season,
  series,
} from '../../testUtils/seriesFixtures';
import {
  fetchMock,
  installSeriesPageMocks,
  setup,
} from '../../testUtils/seriesPageSetup';

vi.mock('../../components/search/headerSearch', () => ({
  default: () => null,
}));

installSeriesPageMocks();

describe('Episode page', () => {
  it('navigates series → Specials → episode and uses actual sparse neighbors with no redundant season fetch', async () => {
    const user = userEvent.setup();
    setup('/series/1');
    await user.click(
      await screen.findByRole('tab', { name: 'Specials, Season 0' })
    );
    await user.click(
      await screen.findByRole('link', { name: /^View season details/ })
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Special stories' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Specials: Special stories' })
    ).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Overview' })).toBeVisible();
    expect(screen.getByText('No season overview available.')).toBeVisible();

    await user.click(screen.getByRole('link', { name: /^3\. Arrival/ }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Arrival' })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^The Journey/ })).toHaveAttribute(
      'href',
      '/series/1'
    );
    expect(document.querySelector('.details-ratings')).toBeNull();

    const breadcrumb = screen.getByRole('navigation', { name: 'Breadcrumb' });
    const episodeTitle = screen.getByRole('heading', {
      level: 1,
      name: 'Arrival',
    });
    const episodeDetails = screen.getByLabelText('Episode details');
    const overview = screen.getByRole('heading', { name: 'Overview' });

    expect(episodeTitle.compareDocumentPosition(breadcrumb)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(breadcrumb.compareDocumentPosition(overview)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(episodeDetails).toHaveTextContent('1/2/2026 · 24 min');

    expect(
      within(breadcrumb).getByRole('link', { name: /^Specials/ })
    ).toHaveAttribute('href', '/series/1/seasons/0');
    expect(within(breadcrumb).getByText('Episode 3')).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(
      screen.getByRole('link', { name: /^Previous: 1\. Beginning/ })
    ).toHaveAttribute('href', '/series/1/seasons/0/episodes/1');
    expect(
      screen.getByRole('link', { name: /^Next: 8\. Departure/ })
    ).toHaveAttribute('href', '/series/1/seasons/0/episodes/8');
    expect(
      screen.getByRole('navigation', { name: 'Episode navigation' })
    ).toHaveTextContent('Previous Episode');
    expect(
      screen.getByRole('navigation', { name: 'Episode navigation' })
    ).toHaveTextContent('Next Episode');
    expect(
      screen
        .getByRole('navigation', { name: 'Episode navigation' })
        .querySelectorAll('svg[aria-hidden="true"]')
    ).toHaveLength(2);
    expect(screen.getByRole('link', { name: /^Guest Actor/ })).toHaveAttribute(
      'href',
      '/person/12'
    );
    expect(screen.getByText('Showing 1 of 1 guest stars')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Guest stars' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Writing' })).toBeVisible();
    expect(screen.getByText(/Writer, Story/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(4);

    await user.click(
      screen.getByRole('link', { name: /^Next: 8\. Departure/ })
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Departure' })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /^Next:/ })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /^Previous: 3\. Arrival/ })
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it('loads direct Episode URLs with their Series breadcrumb and season context', async () => {
    setup('/series/1/seasons/0/episodes/3');

    expect(
      await screen.findByRole('heading', { name: 'Arrival', level: 1 })
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('link', { name: /^Next: 8\. Departure/ })
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Episode details')).toHaveTextContent(
      '1/2/2026 · 24 min'
    );
    expect(screen.queryByText('0 votes')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^TMDB rating:/)).not.toBeInTheDocument();
    expect(screen.queryByText('0.0')).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(screen.getByRole('link', { name: /^The Journey/ })).toHaveAttribute(
      'href',
      '/series/1'
    );
  });

  it('keeps episode details when optional season context fails and supports retry', async () => {
    fetchMock.mockImplementation(async (input) =>
      String(input).includes('/episodes/')
        ? Response.json(episode)
        : new Response('', { status: 502 })
    );
    setup('/series/1/seasons/0/episodes/3');

    expect(
      await screen.findByRole('heading', { name: 'Arrival', level: 1 })
    ).toBeInTheDocument();

    const retry = await screen.findByRole('button', {
      name: 'Retry season context',
    });
    fetchMock.mockResolvedValueOnce(Response.json(season));
    fireEvent.click(retry);

    expect(
      await screen.findByRole('link', { name: /^Next: 8\. Departure/ })
    ).toBeInTheDocument();
  });

  it('keeps season episodes when parent context fails', async () => {
    fetchMock.mockImplementation(async (input) =>
      String(input).includes('/seasons/')
        ? Response.json(season)
        : new Response('', { status: 404 })
    );
    setup('/series/1/seasons/0');

    expect(
      await screen.findByRole('link', { name: /^3\. Arrival/ })
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: 'Retry series context' })
    ).toBeInTheDocument();
  });

  it('shows missing episode metadata safely', async () => {
    fetchMock.mockImplementation(async (input) =>
      Response.json(
        String(input).includes('/episodes/')
          ? {
              ...episode,
              description: null,
              airDate: null,
              runtimeMinutes: null,
              rating: null,
              voteCount: null,
              credits: { ...credits, cast: [], guestStars: [], crew: [] },
            }
          : season
      )
    );
    setup('/series/1/seasons/0/episodes/3');

    expect(
      await screen.findByText('No episode overview available.')
    ).toBeInTheDocument();
    expect(screen.getByText('No cast listed.')).toBeInTheDocument();
    expect(screen.queryByText('Runtime')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/TMDB rating/)).not.toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'Still from Arrival' })
    ).toBeInTheDocument();
  });

  it('renders an empty upcoming season', async () => {
    fetchMock.mockImplementation(async (input) =>
      Response.json(
        String(input).includes('/seasons/')
          ? { ...season, episodes: [], episodeCount: 0 }
          : series
      )
    );
    setup('/series/1/seasons/0');

    expect(
      await screen.findByText('No episodes available for this season yet.')
    ).toBeInTheDocument();
  });

  it('recovers unavailable credits without discarding usable base guests or crew', async () => {
    fetchMock.mockImplementation(async (input) => {
      if (String(input).endsWith('/credits')) {
        return Response.json({
          ...credits,
          guestStars: [],
          crew: [],
          sections: {
            cast: { status: 'available' },
            guestStars: { status: 'unavailable' },
            crew: { status: 'unavailable' },
          },
        });
      }

      return Response.json(
        String(input).includes('/episodes/')
          ? {
              ...episode,
              credits: {
                ...credits,
                cast: [],
                sections: {
                  ...credits.sections,
                  cast: { status: 'unavailable' },
                },
              },
            }
          : season
      );
    });
    setup('/series/1/seasons/0/episodes/3');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Retry episode credits' })
    );

    expect(
      await screen.findByRole('link', { name: /^Regular Actor/ })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /^Guest Actor/ })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /^Episode Writer/ })
    ).toBeInTheDocument();
  });

  it('resets episode content and ignores stale results on rapid navigation', async () => {
    let resolve: (response: Response) => void = () => undefined;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        })
    );
    setup('/series/1/seasons/0/episodes/3');
    fireEvent.click(screen.getByRole('link', { name: /^Other episode/ }));

    expect(
      await screen.findByRole('heading', { name: 'Departure', level: 1 })
    ).toBeInTheDocument();

    await act(async () => resolve(Response.json(episode)));

    expect(
      screen.queryByRole('heading', { name: 'Arrival', level: 1 })
    ).not.toBeInTheDocument();
  });
});
