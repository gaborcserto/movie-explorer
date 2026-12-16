import { useTranslation } from 'react-i18next';
import { useId } from 'react';
import { FaClockRotateLeft } from 'react-icons/fa6';

import { i18n } from '../../../i18n';
import SearchResultCard, {
  hasMixedMovieAndSeries,
} from '../../../components/list/searchResultCard';
import {
  CardCarouselControls,
  CardCarouselViewport,
  useCardCarousel,
} from '../../../components/cardCarousel';
import useRecentlyViewedStore from '../../../features/recentlyViewed/recentlyViewedStore';
import useRecentlyViewedLocalization from '../../../features/recentlyViewed/recentlyViewedLocalization';

export default function RecentlyViewed() {
  useTranslation();

  const headingId = useId();
  const viewportId = useId();
  const items = useRecentlyViewedStore((state) => state.items);
  useRecentlyViewedLocalization();
  const showMediaType = hasMixedMovieAndSeries(items);
  const { viewportRef, overflowing, edges, measure, scroll } =
    useCardCarousel();

  if (items.length === 0) {
    return null;
  }

  const title = i18n.t('ui.recently_viewed');

  return (
    <section className="discover-category" aria-labelledby={headingId}>
      <div className="discover-category__heading">
        <h2 id={headingId}>
          <FaClockRotateLeft aria-hidden="true" /> {title}
        </h2>
      </div>
      <div className="card-carousel discover-row">
        <div className="list__summary">
          <div className="card-carousel__status">
            {overflowing && (
              <CardCarouselControls
                title={title}
                viewportId={viewportId}
                edges={edges}
                onScroll={scroll}
              />
            )}
          </div>
        </div>
        <CardCarouselViewport
          id={viewportId}
          label={i18n.t('messages.scrollCards', { title })}
          viewportRef={viewportRef}
          onScroll={measure}
        >
          {items.map((item) => (
            <div
              key={`${item.mediaType}:${item.id}`}
              className="discover-row__card"
            >
              <SearchResultCard item={item} showMediaType={showMediaType} />
            </div>
          ))}
        </CardCarouselViewport>
      </div>
    </section>
  );
}
