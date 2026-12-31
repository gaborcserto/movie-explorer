import { useTranslation } from 'react-i18next';
import { useId, useLayoutEffect } from 'react';
import { FaNewspaper } from 'react-icons/fa6';

import NewsCard from '../../../components/newsCard';
import {
  CardCarouselControls,
  CardCarouselViewport,
  useCardCarousel,
} from '../../../components/cardCarousel';
import usePreferencesStore from '../../../features/preferences/preferencesStore';
import useNewsPage from '../../../features/news';
import './latestNews.scss';

// Three desktop pages of four cards keep the homepage request bounded.
const HOME_NEWS_LIMIT = 12;

export default function LatestNews() {
  const { t } = useTranslation();
  const headingId = useId();
  const viewportId = useId();
  const { language, newsEnabled } = usePreferencesStore(
    (state) => state.preferences
  );
  const { state, retry } = useNewsPage(
    language,
    1,
    HOME_NEWS_LIMIT,
    newsEnabled,
    true
  );
  const { viewportRef, overflowing, edges, measure, scroll } =
    useCardCarousel();

  useLayoutEffect(() => {
    if (viewportRef.current) {
      viewportRef.current.scrollLeft = 0;
      measure();
    }
  }, [language, measure, viewportRef]);

  if (!newsEnabled) {
    return null;
  }

  return (
    <section
      className="discover-category latest-news card-carousel"
      aria-labelledby={headingId}
      aria-busy={state.status === 'loading'}
    >
      <div className="discover-category__heading">
        <h2 id={headingId}>
          <FaNewspaper aria-hidden="true" />
          {t('news.latest')}
        </h2>
      </div>
      <div className="list__summary">
        <div className="card-carousel__status">
          {overflowing && (
            <CardCarouselControls
              title={t('news.latest')}
              viewportId={viewportId}
              edges={edges}
              onScroll={scroll}
            />
          )}
        </div>
      </div>
      {state.status === 'loading' && (
        <p className="latest-news__message" role="status">
          {t('news.loading')}
        </p>
      )}
      {state.status === 'error' && (
        <div className="latest-news__message" role="alert">
          <p>{t('news.error')}</p>
          <button
            type="button"
            className="btn btn--outline btn--action"
            onClick={retry}
          >
            {t('news.retry')}
          </button>
        </div>
      )}
      {state.status === 'success' && state.response?.articles.length === 0 && (
        <p className="latest-news__message" role="status">
          {t('news.empty')}
        </p>
      )}
      {state.status === 'success' &&
        state.response &&
        state.response.articles.length > 0 && (
          <>
            {state.response?.status === 'partial' && (
              <p className="latest-news__message" role="status">
                {t('news.partial')}
              </p>
            )}
            <CardCarouselViewport
              id={viewportId}
              label={t('messages.scrollCards', { title: t('news.latest') })}
              viewportRef={viewportRef}
              onScroll={measure}
            >
              {state.response.articles.map((article) => (
                <div key={article.id} className="latest-news__card">
                  <NewsCard article={article} />
                </div>
              ))}
            </CardCarouselViewport>
          </>
        )}
    </section>
  );
}
