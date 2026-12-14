import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import DetailsContent, { DetailsLowerContent } from './detailsContent';
import { getRelatedTitles } from '../../util/apiUtils';
import {
  installMovieDetailsMocks,
  mockData,
} from '../../testUtils/movieDetailsSetup';

vi.mock('../../util/apiUtils');
vi.mock('react-router', async () => ({
  ...(await vi.importActual<typeof import('react-router')>('react-router')),
  useParams: vi.fn(),
  useNavigate: vi.fn(() => vi.fn()),
  Link: vi.fn(() => null),
}));

describe('<Details /> media and metadata', () => {
  installMovieDetailsMocks();

  beforeEach(() => {
    vi.mocked(getRelatedTitles).mockResolvedValue({
      results: [],
      availability: 'available',
    });
  });

  it('omits unavailable and invalid metadata', () => {
    render(
      <DetailsContent
        movieData={{
          ...mockData,
          cast: [],
          description: '',
          director: undefined,
          genres: [],
          rating: undefined,
          releaseDate: '',
          runtimeMinutes: 0,
        }}
      />
    );

    expect(screen.queryByText('0 min')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Overview' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Credits' })).toBeNull();
    expect(screen.queryByLabelText(/rating/i)).toBeNull();
  });

  it('omits a whitespace-only Movie overview', () => {
    render(<DetailsContent movieData={{ ...mockData, description: '   ' }} />);

    expect(screen.queryByRole('heading', { name: 'Overview' })).toBeNull();
  });

  it('uses thumbnails in the photo grid and full images in lightbox navigation', async () => {
    const user = userEvent.setup();
    render(
      <DetailsLowerContent
        movieData={{
          ...mockData,
          photos: [
            {
              thumbnailUrl: '/first-thumbnail.jpg',
              fullUrl: '/first-original.jpg',
            },
            {
              thumbnailUrl: '/second-thumbnail.jpg',
              fullUrl: '/second-original.jpg',
            },
          ],
        }}
      />
    );

    const firstThumbnail = screen.getByRole('img', {
      name: 'Sample Movie backdrop 1',
    });

    expect(firstThumbnail).toHaveAttribute('src', '/first-thumbnail.jpg');
    expect(firstThumbnail).toHaveAttribute('loading', 'lazy');
    expect(document.querySelector('img[src="/first-original.jpg"]')).toBeNull();

    await user.click(firstThumbnail);

    expect(screen.getByRole('dialog').querySelector('img')).toHaveAttribute(
      'src',
      '/first-original.jpg'
    );

    await user.click(screen.getByRole('button', { name: 'Next photo' }));

    expect(screen.getByRole('dialog').querySelector('img')).toHaveAttribute(
      'src',
      '/second-original.jpg'
    );
    expect(screen.getByRole('dialog').querySelector('img')).not.toHaveAttribute(
      'srcset'
    );

    await user.keyboard('{ArrowRight}');

    expect(screen.getByRole('dialog').querySelector('img')).toHaveAttribute(
      'src',
      '/first-original.jpg'
    );

    await user.keyboard('{ArrowLeft}');

    expect(screen.getByRole('dialog').querySelector('img')).toHaveAttribute(
      'src',
      '/second-original.jpg'
    );

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.style.overflow).toBe('');
    await screen.findByText('No recommendations are available right now.');
  });

  it('loads the hero eagerly and keeps responsive cast portraits lazy', async () => {
    render(
      <>
        <DetailsContent
          movieData={{
            ...mockData,
            posterSrcSet: '/poster-large.jpg 2x',
            posterPreviewUrl: '/poster-preview.jpg',
          }}
        />
        <DetailsLowerContent
          movieData={{
            ...mockData,
            castMembers: [
              {
                name: 'Actor One',
                profileUrl: '/actor.jpg',
                profileSrcSet:
                  '/actor-small.jpg 1x, /actor-large.jpg 2x, /actor-original.jpg 3x',
              },
            ],
          }}
        />
      </>
    );

    expect(screen.getByAltText('Sample Movie')).toHaveAttribute(
      'loading',
      'eager'
    );
    expect(screen.getByAltText('Sample Movie')).toHaveAttribute(
      'srcset',
      '/poster-large.jpg 2x'
    );
    expect(document.querySelector('.cast-member__image__img')).toHaveAttribute(
      'loading',
      'lazy'
    );
    expect(document.querySelectorAll('.image-preview')).toHaveLength(1);
    expect(document.querySelector('.image-preview')).toHaveAttribute(
      'src',
      '/poster-preview.jpg'
    );
    expect(document.querySelector('.cast-member__image__img')).toHaveAttribute(
      'srcset',
      '/actor-small.jpg 1x, /actor-large.jpg 2x'
    );
    await screen.findByText('No recommendations are available right now.');
  });

  it('opens the highest-resolution poster from the keyboard and restores focus', async () => {
    const user = userEvent.setup();
    render(
      <DetailsContent
        movieData={{
          ...mockData,
          posterSrcSet: '/poster-large.jpg 2x, /poster-original.jpg 3x',
        }}
      />
    );
    const poster = screen.getByRole('img', { name: 'Sample Movie' });

    expect(poster).toHaveAttribute('srcset', '/poster-large.jpg 2x');

    fireEvent.load(poster);
    const trigger = screen.getByRole('button', {
      name: 'Open poster gallery for Sample Movie',
    });
    trigger.focus();
    await user.keyboard('{Enter}');

    const dialog = screen.getByRole('dialog', {
      name: 'Sample Movie photo viewer',
    });

    expect(dialog.querySelector('img')).toHaveAttribute(
      'src',
      '/poster-original.jpg'
    );

    await user.click(
      screen.getByRole('button', { name: 'Close photo viewer' })
    );
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('opens the current poster first, deduplicates posters, and navigates by keyboard', async () => {
    const user = userEvent.setup();
    render(
      <DetailsContent
        movieData={{
          ...mockData,
          posterSrcSet: '/poster-large.jpg 2x, /poster-original.jpg 3x',
          posters: [
            {
              thumbnailUrl: '/poster-large.jpg',
              fullUrl: '/poster-original.jpg',
            },
            {
              thumbnailUrl: '/other.jpg',
              fullUrl: '/other-original.jpg',
            },
            {
              thumbnailUrl: '/other-duplicate.jpg',
              fullUrl: '/other-original.jpg',
            },
          ],
        }}
      />
    );
    const trigger = screen.getByRole('button', {
      name: 'Open poster gallery for Sample Movie',
    });
    fireEvent.load(screen.getByRole('img', { name: 'Sample Movie' }));
    await user.click(trigger);

    const dialog = screen.getByRole('dialog', {
      name: 'Sample Movie photo viewer',
    });

    expect(dialog.querySelector('img')).toHaveAttribute(
      'src',
      '/poster-original.jpg'
    );
    expect(screen.getByText('1 / 2')).toBeInTheDocument();

    await user.keyboard('{ArrowRight}');

    expect(dialog.querySelector('img')).toHaveAttribute(
      'src',
      '/other-original.jpg'
    );

    await user.keyboard('{Escape}');
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('opens a single current poster and keeps a missing poster non-interactive', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<DetailsContent movieData={mockData} />);
    const trigger = screen.getByRole('button', {
      name: 'Open poster gallery for Sample Movie',
    });
    fireEvent.load(screen.getByRole('img', { name: 'Sample Movie' }));
    await user.click(trigger);

    expect(screen.getByText('1 / 1')).toBeInTheDocument();

    await user.keyboard('{Escape}');

    rerender(<DetailsContent movieData={{ ...mockData, posterUrl: '' }} />);

    expect(
      screen.queryByRole('button', {
        name: 'Open poster gallery for Sample Movie',
      })
    ).toBeNull();
  });
});
