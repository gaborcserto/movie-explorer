import './App.scss';
import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, Route, Routes, useLocation } from 'react-router';

import HomePage from './pages/homePage';
import ErrorPage from './pages/errorPage/errorPage';
import SearchHistoryProvider from './components/list/searchHistory';
import Loading from './layouts/loading';
import SiteLayout from './layouts/siteLayout';
import ErrorBoundary from './components/errorBoundary';
import LibraryPage from './pages/libraryPage';
import RouteMetadata from './components/routeMetadata';
import { ResultsSkeleton } from './components/skeleton';
import NewsPage from './pages/newsPage';

const PersonPage = lazy(() => import('./pages/personPage/personPage'));
const SeriesPage = lazy(() => import('./pages/seriesPage'));
const SeasonPage = lazy(() => import('./pages/seriesPage/seasonPage'));
const EpisodePage = lazy(() => import('./pages/seriesPage/episodePage'));

function LegacySeriesRedirect() {
  const location = useLocation();

  return (
    <Navigate
      to={{
        pathname: location.pathname.replace(/^\/tv(?=\/)/, '/series'),
        search: location.search,
        hash: location.hash,
      }}
      replace
    />
  );
}

function App() {
  const { t } = useTranslation();

  return (
    <ErrorBoundary>
      <RouteMetadata />
      <SearchHistoryProvider>
        <Routes>
          <Route element={<SiteLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/search/:searchQuery" element={<HomePage />} />
            <Route path="/search" element={<HomePage />} />
            <Route path="/library" element={<LibraryPage />} />
            <Route path="/news" element={<NewsPage />} />
            <Route path="/movie/:movieId" element={<HomePage />} />
            <Route
              path="/series/:id"
              element={
                <Suspense
                  fallback={
                    <Loading
                      className="main route-loading"
                      title={t('loading.series')}
                    />
                  }
                >
                  <SeriesPage />
                </Suspense>
              }
            />
            <Route
              path="/series/:id/seasons/:seasonNumber"
              element={
                <Suspense
                  fallback={
                    <Loading
                      className="main route-loading"
                      title={t('loading.season')}
                    />
                  }
                >
                  <SeasonPage />
                </Suspense>
              }
            />
            <Route
              path="/series/:id/seasons/:seasonNumber/episodes/:episodeNumber"
              element={
                <Suspense
                  fallback={
                    <Loading
                      className="main route-loading"
                      title={t('loading.episode')}
                    />
                  }
                >
                  <EpisodePage />
                </Suspense>
              }
            />
            <Route path="/tv/:id" element={<LegacySeriesRedirect />} />
            <Route
              path="/tv/:id/seasons/:seasonNumber"
              element={<LegacySeriesRedirect />}
            />
            <Route
              path="/tv/:id/seasons/:seasonNumber/episodes/:episodeNumber"
              element={<LegacySeriesRedirect />}
            />
            <Route
              path="/person/:id"
              element={
                <Suspense
                  fallback={
                    <Loading
                      className="main route-loading"
                      title={t('loading.person')}
                    >
                      <ResultsSkeleton
                        className="person-filmography-skeleton"
                        label={t('ui.loading_filmography')}
                      />
                    </Loading>
                  }
                >
                  <PersonPage />
                </Suspense>
              }
            />
            <Route path="*" element={<ErrorPage />} />
          </Route>
        </Routes>
      </SearchHistoryProvider>
    </ErrorBoundary>
  );
}

export default App;
