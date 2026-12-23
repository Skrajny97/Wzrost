// When the heals go out, and what their cards say of it (#508, the author,
// 19.12.2026): the companion's Wielka odnowa went out when someone fell
// below half the HP and „odnawia więcej hp niż postać traci”, and the Aura
// życia's card was „opisana w sposób kompletnie niezrozumiały”. The big
// heals of the Uzdrowiciel's line now wait for someone below a quarter of
// the HP (`below`, the mark their cards name), every other heal for
// someone missing at least what it gives back, the number on its card.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { createRng, monsterCombatant, playerCombatant, simulateFight } from '../src/engine/index.js';
import { skillParams, skillText } from '../src/engine/skills.js';
import { typicalCharacter } from '../tools/simulate.mjs';
import { content } from './helpers/content.js';

const skill = (id) => content.skillsById[id];
const STAGES = { 1: [60, 60, 25], 2: [90, 120, 50], 3: [160, 230, 100], 4: [270, 330, 150], 5: [350, 420, 200] };
function form(evolutionId, { only, id }) {
  const evolution = content.evolutionsById[evolutionId];
  const [level, classLevel, skillLevel] = STAGES[evolution.stage];
  const { character, equipped } = typicalCharacter(evolution.classId, level, content);
  const skills = Object.fromEntries(evolution.skills.filter((one) => only.includes(one)).map((one) => [one, skillLevel]));
  return playerCombatant({ character: { ...character, classLevel, skills, evolution: evolutionId }, equipped, name: evolution.name, id }, content);
}
// A creature that barely scratches the party, so that only the HP set
// below decides when a heal goes out.
const gentle = (level) => {
  const unit = monsterCombatant({ monsterId: 'boar', level, id: 'e0' }, content);
  return { ...unit, hp: 500000, maxHp: 500000, damageScale: unit.damageScale * 0.001 };
};
// The first move of the party's healer that uses `skillId`, with its
// companion at `share` of its HP.
const firstUse = (evolutionId, skillId, share) => {
  const healer = form(evolutionId, { only: [skillId], id: 'a0' });
  const friend = form(evolutionId, { only: [], id: 'a1' });
  const hurt = { ...friend, hp: Math.max(1, Math.round(share * friend.maxHp)) };
  const { events } = simulateFight({ allies: [healer, hurt], enemies: [gentle(healer.level)], rng: createRng(`heal:${skillId}:${share}`), content, record: true, maxActions: 8 });
  return events.find((event) => event.skill === skillId && event.actor === 'a0') ?? null;
};

describe('the heals wait until they are not wasted (#508)', () => {
  // Below a quarter of the HP until 22.12.2026, below 25 to 35% since (the
  // balance of all the forms).
  test('the big heals wait for someone below the mark their cards name, and then heal at once', () => {
    for (const [evolutionId, skillId, mark] of [
      ['healer', 'renewal', 0.25],
      ['miracle-worker', 'great-renewal', 0.35],
      ['saint', 'miraculous-healing', 0.35],
    ]) {
      const { below } = skill(skillId).params;
      assert.equal(below, mark, skillId);
      // What it gives is mostly needed at its mark (the author, 16.12.2026:
      // „leczenie marnowane”).
      assert.ok((1 - below) / skillParams(skill(skillId), 200, content).heal > 0.5, `${skillId} mostly wasted`);
      assert.equal(firstUse(evolutionId, skillId, below + 0.1), null, `${skillId} above its mark`);
      assert.ok(firstUse(evolutionId, skillId, below - 0.05), `${skillId} below its mark`);
      assert.ok(firstUse(evolutionId, skillId, 0.2), `${skillId} at 20% HP`);
    }
  });

  test('the Aura życia waits for someone missing all it gives back, the number on its card', () => {
    const aura = skill('life-aura');
    const params = skillParams(aura, 100, content);
    // The card's sum is its own per move times the moves: 3 × 21% = 63%.
    const each = Math.round(params.heal * 100);
    const text = skillText(aura.effect, aura, params, content);
    assert.ok(text.startsWith(`Gdy komuś z drużyny brakuje co najmniej ${each * Math.round(params.turns)}% HP, przez 3 swoje ruchy leczy całą drużynę: co ruch każdy odzyskuje ${Math.round(params.heal * 100)}% swojego maks. HP.`), text);
    // At the Cudotwórca's level 100 of the skill: missing a little less than
    // that, nothing; a little more, the aura.
    const missing = (share) => {
      const healer = form('miracle-worker', { only: ['life-aura'], id: 'a0' });
      const friend = form('miracle-worker', { only: [], id: 'a1' });
      const hurt = { ...friend, hp: Math.round((1 - share) * friend.maxHp) };
      const { events } = simulateFight({ allies: [healer, hurt], enemies: [gentle(healer.level)], rng: createRng(`aura:${share}`), content, record: true, maxActions: 6 });
      return events.some((event) => event.skill === 'life-aura');
    };
    const level = form('miracle-worker', { only: ['life-aura'], id: 'a0' }).skills.find((one) => one.id === 'life-aura').params;
    const full = level.heal * Math.round(level.turns);
    assert.equal(missing(full - 0.05), false);
    assert.equal(missing(full + 0.05), true);
  });

  test('every heal card names its mark with a number, not with what the heal restores', () => {
    for (const id of ['renewal', 'great-renewal', 'miraculous-healing', 'divine-healing', 'breath-of-life', 'psalm', 'life-aura', 'fate-reversal', 'prayer-of-health']) {
      const one = skill(id);
      const text = skillText(one.effect, one, skillParams(one, 50, content), content);
      assert.doesNotMatch(text, /ile przywraca|połowę HP|\{/, `${id}: ${text}`);
      assert.match(text, /\d+(,\d)?% HP/, `${id}: ${text}`);
    }
  });
});
