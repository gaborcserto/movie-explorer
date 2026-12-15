/**
 * TMDB uses different genre IDs for some concepts in Movie and Series lists, for example
 * Action and Adventure. A cross-media seed's genres are expressed in the target media's
 * IDs before scoring. Genres that name the same concept in both lists keep their ID.
 * Concepts with no counterpart in the target list are dropped rather than guessed.
 */
const MOVIE_TO_SERIES: Partial<Record<number, readonly number[]>> = {
  28: [10759],
  12: [10759],
  14: [10765],
  878: [10765],
  10752: [10768],
};

const SERIES_TO_MOVIE: Partial<Record<number, readonly number[]>> = {
  10759: [28, 12],
  10765: [878, 14],
  10768: [10752],
  10762: [10751],
  10766: [18],
};

// Animation, Comedy, Crime, Documentary, Drama, Family, Mystery and Western.
const SHARED_GENRES: ReadonlySet<number> = new Set([
  16, 35, 80, 99, 18, 10751, 9648, 37,
]);

export function equivalentGenreIds(
  genreIds: readonly number[],
  targetMediaType: 'movie' | 'tv',
): number[] {
  const table = targetMediaType === 'tv' ? MOVIE_TO_SERIES : SERIES_TO_MOVIE;

  return [
    ...new Set(
      genreIds.flatMap(
        (genreId) =>
          table[genreId] ?? (SHARED_GENRES.has(genreId) ? [genreId] : []),
      ),
    ),
  ];
}
