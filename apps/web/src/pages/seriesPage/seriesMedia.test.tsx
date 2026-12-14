import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { episode, season, series } from '../../testUtils/seriesFixtures';
import {
  fetchMock,
  installSeriesPageMocks,
  setup,
} from '../../testUtils/seriesPageSetup';

vi.mock('../../components/search/headerSearch', () => ({
  default: () => null,
}));

installSeriesPageMocks();

describe('Series media and section recovery', () => {
  it('renders aggregate characters/jobs and bounded galleries from one details request', async () => {
    const photos = Array.from({ length: 12 }, (_, i) => ({
      filePath: `/p${i}.jpg`,
      thumbnailUrl: `https://images.test/w500/p${i}.jpg`,
      fullUrl: `https://images.test/original/p${i}.jpg`,
    }));
    fetchMock.mockResolvedValue(
      Response.json({
        ...series,
        credits: {
          cast: [
            {
              id: 11,
              name: 'Series Actor',
              totalEpisodeCount: 5,
              characters: [
                { creditId: 'a', character: 'Guide', episodeCount: 4 },
                { creditId: 'b', character: 'Visitor', episodeCount: 2 },
              ],
            },
            {
              id: 13,
              name: 'Single Character Actor',
              totalEpisodeCount: 5,
              characters: [
                { creditId: 'c', character: 'Lead', episodeCount: 5 },
              ],
            },
            {
              id: 14,
              name: 'Zero Episode Actor',
              totalEpisodeCount: 0,
              characters: [
                { creditId: 'd', character: 'Zero', episodeCount: 0 },
              ],
            },
            {
              id: 15,
              name: 'Missing Character Count Actor',
              totalEpisodeCount: 4,
              characters: [
                { creditId: 'e', character: 'Unknown', episodeCount: null },
              ],
            },
            {
              id: 16,
              name: 'Different Total Actor',
              totalEpisodeCount: 6,
              characters: [
                { creditId: 'f', character: 'Other', episodeCount: 5 },
              ],
            },
          ],
          crew: [
            {
              id: 12,
              name: 'Series Producer',
              departments: [{ department: 'Production', totalEpisodeCount: 5 }],
              jobs: [
                {
                  creditId: 'p',
                  job: 'Executive Producer',
                  department: 'Production',
                  episodeCount: 5,
                },
              ],
            },
          ],
          sections: {
            cast: { status: 'available' },
            crew: { status: 'available' },
          },
        },
        images: {
          posters: photos,
          backdrops: [],
          sections: {
            posters: { status: 'available' },
            backdrops: { status: 'available' },
          },
        },
        videos: { videos: [], availability: { status: 'available' } },
      })
    );
    setup('/series/1');
    await userEvent.click(await screen.findByRole('tab', { name: 'Posters' }));

    expect(
      await screen.findByRole('link', { name: 'Series Actor' })
    ).toHaveAttribute('href', '/person/11');
    expect(screen.getByText(/Guide.*4 episodes/)).toHaveTextContent(
      /Visitor.*2 episodes/
    );
    expect(
      screen.getByText(
        'Guide · 4 episodes · Visitor · 2 episodes · Total: 5 episodes'
      )
    ).toBeVisible();
    expect(screen.getByText('Lead · 5 episodes')).toBeVisible();
    expect(screen.queryByText(/Lead.*Total/)).toBeNull();
    expect(screen.getByText('Zero · 0 episodes')).toBeVisible();
    expect(screen.getByText('Unknown · Total: 4 episodes')).toBeVisible();
    expect(
      screen.getByText('Other · 5 episodes · Total: 6 episodes')
    ).toBeVisible();
    expect(
      screen.getByText(/Executive Producer.*5 episodes/)
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: /View The Journey poster/ })
    ).toHaveLength(10);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await userEvent.click(
      screen.getByRole('button', { name: 'View The Journey poster 1' })
    );

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/1.*12/)).toBeInTheDocument();

    await userEvent.keyboard('{Escape}');

    expect(
      screen.getByRole('button', { name: 'View The Journey poster 1' })
    ).toHaveFocus();

    await userEvent.click(screen.getByRole('link', { name: 'Series Actor' }));

    expect(
      await screen.findByRole('heading', { name: 'Person profile' })
    ).toBeInTheDocument();
  });

  it('keeps metadata visible and recovers only a failed optional section', async () => {
    setup('/series/1');

    expect(
      await screen.findByRole('heading', { name: 'The Journey' })
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    fetchMock.mockResolvedValueOnce(
      Response.json({ videos: [], availability: { status: 'available' } })
    );
    await userEvent.click(
      screen.getByRole('tab', { name: 'Videos & Trailers' })
    );
    await userEvent.click(screen.getByRole('button', { name: 'Retry videos' }));
    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: 'Retry videos' })
      ).not.toBeInTheDocument();
    });

    expect(
      screen.queryByRole('heading', { name: 'Videos & Trailers' })
    ).not.toBeInTheDocument();
    expect(String(fetchMock.mock.calls[2][0])).toContain(
      '/api/v1/series/1/videos'
    );
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(
      screen.getByRole('button', { name: 'Retry images' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'The Journey' })
    ).toBeInTheDocument();
  });

  it('updates the hero and Media poster galleries from one recovered Images response', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({ ...series, posterUrl: '/hero.jpg' })
    );
    setup('/series/1');
    await screen.findByRole('heading', { name: 'The Journey' });
    fireEvent.load(screen.getByRole('img', { name: 'Poster for The Journey' }));
    fetchMock.mockResolvedValueOnce(
      Response.json({
        posters: [
          { thumbnailUrl: '/recovered-thumb.jpg', fullUrl: '/recovered.jpg' },
        ],
        backdrops: [],
        sections: {
          posters: { status: 'available' },
          backdrops: { status: 'available' },
        },
      })
    );

    await userEvent.click(screen.getByRole('button', { name: 'Retry images' }));
    await userEvent.click(await screen.findByRole('tab', { name: 'Posters' }));

    expect(
      await screen.findByRole('button', { name: 'View The Journey poster 1' })
    ).toBeInTheDocument();

    const heroGallery = screen.getByRole('button', {
      name: 'Open poster gallery for The Journey',
    });
    await userEvent.click(heroGallery);

    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    await userEvent.keyboard('{ArrowRight}');

    expect(screen.getByRole('dialog').querySelector('img')).toHaveAttribute(
      'src',
      '/recovered.jpg'
    );

    await userEvent.keyboard('{Escape}');

    expect(heroGallery).toHaveFocus();
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(String(fetchMock.mock.calls[2][0])).toContain(
      '/api/v1/series/1/images'
    );
  });

  it('keeps recovery status and focus after Images recovery returns empty collections', async () => {
    setup('/series/1');
    await screen.findByRole('heading', { name: 'The Journey' });
    fetchMock.mockResolvedValueOnce(
      Response.json({
        posters: [],
        backdrops: [],
        sections: {
          posters: { status: 'available' },
          backdrops: { status: 'available' },
        },
      })
    );
    const retry = screen.getByRole('button', { name: 'Retry images' });

    await userEvent.click(retry);

    const status = await screen.findByText('Images loaded.');

    expect(status).toHaveTextContent('Images loaded.');
    expect(status.parentElement).toHaveFocus();
    expect(screen.getByRole('heading', { name: 'Media' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Backdrops' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByRole('tab', { name: 'Posters' })).toBeInTheDocument();
    expect(screen.queryByText('0 posters available')).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('aborts section recovery on navigation and ignores an obsolete result', async () => {
    setup('/series/1');
    await screen.findByRole('heading', { name: 'The Journey' });
    let complete: ((response: Response) => void) | undefined;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        })
    );
    await userEvent.click(screen.getByRole('button', { name: 'Retry images' }));
    const signal = fetchMock.mock.calls[1][1]?.signal;
    await userEvent.click(screen.getByRole('link', { name: 'Other series' }));

    expect(signal?.aborted).toBe(true);

    await act(async () =>
      complete?.(
        Response.json({
          posters: [],
          backdrops: [],
          sections: {
            posters: { status: 'available' },
            backdrops: { status: 'available' },
          },
        })
      )
    );

    expect(screen.queryByText('Images loaded.')).not.toBeInTheDocument();
  });
});

