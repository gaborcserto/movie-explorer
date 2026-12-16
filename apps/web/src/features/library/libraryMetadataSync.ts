import { useEffect, useRef } from 'react';
import type { ContentLanguage } from '@movie-explorer/contracts';

import { isNotFoundError } from '../../util/apiErrors';
import { getMovie } from '../../util/movieApi';
import { getSeries } from '../../util/seriesApi';
import usePreferencesStore from '../preferences/preferencesStore';
import { mediaKey, needsMetadata } from './libraryItems';
import type { LibraryItem } from './libraryItems';
import { useLibraryStore } from './libraryStore';

// Entries saved without a rating, such as older ones, are completed from the
// title's detail endpoint.
export const METADATA_CONCURRENCY = 3;

// Runs at most `limit` tasks at once. Tasks are expected to settle without rejecting.
function createBoundedQueue(
  task: (item: LibraryItem) => Promise<void>,
  limit: number
) {
  const waiting: LibraryItem[] = [];
  let active = 0;
  let closed = false;

  const pump = (): void => {
    const release = (): void => {
      active -= 1;
      pump();
    };

    while (!closed && active < limit && waiting.length > 0) {
      const item = waiting.shift();

      if (item === undefined) {
        break;
      }

      active += 1;
      task(item).finally(release);
    }
  };

  return {
    add(items: LibraryItem[]) {
      waiting.push(...items);
      pump();
    },
    close() {
      closed = true;
      waiting.length = 0;
    },
  };
}

async function loadEntry(item: LibraryItem, signal: AbortSignal) {
  const key = mediaKey(item.mediaType, item.id);
  const { recordMetadata } = useLibraryStore.getState();

  // Read when the request starts, so the stored answer is labelled with the language it was asked in.
  const { language } = usePreferencesStore.getState().preferences;

  try {
    const details =
      item.mediaType === 'movie'
        ? await getMovie(item.id, signal)
        : await getSeries(item.id, signal);

    if (!signal.aborted) {
      recordMetadata(key, details, language);
    }
  } catch (error) {
    // A title TMDB no longer has is genuinely unavailable, so it is checked and
    // never requested again. Other failures stay unchecked and retry on a later visit.
    if (!signal.aborted && isNotFoundError(error)) {
      recordMetadata(key, {}, language);
    }
  }
}

function createMetadataSync() {
  const attempted = new Set<string>();
  const controller = new AbortController();
  const queue = createBoundedQueue(
    (item) => loadEntry(item, controller.signal),
    METADATA_CONCURRENCY
  );

  return {
    // Each entry is requested at most once per Library visit and language, however often the store changes.
    add(items: LibraryItem[], language: ContentLanguage) {
      queue.add(
        items.filter((item) => {
          const attemptKey = `${mediaKey(item.mediaType, item.id)}:${language}`;

          if (attempted.has(attemptKey)) {
            return false;
          }
          attempted.add(attemptKey);

          return true;
        })
      );
    },
    close() {
      controller.abort();
      queue.close();
    },
  };
}

type MetadataSync = ReturnType<typeof createMetadataSync>;

/** Completes missing rating and genre data for saved entries while the Library is open. */
export function useLibraryMetadataSync(): void {
  const items = useLibraryStore((state) => state.items);

  const language = usePreferencesStore((state) => state.preferences.language);
  const sync = useRef<MetadataSync | null>(null);

  useEffect(() => {
    const current = createMetadataSync();
    sync.current = current;

    return () => {
      current.close();
      sync.current = null;
    };
  }, []);

  useEffect(() => {
    const { current } = sync;

    // Deferred so StrictMode's immediate cleanup can close this pass before any request starts.
    Promise.resolve().then(() => {
      current?.add(
        Object.values(items).filter((item) => needsMetadata(item, language)),
        language
      );
    });
  }, [items, language]);
}
