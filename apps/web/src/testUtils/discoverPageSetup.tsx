import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type {
  SearchResponse,
  StreamingProviderInfo,
} from '@movie-explorer/contracts';
import { beforeEach, vi } from 'vite-plus/test';

import DiscoverPage from '../pages/homePage/discover';
import useBrowsingPreferences from '../features/preferences/browsingPreferences';
import {
  getDiscoverySection,
  getStreamingProviderSection,
  getStreamingProviders,
} from '../util/apiUtils';

// Callers must mock '../../util/apiUtils' so these functions are vi mocks.
export const emptyResponse: SearchResponse = {
  results: [],
  page: 1,
  totalPages: 1,
  totalResults: 0,
};
export const streamingProviders: StreamingProviderInfo[] = [
  { id: 101, name: 'Netflix' },
  { id: 102, name: 'SkyShowtime' },
  { id: 103, name: 'Disney Plus' },
  { id: 104, name: 'Max' },
  { id: 105, name: 'Amazon Prime Video' },
  { id: 106, name: 'Apple TV Plus' },
];

export const renderDiscover = () =>
  render(
    <MemoryRouter>
      <DiscoverPage />
    </MemoryRouter>
  );

/** Serves two featured trending titles and empty feeds everywhere else. */
export function installDiscoverMocks() {
  beforeEach(() => {
    localStorage.clear();
    useBrowsingPreferences.setState({
      hideWatched: false,
      servicesByRegion: {},
      persistenceFailed: false,
    });
    vi.mocked(getStreamingProviders).mockResolvedValue(streamingProviders);
    vi.mocked(getStreamingProviderSection).mockResolvedValue(emptyResponse);
    vi.mocked(getDiscoverySection).mockImplementation(async (section) =>
      section === 'trending'
        ? {
            results: [
              {
                id: 12,
                mediaType: 'movie',
                title: 'Trending Feature',
                posterUrl: '/poster.jpg',
                backdropUrl: '/backdrop.jpg',
                releaseDate: '2025-04-12',
                description: 'A featured story.',
                rating: 8.2,
              },
              {
                id: 13,
                mediaType: 'tv',
                title: 'Featured Series',
                posterUrl: '/series-poster.jpg',
                backdropUrl: '/series-backdrop.jpg',
                firstAirDate: '2024-03-01',
                rating: 7.4,
              },
            ],
            page: 1,
            totalPages: 1,
            totalResults: 2,
          }
        : emptyResponse
    );
  });
}
