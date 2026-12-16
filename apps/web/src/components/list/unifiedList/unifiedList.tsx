import { useTranslation } from 'react-i18next';
import { useCallback, useLayoutEffect, useRef } from 'react';
import type { SearchResponse, SearchResult } from '@movie-explorer/contracts';

import { formatNumber } from '../../../i18n/format';
import { i18n } from '../../../i18n';
import presentApiError from '../../../util/errorPresentation';
import { getSearchResults, getPopularSeries } from '../../../util/apiUtils';
import type { SeriesBrowseFilters } from '../../../util/seriesApi';
import usePreferencesStore from '../../../features/preferences/preferencesStore';
import useWatchedVisibility from '../../../features/library/watchedVisibility';
import SearchResultCard from '../searchResultCard';
import type { CardHeadingLevel } from '../../card';
import { ResultsSkeleton, CardSkeletons } from '../../skeleton';
import Error from '../../../layouts/error';
import { useResultHistory, useSearchHistory } from '../useSearchHistory';
import usePaginatedResults from '../hooks/usePaginatedResults';
import useWatchedBackfill from '../hooks/useWatchedBackfill';
import SavedServicesGate from '../savedServicesGate';
import {
  availabilityFromTokens,
  manualProviderIds,
} from '../../filter/filterState';
import type { FilterValues } from '../../filter/filterState';

const resultItems = (response: SearchResponse, includePosterless: boolean) =>
  includePosterless
    ? response.results
    : response.results.filter(
        (item) =>
          item.mediaType === 'person' ||
          (typeof item.posterUrl === 'string' && item.posterUrl.trim() !== '')
      );

const resultKey = (item: SearchResult) => `${item.mediaType}:${item.id}`;

const parseIds = (key: string) => (key ? key.split(',').map(Number) : []);

