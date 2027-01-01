import { act, renderHook } from '@testing-library/react';
import type { MovieDetails } from '@movie-explorer/contracts';
import { StrictMode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { mockData } from '../../testUtils/movieDetailsSetup';
import { ApiRequestError } from '../../util/apiErrors';
import { getMovie } from '../../util/movieApi';
import { getSeries } from '../../util/seriesApi';
import type { LibraryItem } from './libraryItems';
import { useLibraryMetadataSync } from './libraryMetadataSync';
import { useLibraryStore } from './libraryStore';

vi.mock('../../util/movieApi', () => ({ getMovie: vi.fn() }));
vi.mock('../../util/seriesApi', () => ({ getSeries: vi.fn() }));

const collections = { watched: true, favorites: false, watchlist: false };

// A legacy entry: saved before a rating was stored.
function legacyItem(id: number, mediaType: 'movie' | 'tv' = 'movie') {
  return {
    mediaType,
    id,
    title: `Title ${id}`,
    collections,
  } satisfies Omit<LibraryItem, 'metadataCheckedAt' | 'rating'>;
}

function movieAnswer(id: number, rating: number) {
  return { ...mockData, id, rating } satisfies MovieDetails;
}

async function settle() {
  await act(async () => {
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
  });
}

beforeEach(() => {
  vi.mocked(getMovie).mockReset();
  vi.mocked(getSeries).mockReset();
  localStorage.clear();
  useLibraryStore.setState({ items: {}, persistenceWarning: null });
});

describe('Library metadata sync', () => {
  it('requests each unchecked entry once, three at a time, and records the answers', async () => {
    const movieIds = [1, 2, 3, 4, 5];
    useLibraryStore.setState({
      items: Object.fromEntries(
        movieIds.map((id) => [`movie:${id}`, legacyItem(id)])
      ),
    });
    const resolvers = new Map<number, (value: MovieDetails) => void>();
    let inFlight = 0;
    let peak = 0;
    vi.mocked(getMovie).mockImplementation((id) =>
      new Promise<MovieDetails>((resolve) => {
        resolvers.set(id, resolve);
        inFlight += 1;
        peak = Math.max(peak, inFlight);
      }).finally(() => {
        inFlight -= 1;
      })
    );

    renderHook(() => useLibraryMetadataSync());
    await settle();

    expect(getMovie).toHaveBeenCalledTimes(3);
    expect(peak).toBe(3);

    // Each answer frees a slot for the next entry, so answer them in turn.
    await movieIds.reduce(async (previous, id) => {
      await previous;
      await act(async () => {
        resolvers.get(id)?.(movieAnswer(id, 7 + id / 10));
      });
      await settle();
    }, Promise.resolve());

    expect(getMovie).toHaveBeenCalledTimes(5);
    expect(peak).toBe(3);
    expect(useLibraryStore.getState().items['movie:1']).toMatchObject({
      rating: 7.1,
    });
    expect(
      useLibraryStore.getState().items['movie:1'].metadataCheckedAt
    ).toEqual(expect.any(String));
  });

  it('requests each entry once under StrictMode, which runs effects twice in development', async () => {
    useLibraryStore.setState({ items: { 'movie:21': legacyItem(21) } });
    vi.mocked(getMovie).mockResolvedValue(movieAnswer(21, 6));

    renderHook(() => useLibraryMetadataSync(), { wrapper: StrictMode });
    await settle();

    expect(getMovie).toHaveBeenCalledTimes(1);
    expect(useLibraryStore.getState().items['movie:21'].rating).toBe(6);
  });

  it('does not request entries again on later store changes during the same visit', async () => {
    useLibraryStore.setState({ items: { 'movie:9': legacyItem(9) } });
    vi.mocked(getMovie).mockResolvedValue(movieAnswer(9, 6));

    renderHook(() => useLibraryMetadataSync());
    await settle();
    act(() => {
      useLibraryStore.setState({
        items: { ...useLibraryStore.getState().items },
      });
    });
    await settle();

    expect(getMovie).toHaveBeenCalledTimes(1);
  });

  it('marks a title TMDB no longer has as checked, without inventing metadata', async () => {
    useLibraryStore.setState({ items: { 'tv:404': legacyItem(404, 'tv') } });
    vi.mocked(getSeries).mockRejectedValue(
      new ApiRequestError('not-found', 404)
    );

    renderHook(() => useLibraryMetadataSync());
    await settle();

    const stored = useLibraryStore.getState().items['tv:404'];
    expect(stored.metadataCheckedAt).toEqual(expect.any(String));
    expect(stored.rating).toBeUndefined();
  });

  it('leaves transient failures unchecked so a later visit retries them', async () => {
    useLibraryStore.setState({ items: { 'movie:7': legacyItem(7) } });
    vi.mocked(getMovie).mockRejectedValue(
      new ApiRequestError('service-unavailable', 503)
    );

    renderHook(() => useLibraryMetadataSync());
    await settle();

    expect(
      useLibraryStore.getState().items['movie:7'].metadataCheckedAt
    ).toBeUndefined();
    expect(getMovie).toHaveBeenCalledTimes(1);
  });

  it('skips entries that were already checked, so visits do not repeat requests', async () => {
    useLibraryStore.setState({
      items: {
        'movie:3': {
          ...legacyItem(3),
          metadataCheckedAt: '2026-01-01T00:00:00.000Z',
          metadataLanguage: 'en-US',
        },
      },
    });

    renderHook(() => useLibraryMetadataSync());
    await settle();

    expect(getMovie).not.toHaveBeenCalled();
  });

  it('aborts in-flight requests when the Library closes', async () => {
    useLibraryStore.setState({ items: { 'movie:11': legacyItem(11) } });
    let capturedSignal: AbortSignal | undefined;
    vi.mocked(getMovie).mockImplementation(
      (_id, signal) =>
        new Promise<MovieDetails>(() => {
          capturedSignal = signal;
        })
    );

    const { unmount } = renderHook(() => useLibraryMetadataSync());
    await settle();
    unmount();

    expect(capturedSignal?.aborted).toBe(true);
    expect(
      useLibraryStore.getState().items['movie:11'].metadataCheckedAt
    ).toBeUndefined();
  });
  it('does not request entries already recorded in the current language', async () => {
    useLibraryStore.setState({
      items: {
        'movie:31': { ...legacyItem(31), rating: 7, metadataLanguage: 'en-US' },
      },
    });

    renderHook(() => useLibraryMetadataSync());
    await settle();

    expect(getMovie).not.toHaveBeenCalled();
  });

  it('requests a saved card entry once when its language was never recorded', async () => {
    useLibraryStore.setState({
      items: {
        'movie:31': { ...legacyItem(31), rating: 7 },
      },
    });

    renderHook(() => useLibraryMetadataSync());
    await settle();

    expect(getMovie).toHaveBeenCalledTimes(1);
    expect(getMovie).toHaveBeenCalledWith(31, expect.any(AbortSignal));
  });
});
