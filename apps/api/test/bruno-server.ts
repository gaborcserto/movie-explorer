import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';

import { AppModule } from '../src/app.module';
import { configureHttp } from '../src/configure-http';
import { getServerConfig } from '../src/configuration/server.config';
import { MOVIE_PROVIDER } from '../src/movies/movie-provider';
import { SERIES_PROVIDER } from '../src/series/series-provider';
import { SEARCH_PROVIDER } from '../src/search/search-provider';
import { PERSON_FILMOGRAPHY_PROVIDER } from '../src/persons/person-filmography-provider';
import { DISCOVERY_PROVIDER } from '../src/discovery/discovery.tokens';
import { RatingsService } from '../src/ratings/ratings.service';
import { NewsService } from '../src/news/news.service';

const movie = {
  id: 269149,
  title: 'Zootopia Fixture',
  releaseDate: '2016-02-11',
  posterUrl: 'https://example.test/movie.png',
  genres: ['Animation'],
};

const searchResponse = {
  results: [{ mediaType: 'movie', id: movie.id, title: movie.title }],
  page: 1,
  totalPages: 1,
  totalResults: 1,
};

export async function createBrunoTestApp(): Promise<INestApplication> {
  const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MOVIE_PROVIDER)
    .useValue({
      findAll: async () => ({
        movies: [movie],
        page: 1,
        totalPages: 1,
        totalResults: 1,
      }),
      findOne: async (id: number) => ({ ...movie, id, cast: [], rating: 7.7 }),
      findSuggestions: async () => ({ suggestions: [] }),
      findCollection: async () => ({ movies: [] }),
      findRelated: async () => ({ results: [], availability: 'available' }),
      findMovieSection: async () => ({ items: [], status: 'available' }),
      findFilmography: async () => ({ filmography: [] }),
      findPeople: async () => ({
        people: [],
        page: 1,
        totalPages: 0,
        totalResults: 0,
      }),
      findPerson: async (id: number) => ({
        id,
        name: 'Fixture Person',
        filmography: [],
      }),
      findWatchProviders: async () => ({ providers: [] }),
      findRatings: async () => ({ status: 'available', value: 7.7 }),
    })
    .overrideProvider(SERIES_PROVIDER)
    .useValue({
      findOne: async (id: number) => ({ id, title: 'Fixture Series' }),
    })
    .overrideProvider(SEARCH_PROVIDER)
    .useValue({ find: async () => searchResponse })
    .overrideProvider(PERSON_FILMOGRAPHY_PROVIDER)
    .useValue({
      findPerson: async (id: number) => ({
        id,
        name: 'Fixture Person',
        filmography: [],
      }),
      findCombined: async () => ({ movies: [], tv: [] }),
    })
    .overrideProvider(DISCOVERY_PROVIDER)
    .useValue({
      find: async () => searchResponse,
      findStreamingProviders: async () => [],
      findStreaming: async () => searchResponse,
      findRecommendationPool: async () => ({
        results: [],
        availability: 'available',
      }),
    })
    .overrideProvider(RatingsService)
    .useValue({
      findRatings: (_type: string, _id: number, tmdb: unknown) => ({
        tmdb,
        imdb: { status: 'missing' },
      }),
      findImdb: async () => ({ imdb: null }),
    })
    .overrideProvider(NewsService)
    .useValue({
      find: async (_language: string, page: number, limit: number) => ({
        articles: [],
        page,
        limit,
        hasMore: false,
        status: 'empty',
      }),
    })
    .compile();

  const app = moduleFixture.createNestApplication();

  try {
    configureHttp(app, getServerConfig({ NODE_ENV: 'production', PORT: '1' }));
    await app.init();
  } catch (error) {
    await app.close();
    throw error;
  }

  return app;
}

export async function startBrunoTestServer(): Promise<INestApplication> {
  const app = await createBrunoTestApp();
  let startupTimeout: NodeJS.Timeout | undefined;

  try {
    await Promise.race([
      app.listen(0, '127.0.0.1'),
      new Promise<never>((_resolve, reject) => {
        startupTimeout = setTimeout(
          () => reject(new Error('Bruno fixture server startup timed out.')),
          30_000,
        );
      }),
    ]);
  } catch (error) {
    await app.close();
    throw error;
  } finally {
    if (startupTimeout) {
      clearTimeout(startupTimeout);
    }
  }

  return app;
}
