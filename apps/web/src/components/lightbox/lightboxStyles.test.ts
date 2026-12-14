// @vitest-environment node
import { fileURLToPath } from 'node:url';
import { compile } from 'sass';
import postcss from 'postcss';

import {
  declarationsForMedia,
  declarationsForSelector,
} from '../../testUtils/stylesheetDeclarations';

const stylesheet = postcss.parse(
  compile(fileURLToPath(new URL('./lightbox.scss', import.meta.url))).css
);

const declarations = (selector: string) =>
  declarationsForSelector(stylesheet, selector);

test('disables lightbox button transitions and hover/active scaling for reduced motion', () => {
  const query = '(prefers-reduced-motion: reduce)';

  expect(
    declarationsForMedia(stylesheet, '.lightbox button', query).transition
  ).toBe('none');

  [
    '.lightbox button:hover:not(:disabled)',
    '.lightbox button:active:not(:disabled)',
  ].forEach((selector) => {
    expect(declarationsForMedia(stylesheet, selector, query).transform).toBe(
      'none'
    );
  });
});

test('shares the photo overlay and control geometry with video playback', () => {
  expect(declarations('.lightbox')).toMatchObject({
    background: 'rgba(0, 0, 0, 0.9)',
    display: 'flex',
    inset: '0',
    position: 'fixed',
    'z-index': '1000',
  });
  expect(declarations('.lightbox__toolbar')).toMatchObject({
    'justify-content': 'flex-end',
    'padding-bottom': '12px',
  });
  expect(declarations('.lightbox__toolbar span')['margin-right']).toBe('auto');
  expect(declarations('.lightbox__nav--previous').left).toBe('16px');
  expect(declarations('.lightbox__nav--next').right).toBe('16px');
  expect(declarations('.video-lightbox__player iframe')).toMatchObject({
    'aspect-ratio': '16/9',
    'max-height': '100%',
    width: 'min(100%, (100dvh - 220px) * 1.7778, 1280px)',
  });
});
