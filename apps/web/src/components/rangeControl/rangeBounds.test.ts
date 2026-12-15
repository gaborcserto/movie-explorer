import { clampToBounds, sliderPosition, stepBound } from './rangeBounds';

const rating = { min: 0, max: 10, step: 0.5 };

test('steps a lower bound up from unrestricted and clears it again at the scale start', () => {
  expect(stepBound('', 1, rating, 'from')).toBe('0.5');
  expect(stepBound('0.5', -1, rating, 'from')).toBe('');
  expect(stepBound('', -1, rating, 'from')).toBe('');
});

test('steps an upper bound down from unrestricted and clears it again at the scale end', () => {
  expect(stepBound('', -1, rating, 'to')).toBe('9.5');
  expect(stepBound('9.5', 1, rating, 'to')).toBe('');
  expect(stepBound('10', 1, rating, 'to')).toBe('');
});

test('never steps past the scale', () => {
  expect(stepBound('10', 1, rating, 'from')).toBe('10');
  // A zero upper bound is a real value, not the unrestricted end.
  expect(stepBound('0', -1, rating, 'to')).toBe('0');
});

test('positions typed values outside the scale at the nearest end', () => {
  expect(sliderPosition('400', 'to', { min: 0, max: 300, step: 1 })).toBe(300);
  expect(sliderPosition('abc', 'from', rating)).toBe(0);
  expect(clampToBounds(-4, rating)).toBe(0);
});
