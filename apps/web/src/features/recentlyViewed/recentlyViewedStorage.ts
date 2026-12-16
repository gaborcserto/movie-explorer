import type { ContentLanguage, SearchResult } from '@movie-explorer/contracts';

import { isContentLanguage } from '../preferences/preferencesStorage';
import { searchResult } from '../../util/searchValidation';

export const RECENTLY_VIEWED_STORAGE_KEY = 'movie-explorer.recently-viewed.v1';
export const RECENTLY_VIEWED_LIMIT = 20;

// Titles and metadata are fetched in one content language, so each entry records which one.
// Entries saved before this was recorded have no language and are refreshed on the next visit.
export type RecentlyViewedEntry = SearchResult & { language?: ContentLanguage };

// Movie, Series and Person IDs come from separate namespaces, so the type is part of the identity.
export function recentlyViewedKey(item: SearchResult): string {
  return `${item.mediaType}:${item.id}`;
}

function storedEntry(entry: SearchResult): RecentlyViewedEntry {
  return 'language' in entry && isContentLanguage(entry.language)
    ? { ...entry, language: entry.language }
    : entry;
}

// Stored data is untrusted. Invalid entries are dropped and duplicates collapse to the first one.
function normalizeEntries(entries: unknown[]): RecentlyViewedEntry[] {
  const seen = new Set<string>();

  return entries
    .filter(searchResult)
    .map(storedEntry)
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

export function readRecentlyViewed(): RecentlyViewedEntry[] {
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
export function saveRecentlyViewed(items: RecentlyViewedEntry[]): void {
  try {
    localStorage.setItem(RECENTLY_VIEWED_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Intentionally ignored: the history stays usable until the page reloads.
  }
}
