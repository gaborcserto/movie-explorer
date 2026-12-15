// @vitest-environment node
import { fileURLToPath } from 'node:url';
import { compile } from 'sass';
import postcss from 'postcss';

import { declarationsForSelector } from '../../testUtils/stylesheetDeclarations';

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

test('gives drawer bodies the dark themed scrollbar instead of the browser default', () => {
  expect(
    declarationsForSelector(drawerStyles, '.drawer__content')
  ).toMatchObject({
    'scrollbar-color': '#555555 #232323',
    'scrollbar-width': 'thin',
  });
  expect(
    declarationsForSelector(drawerStyles, '.drawer__content::-webkit-scrollbar')
  ).toMatchObject({ width: '6px' });
  expect(
    declarationsForSelector(
      drawerStyles,
      '.drawer__content::-webkit-scrollbar-thumb:hover'
    )
  ).toMatchObject({ background: '#d32f3f' });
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
