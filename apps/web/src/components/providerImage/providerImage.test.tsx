import { fireEvent, render, screen } from '@testing-library/react';

import ProviderImage from '.';

test('uses the local override and falls back to the provider name if it fails', () => {
  render(
    <ProviderImage
      provider={{ id: 8, name: 'Netflix', logoUrl: '/remote.png' }}
    />
  );
  const image = screen.getByRole('presentation');
  expect(image.getAttribute('src')).toContain('netflix.webp');
  fireEvent.error(image);
  expect(screen.getByText('Netflix')).toBeInTheDocument();
});

test('uses the regional catalog logo when no local override exists', () => {
  render(
    <ProviderImage
      provider={{ id: 12345, name: 'Service', logoUrl: '/service.png' }}
    />
  );
  expect(screen.getByRole('presentation')).toHaveAttribute(
    'src',
    '/service.png'
  );
});
