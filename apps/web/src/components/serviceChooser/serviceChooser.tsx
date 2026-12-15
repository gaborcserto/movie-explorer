import { useId, useState } from 'react';
import type { StreamingProviderInfo } from '@movie-explorer/contracts';

import ProviderImage from '../providerImage';
import Disclosure from '../disclosure';
import {
  orderStreamingProviders,
  selectFeaturedStreamingProviders,
} from '../../features/streaming/featuredStreamingProviders';
import './serviceChooser.scss';

function Service({
  provider,
  selected,
  disabled,
  onToggle,
}: {
  provider: StreamingProviderInfo;
  selected: boolean;
  disabled: boolean;
  onToggle?: () => void;
}) {
  return (
    <button
      type="button"
      className="service-chooser__service"
      aria-label={provider.name}
      aria-pressed={selected}
      title={provider.name}
      disabled={disabled}
      onClick={() => onToggle?.()}
    >
      <ProviderImage provider={provider} />
    </button>
  );
}

// Compact view: the shared featured providers plus any selected service outside
// that list. Expanding reveals the full regional catalog without new requests.
// Disabled shows the selection read-only, for saved preferences.
export default function ServiceChooser({
  label,
  providers,
  selectedIds,
  disabled = false,
  onToggle,
}: {
  label: string;
  providers: StreamingProviderInfo[];
  selectedIds: number[];
  disabled?: boolean;
  onToggle?: (providerId: number) => void;
}) {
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
    <div className="service-chooser">
      <div
        id={groupId}
        className="service-chooser__services"
        role="group"
        aria-label={label}
      >
        {(expanded ? ordered : compact).map((provider) => (
          <Service
            key={provider.id}
            provider={provider}
            selected={selectedIds.includes(provider.id)}
            disabled={disabled}
            onToggle={onToggle ? () => onToggle(provider.id) : undefined}
          />
        ))}
      </div>
      {(canExpand || expanded) && (
        <Disclosure
          expanded={expanded}
          controls={groupId}
          onToggle={() => setExpanded((value) => !value)}
        />
      )}
    </div>
  );
}
