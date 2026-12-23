// The numbers on the skills' cards that Mądrość raises (statForce in
// formulas.js, WISE in combatant.js): a character's own Umiejętności and a
// companion's say what its fights do with its Mądrość; a form's card, which
// tells of no character, says the skill's own number and that Mądrość
// strengthens it further. No number of the balance is written here.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { WISE, combatValues, companionValues, evolutionView, isWise, playerCombatant, skillParams, skillText, skillView, skillsView } from '../src/engine/index.js';
import { content } from './helpers/content.js';

// Not a heal with Mądrość in it already („oraz 1 HP za każde 10 Mądrości”).
const wise = (skill) => isWise(skill.params);
const character = (form, level, wisdom) => ({
  classId: form.classId,
  evolution: form.id,
  level,
  classLevel: level,
  points: { wisdom },
  professions: {},
  position: 'back',
  appearance: 'female',
  skills: Object.fromEntries(form.skills.map((id) => [id, 5])),
});

describe('what Mądrość adds to a skill, on its card', () => {
  const forms = content.evolutions.filter((form) => form.skills.some((id) => wise(content.skillsById[id])));

  test('a character\'s own cards say the numbers its fights count, at its level of the skill and the next', () => {
    assert.ok(forms.length > 10);
    for (const form of forms) {
      const who = character(form, 300, 2000);
      const unit = playerCombatant({ character: who, equipped: [], name: '' }, content);
      const values = combatValues(who, [], content);
      assert.ok(values.wisdomForce > 0, form.id);
      const cards = Object.values(skillsView(who, content, values.mana, values.wisdomForce)).filter(Array.isArray).flat().flatMap((pool) => pool.options ?? []);
      for (const id of form.skills.filter((one) => wise(content.skillsById[one]))) {
        const skill = content.skillsById[id];
        const card = cards.find((one) => one.id === id);
        const inFight = unit.skills.find((one) => one.id === id).params;
        for (const key of WISE.filter((one) => skill.params[one] !== undefined)) assert.ok(inFight[key] > skillParams(skill, 5, content)[key], `${id} ${key}`);
        assert.equal(card.effect, skillText(skill.effect, skill, { ...skillParams(skill, 5, content), ...Object.fromEntries(WISE.filter((key) => key in inFight).map((key) => [key, inFight[key]])) }, content), id);
        assert.notEqual(card.next, skillView(skill, 5, content).next, `${id} next`);
      }
    }
  });

  test('without Mądrość, and where the rule does not act yet, the card says the skill\'s own number', () => {
    const [form] = forms;
    const skill = content.skillsById[form.skills.find((id) => wise(content.skillsById[id]))];
    assert.equal(skillView(skill, 5, content, null, 0).effect, skillText(skill.effect, skill, skillParams(skill, 5, content), content));
    const early = { ...character(form, content.balance.statRule.fromLevel, 200), evolution: null, skills: {} };
    assert.equal(combatValues(early, [], content).wisdomForce, 0);
  });

  test('a companion\'s cards count with its own Mądrość', () => {
    const companion = { id: 'x', name: 'Wit', classId: 'cleric', appearance: 'male', traits: [], relation: 0, gear: [], skills: [] };
    assert.ok(companionValues(companion, { level: 300, classLevel: 60 }, content).wisdomForce > 0);
  });

  test('a form\'s card says so of just the skills Mądrość strengthens', () => {
    for (const form of content.evolutions) for (const skill of evolutionView(form, content).skills) assert.equal(skill.wise === true, wise(content.skillsById[skill.id]), skill.id);
  });
});
