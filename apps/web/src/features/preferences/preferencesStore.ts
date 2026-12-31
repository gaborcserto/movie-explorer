import { create } from 'zustand';

import {
  isGuestPreferences,
  readPreferences,
  savePreferences,
  type Preferences,
} from './preferencesStorage';

interface PreferencesState {
  preferences: Preferences;
  persistenceFailed: boolean;
  updatePreferences: (patch: Partial<Preferences>) => void;
}

const usePreferencesStore = create<PreferencesState>((set, get) => ({
  preferences: readPreferences(),
  persistenceFailed: false,
  updatePreferences: (patch) => {
    const current = get().preferences;
    const preferences = { ...current, ...patch };

    if (
      !isGuestPreferences(preferences) ||
      (preferences.language === current.language &&
        preferences.region === current.region &&
        preferences.newsEnabled === current.newsEnabled)
    ) {
      return;
    }

    const persistenceFailed = !savePreferences(preferences);
    set({ preferences, persistenceFailed });
  },
}));

export default usePreferencesStore;
