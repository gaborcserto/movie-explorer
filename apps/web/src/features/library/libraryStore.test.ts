import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';

const movie = {
  mediaType: 'movie' as const,
  id: 42,
  title: 'Example Movie',
  posterUrl: '/movie.jpg',
  releaseDate: '2024-03-10',
};

const series = {
  mediaType: 'tv' as const,
  id: 42,
  title: 'Example Series',
  posterUrl: '/series.jpg',
  firstAirDate: '2020-01-02',
};

async function loadStore() {
  vi.resetModules();

  return import('./libraryStore');
}

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('Personal Library store', () => {
  it('starts empty and exposes stable collection selectors', async () => {
    const store = await loadStore();
    const state = store.useLibraryStore.getState();
    const selectFavorites = store.selectLibraryCollection('favorites');

    expect(state.items).toEqual({});
    expect(selectFavorites(state)).toEqual([]);
    expect(store.selectLibraryCollection('favorites')).toBe(selectFavorites);
  });

  it('adds, removes and toggles collection membership independently', async () => {
    const { useLibraryStore } = await loadStore();

    const key = 'movie:42';

    expect(useLibraryStore.getState().add(movie, 'favorites')).toBe(true);
    expect(useLibraryStore.getState().has(key, 'favorites')).toBe(true);
    expect(useLibraryStore.getState().has(key, 'watched')).toBe(false);

    expect(useLibraryStore.getState().toggle(movie, 'watched')).toBe(true);
    expect(useLibraryStore.getState().has(key, 'watched')).toBe(true);
    expect(useLibraryStore.getState().has(key, 'favorites')).toBe(true);
    expect(useLibraryStore.getState().toggle(movie, 'watched')).toBe(true);
    expect(useLibraryStore.getState().has(key, 'watched')).toBe(false);
    expect(useLibraryStore.getState().remove(key, 'favorites')).toBe(true);
    expect(useLibraryStore.getState().has(key, 'favorites')).toBe(false);
    expect(useLibraryStore.getState().add(movie, 'watched')).toBe(true);
    expect(useLibraryStore.getState().has(key, 'favorites')).toBe(false);
  });

  it('removes the record after the final collection is cleared', async () => {
    const { useLibraryStore } = await loadStore();

    useLibraryStore.getState().add(movie, 'favorites');

    expect(useLibraryStore.getState().remove('movie:42', 'favorites')).toBe(
      true
    );
    expect(useLibraryStore.getState().items).toEqual({});
  });

  it('keeps movie and TV records with the same TMDB ID separate', async () => {
    const { useLibraryStore } = await loadStore();

    useLibraryStore.getState().add(movie, 'watched');
    useLibraryStore.getState().add(series, 'favorites');

    expect(Object.keys(useLibraryStore.getState().items)).toEqual([
      'movie:42',
      'tv:42',
    ]);
    expect(useLibraryStore.getState().has('movie:42', 'favorites')).toBe(false);
    expect(useLibraryStore.getState().has('tv:42', 'favorites')).toBe(true);
  });

  it('rejects invalid identities and collection names without changing state', async () => {
    const { useLibraryStore } = await loadStore();

    const invalidMedia = { ...movie, id: 0 } as unknown as typeof movie;

    const invalidCollection = 'queue' as 'favorites';

    expect(useLibraryStore.getState().add(invalidMedia, 'favorites')).toBe(
      false
    );
    expect(useLibraryStore.getState().add(movie, invalidCollection)).toBe(
      false
    );
    expect(
      useLibraryStore.getState().remove('movie:42', invalidCollection)
    ).toBe(false);
    expect(useLibraryStore.getState().remove('movie:042', 'favorites')).toBe(
      false
    );
    expect(useLibraryStore.getState().has('__proto__', 'favorites')).toBe(
      false
    );
    expect(useLibraryStore.getState().items).toEqual({});
  });

  it('notifies subscribers and selectors track only their requested membership', async () => {
    const { useLibraryStore, selectLibraryMembership } = await loadStore();

    const notifications = vi.fn();
    const unsubscribe = useLibraryStore.subscribe(notifications);

    const selectMovieFavorite = selectLibraryMembership(
      'movie:42',
      'favorites'
    );

    useLibraryStore.getState().add(movie, 'watched');

    expect(notifications).toHaveBeenCalledTimes(1);
    expect(selectMovieFavorite(useLibraryStore.getState())).toBe(false);

    useLibraryStore.getState().add(movie, 'favorites');

    expect(selectMovieFavorite(useLibraryStore.getState())).toBe(true);

    unsubscribe();
  });
});

