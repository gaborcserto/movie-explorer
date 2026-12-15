// @vitest-environment node
import { fileURLToPath } from 'node:url';
import { compile } from 'sass';
import postcss from 'postcss';

import { declarationsForSelector } from '../../testUtils/stylesheetDeclarations';

const stylesheet = postcss.parse(
  compile(fileURLToPath(new URL('./rangeControl.scss', import.meta.url))).css
);

test('stacks two overlapping range inputs so only the thumbs take pointer input', () => {
  expect(
    declarationsForSelector(stylesheet, '.range-control__thumb')
  ).toMatchObject({
    appearance: 'none',
    'pointer-events': 'none',
    background: 'transparent',
  });
  expect(
    declarationsForSelector(
      stylesheet,
      '.range-control__thumb::-webkit-slider-thumb'
    )
  ).toMatchObject({
    'pointer-events': 'auto',
    'border-radius': '50%',
    border: '2px solid #f65261',
  });
  expect(
    declarationsForSelector(
      stylesheet,
      '.range-control__thumb::-moz-range-thumb'
    )
  ).toMatchObject({ 'pointer-events': 'auto', 'border-radius': '50%' });
});

test('colors the selected range coral over a neutral track', () => {
  expect(
    declarationsForSelector(stylesheet, '.range-control__selected')
  ).toMatchObject({
    background: '#f65261',
  });
  expect(
    declarationsForSelector(stylesheet, '.range-control__rail')
  ).toMatchObject({
    background: '#555555',
  });
});

test('shows keyboard focus on the thumb rather than the invisible input', () => {
  expect(
    declarationsForSelector(
      stylesheet,
      '.range-control .range-control__thumb:focus-visible::-webkit-slider-thumb'
    )
  ).toMatchObject({ outline: '2px solid #f65261' });
  expect(
    declarationsForSelector(
      stylesheet,
      '.range-control .range-control__thumb:focus-visible'
    )
  ).toMatchObject({
    outline: 'none',
  });
});

test('keeps the From and To fields in two columns', () => {
  expect(
    declarationsForSelector(stylesheet, '.range-control__inputs')
  ).toMatchObject({
    display: 'grid',
    'grid-template-columns': 'repeat(2, minmax(0, 1fr))',
  });
});
