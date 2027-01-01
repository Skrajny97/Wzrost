// The Druid line's summons at each evolution (#530, 20.12.2026; the author,
// after a player's word that the Arcydruid's summons felt weaker than the
// Druid's: „one mają być widocznie silniejsze od poprzednich, jeśli trzeba
// to można osłabić konwersję u samego arcydruida zeby bil slabiej a
// przywolance lepiej, jesli balans musi byc zachowany”). The same
// character, in the same gear, at the top of a form and fresh in the next:
// each kind of summon the next form calls again (the oaks after the Ent,
// the Bear, the Żubr) strikes, charges and stands at least as strongly as
// the previous form's, and the Arcydruid's Prastary dąb and Niedźwiedź
// strike a fifth harder than the Druid's Ent and Niedźwiedź. The
// Arcydruid's own blows weaker instead (its weapons by 0.5, the Druid's
// by 0.75; since 1.01.2027 all the line's a hundredth or two less, as its
// Intelekt strengthens its blows and gives it mana besides). DECISIONS.md, „Druid: przywołańce Arcydruida widocznie
// silniejsze (#530)”.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { autoDistribute, playerCombatant, skillParams, weaponShareOf } from '../src/engine/index.js';
import { playerOf } from '../tools/difficulty-sim.mjs';
import { evolvedSkills } from '../tools/evolution-sim.mjs';
import { content } from './helpers/content.js';

const LINE = { ent: 'tree', oak: 'tree', bear: 'bear', aurochs: 'aurochs', elk: 'elk' };
const SETS = [0, 1, 2];

// The realistic player of the Druid's path whose class level first reaches
// `classLevel`, as the form at `atClass` with its skills as that form's.
const levelFor = (classLevel) => {
  for (let level = 1; level < 700; level++) {
    if (playerOf('realistic', 'mage', level, content, 0, 'mana-shield').character.classLevel >= classLevel) return level;
  }
  throw new Error(`no level for class level ${classLevel}`);
};
const as = (base, formId, atClass) => {
  const character = { ...base.character, classLevel: atClass, evolution: formId, points: {}, skills: evolvedSkills(content.evolutionsById[formId], atClass, content) };
  character.points = autoDistribute(character, content);
  return { character, equipped: base.equipped };
};

// Each summon the form calls: its blow, its charge and its HP, as the
// fight gives them (the weapon's average blow by the form's share, the
// trait's summonPower and summonHp, Wisdom where it counts, and 75% of the
// character's maximum HP).
const summons = (player) => {
  const unit = playerCombatant({ ...player, name: 'Druid' }, content);
  const form = content.evolutionsById[player.character.evolution];
  const feat = form.trait.params;
  const blow = ((unit.weapon.min + unit.weapon.max) / 2) * unit.damageScale;
  const wise = feat.wisdomPer ? (unit.wisdom ?? 0) / feat.wisdomPer / 100 : 0;
  const stronger = 1 + (feat.summonPower ?? 0) + (feat.wisdomPower === false ? 0 : wise);
  const out = [];
  for (const id of form.skills) {
    const params = skillParams(content.skillsById[id], player.character.skills[id], content);
    for (const one of params.pack ? params.pack.map((member) => ({ ...params, ...member })) : [params]) {
      out.push({
        line: LINE[one.summon],
        blow: blow * one.power * stronger,
        charge: one.charge ? blow * one.charge * stronger : 0,
        hp: unit.maxMana * one.hp * (1 + (feat.summonHp ?? 0) + wise) + unit.maxHp * (feat.summonLife ?? 0),
      });
    }
  }
  return { own: blow, out };
};

describe('the Druid line\'s summons at each evolution (#530)', () => {
  for (const [previous, next, at, more] of [
    ['druid', 'archdruid', 200, 1.2],
    ['archdruid', 'elder-druid', 300, 1],
    ['elder-druid', 'wilds-father', 400, 1],
  ]) {
    test(`fresh ${next} against ${previous} at its top: each kind it calls again strikes ${more > 1 ? 'a fifth harder' : 'at least as hard'}, charges and stands at least as strongly`, () => {
      const level = levelFor(at);
      const hps = new Map();
      for (const set of SETS) {
        const base = playerOf('realistic', 'mage', level, content, set, 'mana-shield');
        const before = summons(as(base, previous, at - 1));
        const now = summons(as(base, next, at));
        for (const body of now.out) {
          const same = before.out.filter((one) => one.line === body.line);
          if (!same.length) continue;
          const best = (key) => Math.max(...same.map((one) => one[key]));
          assert.ok(body.blow >= more * best('blow') * 0.999, `${next} ${body.line} (set ${set}): a blow of ${Math.round(body.blow)} against ${Math.round(best('blow'))}`);
          if (body.charge) assert.ok(body.charge >= best('charge') * 0.999, `${next} ${body.line} (set ${set}): a charge of ${Math.round(body.charge)} against ${Math.round(best('charge'))}`);
          hps.set(body.line, [...(hps.get(body.line) ?? []), body.hp / best('hp')]);
        }
        if (next === 'archdruid') assert.ok(now.own < before.own, `the Arcydruid's own blow ${Math.round(now.own)} against the Druid's ${Math.round(before.own)}`);
      }
      // The HP by the middle draw of the gear: one draw's mana may stand apart.
      for (const [line, ratios] of hps) {
        const middle = [...ratios].sort((a, b) => a - b)[Math.floor(ratios.length / 2)];
        assert.ok(middle >= 0.999, `${next} ${line}: HP ${middle.toFixed(3)} of the previous form's`);
      }
    });
  }

  test('the weapons of the Druid\'s line strike by less than its class\'s, for its strength is in its summons', () => {
const [druid, archdruid, elder, father] = ['druid', 'archdruid', 'elder-druid', 'wilds-father'].map((id) => weaponShareOf(id, content));
    for (const share of [druid, archdruid, elder, father]) assert.ok(share < 0.8 && share > 0.5, `${share}`);
    assert.ok(archdruid < druid * 0.9, `the Arcydruid's ${archdruid} against the Druid's ${druid}`);
  });
});
