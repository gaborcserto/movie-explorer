import { useId } from 'react';

import { genreLabel } from '../../../i18n/labels';
import { i18n } from '../../../i18n';
import { genresFilter } from '../../../data';
import { seriesGenres } from '../filterState';

// A wrapping cloud of toggles in the catalog's fixed order, like the news source tags
// in the reference app: selecting never reorders the list, and several genres can be
// selected at once. Browse matches every selected genre (TMDB AND); text search
// matches any of them locally (OR).
export default function GenreFilter({
  series,
  selectedGenres,
  onChange,
}: {
  series: boolean;
  selectedGenres: string[];
  onChange: (genres: string[]) => void;
}) {
  const headingId = useId();
  const availableGenres: readonly string[] = series
    ? seriesGenres
    : genresFilter;

  const toggleGenre = (genre: string) => {
    onChange(
      selectedGenres.includes(genre)
        ? selectedGenres.filter((item) => item !== genre)
        : [...selectedGenres, genre]
    );
  };

  return (
    <section className="filter-section">
      <h3 id={headingId}>{i18n.t('ui.genre')}</h3>
      <ul className="filter-options filter-genres" aria-labelledby={headingId}>
        {availableGenres.map((genre) => (
          <li key={genre}>
            <button
              type="button"
              className="filter-option"
              aria-pressed={selectedGenres.includes(genre)}
              onClick={() => toggleGenre(genre)}
            >
              {genreLabel(genre)}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
