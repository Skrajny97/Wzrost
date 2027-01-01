// An evolution never weakens a character (the author, 17.12.2026, 1495 A:
// „ewolucja nigdy nie osłabia umiejętności”): every number a skill or a
// trait passes on along its line, for all five evolutions, at the level the
// grown skill starts from (the top level of the skill it grows from), and
// the HP and the blow at the moment of the evolution. What gives way to
// something else is named here one by one, with the reason.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { autoDistribute, combatValues, skillParams, topLevel, weaponShareOf } from '../src/engine/index.js';
import { playerOf } from '../tools/difficulty-sim.mjs';
import { content } from './helpers/content.js';

// Numbers that are better the smaller they are, and words or marks that are
// no strength at all.
const LESS = new Set(['cooldown', 'taken']);
const NEITHER = new Set(['below', 'at', 'rageAt', 'executeBelow', 'chainDecay']);

// What does not pass on, and why.
const INSTEAD = {
  // A heal gives its first part a little smaller and goes on for a few
  // moves: together never less (the sum is checked below).
  'renewal heal': 'the first part of a heal that goes on',
  'great-renewal heal': 'the first part of a heal that goes on',
  'steel-whirl armorShred': 'the struck bleed instead, more with every form',
  'meteor-shower splash': 'the meteors strike every foe in full',
  'raise-dead turns': 'a skeleton that strikes stands in place of a slime that only poisons',
  'master-shot pierces': 'the shot goes through every foe behind (pierceAll)',
  'heaven-arrow critBonus': 'the arrow always strikes critically',
  'soul-harvest executeBonus': 'the scythe strikes twice as hard at everybody and kills outright sooner',
  // The author's own cuts of the Gromowładny (13.12.2026).
  'perun-storm stunChance': "the author's cut",
  'thunderer slow': "the author's cut",
  // 1489 B: the author chose how much „Ciosy leczą” gives each form.
  'seer steal': "the author's choice (1489 B)",
  'heaven-sword steal': "the author's choice (1489 B)",
  'unstoppable lifestealBelow': 'its blows heal at any HP',
  'demiurge summonMana': 'it calls no summons',
};
const reasons = new Set();
const instead = (key) => {
  if (!INSTEAD[key]) return false;
  reasons.add(key);
  return true;
};
const share = (skill, params) => Math.min(1, (params.turns ?? Infinity) / (skill.cooldown ?? 1));
// The simulations' character at the moment of the evolution into `form`: at
// the level its class level comes at, in the gear it has there.
const moments = new Map();
const momentOf = (form) => {
  if (moments.has(form.id)) return moments.get(form.id);
  let first = form;
  while (first.from) first = content.evolutionsById[first.from];
  const paths = content.skills.filter((skill) => skill.classId === form.classId && !skill.evolution);
  const path = paths[0].id === first.path ? null : first.path;
  const need = [50, 100, 200, 300, 400][(form.stage ?? 1) - 1];
  let level = 30;
  while (playerOf('realistic', form.classId, level, content, 0, path).character.classLevel < need && level < 490) level += 5;
  const { character, equipped } = playerOf('realistic', form.classId, level, content, 0, path);
  // Its points as they lie at the moment, by the advice of the form before;
  // `anew`: dealt again by the new form's own, as the simplified mode does.
  const as = (evolution, advice = form.from) => {
    const one = { ...character, evolution, points: {} };
    if (!evolution) delete one.evolution;
    one.points = autoDistribute({ ...one, evolution: advice }, content);
    return combatValues(one, equipped, content);
  };
  const moment = { level, before: as(form.from), after: as(form.id), anew: as(form.id, form.id) };
  moments.set(form.id, moment);
  return moment;
};
// `force`: how much harder the mana or Percepcja makes them strike
// (summonForceOf), of the form before by its own.
const called = (skill, level, force) => {
  const params = skillParams(skill, level, content);
  const { summonHp = 0, summonPower = 0 } = content.evolutionsById[skill.evolution]?.trait.params ?? {};
  const all = params.pack ?? Array.from({ length: Math.round(params.count ?? 1) }, () => ({}));
  const sum = (key) => all.reduce((total, one) => total + (one[key] ?? params[key] ?? 0), 0) * share(skill, params);
  return { hp: sum('hp') * (1 + summonHp), power: sum('power') * (1 + summonPower) * (1 + force) * weaponShareOf(skill.evolution, content) };
};

