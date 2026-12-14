import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { series } from '../../testUtils/seriesFixtures';
import {
  fetchMock,
  installSeriesPageMocks,
  setup,
} from '../../testUtils/seriesPageSetup';

vi.mock('../../components/search/headerSearch', () => ({
  default: () => null,
}));

installSeriesPageMocks();

describe('Series credits', () => {
  it('renders accessible Cast and Crew tabs and keeps each preview mounted', async () => {
    const user = userEvent.setup();
    const castObservers: {
      callback: ResizeObserverCallback;
      observed: Set<Element>;
    }[] = [];

    const CastResizeObserverMock = function CastResizeObserverMock(
      this: object,
      callback: ResizeObserverCallback
    ) {
      const observed = new Set<Element>();
      castObservers.push({ callback, observed });
      Object.assign(this, {
        observe: (element: Element) => observed.add(element),
        disconnect: () => observed.clear(),
        unobserve: (element: Element) => observed.delete(element),
      });
    };
    vi.stubGlobal('ResizeObserver', CastResizeObserverMock);
    fetchMock.mockResolvedValue(
      Response.json({
        ...series,
        credits: {
          cast: Array.from({ length: 40 }, (_, index) => ({
            id: 20 + index,
            name: `Actor ${index + 1}`,
            totalEpisodeCount: 8,
            characters: [
              {
                creditId: `role-${index}`,
                character: 'Guide',
                episodeCount: 8,
              },
            ],
          })),
          crew: [
            {
              id: 44,
              name: 'Writer Producer',
              departments: [
                { department: 'Writing', totalEpisodeCount: 8 },
                { department: 'Production', totalEpisodeCount: 8 },
              ],
              jobs: [
                {
                  creditId: 'writer',
                  job: 'Writer',
                  department: 'Writing',
                  episodeCount: 8,
                },
                {
                  creditId: 'producer',
                  job: 'Producer',
                  department: 'Production',
                  episodeCount: 8,
                },
              ],
            },
            ...Array.from({ length: 15 }, (_, index) => ({
              id: 100 + index,
              name: `Crew ${index + 1}`,
              departments: [
                { department: 'Directing', totalEpisodeCount: index + 1 },
              ],
              jobs: [
                {
                  creditId: `director-${index}`,
                  job: 'Director',
                  department: 'Directing',
                  episodeCount: index + 1,
                },
              ],
            })),
          ],
          sections: {
            cast: { status: 'available' },
            crew: { status: 'available' },
          },
        },
      })
    );

    setup('/series/1');
    const castTab = await screen.findByRole('tab', { name: 'Cast' });
    const crewTab = screen.getByRole('tab', { name: 'Crew' });
    const castPanel = screen.getByRole('tabpanel', { name: 'Cast' });
    const cast = within(castPanel);

    expect(castTab).toHaveAttribute('aria-selected', 'true');
    expect(
      document.querySelector('.series-credits > .tab-panel-stable')
    ).toBeInTheDocument();
    expect(screen.getByRole('tabpanel', { name: 'Cast' })).toBeVisible();
    expect(cast.getByRole('link', { name: /^Actor 1(?!\d)/ })).toBeVisible();

    const castScroll = cast.getByRole('region', { name: 'cast members' });
    const castObserver = castObservers.find(({ observed }) =>
      observed.has(castScroll)
    );

    expect(castObserver).toBeDefined();

    act(() =>
      castObserver?.callback(
        [{ contentRect: { width: 900 } } as ResizeObserverEntry],
        {} as ResizeObserver
      )
    );

    expect(cast.getByRole('status')).toHaveTextContent(
      'Showing 12 of 40 cast members'
    );

    act(() =>
      castObserver?.callback(
        [{ contentRect: { width: 1300 } } as ResizeObserverEntry],
        {} as ResizeObserver
      )
    );

    expect(cast.getByRole('status')).toHaveTextContent(
      'Showing 12 of 40 cast members'
    );

    act(() =>
      castObserver?.callback(
        [{ contentRect: { width: 800 } } as ResizeObserverEntry],
        {} as ResizeObserver
      )
    );

    expect(cast.getByRole('status')).toHaveTextContent(
      'Showing 14 of 40 cast members'
    );
    expect(cast.getByRole('link', { name: /^Actor 14/ })).toBeVisible();
    expect(cast.queryByRole('link', { name: /^Actor 15/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /^Writer Producer/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Show more cast' }));

    expect(cast.getByRole('status')).toHaveTextContent(
      'Showing 22 of 40 cast members'
    );
    expect(cast.getByRole('link', { name: /^Actor 22/ })).toBeVisible();
    expect(cast.queryByRole('link', { name: /^Actor 23/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Show more cast' }));

    expect(cast.getByRole('status')).toHaveTextContent(
      'Showing 30 of 40 cast members'
    );
    expect(cast.getByRole('link', { name: /^Actor 30/ })).toBeVisible();
    expect(cast.queryByRole('link', { name: /^Actor 31/ })).toBeNull();

    castTab.focus();
    await user.keyboard('{ArrowRight}');

    expect(crewTab).toHaveFocus();
    expect(crewTab).toHaveAttribute('aria-selected', 'true');

    const crewPanel = screen.getByRole('tabpanel', { name: 'Crew' });
    const crew = within(crewPanel);

    expect(crewPanel).toBeVisible();
    expect(crew.queryByRole('link', { name: /^Writer Producer/ })).toBeNull();
    expect(crew.queryByRole('link', { name: /^Crew 15/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Show more crew' }));

    expect(crew.getByRole('link', { name: /^Crew 15/ })).toBeVisible();
    expect(
      crew.getAllByRole('link', { name: /^Writer Producer/ })
    ).toHaveLength(2);
    expect(screen.getByText('Writer — 8 episodes')).toBeVisible();
    expect(screen.getByText('Producer — 8 episodes')).toBeVisible();

    crewTab.focus();
    await user.keyboard('{Home}');

    expect(castTab).toHaveFocus();
    expect(cast.getByRole('link', { name: /^Actor 30/ })).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Show less cast' })
    ).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Show less cast' }));

    expect(
      within(screen.getByRole('tabpanel', { name: 'Cast' })).getByRole('status')
    ).toHaveTextContent('Showing 14 of 40 cast members');
    expect(cast.getByRole('link', { name: /^Actor 14/ })).toBeVisible();
    expect(cast.queryByRole('link', { name: /^Actor 15/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Show less cast' })).toBeNull();

    castTab.focus();
    await user.keyboard('{ArrowRight}');

    expect(crew.getByRole('link', { name: /^Crew 15/ })).toBeVisible();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('shows short Series Cast lists without progressive controls', async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        ...series,
        credits: {
          cast: [
            {
              id: 31,
              name: 'Lead Actor',
              totalEpisodeCount: 4,
              characters: [
                { creditId: 'lead', character: 'Lead', episodeCount: 4 },
              ],
            },
            {
              id: 32,
              name: 'Guest Actor',
              totalEpisodeCount: 1,
              characters: [
                { creditId: 'guest', character: 'Guest', episodeCount: 1 },
              ],
            },
          ],
          crew: [],
          sections: {
            cast: { status: 'available' },
            crew: { status: 'available' },
          },
        },
      })
    );
    setup('/series/1');

    expect(
      await screen.findByText('Showing 2 of 2 cast members')
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Show more cast' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Show less cast' })).toBeNull();
  });

  it('reveals all remaining Series Cast members when fewer than eight remain', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(
      Response.json({
        ...series,
        credits: {
          cast: Array.from({ length: 19 }, (_, index) => ({
            id: index + 1,
            name: `Actor ${index + 1}`,
            totalEpisodeCount: 1,
            characters: [
              {
                creditId: `role-${index}`,
                character: 'Guest',
                episodeCount: 1,
              },
            ],
          })),
          crew: [],
          sections: {
            cast: { status: 'available' },
            crew: { status: 'available' },
          },
        },
      })
    );
    setup('/series/1');
    await screen.findByText('Showing 14 of 19 cast members');
    await user.click(screen.getByRole('button', { name: 'Show more cast' }));

    expect(
      await screen.findByText('Showing 19 of 19 cast members')
    ).toBeVisible();
    expect(screen.getByRole('link', { name: /^Actor 19/ })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Show more cast' })).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Show less cast' })
    ).toBeVisible();
  });

  it('reveals crew in bounded increments and retains focus after the final reveal', async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        ...series,
        credits: {
          cast: [],
          crew: Array.from({ length: 21 }, (_, index) => ({
            id: index + 100,
            name: `Crew ${index + 1}`,
            departments: [
              { department: 'Production', totalEpisodeCount: null },
            ],
            jobs: [
              {
                creditId: `job-${index}`,
                job: 'Producer',
                department: 'Production',
                episodeCount: null,
              },
            ],
          })),
          sections: {
            cast: { status: 'available' },
            crew: { status: 'available' },
          },
        },
      })
    );
    setup('/series/1');
    await userEvent.click(await screen.findByRole('tab', { name: 'Crew' }));
    const reveal = await screen.findByRole('button', {
      name: 'Show more crew',
    });

    expect(
      screen.queryByRole('link', { name: /^Crew 21/ })
    ).not.toBeInTheDocument();

    await userEvent.click(reveal);

    expect(screen.getByRole('link', { name: /^Crew 21/ })).toHaveAttribute(
      'href',
      '/person/120'
    );
    expect(
      screen.queryByRole('button', { name: 'Show more crew' })
    ).not.toBeInTheDocument();
    expect(screen.getByText('Showing 21 of 21 crew members')).toHaveFocus();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
