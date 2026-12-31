import type { ContentLanguage, NewsMediaType } from '@movie-explorer/contracts';

export interface NewsSource {
  id: string;
  name: string;
  language: ContentLanguage;
  feedUrl: string;
  imageHosts: readonly string[];
  publisherPlaceholderUrl?: string;
  feedMediaType: NewsMediaType | null;
  requireMediaType: boolean;
}

export const newsSources: readonly NewsSource[] = [
  {
    id: 'variety',
    name: 'Variety',
    language: 'en-US',
    feedUrl: 'https://variety.com/v/film/feed/',
    imageHosts: ['variety.com'],
    feedMediaType: 'movie',
    requireMediaType: false,
  },
  {
    id: 'variety-tv',
    name: 'Variety',
    language: 'en-US',
    feedUrl: 'https://variety.com/v/tv/feed/',
    imageHosts: ['variety.com'],
    feedMediaType: 'tv',
    requireMediaType: false,
  },
  {
    id: 'collider',
    name: 'Collider',
    language: 'en-US',
    feedUrl: 'https://collider.com/feed/',
    imageHosts: ['colliderimages.com'],
    feedMediaType: null,
    requireMediaType: true,
  },
  {
    id: 'thr-film',
    name: 'The Hollywood Reporter',
    language: 'en-US',
    feedUrl: 'https://www.hollywoodreporter.com/movies/movie-news/feed/',
    imageHosts: [],
    feedMediaType: 'movie',
    requireMediaType: false,
  },
  {
    id: 'thr-tv',
    name: 'The Hollywood Reporter',
    language: 'en-US',
    feedUrl: 'https://www.hollywoodreporter.com/tv/tv-news/feed/',
    imageHosts: [],
    feedMediaType: 'tv',
    requireMediaType: false,
  },
  {
    id: 'deadline-film',
    name: 'Deadline',
    language: 'en-US',
    feedUrl: 'https://deadline.com/v/film/feed/',
    imageHosts: ['deadline.com'],
    feedMediaType: 'movie',
    requireMediaType: false,
  },
  {
    id: 'deadline-tv',
    name: 'Deadline',
    language: 'en-US',
    feedUrl: 'https://deadline.com/v/tv/feed/',
    imageHosts: ['deadline.com'],
    feedMediaType: 'tv',
    requireMediaType: false,
  },
  {
    id: 'mafab',
    name: 'Mafab',
    language: 'hu-HU',
    feedUrl: 'https://www.mafab.hu/rss.php',
    imageHosts: ['mafab.hu'],
    feedMediaType: null,
    requireMediaType: false,
  },
  {
    id: 'filmtekercs',
    name: 'Filmtekercs',
    language: 'hu-HU',
    feedUrl: 'https://www.filmtekercs.hu/feed/',
    imageHosts: ['filmtekercs.hu'],
    feedMediaType: null,
    requireMediaType: false,
  },
  {
    id: 'sorozatjunkie',
    name: 'Sorozatjunkie',
    language: 'hu-HU',
    feedUrl: 'https://www.sorozatjunkie.hu/feed/',
    imageHosts: ['sorozatjunkie.hu'],
    feedMediaType: 'tv',
    requireMediaType: false,
  },
  {
    id: 'ign-hungary',
    name: 'IGN Hungary',
    language: 'hu-HU',
    feedUrl: 'https://hu.ign.com/feed.xml',
    imageHosts: ['sm.ign.com'],
    feedMediaType: null,
    requireMediaType: true,
  },
];
