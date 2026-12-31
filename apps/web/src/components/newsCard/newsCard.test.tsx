import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { NewsArticle } from '@movie-explorer/contracts';

import NewsCard from './newsCard';

const article: NewsArticle = {
  id: 'article-1',
  title: 'A new film announcement',
  summary: 'A short source supplied summary.',
  url: 'https://variety.com/article-1',
  imageUrl: 'https://variety.com/article-1.jpg',
  sourceId: 'variety',
  sourceName: 'Variety',
  publishedAt: '2026-12-30T12:00:00.000Z',
  language: 'en-US',
  mediaTypes: ['movie'],
};

test('renders without a summary and opens the publisher safely', () => {
  render(
    <MemoryRouter>
      <NewsCard article={article} />
    </MemoryRouter>
  );

  const link = screen.getByRole('link', { name: /A new film announcement/ });
  expect(link).toHaveAttribute('href', article.url);
  expect(link).toHaveAttribute('target', '_blank');
  expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  expect(link).toHaveAccessibleName(/A new film announcement/);
  expect(screen.getByRole('article').querySelector('img')).toHaveAttribute(
    'alt',
    ''
  );
  expect(screen.queryByText(article.summary ?? '')).not.toBeInTheDocument();
  expect(screen.getByText('Variety')).toBeVisible();
});

test('shows a sanitized summary on the News page and replaces broken images', () => {
  render(
    <MemoryRouter>
      <NewsCard article={article} showSummary headingLevel={2} />
    </MemoryRouter>
  );

  expect(screen.getByText(article.summary ?? '')).toBeVisible();
  const image = screen.getByRole('article').querySelector('img');
  expect(image).not.toBeNull();
  if (image) fireEvent.error(image);
  expect(screen.queryByRole('img')).not.toBeInTheDocument();
  expect(document.querySelector('.news-card__placeholder')).toBeVisible();
  expect(document.querySelector('.news-card__image-frame')).toBeVisible();
});

test('omits the image frame for an article that has no image reference', () => {
  render(
    <MemoryRouter>
      <NewsCard article={{ ...article, imageUrl: null }} showSummary />
    </MemoryRouter>
  );

  expect(
    screen.getByRole('heading', { name: /A new film announcement/ })
  ).toBeVisible();
  expect(screen.getByText(article.summary ?? '')).toBeVisible();
  expect(
    document.querySelector('.news-card__image-frame')
  ).not.toBeInTheDocument();
});

test('shows publisher placeholders as decorative images and uses them after image failure', () => {
  const publisherPlaceholderUrl = 'https://variety.com/brand-mark.svg';
  const { rerender } = render(
    <MemoryRouter>
      <NewsCard
        article={{ ...article, imageUrl: null, publisherPlaceholderUrl }}
        showSummary
      />
    </MemoryRouter>
  );

  const placeholder = screen.getByRole('article').querySelector('img');
  expect(placeholder).toHaveAttribute('src', publisherPlaceholderUrl);
  expect(placeholder).toHaveAttribute('alt', '');
  expect(placeholder).toHaveAttribute('aria-hidden', 'true');
  expect(screen.getByText('Variety')).toBeVisible();

  rerender(
    <MemoryRouter>
      <NewsCard article={{ ...article, publisherPlaceholderUrl }} showSummary />
    </MemoryRouter>
  );
  const image = screen.getByRole('article').querySelector('img');
  expect(image).not.toBeNull();
  if (image) fireEvent.error(image);

  const fallback = screen.getByRole('article').querySelector('img');
  expect(fallback).toHaveAttribute('src', publisherPlaceholderUrl);
  expect(fallback).toHaveAttribute('alt', '');
});