describe('Personal Library persistence', () => {
  it('retains v2 data when its backup fails while Watchlist remains usable in memory', async () => {
    const key = 'movie-explorer.personal-library';
    const original = JSON.stringify({
      version: 2,
      state: {
        items: {
          'movie:42': {
            ...movie,
            collections: { favorites: true, watched: true },
          },
        },
      },
    });
    localStorage.setItem(key, original);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    const { useLibraryStore } = await loadStore();
    useLibraryStore.getState().add(movie, 'watchlist');

    expect(useLibraryStore.getState().items['movie:42'].collections).toEqual({
      favorites: true,
      watched: true,
      watchlist: true,
    });
    expect(localStorage.getItem(key)).toBe(original);
    expect(useLibraryStore.getState().persistenceWarning).toMatch(
      /original data is preserved/i
    );
  });

  it('ignores invalid v3 flags and missing fields while retaining valid Watchlist entries', async () => {
    localStorage.setItem(
      'movie-explorer.personal-library',
      JSON.stringify({
        version: 3,
        state: {
          items: {
            'movie:42': {
              ...movie,
              collections: {
                favorites: false,
                watched: false,
                watchlist: true,
              },
            },
            'tv:42': {
              ...series,
              collections: { favorites: false, watched: false },
            },
            'movie:43': {
              ...movie,
              id: 43,
              collections: {
                favorites: false,
                watched: false,
                watchlist: 'true',
              },
            },
          },
        },
      })
    );
    const { useLibraryStore } = await loadStore();

    expect(Object.keys(useLibraryStore.getState().items)).toEqual(['movie:42']);
    expect(useLibraryStore.getState().has('movie:42', 'watchlist')).toBe(true);
  });

  it('migrates v2 without changing Favorites or Watched and starts Watchlist empty', async () => {
    const key = 'movie-explorer.personal-library';
    const original = JSON.stringify({
      version: 2,
      state: {
        items: {
          'movie:42': {
            ...movie,
            collections: { favorites: true, watched: true },
          },
        },
      },
    });
    localStorage.setItem(key, original);
    const { useLibraryStore } = await loadStore();

    expect(useLibraryStore.getState().items['movie:42'].collections).toEqual({
      favorites: true,
      watched: true,
      watchlist: false,
    });
    expect(localStorage.getItem(`${key}.v2-backup`)).toBe(original);
    expect(JSON.parse(localStorage.getItem(key) ?? '{}').version).toBe(3);
  });

  it('persists independent Watchlist entries, deduplicates identities and removes only the requested membership', async () => {
    const first = await loadStore();
    first.useLibraryStore.getState().add(movie, 'watchlist');
    first.useLibraryStore.getState().add(movie, 'watchlist');
    first.useLibraryStore.getState().add(series, 'watchlist');
    first.useLibraryStore.getState().add(movie, 'favorites');
    first.useLibraryStore.getState().toggle(movie, 'watched');
    const second = await loadStore();

    expect(Object.keys(second.useLibraryStore.getState().items)).toEqual([
      'movie:42',
      'tv:42',
    ]);
    expect(
      second.useLibraryStore.getState().items['movie:42'].collections
    ).toEqual({ favorites: true, watched: true, watchlist: true });
    expect(
      second.useLibraryStore.getState().items['tv:42'].collections
    ).toEqual({ favorites: false, watched: false, watchlist: true });
    second.useLibraryStore.getState().remove('movie:42', 'watchlist');
    second.useLibraryStore.getState().remove('tv:42', 'watchlist');
    const third = await loadStore();

    expect(
      third.useLibraryStore.getState().items['movie:42'].collections
    ).toEqual({ favorites: true, watched: true, watchlist: false });
    expect(third.useLibraryStore.getState().items['tv:42']).toBeUndefined();
  });

  it('restores legacy Watchlist while preserving migrated Favorites, Watched and the original payload', async () => {
    const key = 'movie-explorer.personal-library';
    const legacy = JSON.stringify({
      version: 1,
      state: {
        items: {
          'movie:42': {
            ...movie,
            collections: { watchlist: true, favorites: true, watched: true },
          },
          'tv:42': {
            ...series,
            collections: { watchlist: true, favorites: false, watched: false },
          },
          'movie:43': {
            ...movie,
            id: 43,
            collections: { watchlist: false, favorites: false, watched: true },
          },
          invalid: {
            unexpected: 'Preserve even unknown legacy data in backup',
          },
        },
      },
    });
    localStorage.setItem(key, legacy);

    const first = await loadStore();

    expect(
      first.useLibraryStore.getState().items['movie:42'].collections
    ).toEqual({ favorites: true, watched: true, watchlist: true });
    expect(first.useLibraryStore.getState().items['tv:42'].collections).toEqual(
      { favorites: true, watched: false, watchlist: true }
    );
    expect(
      first.useLibraryStore.getState().items['movie:43'].collections
    ).toEqual({ favorites: false, watched: true, watchlist: false });
    expect(Object.keys(first.useLibraryStore.getState().items)).toHaveLength(3);
    expect(localStorage.getItem(`${key}.v1-backup`)).toBe(legacy);

    const migrated = localStorage.getItem(key);

    expect(JSON.parse(migrated ?? '{}').version).toBe(3);
    expect(migrated).toContain('watchlist');

    const second = await loadStore();

    expect(second.useLibraryStore.getState().items).toEqual(
      first.useLibraryStore.getState().items
    );
    expect(localStorage.getItem(key)).toBe(migrated);
    expect(localStorage.getItem(`${key}.v1-backup`)).toBe(legacy);

    second.useLibraryStore.getState().remove('tv:42', 'favorites');
    const third = await loadStore();

    expect(third.useLibraryStore.getState().has('tv:42', 'favorites')).toBe(
      false
    );
    expect(third.useLibraryStore.getState().has('movie:42', 'watched')).toBe(
      true
    );
  });

  it('keeps the original v1 data when the migration backup cannot be written', async () => {
    const key = 'movie-explorer.personal-library';
    const original = JSON.stringify({
      version: 1,
      state: {
        items: {
          'movie:42': {
            ...movie,
            collections: { watchlist: true, favorites: false, watched: true },
          },
        },
      },
    });
    localStorage.setItem(key, original);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });

    const { useLibraryStore } = await loadStore();

    expect(useLibraryStore.getState().has('movie:42', 'favorites')).toBe(true);
    expect(useLibraryStore.getState().has('movie:42', 'watched')).toBe(true);

    useLibraryStore.getState().remove('movie:42', 'favorites');

    expect(localStorage.getItem(key)).toBe(original);
    expect(useLibraryStore.getState().persistenceWarning).toMatch(
      /original data is preserved/i
    );
  });

  it('prevents duplicate entries when the same Favorite is saved repeatedly', async () => {
    const { useLibraryStore } = await loadStore();
    useLibraryStore.getState().add(movie, 'favorites');
    useLibraryStore.getState().add(movie, 'favorites');

    expect(Object.keys(useLibraryStore.getState().items)).toEqual(['movie:42']);
  });

  it('writes only minimal state and rehydrates synchronously', async () => {
    const first = await loadStore();
    first.useLibraryStore.getState().add(movie, 'favorites');

    const raw = localStorage.getItem(first.LIBRARY_STORAGE_KEY);

    expect(raw).not.toBeNull();
    expect(raw).not.toContain('rating');
    expect(raw).not.toContain('genres');

    const second = await loadStore();

    expect(second.useLibraryStore.getState().has('movie:42', 'favorites')).toBe(
      true
    );
    expect(second.useLibraryStore.getState().items['movie:42']).toMatchObject({
      title: 'Example Movie',
      posterUrl: '/movie.jpg',
      year: 2024,
    });
  });

  it('ignores malformed JSON and reports that saved data could not be read', async () => {
    localStorage.setItem('movie-explorer.personal-library', '{broken');

    const { useLibraryStore } = await loadStore();

    expect(useLibraryStore.getState().items).toEqual({});
    expect(String(useLibraryStore.getState().persistenceWarning)).toMatch(
      /read/i
    );
  });

  it('drops invalid records while retaining valid records in a partial payload', async () => {
    localStorage.setItem(
      'movie-explorer.personal-library',
      JSON.stringify({
        state: {
          items: {
            'movie:42': {
              mediaType: 'movie',
              id: 42,
              title: 'Valid title',
              collections: {
                watchlist: true,
                watched: false,
                favorites: false,
              },
            },
            'tv:43': {
              mediaType: 'tv',
              id: 43,
              title: '',
              collections: {
                watchlist: true,
                watched: false,
                favorites: false,
              },
            },
            'movie:44': {
              mediaType: 'tv',
              id: 44,
              title: 'Wrong identity key',
              collections: {
                watchlist: true,
                watched: false,
                favorites: false,
              },
            },
          },
        },
        version: 1,
      })
    );

    const { useLibraryStore } = await loadStore();

    expect(Object.keys(useLibraryStore.getState().items)).toEqual(['movie:42']);
  });

  it('preserves an unknown future storage version and blocks writes', async () => {
    const payload = JSON.stringify({ state: { keep: true }, version: 99 });
    localStorage.setItem('movie-explorer.personal-library', payload);

    const { useLibraryStore } = await loadStore();
    useLibraryStore.getState().add(movie, 'favorites');

    expect(localStorage.getItem('movie-explorer.personal-library')).toBe(
      payload
    );
    expect(useLibraryStore.getState().has('movie:42', 'favorites')).toBe(true);
    expect(String(useLibraryStore.getState().persistenceWarning)).toMatch(
      /newer app/i
    );
  });

  it('keeps working in memory when localStorage is unavailable or writes fail', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage denied');
    });

    const unavailable = await loadStore();
    unavailable.useLibraryStore.getState().add(movie, 'favorites');

    expect(
      unavailable.useLibraryStore.getState().has('movie:42', 'favorites')
    ).toBe(true);

    vi.restoreAllMocks();

    const failingWrite = await loadStore();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota exceeded', 'QuotaExceededError');
    });
    failingWrite.useLibraryStore.getState().add(series, 'favorites');

    expect(
      failingWrite.useLibraryStore.getState().has('tv:42', 'favorites')
    ).toBe(true);
    expect(failingWrite.useLibraryStore.getState().persistenceWarning).toMatch(
      /reload/i
    );
  });
});

