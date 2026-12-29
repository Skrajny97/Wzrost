// How high an item's main number was drawn (itemRoll in src/engine/items.js) and the bar of it
// on its card. A player, 29.12.2026: „czy przedmioty na tym samym poziomie i z tej samej rangi
// losują zakres np. obrażeń? Jeśli tak to dobrze by było, żeby była taka informacja jak np.
// obecnie przy artefaktach w jakim zakresie się to wylosowało”.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { createRng, generateItem, itemRoll, itemView, raiseLevel, regearItem } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();
// A draw of its own: the bonus `at` of its range, the rest as a seed gives it.
const drawn = (at) => ({ ...createRng('roll'), int: (min, max) => Math.round(min + at * (max - min)) });
const bases = Object.values(content.basesById);
const make = (base, at, level = (base.classLevel ?? 1) + 7, more = {}) => generateItem({ baseId: base.id, level, rarityId: 'epic', ...more }, drawn(at), content);

describe("an item's draw", () => {
  test('from 0 to 1 in the range of its base, for every base that draws a bonus; none for the first Ranga', () => {
    const [with_, without] = [bases.filter((base) => base.bonus), bases.filter((base) => !base.bonus)];
    assert.ok(with_.length > 200 && without.length > 10);
    for (const base of with_) {
      assert.deepEqual([itemRoll(make(base, 0), content), itemRoll(make(base, 1), content)], [0, 1], base.id);
      const half = itemRoll(make(base, 0.5), content);
      assert.ok(Math.abs(half - 0.5) < 0.501 / (base.bonus.max - base.bonus.min), `${base.id} ${half}`);
    }
    for (const base of without) {
      assert.equal(itemRoll(make(base, 1), content), null, base.id);
      assert.equal('roll' in itemView(make(base, 1), content), false);
    }
  });

  test('it stays as it was through an upgrade, a gem, the level raised by the Kowal and a remake for another form', () => {
    for (const base of bases.filter((one) => one.bonus && one.classLevel <= 100)) {
      const item = make(base, 0.75);
      const share = itemRoll(item, content);
      assert.equal(itemRoll({ ...item, upgrade: 9, stars: 2, gem: 'ruby' }, content), share, base.id);
      assert.equal(itemRoll(raiseLevel(item, item.level + 60, content), content), share, base.id);
    }
    const staff = bases.find((one) => one.slot === 'weapon' && one.bonus && regearItem(make(one, 0.4), 'warrior', content));
    const remade = regearItem(make(staff, 0.4), 'warrior', content);
    assert.ok(Math.abs(itemRoll(remade, content) - 0.4) < 0.1);
  });

  test('a number out of the range, from before its base changed, says nothing', () => {
    const base = bases.find((one) => one.bonus && one.kind === 'armor');
    const item = make(base, 1);
    assert.equal(itemRoll({ ...item, armor: item.armor + 1 }, content), null);
    assert.equal('roll' in itemView({ ...item, armor: 1 }, content), false);
  });

  test('its card says it under the main number alone, with the bar in the colour of its rarity', async () => {
    await page.ready;
    const { propertyLines } = await import('../src/client/screens/character.js');
    const base = bases.find((one) => one.bonus && one.kind === 'weapon');
    const card = itemView(make(base, 0.62, 40), content);
    const lines = propertyLines(card);
    const notes = lines.map((line) => line.find((node) => node.classList.contains('core-roll-note')));
    assert.deepEqual(notes.map((found) => found.length), lines.map((_, index) => (index === 0 ? 1 : 0)));
    const percent = Math.round(card.roll * 100);
    assert.equal(notes[0][0].textContent, `Wylosowana wartość: ${percent}% zakresu`);
    assert.ok(lines[0].textContent.startsWith('Obrażenia: '));
    assert.equal(propertyLines({ ...card, roll: undefined })[0].find((node) => node.classList.contains('core-roll-note')).length, 0);
  });
});
