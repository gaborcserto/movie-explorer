import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  DiscoverySection,
  SearchResponse,
  SearchResult,
  StreamingProviderInfo,
} from '@movie-explorer/contracts';

import usePreferencesStore from '../../features/preferences/preferencesStore';
import { getStreamingProviders } from '../../util/apiUtils';
import {
  feedKey,
  fetchFeedResults,
  fetchInitialFeedResults,
  MAX_DISCOVERY_PAGES,
  MAX_PAGES_PER_LOAD_MORE,
  RESULTS_PER_BATCH,
} from './discoverFeed';
import type {
  DiscoveryMediaType,
  StreamingProviderSelection,
} from './discoverFeed';

type ProviderCatalogState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'success'; providers: StreamingProviderInfo[] };

export type SectionState =
  | { status: 'loading' }
  | { status: 'error' }
  | {
      status: 'success';
      results: SearchResult[];
      page: number;
      totalPages: number;
      visibleCount: number;
      loadingMore: boolean;
      loadMoreError: boolean;
    };

type SuccessfulSectionState = Extract<SectionState, { status: 'success' }>;

function firstPageState(
  response: SearchResponse,
  results: SearchResult[]
): SuccessfulSectionState {
  return {
    status: 'success',
    results,
    page: response.page,
    totalPages: Math.min(response.totalPages, MAX_DISCOVERY_PAGES),
    visibleCount: RESULTS_PER_BATCH,
    loadingMore: false,
    loadMoreError: false,
  };
}

export function useDiscoverSection(
  section: DiscoverySection | null,
  provider?: StreamingProviderSelection,
  mediaType?: DiscoveryMediaType
) {
  const guestPreferences = usePreferencesStore((state) => state.preferences);

  const feed = feedKey({ section, provider, mediaType });
  const key = feed
    ? `${guestPreferences.language}:${guestPreferences.region}:${feed}`
    : null;
  const [state, setState] = useState<SectionState>({ status: 'loading' });
  const [stateKey, setStateKey] = useState(key);
  const [attempt, setAttempt] = useState(0);
  const pageCache = useRef(new Map<string, SuccessfulSectionState>());
  const loadingMoreRef = useRef(false);
  const moreController = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Switch the keyed feed/cache and cancel pagination before starting the next request.
    setStateKey(key);
    loadingMoreRef.current = false;
    moreController.current?.abort();

    if (key) {
      const cached = pageCache.current.get(key);

      if (cached) {
        setState(cached);
      } else {
        setState({ status: 'loading' });

        fetchInitialFeedResults(
          { section, provider, mediaType },
          controller.signal
        )
          .then(({ response, results }) => {
            if (controller.signal.aborted) {
              return;
            }

            const nextState = firstPageState(response, results);
            pageCache.current.set(key, nextState);
            setState(nextState);
          })
          .catch(() => {
            if (!controller.signal.aborted) {
              setState({ status: 'error' });
            }
          });
      }
    }

    return () => {
      controller.abort();
      moreController.current?.abort();
      moreController.current = null;
      loadingMoreRef.current = false;
    };
  }, [attempt, key, mediaType, provider, section, guestPreferences]);

  const loadMore = useCallback(async () => {
    if (!key || state.status !== 'success' || loadingMoreRef.current) {
      return;
    }

    if (state.visibleCount < state.results.length) {
      const nextState = {
        ...state,
        visibleCount: Math.min(
          state.visibleCount + RESULTS_PER_BATCH,
          state.results.length
        ),
        loadMoreError: false,
      };
      pageCache.current.set(key, nextState);
      setState(nextState);

      return;
    }

    if (state.page >= state.totalPages) {
      return;
    }

    const controller = new AbortController();
    moreController.current = controller;
    loadingMoreRef.current = true;
    setState({ ...state, loadingMore: true, loadMoreError: false });

    try {
      const { response, results } = await fetchFeedResults(
        { section, provider, mediaType },
        controller.signal,
        {
          nextPage: state.page + 1,
          totalPages: state.totalPages,
          pageLimit: MAX_PAGES_PER_LOAD_MORE,
          resultsNeeded: state.visibleCount + RESULTS_PER_BATCH,
          results: state.results,
        }
      );

      if (controller.signal.aborted) {
        return;
      }

      if (!response) {
        setState({ ...state, loadingMore: false });

        return;
      }

      const nextState: SuccessfulSectionState = {
        ...state,
        results,
        page: response.page,
        totalPages: Math.min(response.totalPages, MAX_DISCOVERY_PAGES),
        visibleCount: state.visibleCount + RESULTS_PER_BATCH,
        loadingMore: false,
        loadMoreError: false,
      };
      pageCache.current.set(key, nextState);
      setState(nextState);
    } catch {
      if (!controller.signal.aborted) {
        setState((current) =>
          current.status === 'success'
            ? { ...current, loadingMore: false, loadMoreError: true }
            : current
        );
      }
    } finally {
      if (moreController.current === controller) {
        moreController.current = null;
        loadingMoreRef.current = false;
      }
    }
  }, [key, mediaType, provider, section, state]);

  const retry = useCallback(() => {
    if (state.status === 'success' && state.loadMoreError) {
      loadMore();
    } else {
      if (key) {
        pageCache.current.delete(key);
      }
      setAttempt((current) => current + 1);
    }
  }, [key, loadMore, state]);

  return {
    state: stateKey === key ? state : ({ status: 'loading' } as const),
    retry,
    loadMore,
  };
}

export type DiscoverSectionData = ReturnType<typeof useDiscoverSection>;

export function useStreamingProviderCatalog() {
  const guestPreferences = usePreferencesStore((state) => state.preferences);

  const [state, setState] = useState<ProviderCatalogState>({
    status: 'loading',
  });
  const [attempt, setAttempt] = useState(0);
  const [identity, setIdentity] = useState(guestPreferences);

  if (identity !== guestPreferences) {
    setIdentity(guestPreferences);
    setState({ status: 'loading' });
  }

  useEffect(() => {
    const controller = new AbortController();

    getStreamingProviders(guestPreferences.region, controller.signal)
      .then((providers) => {
        if (!controller.signal.aborted) {
          setState({ status: 'success', providers });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setState({ status: 'error' });
        }
      });

    return () => controller.abort();
  }, [attempt, guestPreferences]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((current) => current + 1);
  }, []);

  return { state, retry };
}
