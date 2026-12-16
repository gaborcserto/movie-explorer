import { RouterProvider } from 'react-router/dom';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';

import Filter from './filter';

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

const closed = async () =>
  waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('drafts multiple filters, applies atomically, and displays only committed active count', async () => {
  const router = setup('/search?extra=keep');

  await open();

  expect(screen.getByRole('list', { name: 'Genre' })).toBeVisible();

  await userEvent.click(
    screen.getByRole('button', { name: 'science fiction', pressed: false })
  );

  expect(
    screen.getByRole('button', { name: 'science fiction', pressed: true })
  ).toBeVisible();

  await userEvent.type(section('Release Year').getByLabelText('From'), '1979');
  await userEvent.type(section('TMDB rating').getByLabelText('From'), '8');

  expect(router.state.location.search).toBe('?extra=keep');
  expect(screen.queryByLabelText(/active filters/)).toBeNull();
  expect(section('Release Year').getByLabelText('From')).toHaveValue('1979');

  await apply();
  await closed();

  expect(router.state.location.search).toBe(
    '?extra=keep&filter=science+fiction&yearFrom=1979&rating=8'
  );
  expect(screen.getByLabelText('3 active filters')).toBeVisible();

  await open();

  expect(section('Release Year').getByLabelText('From')).toHaveValue('1979');
  expect(section('TMDB rating').getByLabelText('From')).toHaveValue('8');
});

test('counts each applied genre while excluding default sorting and draft changes', async () => {
  const router = setup('/search?filter=action,adventure,crime');

  expect(screen.getByLabelText('3 active filters')).toBeVisible();

  await open();
  await userEvent.click(
    screen.getByRole('button', { name: 'drama', pressed: false })
  );

  expect(screen.getByLabelText('3 active filters')).toBeVisible();

  await userEvent.click(screen.getByRole('button', { name: 'Reset' }));
  await apply();
  await closed();

  expect(router.state.location.search).toBe('');
  expect(screen.queryByLabelText(/active filters/)).toBeNull();
});

test('Reset only changes the draft; Escape discards it and restores focus', async () => {
  const router = setup('/search?filter=drama&year=2000&rating=7');

  await open();
  await userEvent.click(screen.getByRole('button', { name: 'Reset' }));

  expect(router.state.location.search).toContain('filter=drama');
  expect(section('Release Year').getByLabelText('From')).toHaveValue('');
  expect(screen.getByLabelText('3 active filters')).toBeVisible();

  await userEvent.keyboard('{Escape}');
  await closed();
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /Filters & Sort/ })).toHaveFocus()
  );

  await open();

  expect(section('Release Year').getByLabelText('From')).toHaveValue('2000');
  expect(
    screen.getByRole('button', { name: 'drama', pressed: true })
  ).toBeVisible();

  await userEvent.click(screen.getByRole('button', { name: 'Reset' }));
  await apply();

  expect(router.state.location.search).toBe('');
});

test('backdrop dismissal discards edits; close control also restores focus', async () => {
  setup();

  await open();
  await userEvent.click(
    screen.getByRole('button', { name: 'drama', pressed: false })
  );

  fireEvent.click(
    screen.getByRole('button', { name: 'Dismiss Filters & Sort' })
  );
  await closed();
  await open();

  expect(
    screen.getByRole('button', { name: 'drama', pressed: false })
  ).toBeVisible();

  await userEvent.click(
    screen.getByRole('button', { name: 'Close Filters & Sort' })
  );
  await closed();

  await waitFor(() =>
    expect(screen.getByRole('button', { name: /Filters & Sort/ })).toHaveFocus()
  );
});

