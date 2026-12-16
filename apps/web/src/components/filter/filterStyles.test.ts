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

test('sizes range inputs like the standard Use my services button', () => {
  const button = declarationsForSelector(
    stylesheet,
    'button.filter-option.filter-action'
  );

  expect(
    declarationsForSelector(stylesheet, '.filter-panel input[type=text]')
  ).toMatchObject({
    height: button.height,
    'min-height': button.height,
    'font-size': button['font-size'],
    'line-height': button['line-height'],
    padding: button.padding,
    'border-radius': '4px',
    border: '1px solid #707070',
  });
  expect(
    declarationsForSelector(
      stylesheet,
      '.filter-panel input[type=text]::placeholder'
    )
  ).toMatchObject({ color: 'rgba(255, 255, 255, 0.72)', opacity: '1' });
});

test('gives standard outlines the shared control border and keeps accent hover and pressed borders', () => {
  expect(
    declarationsForSelector(stylesheet, 'button.filter-option.filter-action')
  ).toMatchObject({ 'border-color': '#707070' });
  // The hover and pressed selectors share one rule, so match each selector in it.
  const accentBorders: string[] = [];

  stylesheet.walkRules((rule) => {
    if (rule.selectors.some((selector) => selector.includes('filter-action'))) {
      rule.walkDecls('border-color', (decl) => {
        accentBorders.push(decl.value);
      });
    }
  });

  expect(accentBorders).toContain('#ce443c');
});

test('keeps the Filters & Sort trigger on its approved accent for hover and focus', () => {
  const triggerAccents: string[] = [];

  stylesheet.walkRules((rule) => {
    if (
      rule.selectors.some((selector) =>
        selector.includes('movie-filters__trigger')
      )
    ) {
      rule.walkDecls((decl) => {
        if (decl.value.includes('#d32f3f') || decl.prop === 'border-color') {
          triggerAccents.push(`${decl.prop}:${decl.value}`);
        }
      });
    }
  });

  expect(triggerAccents).toContain('border-color:#d32f3f');
  expect(triggerAccents).toContain('outline:2px solid #d32f3f');
  expect(triggerAccents).not.toContain('border-color:#ce443c');
});

test('raises range inputs to a 44px target on coarse pointers', () => {
  expect(
    declarationsForMedia(
      stylesheet,
      '.filter-panel input[type=text]',
      '(pointer: coarse)'
    )
  ).toMatchObject({ height: '44px', 'min-height': '44px' });
});

test('leaves slider inputs without the From / To field styling', () => {
  expect(
    declarationsForSelector(stylesheet, '.filter-panel input[type=range]')
  ).not.toHaveProperty('border-radius');
});

test('renders Use my services and availability as pressable toggles with accent selection', () => {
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
  ).toMatchObject({ background: '#ce443c', 'border-color': '#ce443c' });
});

test('genre and availability toggles share a neutral outline, accent selection and visible focus', () => {
  const hover: Record<string, string> = {};
  const focus: Record<string, string> = {};

  stylesheet.walkRules((rule) => {
    if (!rule.selectors.includes('button.filter-option:hover')) {
      return;
    }

    rule.walkDecls((decl) => {
      hover[decl.prop] = decl.value;
    });
  });
  stylesheet.walkRules('.movie-filters button:focus-visible', (rule) => {
    rule.walkDecls((decl) => {
      focus[decl.prop] = decl.value;
    });
  });

  expect(hover['border-color']).toBe('#ce443c');
  expect(hover.color).toBe('#ffffff');
  expect(focus.outline).toBe('2px solid #ce443c');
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

test('wraps the sort options beside the direction toggle when the drawer is narrow', () => {
  expect(declarationsForSelector(stylesheet, '.filter-sort-row')).toMatchObject(
    {
      display: 'flex',
      'align-items': 'center',
    }
  );
  expect(
    declarationsForSelector(stylesheet, '.filter-sort-options')
  ).toMatchObject({
    'flex-wrap': 'wrap',
    'min-width': '0',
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
