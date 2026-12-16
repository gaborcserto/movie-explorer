import { i18n } from '../../../i18n';
import useBrowsingPreferences from '../../../features/preferences/browsingPreferences';
import { useStreamingProviderCatalog } from '../../../features/streaming/useStreamingProviderCatalog';
import ServiceChooser from '../../serviceChooser';
import { MAX_PROVIDER_SELECTIONS } from '../filterState';

const NO_SERVICES: number[] = [];

// My Services and manual picks are alternatives: enabling My Services hides and
// clears manual picks, so the request never combines the two. Saved preferences
// are shown read-only here and never written by the drawer. The chooser keeps
// the same place in both modes; the saved count is announced, not displayed.
export default function StreamingFilter({
  region,
  myServices,
  providers,
  onChange,
}: {
  region: string;
  myServices: boolean;
  providers: number[];
  onChange: (values: { myServices?: boolean; providers?: number[] }) => void;
}) {
  const { state, retry } = useStreamingProviderCatalog();
  const savedServices = useBrowsingPreferences(
    (preferences) => preferences.servicesByRegion[region]
  );
  const savedIds = savedServices ?? NO_SERVICES;
  const label = i18n.t('ui.streaming_services');

  const toggleProvider = (providerId: number) => {
    if (providers.includes(providerId)) {
      onChange({ providers: providers.filter((id) => id !== providerId) });
    } else if (providers.length < MAX_PROVIDER_SELECTIONS) {
      onChange({ providers: [...providers, providerId] });
    }
  };

  const renderCatalogError = () => (
    <div className="filter-streaming__error">
      <p role="alert">{i18n.t('ui.services_unavailable')}</p>
      <button type="button" onClick={retry}>
        {i18n.t('ui.try_again')}
      </button>
    </div>
  );

  const renderSavedServices = () => {
    if (savedServices === undefined && state.status === 'loading') {
      return <p role="status">{i18n.t('ui.loading_services')}</p>;
    }

    if (savedIds.length === 0) {
      return (
        <p className="filter-streaming__empty" role="status">
          {i18n.t('ui.no_saved_services_for_region', { region })}
        </p>
      );
    }

    if (state.status === 'error') {
      return renderCatalogError();
    }

    if (state.status === 'loading') {
      return <p role="status">{i18n.t('ui.loading_services')}</p>;
    }

    return (
      <ServiceChooser
        label={label}
        providers={state.providers}
        selectedIds={savedIds}
        disabled
      />
    );
  };

  const renderManualPicker = () => {
    if (state.status === 'loading') {
      return <p role="status">{i18n.t('ui.loading_services')}</p>;
    }

    if (state.status === 'error') {
      return renderCatalogError();
    }

    return (
      <ServiceChooser
        label={label}
        providers={state.providers}
        selectedIds={providers}
        onToggle={toggleProvider}
      />
    );
  };

  return (
    <section className="filter-section">
      <h3>{label}</h3>
      <p className="filter-streaming__region">
        {i18n.t('ui.streaming_region', { region })}
      </p>
      <button
        type="button"
        className="filter-option filter-action filter-panel__toggle"
        aria-pressed={myServices}
        onClick={() => onChange({ myServices: !myServices, providers: [] })}
      >
        {i18n.t('ui.use_my_services')}
      </button>
      {myServices ? renderSavedServices() : renderManualPicker()}
      <p className="visually-hidden" role="status">
        {myServices && savedIds.length > 0
          ? i18n.t('ui.using_saved_services', { count: savedIds.length })
          : ''}
      </p>
    </section>
  );
}
