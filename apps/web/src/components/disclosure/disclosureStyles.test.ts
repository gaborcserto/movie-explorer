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

test('is borderless and transparent with the coral accent in its default state', () => {
  expect(
    declarationsForSelector(stylesheet, '.disclosure .disclosure__button')
  ).toMatchObject({
    background: 'transparent',
    border: '0',
    color: '#f65261',
  });
  expect(
    declarationsForSelector(stylesheet, '.disclosure .disclosure__chevron')
  ).toMatchObject({ color: 'inherit' });
});

test('keeps centered alignment and lightens the accent on hover without a box', () => {
  expect(declarationsForSelector(stylesheet, '.disclosure')).toMatchObject({
    'justify-content': 'center',
  });
  expect(
    declarationsForSelector(stylesheet, '.disclosure .disclosure__button:hover')
  ).toMatchObject({ background: 'transparent', color: '#ff8c95' });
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
