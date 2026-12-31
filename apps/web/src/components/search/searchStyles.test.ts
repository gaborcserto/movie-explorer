// @vitest-environment node
import { fileURLToPath } from 'node:url';
import { compile } from 'sass';
import postcss, { type Root } from 'postcss';

const stylesheet = postcss.parse(
  compile(fileURLToPath(new URL('./search.scss', import.meta.url))).css
);
const detailsStylesheet = postcss.parse(
  compile(fileURLToPath(new URL('../details/details.scss', import.meta.url)))
    .css
);
const appStylesheet = postcss.parse(
  compile(fileURLToPath(new URL('../../App.scss', import.meta.url))).css
);

function declarationsFor(styles: Root, selector: string, mediaQuery?: string) {
  const declarations: Record<string, string> = {};

  styles.walkRules((rule) => {
    if (!rule.selectors.includes(selector)) {
      return;
    }

    const { parent } = rule;
    const isMatchingScope = mediaQuery
      ? parent?.type === 'atrule' && parent.params === mediaQuery
      : parent?.type === 'root';

    if (isMatchingScope) {
      rule.walkDecls((declaration) => {
        declarations[declaration.prop] = declaration.value;
      });
    }
  });

  return declarations;
}

test('preserves the original Search submit button width', () => {
  const declarations: Record<string, string> = {};

  stylesheet.walkRules((rule) => {
    if (
      rule.parent?.type !== 'root' ||
      !rule.selectors.includes('.header__search .btn')
    ) {
      return;
    }

    rule.walkDecls((declaration) => {
      declarations[declaration.prop] = declaration.value;
    });
  });

  expect(declarations).toMatchObject({
    flex: '0 0 220px',
  });
  expect(declarations.height).toBeUndefined();
  expect(declarations['align-self']).toBeUndefined();
});

test('preserves page-specific dark hero treatments without detail backdrops', () => {
  expect(declarationsFor(appStylesheet, '.header').background).toBe('#000000');
  expect(declarationsFor(appStylesheet, '.header')['border-bottom']).toBe(
    '10px solid #ce443c'
  );
  expect(
    declarationsFor(detailsStylesheet, '.header--movie-details')
  ).not.toHaveProperty('background');
  expect(stylesheet.toString()).not.toContain('movie-posters-background.webp');
  expect(appStylesheet.toString()).toContain('movie-posters-background.webp');
  expect(declarationsFor(appStylesheet, '.header:before').opacity).toBe('0.15');
  expect(
    declarationsFor(appStylesheet, '.header:after').content
  ).toBeUndefined();
  expect(
    declarationsFor(appStylesheet, '.header:before', '(max-width: 767.98px)')[
      'background-image'
    ]
  ).toContain('movie-posters-background-mobile.webp');
  // Detail heroes share the header's collage, so they need no opacity override.
  expect(
    declarationsFor(detailsStylesheet, '.header--movie-details:before').opacity
  ).toBeUndefined();
  expect(detailsStylesheet.toString()).not.toContain('detail-page__backdrop');
});

test('uses the same responsive container for the header, navigation and page content', () => {
  const container = declarationsFor(appStylesheet, '.container');
  const compactContainer = declarationsFor(
    appStylesheet,
    '.container',
    '(width <= 1024px)'
  );
  const appHeader = declarationsFor(appStylesheet, '.app-header');
  const appHeaderInner = declarationsFor(appStylesheet, '.app-header__inner');

  expect(container).toMatchObject({
    'box-sizing': 'border-box',
    'max-width': '1600px',
    'padding-inline': '60px',
    width: 'min(100% - 32px, 1600px)',
  });
  expect(compactContainer['padding-inline']).toBe('16px');
  expect(appHeader.position).toBe('absolute');
  expect(appHeaderInner['min-height']).toBe('44px');
  expect(appHeaderInner['padding-top']).toBe('10px');
  expect(appHeaderInner['padding-inline']).toBeUndefined();
  expect(
    declarationsFor(detailsStylesheet, '.movie-details')['padding-inline']
  ).toBeUndefined();
  expect(declarationsFor(appStylesheet, '.App--search')).toEqual({});
  expect(declarationsFor(appStylesheet, '.App--details')).toEqual({});
  expect(declarationsFor(appStylesheet, '.App--library')).toEqual({});

  expect(declarationsFor(stylesheet, '.header__title').padding).toBe(
    '114px 0 24px'
  );
  expect(declarationsFor(stylesheet, '.header__title')['margin-inline']).toBe(
    'clamp(32px, 8vw, 120px)'
  );
  expect(
    declarationsFor(stylesheet, '.header__title', '(max-width: 767.98px)')
      .padding
  ).toBe('80px 0 1rem');
  expect(
    declarationsFor(detailsStylesheet, '.detail-page__hero')['padding-top']
  ).toBe('100px');

  expect(declarationsFor(stylesheet, '.header__search')).toMatchObject({
    padding: '20px clamp(32px, 8vw, 120px) 56px',
    width: '100%',
  });
  expect(declarationsFor(stylesheet, '.header__search__input')).toMatchObject({
    border: '1px solid rgba(255, 255, 255, 0.08)',
    'border-radius': '10px',
  });
  expect(
    declarationsFor(stylesheet, '.header__search__input:focus')['border-color']
  ).toBe('rgba(206, 68, 60, 0.65)');
});

test('allows unbroken queries to wrap in result context and empty states', () => {
  const results = postcss.parse(
    compile(fileURLToPath(new URL('../list/list.scss', import.meta.url))).css
  );
  let wrapping: string | undefined;

  results.walkRules('.list__container', (rule) => {
    rule.walkDecls('overflow-wrap', (declaration) => {
      wrapping = declaration.value;
    });
  });

  expect(wrapping).toBe('anywhere');
});
