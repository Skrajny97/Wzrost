// @ts-check
// What an evolution's card promises "at once" (atOnceOf, evolutions.js): the
// line of the blows is left out for a form whose weapons hit with another
// stat than the form before it, as there the old weapon no longer serves.
// The audit of 23.12.2026: the Nekromanta's card promised the Truciciel
// „siła ciosów +6%”, and in the dagger he wore his blows fell by four fifths.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { atOnceOf, gearKey, weaponStatsOf } from '../src/engine/index.js';
import { playerOf } from '../tools/difficulty-sim.mjs';
import { content } from './helpers/content.js';

// A level for each stage of the evolutions, as the simulations take them.
const LEVELS = [50, 100, 200, 300, 400];
// The form before `evolution` as the simulations' player of about its level.
const before = (/** @type {any} */ evolution) => {
  let first = evolution;
  while (first.from) first = content.evolutionsById[first.from];
  const skill = content.skills.find((/** @type {any} */ one) => one.id === first.path);
  const player = playerOf('realistic', skill.classId, LEVELS[(evolution.stage ?? 1) - 1], content, 0, skill.id);
  return { ...player, character: { ...player.character, evolution: evolution.from ?? null } };
};

describe('what an evolution gives at once', () => {
  test('the line of the blows is left out where the new form hits with another stat', () => {
    let other = 0;
    for (const evolution of content.evolutions) {
      const { character, equipped } = before(evolution);
      const [was, key] = [character.evolution, evolution.id].map((id) => gearKey(character.classId, id, content));
      const { hp, blow } = atOnceOf(evolution, character, equipped, content);
      assert.ok(hp[0] > 0 && hp[1] > 0, evolution.id);
      assert.ok(blow >= 0, evolution.id);
      if (weaponStatsOf(was, content).join() === weaponStatsOf(key, content).join()) continue;
      other += 1;
      assert.equal(blow, 0, `${evolution.id}: ${weaponStatsOf(was, content)} -> ${weaponStatsOf(key, content)}`);
    }
    assert.ok(other >= 1);
    const necromancer = content.evolutionsById.necromancer;
    const { character, equipped } = before(necromancer);
    assert.equal(character.evolution, 'poisoner');
    assert.equal(atOnceOf(necromancer, character, equipped, content).blow, 0);
  });
});
