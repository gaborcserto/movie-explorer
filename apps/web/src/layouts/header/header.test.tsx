import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';

import Header from './header';

function CurrentLocation() {
  const location = useLocation();

  return (
    <output data-testid="current-location">
      {location.pathname}
      {location.search}
    </output>
  );
}

describe('Header component', () => {
  it('keeps the shared brand and menu on detail routes', () => {
    render(
      <MemoryRouter initialEntries={['/movie/1234']}>
        <Routes>
          <Route
            path="/movie/:movieId"
            element={<Header variant="compact" />}
          />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByRole('banner')).toContainElement(
      screen.getByRole('link', { name: 'MovieExplorer' })
    );
    expect(screen.getByRole('button', { name: 'Menu' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Search movies, series and people' })
    ).toHaveAttribute('aria-expanded', 'false');
  });

  it('keeps the same header structure on Search', () => {
    render(
      <MemoryRouter initialEntries={['/search']}>
        <Routes>
          <Route path="/search" element={<Header />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: 'MovieExplorer' })).toHaveAttribute(
      'href',
      '/'
    );
    expect(screen.getByRole('banner')).toHaveClass('app-header');
    expect(screen.getByRole('button', { name: 'Menu' })).toBeInTheDocument();
  });

  it('keeps the same header structure on Home', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<Header />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByRole('banner')).toHaveClass('app-header');
  });

  it('keeps the same header structure on Collection', () => {
    render(
      <MemoryRouter initialEntries={['/library']}>
        <Routes>
          <Route path="/library" element={<Header />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByRole('banner')).toHaveClass('app-header');
    expect(screen.getByRole('button', { name: 'Menu' })).toBeInTheDocument();
  });

  it('returns to the clean Discover route from Library with the brand link', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter
        initialEntries={['/library?view=tv&filter=drama&sorting=title&page=3']}
      >
        <CurrentLocation />
        <Routes>
          <Route path="/library" element={<Header />} />
          <Route path="/" element={<Header />} />
        </Routes>
      </MemoryRouter>
    );

    await user.click(screen.getByRole('link', { name: 'MovieExplorer' }));

    expect(screen.getByTestId('current-location')).toHaveTextContent('/');
    expect(screen.getByTestId('current-location')).not.toHaveTextContent('?');
  });
});
