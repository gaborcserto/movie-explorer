import { useTranslation } from 'react-i18next';
import { useId, useState } from 'react';
import { FaArrowRotateLeft, FaCheck } from 'react-icons/fa6';

import { i18n } from '../../../i18n';
import usePreferencesStore from '../../../features/preferences/preferencesStore';
import Drawer from '../../drawer';
import {
  isSeriesGenre,
  manualProviderIds,
  readFilters,
  validYear,
} from '../filterState';
import type { FilterValues } from '../filterState';
import AvailabilityFilter from './availabilityFilter';
import GenreFilter from './genreFilter';
import RatingFilter from './ratingFilter';
import ReleaseYearFilter from './releaseYearFilter';
import RuntimeFilter from './runtimeFilter';
import SortFilter from './sortFilter';
import StreamingFilter from './streamingFilter';
import {
  isInvalidValue,
  isRangeReversed,
  isRatingValue,
  isRuntimeValue,
  isYearInvalid,
} from './rangeValidation';

export default function FilterPanel({
  committed,
  isSearch,
  series = false,
  onApply,
  onClose,
  closing,
}: {
  committed: FilterValues;
  isSearch: boolean;
  series?: boolean;
  onApply: (values: FilterValues) => void;
  onClose: () => void;
  closing: boolean;
}) {
  useTranslation();

  const [draft, setDraft] = useState(committed);
  const region = usePreferencesStore((state) => state.preferences.region);
  const formId = useId();

  const update = (values: Partial<FilterValues>) =>
    setDraft((current) => ({ ...current, ...values }));

  const showGenres = !series || !isSearch;
  const showRating = !series || !isSearch;
  const showRuntime = !isSearch;
  const showStreaming = !isSearch;

  const yearInvalid =
    isYearInvalid(draft.yearFrom) ||
    isYearInvalid(draft.yearTo) ||
    isRangeReversed(draft.yearFrom, draft.yearTo, validYear);
  const ratingInvalid =
    showRating &&
    (isInvalidValue(draft.rating, isRatingValue) ||
      isInvalidValue(draft.ratingMax, isRatingValue) ||
      isRangeReversed(draft.rating, draft.ratingMax, isRatingValue));
  const runtimeInvalid =
    showRuntime &&
    (isInvalidValue(draft.runtimeMin, isRuntimeValue) ||
      isInvalidValue(draft.runtimeMax, isRuntimeValue) ||
      isRangeReversed(draft.runtimeMin, draft.runtimeMax, isRuntimeValue));
  const invalidFilters = yearInvalid || ratingInvalid || runtimeInvalid;

  const handleGenresChange = (genres: string[]) => {
    if (series) {
      update({ seriesGenre: genres.filter(isSeriesGenre) });
    } else {
      update({ filter: genres });
    }
  };

  const handleStreamingChange = ({
    myServices,
    providers,
  }: {
    myServices?: boolean;
    providers?: number[];
  }) => {
    update({
      ...(myServices !== undefined && { myServices }),
      ...(providers !== undefined && {
        providers,
        providerRegion: region,
      }),
    });
  };

  const handleSubmit = () => {
    if (invalidFilters) {
      return;
    }

    // Saved My Services are resolved at request time, so only the flag is applied.
    onApply(
      draft.myServices ? { ...draft, providers: [], providerRegion: '' } : draft
    );
  };

  const footer = (
    <div className="filter-panel__footer">
      <div>
        <button
          type="button"
          onClick={() => setDraft(readFilters(new URLSearchParams(), isSearch))}
        >
          <FaArrowRotateLeft aria-hidden="true" />
          {i18n.t('ui.reset')}
        </button>
        <button
          className="filter-panel__apply"
          type="submit"
          form={formId}
          disabled={invalidFilters}
        >
          <FaCheck aria-hidden="true" />
          {i18n.t('ui.apply')}
        </button>
      </div>
    </div>
  );

  return (
    <Drawer
      open={!closing}
      title={i18n.t('ui.filters_sort')}
      onClose={onClose}
      footer={footer}
    >
      <div className="filter-panel">
        <form
          id={formId}
          onSubmit={(event) => {
            event.preventDefault();
            handleSubmit();
          }}
        >
          {showGenres && (
            <GenreFilter
              series={series}
              selectedGenres={series ? draft.seriesGenre : draft.filter}
              onChange={handleGenresChange}
            />
          )}
          <ReleaseYearFilter
            series={series}
            isSearch={isSearch}
            yearFrom={draft.yearFrom}
            yearTo={draft.yearTo}
            onChange={update}
          />
          {showRating && (
            <RatingFilter
              minimum={draft.rating}
              maximum={draft.ratingMax}
              onChange={update}
            />
          )}
          {showRuntime && (
            <RuntimeFilter
              series={series}
              minimum={draft.runtimeMin}
              maximum={draft.runtimeMax}
              onChange={update}
            />
          )}
          {showStreaming && (
            <>
              <StreamingFilter
                region={region}
                myServices={draft.myServices}
                providers={manualProviderIds(draft, region)}
                onChange={handleStreamingChange}
              />
              <AvailabilityFilter
                selected={draft.availability}
                onChange={(availability) => update({ availability })}
              />
            </>
          )}
          <SortFilter
            isSearch={isSearch}
            series={series}
            sorting={draft.sorting}
            order={draft.order}
            onChange={update}
          />
        </form>
      </div>
    </Drawer>
  );
}
