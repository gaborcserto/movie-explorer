import { useEffect, useRef } from 'react';

// Upper bound on automatic page requests, so a long watched history cannot make
// a list fetch without limit. Manual Load more stays available after the bound.
export const MAX_WATCHED_BACKFILL_PAGES = 3;

// Watched exclusion can leave a page nearly empty. Fetch the next TMDB page
// automatically while the shortfall lasts, and stop when it is satisfied.
// `progressKey` changes whenever a page lands, so each new page is evaluated once.
export default function useWatchedBackfill({
  needsMore,
  progressKey,
  loadMore,
}: {
  needsMore: boolean;
  progressKey: string;
  loadMore: () => void;
}) {
  const autoPages = useRef(0);
  const loadMoreRef = useRef(loadMore);

  useEffect(() => {
    loadMoreRef.current = loadMore;
  });

  useEffect(() => {
    if (!needsMore) {
      autoPages.current = 0;

      return;
    }

    if (autoPages.current < MAX_WATCHED_BACKFILL_PAGES) {
      autoPages.current += 1;
      loadMoreRef.current();
    }
  }, [needsMore, progressKey]);
}
