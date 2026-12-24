// Every number an item may change („Po założeniu”) has a name on the page: the
// strength of the plain blows, new in 0.8.69, stood there as „plain”
// (24.12.2026).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { VALUES_SHOWN } from '../src/engine/preview.js';

const source = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');
const keysOf = (path, name) => {
  const [, body] = source(path).match(new RegExp(`const ${name} = \\{([^]*?)\\n\\};`));
  return [...body.matchAll(/^ {2}(\w+): \['([^']+)'/gm)].map(([, key, label]) => ({ key, label }));
};

test('the character\'s: each value the engine compares, with a name and its English', () => {
  const named = keysOf('client/screens/character.js', 'CHANGES');
  assert.deepEqual(Object.keys(VALUES_SHOWN).filter((key) => !named.some((one) => one.key === key)), []);
  const english = JSON.parse(readFileSync(new URL('../data/en/strings.json', import.meta.url), 'utf8'));
  for (const { label } of named) assert.ok(english[label], label);
});

test('a companion\'s: the same', () => {
  const [, body] = source('engine/companions.js').match(/const SHOWN = \[([^]*?)\n\];/);
  const values = [...body.matchAll(/^ {2}\['(\w+)',/gm)].map(([, key]) => key);
  assert.ok(values.length >= 11);
  const named = keysOf('client/companion-preview.js', 'VALUE_NAMES').map(({ key }) => key);
  assert.deepEqual(values.filter((key) => !named.includes(key)), []);
});
