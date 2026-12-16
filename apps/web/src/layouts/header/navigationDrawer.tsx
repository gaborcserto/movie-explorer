import { useCallback } from 'react';
import { useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { FaRegEye, FaRegEyeSlash } from 'react-icons/fa6';

import Drawer from '../../components/drawer';
import PrimaryNavigation from '../../components/navigation';
import TooltipButton from '../../components/tooltip';
import usePreferencesStore from '../../features/preferences/preferencesStore';
import useBrowsingPreferences from '../../features/preferences/browsingPreferences';
import { resolveSelectedServiceIds } from '../../features/streaming/featuredStreamingProviders';
import { useStreamingProviderCatalog } from '../../features/streaming/useStreamingProviderCatalog';
import ServiceChooser from '../../components/serviceChooser';
import './navigationDrawer.scss';

function activeView(pathname: string, search: string) {
  if (pathname.startsWith('/library')) return 'library';
  if (pathname.startsWith('/movie/')) return 'movies';
  if (/^\/(series|tv)\//.test(pathname)) return 'tv';
  if (pathname.startsWith('/person/')) return '';
  const view = new URLSearchParams(search).get('view');

  if (view === 'movies' || view === 'tv') return view;

  return pathname === '/' ? 'discover' : '';
}

export default function NavigationDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const location = useLocation();
  const region = usePreferencesStore((state) => state.preferences.region);
  const {
    hideWatched,
    servicesByRegion,
    toggleService,
    setHideWatched,
    persistenceFailed,
  } = useBrowsingPreferences();
  const catalog = useStreamingProviderCatalog();
  const { state: catalogState } = catalog;
  const providers =
    catalogState.status === 'success' ? catalogState.providers : [];

  const close = useCallback(() => onClose(), [onClose]);
  const active = activeView(location.pathname, location.search);

  return (
    <Drawer
      open={open}
      title={t('settings.menu')}
      onClose={close}
      className="drawer--navigation"
    >
      <div className="navigation-drawer">
        <PrimaryNavigation
          mode="drawer"
          activeView={active}
          onNavigate={close}
        />
        <section
          className="navigation-drawer__settings"
          aria-labelledby="navigation-settings-heading"
        >
          <h3 id="navigation-settings-heading">{t('settings.title')}</h3>
          <TooltipButton
            className="filter-option filter-action navigation-drawer__watched"
            aria-label={t('ui.hide_watched_titles')}
            aria-pressed={hideWatched}
            tooltip={
              hideWatched
                ? t('ui.show_watched_titles')
                : t('ui.hide_watched_titles')
            }
            onClick={() => setHideWatched(!hideWatched)}
          >
            {hideWatched ? (
              <FaRegEyeSlash aria-hidden="true" focusable="false" />
            ) : (
              <FaRegEye aria-hidden="true" focusable="false" />
            )}
            <span>{t('ui.watched')}</span>
          </TooltipButton>
          <h4>{t('settings.myServices')}</h4>
          {catalogState.status === 'loading' && (
            <p role="status">{t('ui.loading_streaming_providers')}</p>
          )}
          {catalogState.status === 'error' && (
            <p role="status">
              {t('ui.streaming_providers_could_not_load')}{' '}
              <button type="button" onClick={catalog.retry}>
                {t('ui.try_again')}
              </button>
            </p>
          )}
          {catalogState.status === 'success' && providers.length === 0 && (
            <p>
              {t('ui.no_supported_streaming_providers_are_listed_for_hungary')}
            </p>
          )}
          <ServiceChooser
            key={region}
            label={t('settings.myServices')}
            providers={providers}
            selectedIds={resolveSelectedServiceIds(
              servicesByRegion[region],
              providers
            )}
            onToggle={(providerId) => toggleService(region, providerId)}
          />
          {persistenceFailed && (
            <p role="status">{t('settings.storageUnavailable')}</p>
          )}
        </section>
      </div>
    </Drawer>
  );
}
