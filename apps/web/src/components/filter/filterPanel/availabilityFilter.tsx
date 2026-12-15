import { useId } from 'react';
import type { WatchMonetizationType } from '@movie-explorer/contracts';

import { i18n } from '../../../i18n';
import { availabilityLabel } from '../../../i18n/labels';
import { watchMonetizationTypes } from '../filterState';

// Availability types are TMDB monetization values in the selected region; they
// are not inferred from provider names or logos. Several can be selected at once.
export default function AvailabilityFilter({
  selected,
  onChange,
}: {
  selected: readonly WatchMonetizationType[];
  onChange: (types: WatchMonetizationType[]) => void;
}) {
  const groupId = useId();

  const toggle = (type: WatchMonetizationType) => {
    const next = selected.includes(type)
      ? selected.filter((item) => item !== type)
      : [...selected, type];

    onChange(watchMonetizationTypes.filter((item) => next.includes(item)));
  };

  return (
    <section className="filter-section">
      <h3 id={groupId}>{i18n.t('ui.availability_type')}</h3>
      <div className="filter-options" role="group" aria-labelledby={groupId}>
        {watchMonetizationTypes.map((type) => (
          <button
            type="button"
            key={type}
            className="filter-option"
            aria-pressed={selected.includes(type)}
            onClick={() => toggle(type)}
          >
            {availabilityLabel(type)}
          </button>
        ))}
      </div>
    </section>
  );
}
