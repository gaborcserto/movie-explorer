import type { MovieSortField, MovieSortOrder } from '@movie-explorer/contracts';
import { FaArrowDown } from 'react-icons/fa6';

import { i18n } from '../../../i18n';
import { sortLabel } from '../../../i18n/labels';
import { sortOptions } from '../../../data';
import { sortParams } from '../../../util/apiUtils';
import TooltipButton from '../../tooltip/tooltipButton';

function getSortOptionLabel(option: string, series: boolean) {
  if (option !== 'Release Date') {
    return sortLabel(option);
  }

  return series ? i18n.t('ui.first_air_date') : i18n.t('ui.release_date');
}

// Sort field and direction are independent; changing one keeps the other.
// The arrow rotates to show ascending; the accessible name states the direction.
export default function SortFilter({
  isSearch,
  series,
  sorting,
  order,
  onChange,
}: {
  isSearch: boolean;
  series: boolean;
  sorting: MovieSortField;
  order: MovieSortOrder;
  onChange: (values: {
    sorting?: MovieSortField;
    order?: MovieSortOrder;
  }) => void;
}) {
  if (isSearch) {
    return (
      <section className="filter-section">
        <h3>{i18n.t('ui.sort_by')}</h3>
        <p>{i18n.t('ui.sorted_by_relevance')}</p>
      </section>
    );
  }

  const ascending = order === 'asc';
  const directionLabel = ascending
    ? i18n.t('ui.ascending')
    : i18n.t('ui.descending');

  return (
    <section className="filter-section">
      <h3>{i18n.t('ui.sort_by')}</h3>
      <div className="filter-sort-row">
        <div
          className="filter-sort-options"
          role="group"
          aria-label={i18n.t('ui.sort_by_label')}
        >
          {sortOptions.map((option) => {
            const value = sortParams(option) ?? 'popularity';

            return (
              <button
                key={option}
                type="button"
                className="filter-option"
                aria-pressed={sorting === value}
                onClick={() => onChange({ sorting: value })}
              >
                {getSortOptionLabel(option, series)}
              </button>
            );
          })}
        </div>
        <TooltipButton
          className={`filter-sort-direction${ascending ? ' is-ascending' : ''}`}
          tooltip={directionLabel}
          tooltipAlign="end"
          aria-label={i18n.t('ui.sort_direction_label', {
            direction: directionLabel,
          })}
          onClick={() => onChange({ order: ascending ? 'desc' : 'asc' })}
        >
          <FaArrowDown aria-hidden="true" focusable="false" />
        </TooltipButton>
      </div>
    </section>
  );
}
