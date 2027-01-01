import { render } from '@testing-library/react';
import {
  Link,
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router';
import { afterEach, beforeEach, vi } from 'vite-plus/test';

import { useLibraryStore } from '../features/library/libraryStore';
import { credits, episode, season, series } from './seriesFixtures';
import * as apiUtils from '../util/apiUtils';
import EpisodePage from '../pages/seriesPage/episodePage';
import SeasonPage from '../pages/seriesPage/seasonPage';
import SeriesPage from '../pages/seriesPage/seriesPage';

export const fetchMock = vi.fn<typeof fetch>();

function MemoryHistoryControls() {
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <>
      <output data-testid="current-route">{location.pathname}</output>
      <button type="button" onClick={() => navigate(-1)}>
        History back
      </button>
      <button type="button" onClick={() => navigate(1)}>
        History forward
      </button>
    </>
  );
}

export function setup(path: string, showHistoryControls = false) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      {showHistoryControls && <MemoryHistoryControls />}
      <Link to="/series/2">Other series</Link>
      <Link to="/series/1/seasons/0/episodes/8">Other episode</Link>
      <Routes>
        <Route path="/series/:id" element={<SeriesPage />} />
        <Route
          path="/series/:id/seasons/:seasonNumber"
          element={<SeasonPage />}
        />
        <Route
          path="/series/:id/seasons/:seasonNumber/episodes/:episodeNumber"
          element={<EpisodePage />}
        />
        <Route path="/person/:id" element={<h1>Person profile</h1>} />
      </Routes>
    </MemoryRouter>
  );
}

/** Serves the series hierarchy from fixtures and isolates unrelated sections. */
export function installSeriesPageMocks() {
  // Keep hierarchy request-count assertions scoped to seasons, episodes and media.
  vi.spyOn(apiUtils, 'getRelatedTitles').mockResolvedValue({
    results: [],
    availability: 'available',
  });
  vi.spyOn(apiUtils, 'getWatchProviders').mockResolvedValue({ providers: [] });
  vi.spyOn(apiUtils, 'getRatings').mockResolvedValue({
    tmdb: { status: 'available', score: 8.5, voteCount: 200 },
    imdb: { status: 'missing' },
  });

  beforeEach(() => {
    useLibraryStore.setState({ items: {}, persistenceWarning: null });
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockImplementation(async (input) => {
      const path = new URL(String(input), 'http://localhost').pathname;

      if (path.endsWith('/credits')) {
        return Response.json(credits);
      }
      if (path.includes('/episodes/')) {
        const number = Number(path.split('/').at(-1));

        return Response.json({
          ...episode,
          episodeNumber: number,
          title:
            season.episodes.find((item) => item.episodeNumber === number)
              ?.title ?? 'Episode',
        });
      }
      if (path.includes('/seasons/')) {
        const seasonNumber = Number(path.split('/').at(-1));

        return Response.json({
          ...season,
          seasonNumber,
          episodes: season.episodes.map((item) => ({ ...item, seasonNumber })),
        });
      }

      return Response.json(series);
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
    delete (HTMLElement.prototype as { scrollWidth?: number }).scrollWidth;
  });
}

/** Gives the season tab list a fixed 400px viewport over measured content. */
export function stubSeasonTabWidths(
  scrollWidth: (list: HTMLElement) => number
) {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get(this: HTMLElement) {
      return this.classList.contains('season-tabs') ? 400 : 0;
    },
  });
  Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
    configurable: true,
    get(this: HTMLElement) {
      return this.classList.contains('season-tabs') ? scrollWidth(this) : 0;
    },
  });
}
