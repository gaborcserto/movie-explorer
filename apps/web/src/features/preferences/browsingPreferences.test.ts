import useBrowsingPreferences from './browsingPreferences';

const storageKey = 'movie-explorer.browsing-preferences.v1';

function savedPreferences() {
  return JSON.parse(localStorage.getItem(storageKey) ?? 'null');
}

beforeEach(() => {
  localStorage.clear();
  useBrowsingPreferences.setState({
    hideWatched: false,
    servicesByRegion: {},
    persistenceFailed: false,
  });
});

test('initializes a region with its defaults once and persists them', () => {
  useBrowsingPreferences.getState().initializeServices('HU', [8, 119]);

  expect(useBrowsingPreferences.getState().servicesByRegion).toEqual({
    HU: [8, 119],
  });
  expect(savedPreferences().servicesByRegion).toEqual({ HU: [8, 119] });
});

test('never overwrites an existing selection, including an intentionally empty one', () => {
  useBrowsingPreferences.setState({ servicesByRegion: { HU: [] } });

  useBrowsingPreferences.getState().initializeServices('HU', [8, 119]);

  expect(useBrowsingPreferences.getState().servicesByRegion).toEqual({
    HU: [],
  });
});

test('does not persist empty defaults that would read as a deliberate choice', () => {
  useBrowsingPreferences.getState().initializeServices('GB', []);

  expect(useBrowsingPreferences.getState().servicesByRegion).toEqual({});
  expect(localStorage.getItem(storageKey)).toBeNull();
});

test('keeps other regions and the watched preference when initializing a region', () => {
  useBrowsingPreferences.setState({
    hideWatched: true,
    servicesByRegion: { US: [8] },
  });

  useBrowsingPreferences.getState().initializeServices('HU', [9]);

  expect(useBrowsingPreferences.getState()).toMatchObject({
    hideWatched: true,
    servicesByRegion: { US: [8], HU: [9] },
  });
});
