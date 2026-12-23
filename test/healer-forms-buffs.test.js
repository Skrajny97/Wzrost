// The healers' forms grow stronger than the forms they came from (#536, the
// author's 3004–3006 A, 20.12.2026): Skrzydła światłości (Archanioł) and
// Sześć skrzydeł (Serafin) burn every foe the moment they spread, a lone
// foe harder; after Odwrócenie losu (Wieszcz) the party heals every move and
// strikes harder for a few moves, as under Proroka Hymn; Aura życia
// (Cudotwórca) raises a fallen member of the party once a fight, with less
// HP than Uzdrowiciel's Cud.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { createRng, monsterCombatant, playerCombatant, simulateFight } from '../src/engine/index.js';
import { typicalCharacter } from '../tools/simulate.mjs';
import { content } from './helpers/content.js';

describe('the healers’ forms stronger than their previous forms (#536)', () => {
  // A character of the form with only the skills in `only`.
  function form(evolutionId, { only = [], skillLevel = 150, classLevel = 330, level = 270, hpShare, id = 'a0' } = {}) {
    const evolution = content.evolutionsById[evolutionId];
    const { character, equipped } = typicalCharacter(evolution.classId, level, content);
    const skills = Object.fromEntries(only.map((skill) => [skill, skillLevel]));
    const unit = playerCombatant({ character: { ...character, classLevel, skills, evolution: evolutionId }, equipped, name: evolution.name, id }, content);
    return { ...unit, ...(hpShare !== undefined && { hp: Math.round(unit.maxHp * hpShare) }) };
  }
  // A sturdy foe lasts a long fight and strikes softly.
  const sturdy = (monsterId, id, level = 268) => {
    const unit = monsterCombatant({ monsterId, level, id }, content);
    return { ...unit, hp: 300000, maxHp: 300000, damageScale: unit.damageScale * 0.25 };
  };
  const fight = (seed, allies, enemies) => simulateFight({ allies, enemies, rng: createRng(seed), content, record: true });
  const BLOWS = ['hit', 'crit'];
  const paramsOf = (unit, skillId) => unit.skills.find((skill) => skill.id === skillId).params;

  for (const [evolutionId, skillId] of [['archangel', 'wings-of-light'], ['seraph', 'six-wings']]) {
    test(`${skillId}: the moment the wings spread, their light strikes every foe, a lone foe harder`, () => {
      const angel = form(evolutionId, { only: [skillId] });
      const p = paramsOf(angel, skillId);
      assert.ok(p.flareSingle > p.flare && p.flare > 0, `${p.flare} ${p.flareSingle}`);
      const result = fight(`blask:${skillId}`, [angel], [sturdy('boar', 'e0'), sturdy('crow', 'e1'), sturdy('wolf', 'e2')]);
      const cast = result.events.findIndex((event) => event.skill === skillId && event.kind === 'skill');
      assert.ok(cast >= 0);
      const light = result.events.slice(cast + 1).filter((event) => event.t === result.events[cast].t && event.actor === 'a0' && event.skill === skillId && BLOWS.includes(event.kind));
      assert.deepEqual(light.map((event) => event.target).sort(), ['e0', 'e1', 'e2']);
      assert.ok(light.every((event) => event.damage > 0));
      // A lone foe takes the stronger light: compare the first strike on a
      // boar alone with the first on a boar among three (crits aside).
      const first = (enemies, seed) => {
        const one = fight(seed, [form(evolutionId, { only: [skillId] })], enemies);
        const at = one.events.findIndex((event) => event.skill === skillId && event.kind === 'skill');
        return one.events.slice(at + 1).find((event) => event.skill === skillId && event.kind === 'hit' && event.target === 'e0');
      };
      const alone = [];
      const among = [];
      for (let seed = 0; seed < 12; seed += 1) {
        const a = first([sturdy('boar', 'e0')], `samotny:${skillId}:${seed}`);
        const b = first([sturdy('boar', 'e0'), sturdy('crow', 'e1'), sturdy('wolf', 'e2')], `trzech:${skillId}:${seed}`);
        if (a) alone.push(a.damage);
        if (b) among.push(b.damage);
      }
      assert.ok(alone.length > 3 && among.length > 3, `${alone.length} ${among.length}`);
      const mean = (list) => list.reduce((sum, value) => sum + value, 0) / list.length;
      assert.ok(mean(alone) > mean(among) * 1.2, `${mean(alone)} vs ${mean(among)}`);
    });
  }

  test('Odwrócenie losu: after it, for its afterTurns moves, the whole party heals every move and strikes harder, and the fight says so', () => {
    const seer = form('seer', { only: ['fate-reversal'], hpShare: 0.3 });
    const p = paramsOf(seer, 'fate-reversal');
    const mate = form('ravager', { id: 'a1', hpShare: 0.5 });
    const result = fight('hymn-losu', [seer, mate], [sturdy('boar', 'e0'), sturdy('crow', 'e1'), sturdy('wolf', 'e2')]);
    const stop = result.events.findIndex((event) => event.skill === 'fate-reversal' && event.kind === 'skill' && event.targets);
    assert.ok(stop >= 0, 'the fate turned');
    const hymn = result.events.slice(stop + 1).find((event) => event.skill === 'fate-reversal' && event.kind === 'skill' && !event.targets);
    assert.ok(hymn, 'the hymn after it');
    const turns = Math.round(p.afterTurns);
    assert.equal(hymn.t, result.events[stop].t);
    assert.match(hymn.text, new RegExp(`^Przez ${turns} kolejn(?:y ruch|e ruchy|ych ruchów) cała drużyna odzyskuje co ruch po ${Math.round(p.afterHeal * 100)}% maks\\. HP i zadaje o ${Math.round(p.afterChorus * 100)}% więcej obrażeń\\.$`));
    // The party heals by it after the turn, the mate too.
    const after = result.events.slice(result.events.indexOf(hymn) + 1);
    const healed = new Set(after.filter((event) => event.kind === 'heal' && event.skill === 'fate-reversal' && event.amount > 0).map((event) => event.target));
    assert.ok(healed.has('a1'), [...healed].join(','));
  });

  test('Aura życia: once a fight a fallen member of the party rises with its share of max HP, no less than by the Uzdrowiciel’s Cud and under half', () => {
    const aura = content.skillsById['life-aura'].params;
    const cud = content.skillsById.miracle.params;
    // (Until 23.12.2026 less: the first form's Cud gave back up to 90%.)
    assert.ok(aura.miracle[0] >= cud.hp[0] && aura.miracle[1] >= cud.hp[1] && aura.miracle[1] < 0.5, `${aura.miracle} vs ${cud.hp}`);
    const healer = () => form('miracle-worker', { only: ['life-aura'], classLevel: 195, level: 165, skillLevel: 100 });
    const friend = () => form('horde-slayer', { id: 'a1', hpShare: 0.01, classLevel: 195, level: 165 });
    const results = Array.from({ length: 8 }, (_, seed) => fight(`aura-cud:${seed}`, [healer(), friend()], [sturdy('boar', 'e0', 163), sturdy('wolf', 'e1', 163)]));
    const rescued = results.find((result) => result.events.some((event) => event.kind === 'heal' && event.skill === 'life-aura' && event.target === 'a1' && /wstaje z \d+ HP/.test(event.text ?? '')));
    assert.ok(rescued, 'a rescue');
    const raised = rescued.events.filter((event) => event.kind === 'heal' && event.skill === 'life-aura' && /wstaje z \d+ HP/.test(event.text ?? ''));
    assert.equal(raised.length, 1);
    const share = paramsOf(healer(), 'life-aura').miracle;
    assert.equal(raised[0].amount, Math.round(friend().maxHp * share));
  });
});
