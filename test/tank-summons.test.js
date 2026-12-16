// The summoners' tanks (#385, the author, 16.12.2026: „I skoro Ent jest
// tankiem, to powinien stać na Przodzie, a Niedźwiedź na środku albo też na
// Przodzie”): the Ent, the oaks, the brown bear and the tur (their skills'
// `tank`) stand before the summoner's other summons and take the foes' blows
// first, whenever they were called (combat.js), and their cards stand at the
// front of the board (src/client/summon-place.js).

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { createRng, monsterCombatant, playerCombatant, simulateFight } from '../src/engine/index.js';
import { TANK_FIELD_MOST, summonField } from '../src/client/summon-place.js';
import { playerOf } from '../tools/difficulty-sim.mjs';
import { content } from './helpers/content.js';

const TANKS = ['aurochs-call', 'bear-call', 'ent-summon', 'eternal-grove', 'oak-awakening', 'oak-of-ages'];

describe('the tanks in the data', () => {
  test('the six summons that guard (style obrona: the Druid line\'s and the hunter\'s) are tanks, and no other skill is', () => {
    const tanks = content.evolutionSkills.filter((skill) => skill.params.tank).map((skill) => skill.id);
    assert.deepEqual(tanks.sort(), TANKS);
    const guards = content.evolutionSkills.filter((skill) => skill.kind === 'summon' && skill.style === 'obrona').map((skill) => skill.id);
    assert.deepEqual(guards.sort(), TANKS);
  });
});

describe('a tank takes the blows before the summons called earlier', () => {
  // A Druid at the back with a Wojownik in front, against three sturdy
  // boars, that calls its Bear before its Ent (its skills in that order).
  const fight = () => {
    const { character, equipped } = playerOf('realistic', 'mage', 100, content, 0, 'mana-shield');
    const druid = { ...playerCombatant({ character, equipped, name: 'Druid' }, content), position: 'back' };
    druid.skills = [...druid.skills].sort((a, b) => Number(b.id === 'bear-summon') - Number(a.id === 'bear-summon'));
    const { character: knight, equipped: kit } = playerOf('realistic', 'warrior', 100, content, 0);
    const warrior = { ...playerCombatant({ character: knight, equipped: kit, name: 'Wojownik', id: 'a1' }, content), position: 'front' };
    const boars = ['e0', 'e1', 'e2'].map((id) => ({ ...monsterCombatant({ monsterId: 'boar', level: 98, id }, content), hp: 1e6, maxHp: 1e6 }));
    return simulateFight({ allies: [druid, warrior], enemies: boars, rng: createRng('druid-tank'), content, record: true, maxActions: 80 });
  };

  test('with the Bear standing first, every blow at the summons lands on the Ent while it stands', () => {
    const { events } = fight();
    const ups = events.filter((event) => event.kind === 'summon' && event.state === 'up' && event.target === 'a0');
    // The Bear came first, then the Ent: only the Ent's coming says it is a tank.
    assert.deepEqual(ups.slice(0, 2).map((event) => [event.skill, event.tank ?? false]), [['bear-summon', false], ['ent-summon', true]]);
    const standing = new Set();
    let atEnt = 0;
    for (const event of events) {
      if (event.kind !== 'summon' || event.target !== 'a0') continue;
      if (event.state === 'up') standing.add(event.skill);
      else if (['gone', 'fell'].includes(event.state)) standing.delete(event.summonSkill ?? event.skill);
      else if (event.state === 'hit' && event.actor?.startsWith('e') && standing.has('ent-summon') && standing.has('bear-summon')) {
        assert.equal(event.summonSkill, 'ent-summon', `t ${event.t}: the blow went to ${event.summonSkill}`);
        atEnt += 1;
      }
    }
    assert.ok(atEnt > 3, `${atEnt} blows at the Ent while both stood`);
  });
});

describe('a tank\'s card stands at the front of the board', () => {
  // The cards in the fields front, middle and back after a summoner in field
  // `at` (0 front, 1 middle, 2 back), with `fields` cards there before,
  // calls the summons `tanks` says (true for a tank) one after another.
  function board(at, fields, tanks) {
    const after = [...fields];
    for (const tank of tanks) {
      const ahead = after.slice(0, at).reverse();
      const index = summonField(ahead, after[at], tank);
      assert.ok(index >= 0 && index <= ahead.length);
      if (index < ahead.length) after[at - 1 - index] += 1;
      else after[at] += 1;
    }
    return after;
  }

  test('a Druid at the back: the Ent at the front and the Bear in the middle, whichever came first', () => {
    assert.deepEqual(board(2, [0, 0, 1], [true, false]), [1, 1, 1]);
    assert.deepEqual(board(2, [0, 0, 1], [false, true]), [1, 1, 1]);
    // (Before #385 the first came to the middle, the nearest free field.)
    assert.equal(summonField([0, 0], 1, true), 1);
    assert.equal(summonField([0, 0], 1), 0);
  });

  test("the Ojciec Puszczy's two oaks stand at the front and its five still stand two, two and two", () => {
    assert.deepEqual(board(2, [0, 0, 1], [true, true, false, false, false]), [2, 2, 2]);
    assert.deepEqual(board(2, [1, 1, 1], [true, true, false, false, false]), [3, 3, 2]);
  });

  test(`a front field of ${TANK_FIELD_MOST} cards takes no tank more: the column would not fit a phone`, () => {
    // Two Wojownicy in front: the first oak joins them, the second stands in the middle.
    assert.deepEqual(board(2, [2, 0, 1], [true, true]), [3, 1, 1]);
    assert.equal(summonField([0, TANK_FIELD_MOST], 1, true), 0);
  });

  test('a Druid in the middle sends its tank to the front, and one at the front keeps it in its own field, before it', () => {
    assert.deepEqual(board(1, [0, 1, 0], [true, false]), [2, 1, 0]);
    assert.equal(summonField([], 1, true), 0);
    assert.equal(summonField([], null, true), -1);
  });
});
