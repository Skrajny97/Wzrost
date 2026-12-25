// The ring round what has the focus is for the keyboard (keys.js and
// styles.css). Safari draws one also round whatever the page focuses by
// itself, so on an iPhone every window of the game opened with a ring round
// its ×, and the narrator's card round "Dalej".

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const listeners = {};
const dataset = {};
globalThis.window = { matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {} };
globalThis.document = {
  documentElement: { dataset },
  addEventListener: (type, listener) => (listeners[type] ??= []).push(listener),
};
await import('../src/client/keys.js');
const send = (type, event = {}) => {
  for (const listener of listeners[type]) listener(event);
};

test('after a tap there is no ring, till a key that is not of writing', () => {
  assert.ok(!('byPointer' in dataset));
  send('pointerdown');
  assert.ok('byPointer' in dataset);
  send('keydown', { key: 'a', target: { tagName: 'TEXTAREA' } });
  assert.ok('byPointer' in dataset, 'the phone’s own keyboard writes in the chat');
  send('keydown', { key: 'Tab', target: { tagName: 'TEXTAREA' } });
  assert.ok(!('byPointer' in dataset));
  send('pointerdown');
  send('keydown', { key: 'Enter', target: { tagName: 'BUTTON' } });
  assert.ok(!('byPointer' in dataset));
});

test('a field keeps its ring also after a tap, and nothing else does', () => {
  const css = readFileSync(new URL('../src/client/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\n:root\[data-by-pointer\] :focus-visible:not\(input, select, textarea, \[contenteditable\]\) \{\n  outline: none;\n\}/);
});
