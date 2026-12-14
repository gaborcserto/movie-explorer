import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { StreamingProviderInfo } from '@movie-explorer/contracts';
import { FaChevronDown } from 'react-icons/fa6';

import ProviderImage from '../../components/providerImage';
import {
  orderStreamingProviders,
  selectFeaturedStreamingProviders,
} from '../../features/streaming/featuredStreamingProviders';

function Service({
  provider,
  selected,
  onToggle,
}: {
  provider: StreamingProviderInfo;
  selected: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className="navigation-drawer__service"
      aria-label={provider.name}
      aria-pressed={selected}
      title={provider.name}
      onClick={onToggle}
    >
      <ProviderImage provider={provider} />
    </button>
  );
}

// Compact view: the shared featured providers plus any selected service outside
// that list. Expanding reveals the full regional catalog without new requests.
export default function ServiceChooser({
  providers,
  selectedIds,
  onToggle,
}: {
  providers: StreamingProviderInfo[];
  selectedIds: number[];
  onToggle: (providerId: number) => void;
}) {
  const { t } = useTranslation();
  const groupId = useId();
  const [expanded, setExpanded] = useState(false);

  const ordered = orderStreamingProviders(providers);
  const featuredIds = new Set(
    selectFeaturedStreamingProviders(providers).map((provider) => provider.id)
  );
  const compact = ordered.filter(
    (provider) =>
      featuredIds.has(provider.id) || selectedIds.includes(provider.id)
  );
  const canExpand = ordered.length > compact.length;

  return (
    <>
      <div
        id={groupId}
        className="navigation-drawer__services"
        role="group"
        aria-label={t('settings.myServices')}
      >
        {(expanded ? ordered : compact).map((provider) => (
          <Service
            key={provider.id}
            provider={provider}
            selected={selectedIds.includes(provider.id)}
            onToggle={() => onToggle(provider.id)}
          />
        ))}
      </div>
      {(canExpand || expanded) && (
        <button
          type="button"
          className="navigation-drawer__disclosure"
          aria-expanded={expanded}
          aria-controls={groupId}
          onClick={() => setExpanded((value) => !value)}
        >
          <span>{expanded ? t('ui.show_less') : t('ui.load_more')}</span>
          <FaChevronDown
            className="navigation-drawer__chevron"
            aria-hidden="true"
            focusable="false"
          />
        </button>
      )}
    </>
  );
}
