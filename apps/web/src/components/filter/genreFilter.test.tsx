import { RouterProvider } from 'react-router/dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';

import Filter from './filter';

function setup(path = '/search') {
  const router = createMemoryRouter(
    [
      {
        path: '/search/:searchQuery?',
        element: <Filter />,
      },
    ],
    { initialEntries: [path] }
  );

  render(<RouterProvider router={router} />);

  return router;
}

const open = async () => {
  await userEvent.click(screen.getByRole('button', { name: /Filters & Sort/ }));
};

const genreNames = () =>
  within(screen.getByRole('list', { name: 'Genre' }))
    .getAllByRole('button')
    .map((button) => button.textContent);

test('keeps the catalog in its fixed order whatever is selected', async () => {
  setup();

  await open();

  const before = genreNames();

  await userEvent.click(
    screen.getByRole('button', { name: 'drama', pressed: false })
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'action', pressed: false })
  );

  expect(genreNames()).toEqual(before);
});

test('allows several genres to be selected at once and marks each as pressed', async () => {
  setup();

  await open();
  await userEvent.click(
    screen.getByRole('button', { name: 'drama', pressed: false })
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'comedy', pressed: false })
  );

  const list = screen.getByRole('list', { name: 'Genre' });

  expect(
    within(list)
      .getAllByRole('button', { pressed: true })
      .map((b) => b.textContent)
  ).toEqual(['comedy', 'drama']);
});

test('offers the series catalog for series browsing', async () => {
  setup('/search?view=tv');

  await open();

  expect(genreNames()).toContain('sci-fi & fantasy');
  expect(genreNames()).not.toContain('science fiction');
});

test('toggles a genre from the keyboard and keeps focus on it', async () => {
  setup();

  await open();

  const drama = screen.getByRole('button', { name: 'drama', pressed: false });

  drama.focus();
  await userEvent.keyboard('{Enter}');

  expect(drama).toHaveAttribute('aria-pressed', 'true');
  expect(drama).toHaveFocus();
});
