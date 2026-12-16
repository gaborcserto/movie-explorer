import { useTranslation } from 'react-i18next';
import { useCallback, useMemo } from 'react';
import type { MovieSummary } from '@movie-explorer/contracts';

import './list.scss';
import { useParams, useSearchParams } from 'react-router';
import { FaXmark } from 'react-icons/fa6';

import { availabilityLabel, genreLabel, sortLabel } from '../../i18n/labels';
import { i18n } from '../../i18n';
import presentApiError from '../../util/errorPresentation';
import Card from '../card';
import type { CardHeadingLevel } from '../card';
import Error from '../../layouts/error';
import { ResultsSkeleton, CardSkeletons } from '../skeleton';
import { defaultSortOrder, sortParams } from '../../util/apiUtils';
import type { URLParams } from '../../types';
import usePreferencesStore from '../../features/preferences/preferencesStore';
import useWatchedVisibility from '../../features/library/watchedVisibility';
import { movieHistorySignature, useSearchHistory } from './useSearchHistory';
import useMovieResults from './hooks/useMovieResults';
import useWatchedBackfill from './hooks/useWatchedBackfill';
import SavedServicesGate from './savedServicesGate';
import {
  FILTER_PARAM_KEYS,
  manualProviderIds,
  readFilters,
} from '../filter/filterState';
import type { FilterValues } from '../filter/filterState';

const BADGE_PARAMS: Record<string, readonly string[]> = {
  year: ['year', 'yearFrom', 'yearTo'],
  rating: ['rating', 'ratingMax'],
  runtime: ['runtimeMin', 'runtimeMax'],
  providers: ['providers', 'providerRegion'],
  services: ['services'],
  availability: ['availability'],
};

// Parameters for the movie list request. Unset browse filters are omitted so the
// request reflects only active constraints; text search keeps its single year.
function movieQueryParams(
  filters: FilterValues,
  providerIds: number[],
  region: string,
  searchQuery: string | undefined
): URLParams {
  const isSearch = Boolean(searchQuery);
  const genres = filters.filter;
  const params: URLParams = {
    search: searchQuery,
    sort: isSearch ? null : filters.sorting,
    sortOrder: isSearch ? null : filters.order,
    genres: genres.length > 1 ? genres : (genres[0] ?? null),
    releaseYear: isSearch ? filters.yearFrom || null : null,
    minimumRating: filters.rating || null,
  };

  if (isSearch) {
    return params;
  }

  const usesWatchFilters =
    providerIds.length > 0 || filters.availability.length > 0;

  return {
    ...params,
    ...(filters.yearFrom !== '' && { releaseYearFrom: filters.yearFrom }),
    ...(filters.yearTo !== '' && { releaseYearTo: filters.yearTo }),
    ...(filters.ratingMax !== '' && { maximumRating: filters.ratingMax }),
    ...(filters.runtimeMin !== '' && { runtimeMin: filters.runtimeMin }),
    ...(filters.runtimeMax !== '' && { runtimeMax: filters.runtimeMax }),
    ...(providerIds.length > 0 && { providers: providerIds }),
    ...(filters.availability.length > 0 && {
      monetization: filters.availability,
    }),
    ...(usesWatchFilters && { watchRegion: region }),
  };
}

function filterParamsOf(params: URLSearchParams) {
  const filterParams = new URLSearchParams();

  FILTER_PARAM_KEYS.forEach((key) =>
    params.getAll(key).forEach((value) => filterParams.append(key, value))
  );

  return filterParams;
}

function providerIdsFromKey(key: string) {
  return key ? key.split(',').map(Number) : [];
}

function filterYearLabel(from: string, to: string) {
  if (from && to) {
    return from === to ? from : i18n.t('messages.rangeBadge', { from, to });
  }

  if (from) {
    return i18n.t('messages.fromBadge', { value: from });
  }

  return to ? i18n.t('messages.upToBadge', { value: to }) : '';
}

function filterRatingLabel(minimum: string, maximum: string) {
  if (minimum && maximum) {
    return i18n.t('messages.rangeBadge', { from: minimum, to: maximum });
  }

  if (minimum) {
    return i18n.t('messages.ratingBadge', { rating: minimum });
  }

  return maximum ? i18n.t('messages.upToBadge', { value: maximum }) : '';
}

function filterRuntimeLabel(minimum: string, maximum: string) {
  if (minimum && maximum) {
    return i18n.t('messages.runtimeRangeBadge', { from: minimum, to: maximum });
  }

  if (minimum) {
    return i18n.t('messages.runtimeFromBadge', { minutes: minimum });
  }

  return maximum
    ? i18n.t('messages.runtimeUpToBadge', { minutes: maximum })
    : '';
}

