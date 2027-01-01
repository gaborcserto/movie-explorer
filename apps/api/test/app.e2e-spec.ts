import { ok } from 'node:assert/strict';
import {
  BadGatewayException,
  HttpException,
  INestApplication,
} from '@nestjs/common';
import request from 'supertest';

import { createApiDocument } from '../src/api-document';
import { contentLanguage, contentRegion } from '../src/localization';
import {
  createAppE2e,
  movieProvider,
  newsService,
  resetAppE2eMocks,
} from './fixtures/app-e2e';

describe('AppController (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createAppE2e();
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(resetAppE2eMocks);

  it('isolates simultaneous locale/region requests and defaults to English/US', async () => {
    movieProvider.findOne.mockImplementation(async (id) => {
      await Promise.resolve();

      return {
        id,
        title: `${contentLanguage()}:${contentRegion()}`,
        releaseDate: '',
        posterUrl: '',
        genres: [],
        cast: [],
      };
    });

    const [english, hungarian, defaults] = await Promise.all([
      request(app.getHttpServer())
        .get('/api/v1/movies/1?language=en-US&watchRegion=HU')
        .expect(200),
      request(app.getHttpServer())
        .get('/api/v1/movies/1?language=hu-HU&watchRegion=US')
        .expect(200),
      request(app.getHttpServer())
        .get('/api/v1/movies/1')
        .set('Accept-Language', 'hu-HU,hu;q=0.9')
        .expect(200),
    ]);
    expect(english.body.title).toBe('en-US:HU');
    expect(hungarian.body.title).toBe('hu-HU:US');
    expect(defaults.body.title).toBe('en-US:US');

    await request(app.getHttpServer())
      .get('/api/v1/movies/1?language=de-DE')
      .expect(400);
    expect(movieProvider.findOne).toHaveBeenCalledTimes(3);
  });

  it('serves process health without invoking upstream providers', async () => {
    await request(app.getHttpServer())
      .get('/health')
      .expect('X-Content-Type-Options', 'nosniff')
      .expect('X-Robots-Tag', 'noindex')
      .expect(200, { status: 'ok' });

    expect(movieProvider.findAll).not.toHaveBeenCalled();
  });

  it('validates News language and pagination and returns the normalized response', async () => {
    newsService.find.mockResolvedValueOnce({
      articles: [],
      page: 2,
      limit: 4,
      hasMore: false,
      status: 'empty',
    });
    await request(app.getHttpServer())
      .get('/api/v1/news?language=hu-HU&page=2&limit=4')
      .expect(200, {
        articles: [],
        page: 2,
        limit: 4,
        hasMore: false,
        status: 'empty',
      });

    expect(newsService.find).toHaveBeenCalledWith('hu-HU', 2, 4, false);
    await request(app.getHttpServer())
      .get('/api/v1/news?language=de-DE')
      .expect(400);
    await request(app.getHttpServer()).get('/api/v1/news?page=0').expect(400);
    await request(app.getHttpServer())
      .get('/api/v1/news?limit=501')
      .expect(400);
    await request(app.getHttpServer())
      .get('/api/v1/news?imageOnly=yes')
      .expect(400);
    await request(app.getHttpServer())
      .get('/api/v1/news?language=en-US&limit=500&imageOnly=true')
      .expect(200);

    expect(newsService.find).toHaveBeenLastCalledWith('en-US', 1, 500, true);
  });

  it('returns a safe gateway error when every News source fails', async () => {
    newsService.find.mockRejectedValueOnce(
      new BadGatewayException('News sources are temporarily unavailable'),
    );

    const response = await request(app.getHttpServer())
      .get('/api/v1/news')
      .expect(502);

    expect(response.body.statusCode).toBe(502);
    expect(response.body.message).toBe(
      'News sources are temporarily unavailable',
    );
    expect(JSON.stringify(response.body)).not.toMatch(/stack|token|password/iu);
  });

  it('serves the CloudFront health alias without invoking upstream providers', async () => {
    await request(app.getHttpServer())
      .get('/api/health')
      .expect('X-Content-Type-Options', 'nosniff')
      .expect('X-Robots-Tag', 'noindex')
      .expect(200, { status: 'ok' });

    expect(movieProvider.findAll).not.toHaveBeenCalled();
  });

  it.each([
    '',
    '/1',
    '/suggestions?query=Alien',
    '/1/credits',
    '/1/photos',
    '/1/posters',
    '/1/videos',
  ])('returns 404 for removed movie route /movies%s', async (suffix) => {
    await request(app.getHttpServer())
      .get('/movies' + suffix)
      .expect(404);

    expect(movieProvider.findAll).not.toHaveBeenCalled();
    expect(movieProvider.findOne).not.toHaveBeenCalled();
    expect(movieProvider.findSuggestions).not.toHaveBeenCalled();
    expect(movieProvider.findMovieSection).not.toHaveBeenCalled();
  });

  it('documents only canonical operations with unique IDs and current schemas', () => {
    const document = createApiDocument(app);
    const expectedPaths = [
      '/health',
      '/api/v1/discover/{section}',
      '/api/v1/news',
      '/api/v1/discover/providers',
      '/api/v1/discover/streaming/{providerId}',
      '/api/v1/ratings/{mediaType}/{id}/imdb',
      '/api/v1/recommendations/{category}',
      '/api/v1/recommendations/personalized',
      '/api/v1/movies',
      '/api/v1/movies/suggestions',
      '/api/v1/movies/{id}',
      '/api/v1/movies/{id}/watch-providers',
      '/api/v1/movies/{id}/ratings',
      '/api/v1/movies/{id}/similar',
      '/api/v1/movies/{id}/collection',
      '/api/v1/movies/{id}/recommendations',
      ...['credits', 'photos', 'posters', 'videos'].map(
        (section) => '/api/v1/movies/{id}/' + section,
      ),
      '/api/v1/persons',
      '/api/v1/persons/{id}',
      '/api/v1/persons/{id}/filmography',
      '/api/v1/persons/{id}/combined-filmography',
      '/api/v1/search/suggestions',
      '/api/v1/search',
      '/api/v1/series',
      '/api/v1/series/{id}',
      '/api/v1/series/{id}/credits',
      '/api/v1/series/{id}/images',
      '/api/v1/series/{id}/videos',
      '/api/v1/series/{id}/watch-providers',
      '/api/v1/series/{id}/ratings',
      '/api/v1/series/{id}/similar',
      '/api/v1/series/{id}/recommendations',
      '/api/v1/series/{id}/seasons/{seasonNumber}',
      '/api/v1/series/{id}/seasons/{seasonNumber}/episodes/{episodeNumber}',
      '/api/v1/series/{id}/seasons/{seasonNumber}/episodes/{episodeNumber}/credits',
    ];

    expect(Object.keys(document.paths).sort()).toEqual(expectedPaths.sort());

    const operations = Object.values(document.paths).map((item) => {
      const operation = item.get ?? item.post;

      ok(operation);

      return operation;
    });

    for (const operation of operations) {
      expect(operation).toBeDefined();
      expect(operation.deprecated).not.toBe(true);
      expect(operation.operationId).toBeTruthy();
      expect(operation.operationId).not.toMatch(/Tv|legacy/);
    }

    const ids = operations.map((operation) => operation.operationId);

    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(operations.flatMap((operation) => operation.tags))).toEqual(
      new Set([
        'Discover',
        'Health',
        'Movies',
        'Series',
        'Persons',
        'Search',
        'Ratings',
        'Recommendations',
        'News',
      ]),
    );
    ok(document.components);
    ok(document.components.schemas);
    expect(
      Object.keys(document.components.schemas).filter((name) =>
        name.startsWith('Tv'),
      ),
    ).toEqual([]);
    ok(document.paths['/api/v1/series/{id}'].get);
    expect(document.paths['/api/v1/series/{id}'].get.operationId).toBe(
      'SeriesController_getSeries',
    );
  });

  it('preserves a safe rate-limit delay in the public body and header', async () => {
    movieProvider.findOne.mockRejectedValueOnce(
      new HttpException(
        {
          statusCode: 429,
          error: 'Too Many Requests',
          message: 'Movie provider rate limit reached',
          retryAfter: 15,
        },
        429,
      ),
    );

    await request(app.getHttpServer())
      .get('/api/v1/movies/1')
      .expect(429)
      .expect('Retry-After', '15')
      .expect({
        statusCode: 429,
        error: 'Too Many Requests',
        message: 'Movie provider rate limit reached',
        retryAfter: 15,
      });
  });

  it.each([429, 502, 504])(
    'preserves public error status %s',
    async (status) => {
      movieProvider.findOne.mockRejectedValueOnce(
        new HttpException(
          { statusCode: status, message: 'Safe provider failure' },
          status,
        ),
      );

      await request(app.getHttpServer())
        .get('/api/v1/movies/1')
        .expect(status)
        .expect({ statusCode: status, message: 'Safe provider failure' });
    },
  );
});
