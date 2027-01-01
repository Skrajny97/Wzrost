// Companions evolve (896 A; the author, 13.11.2026): at their 50th, 100th
// and 200th level, by themselves, along the path of the first skill on
// their card, with the form's name, trait, growth and two skills, which
// grow with the level from where the class's left off; their look stays
// their own, and a tracker's trait brings its materials as a character's.
// Since 1287 B (1.12.2026) by the class level of their character
// (companionAt); a companion taken here without it, by its own level.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  buildContent,
  companionCharacter,
  companionClassName,
  companionCombatant,
  companionForm,
  companionFormId,
  combatantView,
  companionSkillLevel,
  companionSkills,
  evolutionArt,
  trackerMaterials,
} from '../src/engine/index.js';
import { loadData } from '../tools/validate-data.mjs';
import { content, newCharacter } from './helpers/content.js';

/** A hired companion of `classId` at `level` with `skills`. */
const companion = (classId, level, skills, appearance = 'male') => ({
  id: 'w1:0',
  name: 'Testowy',
  appearance,
  classId,
  level,
  xp: 0,
  traits: [],
  skills,
  profession: null,
  story: 0,
  gear: [],
});

const cleric = (level, appearance) => companion('cleric', level, ['prayer-of-health', 'exorcism'], appearance);
const third = content.evolutions.some((evolution) => evolution.stage === 3);

