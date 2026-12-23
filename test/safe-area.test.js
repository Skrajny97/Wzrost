// In the iPhone app the page runs under the clock and the Dynamic Island
// (viewport-fit=cover, index.html), where nothing can be tapped: „Wróć” of
// the points given anew stood there (0.8.64). So a window that fills the
// screen, or nearly, leaves the top inset out. In a browser it is 0.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const styles = readFileSync(new URL('../src/client/styles.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [...styles.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector.trim().replace(/\s+/g, ' '), body }));
// The windows of the sheet (ui.js), not what stands inside them, nor their
// look on a computer: the app is for the iPhone alone.
const windows = rules.filter(({ selector }) => selector.split(',').some((one) => /\.sheet(--[a-z-]+)?$/.test(one.trim()) && !one.includes('desktop')));

test('a window as tall as the screen keeps clear of the clock', () => {
  const tall = windows.filter(({ body }) => /(^|[\s;])height:\s*100(%|d?vh)/.test(body) || /max-height:[^;]*\b9[3-9]d?vh/.test(body));
  assert.ok(tall.length >= 4, 'the tall windows are found');
  for (const { selector, body } of tall) assert.match(body, /env\(safe-area-inset-top/, selector);
});
