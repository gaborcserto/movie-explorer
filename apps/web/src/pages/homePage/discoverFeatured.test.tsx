import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';

import {
  installDiscoverMocks,
  renderDiscover,
} from '../../testUtils/discoverPageSetup';
import { getDiscoverySection } from '../../util/apiUtils';
import FeaturedHero from './featuredHero';
import DiscoverPage from './discover';

vi.mock('../../util/apiUtils');
// Recommendation composition has its own integration coverage.
vi.mock('./homeRecommendations', () => ({ default: () => null }));

function CurrentPath() {
  const location = useLocation();

  return <output data-testid="current-path">{location.pathname}</output>;
}

describe('Discover featured carousel', () => {
  installDiscoverMocks();

  it('synchronizes featured navigation, indicators, slide details, and route state', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <DiscoverPage />
        <CurrentPath />
      </MemoryRouter>
    );

    await screen.findByRole('heading', {
      level: 2,
      name: 'Trending Feature',
    });
    const featured = screen.getByRole('region', {
      name: 'Featured trending title',
    });
    const visual = featured.querySelector('.discover-featured__visual');

    expect(visual).toHaveAttribute('aria-hidden', 'true');
    expect(visual).toContainElement(
      featured.querySelector('.discover-featured__image--active')
    );
    expect(within(featured).getByText('A featured story.')).toBeInTheDocument();
    expect(within(featured).getByText('2025')).toBeInTheDocument();
    expect(
      within(featured).getByText('TMDB rating: 8.2 out of 10')
    ).toBeInTheDocument();
    expect(
      featured.querySelector('.discover-featured__image--active')
    ).toHaveAttribute('src', '/backdrop.jpg');
    expect(
      [...featured.querySelectorAll('.discover-featured__image')].filter(
        (image) => image.hasAttribute('src')
      )
    ).toHaveLength(2);
    expect(
      featured.querySelector('.discover-featured__image--active')
    ).toHaveAttribute('fetchpriority', 'high');

    await user.click(
      screen.getByRole('button', { name: 'Next featured title' })
    );

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Featured Series' })
    ).toBeInTheDocument();
    expect(within(featured).getByText('2024')).toBeInTheDocument();
    expect(
      within(featured).getByText('TMDB rating: 7.4 out of 10')
    ).toBeInTheDocument();
    expect(
      featured.querySelector('.discover-featured__image--active')
    ).toHaveAttribute('src', '/series-backdrop.jpg');
    expect(
      [...featured.querySelectorAll('.discover-featured__image')].filter(
        (image) => image.hasAttribute('src')
      )
    ).toHaveLength(2);
    expect(
      featured.querySelector('.discover-featured__image--active')
    ).toHaveAttribute('fetchpriority', 'high');
    expect(
      within(featured).getByRole('button', { name: 'Show Featured Series' })
    ).toHaveAttribute('aria-current', 'true');
    expect(screen.getByTestId('current-path')).toHaveTextContent('/');

    await user.click(
      within(featured).getByRole('button', { name: 'Show Trending Feature' })
    );

    expect(
      within(featured).getByRole('heading', {
        level: 2,
        name: 'Trending Feature',
      })
    ).toBeInTheDocument();
    expect(
      featured.querySelector('.discover-featured__image--active')
    ).toHaveAttribute('src', '/backdrop.jpg');
    expect(
      within(featured).getByRole('button', { name: 'Show Trending Feature' })
    ).toHaveAttribute('aria-current', 'true');

    const nextButton = screen.getByRole('button', {
      name: 'Next featured title',
    });
    nextButton.focus();
    await user.keyboard('{Enter}');

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Featured Series' })
    ).toBeInTheDocument();
    expect(screen.getByTestId('current-path')).toHaveTextContent('/');
  });

  it('supports scoped arrow-key navigation on the Featured carousel', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <>
          <DiscoverPage />
          <input aria-label="Search field outside the carousel" />
        </>
      </MemoryRouter>
    );

    await screen.findByRole('heading', { level: 2, name: 'Trending Feature' });
    const featured = screen.getByRole('region', {
      name: 'Featured trending title',
    });

    expect(featured).toHaveAttribute('aria-roledescription', 'carousel');
    expect(featured).toHaveAttribute('tabindex', '0');

    featured.focus();

    await user.keyboard('{ArrowLeft}');

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Featured Series' })
    ).toBeInTheDocument();

    await user.keyboard('{ArrowRight}');

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Trending Feature' })
    ).toBeInTheDocument();

    screen.getByRole('link', { name: 'Explore title' }).focus();
    await user.keyboard('{ArrowRight}');

    expect(
      screen.getByRole('heading', { level: 2, name: 'Trending Feature' })
    ).toBeInTheDocument();

    screen
      .getByRole('textbox', { name: 'Search field outside the carousel' })
      .focus();
    await user.keyboard('{ArrowRight}');

    expect(
      screen.getByRole('heading', { level: 2, name: 'Trending Feature' })
    ).toBeInTheDocument();

    const nextButton = screen.getByRole('button', {
      name: 'Next featured title',
    });
    nextButton.focus();
    await user.keyboard('{ArrowRight}');

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Featured Series' })
    ).toBeInTheDocument();
  });

  it('keeps only the active and adjacent backdrops sourced for a five item carousel', async () => {
    const featuredItems = Array.from({ length: 5 }, (_, index) => ({
      id: 100 + index,
      mediaType: 'movie' as const,
      title: `Featured ${index + 1}`,
      backdropUrl: `/backdrop-${index + 1}.jpg`,
    }));
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <FeaturedHero
          data={{
            state: {
              status: 'success',
              results: featuredItems,
              page: 1,
              totalPages: 1,
              visibleCount: featuredItems.length,
              loadingMore: false,
              loadMoreError: false,
            },
            retry: vi.fn(),
            loadMore: vi.fn(),
          }}
        />
      </MemoryRouter>
    );

    await screen.findByRole('heading', { level: 2, name: 'Featured 1' });
    const images = [...document.querySelectorAll('.discover-featured__image')];

    expect(
      images
        .filter((image) => image.hasAttribute('src'))
        .map((image) => image.getAttribute('src'))
    ).toEqual(['/backdrop-1.jpg', '/backdrop-2.jpg', '/backdrop-5.jpg']);

    await user.click(
      screen.getByRole('button', { name: 'Next featured title' })
    );

    expect(
      images
        .filter((image) => image.hasAttribute('src'))
        .map((image) => image.getAttribute('src'))
    ).toEqual(['/backdrop-1.jpg', '/backdrop-2.jpg', '/backdrop-3.jpg']);
    expect(
      document.querySelector('.discover-featured__image--active')
    ).toHaveAttribute('fetchpriority', 'high');
  });

  it('uses the featured fallback when backdrops are missing', async () => {
    vi.mocked(getDiscoverySection).mockResolvedValue({
      results: [
        {
          id: 90,
          mediaType: 'movie',
          title: 'No Backdrop',
          posterUrl: '/poster.jpg',
        },
      ],
      page: 1,
      totalPages: 1,
      totalResults: 1,
    });

    renderDiscover();

    expect(
      await screen.findByRole('heading', { name: 'Find your next favorite.' })
    ).toBeInTheDocument();
  });

  it('keeps rapid featured navigation synchronized with its backdrop and indicator', async () => {
    renderDiscover();

    await screen.findByRole('heading', { level: 2, name: 'Trending Feature' });
    const nextButton = screen.getByRole('button', {
      name: 'Next featured title',
    });

    fireEvent.click(nextButton);
    fireEvent.click(nextButton);
    fireEvent.click(nextButton);

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Featured Series' })
    ).toBeInTheDocument();
    expect(
      document.querySelector('.discover-featured__image--active')
    ).toHaveAttribute('src', '/series-backdrop.jpg');
    expect(
      screen.getByRole('button', { name: 'Show Featured Series' })
    ).toHaveAttribute('aria-current', 'true');
  });

  it('keeps the featured title readable when its backdrop image fails', async () => {
    const { container } = renderDiscover();
    const backdrop = await screen.findByRole('heading', {
      level: 2,
      name: 'Trending Feature',
    });
    const backdropImage = container.querySelector('.discover-featured__image');

    if (!backdropImage) {
      throw new Error('Expected a featured backdrop image');
    }

    fireEvent.error(backdropImage);

    expect(backdrop).toBeInTheDocument();
    expect(
      container.querySelector('.discover-featured__image[src="/backdrop.jpg"]')
    ).toBeNull();
  });
});
