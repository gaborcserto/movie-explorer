import type { ReactNode } from 'react';

import { i18n } from '../../i18n';
import useBrowsingPreferences from '../../features/preferences/browsingPreferences';
import { useStreamingProviderCatalog } from '../../features/streaming/useStreamingProviderCatalog';
import { ResultsSkeleton } from '../skeleton';

// My Services scopes browse results to the saved services for the header region.
// The region's saved list is read at render time, so changes apply immediately
// and an empty list yields guidance instead of an unrestricted result set.
export function NoSavedServices({ region }: { region: string }) {
  return (
    <div className="list__state" role="status">
      {i18n.t('ui.no_saved_services_for_region', { region })}
    </div>
  );
}

// Saved services are seeded when the regional catalog loads. This fetch runs only
// while My Services is active and the region has no saved list yet.
function SavedServicesSetup({ region }: { region: string }) {
  const { state, retry } = useStreamingProviderCatalog();

  if (state.status === 'loading') {
    return <ResultsSkeleton />;
  }

  if (state.status === 'error') {
    return (
      <div className="list__state">
        <p role="alert">{i18n.t('ui.services_unavailable')}</p>
        <button type="button" className="btn btn--outline" onClick={retry}>
          {i18n.t('ui.try_again')}
        </button>
      </div>
    );
  }

  // The catalog loaded without seeding (no featured services): nothing is saved.
  return <NoSavedServices region={region} />;
}

export default function SavedServicesGate({
  region,
  children,
}: {
  region: string;
  children: (providerIds: number[]) => ReactNode;
}) {
  const savedIds = useBrowsingPreferences(
    (state) => state.servicesByRegion[region]
  );

  if (savedIds === undefined) {
    return <SavedServicesSetup region={region} />;
  }

  if (savedIds.length === 0) {
    return <NoSavedServices region={region} />;
  }

  return children(savedIds);
}
