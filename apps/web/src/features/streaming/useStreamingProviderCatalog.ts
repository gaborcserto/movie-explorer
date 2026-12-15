import { useCallback, useEffect, useState } from 'react';
import type { StreamingProviderInfo } from '@movie-explorer/contracts';

import usePreferencesStore from '../preferences/preferencesStore';
import useBrowsingPreferences from '../preferences/browsingPreferences';
import { getStreamingProviders } from '../../util/apiUtils';
import { createRequestCache } from '../../util/requestCache';
import { selectFeaturedStreamingProviders } from './featuredStreamingProviders';

export type ProviderCatalogState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'success'; providers: StreamingProviderInfo[] };

// Shared by every consumer in the page (homepage row, filter, My Services, drawer). It is
// kept for one minute, so reopening the drawer or returning Home reuses it; the API keeps the
// catalog for five minutes, so combined fresh age is at most six minutes.
const catalogCache = createRequestCache<StreamingProviderInfo[]>({
  ttlMs: 60 * 1000,
  capacity: 8,
});

function initialState(catalogKey: string): ProviderCatalogState {
  const providers = catalogCache.peek(catalogKey);

  return providers ? { status: 'success', providers } : { status: 'loading' };
}

// The regional catalog shared by the homepage Streaming section and My Services.
// Only language and region key it, so unrelated preference edits do not refetch.
export function useStreamingProviderCatalog() {
  const language = usePreferencesStore((state) => state.preferences.language);
  const region = usePreferencesStore((state) => state.preferences.region);
  const catalogKey = `${language}:${region}`;

  const [state, setState] = useState<ProviderCatalogState>(() =>
    initialState(catalogKey)
  );
  const [attempt, setAttempt] = useState(0);
  const [identity, setIdentity] = useState(catalogKey);

  if (identity !== catalogKey) {
    setIdentity(catalogKey);
    setState(initialState(catalogKey));
  }

  useEffect(() => {
    const controller = new AbortController();

    catalogCache
      .load(
        catalogKey,
        (signal) => getStreamingProviders(region, signal),
        controller.signal
      )
      .then((providers) => {
        if (!controller.signal.aborted) {
          useBrowsingPreferences.getState().initializeServices(
            region,
            selectFeaturedStreamingProviders(providers).map(({ id }) => id)
          );
          setState({ status: 'success', providers });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setState({ status: 'error' });
        }
      });

    return () => controller.abort();
  }, [attempt, catalogKey, region]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((current) => current + 1);
  }, []);

  return { state, retry };
}
