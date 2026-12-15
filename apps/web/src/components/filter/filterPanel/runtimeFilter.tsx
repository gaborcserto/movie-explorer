import { i18n } from '../../../i18n';
import RangeControl from '../../rangeControl';
import type { RangeUpdate } from '../../rangeControl';
import { RUNTIME_MAXIMUM } from '../filterState';
import { isRuntimeValue } from './rangeValidation';

// Minutes from 0 to 300 in one-minute steps. The outer positions mean "no bound",
// so longer films are never excluded by the scale itself.
const RUNTIME_BOUNDS = { min: 0, max: 300, step: 1 };

// Movie runtime only: TMDB episode runtime is not comparable, so series omit it.
export default function RuntimeFilter({
  minimum,
  maximum,
  onChange,
}: {
  minimum: string;
  maximum: string;
  onChange: (runtime: { runtimeMin?: string; runtimeMax?: string }) => void;
}) {
  const handleUpdate = (update: RangeUpdate) =>
    onChange(
      'from' in update ? { runtimeMin: update.from } : { runtimeMax: update.to }
    );

  return (
    <section className="filter-section">
      <h3>{i18n.t('ui.runtime_minutes')}</h3>
      <RangeControl
        bounds={RUNTIME_BOUNDS}
        from={minimum}
        to={maximum}
        isValid={isRuntimeValue}
        sanitize={(raw) => raw.replace(/\D/g, '')}
        inputMode="numeric"
        maxLength={4}
        sliderLabels={{
          minimum: i18n.t('ui.minimum_runtime'),
          maximum: i18n.t('ui.maximum_runtime'),
        }}
        inputLabels={{ from: i18n.t('ui.from'), to: i18n.t('ui.to') }}
        messages={{
          invalid: i18n.t('ui.enter_runtime_minutes', { max: RUNTIME_MAXIMUM }),
          reversed: i18n.t('ui.runtime_range_reversed'),
        }}
        onChange={handleUpdate}
      />
    </section>
  );
}
