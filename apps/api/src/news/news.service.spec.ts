import type { NewsArticle } from '@movie-explorer/contracts';

import { NewsFeedClient } from './news-feed.client';
import { NewsService } from './news.service';
import { newsSources } from './news-sources';

function article(id: string, language: 'en-US' | 'hu-HU'): NewsArticle {
  return {
    id,
    title: id,
    summary: null,
    url: `https://${id}.example/story`,
    imageUrl: null,
    sourceId: language === 'en-US' ? 'variety' : 'mafab',
    sourceName: language === 'en-US' ? 'Variety' : 'Mafab',
    publishedAt: '2026-01-01T00:00:00.000Z',
    language,
    mediaTypes: id.endsWith('-tv') ? ['tv'] : [],
  };
}

function setup() {
  const retrieve = jest.fn<
    Promise<NewsArticle[]>,
    [(typeof newsSources)[number]]
  >();
  const service = new NewsService({ retrieve } as unknown as NewsFeedClient);

  return { service, retrieve };
}

test('isolates languages and paginates deterministically', async () => {
  const { service, retrieve } = setup();
  retrieve.mockImplementation(async (source) => [
    article(source.id, source.language),
  ]);

  const first = await service.find('en-US', 1, 2);
  const second = await service.find('en-US', 2, 2);
  const hungarian = await service.find('hu-HU', 1, 10);

  expect(first).toMatchObject({
    page: 1,
    limit: 2,
    hasMore: true,
    status: 'available',
  });
  expect(second.articles).toHaveLength(2);
  expect(hungarian.articles.every(({ language }) => language === 'hu-HU')).toBe(
    true,
  );
  expect(retrieve).toHaveBeenCalledTimes(18);
});

test('returns available articles when a source fails and labels the response partial', async () => {
  const { service, retrieve } = setup();
  retrieve.mockImplementation(async (source) => {
    if (source.id === 'variety') {
      throw new Error('source unavailable');
    }

    return [article(source.id, source.language)];
  });

  const response = await service.find('en-US', 1, 20);

  expect(response.status).toBe('partial');
  expect(response.articles).toHaveLength(6);
});

test('returns a safe upstream error when every configured source fails', async () => {
  const { service, retrieve } = setup();
  retrieve.mockRejectedValue(new Error('private upstream response body'));

  await expect(service.find('en-US', 1, 20)).rejects.toMatchObject({
    status: 502,
    message: 'News sources are temporarily unavailable',
  });
  expect(retrieve).toHaveBeenCalledTimes(7);
});

test('merges duplicate feed classifications and applies image eligibility before pagination', async () => {
  const { service, retrieve } = setup();
  const shared = {
    ...article('shared', 'en-US'),
    url: 'https://variety.com/shared',
    mediaTypes: ['movie'] as ('movie' | 'tv')[],
  };
  const tvCopy = {
    ...shared,
    sourceId: 'variety-tv',
    mediaTypes: ['tv'] as ('movie' | 'tv')[],
  };
  const image = {
    ...article('image', 'en-US'),
    url: 'https://collider.com/image',
    imageUrl: 'https://colliderimages.com/image.jpg',
    mediaTypes: ['tv'] as ('movie' | 'tv')[],
  };

  retrieve.mockImplementation(async (source) => {
    if (source.id === 'variety')
      return [shared, { ...article('text', 'en-US') }];
    if (source.id === 'variety-tv') return [tvCopy];
    if (source.id === 'collider') return [image];

    return [];
  });

  const merged = await service.find('en-US', 1, 20);
  expect(retrieve).toHaveBeenCalledTimes(7);

  retrieve.mockClear();
  const imageOnly = await service.find('en-US', 1, 1, true);

  expect(
    merged.articles.find(({ url }) => url === shared.url)?.mediaTypes,
  ).toEqual(['movie', 'tv']);
  expect(imageOnly.articles).toEqual([image]);
  expect(retrieve).toHaveBeenCalledTimes(7);
});

test('spreads recent articles across publishers before filling the page', async () => {
  const { service, retrieve } = setup();
  retrieve.mockImplementation(async (source) => {
    const count = source.name === 'Variety' ? 6 : 4;

    return Array.from({ length: count }, (_, index) => ({
      ...article(`${source.id}-${index}`, source.language),
      url: `https://${source.id}.example/${index}`,
      imageUrl: `https://${source.id}.example/${index}.jpg`,
      sourceId: source.id,
      sourceName: source.name,
      publishedAt: new Date(Date.UTC(2026, 11, 30, 12, -index)).toISOString(),
    }));
  });

  for (const imageOnly of [false, true]) {
    const response = await service.find('en-US', 1, 12, imageOnly);
    const counts = response.articles.reduce<Record<string, number>>(
      (publishers, current) => {
        publishers[current.sourceName] =
          (publishers[current.sourceName] ?? 0) + 1;

        return publishers;
      },
      {},
    );

    expect(response.articles).toHaveLength(12);
    expect(counts).toEqual({
      Collider: 3,
      Deadline: 3,
      'The Hollywood Reporter': 3,
      Variety: 3,
    });
  }
});
