import { create } from 'zustand';
import type { ContentLanguage, SearchResult } from '@movie-explorer/contracts';

import { searchResult } from '../../util/searchValidation';
import usePreferencesStore from '../preferences/preferencesStore';
import {
  readRecentlyViewed,
  recentlyViewedKey,
  RECENTLY_VIEWED_LIMIT,
  saveRecentlyViewed,
} from './recentlyViewedStorage';
import type { RecentlyViewedEntry } from './recentlyViewedStorage';

interface RecentlyViewedState {
  items: RecentlyViewedEntry[];
  record: (item: SearchResult) => void;
  // Replaces an entry's snapshot with one fetched in `language`, keeping its position.
  refresh: (
    key: string,
    entry: SearchResult,
    language: ContentLanguage
  ) => void;
  clear: () => void;
}

const useRecentlyViewedStore = create<RecentlyViewedState>((set, get) => ({
  items: readRecentlyViewed(),
  record(item) {
    if (!searchResult(item)) {
      return;
    }

    const current = get().items;
    const key = recentlyViewedKey(item);
    const entry = {
      ...item,
      language: usePreferencesStore.getState().preferences.language,
    };
    const items = [
      entry,
      ...current.filter((existing) => recentlyViewedKey(existing) !== key),
    ].slice(0, RECENTLY_VIEWED_LIMIT);

    // Revisiting the newest title changes nothing, so it does not write storage again.
    if (JSON.stringify(items) === JSON.stringify(current)) {
      return;
    }

    saveRecentlyViewed(items);
    set({ items });
  },
  refresh(key, entry, language) {
    const current = get().items;

    if (!current.some((existing) => recentlyViewedKey(existing) === key)) {
      return;
    }

    const items = current.map((existing) =>
      recentlyViewedKey(existing) === key ? { ...entry, language } : existing
    );

    saveRecentlyViewed(items);
    set({ items });
  },
  clear() {
    saveRecentlyViewed([]);
    set({ items: [] });
  },
}));

export default useRecentlyViewedStore;
