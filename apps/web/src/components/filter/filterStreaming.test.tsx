import { RouterProvider } from 'react-router/dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';

import Filter from './filter';
import usePreferencesStore from '../../features/preferences/preferencesStore';
import useBrowsingPreferences from '../../features/preferences/browsingPreferences';
import { getStreamingProviders } from '../../util/apiUtils';

vi.mock('../../util/apiUtils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../util/apiUtils')>()),
  getStreamingProviders: vi.fn(),
}));

const catalog = [
  { id: 8, name: 'Netflix' },
  { id: 337, name: 'Disney+' },
];

function setup(path = '/search') {
  const router = createMemoryRouter(
    [
      {
        path: '/search/:searchQuery?',
        element: (
          <>
            <Filter />
            <button type="button">Outside</button>
          </>
        ),
      },
    ],
    { initialEntries: [path] }
  );

  render(<RouterProvider router={router} />);

  return router;
}

const open = async () => {
  await userEvent.click(screen.getByRole('button', { name: /Filters & Sort/ }));

  return screen.getByRole('dialog');
};

const apply = async () =>
  userEvent.click(screen.getByRole('button', { name: 'Apply' }));

const section = (heading: string) => {
  const element = screen
    .getByRole('heading', { name: heading })
    .closest('section');

  if (!element) {
    throw new Error(`No drawer section named ${heading}`);
  }

  return within(element);
};

const searchParamsOf = (router: ReturnType<typeof setup>) =>
  new URLSearchParams(router.state.location.search);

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
  vi.mocked(getStreamingProviders).mockResolvedValue(catalog);
});

afterEach(() => {
  vi.restoreAllMocks();
});