describe('companion evolution (896 A)', () => {
  test('below the first evolution level a companion keeps its class and skills', () => {
    const young = cleric(49);
    assert.equal(companionForm(young, content), null);
    assert.deepEqual(companionSkills(young, content), ['prayer-of-health', 'exorcism']);
    assert.deepEqual(companionClassName(young, content), { name: content.classesById.cleric.name, base: null });
    assert.equal(companionCharacter(young, content).evolution, undefined);
  });

  test('at 50 it takes the first evolution of its first skill, at 100 and 200 the forms after it', () => {
    assert.equal(companionForm(cleric(50), content)?.id, 'healer');
    assert.equal(companionForm(cleric(99), content)?.id, 'healer');
    assert.equal(companionForm(cleric(100), content)?.id, 'miracle-worker');
    assert.equal(companionForm(cleric(200), content)?.id, third ? 'saint' : 'miracle-worker');
    // The first skill decides, not the order of the class's paths.
    assert.equal(companionForm(companion('cleric', 50, ['blessing', 'prayer-of-health']), content)?.id, 'priest');
  });

  test('without an evolution for its first skill it follows its second', () => {
    assert.equal(companionForm(companion('cleric', 50, ['no-such-skill', 'exorcism']), content)?.id, 'inquisitor');
  });

  test('every skill a candidate can come with has a first evolution of its class', () => {
    for (const skill of content.skills) {
      const first = content.evolutions.find((evolution) => evolution.classId === skill.classId && !evolution.from && evolution.path === skill.id);
      assert.ok(first, `${skill.id} (${skill.classId}) has no evolution`);
    }
  });

  test('the form’s skills replace the class’s and go on from the level the class’s had', () => {
    const evolved = cleric(50);
    assert.deepEqual(companionSkills(evolved, content), content.evolutionsById.healer.skills);
    const before = companionSkillLevel('prayer-of-health', 49, content);
    const after = companionSkillLevel('renewal', 50, content);
    assert.ok(after >= before, `renewal at 50 (${after}) is below prayer of health at 49 (${before})`);
    assert.equal(after, 1 + Math.floor((50 - content.balance.skills.unlockClassLevel) / content.settlement.companions.skillStep));
    // A form's skill is not known before its form.
    assert.equal(companionSkillLevel('renewal', 49, content), 0);
    // Never above the skill's top level.
    const top = content.skillsById['great-renewal'].maxLevel;
    assert.equal(
      companionSkillLevel('great-renewal', content.balance.progression.maxLevel, content),
      Math.min(top, 1 + Math.floor((content.balance.progression.maxLevel - content.balance.skills.unlockClassLevel) / content.settlement.companions.skillStep)),
    );
    const character = companionCharacter(evolved, content);
    assert.equal(character.evolution, 'healer');
    assert.deepEqual(Object.keys(character.skills).sort(), [...content.evolutionsById.healer.skills].sort());
  });

  test('in a fight it has its form’s trait and no form portrait', () => {
    const unit = companionCombatant(cleric(50), {}, content);
    assert.equal(unit.feat?.kind, content.evolutionsById.healer.trait.kind);
    assert.equal('evolution' in unit, false);
    assert.equal(unit.companion, true);
    // The form's growth from the level after 50 makes it no weaker than its class would be.
    const asClass = companionCombatant(cleric(49), {}, content);
    assert.ok(unit.maxHp >= asClass.maxHp);
  });

  // Its look is its form's (#371): the client shows the bust, figure, walk
  // and ride drawn for the form it has, by the form's id.
  test('its form’s id goes with it for its look, at its character’s levels, and none before the first evolution', () => {
    assert.equal(companionFormId(cleric(1), { level: 49, classLevel: 49 }, content), null);
    assert.equal(companionFormId(cleric(1), { level: 60, classLevel: 50 }, content), 'healer');
    assert.equal(companionFormId(cleric(1), { level: 120, classLevel: 100 }, content), 'miracle-worker');
    const unit = companionCombatant(cleric(1), { level: 120, classLevel: 100 }, content);
    assert.equal(unit.companionForm, 'miracle-worker');
    assert.equal(combatantView(unit, 100, content).companionForm, 'miracle-worker');
    const young = companionCombatant(cleric(1), { level: 20, classLevel: 20 }, content);
    assert.equal('companionForm' in young, false);
    assert.equal('companionForm' in combatantView(young, 20, content), false);
  });

  test('the page looks for its form’s art, then the forms’ it grew out of, then its own', async () => {
    const { companionLookIds } = await import('../src/client/art.js');
    const { state } = await import('../src/client/state.js');
    const before = state.content;
    state.content = { evolutionArt: evolutionArt(content) };
    try {
      assert.deepEqual(companionLookIds('cleric', 'female'), ['cleric-female']);
      assert.deepEqual(companionLookIds('cleric', 'male', 'miracle-worker'), ['cleric-male-miracle-worker', 'cleric-male-healer', 'cleric-male']);
      // A fifth form's line goes all the way down to its first evolution.
      const fifth = content.evolutions.find((form) => form.stage === 5);
      if (fifth) {
        const line = companionLookIds(fifth.classId, 'male', fifth.id);
        assert.equal(line.length, 6);
        assert.equal(line[0], `${fifth.classId}-male-${fifth.id}`);
        assert.equal(content.evolutionsById[line[4].slice(`${fifth.classId}-male-`.length)].from, undefined);
        assert.equal(line[5], `${fifth.classId}-male`);
      }
    } finally {
      state.content = before;
    }
  });

  test('its class goes by its form’s name, a woman’s where the form has one, with the class beside it', () => {
    const named = companionClassName(cleric(100, 'female'), content);
    assert.equal(named.name, content.evolutionsById['miracle-worker'].nameFemale);
    assert.equal(named.base, content.classesById.cleric.name);
    assert.equal(companionClassName(cleric(50, 'male'), content).name, content.evolutionsById.healer.name);
  });

  test('a tracker’s trait on a companion brings more materials, the most of the party once', () => {
    const plain = newCharacter('warrior', { level: 60, classLevel: 60 });
    const hunter = companion('archer', 60, ['pinning-shot', 'aimed-shot']);
    assert.equal(trackerMaterials(plain, [], content), 0);
    assert.equal(trackerMaterials(plain, [hunter], content), content.evolutionsById.hunter.trait.params.materials);
    // Its form by its character's class level (1287 B): a Mistrz łowów from 100.
    const veteran = newCharacter('warrior', { level: 90, classLevel: 100 });
    assert.equal(trackerMaterials(veteran, [hunter, { ...hunter, id: 'w1:1' }], content), content.evolutionsById['master-hunter'].trait.params.materials);
    // The character's own tracker counts too, the larger one wins.
    const huntingCharacter = newCharacter('archer', { level: 90, classLevel: 100, evolution: 'hunter' });
    assert.equal(trackerMaterials(huntingCharacter, [hunter], content), content.evolutionsById['master-hunter'].trait.params.materials);
    assert.equal(trackerMaterials(newCharacter('archer', { level: 60, classLevel: 60, evolution: 'hunter' }), [hunter], content), content.evolutionsById.hunter.trait.params.materials);
  });

  // A companion has less of its main statistic than a character of its
  // levels and gets but a part of the HP its level gives, so since the forms
  // give more by the two (1.01.2027) its blows and its HP count as many times
  // more as its form says: as strong as before.
  test('it strikes and stands as many times more as its form says (`companionBlows`, `companionHp`)', () => {
    const firstOf = (form) => (form.from ? firstOf(content.evolutionsById[form.from]) : form);
    const plain = buildContent(loadData());
    for (const form of plain.evolutions) {
      delete form.companionBlows;
      delete form.companionHp;
    }
    let seen = 0;
    for (const form of content.evolutions) {
      const { path, classId } = firstOf(form);
      const other = content.skills.find((skill) => skill.classId === classId && !skill.evolution && skill.id !== path).id;
      const classLevel = content.balance.progression.classEvolutionLevels[(form.stage ?? 1) - 1];
      const mate = companion(classId, classLevel, [path, other]);
      const at = { level: classLevel, classLevel };
      assert.equal(companionForm({ ...mate, classLevel }, content).id, form.id);
      const [own, without] = [content, plain].map((data) => companionCombatant(mate, at, data));
      // (A whole number of HP.)
      assert.ok(Math.abs(own.maxHp - without.maxHp * (form.companionHp ?? 1)) <= 1, `${form.id} HP: ${own.maxHp} of ${without.maxHp}`);
      if (own.weapon.min > 1 && without.weapon.min > 1) assert.ok(Math.abs(own.weapon.min / without.weapon.min / (form.companionBlows ?? 1) - 1) < 1e-9, `${form.id} blows`);
      for (const [key, least, most] of [['companionBlows', 0.85, 1.5], ['companionHp', 0.85, 1.15]]) if (form[key] !== undefined) assert.ok(form[key] >= least && form[key] <= most, `${form.id} ${key} ${form[key]}`);
      if (form.companionBlows || form.companionHp) seen += 1;
    }
    assert.ok(seen > 30, `${seen}`);
  });
});
