import { useId } from 'react';
import type { KeyboardEvent } from 'react';

import { i18n } from '../../i18n';
import {
  isUnrestrictedEdge,
  sliderPosition,
  stepBound,
  type RangeBounds,
  type RangeEdge,
} from './rangeBounds';
import './rangeControl.scss';

export type RangeUpdate = { from: string } | { to: string };

const THUMB_INSET = 10;

// Dual-thumb range with editable From and To fields kept in sync. Both inputs
// stay native range controls, so mouse, touch and keyboard work without a library.
export default function RangeControl({
  bounds,
  from,
  to,
  isValid,
  sanitize,
  inputMode,
  maxLength,
  sliderLabels,
  inputLabels,
  messages,
  onChange,
}: {
  bounds: RangeBounds;
  from: string;
  to: string;
  isValid: (text: string) => boolean;
  sanitize: (raw: string) => string;
  inputMode: 'decimal' | 'numeric';
  maxLength?: number;
  sliderLabels: { minimum: string; maximum: string };
  inputLabels: { from: string; to: string };
  messages: { invalid: string; reversed: string };
  onChange: (update: RangeUpdate) => void;
}) {
  const fromId = useId();
  const toId = useId();
  const errorId = useId();

  const fromInvalid = from !== '' && !isValid(from);
  const toInvalid = to !== '' && !isValid(to);
  const reversed =
    !fromInvalid &&
    !toInvalid &&
    from !== '' &&
    to !== '' &&
    Number(from) > Number(to);
  const error = fromInvalid || toInvalid ? messages.invalid : null;

  const minimumPosition = sliderPosition(from, 'from', bounds);
  const maximumPosition = sliderPosition(to, 'to', bounds);

  const percent = (value: number) =>
    ((value - bounds.min) / (bounds.max - bounds.min)) * 100;

  // Handles cannot cross: each slider is limited by the other's position.
  const handleMinimum = (raw: string) => {
    const value = Math.min(Number(raw), maximumPosition);

    onChange({
      from: isUnrestrictedEdge('from', value, bounds) ? '' : String(value),
    });
  };

  const handleMaximum = (raw: string) => {
    const value = Math.max(Number(raw), minimumPosition);

    onChange({
      to: isUnrestrictedEdge('to', value, bounds) ? '' : String(value),
    });
  };

  const valueText = (text: string) => (text === '' ? i18n.t('ui.any') : text);

  const handleStep = (
    event: KeyboardEvent<HTMLInputElement>,
    edge: RangeEdge,
    text: string,
    invalid: boolean
  ) => {
    if ((event.key !== 'ArrowUp' && event.key !== 'ArrowDown') || invalid) {
      return;
    }

    event.preventDefault();

    const next = stepBound(
      text,
      event.key === 'ArrowUp' ? 1 : -1,
      bounds,
      edge
    );

    onChange(edge === 'from' ? { from: next } : { to: next });
  };

  return (
    <div className="range-control">
      <div className="range-control__track">
        <div className="range-control__rail" />
        <div
          className="range-control__selected"
          style={{
            left: `calc(${THUMB_INSET}px + (100% - ${THUMB_INSET * 2}px) * ${percent(minimumPosition) / 100})`,
            width: `calc((100% - ${THUMB_INSET * 2}px) * ${(percent(maximumPosition) - percent(minimumPosition)) / 100})`,
          }}
        />
        <input
          type="range"
          className="range-control__thumb"
          min={bounds.min}
          max={bounds.max}
          step={bounds.step}
          value={minimumPosition}
          aria-label={sliderLabels.minimum}
          aria-valuetext={valueText(from)}
          style={{
            zIndex: minimumPosition > (bounds.min + bounds.max) / 2 ? 2 : 1,
          }}
          onChange={(event) => handleMinimum(event.target.value)}
        />
        <input
          type="range"
          className="range-control__thumb"
          min={bounds.min}
          max={bounds.max}
          step={bounds.step}
          value={maximumPosition}
          aria-label={sliderLabels.maximum}
          aria-valuetext={valueText(to)}
          onChange={(event) => handleMaximum(event.target.value)}
        />
      </div>
      <div className="range-control__inputs">
        <div className="range-control__field">
          <label htmlFor={fromId}>{inputLabels.from}</label>
          <input
            id={fromId}
            type="text"
            inputMode={inputMode}
            maxLength={maxLength}
            value={from}
            placeholder={i18n.t('ui.any')}
            aria-invalid={fromInvalid || reversed}
            aria-describedby={error || reversed ? errorId : undefined}
            onChange={(event) =>
              onChange({ from: sanitize(event.target.value) })
            }
            onKeyDown={(event) => handleStep(event, 'from', from, fromInvalid)}
          />
        </div>
        <div className="range-control__field">
          <label htmlFor={toId}>{inputLabels.to}</label>
          <input
            id={toId}
            type="text"
            inputMode={inputMode}
            maxLength={maxLength}
            value={to}
            placeholder={i18n.t('ui.any')}
            aria-invalid={toInvalid || reversed}
            aria-describedby={error || reversed ? errorId : undefined}
            onChange={(event) => onChange({ to: sanitize(event.target.value) })}
            onKeyDown={(event) => handleStep(event, 'to', to, toInvalid)}
          />
        </div>
      </div>
      {(error || reversed) && (
        <p id={errorId} className="range-control__error" role="alert">
          {reversed ? messages.reversed : error}
        </p>
      )}
    </div>
  );
}
