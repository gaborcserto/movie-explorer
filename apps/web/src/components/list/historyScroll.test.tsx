import { fireEvent, render, screen } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes, useNavigate } from 'react-router';

import SearchHistoryProvider from './searchHistory';
import { useHistoryScroll } from './useSearchHistory';
import { scrollToTopState } from '../../util/navigationState';

function setScrollY(value: number) {
  Object.defineProperty(window, 'scrollY', {
    configurable: true,
    writable: true,
    value,
  });
}

function TitlePage() {
  useHistoryScroll();

  return (
    <main>
      <h1>Title</h1>
      <Link to="/person/2" state={scrollToTopState}>
        Cast member
      </Link>
      <Link to="/person/3">Plain person link</Link>
    </main>
  );
}

function PersonPage() {
  useHistoryScroll();
  const navigate = useNavigate();

  return (
    <main>
      <h1>Person</h1>
      <button type="button" onClick={() => navigate(-1)}>
        Go back
      </button>
    </main>
  );
}

function renderApp(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <SearchHistoryProvider>
        <Routes>
          <Route path="/movie/:id" element={<TitlePage />} />
          <Route path="/person/:id" element={<PersonPage />} />
        </Routes>
      </SearchHistoryProvider>
    </MemoryRouter>
  );
}

const scrollTo = vi.fn();

beforeEach(() => {
  scrollTo.mockClear();
  window.scrollTo = scrollTo;
  setScrollY(0);
});

test('a cast link from a title opens the person at the top and Back restores the title position', () => {
  renderApp('/movie/1');

  setScrollY(696);
  fireEvent.click(screen.getByRole('link', { name: 'Cast member' }));

  expect(screen.getByRole('heading', { name: 'Person' })).toBeVisible();
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: 'instant' });

  // The title page shrinks as it unmounts; that clamped position must not replace the saved one.
  setScrollY(691);
  fireEvent.scroll(window);

  fireEvent.click(screen.getByRole('button', { name: 'Go back' }));

  expect(screen.getByRole('heading', { name: 'Title' })).toBeVisible();
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 696, behavior: 'instant' });
});

test('a person link without the marker keeps the normal entry behavior', () => {
  renderApp('/movie/1');

  setScrollY(500);
  fireEvent.click(screen.getByRole('link', { name: 'Plain person link' }));

  expect(screen.getByRole('heading', { name: 'Person' })).toBeVisible();
  expect(scrollTo).not.toHaveBeenCalledWith({ top: 0, behavior: 'instant' });
});
