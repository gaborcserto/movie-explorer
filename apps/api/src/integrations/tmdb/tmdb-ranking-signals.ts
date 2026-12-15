import type { TitleSignals } from '../../recommendations/title-ranking';
import { searchRecord } from './tmdb-search.mapper';
import { seriesDate } from './tmdb-series.validation';

export function rankingSignals(
  value: unknown,
  mediaType: 'movie' | 'tv',
): TitleSignals {
  const row = searchRecord(value);

  if (!row) {
    return {};
  }

  const rawGenres = Array.isArray(row.genre_ids) ? row.genre_ids : row.genres;
  const genreIds = Array.isArray(rawGenres)
    ? rawGenres.flatMap((genre: unknown) => {
        const id = typeof genre === 'number' ? genre : searchRecord(genre)?.id;

        return typeof id === 'number' && Number.isSafeInteger(id) && id > 0
          ? [id]
          : [];
      })
    : [];
  const date = seriesDate(
    mediaType === 'movie' ? row.release_date : row.first_air_date,
  );
  const voteCount =
    typeof row.vote_count === 'number' &&
    Number.isSafeInteger(row.vote_count) &&
    row.vote_count >= 0
      ? row.vote_count
      : undefined;
  const rating =
    typeof row.vote_average === 'number' &&
    Number.isFinite(row.vote_average) &&
    row.vote_average > 0 &&
    row.vote_average <= 10 &&
    voteCount !== 0
      ? row.vote_average
      : undefined;
  const popularity =
    typeof row.popularity === 'number' &&
    Number.isFinite(row.popularity) &&
    row.popularity >= 0
      ? row.popularity
      : undefined;

  const collectionId = positiveInteger(
    searchRecord(row.belongs_to_collection)?.id,
  );

  return {
    genreIds: [...new Set(genreIds)],
    keywordIds: keywordIdsOf(row),
    collectionId,
    rating,
    voteCount,
    popularity,
    year: date ? Number(date.slice(0, 4)) : undefined,
  };
}

// Detail responses only: list endpoints omit keywords, so absence stays "unknown".
function keywordIdsOf(row: Record<string, unknown>): number[] | undefined {
  // searchRecord requires an id, which the keyword container does not have.
  const block = plainObject(row.keywords);
  const entries = Array.isArray(block?.keywords)
    ? block.keywords
    : Array.isArray(block?.results)
      ? block.results
      : undefined;

  if (!entries) {
    return undefined;
  }

  return [
    ...new Set(
      entries.flatMap((entry: unknown) => {
        const id = positiveInteger(searchRecord(entry)?.id);

        return id === undefined ? [] : [id];
      }),
    ),
  ];
}

function positiveInteger(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
    ? value
    : undefined;
}

function plainObject(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}
