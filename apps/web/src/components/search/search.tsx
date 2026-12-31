import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useParams } from 'react-router';
import { FaMagnifyingGlass, FaXmark } from 'react-icons/fa6';

import { i18n } from '../../i18n';
import useAutocomplete from './useAutocomplete';
import Suggestions from './suggestions';
import './search.scss';

interface SearchProps {
  headingLevel?: 1 | 2;
  variant?: 'expanded' | 'compact';
}

function Search({ headingLevel = 1, variant = 'expanded' }: SearchProps) {
  useTranslation();

  const [expanded, setExpanded] = useState(false);
  const { searchQuery } = useParams();
  const location = useLocation();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const headingId = useId();
  const previousLocation = useRef(location.key);
  const { containerRef, ...autocomplete } = useAutocomplete(
    searchQuery,
    variant === 'expanded' || expanded
  );
  const Heading = headingLevel === 1 ? 'h1' : 'h2';

  useEffect(() => {
    if (variant !== 'compact') return;
    if (previousLocation.current !== location.key) {
      previousLocation.current = location.key;
      setExpanded(false);
    }
  }, [location.key, variant]);

  useEffect(() => {
    if (expanded) {
      containerRef.current?.querySelector('input')?.focus();
    }
  }, [containerRef, expanded]);

  const closeCompactSearch = () => {
    autocomplete.dismiss();
    setExpanded(false);
    triggerRef.current?.focus();
  };

  const handleCompactKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape' && !autocomplete.open) {
      event.preventDefault();
      closeCompactSearch();
    }
    autocomplete.onKeyDown(event);
  };

  if (variant === 'compact') {
    return (
      <div
        ref={containerRef}
        className="detail-search"
        onBlur={autocomplete.onBlur}
      >
        <button
          ref={triggerRef}
          type="button"
          className="detail-search__trigger"
          aria-label={
            expanded
              ? i18n.t('ui.close_search')
              : i18n.t('ui.search_movies_series_and_people')
          }
          aria-expanded={expanded}
          onClick={() => {
            if (expanded) closeCompactSearch();
            else setExpanded(true);
          }}
        >
          {expanded ? (
            <FaXmark aria-hidden="true" />
          ) : (
            <FaMagnifyingGlass aria-hidden="true" />
          )}
        </button>
        <form
          className={`detail-search__form${expanded ? ' detail-search__form--expanded' : ''}`}
          role="search"
          aria-label={i18n.t('ui.movie_series_and_person_search')}
          aria-hidden={!expanded}
          inert={!expanded}
          onSubmit={(event) => {
            event.preventDefault();
            if (autocomplete.query.trim()) autocomplete.submit();
          }}
        >
          <label className="visually-hidden" htmlFor="movie-search">
            {i18n.t('ui.search_movies_series_and_people')}
          </label>
          <input
            id="movie-search"
            type="search"
            placeholder={i18n.t('ui.search_movies_series_and_people_label')}
            autoComplete="off"
            value={autocomplete.query}
            onChange={(event) => autocomplete.edit(event.target.value)}
            {...autocomplete.inputProps}
            onKeyDown={handleCompactKeyDown}
          />
        </form>
        {expanded && <Suggestions autocomplete={autocomplete} />}
      </div>
    );
  }

  return (
    <section
      className="header page-hero"
      aria-labelledby={headingId}
      data-testid="search-component"
    >
      <div className="header__container container">
        <Heading id={headingId} className="header__title">
          {i18n.t('ui.find_your_next_story')}
        </Heading>
        <form
          className="header__search"
          role="search"
          autoComplete="off"
          onSubmit={(event) => {
            event.preventDefault();
            autocomplete.submit();
          }}
          onBlur={autocomplete.onBlur}
        >
          <div ref={containerRef} className="header__search__combobox">
            <label className="visually-hidden" htmlFor="movie-search">
              {i18n.t('ui.search_movies_series_and_people')}
            </label>
            <input
              id="movie-search"
              className="header__search__input"
              type="text"
              placeholder={i18n.t('ui.what_do_you_want_to_watch')}
              value={autocomplete.query}
              onChange={(event) => autocomplete.edit(event.target.value)}
              {...autocomplete.inputProps}
            />
            <Suggestions autocomplete={autocomplete} />
          </div>
          <button className="btn--primary btn" type="submit">
            {i18n.t('messages.searchAction')}
          </button>
        </form>
      </div>
    </section>
  );
}

export default Search;
