import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useState,
} from 'react';

import { useLocation, useNavigationType } from 'react-router';
import type {
  MovieListResponse,
  MovieSummary,
  PersonListResponse,
  PersonSummary,
  SearchResponse,
  SearchResult,
} from '@movie-explorer/contracts';

import usePreferencesStore from '../../features/preferences/preferencesStore';
import { readFilters } from '../filter/filterState';
import { startsAtTop } from '../../util/navigationState';

export type MovieSnapshot = {
  data: MovieListResponse;
  items: MovieSummary[];
  visible: number;
};
export type PeopleSnapshot = {
  data: PersonListResponse;
  items: PersonSummary[];
  visible: number;
};

export type GroupedSnapshot = Partial<
  Record<'movie' | 'tv' | 'person', SearchResponse>
>;

export type UnifiedSnapshot = {
  data: SearchResponse;
  items: SearchResult[];
  visible: number;
};

export const SearchHistory = createContext<{
  movies: Map<string, MovieSnapshot>;
  people: Map<string, PeopleSnapshot>;
  unified?: Map<string, UnifiedSnapshot>;
  grouped?: Map<string, GroupedSnapshot>;
  scroll: Map<string, number>;
  detailOrigins: Map<string, string>;
} | null>(null);

// Keep history local to this app instance and bound memory during long sessions.
function remember<T>(cache: Map<string, T>, key: string, value: T) {
  cache.set(key, value);
  if (cache.size > 30) {
    const oldest = cache.keys().next().value;

    if (oldest !== undefined) {
      cache.delete(oldest);
    }
  }
}

export const useSearchHistory = () => useContext(SearchHistory);

export const movieHistorySignature = (
  query: string | undefined,
  params: URLSearchParams
) => JSON.stringify([query, readFilters(params, Boolean(query))]);

export function useResultHistory<T>(
  cache: Map<string, T> | undefined,
  signature: string
) {
  const location = useLocation();
  const preferences = usePreferencesStore((state) => state.preferences);
  const locale =
    preferences.language === 'en-US' && preferences.region === 'US'
      ? ''
      : `${preferences.language}:${preferences.region}:`;
  const key = `${locale}${location.key}:${signature}`;
  const [entry] = useState(() => ({ key, snapshot: cache?.get(key) }));
  const restored = entry.key === key ? entry.snapshot : undefined;

  const save = useCallback(
    (snapshot: T | undefined) => {
      if (cache && snapshot) {
        remember(cache, key, snapshot);
      }
    },
    [cache, key]
  );

  return { restored, save };
}

// Detail content can finish loading after the entry mounts, and an early restore is clamped
// to the shorter page. Re-apply the target while the page grows, until it is reached, the
// reader interacts, or a short settle window ends.
const RESTORE_SETTLE_MS = 3000;
const INTERACTION_EVENTS = [
  'wheel',
  'touchstart',
  'keydown',
  'pointerdown',
] as const;

function restoreScrollWhenPageGrows(top: number): () => void {
  const reached = () => Math.abs(window.scrollY - top) <= 1;

  const restoreTo = () => window.scrollTo({ top, behavior: 'instant' });
  let observer: ResizeObserver | undefined;
  let timeout: number | undefined;

  function stop() {
    observer?.disconnect();
    window.clearTimeout(timeout);
    INTERACTION_EVENTS.forEach((event) =>
      window.removeEventListener(event, stop)
    );
  }

  // Growth re-applies only while the position is off target; a settled reader is left alone.
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(() => {
      if (!reached()) {
        restoreTo();
      }
      if (reached()) {
        stop();
      }
    });
    // body and html are fixed to the viewport height, so observe the growing app root.
    observer.observe(document.getElementById('root') ?? document.body);
  }

  timeout = window.setTimeout(stop, RESTORE_SETTLE_MS);
  INTERACTION_EVENTS.forEach((event) =>
    window.addEventListener(event, stop, { passive: true })
  );
  restoreTo();

  return stop;
}

// Restores the scroll position of a history entry, and remembers it while the entry is
// active. Entries opened from a title page with scrollToTopState start at the top instead.
export function useHistoryScroll() {
  const history = useSearchHistory();
  const location = useLocation();
  const navigationType = useNavigationType();

  useLayoutEffect(() => {
    const saved = history?.scroll.get(location.key);
    let stopRestoring: (() => void) | undefined;

    if (navigationType === 'PUSH' && startsAtTop(location.state)) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    } else if (saved !== undefined) {
      stopRestoring = restoreScrollWhenPageGrows(saved);
    }

    // Once a link is clicked the entry is leaving. The page then shrinks, and the browser
    // clamps scroll events that would overwrite the position the reader left from.
    let leaving = false;

    const save = () => {
      if (history && !leaving) {
        remember(history.scroll, location.key, window.scrollY);
      }
    };

    const saveBeforeLeaving = (event: Event) => {
      if (event.target instanceof Element && event.target.closest('a[href]')) {
        leaving = true;
        if (history) {
          remember(history.scroll, location.key, window.scrollY);
        }

        return;
      }

      save();
    };

    if (saved === undefined) {
      save();
    }
    window.addEventListener('scroll', save, { passive: true });
    // Capture departure before routing changes the document's height, including
    // a position change whose scroll event has not been delivered yet.
    document.addEventListener('click', saveBeforeLeaving, true);
    document.addEventListener('submit', save, true);
    window.addEventListener('popstate', save, true);

    return () => {
      // The destination layout may already have clamped scrollY during unmount.
      // Preserve the last scroll event recorded while this Search entry was active.
      window.removeEventListener('scroll', save);
      document.removeEventListener('click', saveBeforeLeaving, true);
      document.removeEventListener('submit', save, true);
      window.removeEventListener('popstate', save, true);
      stopRestoring?.();
    };
  }, [history, location.key, location.state, navigationType]);
}
