// @vitest-environment node
import { fileURLToPath } from 'node:url';
import { compile } from 'sass';
import postcss from 'postcss';

import {
  declarationsForMedia,
  declarationsForSelector,
} from './testUtils/stylesheetDeclarations';

const stylesheet = postcss.parse(
  compile(fileURLToPath(new URL('./App.scss', import.meta.url))).css
);

test('uses the shared outline action sizing, shape, and typography', () => {
  expect(declarationsForSelector(stylesheet, '.btn--outline')).toMatchObject({
    'background-color': 'transparent',
    'border-color': '#ce443c',
    'box-shadow': '0 5px 15px 0 rgba(0, 0, 0, 0.15)',
    color: '#ffffff',
    'text-transform': 'none',
  });
  expect(declarationsForSelector(stylesheet, '.btn--action')).toMatchObject({
    'border-radius': '4px',
    'font-size': '14px',
    'font-weight': '400',
    height: '36px',
    'min-height': '36px',
    padding: '8px 16px',
    'text-transform': 'none',
  });
  expect(
    declarationsForSelector(stylesheet, '.btn--action:hover')
  ).toMatchObject({
    background: 'rgba(206, 68, 60, 0.14)',
    'border-color': '#ce443c',
    color: '#ffffff',
  });

  expect(
    declarationsForSelector(stylesheet, '.btn--action:focus-visible')
  ).toMatchObject({
    outline: '2px solid #ce443c',
    'outline-offset': '3px',
  });
});

test('gives standard action buttons a 44px target on coarse pointers only', () => {
  expect(
    declarationsForMedia(stylesheet, '.btn--action', '(pointer: coarse)')
  ).toMatchObject({ height: '44px', 'min-height': '44px' });
  expect(declarationsForSelector(stylesheet, '.btn--action')).toMatchObject({
    height: '36px',
  });
});

test('uses a transparent outline button with white text and a red border', () => {
  expect(declarationsForSelector(stylesheet, '.btn--outline')).toMatchObject({
    'background-color': 'transparent',
    'border-color': '#ce443c',
    'box-shadow': '0 5px 15px 0 rgba(0, 0, 0, 0.15)',
    color: '#ffffff',
    'text-transform': 'none',
  });
});

test('outlines regular Show more and Show less with the secondary accent and medium weight', () => {
  expect(declarationsForSelector(stylesheet, '.btn--expand')).toMatchObject({
    background: 'transparent',
    'border-color': '#e8674d',
    color: '#e8674d',
    'font-weight': '500',
  });
});

test('transitions stable tab panel heights and disables that transition for reduced motion', () => {
  expect(
    declarationsForSelector(stylesheet, '.tab-panel-stable').transition
  ).toBe('min-height 220ms ease');
  expect(
    declarationsForMedia(
      stylesheet,
      '.tab-panel-stable',
      '(prefers-reduced-motion: reduce)'
    ).transition
  ).toBe('none');
});

test('fills mobile content width only for explicitly marked action buttons', () => {
  expect(declarationsForSelector(stylesheet, '.btn--mobile-full')).toEqual({});
  expect(
    declarationsForMedia(stylesheet, '.btn--mobile-full', '(width <= 480px)')
  ).toMatchObject({
    width: '100%',
    'max-width': '100%',
    'min-width': '0',
    display: 'flex',
    'align-items': 'center',
    'justify-content': 'center',
    'text-align': 'center',
    'white-space': 'normal',
    'overflow-wrap': 'anywhere',
    'box-sizing': 'border-box',
  });
  expect(
    declarationsForMedia(stylesheet, '.btn', '(width <= 480px)')
  ).not.toHaveProperty('width');
});
