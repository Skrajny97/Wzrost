// The strength of each form for the Moc (data/form-power.json, measured by
// tools/form-power.mjs; the author, 23.12.2026: „żeby w nim wszystko
// działało i Moc też się dobrze liczyła”): the Moc counts the mana shield as
// the HP it is in a fight and what the form's skills and trait add, so it
// rises at every evolution of every line (the author, 15.12.2026: „Musi być
// duży wzrost mocy co kolejną ewolucje i zmiane formy u wszystkich klas”),
// and the numbers go with the balance of the forms.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { combatValues, companionPower, exactPower, gearPower, playerCombatant, powerGear, towerHelp } from '../src/engine/index.js';
import { companionsOf, playerOf } from '../tools/difficulty-sim.mjs';
import { atEvolution, jobsOf, measure } from '../tools/form-power.mjs';
import { content } from './helpers/content.js';

const power = (id) => (id ? content.formPower[id] : 1);
const valuesOf = ({ character, equipped }) => combatValues(character, powerGear(equipped, content), content);
const arcanist = () => playerOf('realistic', 'mage', 75, content, 0, 'mana-shield');

describe('the strength of the forms in the Moc', () => {
  test('at every evolution the Moc of the same character rises by a sixth at least', () => {
    for (const form of content.evolutions) {
      const rise = (atEvolution(form, content) * power(form.id)) / power(form.from ?? null);
      assert.ok(rise >= 1.16, `${form.id}: the Moc ×${rise.toFixed(2)} at the evolution`);
    }
  });

  test('the numbers are of today\'s balance (node tools/form-power.mjs --write)', () => {
    const jobs = jobsOf(content);
    const of = (id) => jobs.find((job) => job.formId === id);
    const before = (classId) => {
      const own = jobs.filter((job) => job.stage === 0 && job.classId === classId).map((job) => measure(job, undefined, 1).both);
      return own.reduce((sum, one) => sum + one, 0) / own.length;
    };
    for (const [classId, ids] of [['mage', ['arcanist', 'winter-lord']], ['warrior', ['colossus']]]) {
      const base = before(classId);
      for (const id of ids) {
        const now = measure(of(id), undefined, 1).both / base;
        assert.ok(Math.abs(now / power(id) - 1) < 0.25, `${id}: ${power(id)} in the data, ${now.toFixed(2)} measured`);
      }
    }
  });

  test('a mana shield counts as the HP it is, so more mana raises the Moc of who has one, and of nobody else', () => {
    const { character, equipped } = arcanist();
    assert.equal(character.evolution, 'arcanist');
    const values = valuesOf({ character, equipped });
    const unit = playerCombatant({ character, equipped, name: 'x' }, content);
    // At most as much as its card says of the maximum HP (`most`).
    const { pool, ratio, most } = unit.skills.find((skill) => skill.id === 'mana-mirror').params;
    assert.ok(most > 0 && most <= 0.5, `${most}`);
    assert.ok(Math.abs(values.shield - Math.min(pool * ratio * unit.maxMana, most * unit.maxHp)) < 1e-6);
    assert.equal(exactPower(values, content), exactPower({ ...values, maxHp: values.maxHp + values.shield, shield: 0 }, content));
    for (const [classId, path] of [['warrior', null], ['archer', null], ['mage', 'fireball'], ['cleric', null], ['shadow', null]]) assert.equal(valuesOf(playerOf('realistic', classId, 75, content, 0, path)).shield, 0, classId);
  });

  test('the character\'s Moc has its form in it, a companion\'s the same, and the Wieża Przymierzy weighs the helpers by the numbers alone', () => {
    const { character, equipped, plan } = arcanist();
    const values = valuesOf({ character, equipped });
    assert.equal(gearPower(character, equipped, content), Math.round(power('arcanist') * exactPower({ ...values, form: 1 }, content)));
    const owner = { level: character.level, classLevel: character.classLevel };
    const companions = companionsOf(plan, character.level, 0, content);
    for (const companion of companions) assert.ok(companionPower(companion, owner, content) > companionPower(companion, owner, content, null, { bare: true }), companion.classId);
    const { shares } = towerHelp({ character, equipped, companions }, content);
    const own = gearPower(character, equipped, content, { bare: true });
    assert.deepEqual(shares, companions.map((companion) => Math.min(1, companionPower(companion, owner, content, null, { bare: true }) / own)));
  });
});