test('genre multi-selection uses OR filter values and leaves the selected group empty after removal', async () => {
  const router = setup();

  await open();
  await userEvent.click(
    screen.getByRole('button', { name: 'drama', pressed: false })
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'comedy', pressed: false })
  );

  expect(
    screen.getByRole('button', { name: 'drama', pressed: true })
  ).toBeVisible();
  expect(
    screen.getByRole('button', { name: 'comedy', pressed: true })
  ).toBeVisible();

  await apply();
  await closed();

  expect(new URLSearchParams(router.state.location.search).get('filter')).toBe(
    'comedy,drama'
  );

  await act(async () => router.navigate(-1));

  expect(router.state.location.search).toBe('');

  await act(async () => router.navigate(1));

  await open();
  await userEvent.click(
    screen.getByRole('button', { name: 'drama', pressed: true })
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'comedy', pressed: true })
  );

  expect(screen.queryByText('All Genres', { exact: true })).toBeNull();
  expect(
    within(screen.getByRole('list', { name: 'Genre' })).queryAllByRole(
      'button',
      {
        pressed: true,
      }
    )
  ).toHaveLength(0);

  await apply();

  expect(router.state.location.search).toBe('');
});

// The URL omits the default order: Popularity in descending order.
const orderParam = (ascending: boolean, field: string) => {
  if (ascending) {
    return 'asc';
  }

  return field === 'Popularity' ? null : 'desc';
};

const sortDirection = () =>
  screen.getByRole('button', { name: /^Sort direction: / });

