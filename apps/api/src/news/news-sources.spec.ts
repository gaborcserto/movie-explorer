import { newsSources } from './news-sources';

test('configures distinct HTTPS sources for the supported application languages', () => {
  expect(
    newsSources.filter(({ language }) => language === 'en-US'),
  ).toHaveLength(7);
  expect(
    newsSources.filter(({ language }) => language === 'hu-HU'),
  ).toHaveLength(4);
  expect(new Set(newsSources.map(({ id }) => id)).size).toBe(
    newsSources.length,
  );
  expect(
    newsSources.every(({ feedUrl }) => new URL(feedUrl).protocol === 'https:'),
  ).toBe(true);
  expect(
    new Set(
      newsSources
        .filter(({ language }) => language === 'en-US')
        .map(({ name }) => name),
    ).size,
  ).toBe(4);
  expect(
    new Set(
      newsSources
        .filter(({ language }) => language === 'hu-HU')
        .map(({ name }) => name),
    ).size,
  ).toBe(4);
  expect(newsSources.map(({ feedUrl }) => feedUrl)).toContain(
    'https://variety.com/v/film/feed/',
  );
  expect(newsSources.map(({ feedUrl }) => feedUrl)).toContain(
    'https://variety.com/v/tv/feed/',
  );
  expect(
    newsSources.some(({ feedUrl }) => feedUrl === 'https://deadline.com/feed/'),
  ).toBe(false);
  expect(newsSources.map(({ feedUrl }) => feedUrl)).toContain(
    'https://hu.ign.com/feed.xml',
  );
});
