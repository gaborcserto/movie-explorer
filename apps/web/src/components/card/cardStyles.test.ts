// @vitest-environment node
import { fileURLToPath } from 'node:url';
import { compile } from 'sass';
import postcss from 'postcss';

const stylesheet = postcss.parse(
  compile(fileURLToPath(new URL('./card.scss', import.meta.url))).css
);

test('clips poster cards with consistent 10px corners', () => {
  const declarations = new Map<string, string>();

  stylesheet.walkRules((rule) => {
    if (
      rule.selectors.includes('.card__image__wrapper') ||
      rule.selectors.includes('.card__image__img')
    ) {
      rule.walkDecls('border-radius', (declaration) => {
        declarations.set(rule.selector, declaration.value);
      });
    }
  });

  expect(declarations.get('.card__image__wrapper')).toBe('10px');
  expect(declarations.get('.card__image__img')).toBe('10px');
});

test('styles release years as compact neutral badges', () => {
  const declarations: Record<string, string> = {};

  stylesheet.walkRules('.card__date', (rule) => {
    rule.walkDecls((declaration) => {
      declarations[declaration.prop] = declaration.value;
    });
  });

  expect(declarations).toMatchObject({
    background: '#424242',
    border: '0',
    'border-radius': '4px',
    color: '#ffffff',
    'font-weight': '700',
    padding: '4px 8px',
  });
});

test('renders shared movie and series card titles in bold', () => {
  let fontWeight: string | undefined;

  stylesheet.walkRules('.card__title', (rule) => {
    rule.walkDecls('font-weight', (declaration) => {
      fontWeight = declaration.value;
    });
  });

  expect(fontWeight).toBe('700');
});

test('colors card rating stars and numeric ratings with the secondary accent', () => {
  const declarations: Record<string, string> = {};

  stylesheet.walkRules('.tmdb-rating', (rule) => {
    rule.walkDecls('color', (declaration) => {
      declarations.text = declaration.value;
    });
  });
  stylesheet.walkRules('.tmdb-rating svg', (rule) => {
    rule.walkDecls('color', (declaration) => {
      declarations.icon = declaration.value;
    });
  });

  expect(declarations).toEqual({ text: '#e8674d', icon: '#e8674d' });
});

test('keeps card titles white on hover and keyboard focus', () => {
  const colors: string[] = [];

  stylesheet.walkRules((rule) => {
    if (rule.selectors.some((selector) => selector.endsWith('.card__title'))) {
      rule.walkDecls('color', (declaration) => {
        colors.push(declaration.value);
      });
    }
  });

  expect(colors).toContain('#ffffff');
});
