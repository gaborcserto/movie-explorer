// Library item model, input validation, and stored-format migration.
import type { ContentLanguage } from '@movie-explorer/contracts';

import { isContentLanguage } from '../preferences/preferencesStorage';

export type LibraryMediaType = 'movie' | 'tv';
export type LibraryCollection = 'watched' | 'favorites' | 'watchlist';

export type LibraryMedia = {
  mediaType: LibraryMediaType;
  id: number;
  title: string;
  posterUrl?: string | null;
  rating?: number | null;
} & (
  | { mediaType: 'movie'; releaseDate?: string }
  | { mediaType: 'tv'; firstAirDate?: string | null }
);

export interface LibraryItem {
  mediaType: LibraryMediaType;
  id: number;
  title: string;
  posterUrl?: string;
  year?: number;
  // Captured from data the app already loaded; absent for older entries.
  rating?: number;
  // Set once TMDB answered for this title, even when it has no rating.
  // Absent means the metadata has not been retrieved yet.
  metadataCheckedAt?: string;
  // The content language the title and metadata were fetched in. Absent for entries
  // saved before this was recorded, which are refreshed on the next Library visit.
  metadataLanguage?: ContentLanguage;
  collections: Record<LibraryCollection, boolean>;
}

export const LIBRARY_STORAGE_VERSION = 3;

export const LIBRARY_COLLECTIONS: LibraryCollection[] = [
  'watched',
  'favorites',
  'watchlist',
];
const mediaTypes: LibraryMediaType[] = ['movie', 'tv'];

export function mediaKey(mediaType: LibraryMediaType, id: number): string {
  return `${mediaType}:${id}`;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isMediaType(value: unknown): value is LibraryMediaType {
  return mediaTypes.includes(value as LibraryMediaType);
}

export function isMediaKey(value: string): boolean {
  const match = /^(movie|tv):([1-9]\d*)$/.exec(value);

  if (!match || !isMediaType(match[1])) {
    return false;
  }

  const id = Number(match[2]);

  return Number.isSafeInteger(id) && mediaKey(match[1], id) === value;
}

export function isCollection(value: unknown): value is LibraryCollection {
  return LIBRARY_COLLECTIONS.includes(value as LibraryCollection);
}

export function isValidIdentity(value: unknown): value is LibraryMedia {
  if (!isRecord(value) || !isMediaType(value.mediaType)) {
    return false;
  }

  return (
    typeof value.id === 'number' &&
    Number.isSafeInteger(value.id) &&
    value.id > 0 &&
    typeof value.title === 'string' &&
    value.title.trim().length > 0 &&
    (value.posterUrl === undefined ||
      value.posterUrl === null ||
      typeof value.posterUrl === 'string') &&
    (value.mediaType === 'movie'
      ? value.releaseDate === undefined || typeof value.releaseDate === 'string'
      : value.firstAirDate === undefined ||
        value.firstAirDate === null ||
        typeof value.firstAirDate === 'string')
  );
}

export function yearFromDate(
  date: string | null | undefined
): number | undefined {
  const match = date?.match(/^(\d{4})(?:-|$)/);
  const year = match ? Number(match[1]) : undefined;

  return year && year >= 1000 ? year : undefined;
}

// TMDB reports 0 for unrated titles, so only positive scores are metadata.
export function optionalRating(value: unknown): number | undefined {
  return typeof value === 'number' && value > 0 && value <= 10
    ? value
    : undefined;
}

export function toItem(media: LibraryMedia): Omit<LibraryItem, 'collections'> {
  const year =
    media.mediaType === 'movie'
      ? yearFromDate(media.releaseDate)
      : yearFromDate(media.firstAirDate);
  const rating = optionalRating(media.rating);

  return {
    mediaType: media.mediaType,
    id: media.id,
    title: media.title.trim(),
    ...(media.posterUrl !== undefined && media.posterUrl !== null
      ? { posterUrl: media.posterUrl }
      : {}),
    ...(year === undefined ? {} : { year }),
    ...(rating === undefined ? {} : { rating }),
  };
}

// Metadata is complete for the language it was fetched in. An entry saved from a card
// that already carried a rating is complete once it is current for this language.
export function needsMetadata(
  item: LibraryItem,
  language: ContentLanguage
): boolean {
  if (item.metadataLanguage !== language) {
    return true;
  }

  return item.metadataCheckedAt === undefined && item.rating === undefined;
}

function isValidStoredItem(
  value: unknown,
  key: string,
  version: number
): value is LibraryItem {
  if (!isRecord(value) || !isMediaType(value.mediaType)) {
    return false;
  }

  const identityMatches =
    typeof value.id === 'number' &&
    Number.isSafeInteger(value.id) &&
    value.id > 0 &&
    key === mediaKey(value.mediaType, value.id);

  const validSnapshot =
    typeof value.title === 'string' &&
    value.title.trim().length > 0 &&
    (value.posterUrl === undefined || typeof value.posterUrl === 'string') &&
    (value.year === undefined ||
      (typeof value.year === 'number' &&
        Number.isInteger(value.year) &&
        value.year >= 1000 &&
        value.year <= 9999));

  const flags = value.collections;
  const storedCollections =
    version === 2
      ? LIBRARY_COLLECTIONS.filter((collection) => collection !== 'watchlist')
      : LIBRARY_COLLECTIONS;

  const validFlags =
    isRecord(flags) &&
    Object.keys(flags).every((collection) =>
      storedCollections.some(
        (storedCollection) => storedCollection === collection
      )
    ) &&
    storedCollections.every(
      (collection) => typeof flags[collection] === 'boolean'
    );

  return identityMatches && validSnapshot && validFlags;
}

export function readItems(
  value: unknown,
  version = LIBRARY_STORAGE_VERSION
): Record<string, LibraryItem> {
  if (!isRecord(value) || !isRecord(value.items)) {
    return {};
  }

  const items: Record<string, LibraryItem> = {};

  Object.entries(value.items).forEach(([key, item]) => {
    if (isValidStoredItem(item, key, version)) {
      items[key] = {
        ...item,
        // Invalid optional metadata is dropped; the saved entry itself still loads.
        rating: optionalRating(item.rating),
        metadataCheckedAt:
          typeof item.metadataCheckedAt === 'string'
            ? item.metadataCheckedAt
            : undefined,
        metadataLanguage: isContentLanguage(item.metadataLanguage)
          ? item.metadataLanguage
          : undefined,
        collections: {
          favorites:
            item.collections.favorites ||
            (version === 1 && item.collections.watchlist === true),
          watched: item.collections.watched,
          watchlist: version === 2 ? false : item.collections.watchlist,
        },
      };
    }
  });

  return items;
}
