import { useTranslation } from 'react-i18next';
import { useEffect, useMemo, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { FaCompass } from 'react-icons/fa6';
import type { SearchResult } from '@movie-explorer/contracts';

import { i18n } from '../../../i18n';
import RecommendationRow from '../../../components/recommendationRow';
import {
  LIBRARY_STORAGE_KEY,
  useLibraryStore,
} from '../../../features/library/libraryStore';
import type { LibraryItem } from '../../../features/library/libraryItems';
import useRecentlyViewedStore from '../../../features/recentlyViewed/recentlyViewedStore';
import type { RecommendationSource } from '../../../components/recommendationRow';

const tabs = [
  {
    value: 'movies',
    get label() {
      return i18n.t('ui.movies');
    },
  },
  {
    value: 'series',
    get label() {
      return i18n.t('ui.series');
    },
  },
] as const;
type RecommendationTab = (typeof tabs)[number]['value'];

// Seed limits match the API: same-media Favorites first, then up to two cross-media ones.
const SAME_MEDIA_SEED_LIMIT = 3;
const CROSS_MEDIA_SEED_LIMIT = 2;

interface LibrarySnapshot {
  favorites: number[];
  excluded: number[];
  crossFavorites: number[];
}

// Only the Favorites of the other media type feed this tab; its Watched state does not.
// Recently Viewed titles are excluded too, so the API ranks replacements before its limit.
function librarySignature(
  items: Record<string, LibraryItem>,
  recentlyViewed: SearchResult[],
  mediaType: 'movie' | 'tv'
) {
  const titles = Object.values(items).sort((a, b) => a.id - b.id);
  const ofMedia = titles.filter((item) => item.mediaType === mediaType);
  const otherFavorites = titles.filter(
    (item) => item.mediaType !== mediaType && item.collections.favorites
  );
  const libraryExcluded = ofMedia
    .filter((item) => item.collections.favorites || item.collections.watched)
    .map((item) => item.id);
  const recentIds = recentlyViewed
    .filter((item) => item.mediaType === mediaType)
    .map((item) => item.id);

  return JSON.stringify({
    favorites: ofMedia
      .filter((item) => item.collections.favorites)
      .map((item) => item.id),
    excluded: [...new Set([...libraryExcluded, ...recentIds])].sort(
      (a, b) => a - b
    ),
    crossFavorites: otherFavorites.map((item) => item.id),
  });
}

// Spread seeds across sorted IDs, independent of insertion order and snapshot edits.
function spreadSeeds(ids: number[], limit: number): number[] {
  const count = Math.min(limit, ids.length);

  return Array.from(
    { length: count },
    (_, index) =>
      ids[
        count === 1 ? 0 : Math.floor((index * (ids.length - 1)) / (count - 1))
      ]
  );
}

function recommendationSource(
  libraryKey: string,
  mediaType: 'movie' | 'tv'
): RecommendationSource {
  const library: LibrarySnapshot = JSON.parse(libraryKey);
  const favoriteIds = spreadSeeds(library.favorites, SAME_MEDIA_SEED_LIMIT);
  const crossMediaFavoriteIds = spreadSeeds(
    library.crossFavorites,
    CROSS_MEDIA_SEED_LIMIT
  );
  const personalized =
    favoriteIds.length > 0 ||
    crossMediaFavoriteIds.length > 0 ||
    library.excluded.length > 0;

  return {
    category: mediaType === 'movie' ? 'popular-movies' : 'popular-series',
    libraryKey,
    ...(personalized
      ? {
          preferences: {
            mediaType,
            favoriteIds,
            excludedIds: library.excluded,
            ...(crossMediaFavoriteIds.length > 0 && {
              crossMediaFavoriteIds,
            }),
          },
        }
      : {}),
  };
}

export default function HomeRecommendations() {
  useTranslation();

  const [selected, setSelected] = useState<RecommendationTab>('movies');
  const [visited, setVisited] = useState<RecommendationTab[]>(['movies']);
  const [movieResultSource, setMovieResultSource] = useState<string>();
  const [seriesResultSource, setSeriesResultSource] = useState<string>();
  const groupId = 'recommendations';
  const recentlyViewed = useRecentlyViewedStore((state) => state.items);
  const movieLibrary = useLibraryStore((state) =>
    librarySignature(state.items, recentlyViewed, 'movie')
  );
  const seriesLibrary = useLibraryStore((state) =>
    librarySignature(state.items, recentlyViewed, 'tv')
  );
  const movieSource = useMemo(
    () => recommendationSource(movieLibrary, 'movie'),
    [movieLibrary]
  );
  const seriesSource = useMemo(
    () => recommendationSource(seriesLibrary, 'tv'),
    [seriesLibrary]
  );

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (
        event.storageArea === window.localStorage &&
        (event.key === LIBRARY_STORAGE_KEY || event.key === null)
      ) {
        useLibraryStore.persist.rehydrate();
      }
    };

    window.addEventListener('storage', handleStorage);
    useLibraryStore.persist.rehydrate();

    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const select = (tab: RecommendationTab) => {
    setSelected(tab);
    setVisited((previous) =>
      previous.includes(tab) ? previous : [...previous, tab]
    );
  };

  const selectFromKeyboard = (event: KeyboardEvent<HTMLButtonElement>) => {
    let next: RecommendationTab;

    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      next = selected === 'movies' ? 'series' : 'movies';
    } else if (event.key === 'Home') {
      next = 'movies';
    } else if (event.key === 'End') {
      next = 'series';
    } else {
      return;
    }

    event.preventDefault();
    select(next);
    event.currentTarget.parentElement
      ?.querySelector<HTMLButtonElement>(`[id="${groupId}-${next}-tab"]`)
      ?.focus({ preventScroll: true });
  };

  return (
    <section
      className="home-recommendations discover-category"
      aria-labelledby={`${groupId}-heading`}
    >
      <div className="discover-category__heading">
        <div className="home-recommendations__title">
          <h2 id={`${groupId}-heading`}>
            <FaCompass aria-hidden="true" /> {i18n.t('ui.recommendations')}
          </h2>
          {(selected === 'movies' ? movieResultSource : seriesResultSource) &&
            (selected === 'movies' ? movieResultSource : seriesResultSource) !==
              'popular' && (
              <span>
                {i18n.t('ui.based_on_your_favorites')}
                {(selected === 'movies'
                  ? movieResultSource
                  : seriesResultSource) === 'mixed'
                  ? i18n.t('ui.with_popular_titles')
                  : ''}
                .
              </span>
            )}
        </div>
        <div
          className="discover-category__tabs"
          role="tablist"
          aria-label={i18n.t('ui.recommendation_categories')}
        >
          {tabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              role="tab"
              id={`${groupId}-${tab.value}-tab`}
              aria-controls={`${groupId}-${tab.value}-panel`}
              aria-selected={selected === tab.value}
              tabIndex={selected === tab.value ? 0 : -1}
              onClick={() => select(tab.value)}
              onKeyDown={selectFromKeyboard}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.value}
          id={`${groupId}-${tab.value}-panel`}
          role="tabpanel"
          aria-labelledby={`${groupId}-${tab.value}-tab`}
          tabIndex={0}
          hidden={selected !== tab.value}
        >
          {visited.includes(tab.value) && (
            <RecommendationRow
              title={i18n.t('messages.popularCategory', {
                category: tab.label,
              })}
              source={tab.value === 'movies' ? movieSource : seriesSource}
              home
              onHomeSourceChange={
                tab.value === 'movies'
                  ? setMovieResultSource
                  : setSeriesResultSource
              }
            />
          )}
        </div>
      ))}
    </section>
  );
}
