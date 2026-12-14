import { HttpException, INestApplication } from '@nestjs/common';
import request from 'supertest';

import {
  createAppE2e,
  discoveryProvider,
  movieProvider,
  resetAppE2eMocks,
} from './fixtures/app-e2e';

describe('Discovery and search suggestions API (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createAppE2e();
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(resetAppE2eMocks);

  it('validates and forwards discovery pagination', async () => {
    discoveryProvider.find.mockResolvedValue({
      results: [],
      page: 2,
      totalPages: 3,
      totalResults: 42,
    });

    await request(app.getHttpServer())
      .get('/api/v1/discover/popular-movies?page=2')
      .expect(200, {
        results: [],
        page: 2,
        totalPages: 3,
        totalResults: 42,
      });

    expect(discoveryProvider.find).toHaveBeenCalledWith('popular-movies', 2);

    await request(app.getHttpServer())
      .get('/api/v1/discover/popular-movies?page=0')
      .expect(400);
  });

  it('serves validated regional streaming catalogs and mixed provider results', async () => {
    discoveryProvider.findStreamingProviders.mockResolvedValue([
      { id: 88, name: 'Netflix' },
    ]);
    discoveryProvider.findStreaming.mockResolvedValue({
      results: [
        { id: 1, mediaType: 'movie', title: 'Movie' },
        { id: 2, mediaType: 'tv', title: 'Series' },
      ],
      page: 2,
      totalPages: 3,
      totalResults: 42,
    });

    await request(app.getHttpServer())
      .get('/api/v1/discover/providers?region=HU')
      .expect(200, [{ id: 88, name: 'Netflix' }]);
    await request(app.getHttpServer())
      .get('/api/v1/discover/streaming/88?region=HU&page=2')
      .expect(200);

    expect(discoveryProvider.findStreaming).toHaveBeenCalledWith(88, 'HU', 2);

    await request(app.getHttpServer())
      .get('/api/v1/discover/providers?region=hu')
      .expect(400);
    await request(app.getHttpServer())
      .get('/api/v1/discover/streaming/0?region=HU')
      .expect(400);
  });

  it('returns a successful empty autocomplete group alongside an unavailable group', async () => {
    movieProvider.findSuggestions.mockResolvedValueOnce({ suggestions: [] });
    movieProvider.findPeople.mockRejectedValueOnce(
      new HttpException('Safe failure', 502),
    );

    await request(app.getHttpServer())
      .get('/api/v1/search/suggestions?query=Query')
      .expect(200)
      .expect({
        suggestions: [],
        groups: {
          movie: { status: 'available' },
          person: { status: 'unavailable' },
        },
      });
  });

  it('returns unified suggestions without changing movie-only consumers', async () => {
    movieProvider.findPeople.mockResolvedValueOnce({
      people: [{ id: 5, name: 'Person' }],
      page: 1,
      totalPages: 1,
      totalResults: 1,
    });
    movieProvider.findSuggestions.mockResolvedValue({
      suggestions: [{ id: 5, title: 'Movie' }],
    });

    await request(app.getHttpServer())
      .get('/api/v1/search/suggestions?query=Query&limit=2')
      .expect(200)
      .expect({
        groups: {
          movie: { status: 'available' },
          person: { status: 'available' },
        },
        suggestions: [
          { mediaType: 'movie', id: 5, title: 'Movie' },
          { mediaType: 'person', id: 5, name: 'Person' },
        ],
      });

    expect(movieProvider.findPeople).toHaveBeenCalledWith('Query', 1);

    await request(app.getHttpServer())
      .get('/api/v1/movies/suggestions?query=Query')
      .expect(200)
      .expect({ suggestions: [{ id: 5, title: 'Movie' }] });
  });
});
