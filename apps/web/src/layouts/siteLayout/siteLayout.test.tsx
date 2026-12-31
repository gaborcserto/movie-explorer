import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';

import usePreferencesStore from '../../features/preferences/preferencesStore';
import { defaultPreferences } from '../../features/preferences/preferencesStorage';
import { i18n } from '../../i18n';
import SiteLayout from './siteLayout';

function CurrentRoute() {
  const { pathname, search } = useLocation();

  return <output aria-label="Current route">{pathname + search}</output>;
}

function renderSiteLayout(initialEntry: string) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <CurrentRoute />
      <Routes>
        <Route element={<SiteLayout />}>
          <Route
            path="/search/:searchQuery"
            element={<main id="main-content">Page content</main>}
          />
          <Route
            path="/movie/:movieId"
            element={<main id="main-content">Page content</main>}
          />
          <Route
            path="/series/:id/*"
            element={<main id="main-content">Page content</main>}
          />
          <Route
            path="/person/:id"
            element={<main id="main-content">Page content</main>}
          />
          <Route
            path="/news"
            element={<main id="main-content">Page content</main>}
          />
          <Route
            path="/library"
            element={<main id="main-content">Page content</main>}
          />
          <Route
            path="*"
            element={<main id="main-content">Page content</main>}
          />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(async () => {
  await i18n.changeLanguage('en-US');
  localStorage.clear();
  usePreferencesStore.setState({
    preferences: { ...defaultPreferences },
    persistenceFailed: false,
  });
});

test.each([
  ['/', 'Home'],
  ['/?view=movies', 'Movies'],
  ['/?view=tv', 'Series'],
  ['/search/Alien', 'Home'],
  ['/news', 'News'],
  ['/library', 'Library'],
  ['/movie/1234', 'Movies'],
  ['/series/1234', 'Series'],
  ['/series/1234/seasons/1', 'Series'],
  ['/series/1234/seasons/1/episodes/2', 'Series'],
  ['/person/1234', undefined],
  ['/not-found', undefined],
])(
  'uses the correct shared header variant and primary navigation on %s',
  (path, activeName) => {
    renderSiteLayout(path);

    const isCompact = /^\/(movie|series|person|tv)\//.test(path);
    expect(document.querySelector('.App')).toHaveClass(
      isCompact ? 'App--compact' : 'App--expanded'
    );
    if (isCompact) {
      expect(screen.queryByTestId('search-component')).toBeNull();
      expect(
        screen.getByRole('button', { name: /search movies/i })
      ).toHaveAttribute('aria-expanded', 'false');
    } else {
      expect(screen.getByTestId('search-component')).toBeVisible();
      expect(screen.getByRole('search')).toBeVisible();
      expect(
        screen.getByRole('combobox', { name: /search movies/i })
      ).toBeVisible();
      expect(screen.getByRole('button', { name: /^search$/i })).toBeVisible();
    }
    expect(screen.getByRole('button', { name: 'Menu' })).toBeVisible();
    expect(
      document.querySelector('.preferences-controls summary')
    ).toBeVisible();
    const headingLevel = path === '/library' || path === '/not-found' ? 2 : 1;

    if (!isCompact) {
      expect(
        screen.getByRole('heading', {
          name: 'FIND YOUR NEXT STORY',
          level: headingLevel,
        })
      ).toBeVisible();
    }

    if (isCompact) {
      expect(
        screen.queryByRole('navigation', { name: 'Main navigation' })
      ).toBeNull();
      expect(document.querySelector('.search-toolbar')).toBeNull();
    } else {
      const navigation = screen.getByRole('navigation', {
        name: 'Main navigation',
      });
      expect(
        within(navigation)
          .getAllByRole('link')
          .map((link) => link.textContent?.trim())
      ).toEqual(['Home', 'Movies', 'Series', 'News', 'Library']);

      if (activeName) {
        expect(
          within(navigation).getByRole('link', { name: activeName })
        ).toHaveAttribute('aria-current', 'page');
      } else {
        expect(navigation.querySelector('[aria-current="page"]')).toBeNull();
      }
    }
  }
);

test('keeps the shared navigation and search input mounted through route changes', async () => {
  const user = userEvent.setup();
  renderSiteLayout('/news');

  const navigation = screen.getByRole('navigation', {
    name: 'Main navigation',
  });
  const searchInput = screen.getByRole('combobox', { name: /search movies/i });

  expect(
    within(navigation).getByRole('link', { name: 'News' })
  ).toHaveAttribute('aria-current', 'page');

  await user.click(within(navigation).getByRole('link', { name: 'Movies' }));

  expect(screen.getByLabelText('Current route')).toHaveTextContent(
    '/?view=movies'
  );
  expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBe(
    navigation
  );
  expect(screen.getByRole('combobox', { name: /search movies/i })).toBe(
    searchInput
  );
  expect(
    within(navigation).getByRole('link', { name: 'Movies' })
  ).toHaveAttribute('aria-current', 'page');
  expect(navigation.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
});

test('opens compact Search on a detail route and submits into expanded results', async () => {
  const user = userEvent.setup();
  renderSiteLayout('/movie/1234');

  await user.click(
    screen.getByRole('button', { name: 'Search movies, series and people' })
  );
  const searchInput = screen.getByRole('combobox', { name: /search movies/i });
  await user.type(searchInput, 'Alien');
  await user.keyboard('{Enter}');

  expect(screen.getByLabelText('Current route')).toHaveTextContent(
    '/search/Alien'
  );
  expect(screen.getByRole('search')).toBeVisible();
  expect(screen.getByRole('combobox', { name: /search movies/i })).not.toBe(
    searchInput
  );
  expect(screen.getByRole('combobox', { name: /search movies/i })).toHaveValue(
    'Alien'
  );
});

test('hides News in the shared navigation when the visibility preference is off', () => {
  usePreferencesStore.getState().updatePreferences({ newsEnabled: false });
  renderSiteLayout('/');

  const navigation = screen.getByRole('navigation', {
    name: 'Main navigation',
  });
  expect(within(navigation).queryByRole('link', { name: 'News' })).toBeNull();
  expect(within(navigation).getAllByRole('link')).toHaveLength(4);
});

test('updates the shared search and navigation labels when the language changes', async () => {
  renderSiteLayout('/');

  usePreferencesStore.getState().updatePreferences({ language: 'hu-HU' });

  expect(
    await screen.findByRole('heading', {
      name: 'TALÁLD MEG A KÖVETKEZŐ TÖRTÉNETED',
      level: 1,
    })
  ).toBeVisible();
  expect(
    screen.getByRole('navigation', { name: 'Fő navigáció' })
  ).toBeVisible();
  expect(screen.getByRole('link', { name: 'Kezdőlap' })).toHaveAttribute(
    'href',
    '/'
  );

  usePreferencesStore.getState().updatePreferences({ language: 'en-US' });

  expect(
    await screen.findByRole('heading', {
      name: 'FIND YOUR NEXT STORY',
      level: 1,
    })
  ).toBeVisible();
});
