import { act, renderHook } from '@testing-library/react';

import useBrowsingPreferences from '../preferences/browsingPreferences';
import { useLibraryStore } from './libraryStore';
import useWatchedVisibility from './watchedVisibility';

beforeEach(() => {
  localStorage.clear();
  useBrowsingPreferences.setState({
    hideWatched: false,
    servicesByRegion: {},
    persistenceFailed: false,
  });
  useLibraryStore.setState({ items: {}, persistenceWarning: null });
});

function markWatched(mediaType: 'movie' | 'tv', id: number) {
  act(() => {
    useLibraryStore
      .getState()
      .add({ mediaType, id, title: `${mediaType} ${id}` }, 'watched');
  });
}

test('hides only watched titles while the global preference is on', () => {
  markWatched('movie', 10);
  const { result } = renderHook(() => useWatchedVisibility());

  expect(result.current.isHidden('movie', 10)).toBe(false);

  act(() => useBrowsingPreferences.getState().setHideWatched(true));

  expect(result.current.hideWatched).toBe(true);
  expect(result.current.isHidden('movie', 10)).toBe(true);
  expect(result.current.isHidden('movie', 11)).toBe(false);
});

test('keys watched state by media type so movie and series IDs do not collide', () => {
  markWatched('tv', 42);
  act(() => useBrowsingPreferences.getState().setHideWatched(true));
  const { result } = renderHook(() => useWatchedVisibility());

  expect(result.current.isHidden('tv', 42)).toBe(true);
  expect(result.current.isHidden('movie', 42)).toBe(false);
});

test('reacts immediately to the Watched collection and the preference', () => {
  act(() => useBrowsingPreferences.getState().setHideWatched(true));
  const { result } = renderHook(() => useWatchedVisibility());

  expect(result.current.isHidden('movie', 7)).toBe(false);

  markWatched('movie', 7);

  expect(result.current.isHidden('movie', 7)).toBe(true);

  act(() => {
    useLibraryStore.getState().remove('movie:7', 'watched');
  });

  expect(result.current.isHidden('movie', 7)).toBe(false);

  markWatched('movie', 8);
  act(() => useBrowsingPreferences.getState().setHideWatched(false));

  expect(result.current.isHidden('movie', 8)).toBe(false);
});

test('favorites and watchlist entries are never hidden by the Watched preference', () => {
  act(() => {
    useLibraryStore
      .getState()
      .add({ mediaType: 'movie', id: 5, title: 'Saved' }, 'favorites');
    useLibraryStore
      .getState()
      .add({ mediaType: 'movie', id: 6, title: 'Queued' }, 'watchlist');
  });
  act(() => useBrowsingPreferences.getState().setHideWatched(true));
  const { result } = renderHook(() => useWatchedVisibility());

  expect(result.current.isHidden('movie', 5)).toBe(false);
  expect(result.current.isHidden('movie', 6)).toBe(false);
});