function SeriesResults({
  query,
  filters,
  providerIds,
  region,
  headingLevel,
}: {
  query: string;
  filters: FilterValues;
  providerIds: number[];
  region: string;
  headingLevel?: CardHeadingLevel;
}) {
  useTranslation();

  const history = useSearchHistory();
  const { hideWatched, isHidden } = useWatchedVisibility();

  const providerKey = providerIds.join(',');
  const availabilityKey = filters.availability.join(',');
  const genreKey = filters.seriesGenre.join(',');
  const {
    yearFrom,
    yearTo,
    rating,
    ratingMax,
    runtimeMin,
    runtimeMax,
    sorting,
    order,
  } = filters;
  const watchRegion =
    providerIds.length || filters.availability.length ? region : '';
  const yearContext =
    yearFrom === yearTo
      ? yearFrom
      : i18n.t('messages.rangeBadge', { from: yearFrom, to: yearTo });

  const { restored, save } = useResultHistory(
    history?.unified,
    JSON.stringify([
      query,
      genreKey,
      yearFrom,
      yearTo,
      rating,
      ratingMax,
      runtimeMin,
      runtimeMax,
      providerKey,
      availabilityKey,
      watchRegion,
      sorting,
      order,
    ])
  );

  const fetchPage = useCallback(
    (page: number, signal: AbortSignal) => {
      if (query) {
        return getSearchResults(
          query,
          'tv',
          page,
          signal,
          yearFrom || undefined
        );
      }

      // Default sorting is omitted, as the normalized URL omits it.
      const defaultSort = sorting === 'popularity' && order === 'desc';
      const browse: SeriesBrowseFilters = {
        genre: genreKey || undefined,
        yearFrom: yearFrom || undefined,
        yearTo: yearTo || undefined,
        rating: rating || undefined,
        ratingMax: ratingMax || undefined,
        runtimeMin: runtimeMin || undefined,
        runtimeMax: runtimeMax || undefined,
        providers: providerKey ? parseIds(providerKey) : undefined,
        monetization: availabilityKey
          ? availabilityFromTokens(availabilityKey.split(','))
          : undefined,
        watchRegion: watchRegion || undefined,
        sorting: defaultSort ? undefined : sorting,
        order: defaultSort ? undefined : order,
      };

      return getPopularSeries(page, browse, signal);
    },
    [
      query,
      genreKey,
      yearFrom,
      yearTo,
      rating,
      ratingMax,
      runtimeMin,
      runtimeMax,
      providerKey,
      availabilityKey,
      watchRegion,
      sorting,
      order,
    ]
  );

  const getItems = useCallback(
    (response: SearchResponse) => resultItems(response, Boolean(query)),
    [query]
  );

  const { data, items, visible, setVisible, loading, error, moreError, load } =
    usePaginatedResults(restored, fetchPage, getItems, resultKey);
  const countRef = useRef<HTMLParagraphElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  const restoreCountFocus = useRef(false);

  // Watched exclusion is a render-time view; raw pages remain in history.
  const shown = items.filter(
    (item) => item.mediaType !== 'person' && !isHidden(item.mediaType, item.id)
  );
  const remainingPages = Boolean(
    data && data.page < Math.min(data.totalPages, 500)
  );
  const more = Boolean(data && (visible < shown.length || remainingPages));

  const loadMore = () => {
    if (visible < shown.length) {
      setVisible((current) => current + 10);
    } else if (data) {
      load(data.page + 1, Math.min(visible, shown.length));
    }
  };

  useWatchedBackfill({
    needsMore: hideWatched && shown.length < visible && remainingPages,
    progressKey: `${data?.page ?? 0}:${shown.length}`,
    loadMore,
  });

  useLayoutEffect(() => {
    if (restoreCountFocus.current && !more && !loading) {
      countRef.current?.focus();
      restoreCountFocus.current = false;
    }
  }, [more, loading]);

  useLayoutEffect(() => {
    if (data) {
      save({ data, items, visible });
    }
  }, [save, data, items, visible]);

  if (loading && !data && !error) {
    return <ResultsSkeleton />;
  }

  if (error) {
    return (
      <Error
        className="list__container container"
        title={presentApiError(error)?.heading}
        message={presentApiError(error)?.description ?? ''}
        pending={loading}
        actionLabel={i18n.t('ui.try_again')}
        onAction={() => load(1)}
      />
    );
  }

  const buttonLabel = moreError
    ? i18n.t('ui.try_again')
    : i18n.t('ui.show_more');
  let emptyMessage = i18n.t('messages.noResults', { query });

  if (data?.totalResults) {
    emptyMessage = more
      ? i18n.t('ui.no_matching_series_yet_load_more_to_continue')
      : i18n.t('ui.no_matching_series_found');
  }

  return (
    <section
      className="list__container container"
      aria-busy={loading}
      aria-label={i18n.t('ui.series_results')}
    >
      <div className="list__summary" aria-live="polite">
        <p
          ref={countRef}
          tabIndex={-1}
          className="list__loaded visually-hidden"
        >
          {loading ? i18n.t('ui.loading_more_results') : ''}
          {formatNumber(Math.min(visible, shown.length))}{' '}
          {i18n.t('ui.results_loaded')}
        </p>
      </div>
      {(yearFrom || yearTo) && (
        <p className="list__context">
          {i18n.t('ui.first_air_year')} {yearContext}
        </p>
      )}
      {!loading && shown.length === 0 && <p role="status">{emptyMessage}</p>}
      <div className="list__items">
        {shown.slice(0, visible).map((item) => {
          return (
            <SearchResultCard
              key={`${item.mediaType}:${item.id}`}
              item={item}
              headingLevel={headingLevel}
            />
          );
        })}
        {loading && <CardSkeletons count={10} />}
      </div>
      {Boolean(moreError) && (
        <p role="alert">{presentApiError(moreError)?.description}</p>
      )}
      {more && (
        <div className="list__more">
          <button
            ref={moreRef}
            type="button"
            className="btn btn--expand btn--action"
            disabled={loading}
            onClick={() => {
              restoreCountFocus.current =
                document.activeElement === moreRef.current;
              loadMore();
            }}
          >
            {loading ? i18n.t('ui.loading_more_label') : buttonLabel}
          </button>
        </div>
      )}
    </section>
  );
}

// Series browse goes through discovery; text search keeps its single-year filter.
export default function UnifiedList({
  query,
  filters,
  headingLevel,
}: {
  query: string;
  filters: FilterValues;
  headingLevel?: CardHeadingLevel;
}) {
  useTranslation();

  const region = usePreferencesStore((state) => state.preferences.region);

  if (!query && filters.myServices) {
    return (
      <SavedServicesGate region={region}>
        {(savedIds) => (
          <SeriesResults
            query={query}
            filters={filters}
            providerIds={savedIds}
            region={region}
            headingLevel={headingLevel}
          />
        )}
      </SavedServicesGate>
    );
  }

  return (
    <SeriesResults
      query={query}
      filters={filters}
      providerIds={query ? [] : manualProviderIds(filters, region)}
      region={region}
      headingLevel={headingLevel}
    />
  );
}
