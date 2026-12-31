import type { ContentLanguage, NewsResponse } from '@movie-explorer/contracts';
import { useCallback, useEffect, useState } from 'react';

import { createRequestCache } from '../../util/requestCache';
import getNews from './newsApi';

interface NewsPageState {
  status: 'loading' | 'success' | 'error';
  language: ContentLanguage;
  page?: number;
  attempt?: number;
  articles: NewsResponse['articles'];
  response?: NewsResponse;
}

const newsCache = createRequestCache<NewsResponse>({
  ttlMs: 60_000,
  capacity: 30,
});

export default function useNewsPage(
  language: ContentLanguage,
  page: number,
  limit: number,
  enabled: boolean,
  imageOnly = false
) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<NewsPageState>({
    status: 'loading',
    language,
    page,
    attempt,
    articles: [],
  });

  useEffect(() => {
    if (!enabled) return undefined;

    const controller = new AbortController();
    const key = `${language}:${page}:${limit}:${imageOnly}`;

    newsCache
      .load(
        key,
        (signal) => getNews(page, limit, signal, imageOnly),
        controller.signal
      )
      .then((response) => {
        if (controller.signal.aborted) return;

        setState((current) => {
          const previousArticles =
            current.language === language ? current.articles : [];
          const articles =
            page === 1
              ? response.articles
              : [
                  ...new Map(
                    [...previousArticles, ...response.articles].map(
                      (article) => [article.id, article]
                    )
                  ).values(),
                ];

          return {
            status: 'success',
            language,
            page,
            attempt,
            articles,
            response,
          };
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setState((current) => ({
            status: 'error',
            language,
            page,
            attempt,
            articles: current.language === language ? current.articles : [],
          }));
        }
      });

    return () => controller.abort();
  }, [attempt, enabled, imageOnly, language, limit, page]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  const currentLanguage = state.language === language;
  const isCurrentRequest =
    currentLanguage && state.page === page && state.attempt === attempt;
  let visibleState:
    | NewsPageState
    | {
        status: 'disabled';
        language: ContentLanguage;
        articles: NewsResponse['articles'];
        response?: NewsResponse;
      };

  if (!enabled) {
    visibleState = { status: 'disabled', language, articles: [] };
  } else if (isCurrentRequest) {
    visibleState = state;
  } else {
    visibleState = {
      status: 'loading',
      language,
      articles: currentLanguage ? state.articles : [],
      page,
      attempt,
    };
  }

  return { state: visibleState, retry };
}
