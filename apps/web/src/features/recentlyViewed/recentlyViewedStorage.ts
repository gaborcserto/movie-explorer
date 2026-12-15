import type { SearchResult } from '@movie-explorer/contracts';

import { searchResult } from '../../util/searchValidation';

export const RECENTLY_VIEWED_STORAGE_KEY = 'movie-explorer.recently-viewed.v1';
export const RECENTLY_VIEWED_LIMIT = 20;

// Movie, Series and Person IDs come from separate namespaces, so the type is part of the identity.
export function recentlyViewedKey(item: SearchResult): string {
  return `${item.mediaType}:${item.id}`;
}

// Stored data is untrusted. Invalid entries are dropped and duplicates collapse to the first one.
function normalizeEntries(entries: unknown[]): SearchResult[] {
  const seen = new Set<string>();

  return entries
    .filter(searchResult)
    .filter((entry) => {
      const key = recentlyViewedKey(entry);

      if (seen.has(key)) {
        return false;
      }
      seen.add(key);

      return true;
    })
    .slice(0, RECENTLY_VIEWED_LIMIT);
}

export function readRecentlyViewed(): SearchResult[] {
  try {
    const stored: unknown = JSON.parse(
      localStorage.getItem(RECENTLY_VIEWED_STORAGE_KEY) ?? '[]'
    );

    return Array.isArray(stored) ? normalizeEntries(stored) : [];
  } catch {
    return [];
  }
}

// Unavailable or full storage keeps the in-memory history working for this page session.
export function saveRecentlyViewed(items: SearchResult[]): void {
  try {
    localStorage.setItem(RECENTLY_VIEWED_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Intentionally ignored: the history stays usable until the page reloads.
  }
}
