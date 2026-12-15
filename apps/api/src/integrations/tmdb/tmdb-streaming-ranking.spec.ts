import type { SearchResult } from '@movie-explorer/contracts';

import { rankStreaming } from './tmdb-streaming-ranking';
import type { StreamingContext } from './tmdb-streaming-ranking';

const now = Date.parse('2026-11-08');

const movie = (
  id: number,
  popularity = 100,
  releaseDate = '2026-01-01',
): SearchResult => ({
  mediaType: 'movie',
  id,
  title: String(id),
  popularity,
  releaseDate,
});

const tv = (
  id: number,
  firstAirDate = '2005-01-01',
  popularity = 100,
): SearchResult => ({
  mediaType: 'tv',
  id,
  title: String(id),
  popularity,
  firstAirDate,
});

const context = (
  overrides: Partial<StreamingContext> = {},
): StreamingContext => ({
  now,
  onTheAir: new Set(),
  recentEpisodes: new Set(),
  trendingRank: new Map(),
  signals: new Map(),
  trendingSlots: 20,
  ...overrides,
});

// Enough audience evidence for airing or recent-episode credit to apply.
const audience = (...ids: number[]) =>
  new Map(ids.map((id) => [`tv:${id}`, { voteCount: 1000 }]));

const identities = (items: SearchResult[]) =>
  items.map((item) => `${item.mediaType}:${item.id}`);

describe('bounded streaming ranking', () => {
  it('balances popularity and release recency instead of selecting obscure new titles', () => {
    expect(
      rankStreaming(
        [movie(1, 100, '1971-01-01'), movie(2), movie(3, 0.01)],
        context(),
      ).map((item) => item.id),
    ).toEqual([2, 1, 3]);
  });

  it('ranks a series airing now above an equally popular series that is only historical', () => {
    const items = [tv(1, '2005-01-01', 300), tv(2, '1999-01-01', 300)];

    expect(
      rankStreaming(
        items,
        context({ onTheAir: new Set(['tv:2']), signals: audience(1, 2) }),
      ).map((item) => item.id),
    ).toEqual([2, 1]);
  });

  it('gives no current-activity credit to an airing series whose vote count is unknown', () => {
    const items = [tv(1, '2005-01-01', 300), tv(2, '2005-01-01', 300)];

    expect(
      rankStreaming(
        items,
        context({ onTheAir: new Set(['tv:2']), signals: audience(1) }),
      ).map((item) => item.id),
    ).toEqual([1, 2]);
  });

  it('gives a recent-episode series partial currentness, below one that is airing now', () => {
    const items = [tv(1, '2005-01-01', 300), tv(2, '2005-01-01', 300)];

    expect(
      rankStreaming(
        items,
        context({
          onTheAir: new Set(['tv:2']),
          recentEpisodes: new Set(['tv:1']),
          signals: audience(1, 2),
        }),
      ).map((item) => item.id),
    ).toEqual([2, 1]);
  });

  it('gives a newly premiered series no boost from its first-air date alone', () => {
    // Equal popularity and no current signal: the tie falls to ID, not to the premiere date.
    const newlyPremiered = tv(2, '2026-10-01', 300);
    const longRunning = tv(1, '1990-01-01', 300);

    expect(
      rankStreaming([newlyPremiered, longRunning], context()).map(
        (item) => item.id,
      ),
    ).toEqual([1, 2]);
  });

  it('lets a trending position add current interest without a fixed quota', () => {
    const items = [tv(1, '2005-01-01', 300), tv(2, '2005-01-01', 300)];

    expect(
      rankStreaming(
        items,
        context({ trendingRank: new Map([['tv:2', 0]]) }),
      ).map((item) => item.id),
    ).toEqual([2, 1]);
  });

  it('gives a high rating from very few votes less credit than the same rating with many votes', () => {
    const items = [movie(1, 100, '2026-01-01'), movie(2, 100, '2026-01-01')];
    const signals = new Map([
      ['movie:1', { rating: 9.5, voteCount: 3 }],
      ['movie:2', { rating: 7.5, voteCount: 5000 }],
    ]);

    expect(
      rankStreaming(items, context({ signals })).map((item) => item.id),
    ).toEqual([2, 1]);
  });

  it('treats missing ranking metadata as no credit and keeps the ordering deterministic', () => {
    const items = [movie(2), movie(1)];

    expect(identities(rankStreaming(items, context()))).toEqual([
      'movie:1',
      'movie:2',
    ]);
    expect(rankStreaming(items, context())).toEqual(
      rankStreaming([...items].reverse(), context()),
    );
  });

  it('deduplicates composite identities and breaks ties independently of incoming order', () => {
    const entries = [movie(2), movie(1), movie(1), tv(1, '2026-01-01')];

    expect(identities(rankStreaming(entries, context()))).toEqual([
      'movie:1',
      'movie:2',
      'tv:1',
    ]);
    expect(rankStreaming(entries, context())).toEqual(
      rankStreaming([...entries].reverse(), context()),
    );
  });

  it('keeps Movies and Series in the same mix when Series popularity is several times higher', () => {
    const series = [400, 380, 360, 340, 320].map((popularity, index) =>
      tv(100 + index, '2026-06-01', popularity),
    );
    const movies = [40, 36, 32, 28, 24].map((popularity, index) =>
      movie(200 + index, popularity, '2026-11-07'),
    );
    // Every Series is airing now, so only the popularity scale differs between the types.
    const onTheAir = new Set(series.map((item) => `tv:${item.id}`));
    const firstFive = rankStreaming(
      [...series, ...movies],
      context({
        onTheAir,
        signals: audience(...series.map((item) => item.id)),
      }),
    )
      .slice(0, 5)
      .map((item) => item.mediaType);
    const movieCount = firstFive.filter((type) => type === 'movie').length;

    expect(movieCount).toBeGreaterThanOrEqual(2);
    expect(movieCount).toBeLessThanOrEqual(3);
  });

  it('does not promote weak titles just to fill the media-type balance', () => {
    const strongSeries = [1, 2, 3].map((id) => tv(id, '2026-06-01', 400 - id));
    const weakMovies = [1, 2, 3].map((id) => movie(id, 0.5, '1990-01-01'));
    const firstThree = rankStreaming(
      [...weakMovies, ...strongSeries],
      context({
        onTheAir: new Set(['tv:1', 'tv:2', 'tv:3']),
        signals: audience(1, 2, 3),
      }),
    )
      .slice(0, 3)
      .map((item) => item.mediaType);

    expect(firstThree).toEqual(['tv', 'tv', 'tv']);
  });

  it('keeps each media type in its own ranked order after merging', () => {
    const merged = rankStreaming(
      [
        movie(1, 90),
        movie(2, 40),
        tv(3, '2026-06-01', 300),
        tv(4, '2026-06-01', 120),
      ],
      context(),
    );

    expect(
      merged
        .filter((item) => item.mediaType === 'movie')
        .map((item) => item.id),
    ).toEqual([1, 2]);
    expect(
      merged.filter((item) => item.mediaType === 'tv').map((item) => item.id),
    ).toEqual([3, 4]);
  });
});
