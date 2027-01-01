import type { MovieDetails } from '@movie-explorer/contracts';
import { beforeEach, vi } from 'vite-plus/test';

import { useLibraryStore } from '../features/library/libraryStore';
import {
  getRatings,
  getWatchProviders,
  isNotFoundError,
} from '../util/apiUtils';

export const mockData: MovieDetails = {
  cast: ['Actor One', 'Actor Two'],
  id: 1234,
  title: 'Sample Movie',
  releaseDate: '2021-01-01',
  posterUrl: '/sample.jpg',
  genres: ['Drama', 'Action'],
  rating: 8.5,
  runtimeMinutes: 120,
  description: 'A sample movie for testing purposes.',
  director: 'Director Name',
};

/** Resets mocks and serves empty providers with available ratings. Callers mock apiUtils. */
export function installMovieDetailsMocks() {
  beforeEach(() => {
    vi.resetAllMocks();
    useLibraryStore.setState({ items: {}, persistenceWarning: null });
    vi.mocked(getWatchProviders).mockResolvedValue({ providers: [] });
    vi.mocked(getRatings).mockResolvedValue({
      tmdb: { status: 'available', score: 8.5, voteCount: null },
      imdb: { status: 'missing' },
    });
    vi.mocked(isNotFoundError).mockReturnValue(false);
  });
}