describe('Season and Episode shared hero images', () => {
  it.each(['season', 'episode'] as const)(
    'opens the original %s image only in the shared lightbox and restores focus',
    async (kind) => {
      const image = 'https://images.test/w300/hero.jpg';
      const original = 'https://images.test/original/hero.jpg';
      const srcSet = `${image} 1x, ${original} 3x`;
      fetchMock.mockImplementation(async (input) => {
        const url = String(input);

        if (url.includes('/episodes/')) {
          return Response.json({
            ...episode,
            stillUrl: image,
            stillSrcSet: srcSet,
          });
        }
        if (url.includes('/seasons/')) {
          return Response.json({
            ...season,
            posterUrl: image,
            posterSrcSet: srcSet,
          });
        }

        return Response.json({
          ...series,
          backdropUrl: 'https://images.test/w500/backdrop.jpg',
        });
      });
      setup(
        kind === 'season'
          ? '/series/1/seasons/0'
          : '/series/1/seasons/0/episodes/3'
      );
      const title = kind === 'season' ? season.title : episode.title;
      const action = await screen.findByRole('button', {
        name: `${kind === 'season' ? 'Poster for' : 'Still from'} ${title}`,
      });

      expect(action).toBeDisabled();

      const thumbnail = action.querySelector('img');

      expect(thumbnail).not.toBeNull();
      expect(thumbnail).not.toHaveAttribute('src', original);
      expect(thumbnail?.getAttribute('srcset')).not.toContain('/original/');
      expect(screen.queryByRole('dialog')).toBeNull();

      if (thumbnail) {
        fireEvent.load(thumbnail);
      }
      await userEvent.click(action);
      const dialog = screen.getByRole('dialog', {
        name: `${title} photo viewer`,
      });

      expect(dialog.querySelector('img')).toHaveAttribute('src', original);
      expect(dialog).toHaveTextContent('1 / 1');

      await userEvent.keyboard('{Escape}');

      expect(screen.queryByRole('dialog')).toBeNull();
      expect(action).toHaveFocus();
    }
  );

  it('keeps missing Episode stills as noninteractive fallbacks while rendering cast cards and crew', async () => {
    setup('/series/1/seasons/0/episodes/3');
    await screen.findByRole('heading', { name: 'Arrival', level: 1 });

    expect(
      screen.queryByRole('button', { name: 'Still from Arrival' })
    ).toBeNull();
    expect(
      screen.getByRole('link', { name: 'Regular Actor' }).closest('article')
    ).toHaveClass('cast-member');
    expect(
      screen.getByRole('link', { name: 'Guest Actor' }).closest('article')
    ).toHaveClass('cast-member');
    expect(screen.getByRole('link', { name: 'Episode Writer' })).toBeVisible();
    expect(screen.getByRole('link', { name: /Next: 8/ })).toHaveAttribute(
      'href',
      '/series/1/seasons/0/episodes/8'
    );
    expect(screen.getByRole('link', { name: /Previous: 1/ })).toHaveAttribute(
      'href',
      '/series/1/seasons/0/episodes/1'
    );
  });
});
