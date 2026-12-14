import { ok } from 'node:assert/strict';
import { BadGatewayException, INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import request from 'supertest';

import { createApiDocument } from '../src/api-document';
import {
  createAppE2e,
  movieProvider,
  movies,
  resetAppE2eMocks,
} from './fixtures/app-e2e';

describe('Persons API (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createAppE2e();
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(resetAppE2eMocks);

  it('serves localized filmography recovery without loading a profile', async () => {
    movieProvider.findFilmography.mockResolvedValueOnce({ filmography: [] });

    await request(app.getHttpServer())
      .get('/api/v1/persons/42/filmography')
      .expect(200)
      .expect({ filmography: [] });

    expect(movieProvider.findFilmography).toHaveBeenCalledWith(42);
    expect(movieProvider.findPerson).not.toHaveBeenCalled();

    await request(app.getHttpServer())
      .get('/api/v1/persons/0/filmography')
      .expect(400);
  });

  it.each(['', '?query=%20%20', '?page=2'])(
    'browses popular persons without a name (%s)',
    async (suffix) => {
      const page = suffix === '?page=2' ? 2 : 1;
      const result = {
        people: [{ id: 7, name: 'Popular person' }],
        page,
        totalPages: 2,
        totalResults: 30,
      };
      movieProvider.findPeople.mockResolvedValueOnce(result);
      await request(app.getHttpServer())
        .get('/api/v1/persons' + suffix)
        .expect(200)
        .expect(result);

      expect(movieProvider.findPeople).toHaveBeenCalledWith('', page);

      const document = createApiDocument(app);

      ok(document.components);
      ok(document.components.schemas);
      expect(document.components.schemas.PersonListResponseDto).toBeDefined();
    },
  );

  it('searches person pages and validates query/page/limit bounds', async () => {
    const result = {
      people: [{ id: 7, name: 'Person' }],
      page: 2,
      totalPages: 2,
      totalResults: 21,
    };
    movieProvider.findPeople.mockResolvedValueOnce(result);

    await request(app.getHttpServer())
      .get('/api/v1/persons?query=Person&page=2')
      .expect(200)
      .expect(result);

    expect(movieProvider.findPeople).toHaveBeenCalledWith('Person', 2);

    for (const query of [
      'query=' + 'x'.repeat(101),
      'query=Person&page=0',
      'query=Person&page=501',
      'query=Person&page=1.5',
    ]) {
      await request(app.getHttpServer())
        .get('/api/v1/persons?' + query)
        .expect(400);
    }

    for (const query of [
      'query=x',
      'query=Query&limit=0',
      'query=Query&limit=11',
    ]) {
      await request(app.getHttpServer())
        .get('/api/v1/search/suggestions?' + query)
        .expect(400);
    }
  });

  it('returns a person and normalized filmography from the provider', async () => {
    const person = {
      id: 1,
      name: 'Person',
      birthday: '1970-01-02',
      filmography: [
        {
          ...movies[0],
          actingCredits: ['Hero'],
          crewCredits: [{ department: 'Directing', job: 'Director' }],
        },
      ],
    };
    movieProvider.findPerson.mockResolvedValueOnce(person);
    await request(app.getHttpServer())
      .get('/api/v1/persons/1')
      .expect(200)
      .expect(person);

    expect(movieProvider.findPerson).toHaveBeenCalledWith(1);
  });

  it.each(['0', '-1', '1.5', 'abc', '1e3', '0x10', '9007199254740992'])(
    'rejects invalid person ID %s before provider lookup',
    async (id) => {
      await request(app.getHttpServer())
        .get(`/api/v1/persons/${id}`)
        .expect(400);

      expect(movieProvider.findPerson).not.toHaveBeenCalled();
    },
  );

  it('returns 404 for missing persons', async () => {
    movieProvider.findPerson.mockResolvedValueOnce(undefined);
    await request(app.getHttpServer())
      .get('/api/v1/persons/999')
      .expect(404)
      .expect((response) => {
        expect(response.body.message).toBe('Person not found');
      });
  });

  it('returns a sanitized 502 provider failure', async () => {
    movieProvider.findPerson.mockRejectedValueOnce(
      new BadGatewayException('Movie provider request failed'),
    );
    await request(app.getHttpServer())
      .get('/api/v1/persons/1')
      .expect(502)
      .expect((response) => {
        expect(response.body).toEqual({
          statusCode: 502,
          error: 'Bad Gateway',
          message: 'Movie provider request failed',
        });
      });
  });

  it('documents person validation, response statuses, and explicit nested person and movie schemas', () => {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().setTitle('Test API').setVersion('1').build(),
    );
    const operation = document.paths['/api/v1/persons/{id}'].get;

    ok(operation);
    expect(Object.keys(operation.responses)).toEqual([
      '200',
      '400',
      '404',
      '429',
      '502',
      '504',
    ]);

    expect(operation.parameters).toContainEqual(
      expect.objectContaining({
        name: 'id',
        required: true,
        schema: {
          type: 'integer',
          minimum: 1,
          maximum: Number.MAX_SAFE_INTEGER,
        },
      }),
    );
    ok(document.components);

    const schemas = document.components.schemas;

    ok(schemas);
    expect(schemas.PersonDetailsDto).toMatchObject({
      required: ['id', 'name', 'filmography'],
      properties: {
        filmography: {
          type: 'array',
          items: { $ref: '#/components/schemas/PersonFilmographyEntryDto' },
        },
        birthday: { type: 'string', format: 'date' },
      },
    });

    expect(schemas.PersonFilmographyEntryDto).toMatchObject({
      properties: {
        actingCredits: { type: 'array', items: { type: 'string' } },
        crewCredits: {
          type: 'array',
          items: { $ref: '#/components/schemas/PersonCrewCreditDto' },
        },
      },
    });

    expect(schemas.PersonCrewCreditDto).toMatchObject({
      properties: { department: { type: 'string' }, job: { type: 'string' } },
    });

    expect(schemas.MovieDetails).toMatchObject({
      properties: {
        originalTitle: { type: 'string' },
        status: { type: 'string' },
        originalLanguage: { type: 'string' },
        budget: { type: 'number', minimum: 0 },
        revenue: { type: 'number', minimum: 0 },
        castMembers: {
          type: 'array',
          items: { $ref: '#/components/schemas/MovieCastMemberDto' },
        },
        directors: {
          type: 'array',
          items: { $ref: '#/components/schemas/MovieDirectorDto' },
        },
      },
    });

    expect(schemas.MovieCastMemberDto).toMatchObject({
      properties: {
        id: { type: 'integer' },
        name: { type: 'string' },
        character: { type: 'string' },
        profileSrcSet: { type: 'string' },
      },
    });

    expect(schemas.MovieDirectorDto).toMatchObject({
      properties: {
        id: { type: 'integer' },
        name: { type: 'string' },
        profileUrl: { type: 'string' },
      },
    });
  });
});
