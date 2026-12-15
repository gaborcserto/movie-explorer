import { i18n } from '../../../i18n';
import RangeControl from '../../rangeControl';
import type { RangeUpdate } from '../../rangeControl';
import { isRatingValue } from './rangeValidation';

// TMDB ratings run 0–10; the outer positions mean "no bound".
const RATING_BOUNDS = { min: 0, max: 10, step: 0.5 };

export default function RatingFilter({
  minimum,
  maximum,
  onChange,
}: {
  minimum: string;
  maximum: string;
  onChange: (rating: { rating?: string; ratingMax?: string }) => void;
}) {
  const handleUpdate = (update: RangeUpdate) =>
    onChange(
      'from' in update ? { rating: update.from } : { ratingMax: update.to }
    );

  return (
    <section className="filter-section">
      <h3>{i18n.t('ui.tmdb_rating')}</h3>
      <RangeControl
        bounds={RATING_BOUNDS}
        from={minimum}
        to={maximum}
        isValid={isRatingValue}
        sanitize={(raw) => raw.replace(',', '.')}
        inputMode="decimal"
        sliderLabels={{
          minimum: i18n.t('ui.minimum_tmdb_rating'),
          maximum: i18n.t('ui.maximum_tmdb_rating'),
        }}
        inputLabels={{ from: i18n.t('ui.from'), to: i18n.t('ui.to') }}
        messages={{
          invalid: i18n.t(
            'ui.enter_a_rating_from_0_5_to_10_in_0_5_increments_or_clear_the_field'
          ),
          reversed: i18n.t('ui.rating_range_reversed'),
        }}
        onChange={handleUpdate}
      />
    </section>
  );
}
