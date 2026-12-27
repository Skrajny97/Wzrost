// What Safari before 16.4 cannot even read. The client goes out joined into one
// script, so one such place anywhere keeps the whole game from starting on an
// older iPhone: 0.8.91 and 0.8.92 had a lookbehind on one page (27.12.2026).

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const CLIENT = new URL('../src/client/', import.meta.url);
const files = readdirSync(CLIENT, { recursive: true }).filter((file) => /\.(js|html)$/.test(file));
// Without the comments, which may name it.
const code = (file) => readFileSync(new URL(file, CLIENT), 'utf8').replace(/^\s*(?:\/\/|\*).*$/gm, '');

const UNREAD = {
  'a lookbehind in a regular expression (from 16.4)': /\(\?<[=!]/,
  'a static block in a class (from 16.4)': /\bstatic\s*\{/,
};

for (const [what, pattern] of Object.entries(UNREAD)) {
  test(`the client is without ${what}`, () => {
    assert.ok(files.length > 100, String(files.length));
    assert.deepEqual(files.filter((file) => pattern.test(code(file))), []);
  });
}
