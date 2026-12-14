import { create } from 'zustand';

const storageKey = 'movie-explorer.browsing-preferences.v1';

interface BrowsingPreferences {
  hideWatched: boolean;
  servicesByRegion: Record<string, number[]>;
}

function read(): BrowsingPreferences {
  const defaults: BrowsingPreferences = {
    hideWatched: false,
    servicesByRegion: {},
  };

  try {
    const value: unknown = JSON.parse(
      localStorage.getItem(storageKey) ?? 'null'
    );

    if (
      !value ||
      typeof value !== 'object' ||
      !('hideWatched' in value) ||
      typeof value.hideWatched !== 'boolean' ||
      !('servicesByRegion' in value) ||
      !value.servicesByRegion ||
      typeof value.servicesByRegion !== 'object' ||
      Array.isArray(value.servicesByRegion)
    ) {
      return defaults;
    }

    const servicesByRegion: Record<string, number[]> = {};

    for (const [region, ids] of Object.entries(value.servicesByRegion)) {
      if (
        /^[A-Z]{2}$/.test(region) &&
        Array.isArray(ids) &&
        ids.every((id) => Number.isSafeInteger(id) && id > 0)
      ) {
        servicesByRegion[region] = ids;
      }
    }

    return { hideWatched: value.hideWatched, servicesByRegion };
  } catch {
    return defaults;
  }
}

interface State extends BrowsingPreferences {
  persistenceFailed: boolean;
  setHideWatched: (value: boolean) => void;
  initializeServices: (region: string, ids: number[]) => void;
  toggleService: (region: string, id: number) => void;
}

const useBrowsingPreferences = create<State>((set, get) => {
  const save = (preferences: BrowsingPreferences) => {
    let persistenceFailed = false;

    try {
      localStorage.setItem(storageKey, JSON.stringify(preferences));
    } catch {
      persistenceFailed = true;
    }
    set({ ...preferences, persistenceFailed });
  };

  return {
    ...read(),
    persistenceFailed: false,
    setHideWatched: (hideWatched) =>
      save({ hideWatched, servicesByRegion: get().servicesByRegion }),
    initializeServices: (region, ids) => {
      const { hideWatched, servicesByRegion } = get();

      if (servicesByRegion[region] !== undefined || ids.length === 0) {
        return;
      }

      save({
        hideWatched,
        servicesByRegion: { ...servicesByRegion, [region]: ids },
      });
    },
    toggleService: (region, id) => {
      const { hideWatched, servicesByRegion } = get();
      const selected = servicesByRegion[region] ?? [];
      save({
        hideWatched,
        servicesByRegion: {
          ...servicesByRegion,
          [region]: selected.includes(id)
            ? selected.filter((item) => item !== id)
            : [...selected, id],
        },
      });
    },
  };
});

export default useBrowsingPreferences;
