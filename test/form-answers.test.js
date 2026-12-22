// The answers of the author to the review of all forms (3115, 3116, 3117
// and 3119, 22.12.2026, DECISIONS.md, „Przegląd wszystkich form”): a
// skill's blow that fells a summon goes on with what it has left
// (balance.combat.summonThrough), Kolos heals less and Arcykapłan's Chór is
// weaker, yet neither below the form before it in any number (the author:
// „sprawdź czy po obniżce leczenia nie będzie gorszy od swojej poprzedniej
// formy przypadkiem, także pod względem wartości w skillach”), and Wieszcz
// heals its party with each move while it foresees.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { createRng, monsterCombatant, playerCombatant, simulateFight, skillParams } from '../src/engine/index.js';
import { typicalCharacter } from '../tools/simulate.mjs';
import { content } from './helpers/content.js';

const STAGES = { 1: [60, 70, 25], 2: [90, 120, 50], 3: [160, 230, 100], 4: [270, 330, 150], 5: [350, 420, 200] };
// A character of a form at its stage's usual levels, all its points in
// `only` of its skills where given.
function form(evolutionId, { data = content, id = 'a0', only } = {}) {
  const evolution = data.evolutionsById[evolutionId];
  const [level, classLevel, skillLevel] = STAGES[evolution.stage];
  const { character, equipped } = typicalCharacter(evolution.classId, level, data);
  const skills = Object.fromEntries((only ?? evolution.skills).map((one) => [one, skillLevel]));
  return playerCombatant({ character: { ...character, classLevel, skills, evolution: evolutionId }, equipped, name: evolution.name, id }, data);
}
// A creature that strikes softly, with `hp` of its `maxHp`.
const sturdy = (id, hp = 1e6, maxHp = 1e6) => {
  const unit = monsterCombatant({ monsterId: 'wolf', level: 160, id }, content);
  return { ...unit, hp, maxHp, damageScale: unit.damageScale * 0.02 };
};
const fight = (seed, allies, enemies, data = content, extra = {}) => simulateFight({ allies, enemies, rng: createRng(seed), content: data, record: true, maxActions: 60, ...extra });
const blows = (result, actor = 'a0') => result.events.filter((event) => event.actor === actor && (event.kind === 'hit' || event.kind === 'crit'));

describe('the accepted answers of the forms\' review (22.12.2026)', () => {
  test('Kolos and Arcykapłan are above the form before them in every number of the skill they grew, from the evolution on', () => {
    // At the evolution both skills may be at the level the old one had at
    // its top: the new one's numbers there against the old one's.
    for (const [now, then, top] of [['unbroken', 'unbending', 95], ['choir', 'psalm', 45], ['hymn', 'choir', 95]]) {
      const [grown, root] = [content.skillsById[now], content.skillsById[then]];
      assert.equal(grown.from, then);
      const [a, b] = [skillParams(grown, top, content), skillParams(root, top, content)];
      for (const key of ['heal', 'armor', 'reflect', 'turns', 'chorus']) {
        if (typeof b[key] === 'number') assert.ok(a[key] >= b[key], `${now} ${key}: ${a[key]} against ${b[key]}`);
      }
      assert.ok(a.heal >= 1.1 * b.heal, `${now} heals ${a.heal} against ${b.heal}`);
    }
  });

  test('Jasnowidzenie and Księga losu begin before a wound, for their dodges, and heal the wounded while they last', () => {
    for (const [id, skill] of [['seer', 'clairvoyance'], ['all-seeing', 'book-of-fate']]) {
      const one = form(id, { only: [skill] });
      const start = fight(`foresight:${id}`, [one], [{ ...sturdy('e0'), damageScale: 0 }]);
      assert.ok(start.events.some((event) => event.kind === 'skill' && event.skill === skill), `${id} with nobody wounded`);
      const hurt = fight(`foresight:${id}`, [{ ...one, hp: Math.round(one.maxHp * 0.5) }], [sturdy('e0')]);
      assert.ok(hurt.events.some((event) => event.kind === 'heal' && event.actor === 'a0' && event.amount > 0), id);
    }
  });

  test('a skill\'s blow that fells a summon goes on at its summoner with what it has left; a plain blow stops at the summon', () => {
    assert.equal(content.balance.combat.summonThrough, 1);
    const stopped = { ...content, balance: { ...content.balance, combat: { ...content.balance.combat, summonThrough: 0 } } };
    const duel = (data, only) => {
      const mine = { ...form('archmage', { data, only }), side: 'ally' };
      const theirs = { ...form('lich', { data, id: 'e0', only: ['army-of-dead'] }), id: 'e0', side: 'enemy' };
      // The knights fall to any blow.
      theirs.skills = theirs.skills.map((skill) => ({ ...skill, params: { ...skill.params, hp: 0.001, turns: 99 } }));
      return simulateFight({ allies: [mine], enemies: [{ ...theirs, hp: theirs.maxHp * 50, maxHp: theirs.maxHp * 50 }], rng: createRng('through'), content: data, record: true, maxActions: 30 }).events;
    };
    // A blow of the skill at the summoner at the very moment its summon fell.
    const through = (events, plain) => events.some((event, index) => event.kind === 'summon' && event.state === 'fell' && events.slice(index + 1, index + 4).some((next) => next.t === event.t && next.actor === 'a0' && next.target === 'e0' && ['hit', 'crit'].includes(next.kind) && Boolean(next.skill) !== plain));
    assert.ok(through(duel(content, ['meteor-shower']), false));
    assert.ok(!through(duel(stopped, ['meteor-shower']), false));
    assert.ok(!through(duel(content, []), true));
  });
});