describe('Personal Library snapshots', () => {
  it('stores minimal movie and series metadata with optional poster and year', async () => {
    const { useLibraryStore } = await loadStore();

    const noOptionalMetadata = {
      mediaType: 'tv' as const,
      id: 77,
      title: 'No poster or year',
    };

    useLibraryStore.getState().add(noOptionalMetadata, 'favorites');

    expect(useLibraryStore.getState().items['tv:77']).toEqual({
      mediaType: 'tv',
      id: 77,
      title: 'No poster or year',
      collections: { watched: false, favorites: true, watchlist: false },
    });
  });

  it('refreshes snapshots without adding unsaved items or changing collection flags', async () => {
    const { useLibraryStore } = await loadStore();
    useLibraryStore.getState().add(movie, 'watched');
    useLibraryStore.getState().add(movie, 'favorites');

    expect(
      useLibraryStore.getState().updateSnapshot({
        ...movie,
        title: 'Fresh Movie Title',
        posterUrl: '/fresh.jpg',
        releaseDate: '2025-06-01',
      })
    ).toBe(true);
    expect(useLibraryStore.getState().items['movie:42']).toMatchObject({
      title: 'Fresh Movie Title',
      posterUrl: '/fresh.jpg',
      year: 2025,
      collections: { watched: true, favorites: true, watchlist: false },
    });
    expect(
      useLibraryStore.getState().updateSnapshot({ ...series, id: 88 })
    ).toBe(false);
    expect(useLibraryStore.getState().items['tv:88']).toBeUndefined();
  });

  it('stores a rating only when it is a real value', async () => {
    const { useLibraryStore } = await loadStore();

    useLibraryStore.getState().add({ ...movie, rating: 7.5 }, 'watched');
    useLibraryStore.getState().add({ ...series, id: 43, rating: 0 }, 'watched');

    expect(useLibraryStore.getState().items['movie:42']).toMatchObject({
      rating: 7.5,
    });
    expect(useLibraryStore.getState().items['tv:43']).not.toHaveProperty(
      'rating'
    );
  });

  it('keeps saved entries without a rating and drops an invalid rating only', async () => {
    const { readItems } = await import('./libraryItems');
    const collections = { watched: true, favorites: false, watchlist: false };

    const items = readItems({
      version: 3,
      items: {
        'movie:1': { mediaType: 'movie', id: 1, title: 'Older', collections },
        'movie:2': {
          mediaType: 'movie',
          id: 2,
          title: 'Damaged rating',
          rating: 'high',
          collections,
        },
      },
    });

    expect(items['movie:1']).toMatchObject({ title: 'Older' });
    expect(items['movie:1'].rating).toBeUndefined();
    expect(items['movie:2']).toMatchObject({ title: 'Damaged rating' });
    expect(items['movie:2'].rating).toBeUndefined();
  });

  it('records a metadata answer as checked and clears a rating TMDB no longer has', async () => {
    const { useLibraryStore } = await loadStore();
    useLibraryStore.getState().add({ ...movie, rating: 5 }, 'watched');

    expect(
      useLibraryStore
        .getState()
        .recordMetadata('movie:42', { rating: null }, 'en-US')
    ).toBe(true);

    const stored = useLibraryStore.getState().items['movie:42'];
    expect(stored.metadataCheckedAt).toEqual(expect.any(String));
    expect(stored.rating).toBeUndefined();
    expect(stored.collections.watched).toBe(true);
    expect(
      useLibraryStore
        .getState()
        .recordMetadata('movie:404', { rating: 7 }, 'en-US')
    ).toBe(false);
  });

  it('replaces the stored title, poster and year with the answer in its language', async () => {
    const { useLibraryStore } = await loadStore();
    useLibraryStore
      .getState()
      .add({ ...movie, title: 'Űrodüsszeia' }, 'watched');

    useLibraryStore.getState().recordMetadata(
      'movie:42',
      {
        title: '2001: A Space Odyssey',
        posterUrl: '/en-poster.jpg',
        releaseDate: '1968-04-02',
        rating: 8,
      },
      'en-US'
    );

    const stored = useLibraryStore.getState().items['movie:42'];
    expect(stored.title).toBe('2001: A Space Odyssey');
    expect(stored.posterUrl).toBe('/en-poster.jpg');
    expect(stored.year).toBe(1968);
    expect(stored.metadataLanguage).toBe('en-US');
  });
});
