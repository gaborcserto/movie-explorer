import { useId } from 'react';

import { i18n } from '../../../i18n';
import RangeControl, { stepBound } from '../../rangeControl';
import type { RangeUpdate } from '../../rangeControl';
import { releaseYearBounds, validYear } from '../filterState';
import { isYearInvalid } from './rangeValidation';

const digitsOnly = (raw: string) => raw.replace(/\D/g, '').slice(0, 4);

// Text search accepts one year, typed or stepped with the arrow keys.
function SingleYearField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (year: string) => void;
}) {
  const inputId = useId();
  const errorId = useId();
  const invalid = isYearInvalid(value);

  return (
    <div className="filter-year-field">
      <label htmlFor={inputId}>{label}</label>
      <input
        id={inputId}
        type="text"
        inputMode="numeric"
        maxLength={4}
        value={value}
        placeholder={i18n.t('ui.any_year')}
        aria-invalid={invalid}
        aria-describedby={invalid ? errorId : undefined}
        onChange={(event) => onChange(digitsOnly(event.target.value))}
        onKeyDown={(event) => {
          if (
            (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') ||
            invalid
          ) {
            return;
          }

          event.preventDefault();
          onChange(
            stepBound(
              value,
              event.key === 'ArrowUp' ? 1 : -1,
              releaseYearBounds(),
              'from'
            )
          );
        }}
      />
      {invalid && (
        <p id={errorId} className="filter-range__error" role="alert">
          {i18n.t('ui.enter_a_year_from_1870_to_9999')}
        </p>
      )}
    </div>
  );
}

export default function ReleaseYearFilter({
  series,
  isSearch,
  yearFrom,
  yearTo,
  onChange,
}: {
  series: boolean;
  isSearch: boolean;
  yearFrom: string;
  yearTo: string;
  onChange: (years: { yearFrom?: string; yearTo?: string }) => void;
}) {
  const heading = (
    <h3>{series ? i18n.t('ui.first_air_date') : i18n.t('ui.release_year')}</h3>
  );

  if (isSearch) {
    // Text search filters by one year, so both bounds mirror a single value.
    return (
      <section className="filter-section">
        {heading}
        <SingleYearField
          label={series ? i18n.t('ui.year') : i18n.t('ui.release_year')}
          value={yearFrom}
          onChange={(year) => onChange({ yearFrom: year, yearTo: year })}
        />
      </section>
    );
  }

  const handleUpdate = (update: RangeUpdate) =>
    onChange(
      'from' in update ? { yearFrom: update.from } : { yearTo: update.to }
    );

  return (
    <section className="filter-section">
      {heading}
      <RangeControl
        bounds={releaseYearBounds()}
        from={yearFrom}
        to={yearTo}
        isValid={validYear}
        sanitize={digitsOnly}
        inputMode="numeric"
        maxLength={4}
        sliderLabels={{
          minimum: i18n.t('ui.minimum_release_year'),
          maximum: i18n.t('ui.maximum_release_year'),
        }}
        inputLabels={{ from: i18n.t('ui.from'), to: i18n.t('ui.to') }}
        messages={{
          invalid: i18n.t('ui.enter_a_year_from_1870_to_9999'),
          reversed: i18n.t('ui.to_year_before_from_year'),
        }}
        onChange={handleUpdate}
      />
    </section>
  );
}
