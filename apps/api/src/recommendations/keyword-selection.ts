/** A seed keyword with the number of titles that carry it, measured by a TMDB discover probe. */
export interface KeywordEvidence {
  id: number;
  /** Titles of the target media type with this keyword (TMDB total_results). */
  titleCount: number;
}

export type KeywordPolicy = 'tmdb-order' | 'specific';

/**
 * Keywords with fewer titles than this are too rare to retrieve a useful candidate set, so
 * the specific policy never chooses them.
 */
export const MIN_KEYWORD_TITLES = 10;

/**
 * Chooses up to `limit` keyword IDs for one discover query.
 *
 * - `tmdb-order` keeps TMDB's listing order. That order is not a measure of thematic
 *   importance, so it is kept only as the baseline for evaluation.
 * - `specific` prefers keywords that few titles carry, because a keyword shared by most of
 *   the catalog says little about one seed. Keywords below the minimum are skipped. Ties
 *   keep the listing order, so the choice is deterministic.
 *
 * The result is sorted by ID so equivalent queries share one cache key.
 */
export function chooseKeywords(
  keywords: readonly KeywordEvidence[],
  limit: number,
  policy: KeywordPolicy,
): number[] {
  const ordered =
    policy === 'tmdb-order'
      ? keywords
      : keywords
          .filter((keyword) => keyword.titleCount >= MIN_KEYWORD_TITLES)
          .map((keyword, index) => ({ keyword, index }))
          .sort(
            (a, b) =>
              a.keyword.titleCount - b.keyword.titleCount || a.index - b.index,
          )
          .map(({ keyword }) => keyword);

  return [
    ...new Set(ordered.slice(0, limit).map((keyword) => keyword.id)),
  ].sort((a, b) => a - b);
}