test.each([
  ['Popularity', 'Popularity'],
  ['Title', 'Title'],
  ['Release date', 'Release Date'],
  ['Rating', 'Rating'],
])(
  'preserves supported %s sorting and toggles the direction arrow',
  async (field, sortValue) => {
    const router = setup();

    await open();
    await userEvent.click(screen.getByRole('button', { name: field }));

    const before = sortDirection().getAttribute('aria-label');

    await userEvent.click(sortDirection());

    const after = sortDirection().getAttribute('aria-label');
    const ascending = after === 'Sort direction: Ascending';

    expect(after).not.toBe(before);
    expect(sortDirection().classList.contains('is-ascending')).toBe(ascending);
    expect(router.state.location.search).toBe('');

    await apply();
    const params = new URLSearchParams(router.state.location.search);

    expect(params.get('sorting')).toBe(
      {
        Popularity: 'popularity',
        Title: 'title',
        'Release Date': 'releaseDate',
        Rating: 'rating',
      }[sortValue]
    );
    // Popularity in descending order is the default, so the URL omits it.
    expect(params.get('order')).toBe(orderParam(ascending, field));

    await open();

    expect(screen.getByRole('button', { name: field })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(sortDirection()).toHaveAccessibleName(after ?? '');

    // A second click returns to the starting direction, which decides the URL.
    await userEvent.click(sortDirection());
    await apply();

    const startedAscending = before === 'Sort direction: Ascending';

    expect(new URLSearchParams(router.state.location.search).get('order')).toBe(
      orderParam(startedAscending, field)
    );
  }
);

test('Series year filtering is labeled as First air date and Year while keeping URL semantics', async () => {
  const router = setup('/search?view=tv&year=2001');

  await open();

  expect(screen.getByRole('heading', { name: 'First air date' })).toBeVisible();
  expect(section('First air date').getByLabelText('From')).toHaveValue('2001');
  expect(section('First air date').getByLabelText('To')).toHaveValue('2001');
  expect(screen.queryByText('First-air Year')).toBeNull();

  await userEvent.clear(section('First air date').getByLabelText('From'));
  await userEvent.type(
    section('First air date').getByLabelText('From'),
    '2012'
  );
  await userEvent.clear(section('First air date').getByLabelText('To'));
  await userEvent.type(section('First air date').getByLabelText('To'), '2012');
  await userEvent.click(screen.getByRole('button', { name: 'First air date' }));

  expect(
    screen.getByRole('button', { name: 'First air date' })
  ).toHaveAttribute('aria-pressed', 'true');

  await apply();

  const params = new URLSearchParams(router.state.location.search);

  expect(params.get('view')).toBe('tv');
  expect(params.get('yearFrom')).toBe('2012');
  expect(params.get('yearTo')).toBe('2012');
  expect(params.get('year')).toBeNull();
  expect(params.get('sorting')).toBe('releaseDate');
});

test('text search keeps relevance and normalizes unsupported and duplicate URL values', async () => {
  const router = setup(
    '/search/alien?view=people&filter=invalid&filter=drama&year=1800&rating=11&sorting=title&order=asc&extra=keep'
  );

  await waitFor(() =>
    expect(router.state.location.search).toBe(
      '?view=people&filter=drama&extra=keep'
    )
  );

  await open();

  expect(screen.getByText(/Sorted by relevance/)).toBeVisible();
  expect(screen.queryByRole('group', { name: 'Sort by' })).toBeNull();
});

test('validates single-year bounds, supports arrows and Any Year', async () => {
  const router = setup();

  await open();

  expect(screen.getByRole('heading', { name: 'Release Year' })).toBeVisible();

  const input = section('Release Year').getByLabelText('From');

  expect(input).toHaveAttribute('placeholder', 'Any');
  expect(input).toHaveAttribute('inputmode', 'numeric');
  expect(input).toHaveAttribute('type', 'text');

  await userEvent.type(input, '199');

  expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();

  await userEvent.type(input, '9{ArrowUp}');

  expect(input).toHaveValue('2000');

  await userEvent.keyboard('{ArrowDown}');

  expect(input).toHaveValue('1999');

  expect(router.state.location.search).toBe('');

  await userEvent.clear(input);

  expect(input).toHaveValue('');

  await userEvent.type(input, '1869');

  expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
});

test('reversed release year ranges disable Apply until the To year is not before From', async () => {
  setup();

  await open();

  const from = section('Release Year').getByLabelText('From');
  const to = section('Release Year').getByLabelText('To');

  await userEvent.type(from, '2000');
  await userEvent.type(to, '1990');

  expect(to).toHaveAttribute('aria-invalid', 'true');
  expect(
    screen.getByText('The To year must not be before the From year.')
  ).toBeVisible();
  expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();

  await userEvent.clear(to);
  await userEvent.type(to, '2005');

  expect(to).toHaveAttribute('aria-invalid', 'false');
  expect(screen.getByRole('button', { name: 'Apply' })).toBeEnabled();
});

test('rating range keeps From and To ordered and clears each bound to Any', async () => {
  const router = setup('/search?rating=7.5');

  await open();
  const from = section('TMDB rating').getByLabelText('From');
  const to = section('TMDB rating').getByLabelText('To');

  expect(from).toHaveValue('7.5');
  expect(to).toHaveValue('');

  await userEvent.clear(from);
  await userEvent.type(from, '5.5');
  await userEvent.type(to, '8');

  expect(router.state.location.search).toBe('?rating=7.5');

  await apply();
  await closed();

  expect(router.state.location.search).toBe('?rating=5.5&ratingMax=8');

  await open();
  await userEvent.clear(section('TMDB rating').getByLabelText('To'));

  await apply();

  expect(router.state.location.search).toBe('?rating=5.5');
});

test('reversed rating ranges disable Apply and explain the error', async () => {
  setup('/search?rating=6');

  await open();

  const to = section('TMDB rating').getByLabelText('To');

  await userEvent.type(to, '4');

  expect(to).toHaveAttribute('aria-invalid', 'true');
  expect(
    screen.getByText('The minimum rating must not exceed the maximum.')
  ).toBeVisible();
  expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
});

test('rating rejects invalid manual values and Release date keeps the existing sort value', async () => {
  setup();
  await open();
  const ratingInput = section('TMDB rating').getByLabelText('From');
  await userEvent.type(ratingInput, '7.2');

  expect(ratingInput).toHaveAttribute('aria-invalid', 'true');
  expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();

  await userEvent.clear(ratingInput);
  await userEvent.type(ratingInput, '7.5');

  expect(ratingInput).toHaveValue('7.5');

  await userEvent.click(screen.getByRole('button', { name: 'Release date' }));

  expect(screen.getByRole('button', { name: 'Release date' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
});

test('rating input arrows adjust by half steps, clamp at bounds, and preserve invalid text', async () => {
  const router = setup();

  await open();
  const ratingInput = section('TMDB rating').getByLabelText('From');
  ratingInput.focus();

  await userEvent.keyboard('{ArrowUp}');

  expect(ratingInput).toHaveValue('0.5');

  await userEvent.keyboard('{ArrowUp}');

  expect(ratingInput).toHaveValue('1');

  await userEvent.keyboard('{ArrowDown}');

  expect(ratingInput).toHaveValue('0.5');

  await userEvent.keyboard('{ArrowDown}');

  expect(ratingInput).toHaveValue('');

  await userEvent.keyboard('{ArrowDown}');

  expect(ratingInput).toHaveValue('');

  await userEvent.type(ratingInput, '10');
  await userEvent.keyboard('{ArrowUp}');

  expect(ratingInput).toHaveValue('10');

  await userEvent.keyboard('{ArrowDown}');

  expect(ratingInput).toHaveValue('9.5');

  await userEvent.clear(ratingInput);
  await userEvent.type(ratingInput, '7.2');
  await userEvent.keyboard('{ArrowUp}');

  expect(ratingInput).toHaveValue('7.2');
  expect(ratingInput).toHaveAttribute('aria-invalid', 'true');
  expect(router.state.location.search).toBe('');
});

test('Back/Forward closes open drafts and reopening uses committed state', async () => {
  const router = setup('/search?yearFrom=2000&yearTo=2000');

  await open();

  await userEvent.clear(section('Release Year').getByLabelText('From'));
  await userEvent.type(section('Release Year').getByLabelText('From'), '2024');
  await userEvent.clear(section('Release Year').getByLabelText('To'));
  await userEvent.type(section('Release Year').getByLabelText('To'), '2024');

  await apply();
  await open();

  await act(async () => {
    await router.navigate(-1);
  });

  await closed();
  await open();

  expect(section('Release Year').getByLabelText('From')).toHaveValue('2000');

  await act(async () => {
    await router.navigate(1);
  });

  await closed();
  await open();

  expect(section('Release Year').getByLabelText('From')).toHaveValue('2024');
});

test('drawer traps keyboard focus, locks scrolling, dismisses via backdrop and restores focus', async () => {
  setup();
  const dialog = await open();

  expect(dialog).toHaveAttribute('aria-modal', 'true');
  expect(document.body.style.overflow).toBe('hidden');
  expect(dialog).toHaveFocus();

  await userEvent.tab({ shift: true });

  expect(screen.getByRole('button', { name: 'Apply' })).toHaveFocus();

  await userEvent.tab();

  expect(
    screen.getByRole('button', { name: 'Close Filters & Sort' })
  ).toHaveFocus();

  await userEvent.tab({ shift: true });

  expect(screen.getByRole('button', { name: 'Apply' })).toHaveFocus();

  fireEvent.click(
    screen.getByRole('button', { name: 'Dismiss Filters & Sort' })
  );
  await closed();

  expect(document.body.style.overflow).toBe('');

  await waitFor(() =>
    expect(screen.getByRole('button', { name: /Filters & Sort/ })).toHaveFocus()
  );
});

test('reduced motion dismisses immediately without an exit delay', async () => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('reduced-motion'),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
  );

  setup();

  await open();
  await userEvent.keyboard('{Escape}');

  expect(screen.queryByRole('dialog')).toBeNull();
});

test('drawer stays modal and locked after viewport resize', async () => {
  setup();
  const background = screen.getByRole('button', { name: 'Outside' });
  const backgroundRoot = Array.from(document.body.children).find((node) =>
    node.contains(background)
  ) as HTMLElement;
  let backgroundIsInert = false;
  Object.defineProperty(backgroundRoot, 'inert', {
    configurable: true,
    get: () => backgroundIsInert,
    set: (value: boolean) => {
      backgroundIsInert = value;
    },
  });
  const dialog = await open();

  expect(dialog).toHaveAttribute('aria-modal', 'true');
  expect(document.body.style.overflow).toBe('hidden');
  expect(backgroundRoot.inert).toBe(true);

  fireEvent(window, new Event('resize'));

  expect(dialog).toHaveAttribute('aria-modal', 'true');
  expect(document.body.style.overflow).toBe('hidden');
  expect(backgroundRoot.inert).toBe(true);

  await userEvent.keyboard('{Escape}');
  await closed();
});

test('unmounting the drawer restores prior scroll and background state', async () => {
  document.body.style.overflow = 'scroll';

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
    { initialEntries: ['/search'] }
  );
  const { container } = render(<RouterProvider router={router} />);
  let backgroundIsInert = false;
  Object.defineProperty(container, 'inert', {
    configurable: true,
    get: () => backgroundIsInert,
    set: (value: boolean) => {
      backgroundIsInert = value;
    },
  });

  await open();

  expect(document.body.style.overflow).toBe('hidden');
  expect(container.inert).toBe(true);

  cleanup();

  expect(document.body.style.overflow).toBe('scroll');
  expect(container.inert).toBe(false);
});

test('applies Series browse genre independently of dormant Movie genres and restores history', async () => {
  const router = setup('/search?view=tv&filter=drama');

  await open();
  await userEvent.click(
    screen.getByRole('button', { name: 'sci-fi & fantasy', pressed: false })
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'drama', pressed: false })
  );
  expect(
    screen.getByRole('button', { name: 'sci-fi & fantasy', pressed: true })
  ).toBeVisible();
  await apply();
  await closed();

  expect(
    new URLSearchParams(router.state.location.search).get('seriesGenre')
  ).toBe('drama,sci-fi & fantasy');
  expect(new URLSearchParams(router.state.location.search).get('filter')).toBe(
    'drama'
  );

  await act(async () => {
    await router.navigate(-1);
  });
  await open();

  expect(
    screen.queryByRole('button', { name: 'sci-fi & fantasy', pressed: true })
  ).toBeNull();
});

