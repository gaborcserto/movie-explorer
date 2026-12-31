import type { NewsMediaType } from '@movie-explorer/contracts';

import type { NewsSource } from './news-sources';

const excludedCategories = new Set([
  'book',
  'books',
  'fashion',
  'gaming',
  'nfl',
  'nba',
  'political',
  'politics',
  'sport',
  'sports',
  'tech',
  'technology',
  'video game',
  'video games',
]);

function normalizedCategory(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function categoryMediaType(value: string): NewsMediaType | null {
  const category = normalizedCategory(value);

  if (
    /(^| )(movie|movies|film|films|cinema|box office|filmek|mozifilm|mozifilmek|mozi)( |$)/u.test(
      category,
    )
  ) {
    return 'movie';
  }

  if (/(^| )(tv|television|series|sorozat|sorozatok)( |$)/u.test(category)) {
    return 'tv';
  }

  return null;
}

function isExcludedCategory(value: string): boolean {
  const category = normalizedCategory(value);

  return (
    excludedCategories.has(category) ||
    category.split(' ').some((word) => excludedCategories.has(word))
  );
}

function articlePathMediaTypes(url: string): NewsMediaType[] {
  const path = new URL(url).pathname
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
  const mediaTypes: NewsMediaType[] = [];

  if (/(^|\/)(movie|movies|film|films)(\/|$)/u.test(path)) {
    mediaTypes.push('movie');
  }
  if (/(^|\/)(tv|television|series|sorozat)(\/|$)/u.test(path)) {
    mediaTypes.push('tv');
  }

  return mediaTypes;
}

export function classifyNewsArticle(
  source: NewsSource,
  url: string,
  categories: readonly string[],
): NewsMediaType[] | null {
  if (categories.some(isExcludedCategory)) {
    return null;
  }

  const mediaTypes = new Set<NewsMediaType>();

  for (const category of categories) {
    const mediaType = categoryMediaType(category);

    if (mediaType) {
      mediaTypes.add(mediaType);
    }
  }

  for (const mediaType of articlePathMediaTypes(url)) {
    mediaTypes.add(mediaType);
  }

  if (mediaTypes.size === 0 && source.feedMediaType) {
    mediaTypes.add(source.feedMediaType);
  }

  if (source.requireMediaType && mediaTypes.size === 0) {
    return null;
  }

  return [...mediaTypes].sort();
}
