import { useTranslation } from 'react-i18next';
import { useId, useState } from 'react';
import { FaSortAmountDown, FaSortAmountUp } from 'react-icons/fa';
import {
  FaStar,
  FaArrowDownWideShort,
  FaArrowRotateLeft,
  FaCheck,
  FaXmark,
} from 'react-icons/fa6';

import { genreLabel, sortLabel } from '../../../i18n/labels';
import { i18n } from '../../../i18n';
import { genresFilter, sortOptions } from '../../../data';
import { sortParams } from '../../../util/apiUtils';
import { readFilters, validYear, seriesGenres } from '../filterState';
import type { FilterValues } from '../filterState';
import Drawer from '../../drawer';
import YearFilter from './yearFilter';

function getSortOptionLabel(option: string) {
  if (option !== 'Release Date') {
    return sortLabel(option);
  }

  return i18n.t('ui.date');
}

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
  const ratingId = useId();
  const formId = useId();

  const update = (values: Partial<FilterValues>) =>
    setDraft((current) => ({ ...current, ...values }));

  const selectedGenres: string[] = series ? draft.seriesGenre : draft.filter;
  const availableGenres: readonly string[] = series
    ? seriesGenres
    : genresFilter;

  const handleRemoveGenre = (genre: string) => {
    update(
      series
        ? { seriesGenre: draft.seriesGenre.filter((item) => item !== genre) }
        : { filter: draft.filter.filter((item) => item !== genre) }
    );
  };

  const handleSelectGenre = (genre: string) => {
    if (series) {
      const seriesGenre = seriesGenres.find((item) => item === genre);

      if (seriesGenre && !draft.seriesGenre.includes(seriesGenre)) {
        update({ seriesGenre: [...draft.seriesGenre, seriesGenre] });
      }
    } else if (!draft.filter.includes(genre)) {
      update({ filter: [...draft.filter, genre] });
    }
  };

  const invalidYear = Boolean(draft.year && !validYear(draft.year));
  const ratingNumber = Number(draft.rating);
  const validRating =
    !draft.rating ||
    (Number.isFinite(ratingNumber) &&
      ratingNumber >= 0.5 &&
      ratingNumber <= 10 &&
      ratingNumber * 2 === Math.round(ratingNumber * 2));
  const invalidRating = Boolean(draft.rating && !validRating);

  const invalidFilters = invalidYear || invalidRating;

  const footer = (
    <div className="filter-panel__footer">
      <p>{i18n.t('ui.reset_changes_the_draft_apply_updates_results')}</p>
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
            if (!invalidFilters) {
              onApply(draft);
            }
          }}
        >
          {(!series || !isSearch) && (
            <section className="filter-section">
              <h3>{i18n.t('ui.genre')}</h3>
              <div className="filter-genres" aria-label={i18n.t('ui.genres')}>
                <div
                  className={`filter-genres__selected${selectedGenres.length ? '' : ' is-empty'}`}
                  role="group"
                  aria-label={i18n.t('ui.selected_genres')}
                >
                  {selectedGenres.map((genre) => (
                    <span
                      className="filter-genre-chip is-selected"
                      key={genreLabel(genre)}
                    >
                      {genreLabel(genre)}
                      <button
                        type="button"
                        aria-label={i18n.t('messages.removeGenre', {
                          genre: genreLabel(genre),
                        })}
                        onClick={() => handleRemoveGenre(genre)}
                      >
                        <FaXmark aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                </div>
                <div
                  className="filter-genres__available"
                  role="group"
                  aria-label={i18n.t('ui.available_genres')}
                >
                  {availableGenres
                    .filter((genre) => !selectedGenres.includes(genre))
                    .map((genre) => (
                      <button
                        type="button"
                        key={genreLabel(genre)}
                        className="filter-genre-link"
                        aria-label={i18n.t('messages.selectGenre', {
                          genre: genreLabel(genre),
                        })}
                        onClick={() => handleSelectGenre(genre)}
                      >
                        {genreLabel(genre)}
                      </button>
                    ))}
                </div>
              </div>
            </section>
          )}
          <YearFilter
            series={series}
            year={draft.year}
            invalid={invalidYear}
            onChange={(year) => update({ year })}
          />
          {(!series || !isSearch) && (
            <section className="filter-section">
              <div className="filter-rating__heading">
                <h3>
                  <FaStar aria-hidden="true" />
                  {i18n.t('ui.minimum_rating')}
                </h3>
                <input
                  id={`${ratingId}-value`}
                  type="text"
                  inputMode="decimal"
                  className="filter-rating__input"
                  value={draft.rating}
                  placeholder={i18n.t('ui.any')}
                  aria-label={i18n.t('ui.minimum_tmdb_rating')}
                  aria-invalid={invalidRating}
                  aria-describedby={
                    invalidRating ? `${ratingId}-error` : undefined
                  }
                  onChange={(event) =>
                    update({ rating: event.target.value.replace(',', '.') })
                  }
                  onKeyDown={(event) => {
                    if (
                      (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') ||
                      invalidRating
                    ) {
                      return;
                    }

                    event.preventDefault();

                    const currentRating = draft.rating
                      ? Number(draft.rating)
                      : 0;
                    const step = event.key === 'ArrowUp' ? 0.5 : -0.5;
                    const nextRating = Math.min(
                      10,
                      Math.max(0, currentRating + step)
                    );

                    update({
                      rating: nextRating === 0 ? '' : String(nextRating),
                    });
                  }}
                />
              </div>
              <input
                id={ratingId}
                className="filter-rating__slider"
                type="range"
                min="0"
                max="10"
                step="0.5"
                value={validRating ? draft.rating || '0' : '0'}
                aria-label={i18n.t('ui.minimum_tmdb_rating_slider')}
                aria-valuetext={
                  draft.rating && validRating
                    ? i18n.t('messages.minimumRating', { rating: draft.rating })
                    : i18n.t('ui.any_rating')
                }
                onChange={(event) =>
                  update({
                    rating:
                      event.target.value === '0' ? '' : event.target.value,
                  })
                }
              />
              <div className="filter-rating__scale" aria-hidden="true">
                <span>{i18n.t('ui.any')}</span>
                <span>10</span>
              </div>
              {invalidRating && (
                <p
                  id={`${ratingId}-error`}
                  className="filter-rating__error"
                  role="alert"
                >
                  {i18n.t(
                    'ui.enter_a_rating_from_0_5_to_10_in_0_5_increments_or_clear_the_field'
                  )}
                </p>
              )}
            </section>
          )}
          <section className="filter-section">
            <h3>
              <FaArrowDownWideShort aria-hidden="true" />
              {i18n.t('ui.sort_by')}
            </h3>
            {isSearch ? (
              <p>{i18n.t('ui.sorted_by_relevance')}</p>
            ) : (
              <div
                className="filter-sort-options"
                role="group"
                aria-label={i18n.t('ui.sort_by_label')}
              >
                {sortOptions.map((option) => {
                  const sorting = sortParams(option) ?? 'popularity';

                  return (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={draft.sorting === sorting}
                      onClick={() => update({ sorting })}
                    >
                      {getSortOptionLabel(option)}
                    </button>
                  );
                })}
              </div>
            )}
          </section>
          {!isSearch && (
            <section className="filter-section">
              <div className="filter-sort-heading">
                <h3>{i18n.t('ui.sort_direction')}</h3>
                <div
                  className="filter-sort-direction"
                  role="group"
                  aria-label={i18n.t('ui.sort_direction_label')}
                >
                  {(['asc', 'desc'] as const).map((order) => (
                    <button
                      key={order}
                      type="button"
                      aria-pressed={draft.order === order}
                      aria-label={
                        order === 'asc'
                          ? i18n.t('ui.ascending')
                          : i18n.t('ui.descending')
                      }
                      onClick={() => update({ order })}
                    >
                      {order === 'asc' ? (
                        <FaSortAmountUp aria-hidden="true" />
                      ) : (
                        <FaSortAmountDown aria-hidden="true" />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </section>
          )}
        </form>
      </div>
    </Drawer>
  );
}
