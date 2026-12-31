import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';

import type { MovieProvider } from '../../src/movies/movie-provider';
import { PERSON_FILMOGRAPHY_PROVIDER } from '../../src/persons/person-filmography-provider';
import { AppModule } from '../../src/app.module';
import { MOVIE_PROVIDER } from '../../src/movies/movie-provider';
import { SERIES_PROVIDER } from '../../src/series/series-provider';
import { SEARCH_PROVIDER } from '../../src/search/search-provider';
import { RatingsService } from '../../src/ratings/ratings.service';
import { DISCOVERY_PROVIDER } from '../../src/discovery/discovery.tokens';
import { configureHttp } from '../../src/configure-http';
import { getServerConfig } from '../../src/configuration/server.config';
import { NewsService } from '../../src/news/news.service';

// Production HTTP configuration over mocked movie and discovery providers.
export const movies = [
  {
    id: 269149,
    title: 'Zootopia',
    releaseDate: '2016-02-11',
    posterUrl: 'https://example.com/posters/zootopia.jpg',
    genres: ['Animation', 'Adventure', 'Family', 'Comedy'],
  },
];

export const movieProvider: jest.Mocked<Required<MovieProvider>> = {
  findAll: jest.fn(),
  findRelated: jest.fn(),
  findCollection: jest.fn(),
  findOne: jest.fn(),
  findSuggestions: jest.fn(),
  findPerson: jest.fn(),
  findPeople: jest.fn(),
  findMovieSection: jest.fn(),
  findFilmography: jest.fn(),
  findWatchProviders: jest.fn(),
  findRatings: jest.fn(),
};
export const discoveryProvider = {
  find: jest.fn(),
  findStreamingProviders: jest.fn(),
  findStreaming: jest.fn(),
};
export const newsService = { find: jest.fn() };

export async function createAppE2e(): Promise<INestApplication> {
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  })
    .overrideProvider(SEARCH_PROVIDER)
    .useValue({})
    .overrideProvider(DISCOVERY_PROVIDER)
    .useValue(discoveryProvider)
    .overrideProvider(MOVIE_PROVIDER)
    .useValue(movieProvider)
    .overrideProvider(PERSON_FILMOGRAPHY_PROVIDER)
    .useValue({})
    .overrideProvider(SERIES_PROVIDER)
    .useValue({ findOne: jest.fn() })
    .overrideProvider(RatingsService)
    .useValue({
      findRatings: (_kind: string, _id: number, tmdb: unknown) => ({
        tmdb,
        imdb: { status: 'missing' },
      }),
    })
    .overrideProvider(NewsService)
    .useValue(newsService)
    .compile();

  const app = moduleFixture.createNestApplication();
  configureHttp(app, getServerConfig({ NODE_ENV: 'production' }));
  await app.init();

  return app;
}

/** Clears provider mocks and restores the default movie and person responses. */
export function resetAppE2eMocks() {
  jest.resetAllMocks();
  newsService.find.mockResolvedValue({
    articles: [],
    page: 1,
    limit: 20,
    hasMore: false,
    status: 'empty',
  });
  movieProvider.findWatchProviders.mockResolvedValue({ providers: [] });
  movieProvider.findPerson.mockResolvedValue({
    id: 1,
    name: 'Person',
    filmography: [],
  });
  movieProvider.findAll.mockResolvedValue({
    movies,
    page: 1,
    totalPages: 1,
    totalResults: 1,
  });
  movieProvider.findOne.mockResolvedValue({
    ...movies[0],
    cast: ['Actor One'],
    rating: 7.7,
    runtimeMinutes: 108,
    description: 'Determined to prove herself, Officer Judy Hopps...',
  });
  movieProvider.findSuggestions.mockResolvedValue({ suggestions: [] });
}
