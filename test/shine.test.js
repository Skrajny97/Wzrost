// The divine rarity in the colours of an opal (3446 B, 24.12.2026: „za łatwo
// jest je pomylić z legendarnymi”): one rarity shines, and whatever takes its
// colour is marked for its frame and its letters (dom.js, styles.css).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, test } from 'node:test';
import { narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();
const rarities = JSON.parse(readFileSync(new URL('../data/rarities.json', import.meta.url), 'utf8'));
const styles = readFileSync(new URL('../src/client/styles.css', import.meta.url), 'utf8');
const [divine] = rarities.filter((rarity) => rarity.shine);
let dom;

before(async () => {
  await page.ready;
  dom = await import('../src/client/dom.js');
});

test('one rarity shines, the highest, in a colour of its own', async () => {
  assert.equal(rarities.filter((rarity) => rarity.shine).length, 1);
  assert.equal(divine.id, rarities.at(-1).id);
  assert.equal(new Set(rarities.map((rarity) => rarity.color)).size, rarities.length);
  const { publicContent } = await import('../src/server/content.js');
  assert.deepEqual(publicContent().rarities.filter((rarity) => rarity.shine).map((rarity) => rarity.color), [divine.color]);
});

test('what takes its colour is marked, and nothing else', () => {
  const drawn = (color) => dom.h('span', { vars: { '--rarity': color }, text: 'Amulet' });
  dom.shineOn(null);
  assert.equal(drawn(divine.color).dataset.shine, undefined);
  dom.shineOn(divine.color);
  assert.equal(drawn(divine.color).dataset.shine, '');
  for (const { color } of rarities.filter((rarity) => !rarity.shine)) assert.equal(drawn(color).dataset.shine, undefined);
  assert.equal(dom.h('span', { vars: { '--other': divine.color } }).dataset.shine, undefined);
  // Its sparks fly in an opal's colours, the others' in their own.
  assert.ok(dom.sparkColors(divine.color).length > 1);
  assert.deepEqual(dom.sparkColors(rarities[0].color), [rarities[0].color]);
});

test('its letters are see-through only where the browser fills them', () => {
  const [, filled] = styles.match(/@supports \(-webkit-background-clip: text\) or \(background-clip: text\) \{([^]*?)\n\}\n/);
  const see = (text) => (text.match(/color: transparent;/g) ?? []).length;
  const shine = styles.slice(styles.indexOf('/* The rarity that shines'));
  // Of a frame, or of the mark a phone makes under a finger, it is not.
  const letters = shine.replace(/(?:border|tap-highlight)-color: transparent;/g, '');
  assert.ok(see(filled.replace(/border-color: transparent;/g, '')) >= 2);
  assert.equal(see(letters), see(filled.replace(/border-color: transparent;/g, '')));
});
