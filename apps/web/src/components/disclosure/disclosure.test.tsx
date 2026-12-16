import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import Disclosure from './disclosure';

test('announces its state and switches between Show more and Show less', async () => {
  const onToggle = vi.fn();
  const { rerender } = render(
    <Disclosure expanded={false} controls="services" onToggle={onToggle} />
  );

  const button = screen.getByRole('button', { name: 'Show more' });

  expect(button).toHaveAttribute('aria-expanded', 'false');
  expect(button).toHaveAttribute('aria-controls', 'services');

  await userEvent.click(button);

  expect(onToggle).toHaveBeenCalledTimes(1);

  rerender(<Disclosure expanded controls="services" onToggle={onToggle} />);

  expect(screen.getByRole('button', { name: 'Show less' })).toHaveAttribute(
    'aria-expanded',
    'true'
  );
});
