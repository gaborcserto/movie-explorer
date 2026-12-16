import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ContentLanguage } from '@movie-explorer/contracts';

import { i18n } from '../../i18n';
import {
  isCollection,
  isMediaKey,
  isValidIdentity,
  LIBRARY_COLLECTIONS,
  LIBRARY_STORAGE_VERSION,
  mediaKey,
  optionalRating,
  readItems,
  toItem,
  yearFromDate,
} from './libraryItems';
import type {
  LibraryCollection,
  LibraryItem,
  LibraryMedia,
} from './libraryItems';
import {
  currentWarning,
  libraryStorage,
  listenForWarnings,
  republishWarning,
  reportWarning,
} from './libraryStorage';

interface PersistedLibrary {
  items: Record<string, LibraryItem>;
}

interface LibraryState extends PersistedLibrary {
  persistenceWarning: string | null;
  add: (media: LibraryMedia, collection: LibraryCollection) => boolean;
  remove: (key: string, collection: LibraryCollection) => boolean;
  toggle: (media: LibraryMedia, collection: LibraryCollection) => boolean;
  has: (key: string, collection: LibraryCollection) => boolean;
  updateSnapshot: (media: LibraryMedia) => boolean;
  recordMetadata: (
    key: string,
    metadata: MetadataAnswer,
    language: ContentLanguage
  ) => boolean;
}

// The detail endpoints answer in the requested content language. A null rating means none.
export interface MetadataAnswer {
  title?: string;
  posterUrl?: string | null;
  releaseDate?: string | null;
  firstAirDate?: string | null;
  rating?: number | null;
}

export const LIBRARY_STORAGE_KEY = 'movie-explorer.personal-library';

export const useLibraryStore = create<LibraryState>()(
  persist(
    (set, get) => ({
      items: {},
      persistenceWarning: null,
      add(media, collection) {
        if (!isValidIdentity(media) || !isCollection(collection)) {
          return false;
        }

        const key = mediaKey(media.mediaType, media.id);
        const current = get().items[key];

        const snapshot = toItem(media);
        set({
          items: {
            ...get().items,
            [key]: {
              ...current,
              ...snapshot,
              collections: current
                ? { ...current.collections, [collection]: true }
                : {
                    watched: collection === 'watched',
                    favorites: collection === 'favorites',
                    watchlist: collection === 'watchlist',
                  },
            },
          },
        });

        return true;
      },
      remove(key, collection) {
        if (
          typeof key !== 'string' ||
          !isMediaKey(key) ||
          !isCollection(collection)
        ) {
          return false;
        }

        const current = get().items[key];

        if (!current) {
          return false;
        }

        const flags = { ...current.collections, [collection]: false };

        const items = { ...get().items };

        if (LIBRARY_COLLECTIONS.every((name) => !flags[name])) {
          delete items[key];
        } else {
          items[key] = { ...current, collections: flags };
        }

        set({ items });

        return true;
      },
      toggle(media, collection) {
        if (!isValidIdentity(media) || !isCollection(collection)) {
          return false;
        }

        const key = mediaKey(media.mediaType, media.id);

        return get().items[key]?.collections[collection]
          ? get().remove(key, collection)
          : get().add(media, collection);
      },
      has(key, collection) {
        if (typeof key !== 'string' || !isCollection(collection)) {
          return false;
        }

        return Boolean(
          isMediaKey(key) && get().items[key]?.collections[collection]
        );
      },
      updateSnapshot(media) {
        if (!isValidIdentity(media)) {
          return false;
        }

        const key = mediaKey(media.mediaType, media.id);
        const current = get().items[key];

        if (!current) {
          return false;
        }

        const snapshot = toItem(media);

        const snapshotIsUnchanged =
          current.title === snapshot.title &&
          (snapshot.posterUrl === undefined ||
            current.posterUrl === snapshot.posterUrl) &&
          (snapshot.year === undefined || current.year === snapshot.year) &&
          (snapshot.rating === undefined || current.rating === snapshot.rating);

        if (snapshotIsUnchanged) {
          return true;
        }

        set({ items: { ...get().items, [key]: { ...current, ...snapshot } } });

        return true;
      },
      recordMetadata(key, metadata, language) {
        const current = isMediaKey(key) ? get().items[key] : undefined;

        if (!current) {
          return false;
        }

        // The answer is in `language`, so the stored title and poster follow it. A
        // missing title, poster, or date keeps what was stored instead of blanking it.
        set({
          items: {
            ...get().items,
            [key]: {
              ...current,
              title: metadata.title ?? current.title,
              posterUrl: metadata.posterUrl ?? current.posterUrl,
              year:
                yearFromDate(metadata.releaseDate ?? metadata.firstAirDate) ??
                current.year,
              rating: optionalRating(metadata.rating),
              metadataCheckedAt: new Date().toISOString(),
              metadataLanguage: language,
            },
          },
        });

        return true;
      },
    }),
    {
      name: LIBRARY_STORAGE_KEY,
      version: LIBRARY_STORAGE_VERSION,
      storage: libraryStorage,
      partialize: ({ items }) => ({ items }),
      merge: (persisted, current) => ({
        ...current,
        items: readItems(persisted),
      }),
      migrate: (persisted, version) => {
        if (version === 1 || version === 2) {
          return { items: readItems(persisted, version) };
        }
        if (version !== LIBRARY_STORAGE_VERSION) {
          reportWarning(
            version > LIBRARY_STORAGE_VERSION
              ? i18n.t(
                  'ui.personal_library_data_was_created_by_a_newer_app_version_it_is_preserved_but_changes_may_not_survive_a_reload'
                )
              : i18n.t(
                  'ui.saved_personal_library_data_uses_an_unsupported_version_changes_may_not_survive_a_reload'
                )
          );

          return { items: {} };
        }

        return { items: readItems(persisted) };
      },
      onRehydrateStorage: () => (state, error) => {
        if (error) {
          reportWarning(
            i18n.t('ui.personal_library_data_could_not_be_restored')
          );
        } else if (state && currentWarning() !== state.persistenceWarning) {
          republishWarning();
        }
      },
    }
  )
);

listenForWarnings((message) => {
  useLibraryStore.setState({ persistenceWarning: message });
});
if (currentWarning() !== useLibraryStore.getState().persistenceWarning) {
  republishWarning();
}

const collectionSelectors = new Map<
  LibraryCollection,
  (state: LibraryState) => Array<LibraryItem & { key: string }>
>();

export function selectLibraryCollection(collection: LibraryCollection) {
  const existing = collectionSelectors.get(collection);

  if (existing) {
    return existing;
  }

  // Memoized per collection so subscribers re-render only when items change.
  let lastItems: Record<string, LibraryItem> | undefined;
  let lastResult: Array<LibraryItem & { key: string }> = [];

  const selector = (state: LibraryState) => {
    if (state.items !== lastItems) {
      lastItems = state.items;
      lastResult = Object.entries(state.items)
        .filter(([, item]) => item.collections[collection])
        .map(([key, item]) => ({ ...item, key }));
    }

    return lastResult;
  };

  collectionSelectors.set(collection, selector);

  return selector;
}

export function selectLibraryMembership(
  key: string,
  collection: LibraryCollection
) {
  return (state: LibraryState) =>
    Boolean(isMediaKey(key) && state.items[key]?.collections[collection]);
}

export function selectLibraryItem(key: string) {
  return (state: LibraryState) =>
    isMediaKey(key) ? state.items[key] : undefined;
}
