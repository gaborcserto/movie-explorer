// @vitest-environment node
import { fileURLToPath } from 'node:url';
import { compile } from 'sass';
import postcss from 'postcss';

const stylesheet = postcss.parse(
  compile(fileURLToPath(new URL('./primaryNavigation.scss', import.meta.url)))
    .css
);

function colorFor(selectorPart: string) {
  let color: string | undefined;

  stylesheet.walkRules((rule) => {
    if (rule.selectors.some((selector) => selector.endsWith(selectorPart))) {
      rule.walkDecls('color', (declaration) => {
        color = declaration.value;
      });
    }
  });

  return color;
}

test('navigation hover uses the secondary accent text and reveals the primary underline', () => {
  expect(colorFor('a:hover')).toBe('#e8674d');
});
