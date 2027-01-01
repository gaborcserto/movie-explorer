import { renderHook, waitFor } from '@testing-library/react';
import type { MovieDetails } from '@movie-explorer/contracts';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { getMovie } from '../../util/movieApi';
import usePreferencesStore from '../preferences/preferencesStore';
import useRecentlyViewedLocalization from './recentlyViewedLocalization';
import useRecentlyViewedStore from './recentlyViewedStore';

vi.mock('../../util/movieApi', () => ({ getMovie: vi.fn() }));

const englishMovie = {
  id: 62,
  title: '2001: A Space Odyssey',
  posterUrl: '/en-poster.jpg',
  releaseDate: '1968-04-02',
  rating: 8,
} as MovieDetails;

describe('Recently Viewed localization', () => {
  beforeEach(() => {
    vi.mocked(getMovie).mockReset();
    usePreferencesStore.setState({
      preferences: { language: 'en-US', region: 'US', newsEnabled: true },
    });
  });

  it('refreshes a title saved in Hungarian once the interface is English', async () => {
    vi.mocked(getMovie).mockResolvedValue(englishMovie);
    useRecentlyViewedStore.setState({
      items: [
        {
          mediaType: 'movie',
          id: 62,
          title: '2001: Űrodüsszeia',
          posterUrl: '/hu-poster.jpg',
          releaseDate: '1968-04-02',
          language: 'hu-HU',
        },
      ],
    });

    renderHook(() => useRecentlyViewedLocalization());

    await waitFor(() =>
      expect(useRecentlyViewedStore.getState().items).toEqual([
        expect.objectContaining({
          mediaType: 'movie',
          id: 62,
          title: '2001: A Space Odyssey',
          language: 'en-US',
        }),
      ])
    );
    expect(getMovie).toHaveBeenCalledTimes(1);
    expect(getMovie).toHaveBeenCalledWith(62);
  });

  it('keeps entries already recorded in the current language without requesting them', () => {
    useRecentlyViewedStore.setState({
      items: [
        {
          mediaType: 'movie',
          id: 62,
          title: '2001: A Space Odyssey',
          releaseDate: '1968-04-02',
          language: 'en-US',
        },
      ],
    });

    renderHook(() => useRecentlyViewedLocalization());

    expect(getMovie).not.toHaveBeenCalled();
  });

  it('keeps the saved title when the refresh fails', async () => {
    vi.mocked(getMovie).mockRejectedValue(new Error('offline'));
    useRecentlyViewedStore.setState({
      items: [
        {
          mediaType: 'movie',
          id: 63,
          title: '2001: Űrodüsszeia',
          releaseDate: '1968-04-02',
          language: 'hu-HU',
        },
      ],
    });

    renderHook(() => useRecentlyViewedLocalization());

    await waitFor(() => expect(getMovie).toHaveBeenCalledTimes(1));
    expect(useRecentlyViewedStore.getState().items[0]).toMatchObject({
      title: '2001: Űrodüsszeia',
      language: 'hu-HU',
    });
  });
});
