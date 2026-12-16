import useRecentlyViewedStore from './recentlyViewedStore';
import { RECENTLY_VIEWED_STORAGE_KEY } from './recentlyViewedStorage';
import type { RecentlyViewedEntry } from './recentlyViewedStorage';

// Entries are stamped with the interface language when they are recorded.
const movie = (id: number): RecentlyViewedEntry => ({
  mediaType: 'movie',
  id,
  title: `Movie ${id}`,
  posterUrl: `/movie-${id}.jpg`,
  releaseDate: '2020-01-01',
  language: 'en-US',
});

const series = (id: number): RecentlyViewedEntry => ({
  mediaType: 'tv',
  id,
  title: `Series ${id}`,
  firstAirDate: '2019-05-01',
  language: 'en-US',
});

const person = (id: number): RecentlyViewedEntry => ({
  mediaType: 'person',
  id,
  name: `Person ${id}`,
  knownForDepartment: 'Acting',
  language: 'en-US',
});

// Restoration reads storage when the module loads, so reload it to simulate a new session.
async function loadStoreFromStorage() {
  vi.resetModules();
  const { default: store } = await import('./recentlyViewedStore');

  return store;
}

function storedEntries(): unknown {
  return JSON.parse(
    localStorage.getItem(RECENTLY_VIEWED_STORAGE_KEY) ?? 'null'
  );
}

function historyIds(): string[] {
  return useRecentlyViewedStore
    .getState()
    .items.map((item) => `${item.mediaType}:${item.id}`);
}

beforeEach(() => {
  localStorage.clear();
  useRecentlyViewedStore.setState({ items: [] });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('recently viewed history', () => {
  it('lists Movies, Series and Persons with the most recent first', () => {
    const { record } = useRecentlyViewedStore.getState();

    record(movie(1));
    record(series(2));
    record(person(3));

    expect(historyIds()).toEqual(['person:3', 'tv:2', 'movie:1']);
    expect(storedEntries()).toEqual([person(3), series(2), movie(1)]);
  });

  it('moves a revisited entry to the front without duplicating it', () => {
    const { record } = useRecentlyViewedStore.getState();

    record(movie(1));
    record(movie(2));
    record(movie(1));

    expect(historyIds()).toEqual(['movie:1', 'movie:2']);
  });

  it('keeps identical numeric IDs of different media types as separate entries', () => {
    const { record } = useRecentlyViewedStore.getState();

    record(movie(7));
    record(series(7));
    record(person(7));
    record(series(7));

    expect(historyIds()).toEqual(['tv:7', 'person:7', 'movie:7']);
  });

  it('keeps at most twenty entries and evicts the oldest first', () => {
    const { record } = useRecentlyViewedStore.getState();

    for (let id = 1; id <= 21; id += 1) {
      record(movie(id));
    }

    const ids = historyIds();

    expect(ids).toHaveLength(20);
    expect(ids[0]).toBe('movie:21');
    expect(ids).not.toContain('movie:1');
    expect(ids.at(-1)).toBe('movie:2');
  });

  it('restores the history after a reload and continues from it', async () => {
    const { record } = useRecentlyViewedStore.getState();

    record(movie(1));
    record(series(2));

    const restored = await loadStoreFromStorage();

    expect(restored.getState().items).toEqual([series(2), movie(1)]);

    restored.getState().record(person(3));

    expect(storedEntries()).toEqual([person(3), series(2), movie(1)]);
  });

  it('starts empty when stored JSON is malformed and overwrites it on the next visit', async () => {
    localStorage.setItem(RECENTLY_VIEWED_STORAGE_KEY, '{not json');

    const restored = await loadStoreFromStorage();

    expect(restored.getState().items).toEqual([]);

    restored.getState().record(movie(5));

    expect(storedEntries()).toEqual([movie(5)]);
  });

  it('drops invalid and duplicate stored entries while keeping valid ones', async () => {
    localStorage.setItem(
      RECENTLY_VIEWED_STORAGE_KEY,
      JSON.stringify([
        movie(1),
        { mediaType: 'movie', id: 0, title: 'Invalid identity' },
        { mediaType: 'person', id: 4 },
        movie(1),
        { mediaType: 'unknown', id: 9, title: 'Unknown type' },
        series(3),
      ])
    );

    const restored = await loadStoreFromStorage();

    expect(restored.getState().items).toEqual([movie(1), series(3)]);
  });

  it('ignores stored data that is not a list', async () => {
    localStorage.setItem(
      RECENTLY_VIEWED_STORAGE_KEY,
      JSON.stringify({ items: [movie(1)] })
    );

    const restored = await loadStoreFromStorage();

    expect(restored.getState().items).toEqual([]);
  });

  it('keeps the history in memory when storage cannot be written', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });

    useRecentlyViewedStore.getState().record(movie(1));
    useRecentlyViewedStore.getState().record(series(2));

    expect(historyIds()).toEqual(['tv:2', 'movie:1']);
  });

  it('starts empty when storage cannot be read', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Access denied', 'SecurityError');
    });

    const restored = await loadStoreFromStorage();

    expect(restored.getState().items).toEqual([]);
  });

  it('does not write storage again when the newest entry is recorded twice', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const { record } = useRecentlyViewedStore.getState();

    record(movie(1));
    record(movie(1));

    expect(setItem).toHaveBeenCalledTimes(1);
  });

  it('ignores records that are not valid search results', () => {
    useRecentlyViewedStore.getState().record({
      mediaType: 'movie',
      id: 1,
      title: '  ',
    } as unknown as RecentlyViewedEntry);

    expect(useRecentlyViewedStore.getState().items).toEqual([]);
    expect(localStorage.getItem(RECENTLY_VIEWED_STORAGE_KEY)).toBeNull();
  });

  it('clears the history from memory and storage', () => {
    const { record, clear } = useRecentlyViewedStore.getState();

    record(movie(1));
    record(person(2));
    clear();

    expect(useRecentlyViewedStore.getState().items).toEqual([]);
    expect(storedEntries()).toEqual([]);
  });
});
