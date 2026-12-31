import type { ContentLanguage } from './localization';

export type NewsMediaType = 'movie' | 'tv';

export interface NewsArticle {
  id: string;
  title: string;
  summary: string | null;
  url: string;
  imageUrl: string | null;
  publisherPlaceholderUrl?: string;
  sourceId: string;
  sourceName: string;
  publishedAt: string | null;
  language: ContentLanguage;
  mediaTypes: NewsMediaType[];
}

export interface NewsResponse {
  articles: NewsArticle[];
  page: number;
  limit: number;
  hasMore: boolean;
  status: 'available' | 'partial' | 'empty';
}
