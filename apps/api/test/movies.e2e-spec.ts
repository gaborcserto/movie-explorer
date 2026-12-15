import { ok } from 'node:assert/strict';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';

import { createApiDocument } from '../src/api-document';
import {
  createAppE2e,
  movieProvider,
  movies,
  resetAppE2eMocks,
} from './fixtures/app-e2e';

describe('Movies API (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createAppE2e();
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(resetAppE2eMocks);

  it('serves movie ratings through the unified contract and documents outcome variants', async () => {
    const tmdb = { status: 'available', score: 7.8, voteCount: 12500 } as const;
    const ratings = { tmdb, imdb: { status: 'missing' } };
    movieProvider.findRatings.mockResolvedValue(tmdb);
    await request(app.getHttpServer())
      .get('/api/v1/movies/269149/ratings')
      .expect(200, ratings);
    const document = createApiDocument(app);

    ok(document.paths['/api/v1/movies/{id}/ratings'].get);

    const successResponse =
      document.paths['/api/v1/movies/{id}/ratings'].get.responses['200'];

    expect(JSON.stringify(successResponse)).toContain(
      '#/components/schemas/RatingsDto',
    );
    ok(document.components);
    ok(document.components.schemas);
    expect(document.components.schemas.AvailableRatingDto).toBeDefined();
    expect(document.components.schemas.MissingRatingDto).toBeDefined();
    expect(document.components.schemas.UnavailableRatingDto).toBeDefined();
  });

  it.each(['', '/269149', '/suggestions?query=Alien'])(
    'serves canonical movie responses at %s',
    async (suffix) => {
      await request(app.getHttpServer())
        .get('/api/v1/movies' + suffix)
        .expect(200);
      if (suffix.startsWith('/suggestions')) {
        expect(movieProvider.findSuggestions).toHaveBeenCalledWith('Alien', 6);
        expect(movieProvider.findOne).not.toHaveBeenCalled();
      }
    },
  );

  it.each([
    '1e3',
    '0x10',
    '-1',
    '1.5',
    '0',
    '9007199254740992',
    ' 42',
    '42 ',
    '+42',
  ])('rejects invalid detail ID %s before calling the provider', async (id) => {
    for (const base of ['/api/v1/movies', '/api/v1/persons']) {
      await request(app.getHttpServer())
        .get(base + '/' + encodeURIComponent(id))
        .expect(400)
        .expect((response) => {
          expect(response.body.statusCode).toBe(400);
          expect(Array.isArray(response.body.message)).toBe(true);
        });
    }

    expect(movieProvider.findOne).not.toHaveBeenCalled();
    expect(movieProvider.findPerson).not.toHaveBeenCalled();
  });

  it.each(['1', '00042', '9007199254740991'])(
    'accepts safe positive decimal detail ID %s',
    async (id) => {
      await request(app.getHttpServer())
        .get('/api/v1/movies/' + id)
        .expect(200);
      await request(app.getHttpServer())
        .get('/api/v1/persons/' + id)
        .expect(200);

      expect(movieProvider.findOne).toHaveBeenCalledWith(Number(id));
      expect(movieProvider.findPerson).toHaveBeenCalledWith(Number(id));
    },
  );

  it.each(['credits', 'photos', 'posters', 'videos'] as const)(
    'serves localized movie %s recovery and validates IDs',
    async (section) => {
      const body =
        section === 'credits'
          ? { cast: ['Recovered actor'] }
          : { [section === 'photos' ? 'backdrops' : section]: [] };
      movieProvider.findMovieSection.mockResolvedValueOnce(body);

      await request(app.getHttpServer())
        .get(`/api/v1/movies/42/${section}`)
        .expect(200)
        .expect(body);

      expect(movieProvider.findMovieSection).toHaveBeenCalledWith(42, section);

      await request(app.getHttpServer())
        .get(`/api/v1/movies/0/${section}`)
        .expect(400);

      expect(movieProvider.findMovieSection).toHaveBeenCalledTimes(1);
    },
  );

  it('returns categorized media and metadata without truncating public contracts', async () => {
    const image = {
      filePath: '/image.jpg',
      width: 1000,
      height: 1500,
      aspectRatio: 0.667,
      language: null,
      thumbnailUrl: 'https://example.com/w500/image.jpg',
      fullUrl: 'https://example.com/original/image.jpg',
    };
    const movie = {
      ...movies[0],
      cast: [],
      backdrops: [image],
      posters: Array.from({ length: 9 }, (_, i) => ({
        ...image,
        filePath: `/poster-${i}.jpg`,
      })),
      videos: [
        {
          id: 'video-id',
          key: 'dQw4w9WgXcQ',
          site: 'YouTube',
          type: 'Teaser',
          language: 'hu',
          name: 'Official teaser',
          url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        },
      ],
      sections: {
        credits: { status: 'available' as const },
        photos: { status: 'available' as const },
        posters: { status: 'available' as const },
        videos: { status: 'available' as const },
      },
    };
    movieProvider.findOne.mockResolvedValueOnce(movie);

    await request(app.getHttpServer())
      .get('/api/v1/movies/269149')
      .expect(200)
      .expect(movie);
  });

  it('returns successful HTTP responses with explicit unavailable sections', async () => {
    const movie = {
      ...movies[0],
      cast: [],
      sections: {
        credits: { status: 'unavailable' as const },
        videos: { status: 'available' as const },
        photos: { status: 'unavailable' as const },
      },
    };
    movieProvider.findOne.mockResolvedValueOnce(movie);

    await request(app.getHttpServer())
      .get('/api/v1/movies/1')
      .expect(200)
      .expect(movie);
    const person = {
      id: 1,
      name: 'Person',
      biography: 'Biography',
      filmography: [],
      filmographyAvailability: { status: 'unavailable' as const },
    };
    movieProvider.findPerson.mockResolvedValueOnce(person);

    await request(app.getHttpServer())
      .get('/api/v1/persons/1')
      .expect(200)
      .expect(person);
  });

  it('serves normalized movie watch providers on the canonical route', async () => {
    const providers = {
      providers: [
        { id: 8, name: 'Provider', category: 'rent' as const, region: 'HU' },
      ],
    };
    movieProvider.findWatchProviders.mockResolvedValueOnce(providers);
    await request(app.getHttpServer())
      .get('/api/v1/movies/1/watch-providers')
      .expect(200)
      .expect(providers);

    expect(movieProvider.findWatchProviders).toHaveBeenCalledWith(1);
  });

  it('/api/v1/movies (GET)', () => {
    return request(app.getHttpServer())
      .get('/api/v1/movies')
      .expect(200)
      .expect((response) => {
        expect(response.body).toEqual({
          movies: expect.any(Array),
          page: 1,
          totalPages: 1,
          totalResults: expect.any(Number),
        });
        expect(response.body.totalResults).toBeGreaterThan(0);
        expect(response.body.movies[0]).toEqual({
          id: expect.any(Number),
          title: expect.any(String),
          releaseDate: expect.any(String),
          posterUrl: expect.any(String),
          genres: expect.any(Array),
        });
      });
  });

  it('/api/v1/movies/:id (GET)', async () => {
    const moviesResponse = await request(app.getHttpServer())
      .get('/api/v1/movies')
      .expect(200);

    const movieId = moviesResponse.body.movies[0].id;

    return request(app.getHttpServer())
      .get(`/api/v1/movies/${movieId}`)
      .expect(200)
      .expect((response) => {
        expect(response.body).toEqual({
          id: movieId,
          title: expect.any(String),
          releaseDate: expect.any(String),
          posterUrl: expect.any(String),
          genres: expect.any(Array),
          rating: expect.any(Number),
          runtimeMinutes: expect.any(Number),
          description: expect.any(String),
          cast: expect.any(Array),
        });
      });
  });

  it('returns metadata and the complete cast contract without truncation', async () => {
    const castMembers = Array.from({ length: 25 }, (_, index) => ({
      id: index + 1,
      name: `Actor ${index}`,
      character: `Character ${index}`,
    }));
    const details = {
      ...movies[0],
      originalTitle: 'Original Ă˘â‚¬â€ť Title',
      status: 'Released',
      originalLanguage: 'en',
      budget: 225000000,
      revenue: 2512865567,
      cast: castMembers.map((person) => person.name),
      castMembers,
      writers: [{ id: 40, name: 'Writer', roles: ['Screenplay', 'Story'] }],
      producers: [{ id: 41, name: 'Producer', roles: ['Executive Producer'] }],
    };
    movieProvider.findOne.mockResolvedValueOnce(details);
    await request(app.getHttpServer())
      .get(`/api/v1/movies/${details.id}`)
      .expect(200)
      .expect(details);
  });

  it('/api/v1/movies (GET) supports search, filters, and pagination parameters', () => {
    movieProvider.findAll.mockResolvedValueOnce({
      movies,
      page: 2,
      totalPages: 2,
      totalResults: 21,
    });

    return request(app.getHttpServer())
      .get('/api/v1/movies')
      .query({
        search: 'Zootopia',
        genre: 'animation',
        releaseYear: 2016,
        minimumRating: 7,
        page: 2,
      })
      .expect(200)
      .expect((response) => {
        expect(response.body).toEqual({
          movies: [
            {
              id: expect.any(Number),
              title: expect.stringMatching(/Zootopia/i),
              releaseDate: expect.any(String),
              posterUrl: expect.any(String),
              genres: expect.any(Array),
            },
          ],
          page: 2,
          totalPages: 2,
          totalResults: 21,
        });
      });
  });

  it('/api/v1/movies (GET) supports explicit popularity direction', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/movies')
      .query({ sort: 'popularity', sortOrder: 'asc' })
      .expect(200);

    expect(movieProvider.findAll).toHaveBeenLastCalledWith(
      expect.objectContaining({
        sort: 'popularity',
        sortOrder: 'asc',
      }),
    );
  });

  it('/api/v1/movies (GET) maps discovery range, rating, runtime and watch filters', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/movies')
      .query({
        releaseYearFrom: 2010,
        releaseYearTo: 2015,
        maximumRating: 8,
        runtimeMin: 90,
        runtimeMax: 120,
        providers: '8,337',
        watchRegion: 'HU',
        monetization: 'flatrate,free',
      })
      .expect(200);

    expect(movieProvider.findAll).toHaveBeenLastCalledWith(
      expect.objectContaining({
        releaseYearFrom: 2010,
        releaseYearTo: 2015,
        maximumRating: 8,
        runtimeMin: 90,
        runtimeMax: 120,
        providers: [8, 337],
        watchRegion: 'HU',
        monetization: ['flatrate', 'free'],
      }),
    );
  });

  it.each([
    ['reversed release years', { releaseYearFrom: 2016, releaseYearTo: 2010 }],
    ['malformed provider IDs', { providers: '8,abc', watchRegion: 'HU' }],
    [
      'unknown availability types',
      { monetization: 'subscription', watchRegion: 'HU' },
    ],
    ['provider filters without a region', { providers: '8' }],
    [
      'advanced filters with text search',
      { search: 'Zootopia', runtimeMin: 90 },
    ],
    ['runtime above the supported limit', { runtimeMax: 1001 }],
  ])('/api/v1/movies (GET) rejects %s', (_name, query) => {
    return request(app.getHttpServer())
      .get('/api/v1/movies')
      .query(query)
      .expect(400);
  });

  it('/api/v1/movies (GET) rejects invalid query parameters', () => {
    return request(app.getHttpServer())
      .get('/api/v1/movies')
      .query({ sort: 'unknown' })
      .expect(400);
  });

  it('/api/v1/movies/suggestions (GET) validates and forwards compact searches', async () => {
    movieProvider.findSuggestions.mockResolvedValueOnce({
      suggestions: [{ id: 269149, title: 'Zootopia', releaseYear: 2016 }],
    });

    await request(app.getHttpServer())
      .get('/api/v1/movies/suggestions')
      .query({ query: 'Zoo', limit: 5 })
      .expect(200)
      .expect({
        suggestions: [{ id: 269149, title: 'Zootopia', releaseYear: 2016 }],
      });

    expect(movieProvider.findSuggestions).toHaveBeenCalledWith('Zoo', 5);

    await request(app.getHttpServer())
      .get('/api/v1/movies/suggestions')
      .query({ query: 'Z' })
      .expect(400);
  });

  it('/api/v1/movies/:id (GET) returns 404 when the provider cannot find the movie', () => {
    movieProvider.findOne.mockResolvedValueOnce(undefined);

    return request(app.getHttpServer())
      .get('/api/v1/movies/999')
      .expect(404)
      .expect((response) => {
        expect(response.body.message).toBe('Movie not found');
      });
  });

  it('/api/v1/movies/:id (GET) rejects non-numeric IDs', () => {
    return request(app.getHttpServer())
      .get('/api/v1/movies/not-a-number')
      .expect(400);
  });

  it('does not expose movie mutation endpoints', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/movies')
      .send({})
      .expect(404);
    await request(app.getHttpServer())
      .put('/api/v1/movies')
      .send({})
      .expect(404);
    await request(app.getHttpServer()).delete('/api/v1/movies/1').expect(404);
  });
});
