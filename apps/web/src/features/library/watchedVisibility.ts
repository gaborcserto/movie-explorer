import { useCallback } from 'react';

import useBrowsingPreferences from '../preferences/browsingPreferences';
import { mediaKey } from './libraryItems';
import type { LibraryMediaType } from './libraryItems';
import { useLibraryStore } from './libraryStore';

// The global Watched visibility preference, applied to discovery lists only.
// Keys combine media type and TMDB ID because movie and series IDs can collide.
export default function useWatchedVisibility() {
  const hideWatched = useBrowsingPreferences((state) => state.hideWatched);
  const items = useLibraryStore((state) => state.items);

  const isHidden = useCallback(
    (mediaType: LibraryMediaType, id: number) =>
      hideWatched &&
      Boolean(items[mediaKey(mediaType, id)]?.collections.watched),
    [hideWatched, items]
  );

  return { hideWatched, isHidden };
}