function MovieResults({
  headingLevel,
  filters,
  providerIds,
  region,
}: {
  headingLevel?: CardHeadingLevel;
  filters: FilterValues;
  providerIds: number[];
  region: string;
}) {
  useTranslation();

  const history = useSearchHistory();
  const { searchQuery } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { hideWatched, isHidden } = useWatchedVisibility();

  const isHiddenMovie = useCallback(
    (movie: MovieSummary) => isHidden('movie', movie.id),
    [isHidden]
  );

  const filterKey = filterParamsOf(searchParams).toString();
  const providerKey = providerIds.join(',');
  const signature = JSON.stringify([
    movieHistorySignature(searchQuery, searchParams),
    providerKey,
  ]);

  // Keyed by filter parameters only: switching view or other unrelated URL state
  // must not produce a new request object and refetch the list.
  const params = useMemo(
    () =>
      movieQueryParams(
        readFilters(new URLSearchParams(filterKey), Boolean(searchQuery)),
        providerIdsFromKey(providerKey),
        region,
        searchQuery
      ),
    [filterKey, providerKey, region, searchQuery]
  );

  const {
    moviesData,
    movies,
    visibleMovieCount,
    loadingData,
    loadingMore,
    errorData,
    loadMoreError,
    loadInitialMovies,
    loadMore,
  } = useMovieResults(params, signature, history?.movies, isHiddenMovie);

  const remainingPages = Boolean(
    moviesData && moviesData.page < Math.min(moviesData.totalPages, 500)
  );

  useWatchedBackfill({
    needsMore:
      hideWatched && movies.length < visibleMovieCount && remainingPages,
    progressKey: `${moviesData?.page ?? 0}:${movies.length}`,
    loadMore,
  });

  const capitalizeFirstLetter = (data: string) =>
    genreLabel(data.charAt(0).toUpperCase() + data.slice(1));

  const genreValues = filters.filter;

  const getEmptyMessage = () => {
    if (
      searchQuery &&
      (genreValues.length || filters.rating) &&
      moviesData?.totalResults
    ) {
      return moviesData.page < Math.min(moviesData.totalPages, 500)
        ? i18n.t('ui.no_matching_movies_yet_load_more_to_continue')
        : i18n.t('ui.no_matching_movies_found');
    }

    const genre = genreValues.length
      ? genreValues.map(capitalizeFirstLetter).join(i18n.t('ui.or'))
      : null;

    if (searchQuery && genre) {
      return i18n.t('messages.noMoviesGenreQuery', {
        query: searchQuery,
        genre,
      });
    }

    if (searchQuery) {
      return i18n.t('messages.noMoviesQuery', { query: searchQuery });
    }

    if (genre) {
      return i18n.t('messages.noMoviesGenre', { genre });
    }

    return i18n.t('ui.no_movies_available');
  };

  if (loadingData && !errorData) {
    return <ResultsSkeleton />;
  }

  if (errorData) {
    return (
      <Error
        title={presentApiError(errorData)?.heading}
        message={presentApiError(errorData)?.description ?? ''}
        className="list__container container list__container--error"
        pending={loadingData}
        actionLabel={i18n.t('ui.try_again')}
        onAction={() => loadInitialMovies(true)}
      />
    );
  }

  const hasMore = Boolean(
    moviesData &&
    (visibleMovieCount < movies.length ||
      moviesData.page < Math.min(moviesData.totalPages, 500))
  );

  const visibleMovies = movies.slice(0, visibleMovieCount);

  const sorting = sortParams(filters.sorting);
  const yearLabel = filterYearLabel(filters.yearFrom, filters.yearTo);
  const ratingLabel = filterRatingLabel(filters.rating, filters.ratingMax);
  const runtimeLabel = filterRuntimeLabel(
    filters.runtimeMin,
    filters.runtimeMax
  );
  const badges = [
    ...(genreValues.length
      ? genreValues.map((value) => ({
          key: `filter:${value}`,
          filter: value,
          label: capitalizeFirstLetter(value),
        }))
      : []),
    ...(yearLabel ? [{ key: 'year', label: yearLabel }] : []),
    ...(ratingLabel ? [{ key: 'rating', label: ratingLabel }] : []),
    ...(runtimeLabel ? [{ key: 'runtime', label: runtimeLabel }] : []),
    ...(filters.myServices
      ? [{ key: 'services', label: i18n.t('ui.use_my_services') }]
      : []),
    ...(!filters.myServices && providerIds.length
      ? [
          {
            key: 'providers',
            label: i18n.t('messages.servicesBadge', {
              count: providerIds.length,
            }),
          },
        ]
      : []),
    ...(filters.availability.length
      ? [
          {
            key: 'availability',
            label: filters.availability.map(availabilityLabel).join(', '),
          },
        ]
      : []),
    ...(!searchQuery && sorting && sorting !== 'popularity'
      ? [
          {
            key: 'sorting',
            label: i18n.t('messages.sortBadge', { sort: sortLabel(sorting) }),
          },
        ]
      : []),
    ...(!searchQuery &&
    sorting &&
    filters.order &&
    filters.order !== defaultSortOrder(sorting)
      ? [
          {
            key: 'order',
            label: i18n.t('messages.orderBadge', {
              order:
                filters.order === 'asc'
                  ? i18n.t('ui.ascending')
                  : i18n.t('ui.descending'),
            }),
          },
        ]
      : []),
  ];

  const handleRemoveBadge = (key: string, genreValue?: string) => {
    const next = new URLSearchParams(searchParams);

    if (genreValue) {
      const remaining = genreValues.filter((value) => value !== genreValue);
      next.delete('filter');

      if (remaining.length) {
        next.set('filter', remaining.join(','));
      }
    } else if (key === 'sorting') {
      next.set('sorting', 'popularity');
    } else {
      (BADGE_PARAMS[key] ?? [key]).forEach((param) => next.delete(param));
    }

    setSearchParams(next);
  };

  const handleClearFilters = () => {
    const next = new URLSearchParams(searchParams);

    FILTER_PARAM_KEYS.forEach((key) => next.delete(key));
    setSearchParams(next);
  };

  return (
    <section className="list__container container" aria-busy={loadingMore}>
      {loadingMore && (
        <span role="status" className="visually-hidden">
          {i18n.t('ui.loading_more_movies')}
        </span>
      )}
      {badges.length > 0 && (
        <div
          className="active-filters"
          aria-label={i18n.t('ui.applied_movie_filters')}
        >
          {badges.map((badge) => {
            const badgeGenre = 'filter' in badge ? badge.filter : undefined;

            return (
              <button
                type="button"
                className="active-filters__badge"
                key={badge.key}
                aria-label={i18n.t(
                  badgeGenre
                    ? 'messages.removeGenreFilter'
                    : 'messages.removeFilter',
                  { label: badge.label }
                )}
                onClick={() => handleRemoveBadge(badge.key, badgeGenre)}
              >
                {badge.label}
                <FaXmark aria-hidden="true" />
              </button>
            );
          })}
          {badges.length > 1 && (
            <button
              type="button"
              className="active-filters__clear"
              onClick={handleClearFilters}
            >
              {i18n.t('ui.clear_all')}
            </button>
          )}
        </div>
      )}
      <div className="list__summary" aria-live="polite">
        <p className="list__loaded visually-hidden">
          {i18n.t(
            searchQuery && (genreValues.length > 0 || filters.rating)
              ? 'messages.matchingLoaded'
              : 'messages.loadedCount',
            {
              count: visibleMovies.length,
              kind: i18n.t('nouns.movies', { count: visibleMovies.length }),
            }
          )}
        </p>
        {searchQuery && (
          <p className="list__context">
            {i18n.t('ui.search')} <strong>&quot;{searchQuery}&quot;</strong>
          </p>
        )}
      </div>
      {movies.length === 0 && (
        <div className="list__state" role="status">
          {getEmptyMessage()}
        </div>
      )}
      <div className="list__items">
        {visibleMovies.map((movie, index) => (
          <Card
            key={movie.id}
            movie={movie}
            libraryMedia={{ mediaType: 'movie' }}
            loading={index === 0 ? 'eager' : 'lazy'}
            headingLevel={headingLevel}
          />
        ))}
        {loadingMore && <CardSkeletons count={10} />}
      </div>
      {Boolean(loadMoreError) && (
        <div className="list__more-error" role="alert">
          <span>{presentApiError(loadMoreError)?.description}</span>
          <button
            type="button"
            className="btn btn--outline"
            disabled={loadingMore}
            onClick={loadMore}
          >
            {i18n.t('ui.try_again')}
          </button>
        </div>
      )}
      {hasMore && !loadMoreError && (
        <div className="list__more">
          <button
            type="button"
            className="btn btn--expand btn--action"
            disabled={loadingMore}
            onClick={loadMore}
          >
            {loadingMore ? i18n.t('ui.loading_more') : i18n.t('ui.show_more')}
          </button>
        </div>
      )}
    </section>
  );
}

function List({ headingLevel }: { headingLevel?: CardHeadingLevel }) {
  useTranslation();

  const { searchQuery } = useParams();
  const [searchParams] = useSearchParams();
  const region = usePreferencesStore((state) => state.preferences.region);
  const filters = readFilters(searchParams, Boolean(searchQuery));

  if (filters.myServices) {
    return (
      <SavedServicesGate region={region}>
        {(savedIds) => (
          <MovieResults
            headingLevel={headingLevel}
            filters={filters}
            providerIds={savedIds}
            region={region}
          />
        )}
      </SavedServicesGate>
    );
  }

  return (
    <MovieResults
      headingLevel={headingLevel}
      filters={filters}
      providerIds={manualProviderIds(filters, region)}
      region={region}
    />
  );
}

export default List;
