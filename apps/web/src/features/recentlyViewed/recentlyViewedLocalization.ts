import { useEffect } from 'react';
import type { SearchResult } from '@movie-explorer/contracts';

import { getMovie } from '../../util/movieApi';
import { getPerson } from '../../util/personApi';
import { getSeries } from '../../util/seriesApi';
import usePreferencesStore from '../preferences/preferencesStore';
import {
  movieHistoryEntry,
  personHistoryEntry,
  seriesHistoryEntry,
} from './recentlyViewedEntries';
import { recentlyViewedKey } from './recentlyViewedStorage';
import type { RecentlyViewedEntry } from './recentlyViewedStorage';
import useRecentlyViewedStore from './recentlyViewedStore';

// Each entry and language pair is fetched at most once per session. A failed request
// is forgotten, so a later visit can try again.
const requested = new Set<string>();

async function fetchSnapshot(
  entry: RecentlyViewedEntry
): Promise<SearchResult> {
  if (entry.mediaType === 'movie') {
    return movieHistoryEntry(await getMovie(entry.id));
  }

  if (entry.mediaType === 'tv') {
    return seriesHistoryEntry(await getSeries(entry.id));
  }

  return personHistoryEntry(await getPerson(entry.id));
}

/**
 * Re-fetches Recently Viewed titles saved in another content language, so the
 * interface never shows a title from a different language. Only entries whose
 * language differs are requested; the rest keep their saved snapshot.
 */
export default function useRecentlyViewedLocalization(): void {
  const items = useRecentlyViewedStore((state) => state.items);
  const language = usePreferencesStore((state) => state.preferences.language);

  useEffect(() => {
    items
      .filter((entry) => entry.language !== language)
      .forEach((entry) => {
        const key = recentlyViewedKey(entry);
        const requestKey = `${key}:${language}`;

        if (requested.has(requestKey)) {
          return;
        }
        requested.add(requestKey);

        fetchSnapshot(entry).then(
          (snapshot) =>
            useRecentlyViewedStore.getState().refresh(key, snapshot, language),
          () => requested.delete(requestKey)
        );
      });
  }, [items, language]);
}
