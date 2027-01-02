// Moc belongs to the tryb uproszczony alone (the author, 22.12.2026, of the new
// Targowisko: „pokazuje teraz moc nawet pomimo wyłączenia trybu uproszczonego -
// nie powinno tak być”; DECISIONS.md, "Moc tylko w trybie uproszczonym"). Every
// text of the page that names it is counted here with what keeps it out of
// sight without the mode, so a new one is written only after asking for the
// mode: `simpleMode()` (power.js), or numbers the server sends in the mode alone
// (simpleOn in src/server/characters.js). The Targowisko's pages one by one in
// both modes: market-screens-page.test.js.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const CLIENT = new URL('../src/client/', import.meta.url);

// By file: how many texts name Moc, and what each waits for.
const NAMED = {
  'app.js': [1, 'the switch in the Ustawienia, which says what the mode does'],
  'brotherhood-tale.js': [1, 'simpleMode()'],
  'companion-page.js': [8, 'simpleFor, and "Załóż najlepsze" there only then'],
  'companions.js': [1, 'simpleMode()'],
  'guild-apply.js': [1, 'simpleMode()'],
  'hermit-level.js': [2, 'byPower, which asks simpleMode()'],
  'hermit-quality.js': [1, 'byPower, which asks simpleMode()'],
  'market-screens.js': [3, 'simpleMode()'],
  'power.js': [15, 'the cards of Moc themselves, for those who asked for the mode'],
  'screens/character.js': [7, 'simpleMode(), and "Załóż najlepsze" there only then'],
  'screens/core.js': [17, 'view.power and an Artefakt\'s own, from the server in the mode alone'],
  'screens/settlement.js': [5, 'simpleMode(), which the Zaklinaczka\'s two of the wearers ask for too'],
  'screens/stats.js': [1, 'simpleMode()'],
  'setting-form.js': [4, 'simpleMode()'],
};
// The words that name it: not "Moc czarów", a statistic of its own.
const TEXTS = /'(?:[^'\\\n]|\\.)*\bMoc(?:y|ą)?\b(?! czarów)(?:[^'\\\n]|\\.)*'/g;

const files = readdirSync(CLIENT, { recursive: true }).filter((file) => file.endsWith('.js'));
const code = (file) => readFileSync(new URL(file, CLIENT), 'utf8').replace(/^\s*(?:\/\/|\*).*$/gm, '');

test('every text that names Moc waits for the tryb uproszczony', () => {
  const found = Object.fromEntries(files.map((file) => [file, (code(file).match(TEXTS) ?? []).length]).filter(([, count]) => count > 0));
  assert.deepEqual(found, Object.fromEntries(Object.entries(NAMED).map(([file, [count]]) => [file, count])), 'a text with Moc: show it only with simpleMode(), then count it above');
});

// The rules of „Jak to działa?” are data, each with its own `when` (rulesNow in how.js).
test('a rule that names Moc is for the tryb uproszczony alone', () => {
  const DATA = new URL('../data/', import.meta.url);
  const rules = (value) => (!value || typeof value !== 'object' ? [] : typeof value.art === 'string' && typeof value.text === 'string' ? [value] : Object.values(value).flatMap(rules));
  const named = readdirSync(DATA)
    .filter((file) => file.endsWith('.json'))
    .flatMap((file) => rules(JSON.parse(readFileSync(new URL(file, DATA), 'utf8'))))
    .filter(({ text }) => /\bMoc(?:y|ą)?\b(?! czarów)/.test(text));
  assert.ok(named.length > 0);
  for (const { name, when } of named) assert.equal(when, 'simple', `„${name}” names Moc`);
});

test('the cards of Moc are drawn only where the mode is asked for', () => {
  for (const file of files.filter((one) => one !== 'power.js')) {
    const text = code(file);
    if (!/\b(?:powerCard|powerBox|powerChange|signedPower|itemPower)\(/.test(text)) continue;
    assert.ok(/\bsimpleMode\(\)/.test(text) || /Boolean\(view\.power\)/.test(text), `${file} shows Moc without asking for the mode`);
  }
});