describe('an evolution never weakens', () => {
  test('a grown skill: no number it passes on is smaller, none of its waits longer for less', () => {
    for (const form of content.evolutions) {
      for (const id of form.skills) {
        const grown = content.skillsById[id];
        const root = grown.from ? content.skillsById[grown.from] : null;
        if (!root) continue;
        const level = topLevel(root, content);
        const [was, is] = [skillParams(root, level, content), skillParams(grown, level, content)];
        if (root.kind === 'summon' && grown.kind === 'summon') {
          // What a summon gives in a move of its owner, all the summons of
          // one call together, with the form's trait and the owner's blow.
          const moment = momentOf(form);
          const [before, after] = [called(root, level, moment.before.summonForce), called(grown, level, moment.after.summonForce)];
          for (const key of ['hp', 'power']) assert.ok(after[key] >= before[key] * 0.995, `${id} ${key} a move: ${after[key].toFixed(3)} after ${before[key].toFixed(3)}`);
          for (const key of ['turns', 'dotPower']) if (typeof was[key] === 'number' && typeof is[key] === 'number' && is[key] < was[key] - 1e-9 && !is.count && !is.pack) assert.ok(instead(`${id} ${key}`), `${id} ${key}`);
          continue;
        }
        // A skill that comes later may give more each time: then what it
        // gives in a move counts (a stance's by its moves).
        const slower = (grown.cooldown ?? 0) > (root.cooldown ?? Infinity);
        const each = (skill, params) => (slower ? (skill.kind === 'stance' ? share(skill, params) : 1 / (skill.cooldown ?? 1)) : 1);
        const [own, mine] = [each(root, was), each(grown, is)];
        for (const [key, value] of Object.entries(was)) {
          if (typeof value !== 'number' || NEITHER.has(key)) continue;
          // A blow at one foe grown into a blow at all: by its blow at one.
          const at = root.kind === 'strike' && grown.kind === 'sweep' && key === 'power' && typeof is.single === 'number' ? 'single' : key;
          const now = is[at];
          if (slower && key === 'turns') continue;
          const enough = typeof now === 'number' && (LESS.has(key) ? now <= value + 1e-9 : now * mine >= value * own - 1e-6);
          assert.ok(enough || instead(`${id} ${key}`), `${form.name}, ${grown.name}: ${key} ${value.toFixed(3)} before, ${now?.toFixed?.(3) ?? now} now`);
        }
        const whole = (params) => (params.heal ?? 0) + (params.hot ?? 0) * Math.round(params.hotTurns ?? 0);
        if (typeof was.heal === 'number' && root.kind === 'heal' && grown.kind === 'heal') assert.ok(whole(is) >= whole(was) - 1e-6, `${id}: the whole heal ${whole(is).toFixed(3)} after ${whole(was).toFixed(3)}`);
      }
    }
  });

  test("a trait: no number of the form before's is smaller or gone", () => {
    for (const form of content.evolutions) {
      if (!form.from) continue;
      const [was, is] = [content.evolutionsById[form.from].trait.params, form.trait.params];
      for (const [key, value] of Object.entries(was ?? {})) {
        if (NEITHER.has(key)) continue;
        const now = is?.[key];
        const enough = typeof value === 'number' ? typeof now === 'number' && (LESS.has(key) ? now <= value + 1e-9 : now >= value - 1e-9) : value !== true || now === true;
        assert.ok(enough || instead(`${form.id} ${key}`), `${form.name}: ${key} ${value} before, ${now} now`);
      }
    }
  });

  test('every reason named above is still needed', () => {
    assert.deepEqual(Object.keys(INSTEAD).filter((key) => !reasons.has(key)), []);
  });

  test('at once at least 5% more HP, and at least 5% stronger blows but for the forms whose strength is in what they call', () => {
    const calls = (form) => form.skills.some((id) => content.skillsById[id].kind === 'summon');
    for (const form of content.evolutions) {
      const { level, before, after, anew } = momentOf(form);
      assert.ok(after.maxHp >= before.maxHp * 1.05, `${form.name} at ${level}: ${before.maxHp} → ${after.maxHp} HP`);
      // The advice puts less in Witalność after the first two evolutions: who
      // has the points dealt by the game gets less HP at once, never fewer.
      assert.ok(anew.maxHp >= before.maxHp, `${form.name} at ${level}, its points dealt anew: ${before.maxHp} → ${anew.maxHp} HP`);
      const same = JSON.stringify(form.as ?? null) === JSON.stringify(content.evolutionsById[form.from]?.as ?? null);
      if (!calls(form) && !(form.from && calls(content.evolutionsById[form.from])) && same) assert.ok(after.damage >= before.damage * 1.049, `${form.name} at ${level}: a blow of ${before.damage} → ${after.damage}`);
    }
  });
});
