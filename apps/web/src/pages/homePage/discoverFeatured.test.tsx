import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';

import {
  installDiscoverMocks,
  renderDiscover,
} from '../../testUtils/discoverPageSetup';
import { getDiscoverySection } from '../../util/apiUtils';
import FeaturedHero from './featuredHero';
import { getFeaturedSlideIndex } from './featuredHero/motion';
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
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('maps both edge clones back to the corresponding real slide', () => {
    expect(getFeaturedSlideIndex(0, 5)).toBe(4);
    expect(getFeaturedSlideIndex(1, 5)).toBe(0);
    expect(getFeaturedSlideIndex(5, 5)).toBe(4);
    expect(getFeaturedSlideIndex(6, 5)).toBe(0);
  });

  it('restarts its six second autoplay countdown after transitions and respects pauses', () => {
    vi.useFakeTimers();
    render(
      <MemoryRouter>
        <FeaturedHero
          data={{
            state: {
              status: 'success',
              results: [
                {
                  id: 1,
                  mediaType: 'movie',
                  title: 'One',
                  backdropUrl: '/one.jpg',
                },
                {
                  id: 2,
                  mediaType: 'movie',
                  title: 'Two',
                  backdropUrl: '/two.jpg',
                },
              ],
              page: 1,
              totalPages: 1,
              visibleCount: 2,
              loadingMore: false,
              loadMoreError: false,
            },
            retry: vi.fn(),
            loadMore: vi.fn(),
          }}
        />
      </MemoryRouter>
    );
    const featured = screen.getByRole('region', {
      name: 'Featured trending title',
    });
    const track = featured.querySelector<HTMLElement>(
      '.discover-featured__track'
    );

    expect(track).not.toHaveClass('discover-featured__track--animated');
    fireEvent.mouseEnter(featured);
    act(() => vi.advanceTimersByTime(12000));
    expect(screen.getByRole('heading', { name: 'One' })).toBeInTheDocument();

    fireEvent.mouseLeave(featured);
    act(() => vi.advanceTimersByTime(5999));
    expect(screen.getByRole('heading', { name: 'One' })).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByRole('heading', { name: 'Two' })).toBeInTheDocument();

    fireEvent.transitionEnd(track as HTMLElement, {
      propertyName: 'transform',
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Pause automatic movement' })
    );
    act(() => vi.advanceTimersByTime(12000));
    expect(screen.getByRole('heading', { name: 'Two' })).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: 'Next featured title' })
    );
    expect(screen.getByRole('heading', { name: 'One' })).toBeInTheDocument();
    fireEvent.transitionEnd(track as HTMLElement, {
      propertyName: 'transform',
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Resume automatic movement' })
    );
    act(() => vi.advanceTimersByTime(6000));
    expect(screen.getByRole('heading', { name: 'Two' })).toBeInTheDocument();
  });

  it('disables autoplay and transitions when reduced motion changes at runtime', () => {
    let reducedMotion = false;

    let updatePreference = () => {};
    const preference = {
      get matches() {
        return reducedMotion;
      },
      addEventListener: vi.fn(
        (_type: string, listener: EventListenerOrEventListenerObject) => {
          updatePreference = () => {
            if (typeof listener === 'function') {
              listener(new Event('change'));
            }
          };
        }
      ),
      removeEventListener: vi.fn(),
    } as unknown as MediaQueryList;
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue(preference));

    render(
      <MemoryRouter>
        <FeaturedHero
          data={{
            state: {
              status: 'success',
              results: [
                {
                  id: 1,
                  mediaType: 'movie',
                  title: 'One',
                  backdropUrl: '/one.jpg',
                },
                {
                  id: 2,
                  mediaType: 'movie',
                  title: 'Two',
                  backdropUrl: '/two.jpg',
                },
              ],
              page: 1,
              totalPages: 1,
              visibleCount: 2,
              loadingMore: false,
              loadMoreError: false,
            },
            retry: vi.fn(),
            loadMore: vi.fn(),
          }}
        />
      </MemoryRouter>
    );

    reducedMotion = true;
    act(() => updatePreference());

    expect(
      screen.queryByRole('button', { name: 'Pause automatic movement' })
    ).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: 'Next featured title' })
    );

    expect(screen.getByRole('heading', { name: 'Two' })).toBeInTheDocument();
    expect(
      screen
        .getByRole('region', { name: 'Featured trending title' })
        .querySelector('.discover-featured__track')
    ).not.toHaveClass('discover-featured__track--animated');

    reducedMotion = false;
    act(() => updatePreference());
    expect(
      screen.getByRole('button', { name: 'Pause automatic movement' })
    ).toBeInTheDocument();
  });

  it('moves complete slides across the track and resets both loop edges', async () => {
    renderDiscover();

    await screen.findByRole('heading', { level: 2, name: 'Trending Feature' });
    const featured = screen.getByRole('region', {
      name: 'Featured trending title',
    });
    const track = featured.querySelector<HTMLElement>(
      '.discover-featured__track'
    );

    expect(track).toHaveStyle({ transform: 'translate3d(-25%, 0, 0)' });
    expect(track?.children).toHaveLength(4);

    fireEvent.click(
      screen.getByRole('button', { name: 'Next featured title' })
    );
    expect(track).toHaveStyle({ transform: 'translate3d(-50%, 0, 0)' });
    expect(
      within(featured).getByRole('heading', { name: 'Featured Series' })
    ).toBeInTheDocument();

    fireEvent.transitionEnd(track as HTMLElement, {
      propertyName: 'transform',
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Previous featured title' })
    );
    expect(track).toHaveStyle({ transform: 'translate3d(-25%, 0, 0)' });

    fireEvent.transitionEnd(track as HTMLElement, {
      propertyName: 'transform',
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Previous featured title' })
    );
    expect(track).toHaveStyle({ transform: 'translate3d(-0%, 0, 0)' });
    fireEvent.transitionEnd(track as HTMLElement, {
      propertyName: 'transform',
    });
    expect(track).toHaveStyle({ transform: 'translate3d(-50%, 0, 0)' });

    fireEvent.click(
      screen.getByRole('button', { name: 'Next featured title' })
    );
    expect(track).toHaveStyle({ transform: 'translate3d(-75%, 0, 0)' });
    fireEvent.transitionEnd(track as HTMLElement, {
      propertyName: 'transform',
    });
    expect(track).toHaveStyle({ transform: 'translate3d(-25%, 0, 0)' });
  });

  it('queues rapid navigation until the current slide transition completes', async () => {
    renderDiscover();

    await screen.findByRole('heading', { level: 2, name: 'Trending Feature' });
    const featured = screen.getByRole('region', {
      name: 'Featured trending title',
    });
    const track = featured.querySelector('.discover-featured__track');

    fireEvent.click(
      within(featured).getByRole('button', { name: 'Next featured title' })
    );
    fireEvent.click(
      within(featured).getByRole('button', { name: 'Next featured title' })
    );
    expect(
      within(featured).getByRole('heading', {
        level: 2,
        name: 'Featured Series',
      })
    ).toBeInTheDocument();

    fireEvent.transitionEnd(track as HTMLElement, {
      propertyName: 'transform',
    });

    expect(
      within(featured).getByRole('heading', {
        level: 2,
        name: 'Trending Feature',
      })
    ).toBeInTheDocument();
    expect(track).toHaveStyle({ transform: 'translate3d(-75%, 0, 0)' });
  });

  it('prevents link navigation after a horizontal drag', () => {
    render(
      <MemoryRouter>
        <>
          <FeaturedHero
            data={{
              state: {
                status: 'success',
                results: [
                  {
                    id: 1,
                    mediaType: 'movie',
                    title: 'Drag test',
                    backdropUrl: '/drag-test.jpg',
                  },
                  {
                    id: 2,
                    mediaType: 'movie',
                    title: 'Next test',
                    backdropUrl: '/next-test.jpg',
                  },
                ],
                page: 1,
                totalPages: 1,
                visibleCount: 2,
                loadingMore: false,
                loadMoreError: false,
              },
              retry: vi.fn(),
              loadMore: vi.fn(),
            }}
          />
          <CurrentPath />
        </>
      </MemoryRouter>
    );
    const featured = screen.getByRole('region', {
      name: 'Featured trending title',
    });
    const visual = featured.querySelector('.discover-featured__visual');
    Object.defineProperty(visual, 'clientWidth', { value: 400 });
    const link = within(featured).getByRole('link', { name: 'Explore title' });

    fireEvent.pointerDown(link, { pointerId: 1, clientX: 100 });
    fireEvent.pointerMove(link, { pointerId: 1, clientX: 50 });
    fireEvent.pointerUp(link, { pointerId: 1, clientX: 50 });
    fireEvent.click(link);

    expect(screen.getByTestId('current-path')).toHaveTextContent('/');
  });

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

    const activeSlide = () =>
      featured.querySelector('.discover-featured__slide[aria-hidden="false"]');
    const track = featured.querySelector('.discover-featured__track');
    const visual = featured.querySelector('.discover-featured__visual');

    expect(visual).toHaveAttribute('aria-hidden', 'true');
    expect(
      featured.querySelector(
        '.discover-featured__slide[aria-hidden="false"] .discover-featured__visual'
      )
    ).toContainElement(
      featured.querySelector(
        '.discover-featured__slide[aria-hidden="false"] .discover-featured__image'
      )
    );
    expect(
      within(activeSlide() as HTMLElement).getByText('A featured story.')
    ).toBeInTheDocument();
    expect(
      within(activeSlide() as HTMLElement).getByText('2025')
    ).toBeInTheDocument();
    expect(
      within(activeSlide() as HTMLElement).getByText(
        'TMDB rating: 8.2 out of 10'
      )
    ).toBeInTheDocument();
    expect(
      featured.querySelector(
        '.discover-featured__slide[aria-hidden="false"] .discover-featured__image'
      )
    ).toHaveAttribute('src', '/backdrop.jpg');
    expect(
      [...featured.querySelectorAll('.discover-featured__image')].filter(
        (image) => image.hasAttribute('src')
      )
    ).toHaveLength(3);
    expect(
      featured.querySelector(
        '.discover-featured__slide[aria-hidden="false"] .discover-featured__image'
      )
    ).toHaveAttribute('fetchpriority', 'high');

    await user.click(
      screen.getByRole('button', { name: 'Next featured title' })
    );

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Featured Series' })
    ).toBeInTheDocument();
    expect(
      within(activeSlide() as HTMLElement).getByText('2024')
    ).toBeInTheDocument();
    expect(
      within(activeSlide() as HTMLElement).getByText(
        'TMDB rating: 7.4 out of 10'
      )
    ).toBeInTheDocument();
    expect(
      featured.querySelector(
        '.discover-featured__slide[aria-hidden="false"] .discover-featured__image'
      )
    ).toHaveAttribute('src', '/series-backdrop.jpg');
    expect(
      [...featured.querySelectorAll('.discover-featured__image')].filter(
        (image) => image.hasAttribute('src')
      )
    ).toHaveLength(3);
    expect(
      featured.querySelector(
        '.discover-featured__slide[aria-hidden="false"] .discover-featured__image'
      )
    ).toHaveAttribute('fetchpriority', 'high');
    expect(
      within(featured).getByRole('button', { name: 'Show Featured Series' })
    ).toHaveAttribute('aria-current', 'true');
    expect(screen.getByTestId('current-path')).toHaveTextContent('/');
    fireEvent.transitionEnd(track as HTMLElement, {
      propertyName: 'transform',
    });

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
      featured.querySelector(
        '.discover-featured__slide[aria-hidden="false"] .discover-featured__image'
      )
    ).toHaveAttribute('src', '/backdrop.jpg');
    expect(
      within(featured).getByRole('button', { name: 'Show Trending Feature' })
    ).toHaveAttribute('aria-current', 'true');
    fireEvent.transitionEnd(track as HTMLElement, {
      propertyName: 'transform',
    });

    const nextButton = screen.getByRole('button', {
      name: 'Next featured title',
    });
    nextButton.focus();
    await user.keyboard('{Enter}');

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Featured Series' })
    ).toBeInTheDocument();
    fireEvent.transitionEnd(track as HTMLElement, {
      propertyName: 'transform',
    });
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
    fireEvent.transitionEnd(
      featured.querySelector('.discover-featured__track') as HTMLElement,
      { propertyName: 'transform' }
    );

    await user.keyboard('{ArrowRight}');

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Trending Feature' })
    ).toBeInTheDocument();
    fireEvent.transitionEnd(
      featured.querySelector('.discover-featured__track') as HTMLElement,
      { propertyName: 'transform' }
    );

    screen.getByRole('link', { name: 'Explore title' }).focus();
    await user.keyboard('{ArrowRight}');

    expect(
      screen.getByRole('heading', { level: 2, name: 'Trending Feature' })
    ).toBeInTheDocument();
    fireEvent.transitionEnd(
      featured.querySelector('.discover-featured__track') as HTMLElement,
      { propertyName: 'transform' }
    );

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
    ).toEqual([
      '/backdrop-5.jpg',
      '/backdrop-1.jpg',
      '/backdrop-2.jpg',
      '/backdrop-5.jpg',
    ]);
    expect(images.filter((image) => image.hasAttribute('src'))).toHaveLength(4);

    await user.click(
      screen.getByRole('button', { name: 'Next featured title' })
    );

    expect(
      [...document.querySelectorAll('.discover-featured__image')]
        .filter((image) => image.hasAttribute('src'))
        .map((image) => image.getAttribute('src'))
    ).toEqual([
      '/backdrop-1.jpg',
      '/backdrop-2.jpg',
      '/backdrop-3.jpg',
      '/backdrop-1.jpg',
    ]);
    expect(
      document.querySelector(
        '.discover-featured__slide[aria-hidden="false"] .discover-featured__image'
      )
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
      document.querySelector(
        '.discover-featured__slide[aria-hidden="false"] .discover-featured__image'
      )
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
    const backdropImage = container.querySelector(
      '.discover-featured__slide[aria-hidden="false"] .discover-featured__image'
    );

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
