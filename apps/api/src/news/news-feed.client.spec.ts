import { NewsFeedClient } from './news-feed.client';
import { newsSources } from './news-sources';

const source = newsSources.find(({ id }) => id === 'variety');

if (!source) {
  throw new Error('Variety source fixture is missing');
}

afterEach(() => {
  jest.restoreAllMocks();
});

test('follows a same-host HTTPS redirect and parses the feed', async () => {
  const fetchMock = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(
      new Response(null, { status: 301, headers: { location: '/latest.xml' } }),
    )
    .mockResolvedValueOnce(
      new Response(
        '<rss version="2.0"><channel><item><title>Latest</title><link>https://variety.com/latest</link></item></channel></rss>',
        { headers: { 'content-type': 'application/rss+xml' } },
      ),
    );

  await expect(new NewsFeedClient().retrieve(source)).resolves.toMatchObject([
    { title: 'Latest', url: 'https://variety.com/latest' },
  ]);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ redirect: 'manual' });
});

test('rejects redirects outside the configured feed host', async () => {
  const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(null, {
      status: 302,
      headers: { location: 'https://127.0.0.1/private' },
    }),
  );

  await expect(new NewsFeedClient().retrieve(source)).rejects.toThrow(
    'Redirect destination rejected',
  );
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test('rejects non-XML and oversized upstream responses', async () => {
  jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(
      new Response('not xml', { headers: { 'content-type': 'text/html' } }),
    );
  await expect(new NewsFeedClient().retrieve(source)).rejects.toThrow();

  jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
    new Response('rss', {
      headers: {
        'content-type': 'application/rss+xml',
        'content-length': String(1024 * 1024 + 1),
      },
    }),
  );
  await expect(new NewsFeedClient().retrieve(source)).rejects.toThrow();
});
