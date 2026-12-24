// Every sound the page asks for by name (playSound) is one it has: made in
// src/client/sound.js or recorded (data/sounds.json, effects). An unknown name
// is silent and nothing tells of it: selling a thing („coin”) and opening the
// Szczelina („portal”) made no sound until 24.12.2026.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const ROOT = new URL('../src/client/', import.meta.url);
const pages = readdirSync(ROOT, { recursive: true })
  .map(String)
  .filter((file) => file.endsWith('.js') && !file.includes('vendor'));
const { effects } = JSON.parse(readFileSync(new URL('../data/sounds.json', import.meta.url), 'utf8'));

test('every sound asked for by its name is made or recorded', () => {
  const source = readFileSync(new URL('sound.js', ROOT), 'utf8');
  const from = source.indexOf('const SOUNDS = {');
  const made = [...source.slice(from, source.indexOf('\n};', from)).matchAll(/^ {2}'?([a-z-]+)'?: \(\) =>/gm)].map(([, name]) => name);
  assert.ok(made.length > 20, `${made.length} made`);
  const known = new Set([...made, ...Object.keys(effects)]);
  let asked = 0;
  for (const file of pages) {
    const text = readFileSync(new URL(file, ROOT), 'utf8');
    for (const [, one, first, second] of text.matchAll(/playSound\((?:'([a-z-]+)'|[^'\n]*? \? '([a-z-]+)' : '([a-z-]+)')\)/g)) {
      for (const name of [one, first, second].filter(Boolean)) {
        asked += 1;
        assert.ok(known.has(name), `${file}: no sound „${name}”`);
      }
    }
  }
  assert.ok(asked > 100, `${asked} asked`);
});
