import { fireEvent, render, screen } from '@testing-library/react';

import WatchProviders from './watchProviders';

const provider = {
  id: 1,
  name: 'Netflix',
  category: 'streaming' as const,
  region: 'HU',
  logoUrl: 'https://image.tmdb.org/netflix.png',
  watchUrl: 'https://www.themoviedb.org/movie/1/watch',
};

test('exposes accessible provider labels and tooltips', () => {
  render(
    <WatchProviders
      providers={[
        provider,
        { ...provider, id: 2, category: 'rent' },
        { ...provider, id: 3, category: 'buy' },
      ]}
    />
  );

  expect(screen.getByRole('heading', { name: 'Where to watch' })).toBeVisible();
  expect(screen.getByRole('heading', { name: 'Streaming' })).toBeVisible();
  expect(screen.getByRole('heading', { name: 'Rent' })).toBeVisible();
  expect(screen.getByRole('heading', { name: 'Buy' })).toBeVisible();
  const providerLogos = screen.getAllByRole('img', { name: 'Netflix' });
  const streamingLogo = providerLogos[0];
  expect(streamingLogo).toBeVisible();
  expect(providerLogos).toHaveLength(3);
  expect(streamingLogo.getAttribute('title')).toMatch(/Netflix.*Streaming/);
  expect(streamingLogo).toHaveAttribute('aria-describedby');
  expect(streamingLogo).not.toHaveAttribute('tabindex');
  expect(
    document.getElementById(
      streamingLogo.getAttribute('aria-describedby') ?? ''
    )
  ).toHaveTextContent('Streaming');
  expect(screen.queryByRole('link')).toBeNull();
  expect(screen.queryByRole('button')).toBeNull();
  expect(document.querySelectorAll('.watch-providers a')).toHaveLength(0);
  expect(screen.queryByText(/JustWatch/)).toBeNull();
});

test.each([
  ['streaming', 'Streaming'],
  ['rent', 'Rent'],
  ['buy', 'Buy'],
] as const)('renders a %s-only category', (category, label) => {
  render(<WatchProviders providers={[{ ...provider, category }]} />);

  expect(screen.getByRole('heading', { name: label })).toBeVisible();
  expect(screen.getByRole('heading', { name: 'Where to watch' })).toBeVisible();
  expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(1);
});

test.each([
  [['streaming'], ['Streaming']],
  [['rent'], ['Rent']],
  [['buy'], ['Buy']],
  [
    ['streaming', 'rent'],
    ['Streaming', 'Rent'],
  ],
  [
    ['streaming', 'buy'],
    ['Streaming', 'Buy'],
  ],
  [
    ['rent', 'buy'],
    ['Rent', 'Buy'],
  ],
  [
    ['streaming', 'rent', 'buy'],
    ['Streaming', 'Rent', 'Buy'],
  ],
] as const)(
  'renders only available categories in order: %j',
  (availableCategories, expectedLabels) => {
    const { container } = render(
      <WatchProviders
        providers={availableCategories.map((category, id) => ({
          ...provider,
          id: id + 1,
          category,
        }))}
      />
    );
    const groups = container.querySelector('.watch-providers__groups');

    expect(
      screen
        .getAllByRole('heading', { level: 3 })
        .map((heading) => heading.textContent)
    ).toEqual(expectedLabels);
    expect(groups?.children).toHaveLength(expectedLabels.length);
    expect(groups?.querySelector('.watch-providers__empty')).toBeNull();
  }
);

test('renders nothing when supported categories have no providers', () => {
  const { container } = render(<WatchProviders providers={[]} />);

  expect(container).toBeEmptyDOMElement();
});

test('falls back to the provider name when its logo fails', () => {
  render(<WatchProviders providers={[provider]} />);
  const logo = screen.getByRole('img', { name: 'Netflix' });
  const image = logo.querySelector('img');

  expect(image).toBeInTheDocument();

  if (image) {
    fireEvent.error(image);
  }

  expect(logo).toHaveTextContent('Netflix');
});

test('uses a local logo for a known provider ID and TMDB logos for others', () => {
  const { container } = render(
    <WatchProviders
      providers={[
        { ...provider, id: 8 },
        { ...provider, id: 999, name: 'Other service' },
      ]}
    />
  );
  const images = container.querySelectorAll('.watch-providers__logo img');

  expect(images).toHaveLength(2);

  expect(images[0]).toHaveAttribute(
    'src',
    expect.stringContaining('/providers/netflix.webp')
  );
  expect(images[1]).toHaveAttribute(
    'src',
    'https://image.tmdb.org/netflix.png'
  );
  expect(images[0]).toHaveAttribute('alt', '');
  expect(images[1]).toHaveAttribute('alt', '');
  expect(screen.getByRole('img', { name: 'Netflix' })).toBeVisible();
  expect(screen.getByRole('img', { name: 'Other service' })).toBeVisible();
});

test('uses Prime Video branding for distinct Amazon providers without merging categories', () => {
  render(
    <WatchProviders
      providers={[
        { ...provider, id: 9, name: 'Amazon Prime Video' },
        { ...provider, id: 10, name: 'Amazon Video', category: 'rent' },
        { ...provider, id: 10, name: 'Amazon Video', category: 'buy' },
      ]}
    />
  );

  expect(screen.getByRole('img', { name: 'Amazon Prime Video' })).toBeVisible();
  expect(screen.getAllByRole('img', { name: 'Amazon Video' })).toHaveLength(2);
  const primeLogos = document.querySelectorAll('.watch-providers__logo img');

  expect(primeLogos).toHaveLength(3);

  primeLogos.forEach((logo) => {
    expect(logo).toHaveAttribute(
      'src',
      expect.stringContaining('/providers/prime.webp')
    );
  });
});
