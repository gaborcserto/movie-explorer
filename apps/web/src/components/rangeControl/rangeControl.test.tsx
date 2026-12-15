import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import RangeControl from './rangeControl';
import type { RangeBounds } from './rangeBounds';

const rating: RangeBounds = { min: 0, max: 10, step: 0.5 };

// Holds the bounds like the drawer does, so both controls see the same state.
function Controlled({
  initialFrom = '',
  initialTo = '',
}: {
  initialFrom?: string;
  initialTo?: string;
}) {
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);

  return (
    <RangeControl
      bounds={rating}
      from={from}
      to={to}
      isValid={(text) =>
        Number.isFinite(Number(text)) &&
        Number(text) * 2 === Math.round(Number(text) * 2)
      }
      sanitize={(raw) => raw.replace(',', '.')}
      inputMode="decimal"
      sliderLabels={{ minimum: 'Minimum rating', maximum: 'Maximum rating' }}
      inputLabels={{ from: 'From', to: 'To' }}
      messages={{ invalid: 'Enter a number', reversed: 'Reversed range' }}
      onChange={(update) => {
        if ('from' in update) {
          setFrom(update.from);
        } else {
          setTo(update.to);
        }
      }}
    />
  );
}

test('moving the minimum handle updates the From field and the reverse', () => {
  render(<Controlled />);

  const minimum = screen.getByRole('slider', { name: 'Minimum rating' });
  const from = screen.getByLabelText('From');

  fireEvent.change(minimum, { target: { value: '6.5' } });

  expect(from).toHaveValue('6.5');
  expect(minimum).toHaveAttribute('aria-valuetext', '6.5');

  fireEvent.change(from, { target: { value: '7' } });

  expect(minimum).toHaveValue('7');
});

test('typing a maximum updates the maximum handle', async () => {
  render(<Controlled />);

  await userEvent.type(screen.getByLabelText('To'), '8');

  expect(screen.getByRole('slider', { name: 'Maximum rating' })).toHaveValue(
    '8'
  );
});

test('the scale ends mean unrestricted, so the bound clears rather than filtering', () => {
  render(<Controlled initialFrom="6" initialTo="8" />);

  fireEvent.change(screen.getByRole('slider', { name: 'Minimum rating' }), {
    target: { value: '0' },
  });
  fireEvent.change(screen.getByRole('slider', { name: 'Maximum rating' }), {
    target: { value: '10' },
  });

  expect(screen.getByLabelText('From')).toHaveValue('');
  expect(screen.getByLabelText('To')).toHaveValue('');
  expect(screen.getByLabelText('From')).toHaveAttribute('placeholder', 'Any');
  expect(
    screen.getByRole('slider', { name: 'Minimum rating' })
  ).toHaveAttribute('aria-valuetext', 'Any');
});

test('handles cannot cross: the minimum stops at the maximum', () => {
  render(<Controlled initialFrom="4" initialTo="6" />);

  fireEvent.change(screen.getByRole('slider', { name: 'Minimum rating' }), {
    target: { value: '9' },
  });

  expect(screen.getByLabelText('From')).toHaveValue('6');
  expect(screen.queryByRole('alert')).toBeNull();
});

test('a typed reversed range is flagged instead of being applied silently', async () => {
  render(<Controlled initialFrom="5" />);

  await userEvent.type(screen.getByLabelText('To'), '2');

  expect(screen.getByLabelText('To')).toHaveAttribute('aria-invalid', 'true');
  expect(screen.getByRole('alert')).toHaveTextContent('Reversed range');
});

test('keyboard arrows step the focused field by the scale increment', async () => {
  render(<Controlled />);

  screen.getByLabelText('From').focus();
  await userEvent.keyboard('{ArrowUp}');

  expect(screen.getByLabelText('From')).toHaveValue('0.5');
  expect(screen.getByRole('slider', { name: 'Minimum rating' })).toHaveValue(
    '0.5'
  );

  await userEvent.keyboard('{ArrowDown}');

  expect(screen.getByLabelText('From')).toHaveValue('');
});

test('invalid text is reported and does not step with the arrow keys', async () => {
  render(<Controlled initialFrom="7.2" />);

  const from = screen.getByLabelText('From');

  from.focus();
  await userEvent.keyboard('{ArrowUp}');

  expect(from).toHaveValue('7.2');
  expect(from).toHaveAttribute('aria-invalid', 'true');
  expect(screen.getByRole('alert')).toHaveTextContent('Enter a number');
});

test('exposes an accessible name for each handle and each field', () => {
  render(<Controlled />);

  expect(screen.getByRole('slider', { name: 'Minimum rating' })).toBeVisible();
  expect(screen.getByRole('slider', { name: 'Maximum rating' })).toBeVisible();
  expect(screen.getByLabelText('From')).toBeVisible();
  expect(screen.getByLabelText('To')).toBeVisible();
});
