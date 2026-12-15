// @vitest-environment node
import { fileURLToPath } from 'node:url';
import { compile } from 'sass';
import postcss from 'postcss';

import {
  declarationsForMedia,
  declarationsForSelector,
} from '../../testUtils/stylesheetDeclarations';

const stylesheet = postcss.parse(
  compile(fileURLToPath(new URL('./filter.scss', import.meta.url))).css
);

test('Sort By is text navigation whose active option has a coral underline', () => {
  const group = declarationsForSelector(stylesheet, '.filter-sort-options');
  const buttons = declarationsForSelector(
    stylesheet,
    '.filter-sort-options button'
  );
  const activeButton = declarationsForSelector(
    stylesheet,
    '.filter-sort-options button[aria-pressed=true]'
  );
  const underline = declarationsForSelector(
    stylesheet,
    '.filter-sort-options button:after'
  );

  expect(group).not.toHaveProperty('border');
  expect(group).not.toHaveProperty('background');
  expect(buttons).toMatchObject({
    background: 'transparent',
    border: '0',
    'border-radius': '0',
  });
  expect(activeButton).toMatchObject({ color: '#ffffff' });
  expect(underline).toMatchObject({
    background: '#f65261',
    height: '2px',
    transform: 'scaleX(0)',
  });
});

test('transitions Sort By text color and underline, and disables both for reduced motion', () => {
  expect(
    declarationsForSelector(stylesheet, '.filter-sort-options button')
      .transition
  ).toBe('color 200ms ease');
  expect(
    declarationsForMedia(
      stylesheet,
      '.filter-sort-options button',
      '(prefers-reduced-motion: reduce)'
    ).transition
  ).toBe('none');
  expect(
    declarationsForMedia(
      stylesheet,
      '.filter-sort-options button:after',
      '(prefers-reduced-motion: reduce)'
    ).transition
  ).toBe('none');
});

test('rounds the release year and range inputs with the shared input radius', () => {
  expect(
    declarationsForSelector(stylesheet, '.filter-panel input[type=text]')[
      'border-radius'
    ]
  ).toBe('10px');
  expect(
    declarationsForSelector(stylesheet, '.filter-panel input[type=range]')
  ).not.toHaveProperty('border-radius');
});

test('renders Use my services and availability as pressable toggles with coral selection', () => {
  expect(
    declarationsForSelector(stylesheet, 'button.filter-option')
  ).toMatchObject({
    background: 'transparent',
    border: '1px solid #555555',
    'border-radius': '4px',
  });
  expect(
    declarationsForSelector(
      stylesheet,
      'button.filter-option[aria-pressed=true]'
    )
  ).toMatchObject({ background: '#d32f3f', 'border-color': '#f65261' });
  expect(
    declarationsForSelector(stylesheet, 'button.filter-panel__toggle')
  ).toMatchObject({ 'border-radius': '5px', border: '1px solid #555555' });
  expect(
    declarationsForSelector(
      stylesheet,
      'button.filter-panel__toggle[aria-pressed=true]'
    )
  ).toMatchObject({ background: '#d32f3f', 'border-color': '#d32f3f' });
});

test('mobile trigger centers its flex children at full width', () => {
  const base: Record<string, string> = {};
  const mobile: Record<string, string> = {};

  stylesheet.walkRules('.movie-filters__trigger', (rule) => {
    rule.walkDecls((decl) => {
      const target = rule.parent?.type === 'atrule' ? mobile : base;
      target[decl.prop] = decl.value;
    });
  });

  expect(base).toMatchObject({ display: 'flex', 'align-items': 'center' });
  expect(mobile).toMatchObject({
    width: '100%',
    'justify-content': 'center',
    'text-align': 'center',
  });
});

test('genre and availability toggles share a neutral outline, coral selection and visible focus', () => {
  const hover: Record<string, string> = {};
  const focus: Record<string, string> = {};

  stylesheet.walkRules('button.filter-option:hover', (rule) => {
    rule.walkDecls((decl) => {
      hover[decl.prop] = decl.value;
    });
  });
  stylesheet.walkRules('.movie-filters button:focus-visible', (rule) => {
    rule.walkDecls((decl) => {
      focus[decl.prop] = decl.value;
    });
  });

  expect(hover['border-color']).toBe('#f65261');
  expect(focus.outline).toBe('2px solid #f65261');
  expect(focus['outline-offset']).toBe('3px');
  expect(
    declarationsForSelector(stylesheet, '.filter-genres .filter-option')
  ).toMatchObject({ 'text-transform': 'capitalize' });
});

test('separates Use my services from the logo grid by the shared 16px rhythm', () => {
  expect(
    declarationsForSelector(stylesheet, 'button.filter-panel__toggle')
  ).toMatchObject({ 'margin-block': '8px 16px' });
});

test('keeps the sort options and the borderless direction arrow on one row', () => {
  expect(declarationsForSelector(stylesheet, '.filter-sort-row')).toMatchObject(
    {
      display: 'flex',
      'align-items': 'center',
    }
  );
  expect(
    declarationsForSelector(stylesheet, '.filter-sort-options')
  ).toMatchObject({
    'flex-wrap': 'nowrap',
    'min-width': '0',
  });
  expect(
    declarationsForSelector(stylesheet, 'button.filter-sort-direction')
  ).toMatchObject({
    background: 'transparent',
    border: '0',
    color: '#f65261',
  });
  expect(
    declarationsForSelector(
      stylesheet,
      'button.filter-sort-direction.is-ascending svg'
    )
  ).toMatchObject({ transform: 'rotate(180deg)' });
});

test('animates the direction arrow and disables that motion for reduced-motion users', () => {
  expect(
    declarationsForSelector(stylesheet, 'button.filter-sort-direction svg')
  ).toMatchObject({ transition: 'transform 200ms ease-in-out' });
  expect(
    declarationsForMedia(
      stylesheet,
      'button.filter-sort-direction svg',
      '(prefers-reduced-motion: reduce)'
    ).transition
  ).toBe('none');
});
