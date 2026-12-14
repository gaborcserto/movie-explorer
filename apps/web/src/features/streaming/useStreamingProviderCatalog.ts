import { useCallback, useEffect, useState } from 'react';
import type { StreamingProviderInfo } from '@movie-explorer/contracts';

import usePreferencesStore from '../preferences/preferencesStore';
import useBrowsingPreferences from '../preferences/browsingPreferences';
import { getStreamingProviders } from '../../util/apiUtils';
import { selectFeaturedStreamingProviders } from './featuredStreamingProviders';

export type ProviderCatalogState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'success'; providers: StreamingProviderInfo[] };

// The regional catalog shared by the homepage Streaming section and My Services.
// Only language and region key it, so unrelated preference edits do not refetch.
export function useStreamingProviderCatalog() {
  const language = usePreferencesStore((state) => state.preferences.language);
  const region = usePreferencesStore((state) => state.preferences.region);
  const catalogKey = `${language}:${region}`;

  const [state, setState] = useState<ProviderCatalogState>({
    status: 'loading',
  });
  const [attempt, setAttempt] = useState(0);
  const [identity, setIdentity] = useState(catalogKey);

  if (identity !== catalogKey) {
    setIdentity(catalogKey);
    setState({ status: 'loading' });
  }

  useEffect(() => {
    const controller = new AbortController();

    getStreamingProviders(region, controller.signal)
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
