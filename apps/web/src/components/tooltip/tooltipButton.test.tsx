import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import TooltipButton from './tooltipButton';

test('exposes the context-sensitive tooltip while keeping the accessible name', () => {
  const { rerender } = render(
    <TooltipButton aria-label="Watchlist: Dune" tooltip="Add to watchlist">
      Icon
    </TooltipButton>
  );
  const button = screen.getByRole('button', { name: 'Watchlist: Dune' });

  expect(button).toHaveAttribute('data-tooltip', 'Add to watchlist');

  rerender(
    <TooltipButton aria-label="Watchlist: Dune" tooltip="Remove from watchlist">
      Icon
    </TooltipButton>
  );

  expect(button).toHaveAttribute('data-tooltip', 'Remove from watchlist');
});

test('dismisses on Escape without letting the key close the surrounding dialog', async () => {
  render(<TooltipButton tooltip="Mark as watched">Icon</TooltipButton>);
  const button = screen.getByRole('button');

  await userEvent.tab();
  expect(button).toHaveFocus();

  const outsideKeydown = vi.fn();
  document.addEventListener('keydown', outsideKeydown);
  expect(button).not.toHaveAttribute('data-dismissed');

  fireEvent.keyDown(button, { key: 'Escape' });

  expect(button).toHaveAttribute('data-dismissed');
  expect(outsideKeydown).not.toHaveBeenCalled();

  fireEvent.blur(button);

  expect(button).not.toHaveAttribute('data-dismissed');
  document.removeEventListener('keydown', outsideKeydown);
});