test('Series chips support removal, reset and Back/Forward restoration', async () => {
  const router = setup('/search?view=tv&seriesGenre=drama,comedy');

  await open();
  expect(
    screen.getByRole('button', { name: 'drama', pressed: true })
  ).toBeVisible();
  expect(
    screen.getByRole('button', { name: 'comedy', pressed: true })
  ).toBeVisible();

  await userEvent.click(
    screen.getByRole('button', { name: 'drama', pressed: true })
  );
  await apply();
  await closed();
  expect(
    new URLSearchParams(router.state.location.search).get('seriesGenre')
  ).toBe('comedy');

  await act(async () => {
    await router.navigate(-1);
  });
  await open();
  expect(
    screen.getByRole('button', { name: 'drama', pressed: true })
  ).toBeVisible();
  await userEvent.click(
    screen.getByRole('button', { name: 'Close Filters & Sort' })
  );
  await closed();

  await act(async () => {
    await router.navigate(1);
  });
  await open();
  expect(
    screen.queryByRole('button', { name: 'drama', pressed: true })
  ).toBeNull();
  expect(
    screen.getByRole('button', { name: 'comedy', pressed: true })
  ).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Reset' }));
  expect(
    screen.queryByRole('button', { name: 'comedy', pressed: true })
  ).toBeNull();
  expect(
    new URLSearchParams(router.state.location.search).get('seriesGenre')
  ).toBe('comedy');
  await apply();
  await closed();
  expect(
    new URLSearchParams(router.state.location.search).has('seriesGenre')
  ).toBe(false);
});
