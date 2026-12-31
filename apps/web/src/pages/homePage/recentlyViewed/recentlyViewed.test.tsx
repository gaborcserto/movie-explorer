import { act, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { SearchResult } from '@movie-explorer/contracts';

import RecentlyViewed from '.';
import useRecentlyViewedStore from '../../../features/recentlyViewed/recentlyViewedStore';
import {
  installDiscoverMocks,
  renderDiscover,
} from '../../../testUtils/discoverPageSetup';

vi.mock('../../../util/apiUtils');

const viewed: SearchResult[] = [
  {
    mediaType: 'movie',
    id: 11,
    title: 'Movie Eleven',
    posterUrl: '/movie-11.jpg',
    releaseDate: '2021-06-01',
    rating: 7.5,
  },
  {
    mediaType: 'tv',
    id: 22,
    title: 'Series Twenty Two',
    posterUrl: '/series-22.jpg',
    firstAirDate: '2019-03-02',
  },
  {
    mediaType: 'person',
    id: 33,
    name: 'Person Thirty Three',
    profileUrl: '/person-33.jpg',
    knownForDepartment: 'Directing',
  },
];

function renderRecentlyViewed() {
  return render(
    <MemoryRouter>
      <main tabIndex={-1}>
        <RecentlyViewed />
      </main>
    </MemoryRouter>
  );
}

function cardOf(name: string) {
  const card = screen.getByRole('link', { name }).closest('article');

  if (!card) {
    throw new Error(`No card rendered for ${name}`);
  }

  return card;
}

function recentlyViewedRegion() {
  return screen.getByRole('region', { name: 'Scroll Recently Viewed cards' });
}

// jsdom has no layout, so overflow is simulated through the measured properties.
function stubOverflow(scrollWidth: number) {
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(300);
  vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(
    scrollWidth
  );
}

let notifyResize: (() => void) | undefined;

function stubResizeObserver() {
  class TestResizeObserver {
    constructor(callback: ResizeObserverCallback) {
      notifyResize = () => callback([], {} as ResizeObserver);
    }

    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  }

  vi.stubGlobal('ResizeObserver', TestResizeObserver);
}

beforeEach(() => {
  localStorage.clear();
  useRecentlyViewedStore.setState({ items: viewed });
});

afterEach(() => {
  notifyResize = undefined;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('<RecentlyViewed />', () => {
  it('stays hidden entirely when there is no history', () => {
    useRecentlyViewedStore.setState({ items: [] });

    renderRecentlyViewed();

    expect(screen.getByRole('main')).toBeEmptyDOMElement();
  });

  it('shows a decorative history icon in the section heading', () => {
    renderRecentlyViewed();

    const heading = screen.getByRole('heading', {
      name: 'Recently Viewed',
      level: 2,
    });

    expect(heading.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('renders Movies, Series and Persons with links to their detail pages, most recent first', () => {
    renderRecentlyViewed();

    expect(
      within(recentlyViewedRegion())
        .getAllByRole('heading', { level: 3 })
        .map((heading) => heading.textContent)
    ).toEqual(['Movie Eleven', 'Series Twenty Two', 'Person Thirty Three']);
    expect(screen.getByRole('link', { name: 'Movie Eleven' })).toHaveAttribute(
      'href',
      '/movie/11'
    );
    expect(
      screen.getByRole('link', { name: 'Series Twenty Two' })
    ).toHaveAttribute('href', '/series/22');
    expect(
      screen.getByRole('link', { name: 'Person Thirty Three' })
    ).toHaveAttribute('href', '/person/33');
    expect(screen.getByText('Person / Directing')).toBeVisible();
  });

  it('leaves the metadata row empty on Person cards while Movies keep their Library actions', () => {
    renderRecentlyViewed();

    const personRow = cardOf('Person Thirty Three').querySelector(
      '.card__metadata-row'
    );

    expect(personRow).toBeEmptyDOMElement();
    expect(
      within(cardOf('Movie Eleven')).getAllByRole('button').length
    ).toBeGreaterThan(0);
  });

  it('ties the previous and next controls to the scrolling cards', () => {
    stubOverflow(900);
    renderRecentlyViewed();

    const region = recentlyViewedRegion();

    expect(
      screen.getByRole('button', { name: 'Previous Recently Viewed' })
    ).toHaveAttribute('aria-controls', region.id);
    expect(
      screen.getByRole('button', { name: 'Next Recently Viewed' })
    ).toHaveAttribute('aria-controls', region.id);
  });

  it('has no clear history action on the homepage', () => {
    renderRecentlyViewed();

    expect(
      screen.queryByRole('button', { name: 'Clear history' })
    ).not.toBeInTheDocument();
  });
});

describe('card navigation', () => {
  it('hides the arrows and their row when every card fits the viewport', () => {
    renderRecentlyViewed();

    expect(recentlyViewedRegion()).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Next Recently Viewed' })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Previous Recently Viewed' })
    ).not.toBeInTheDocument();
  });

  it('shows the arrows with the start edge reached when cards overflow', () => {
    stubOverflow(900);
    renderRecentlyViewed();

    expect(
      screen.getByRole('button', { name: 'Previous Recently Viewed' })
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Next Recently Viewed' })
    ).toBeEnabled();
  });

  it('places the arrows below the heading divider, like Recommendations', () => {
    stubOverflow(900);
    renderRecentlyViewed();

    const heading = screen.getByRole('heading', { name: 'Recently Viewed' });
    const headingRow = heading.parentElement;
    const nextButton = screen.getByRole('button', {
      name: 'Next Recently Viewed',
    });

    expect(headingRow).not.toContainElement(nextButton);
    expect(headingRow).not.toContainElement(recentlyViewedRegion());
    expect(nextButton.closest('.card-carousel__status')).not.toBeNull();
  });

  it('recalculates the arrows when the cards change without changing their count', () => {
    renderRecentlyViewed();

    expect(
      screen.queryByRole('button', { name: 'Next Recently Viewed' })
    ).not.toBeInTheDocument();

    stubOverflow(900);
    act(() => {
      useRecentlyViewedStore.setState({
        items: viewed.map((item) => ({ ...item, id: item.id + 100 })),
      });
    });

    expect(
      screen.getByRole('button', { name: 'Next Recently Viewed' })
    ).toBeEnabled();
  });

  it('recalculates the arrows when the viewport resizes', () => {
    stubResizeObserver();
    renderRecentlyViewed();

    expect(
      screen.queryByRole('button', { name: 'Next Recently Viewed' })
    ).not.toBeInTheDocument();

    stubOverflow(900);
    act(() => notifyResize?.());

    expect(
      screen.getByRole('button', { name: 'Next Recently Viewed' })
    ).toBeEnabled();
  });
});

describe('homepage placement', () => {
  installDiscoverMocks();

  it('appears after Latest News on the homepage', async () => {
    const { container } = renderDiscover();

    const recommendations = await screen.findByRole('heading', {
      name: 'Recommendations',
      level: 2,
    });
    const recentlyViewed = screen.getByRole('heading', {
      name: 'Recently Viewed',
      level: 2,
    });
    const sections = Array.from(
      container.querySelectorAll('.discover-page__content > section')
    );

    expect(sections.at(-3)).toContainElement(recommendations);
    expect(sections.at(-2)).toHaveClass('latest-news');
    expect(sections.at(-1)).toContainElement(recentlyViewed);
  });
});
