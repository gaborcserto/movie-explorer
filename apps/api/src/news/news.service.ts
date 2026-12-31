import { BadGatewayException, Injectable } from '@nestjs/common';
import type {
  ContentLanguage,
  NewsArticle,
  NewsResponse,
} from '@movie-explorer/contracts';

import { NewsFeedClient } from './news-feed.client';
import type { NewsSource } from './news-sources';
import { newsSources } from './news-sources';

const MAX_CACHED_ARTICLES = 500;
const RECENT_DIVERSITY_WINDOW = 48;

interface SourceResult {
  articles: NewsArticle[];
  failed: boolean;
}

function compareArticles(first: NewsArticle, second: NewsArticle): number {
  if (first.publishedAt !== second.publishedAt) {
    if (first.publishedAt === null) return 1;
    if (second.publishedAt === null) return -1;

    return second.publishedAt.localeCompare(first.publishedAt);
  }

  return first.id.localeCompare(second.id);
}

function mergeArticles(first: NewsArticle, second: NewsArticle): NewsArticle {
  return {
    ...first,
    summary: first.summary ?? second.summary,
    imageUrl: first.imageUrl ?? second.imageUrl,
    mediaTypes: [
      ...new Set([...first.mediaTypes, ...second.mediaTypes]),
    ].sort(),
  };
}

function diversifyRecentArticles(articles: NewsArticle[]): NewsArticle[] {
  const publishers = new Set(articles.map(({ sourceName }) => sourceName));
  const windowSize = Math.min(articles.length, RECENT_DIVERSITY_WINDOW);
  const publisherArticles = new Map<string, NewsArticle[]>();

  for (const article of articles.slice(0, windowSize)) {
    const publisher = publisherArticles.get(article.sourceName) ?? [];
    publisher.push(article);
    publisherArticles.set(article.sourceName, publisher);
  }

  const diverse: NewsArticle[] = [];

  for (let index = 0; diverse.length < windowSize; index += 1) {
    for (const publisher of publishers) {
      const article = publisherArticles.get(publisher)?.[index];

      if (article) {
        diverse.push(article);
      }
    }
  }

  return [...diverse, ...articles.slice(windowSize)];
}

@Injectable()
export class NewsService {
  constructor(private readonly feeds: NewsFeedClient) {}

  async find(
    language: ContentLanguage,
    page: number,
    limit: number,
    imageOnly = false,
  ): Promise<NewsResponse> {
    const sources = newsSources.filter(
      (source) => source.language === language,
    );
    const results = await Promise.all(
      sources.map((source) => this.loadSource(source)),
    );
    const failed = results.some((result) => result.failed);

    if (
      results.every((result) => result.failed) &&
      results.every((result) => result.articles.length === 0)
    ) {
      throw new BadGatewayException('News sources are temporarily unavailable');
    }

    const unique = new Map<string, NewsArticle>();

    for (const article of results.flatMap((result) => result.articles)) {
      const current = unique.get(article.url);
      unique.set(
        article.url,
        current ? mergeArticles(current, article) : article,
      );
    }

    const sorted = [...unique.values()].sort(compareArticles);
    const eligible = imageOnly
      ? sorted.filter((article) => article.imageUrl)
      : sorted;
    const bounded = eligible.slice(0, MAX_CACHED_ARTICLES);
    const articles = diversifyRecentArticles(bounded);
    const start = (page - 1) * limit;

    return {
      articles: articles.slice(start, start + limit),
      page,
      limit,
      hasMore: start + limit < articles.length,
      status: failed
        ? 'partial'
        : articles.length === 0
          ? 'empty'
          : 'available',
    };
  }

  private async loadSource(source: NewsSource): Promise<SourceResult> {
    try {
      return { articles: await this.feeds.retrieve(source), failed: false };
    } catch {
      return { articles: [], failed: true };
    }
  }
}
