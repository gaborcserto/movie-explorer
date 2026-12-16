// @vitest-environment node
import { fileURLToPath } from 'node:url';
import { compile } from 'sass';
import postcss from 'postcss';

import {
  declarationsForMedia,
  declarationsForSelector,
} from '../../testUtils/stylesheetDeclarations';

const drawerStyles = postcss.parse(
  compile(fileURLToPath(new URL('./drawer.scss', import.meta.url))).css
);
const selectStyles = postcss.parse(
  compile(
    fileURLToPath(
      new URL('../animatedSelect/animatedSelect.scss', import.meta.url)
    )
  ).css
);

test('gives drawer bodies a thin, quiet themed scrollbar instead of the browser default', () => {
  expect(
    declarationsForSelector(drawerStyles, '.drawer__content')
  ).toMatchObject({
    'scrollbar-color': '#424242 transparent',
    'scrollbar-width': 'thin',
  });
  expect(
    declarationsForSelector(drawerStyles, '.drawer__content::-webkit-scrollbar')
  ).toMatchObject({ width: '4px' });
  expect(
    declarationsForSelector(
      drawerStyles,
      '.drawer__content::-webkit-scrollbar-thumb'
    )
  ).toMatchObject({ background: '#424242' });
  expect(
    declarationsForSelector(
      drawerStyles,
      '.drawer__content::-webkit-scrollbar-thumb:hover'
    )
  ).toMatchObject({ background: '#ce443c' });
});

test('fills the mobile viewport for the navigation drawer without changing other drawers', () => {
  expect(
    declarationsForMedia(
      drawerStyles,
      '.drawer--navigation',
      '(max-width: 575.98px)'
    )
  ).toMatchObject({ height: 'auto' });
  expect(
    declarationsForMedia(
      drawerStyles,
      '.drawer--navigation .drawer__panel',
      '(max-width: 575.98px)'
    )
  ).toMatchObject({
    width: '100%',
    'max-width': 'none',
    height: '100%',
    'max-height': 'none',
  });
});

test('animated select menus share the same scrollbar definition', () => {
  expect(
    declarationsForSelector(selectStyles, '.animated-select__options')
  ).toMatchObject({
    'scrollbar-color': '#555555 #232323',
    'scrollbar-width': 'thin',
  });
  expect(
    declarationsForSelector(
      selectStyles,
      '.animated-select__options::-webkit-scrollbar-thumb'
    )
  ).toMatchObject({ background: '#555555', 'border-radius': '10px' });
});
