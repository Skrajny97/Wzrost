// The damage each one took in a fight by its kind (#405,
// src/client/damage-kinds.js takenByKind and takenBar; DECISIONS.md,
// „Rodzaj obrażeń przeciwnika”), on just enough of a page
// (helpers/narrator-page.js): a blow by its kind less the part of the
// weapon's element and of its lightning, an effect over time by its element,
// a blow of several elements split between them; a fight saved before the
// blows carried their kind gives nothing, so its table has no such row.

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

import elements from '../data/elements.json' with { type: 'json' };
import { narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();

describe('the damage taken by kind', () => {
  let kinds;
  let kept;
  before(async () => {
    await page.ready;
    kinds = await import('../src/client/damage-kinds.js');
    // The elements as the server sends them (src/server/content.js).
    kept = page.state.content;
    page.state.content = { ...kept, elements: elements.map(({ id, name, from, color }) => ({ id, name, from, color })) };
  });
  after(() => {
    page.state.content = kept;
  });

  test('blows, the parts of their elements and effects over time, by the one who took them', () => {
    const events = [
      { kind: 'hit', actor: 'a', target: 'b', damage: 100, of: 'physical', imbued: { element: 'fire', damage: 20 } },
      { kind: 'crit', actor: 'a', target: 'b', damage: 50, of: 'frost', bolt: 10 },
      { kind: 'hit', actor: 'b', target: 'a', damage: 30, of: ['fire', 'frost'] },
      { kind: 'tick', target: 'b', damage: 7, element: 'poison' },
      { kind: 'tick', target: 'a', damage: 4 },
      { kind: 'summon', actor: 'b', target: 'a', damage: 9, of: 'physical' },
      { kind: 'heal', actor: 'a', target: 'a', amount: 40 },
    ];
    const taken = kinds.takenByKind(events);
    assert.deepEqual(Object.fromEntries(taken.get('b')), { physical: 80, fire: 20, frost: 40, lightning: 10, poison: 7 });
    assert.deepEqual(Object.fromEntries(taken.get('a')), { fire: 15, frost: 15, physical: 4 });
    assert.equal(taken.size, 2, 'the summon in front of a unit is no unit of the table');
  });

  test('a fight saved before 0.7.87 gives nothing, not its effects over time alone', () => {
    const events = [
      { kind: 'hit', actor: 'a', target: 'b', damage: 100 },
      { kind: 'tick', target: 'b', damage: 7 },
    ];
    assert.equal(kinds.takenByKind(events).size, 0);
  });

  test("a unit's bar names each kind with its share, in the list's order", () => {
    const bar = kinds.takenBar(new Map([['frost', 30], ['physical', 60], ['fire', 10]]));
    const text = bar.textContent.replace(/\s+/g, ' ');
    assert.ok(text.indexOf('fizyczne') < text.indexOf('ogień') && text.indexOf('ogień') < text.indexOf('mróz'), text);
    assert.match(text, /fizyczne ?60%/);
    assert.match(text, /mróz ?30%/);
    assert.equal(kinds.takenBar(new Map()).textContent, '–');
  });
});
