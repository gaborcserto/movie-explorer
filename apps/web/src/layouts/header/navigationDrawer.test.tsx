import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';

import Header from './header';
import usePreferencesStore from '../../features/preferences/preferencesStore';
import useBrowsingPreferences from '../../features/preferences/browsingPreferences';
import { getStreamingProviders } from '../../util/apiUtils';

vi.mock('../../util/apiUtils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../util/apiUtils')>()),
  getStreamingProviders: vi.fn(),
}));

beforeEach(() => {
  localStorage.clear();
  usePreferencesStore.setState({
    preferences: { language: 'en-US', region: 'US', newsEnabled: true },
  });
  useBrowsingPreferences.setState({
    hideWatched: false,
    servicesByRegion: {},
    persistenceFailed: false,
  });
  vi.mocked(getStreamingProviders).mockImplementation(async (region) =>
    region === 'US'
      ? [{ id: 8, name: 'Netflix', logoUrl: '/netflix.png' }]
      : [{ id: 9, name: 'Other service' }]
  );
});

test('opens on detail pages, traps focus and restores it on Escape', async () => {
  render(
    <MemoryRouter initialEntries={['/movie/12']}>
      <Header />
    </MemoryRouter>
  );
  const menu = screen.getByRole('button', { name: 'Menu' });
  await userEvent.click(menu);
  const dialog = screen.getByRole('dialog', { name: 'Menu' });
  expect(dialog).toHaveFocus();
  expect(within(dialog).getByRole('link', { name: 'Movies' })).toHaveAttribute(
    'aria-current',
    'page'
  );
  await userEvent.keyboard('{Escape}');
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  );
  expect(menu).toHaveFocus();
});

test('closes language and region settings before opening the menu', async () => {
  render(
    <MemoryRouter>
      <Header />
    </MemoryRouter>
  );
  await userEvent.click(screen.getByText('Language and region settings:'));
  expect(
    screen.getByRole('combobox', { name: 'Streaming region' })
  ).toBeVisible();

  await userEvent.click(screen.getByRole('button', { name: 'Menu' }));
  expect(screen.getByRole('dialog', { name: 'Menu' })).toHaveFocus();
  expect(
    screen.queryByRole('combobox', { name: 'Streaming region' })
  ).not.toBeInTheDocument();
  await userEvent.keyboard('{Escape}');
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  );
  expect(screen.getByRole('button', { name: 'Menu' })).toHaveFocus();
});

test('persists global and region-specific selections and closes on navigation', async () => {
  render(
    <MemoryRouter>
      <Header />
    </MemoryRouter>
  );
  await userEvent.click(screen.getByRole('button', { name: 'Menu' }));
  const netflix = await screen.findByRole('button', { name: 'Netflix' });
  const hide = screen.getByRole('button', {
    name: 'Watched: Hide watched titles',
  });
  expect(hide).toHaveAttribute('aria-pressed', 'false');
  expect(netflix).toHaveAttribute('aria-pressed', 'true');
  await userEvent.click(netflix);
  await userEvent.click(hide);
  expect(hide).toHaveAttribute('aria-pressed', 'true');
  expect(netflix).toHaveAttribute('aria-pressed', 'false');
  expect(
    JSON.parse(
      localStorage.getItem('movie-explorer.browsing-preferences.v1') ?? '{}'
    )
  ).toEqual({ hideWatched: true, servicesByRegion: { US: [] } });

  act(() => usePreferencesStore.getState().updatePreferences({ region: 'HU' }));
  await userEvent.click(
    await screen.findByRole('button', { name: 'Other service' })
  );
  act(() => usePreferencesStore.getState().updatePreferences({ region: 'US' }));
  expect(
    await screen.findByRole('button', { name: 'Netflix' })
  ).toHaveAttribute('aria-pressed', 'false');
  expect(hide).toHaveAttribute('aria-pressed', 'true');
  await userEvent.click(screen.getByRole('link', { name: 'Library' }));
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  );
});

test('loads the regional catalog once and does not reload it when a service is toggled', async () => {
  render(
    <MemoryRouter>
      <Header />
    </MemoryRouter>
  );
  await userEvent.click(screen.getByRole('button', { name: 'Menu' }));
  const netflix = await screen.findByRole('button', { name: 'Netflix' });

  await userEvent.click(netflix);

  expect(netflix).toHaveAttribute('aria-pressed', 'false');
  expect(getStreamingProviders).toHaveBeenCalledTimes(1);
  expect(getStreamingProviders).toHaveBeenCalledWith(
    'US',
    expect.any(AbortSignal)
  );

  act(() => usePreferencesStore.getState().updatePreferences({ region: 'HU' }));

  await waitFor(() =>
    expect(getStreamingProviders).toHaveBeenLastCalledWith(
      'HU',
      expect.any(AbortSignal)
    )
  );
});

test('labels the drawer navigation landmark separately from the page navigation', async () => {
  render(
    <MemoryRouter>
      <Header />
    </MemoryRouter>
  );
  await userEvent.click(screen.getByRole('button', { name: 'Menu' }));
  const dialog = await screen.findByRole('dialog', { name: 'Menu' });

  expect(
    within(dialog).getByRole('navigation', { name: 'Site navigation' })
  ).toBeInTheDocument();
});

