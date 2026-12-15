import { create } from 'zustand';
import type { SearchResult } from '@movie-explorer/contracts';

import { searchResult } from '../../util/searchValidation';
import {
  readRecentlyViewed,
  recentlyViewedKey,
  RECENTLY_VIEWED_LIMIT,
  saveRecentlyViewed,
} from './recentlyViewedStorage';

interface RecentlyViewedState {
  items: SearchResult[];
  record: (item: SearchResult) => void;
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
    const items = [
      item,
      ...current.filter((entry) => recentlyViewedKey(entry) !== key),
    ].slice(0, RECENTLY_VIEWED_LIMIT);

    // Revisiting the newest title changes nothing, so it does not write storage again.
    if (JSON.stringify(items) === JSON.stringify(current)) {
      return;
    }

    saveRecentlyViewed(items);
    set({ items });
  },
  clear() {
    saveRecentlyViewed([]);
    set({ items: [] });
  },
}));

export default useRecentlyViewedStore;
