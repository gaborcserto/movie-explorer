import { parseNewsFeed } from './news-feed.parser';
import { newsSources } from './news-sources';

const source = newsSources.find(({ id }) => id === 'variety');

if (!source) {
  throw new Error('Variety source fixture is missing');
}

function feed(items: string): Uint8Array {
  return new TextEncoder().encode(
    `<rss version="2.0"><channel>${items}</channel></rss>`,
  );
}

test('normalizes and orders RSS articles, strips markup, extracts safe images, and deduplicates URLs', () => {
  const articles = parseNewsFeed(
    feed(
      '<item><title>Older</title><link>https://variety.com/older</link><pubDate>Mon, 01 Jan 2024 10:00:00 GMT</pubDate></item>' +
        '<item><title><![CDATA[New &amp; Now]]></title><link>https://variety.com/new</link><guid>new-guid</guid><pubDate>Tue, 02 Jan 2024 10:00:00 GMT</pubDate><description><![CDATA[<p>A <strong>short</strong> summary<script>unsafe()</script></p>]]></description><enclosure url="https://variety.com/new.jpg" type="image/jpeg"/></item>' +
        '<item><title>Duplicate</title><link>https://variety.com/new</link></item>',
    ),
    source,
  );

  expect(articles).toHaveLength(2);
  expect(articles[0]).toMatchObject({
    title: 'New & Now',
    summary: 'A short summary',
    imageUrl: 'https://variety.com/new.jpg',
    publishedAt: '2024-01-02T10:00:00.000Z',
    language: 'en-US',
  });
  expect(articles[1]?.publishedAt).toBe('2024-01-01T10:00:00.000Z');
});

test('supports Atom entries and leaves absent metadata null', () => {
  const atom = new TextEncoder().encode(
    '<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Atom story</title><id>urn:story:1</id><link href="https://variety.com/atom"/><summary>Brief</summary></entry></feed>',
  );

  expect(parseNewsFeed(atom, source)[0]).toMatchObject({
    title: 'Atom story',
    summary: 'Brief',
    url: 'https://variety.com/atom',
    imageUrl: null,
    publishedAt: null,
  });
});

test('preserves an optional publisher placeholder separately from article images', () => {
  const configuredSource = {
    ...source,
    publisherPlaceholderUrl: 'https://variety.com/brand-mark.svg',
  };
  const articles = parseNewsFeed(
    feed(
      '<item><title>Text only story</title><link>https://variety.com/text-only</link></item>',
    ),
    configuredSource,
  );

  expect(articles[0]).toMatchObject({
    imageUrl: null,
    publisherPlaceholderUrl: 'https://variety.com/brand-mark.svg',
  });
});

test('extracts movie and TV categories and drops unrelated mixed-feed items', () => {
  const collider = newsSources.find(({ id }) => id === 'collider');

  if (!collider) {
    throw new Error('Collider source fixture is missing');
  }

  const articles = parseNewsFeed(
    feed(
      '<item><title>Movie news</title><link>https://collider.com/movie/1</link><category>Movie News</category></item>' +
        '<item><title>TV news</title><link>https://collider.com/story/2</link><category>TV News</category></item>' +
        '<item><title>Shared coverage</title><link>https://collider.com/story/3</link><category>Movie News</category><category>TV News</category></item>' +
        '<item><title>Game news</title><link>https://collider.com/story/4</link><category>Gaming News</category></item>' +
        '<item><title>Uncategorized</title><link>https://collider.com/story/5</link></item>',
    ),
    collider,
  );

  expect(
    articles.map(({ title, mediaTypes }) => ({ title, mediaTypes })),
  ).toEqual([
    { title: 'Movie news', mediaTypes: ['movie'] },
    { title: 'TV news', mediaTypes: ['tv'] },
    { title: 'Shared coverage', mediaTypes: ['movie', 'tv'] },
  ]);
});

test('removes duplicated leading titles and truncates summaries at a word boundary', () => {
  const summary = `${'A long summary word '.repeat(30)}`;
  const articles = parseNewsFeed(
    feed(
      `<item><title>Film title</title><link>https://variety.com/title</link><description><![CDATA[<p>Film title — A short description.</p><script>hidden</script><iframe>media</iframe>]]></description></item>` +
        `<item><title>Long</title><link>https://variety.com/long</link><description>${summary}</description></item>`,
    ),
    source,
  );

  expect(articles[0]?.summary).toBe('A short description.');
  expect(articles[1]?.summary?.length).toBeLessThanOrEqual(280);
  expect(articles[1]?.summary).toMatch(/…$/u);
});

test('normalizes known tracking parameters and ignores non-image enclosures', () => {
  const articles = parseNewsFeed(
    feed(
      '<item><title>Tracked</title><link>https://variety.com/story?utm_source=newsletter&amp;id=5#top</link><enclosure url="https://variety.com/trailer.mp4" type="video/mp4"/></item>',
    ),
    source,
  );

  expect(articles[0]).toMatchObject({
    url: 'https://variety.com/story?id=5',
    imageUrl: null,
  });
});

test.each([
  ['malformed XML', '<rss><channel>'],
  [
    'external entity declarations',
    '<!DOCTYPE rss [<!ENTITY x SYSTEM "file:///etc/passwd">]><rss/>',
  ],
  ['unsupported roots', '<html><body>not a feed</body></html>'],
])('rejects %s', (_label, xml) => {
  expect(() => parseNewsFeed(new TextEncoder().encode(xml), source)).toThrow();
});

test('drops unsafe article URLs and image URLs without fabricating metadata', () => {
  const articles = parseNewsFeed(
    feed(
      '<item><title>Unsafe</title><link>javascript:alert(1)</link></item>' +
        '<item><title>Safe article</title><link>https://variety.com/safe</link><description>Summary</description><enclosure url="http://variety.com/image.jpg"/></item>',
    ),
    source,
  );

  expect(articles).toHaveLength(1);
  expect(articles[0]).toMatchObject({
    title: 'Safe article',
    summary: 'Summary',
    imageUrl: null,
    publishedAt: null,
  });
});

test('rejects empty and oversized feed bodies', () => {
  expect(() => parseNewsFeed(new Uint8Array(), source)).toThrow();
  expect(() =>
    parseNewsFeed(new Uint8Array(1024 * 1024 + 1), source),
  ).toThrow();
});
