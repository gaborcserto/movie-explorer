import { RouterProvider } from 'react-router/dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';

import Filter from './filter';
import { releaseYearBounds } from './filterState';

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

const earliest = () =>
  screen.getByRole('slider', { name: 'Earliest release year' });

const latest = () =>
  screen.getByRole('slider', { name: 'Latest release year' });

// Fixed calendar year so the upcoming-release ceiling is deterministic.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-06-15T12:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
});

test('the scale runs from 1870 to ten years after the current year', () => {
  expect(releaseYearBounds()).toEqual({ min: 1870, max: 2036, step: 1 });
});

test('the upper limit follows the current year when the drawer opens', async () => {
  vi.setSystemTime(new Date('2031-01-01T00:00:00Z'));
  setup();

  await open();

  expect(latest()).toHaveAttribute('max', '2041');
});

test('an unrestricted year range keeps both handles at the scale ends and sends no year bounds', async () => {
  const router = setup();

  await open();

  expect(earliest()).toHaveValue('1870');
  expect(latest()).toHaveValue('2036');
  expect(earliest()).toHaveAttribute('aria-valuetext', 'Any');
  expect(latest()).toHaveAttribute('aria-valuetext', 'Any');

  await apply();

  expect(router.state.location.search).toBe('');
});

test('typing historical years updates the handle and is sent as the exact bound', async () => {
  const router = setup();

  await open();

  await userEvent.type(section('Release Year').getByLabelText('From'), '1918');

  expect(earliest()).toHaveValue('1918');

  await userEvent.type(section('Release Year').getByLabelText('To'), '1950');

  expect(latest()).toHaveValue('1950');

  await apply();

  const params = new URLSearchParams(router.state.location.search);

  expect(params.get('yearFrom')).toBe('1918');
  expect(params.get('yearTo')).toBe('1950');
});

test('dragging a handle writes the matching year field, and reaching the far end clears that bound', async () => {
  const router = setup('/search?yearFrom=1950&yearTo=1990');

  await open();

  fireEvent.change(earliest(), { target: { value: '1930' } });

  expect(section('Release Year').getByLabelText('From')).toHaveValue('1930');

  fireEvent.change(latest(), { target: { value: '2036' } });

  expect(section('Release Year').getByLabelText('To')).toHaveValue('');

  await apply();

  const params = new URLSearchParams(router.state.location.search);

  expect(params.get('yearFrom')).toBe('1930');
  expect(params.has('yearTo')).toBe(false);
});

test('upcoming releases up to the ceiling are accepted and sent', async () => {
  const router = setup();

  await open();

  await userEvent.type(section('Release Year').getByLabelText('To'), '2030');

  expect(latest()).toHaveValue('2030');
  expect(section('Release Year').getByLabelText('To')).toHaveAttribute(
    'aria-invalid',
    'false'
  );

  await apply();

  expect(new URLSearchParams(router.state.location.search).get('yearTo')).toBe(
    '2030'
  );
});

test('reversed year ranges are flagged and block Apply until corrected', async () => {
  setup('/search?yearFrom=1990');

  await open();

  await userEvent.type(section('Release Year').getByLabelText('To'), '1980');

  expect(section('Release Year').getByLabelText('To')).toHaveAttribute(
    'aria-invalid',
    'true'
  );
  expect(
    screen.getByText('The To year must not be before the From year.')
  ).toBeVisible();
  expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
});

test('the arrow keys step whole years from either field and clear at the far end', async () => {
  setup();

  await open();

  const from = section('Release Year').getByLabelText('From');

  from.focus();
  await userEvent.keyboard('{ArrowUp}');

  expect(from).toHaveValue('1871');
  expect(earliest()).toHaveValue('1871');

  await userEvent.keyboard('{ArrowDown}');

  expect(from).toHaveValue('');
});

test('Reset restores the unrestricted year range', async () => {
  const router = setup('/search?yearFrom=1950&yearTo=1990');

  await open();
  await userEvent.click(screen.getByRole('button', { name: 'Reset' }));

  expect(section('Release Year').getByLabelText('From')).toHaveValue('');
  expect(earliest()).toHaveValue('1870');
  expect(latest()).toHaveValue('2036');

  await apply();

  expect(router.state.location.search).toBe('');
});

test('text search keeps one typed year as the single-year parameter', async () => {
  const router = setup('/search/Alien');

  await open();
  await userEvent.type(
    section('Release Year').getByLabelText('Release Year'),
    '1918'
  );
  await apply();

  expect(router.state.location.search).toContain('year=1918');
  expect(router.state.location.search).not.toContain('yearFrom');
});

test('the footer shows only the Reset and Apply buttons', async () => {
  setup();

  await open();

  expect(screen.queryByText(/Reset changes the draft/)).toBeNull();
  expect(screen.getByRole('button', { name: 'Reset' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Apply' })).toBeVisible();
});

test('section headings are plain text without decorative icons', async () => {
  setup();

  await open();

  const headings = screen.getAllByRole('heading', { level: 3 });

  expect(headings.length).toBeGreaterThan(0);
  for (const heading of headings) {
    expect(heading.querySelector('svg')).toBeNull();
  }
  expect(screen.getByRole('heading', { name: 'Availability' })).toBeVisible();
});
