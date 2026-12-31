import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import type { NewsArticle, NewsResponse } from '@movie-explorer/contracts';

import usePreferencesStore from '../../features/preferences/preferencesStore';
import { defaultPreferences } from '../../features/preferences/preferencesStorage';
import getNews from '../../features/news/newsApi';
import { clearRequestCaches } from '../../util/requestCache';
import NewsPage from './newsPage';

function CurrentPath() {
  return <output aria-label="Current path">{useLocation().pathname}</output>;
}

vi.mock('../../features/news/newsApi', () => ({ default: vi.fn() }));

function article(
  id: string,
  mediaTypes: NewsArticle['mediaTypes'],
  imageUrl: string | null = null,
  language: NewsArticle['language'] = 'en-US'
): NewsArticle {
  return {
    id,
    title: id,
    summary: 'Short summary',
    url: `https://variety.com/${id.replaceAll(' ', '-')}`,
    imageUrl,
    sourceId: 'variety',
    sourceName: 'Variety',
    publishedAt: null,
    language,
    mediaTypes,
  };
}

function response(articles: NewsArticle[]): NewsResponse {
  return {
    articles,
    page: 1,
    limit: 500,
    hasMore: false,
    status: 'available',
  };
}

beforeEach(() => {
  localStorage.clear();
  usePreferencesStore.setState({
    preferences: { ...defaultPreferences },
    persistenceFailed: false,
  });
  vi.mocked(getNews).mockReset();
  vi.mocked(getNews).mockResolvedValue({
    articles: [],
    page: 1,
    limit: 500,
    hasMore: false,
    status: 'empty',
  });
  clearRequestCaches();
});

test('filters the complete cached collection without requesting another feed', async () => {
  vi.mocked(getNews).mockResolvedValueOnce(
    response([
      article('Movie article', ['movie'], 'https://variety.com/movie.jpg'),
      article('TV article', ['tv']),
      article('Mixed article', ['movie', 'tv']),
      article('Uncategorized article', []),
    ])
  );
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/news']}>
      <NewsPage />
    </MemoryRouter>
  );

  expect(
    await screen.findByRole('heading', { name: /Movie article/ })
  ).toBeVisible();
  const filters = screen.getByRole('group', { name: 'Filter news by type' });
  expect(within(filters).getByRole('button', { name: 'All' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  expect(screen.getAllByRole('article')).toHaveLength(4);
  expect(screen.getAllByText('Short summary')).toHaveLength(4);

  await user.click(within(filters).getByRole('button', { name: 'Movies' }));

  expect(screen.getAllByRole('article')).toHaveLength(2);
  expect(screen.getByRole('heading', { name: /Mixed article/ })).toBeVisible();
  expect(
    screen.queryByRole('heading', { name: /TV article/ })
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole('img', { name: 'Uncategorized article' })
  ).not.toBeInTheDocument();

  await user.click(within(filters).getByRole('button', { name: 'TV Shows' }));

  expect(screen.getAllByRole('article')).toHaveLength(2);
  expect(screen.getByRole('heading', { name: /TV article/ })).toBeVisible();
  expect(
    screen.queryByRole('heading', { name: /Uncategorized article/ })
  ).not.toBeInTheDocument();

  await user.click(within(filters).getByRole('button', { name: 'All' }));

  expect(screen.getAllByRole('article')).toHaveLength(4);
  expect(getNews).toHaveBeenCalledTimes(1);
  expect(getNews).toHaveBeenCalledWith(1, 500, expect.any(AbortSignal), false);
});

test('reserves the first article batch while the feed is loading', () => {
  vi.mocked(getNews).mockReturnValueOnce(new Promise<NewsResponse>(() => {}));
  const { container } = render(
    <MemoryRouter initialEntries={['/news']}>
      <NewsPage />
    </MemoryRouter>
  );

  expect(screen.getByRole('status')).toHaveTextContent('Loading news');

  const loadingGrid = container.querySelector('.news-page__loading-grid');

  expect(loadingGrid).toHaveAttribute('aria-hidden', 'true');
  expect(loadingGrid?.querySelectorAll(':scope > li')).toHaveLength(12);
  expect(loadingGrid?.querySelectorAll('.news-card__image-frame')).toHaveLength(
    12
  );
});

test('shows more from the bounded response without requesting another page', async () => {
  vi.mocked(getNews).mockResolvedValueOnce(
    response(
      Array.from({ length: 14 }, (_, index) =>
        article(`Article ${index + 1}`, ['movie'])
      )
    )
  );
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/news']}>
      <NewsPage />
    </MemoryRouter>
  );

  expect(await screen.findAllByRole('article')).toHaveLength(12);
  await user.click(screen.getByRole('button', { name: 'Show more' }));

  expect(screen.getAllByRole('article')).toHaveLength(14);
  expect(getNews).toHaveBeenCalledTimes(1);
});

test('keeps uncategorized relevant articles in All and reports empty media filters', async () => {
  vi.mocked(getNews).mockResolvedValueOnce(
    response([article('Uncategorized article', [])])
  );
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/news']}>
      <NewsPage />
    </MemoryRouter>
  );

  expect(
    await screen.findByRole('heading', { name: /Uncategorized article/ })
  ).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Movies' }));

  expect(screen.getByText('No articles match this filter.')).toBeVisible();
});

test('redirects to Home and makes no News request while News is disabled', async () => {
  usePreferencesStore.getState().updatePreferences({ newsEnabled: false });
  render(
    <MemoryRouter initialEntries={['/news']}>
      <CurrentPath />
      <NewsPage />
    </MemoryRouter>
  );

  expect(screen.getByLabelText('Current path')).toHaveTextContent('/');
  expect(getNews).not.toHaveBeenCalled();
});

test('switches language without retaining prior-language articles', async () => {
  vi.mocked(getNews)
    .mockResolvedValueOnce(response([article('English article', ['movie'])]))
    .mockResolvedValueOnce(
      response([article('Magyar cikk', ['tv'], null, 'hu-HU')])
    );
  render(
    <MemoryRouter initialEntries={['/news']}>
      <NewsPage />
    </MemoryRouter>
  );

  expect(
    await screen.findByRole('heading', { name: /English article/ })
  ).toBeVisible();
  act(() =>
    usePreferencesStore.getState().updatePreferences({ language: 'hu-HU' })
  );

  expect(
    await screen.findByRole('heading', { name: /Magyar cikk/ })
  ).toBeVisible();
  expect(
    screen.queryByRole('heading', { name: /English article/ })
  ).not.toBeInTheDocument();
});
