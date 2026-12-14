import { useEffect, useId, useRef, useState } from 'react';
import { FaCalendarDays } from 'react-icons/fa6';

import { i18n } from '../../../i18n';
import { validYear } from '../filterState';

const FIRST_YEAR = 1874;
const YEARS_PER_PAGE = 12;

export default function YearFilter({
  series,
  year,
  invalid,
  onChange,
}: {
  series: boolean;
  year: string;
  invalid: boolean;
  onChange: (year: string) => void;
}) {
  const yearId = useId();
  const yearListId = useId();
  const yearInput = useRef<HTMLInputElement>(null);
  const yearTrigger = useRef<HTMLButtonElement>(null);
  const yearPicker = useRef<HTMLDivElement>(null);
  const yearList = useRef<HTMLDivElement>(null);
  const [yearPickerOpen, setYearPickerOpen] = useState(false);
  const [yearPickerReady, setYearPickerReady] = useState(false);
  const [yearPickerPlacement, setYearPickerPlacement] = useState<
    'bottom' | 'top'
  >('bottom');
  const [yearPickerMaxHeight, setYearPickerMaxHeight] = useState<number>();
  const [earlierYearPage, setEarlierYearPage] = useState(0);

  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: YEARS_PER_PAGE }, (_, index) =>
    String(currentYear - earlierYearPage * YEARS_PER_PAGE - index)
  ).filter((option) => Number(option) >= FIRST_YEAR);

  useEffect(() => {
    if (!yearPickerOpen) {
      return undefined;
    }

    const updatePlacement = () => {
      const trigger = yearTrigger.current;
      const list = yearList.current;
      const picker = yearPicker.current;

      if (!trigger || !list || !picker) {
        return;
      }

      const bounds = trigger.getBoundingClientRect();
      const contentBounds = picker
        .closest<HTMLElement>('.drawer__content')
        ?.getBoundingClientRect();
      const preferredHeight = Math.min(window.innerHeight * 0.4, 320);
      const dropdownHeight = Math.min(list.scrollHeight, preferredHeight);
      const drawerSpaceAbove = contentBounds?.height
        ? bounds.top - contentBounds.top - 8
        : Number.POSITIVE_INFINITY;
      const drawerSpaceBelow = contentBounds?.height
        ? contentBounds.bottom - bounds.bottom - 8
        : Number.POSITIVE_INFINITY;
      const spaceAbove = Math.max(
        0,
        Math.min(bounds.top - 8, drawerSpaceAbove)
      );
      const spaceBelow = Math.max(
        0,
        Math.min(window.innerHeight - bounds.bottom - 8, drawerSpaceBelow)
      );
      const placement =
        spaceBelow < dropdownHeight && spaceAbove >= dropdownHeight
          ? 'top'
          : 'bottom';
      const availableSpace = placement === 'top' ? spaceAbove : spaceBelow;

      setYearPickerPlacement(placement);
      setYearPickerMaxHeight(
        Math.max(0, Math.min(preferredHeight, availableSpace))
      );
      setYearPickerReady(true);
    };

    // Pointer presses and focus moves outside the picker both dismiss it.
    const closeOnOutsideTarget = (event: Event) => {
      if (
        event.target instanceof Node &&
        !yearPicker.current?.contains(event.target)
      ) {
        setYearPickerOpen(false);
      }
    };

    const closeOnKeyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setYearPickerOpen(false);
        yearTrigger.current?.focus();
      }
    };

    yearPicker.current?.scrollIntoView?.({ block: 'nearest' });
    updatePlacement();
    document.addEventListener('pointerdown', closeOnOutsideTarget);
    document.addEventListener('focusin', closeOnOutsideTarget);
    document.addEventListener('keydown', closeOnKeyboard);
    document.addEventListener('scroll', updatePlacement, true);
    window.addEventListener('resize', updatePlacement);

    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideTarget);
      document.removeEventListener('focusin', closeOnOutsideTarget);
      document.removeEventListener('keydown', closeOnKeyboard);
      document.removeEventListener('scroll', updatePlacement, true);
      window.removeEventListener('resize', updatePlacement);
    };
  }, [yearPickerOpen]);

  const toggleYearPicker = () => {
    setYearPickerReady(false);
    setYearPickerOpen((open) => !open);
  };

  return (
    <section className="filter-section">
      <h3>
        <FaCalendarDays aria-hidden="true" />
        {series ? i18n.t('ui.date') : i18n.t('ui.release_year')}
      </h3>
      {series && <label htmlFor={yearId}>{i18n.t('ui.year')}</label>}
      <div
        ref={yearPicker}
        className={`filter-year-picker${series ? '' : ' filter-year-picker--compact'}`}
      >
        <input
          ref={yearInput}
          id={yearId}
          type="text"
          inputMode="numeric"
          maxLength={4}
          aria-label={series ? i18n.t('ui.year') : i18n.t('ui.release_year')}
          placeholder={i18n.t('ui.any_year')}
          value={year}
          aria-invalid={invalid}
          aria-describedby={invalid || series ? `${yearId}-help` : undefined}
          onChange={(event) =>
            onChange(event.target.value.replace(/\D/g, '').slice(0, 4))
          }
          onKeyDown={(event) => {
            if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') {
              return;
            }

            event.preventDefault();

            const current = validYear(year) ? Number(year) : currentYear;
            const step = event.key === 'ArrowUp' ? 1 : -1;

            onChange(
              String(Math.min(9999, Math.max(FIRST_YEAR, current + step)))
            );
          }}
        />
        <button
          ref={yearTrigger}
          type="button"
          className="filter-year-picker__trigger"
          aria-label={i18n.t('ui.choose_a_year')}
          aria-expanded={yearPickerOpen}
          aria-controls={yearListId}
          onClick={toggleYearPicker}
        >
          <FaCalendarDays aria-hidden="true" />
        </button>
        <div
          ref={yearList}
          id={yearListId}
          className="filter-year-picker__list"
          role="group"
          aria-label={i18n.t('ui.choose_a_year')}
          aria-hidden={!yearPickerOpen}
          inert={!yearPickerOpen}
          data-open={yearPickerOpen && yearPickerReady}
          data-placement={yearPickerPlacement}
          style={{ maxHeight: yearPickerMaxHeight }}
        >
          <div className="filter-year-picker__years">
            {years.map((option) => (
              <button
                type="button"
                key={option}
                aria-pressed={year === option}
                onClick={() => {
                  onChange(option);
                  setYearPickerOpen(false);
                  yearInput.current?.focus();
                }}
              >
                {option}
              </button>
            ))}
          </div>
          {Number(years[years.length - 1]) > FIRST_YEAR && (
            <button
              type="button"
              className="filter-year-picker__earlier"
              onClick={() => setEarlierYearPage((page) => page + 1)}
            >
              {i18n.t('ui.earlier_years')}
            </button>
          )}
        </div>
      </div>
      {(invalid || series) && (
        <p id={`${yearId}-help`}>
          {invalid
            ? i18n.t('ui.enter_a_year_from_1874_to_9999')
            : i18n.t('ui.leave_empty_for_any_year')}
        </p>
      )}
    </section>
  );
}
