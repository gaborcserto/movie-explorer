import { useTranslation } from 'react-i18next';
import { useCallback, useId, useRef, useState } from 'react';
import type {
  WatchProvider,
  WatchProviderCategory,
} from '@movie-explorer/contracts';

import { i18n } from '../../../i18n';
import { Skeleton, SkeletonRegion } from '../../skeleton';
import type useWatchProvidersResource from './useWatchProvidersResource';
import appleLogo from '../../../assets/img/providers/apple.webp';
import disneyLogo from '../../../assets/img/providers/disney.webp';
import netflixLogo from '../../../assets/img/providers/netflix.webp';
import primeLogo from '../../../assets/img/providers/prime.webp';
import rakutenLogo from '../../../assets/img/providers/rakuten.webp';
import skyShowtimeLogo from '../../../assets/img/providers/skyshowtime.webp';

const localLogos: Record<number, string> = {
  8: netflixLogo,
  9: primeLogo,
  10: primeLogo,
  119: primeLogo,
  613: primeLogo,
  2100: primeLogo,
  35: rakutenLogo,
  337: disneyLogo,
  350: appleLogo,
  1773: skyShowtimeLogo,
};

const categories: [
  WatchProviderCategory,
  'ui.streaming' | 'ui.rent' | 'ui.buy',
][] = [
  ['streaming', 'ui.streaming'],
  ['rent', 'ui.rent'],
  ['buy', 'ui.buy'],
];

function ProviderLogo({
  provider,
  categoryLabel,
}: {
  provider: WatchProvider;
  categoryLabel: string;
}) {
  useTranslation();

  const tooltipId = useId();
  const [broken, setBroken] = useState(false);
  const logoUrl = localLogos[provider.id] ?? provider.logoUrl;
  const accessibleLabel = `${provider.name} — ${categoryLabel}`;
  const logo =
    logoUrl && !broken ? (
      <img
        src={logoUrl}
        alt=""
        loading="lazy"
        onError={() => setBroken(true)}
      />
    ) : (
      provider.name
    );

  return (
    <li>
      <span
        className="watch-providers__logo"
        role="img"
        aria-label={provider.name}
        aria-describedby={tooltipId}
        title={accessibleLabel}
      >
        {logo}
        <span
          className="watch-providers__tooltip"
          id={tooltipId}
          role="tooltip"
        >
          {categoryLabel}
        </span>
      </span>
    </li>
  );
}

export default function WatchProviders({
  providers,
  resource,
}: {
  providers: WatchProvider[];
  resource?: ReturnType<typeof useWatchProvidersResource>;
}) {
  useTranslation();

  const retryRef = useRef<HTMLButtonElement>(null);

  const attachRetry = useCallback((button: HTMLButtonElement | null) => {
    const previous = retryRef.current;

    if (!button && previous && document.activeElement === previous) {
      previous.closest('main')?.focus({ preventScroll: true });
    }
    retryRef.current = button;
  }, []);

  const groups = categories
    .map(([key, label]) => ({
      key,
      label,
      providers: providers.filter(
        (provider) => provider.category === key && provider.name.trim()
      ),
    }))
    .filter((group) => group.providers.length > 0);

  if (resource?.error) {
    return (
      <div className="section-recovery" aria-busy={resource.pending}>
        <p role="status">
          {resource.pending
            ? i18n.t('ui.loading_watch_providers')
            : i18n.t('ui.watch_providers_could_not_be_loaded')}
        </p>
        {resource.pending && (
          <div aria-hidden="true">
            <Skeleton width={160} height={42} />
          </div>
        )}
        <button
          type="button"
          className="btn btn--outline btn--action"
          ref={attachRetry}
          aria-disabled={resource.pending}
          onClick={() => {
            if (!resource.pending) {
              resource.retry();
            }
          }}
        >
          {i18n.t('ui.retry_watch_providers')}
        </button>
      </div>
    );
  }
  if (resource?.pending && groups.length === 0) {
    return (
      <SkeletonRegion
        label={i18n.t('ui.loading_watch_providers')}
        className="watch-providers details-section"
      >
        <Skeleton width={160} height={22} />
        <div className="watch-providers__groups">
          <Skeleton width={42} height={42} radius={8} />
          <Skeleton width={42} height={42} radius={8} />
          <Skeleton width={42} height={42} radius={8} />
        </div>
      </SkeletonRegion>
    );
  }
  if (groups.length === 0) {
    return null;
  }

  return (
    <section
      className="details-section watch-providers"
      aria-labelledby="watch-providers-heading"
    >
      <div className="details-section__heading">
        <h2 id="watch-providers-heading">{i18n.t('ui.where_to_watch')}</h2>
      </div>
      <div className="watch-providers__groups">
        {groups.map((group) => (
          <div className="watch-providers__group" key={group.key}>
            <h3>{i18n.t(group.label)}</h3>
            <ul>
              {group.providers.map((provider) => (
                <ProviderLogo
                  key={`${group.key}-${provider.id}`}
                  provider={provider}
                  categoryLabel={i18n.t(group.label)}
                />
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
