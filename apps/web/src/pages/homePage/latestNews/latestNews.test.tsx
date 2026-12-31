import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { NewsArticle, NewsResponse } from '@movie-explorer/contracts';

import usePreferencesStore from '../../../features/preferences/preferencesStore';
import useNewsPage from '../../../features/news';
import LatestNews from './latestNews';

vi.mock('../../../features/news');

const articles: NewsArticle[] = Array.from({ length: 12 }, (_, index) => ({
  id: `article-${index + 1}`,
  title: `Article ${index + 1}`,
  summary: null,
  url: `https://example.com/article-${index + 1}`,
  imageUrl: `https://example.com/article-${index + 1}.jpg`,
  sourceId: 'example',
  sourceName: 'Example News',
  publishedAt: `2026-12-${String(30 - index).padStart(2, '0')}T12:00:00.000Z`,
  language: 'en-US',
  mediaTypes: ['movie'],
}));

const response: NewsResponse = {
  articles,
  page: 1,
  limit: 12,
  hasMore: true,
  status: 'available',
};

beforeEach(() => {
  usePreferencesStore.setState({
    preferences: { language: 'en-US', region: 'US', newsEnabled: true },
  });
  vi.mocked(useNewsPage).mockReturnValue({
    state: {
      status: 'success',
      language: 'en-US',
      page: 1,
      attempt: 0,
      articles,
      response,
    },
    retry: vi.fn(),
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(HTMLElement.prototype, 'scrollBy');
});

test('renders the bounded homepage article set in the shared carousel without Show more', () => {
  render(
    <MemoryRouter>
      <LatestNews />
    </MemoryRouter>
  );

  const region = screen.getByRole('region', {
    name: 'Scroll Latest News cards',
  });

  expect(within(region).getAllByRole('heading', { level: 3 })).toHaveLength(12);
  expect(
    screen.queryByRole('link', { name: 'Show more' })
  ).not.toBeInTheDocument();
  expect(useNewsPage).toHaveBeenCalledWith('en-US', 1, 12, true, true);
});

test('shows shared carousel controls when articles overflow and scrolls by a page', () => {
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(300);
  vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(1600);
  const scrollBy = vi.fn();
  HTMLElement.prototype.scrollBy = scrollBy;

  render(
    <MemoryRouter>
      <LatestNews />
    </MemoryRouter>
  );

  const previous = screen.getByRole('button', { name: 'Previous Latest News' });
  const next = screen.getByRole('button', { name: 'Next Latest News' });
  expect(previous).toBeDisabled();
  expect(next).toBeEnabled();

  fireEvent.click(next);

  expect(scrollBy).toHaveBeenCalledWith(
    expect.objectContaining({ left: expect.any(Number), behavior: 'smooth' })
  );
});

test('does not render a News section or request while global visibility is off', () => {
  usePreferencesStore.setState({
    preferences: { language: 'hu-HU', region: 'HU', newsEnabled: false },
  });

  render(
    <MemoryRouter>
      <LatestNews />
    </MemoryRouter>
  );

  expect(screen.queryByRole('region')).not.toBeInTheDocument();
  expect(useNewsPage).toHaveBeenCalledWith('hu-HU', 1, 12, false, true);
});

test('resets the carousel to its first article when the application language changes', () => {
  const { rerender } = render(
    <MemoryRouter>
      <LatestNews />
    </MemoryRouter>
  );
  const region = screen.getByRole('region', {
    name: 'Scroll Latest News cards',
  });
  region.scrollLeft = 500;

  act(() => {
    usePreferencesStore.setState({
      preferences: { language: 'hu-HU', region: 'HU', newsEnabled: true },
    });
  });
  rerender(
    <MemoryRouter>
      <LatestNews />
    </MemoryRouter>
  );

  expect(region.scrollLeft).toBe(0);
  expect(useNewsPage).toHaveBeenLastCalledWith('hu-HU', 1, 12, true, true);
});
