// @vitest-environment node
import { fileURLToPath } from 'node:url';
import { compile } from 'sass';
import postcss from 'postcss';

import {
  declarationsForMedia,
  declarationsForSelector,
} from '../../testUtils/stylesheetDeclarations';

const stylesheet = postcss.parse(
  compile(fileURLToPath(new URL('./disclosure.scss', import.meta.url))).css
);

test('is borderless and transparent with a secondary-accent label and chevron in its default state', () => {
  expect(
    declarationsForSelector(stylesheet, '.disclosure .disclosure__button')
  ).toMatchObject({
    background: 'transparent',
    border: '0',
    color: '#e8674d',
  });
  expect(
    declarationsForSelector(stylesheet, '.disclosure .disclosure__chevron')
  ).toMatchObject({ color: '#e8674d' });
});

test('keeps centered alignment and underlines the secondary-accent label on hover without a box', () => {
  expect(declarationsForSelector(stylesheet, '.disclosure')).toMatchObject({
    'justify-content': 'center',
  });
  expect(
    declarationsForSelector(stylesheet, '.disclosure .disclosure__button:hover')
  ).toMatchObject({
    background: 'transparent',
    color: '#e8674d',
    'text-decoration': 'underline',
  });
});

test('rotates the chevron when expanded and disables motion for reduced-motion users', () => {
  expect(
    declarationsForSelector(
      stylesheet,
      '.disclosure .disclosure__button[aria-expanded=true] .disclosure__chevron'
    )
  ).toMatchObject({ transform: 'rotate(180deg)' });
  expect(
    declarationsForMedia(
      stylesheet,
      '.disclosure .disclosure__button',
      '(prefers-reduced-motion: reduce)'
    ).transition
  ).toBe('none');
});
