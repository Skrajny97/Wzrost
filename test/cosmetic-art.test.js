// Every cosmetic with a picture of its own is drawn: its file is there and
// art.js knows it. The background from the Wigilia's gift had its file but was
// not on the list, so the portrait left it out without a word (the author,
// 24.12.2026: „Tło izba z kominkiem nie działa, nie wyświetla się”).

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { cosmeticArt } from '../src/client/art.js';

const data = JSON.parse(readFileSync(new URL('../data/cosmetics.json', import.meta.url), 'utf8'));
const goods = Object.values(data).find((list) => Array.isArray(list) && list[0]?.kind);

test('the frames, backgrounds and every other cosmetic with a picture', () => {
  assert.ok(goods.some((one) => one.id === 'bg-izba'));
  // A mount's skin is drawn as the mount itself (scenes.js), not from here.
  const drawn = goods.filter((one) => one.art && one.kind !== 'mountSkin');
  assert.ok(drawn.length > 15);
  for (const { id, art } of drawn) {
    assert.equal(cosmeticArt(art), `/art/cosmetics/${art}.png`, id);
    assert.ok(existsSync(new URL(`../src/client/art/cosmetics/${art}.png`, import.meta.url)), id);
  }
});
