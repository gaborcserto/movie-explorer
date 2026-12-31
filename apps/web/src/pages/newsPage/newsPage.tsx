import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate } from 'react-router';

import NewsCard from '../../components/newsCard';
import { Skeleton } from '../../components/skeleton';
import usePreferencesStore from '../../features/preferences/preferencesStore';
import useNewsPage from '../../features/news';
import './newsPage.scss';

const NEWS_COLLECTION_LIMIT = 500;
const NEWS_DISPLAY_STEP = 12;

type NewsFilter = 'all' | 'movie' | 'tv';

function NewsLoadingArticles() {
  return (
    <ul className="news-page__grid news-page__loading-grid" aria-hidden="true">
      {Array.from({ length: NEWS_DISPLAY_STEP }, (_, index) => (
        <li key={index}>
          <article className="news-card">
            <div className="news-card__image-frame">
              <Skeleton className="news-page__loading-image" />
            </div>
            <p className="news-card__metadata">
              <Skeleton width="42%" height={14} />
            </p>
            <div className="news-page__loading-title">
              <Skeleton height={18} />
              <Skeleton width="68%" height={18} />
            </div>
            <div className="news-page__loading-summary">
              <Skeleton height={14} />
              <Skeleton height={14} />
              <Skeleton width="74%" height={14} />
            </div>
          </article>
        </li>
      ))}
    </ul>
  );
}

export default function NewsPage() {
  const { t } = useTranslation();
  const { language, newsEnabled } = usePreferencesStore(
    (state) => state.preferences
  );
  const [filter, setFilter] = useState<NewsFilter>('all');
  const [visibleCount, setVisibleCount] = useState(NEWS_DISPLAY_STEP);
  const {
    state: { articles, status, response },
    retry,
  } = useNewsPage(language, 1, NEWS_COLLECTION_LIMIT, newsEnabled);

  const filteredArticles = articles.filter(
    (article) => filter === 'all' || article.mediaTypes.includes(filter)
  );
  const visibleArticles = filteredArticles.slice(0, visibleCount);

  const handleFilterChange = (nextFilter: NewsFilter) => {
    setFilter(nextFilter);
    setVisibleCount(NEWS_DISPLAY_STEP);
  };

  const handleShowMore = () => {
    setVisibleCount((count) => count + NEWS_DISPLAY_STEP);
  };

  if (!newsEnabled) {
    return <Navigate to="/" replace />;
  }

  return (
    <main id="main-content" className="main news-page" tabIndex={-1}>
      <div className="container news-page__content">
        <h2>{t('news.title')}</h2>
        <div
          className="streaming-media-control news-page__filters"
          role="group"
          aria-label={t('news.filterLabel')}
        >
          {(
            [
              ['all', t('ui.all')],
              ['movie', t('news.filterMovies')],
              ['tv', t('news.filterTv')],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              className="filter-option"
              aria-pressed={filter === value}
              onClick={() => handleFilterChange(value)}
            >
              {label}
            </button>
          ))}
        </div>
        {status === 'loading' && articles.length === 0 && (
          <>
            <p className="news-page__state" role="status">
              {t('news.loading')}
            </p>
            <NewsLoadingArticles />
          </>
        )}
        {status === 'error' && articles.length === 0 && (
          <div className="news-page__state" role="alert">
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
        {status === 'success' && filteredArticles.length === 0 && (
          <p className="news-page__state" role="status">
            {articles.length === 0
              ? t('news.empty')
              : t('news.noFilteredResults')}
          </p>
        )}
        {filteredArticles.length > 0 && (
          <>
            {status === 'success' && response?.status === 'partial' && (
              <p className="news-page__notice" role="status">
                {t('news.partial')}
              </p>
            )}
            <ul className="news-page__grid" aria-busy={status === 'loading'}>
              {visibleArticles.map((article) => (
                <li key={article.id}>
                  <NewsCard article={article} showSummary />
                </li>
              ))}
            </ul>
            {status === 'error' && (
              <div className="news-page__more-error" role="alert">
                <span>{t('news.moreError')}</span>
                <button
                  type="button"
                  className="btn btn--outline"
                  onClick={retry}
                >
                  {t('news.retry')}
                </button>
              </div>
            )}
            {status === 'loading' && (
              <p className="news-page__notice" role="status">
                {t('news.loading')}
              </p>
            )}
            {status === 'success' &&
              visibleArticles.length < filteredArticles.length && (
                <div className="news-page__more">
                  <button
                    type="button"
                    className="btn btn--expand btn--action"
                    onClick={handleShowMore}
                  >
                    {t('news.showMore')}
                  </button>
                </div>
              )}
          </>
        )}
      </div>
    </main>
  );
}