test('uses independent toggle buttons for Watched and News', async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <Header />
    </MemoryRouter>
  );
  await user.click(screen.getByRole('button', { name: 'Menu' }));
  const dialog = await screen.findByRole('dialog', { name: 'Menu' });
  const newsLink = within(dialog).getByRole('link', { name: 'News' });
  const newsSetting = within(dialog).getByRole('button', {
    name: 'News: show or hide Latest News',
  });
  const watchedSetting = within(dialog).getByRole('button', {
    name: 'Watched: Hide watched titles',
  });

  expect(newsLink.querySelectorAll('svg')).toHaveLength(1);
  expect(newsSetting).toHaveAttribute('aria-pressed', 'true');
  expect(watchedSetting).toHaveAttribute('aria-pressed', 'false');
  expect(newsSetting).toHaveTextContent('News');
  expect(newsSetting.parentElement).toHaveClass('navigation-drawer__toggles');
  expect(watchedSetting.parentElement).toBe(newsSetting.parentElement);
  expect(newsSetting).toHaveAttribute('data-tooltip', 'Hide news');
  expect(
    newsSetting.compareDocumentPosition(
      within(dialog).getByRole('heading', { name: 'My Services' })
    )
  ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

  await user.click(newsSetting);

  expect(newsSetting).toHaveAttribute('aria-pressed', 'false');
  expect(within(dialog).queryByRole('link', { name: 'News' })).toBeNull();
  expect(usePreferencesStore.getState().preferences.newsEnabled).toBe(false);
  expect(localStorage.getItem('movie-explorer.preferences.v1')).toContain(
    '"newsEnabled":false'
  );

  await act(async () => {
    usePreferencesStore.getState().updatePreferences({ language: 'hu-HU' });
  });

  expect(usePreferencesStore.getState().preferences.newsEnabled).toBe(false);
  expect(
    JSON.parse(localStorage.getItem('movie-explorer.preferences.v1') ?? '{}')
  ).toMatchObject({ language: 'hu-HU', newsEnabled: false });
});

test('toggles Watched and News independently and persists both preferences', async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <Header />
    </MemoryRouter>
  );
  await user.click(screen.getByRole('button', { name: 'Menu' }));

  const watched = screen.getByRole('button', {
    name: 'Watched: Hide watched titles',
  });
  const news = screen.getByRole('button', {
    name: 'News: show or hide Latest News',
  });

  await user.click(watched);
  expect(watched).toHaveAttribute('aria-pressed', 'true');
  expect(news).toHaveAttribute('aria-pressed', 'true');

  await user.click(news);
  expect(watched).toHaveAttribute('aria-pressed', 'true');
  expect(news).toHaveAttribute('aria-pressed', 'false');

  await user.click(watched);
  expect(watched).toHaveAttribute('aria-pressed', 'false');
  expect(news).toHaveAttribute('aria-pressed', 'false');

  expect(
    JSON.parse(localStorage.getItem('movie-explorer.preferences.v1') ?? '{}')
  ).toMatchObject({ newsEnabled: false });
  expect(
    JSON.parse(
      localStorage.getItem('movie-explorer.browsing-preferences.v1') ?? '{}'
    )
  ).toMatchObject({ hideWatched: false });
});

test('localizes the concise settings labels and accessible News name', async () => {
  render(
    <MemoryRouter>
      <Header />
    </MemoryRouter>
  );
  await userEvent.click(screen.getByRole('button', { name: 'Menu' }));

  expect(
    screen.getByRole('button', { name: 'Watched: Hide watched titles' })
  ).toHaveTextContent('Watched');
  expect(
    screen.getByRole('button', { name: 'News: show or hide Latest News' })
  ).toHaveTextContent('News');

  act(() =>
    usePreferencesStore.getState().updatePreferences({ language: 'hu-HU' })
  );

  expect(
    screen.getByRole('button', {
      name: 'Megnézett: Megnézett címek elrejtése',
    })
  ).toHaveTextContent('Megnézett');
  expect(
    screen.getByRole('button', {
      name: 'Hírek: legfrissebb hírek megjelenítése vagy elrejtése',
    })
  ).toHaveTextContent('Hírek');
});

test('shows featured and selected services compactly and expands to the full catalog without new requests', async () => {
  const catalog = [
    { id: 8, name: 'Netflix' },
    { id: 11, name: 'Hulu' },
    { id: 12, name: 'Peacock' },
    { id: 13, name: 'Paramount Plus' },
    { id: 14, name: 'Crunchyroll' },
    { id: 15, name: 'Tubi' },
    { id: 16, name: 'Pluto TV' },
    { id: 17, name: 'Starz' },
  ];
  vi.mocked(getStreamingProviders).mockResolvedValue(catalog);
  useBrowsingPreferences.setState({
    servicesByRegion: { US: [17] },
  });
  render(
    <MemoryRouter>
      <Header />
    </MemoryRouter>
  );
  await userEvent.click(screen.getByRole('button', { name: 'Menu' }));
  await screen.findByRole('button', { name: 'Netflix' });

  expect(
    screen
      .getAllByRole('button')
      .filter((button) =>
        catalog.some(({ name }) => name === button.getAttribute('aria-label'))
      )
      .map((button) => button.getAttribute('aria-label'))
  ).toEqual([
    'Netflix',
    'Hulu',
    'Peacock',
    'Paramount Plus',
    'Crunchyroll',
    'Tubi',
    'Starz',
  ]);

  await userEvent.click(screen.getByRole('button', { name: 'Show more' }));

  expect(screen.getByRole('button', { name: 'Pluto TV' })).toBeInTheDocument();
  expect(getStreamingProviders).toHaveBeenCalledTimes(1);

  await userEvent.click(screen.getByRole('button', { name: 'Show less' }));

  expect(screen.queryByRole('button', { name: 'Pluto TV' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Starz' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  expect(getStreamingProviders).toHaveBeenCalledTimes(1);
});