test('My Services hides manual picks, writes only the flag, and leaves saved services unchanged', async () => {
  useBrowsingPreferences.setState({ servicesByRegion: { US: [8] } });
  const router = setup('/search?providers=337&providerRegion=US');

  await open();

  const streaming = section('Streaming services');
  const disney = await streaming.findByRole('button', { name: 'Disney+' });

  expect(disney).toHaveAttribute('aria-pressed', 'true');

  await userEvent.click(
    screen.getByRole('button', { name: 'Use my services' })
  );

  expect(
    screen.getByRole('button', { name: 'Use my services' })
  ).toHaveAttribute('aria-pressed', 'true');
  expect(streaming.getByRole('button', { name: 'Netflix' })).toBeDisabled();
  expect(streaming.getByRole('button', { name: 'Netflix' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  expect(streaming.getByRole('button', { name: 'Disney+' })).toHaveAttribute(
    'aria-pressed',
    'false'
  );
  // The saved count is announced to assistive technology, not displayed.
  expect(screen.getByText('Using 1 saved services.')).toHaveClass(
    'visually-hidden'
  );

  await userEvent.click(screen.getByRole('button', { name: 'Reset' }));
  await userEvent.click(
    screen.getByRole('button', { name: 'Use my services' })
  );
  await apply();

  expect(router.state.location.search).toBe('?services=mine');
  expect(useBrowsingPreferences.getState().servicesByRegion).toEqual({
    US: [8],
  });
});

test('enabling My Services with no saved services shows guidance instead of unfiltered results', async () => {
  useBrowsingPreferences.setState({ servicesByRegion: { US: [] } });
  setup('/search?services=mine');

  await open();

  expect(
    screen.getByRole('button', { name: 'Use my services' })
  ).toHaveAttribute('aria-pressed', 'true');
  expect(
    screen.getByText(
      'No services are saved for US. Choose services under My services in the menu.'
    )
  ).toBeVisible();
});

test('manual provider picks and availability types are applied as one canonical request', async () => {
  const router = setup('/search');

  await open();

  const netflix = await section('Streaming services').findByRole('button', {
    name: 'Netflix',
  });

  await userEvent.click(netflix);

  expect(netflix).toHaveAttribute('aria-pressed', 'true');

  await userEvent.click(
    section('Availability').getByRole('button', { name: 'Ads' })
  );
  await userEvent.click(
    section('Availability').getByRole('button', { name: 'Free' })
  );

  expect(
    section('Availability').getByRole('button', { name: 'Free' })
  ).toHaveAttribute('aria-pressed', 'true');

  await apply();

  const params = searchParamsOf(router);

  expect(params.get('providers')).toBe('8');
  expect(params.get('providerRegion')).toBe('US');
  expect(params.get('availability')).toBe('free,ads');
});

test('the shared service chooser expands to the full regional catalog through Show more', async () => {
  vi.mocked(getStreamingProviders).mockResolvedValue(
    Array.from({ length: 12 }, (_, index) => ({
      id: index + 1,
      name: `Service ${index + 1}`,
    }))
  );
  setup('/search');

  await open();

  const group = await section('Streaming services').findByRole('group', {
    name: 'Streaming services',
  });
  const before = within(group).getAllByRole('button').length;

  await userEvent.click(
    section('Streaming services').getByRole('button', { name: 'Show more' })
  );

  expect(within(group).getAllByRole('button')).toHaveLength(12);
  expect(before).toBeLessThan(12);
  expect(
    section('Streaming services').getByRole('button', { name: 'Show less' })
  ).toHaveAttribute('aria-expanded', 'true');
});

test('the catalog error offers a retry that restores the picker', async () => {
  vi.mocked(getStreamingProviders).mockRejectedValueOnce(new Error('offline'));
  setup('/search');

  await open();

  expect(
    await screen.findByText('Streaming services could not be loaded.')
  ).toBeVisible();

  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

  await waitFor(() =>
    expect(
      section('Streaming services').getByRole('button', { name: 'Netflix' })
    ).toBeVisible()
  );
});

test('runtime is a movie-only range that rejects reversed bounds', async () => {
  setup('/search');

  await open();

  const runtime = section('Runtime (minutes)');

  await userEvent.type(runtime.getByLabelText('From'), '120');
  await userEvent.type(runtime.getByLabelText('To'), '60');

  expect(
    screen.getByText('The minimum runtime must not exceed the maximum.')
  ).toBeVisible();
  expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
});

test('series browse places episode runtime between rating and streaming services', async () => {
  setup('/search?view=tv');

  await open();

  const headings = screen
    .getAllByRole('heading', { level: 3 })
    .map((heading) => heading.textContent);

  expect(headings.indexOf('TMDB rating')).toBeGreaterThanOrEqual(0);
  expect(headings.indexOf('TMDB rating')).toBeLessThan(
    headings.indexOf('Episode runtime (minutes)')
  );
  expect(headings.indexOf('Episode runtime (minutes)')).toBeLessThan(
    headings.indexOf('Streaming services')
  );
  expect(
    screen.queryByRole('heading', { name: 'Runtime (minutes)' })
  ).toBeNull();
});

test('series episode runtime applies From and To bounds to the URL', async () => {
  const router = setup('/search?view=tv');

  await open();

  const runtime = section('Episode runtime (minutes)');

  await userEvent.type(runtime.getByLabelText('From'), '30');
  await userEvent.type(runtime.getByLabelText('To'), '60');
  await apply();

  const params = searchParamsOf(router);

  expect(params.get('view')).toBe('tv');
  expect(params.get('runtimeMin')).toBe('30');
  expect(params.get('runtimeMax')).toBe('60');
});

test('series episode runtime restores from the URL, rejects reversed bounds and Reset clears them', async () => {
  const router = setup('/search?view=tv&runtimeMin=30&runtimeMax=60');

  await open();

  const runtime = section('Episode runtime (minutes)');

  expect(runtime.getByLabelText('From')).toHaveValue('30');
  expect(runtime.getByLabelText('To')).toHaveValue('60');

  await userEvent.clear(runtime.getByLabelText('From'));
  await userEvent.type(runtime.getByLabelText('From'), '120');

  expect(
    screen.getByText('The minimum runtime must not exceed the maximum.')
  ).toBeVisible();
  expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();

  await userEvent.click(screen.getByRole('button', { name: 'Reset' }));
  await apply();

  const params = searchParamsOf(router);

  expect(params.has('runtimeMin')).toBe(false);
  expect(params.has('runtimeMax')).toBe(false);
});

test('series episode runtime labels are localized to Hungarian', async () => {
  usePreferencesStore.getState().updatePreferences({ language: 'hu-HU' });

  try {
    setup('/search?view=tv');

    await userEvent.click(
      screen.getByRole('button', { name: /Szűrés és rendezés/ })
    );

    const runtime = section('Epizódhossz (perc)');

    expect(runtime.getByLabelText('Tól')).toBeVisible();
    expect(runtime.getByLabelText('Ig')).toBeVisible();
    expect(
      screen.queryByRole('heading', { name: 'Játékidő (perc)' })
    ).toBeNull();
  } finally {
    usePreferencesStore.getState().updatePreferences({ language: 'en-US' });
  }
});

test('text search keeps only the single release year, rating and genre controls', async () => {
  setup('/search/Alien');

  await open();

  expect(
    screen.queryByRole('heading', { name: 'Runtime (minutes)' })
  ).toBeNull();
  expect(
    screen.queryByRole('heading', { name: 'Streaming services' })
  ).toBeNull();
  expect(screen.queryByRole('heading', { name: 'Availability' })).toBeNull();
  expect(screen.getByRole('heading', { name: 'Release Year' })).toBeVisible();
});

test('toggling Use my services keeps the provider grid in the same place directly below the button', async () => {
  useBrowsingPreferences.setState({ servicesByRegion: { US: [8] } });
  setup('/search');

  await open();

  const toggle = screen.getByRole('button', { name: 'Use my services' });
  const grid = section('Streaming services').getByRole('group', {
    name: 'Streaming services',
  });

  expect(toggle.nextElementSibling).toBe(grid.parentElement);

  await userEvent.click(toggle);

  expect(toggle.nextElementSibling).toBe(grid.parentElement);
  expect(
    screen.queryByText(/Using \d+ saved services|saved services\./)
  ).toHaveClass('visually-hidden');
});
