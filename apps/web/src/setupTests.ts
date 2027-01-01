import { TextDecoder, TextEncoder } from 'node:util';
import { afterEach } from 'vite-plus/test';
import '@testing-library/jest-dom/vitest';

import './i18n';
import { clearRequestCaches } from './util/requestCache';

// Module-level request caches must not carry responses from one test into the next.
afterEach(() => {
  clearRequestCaches();
});

Object.defineProperties(globalThis, {
  TextDecoder: { value: TextDecoder },
  TextEncoder: { value: TextEncoder },
});

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

if (typeof window !== 'undefined') {
  (
    window as unknown as Window & { IS_REACT_ACT_ENVIRONMENT: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
}

if (typeof self !== 'undefined') {
  (
    self as Window & typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
}
