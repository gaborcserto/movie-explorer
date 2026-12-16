import { useTranslation } from 'react-i18next';

import { i18n } from '../../../i18n';
import { CardSkeletons } from '../../../components/skeleton';
import useStablePanelHeight from '../../../hooks/useStablePanelHeight';
import SearchResultCard from '../../../components/list/searchResultCard';
import type { DiscoverSectionData } from '../useDiscoverSection';
import '../discover.scss';
import '../../../components/list/list.scss';

interface DiscoverRowProps {
  title: string;
  id: string;
  headingId: string;
  tabId: string;
  data: DiscoverSectionData;
  showMediaType?: boolean;
}

export default function DiscoverRow({
  title,
  id,
  headingId,
  tabId,
  data: { state, retry, loadMore },
  showMediaType = false,
}: DiscoverRowProps) {
  useTranslation();

  const panelRef = useStablePanelHeight<HTMLElement>(tabId);
  const hasMore =
    state.status === 'success' &&
    (state.visibleCount < state.results.length ||
      state.page < state.totalPages);
  // The panel itself is a tab stop only when it has no focusable cards to reach.
  const hasCards = state.status === 'success' && state.results.length > 0;

  return (
    <section
      ref={panelRef}
      className="discover-row tab-panel-stable"
      id={`${id}-panel`}
      role="tabpanel"
      aria-labelledby={`${tabId} ${headingId}`}
      aria-busy={
        state.status === 'loading' ||
        (state.status === 'success' && state.loadingMore)
      }
      tabIndex={hasCards ? undefined : 0}
    >
      <div
        className="list__summary discover-row__summary visually-hidden"
        aria-live="polite"
      >
        {state.status === 'success' && state.results.length > 0 && (
          <p className="list__loaded">
            {i18n.t('messages.loadedCount', {
              count: Math.min(state.visibleCount, state.results.length),
              kind: i18n.t('nouns.titles', {
                count: Math.min(state.visibleCount, state.results.length),
              }),
            })}
          </p>
        )}
      </div>
      <div
        className="discover-row__viewport"
        role="group"
        aria-label={i18n.t('messages.scrollCards', { title })}
      >
        {state.status === 'loading' && (
          <div
            className="list__items"
            aria-label={i18n.t('messages.loadingTitle', { title })}
          >
            <CardSkeletons count={5} />
          </div>
        )}
        {state.status === 'error' && (
          <div className="list__container--error" role="status">
            <p>{i18n.t('ui.this_collection_could_not_load')}</p>
            <button
              type="button"
              className="btn btn--outline btn--action"
              onClick={retry}
            >
              {i18n.t('ui.try_again')}
            </button>
          </div>
        )}
        {state.status === 'success' && state.results.length === 0 && (
          <p className="discover-row__message" role="status">
            {i18n.t('ui.no_titles_are_available_right_now')}
          </p>
        )}
        {state.status === 'success' && state.results.length > 0 && (
          <div className="list__items" role="region" aria-label={title}>
            {state.results.slice(0, state.visibleCount).map((item) => (
              <div
                key={`${item.mediaType}:${item.id}`}
                className="discover-row__card"
              >
                <SearchResultCard item={item} showMediaType={showMediaType} />
              </div>
            ))}
            {state.loadingMore && <CardSkeletons count={5} />}
          </div>
        )}
      </div>
      {state.status === 'success' && state.loadMoreError && (
        <div className="list__more-error" role="alert">
          <span>{i18n.t('ui.more_titles_could_not_load')}</span>
          <button
            type="button"
            className="btn btn--outline"
            disabled={state.loadingMore}
            onClick={retry}
          >
            {i18n.t('ui.try_again')}
          </button>
        </div>
      )}
      {(state.status !== 'success' || !state.loadMoreError) && (
        <div className="list__more discover-row__more">
          {hasMore && state.status === 'success' && (
            <button
              type="button"
              className="btn btn--expand btn--action"
              disabled={state.loadingMore}
              onClick={loadMore}
            >
              {state.loadingMore
                ? i18n.t('ui.loading_more')
                : i18n.t('ui.show_more')}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
