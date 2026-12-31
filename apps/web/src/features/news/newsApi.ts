import type { NewsArticle, NewsResponse } from '@movie-explorer/contracts';

import { apiBaseUrl, requestValid } from '../../util/apiTransport';

function isHttpsUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;

  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

function isArticle(value: unknown): value is NewsArticle {
  if (!value || typeof value !== 'object') return false;
  const article = value as Record<string, unknown>;

  const validArticleUrl = isHttpsUrl(article.url);
  const validImageUrl =
    article.imageUrl === null || isHttpsUrl(article.imageUrl);
  const validPublisherPlaceholderUrl =
    article.publisherPlaceholderUrl === undefined ||
    isHttpsUrl(article.publisherPlaceholderUrl);

  return (
    typeof article.id === 'string' &&
    typeof article.title === 'string' &&
    (typeof article.summary === 'string' || article.summary === null) &&
    validArticleUrl &&
    validImageUrl &&
    validPublisherPlaceholderUrl &&
    typeof article.sourceId === 'string' &&
    typeof article.sourceName === 'string' &&
    (article.publishedAt === null ||
      (typeof article.publishedAt === 'string' &&
        Number.isFinite(Date.parse(article.publishedAt)))) &&
    (article.language === 'en-US' || article.language === 'hu-HU') &&
    Array.isArray(article.mediaTypes) &&
    article.mediaTypes.every(
      (mediaType) => mediaType === 'movie' || mediaType === 'tv'
    )
  );
}

function isNewsResponse(value: unknown): value is NewsResponse {
  if (!value || typeof value !== 'object') return false;
  const response = value as Record<string, unknown>;

  return (
    Array.isArray(response.articles) &&
    response.articles.every(isArticle) &&
    Number.isInteger(response.page) &&
    Number.isInteger(response.limit) &&
    typeof response.hasMore === 'boolean' &&
    (response.status === 'available' ||
      response.status === 'partial' ||
      response.status === 'empty')
  );
}

export default function getNews(
  page: number,
  limit: number,
  signal?: AbortSignal,
  imageOnly = false
): Promise<NewsResponse> {
  return requestValid(
    `${apiBaseUrl}/api/v1/news?page=${page}&limit=${limit}${
      imageOnly ? '&imageOnly=true' : ''
    }`,
    isNewsResponse,
    { signal }
  );
}
