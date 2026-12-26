// The strength of each form for the Moc (data/form-power.json, measured by
// tools/form-power.mjs; the author, 23.12.2026: „żeby w nim wszystko
// działało i Moc też się dobrze liczyła”): the Moc counts the mana shield as
// the HP it is in a fight and what the form's skills and trait add, so it
// rises at every evolution of every line (the author, 15.12.2026: „Musi być
// duży wzrost mocy co kolejną ewolucje i zmiane formy u wszystkich klas”),
// and the numbers go with the balance of the forms.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { combatValues, companionPower, exactPower, gearPower, playerCombatant, powerGear, summonGuard, towerHelp } from '../src/engine/index.js';
import { companionsOf, playerOf } from '../tools/difficulty-sim.mjs';
import { atEvolution, balanceMark, linesOf, playerAs } from '../tools/form-power.mjs';
import { loadData } from '../tools/validate-data.mjs';
import { content } from './helpers/content.js';

const power = (id) => content.formPower[id];
// Before the first evolution the character has its class's number.
const before = (form) => (form.from ? power(form.from) : content.classPower[form.classId]);
const valuesOf = ({ character, equipped }) => combatValues(character, powerGear(equipped, content), content);
const arcanist = () => playerOf('realistic', 'mage', 75, content, 0, 'mana-shield');

describe('the strength of the forms in the Moc', () => {
  test('at every evolution the Moc of the same character rises by a sixth at least', () => {
    for (const form of content.evolutions) {
      const rise = (atEvolution(form, content) * power(form.id)) / before(form);
      assert.ok(rise >= 1.16, `${form.id}: the Moc ×${rise.toFixed(2)} at the evolution`);
    }
  });

  test("the numbers were measured on today's balance", () => {
    const data = loadData();
    assert.equal(
      data['form-power'].measured,
      balanceMark(data),
      'the numbers of a class, a form, a skill or the duel have changed since the Moc was measured: run node tools/form-power.mjs --write (about two minutes) and commit data/form-power.json',
    );
  });

  test('a changed number asks for a new measure, a changed text does not', () => {
    const mark = balanceMark(loadData());
    const changed = (change) => {
      const data = loadData();
      change(data);
      return balanceMark(data);
    };
    const { evolutions } = loadData();
    const damage = evolutions.skills.findIndex((skill) => Array.isArray(skill.params?.power));
    const numbers = {
      "a form's HP": (data) => (data.evolutions.evolutions[0].hp += 0.01),
      "a trait's": (data) => (data.evolutions.evolutions[0].trait.params.damage += 0.01),
      "a skill's power": (data) => (data.evolutions.skills[damage].params.power[1] += 0.01),
      "a skill's mana": (data) => (data.evolutions.skills[damage].mana += 1),
      "a class skill's cooldown": (data) => (data.skills[0].cooldown += 1),
      "a class's table": (data) => (data.classes[0].statGives.vitality.hp += 0.1),
      // The rules of every fight since 26.12.2026, the duels' until then.
      'the Zahartowanie': (data) => (data.balance.combat.hardening.curve.at(-1)[1] += 0.1),
      'the fading of the heals': (data) => (data.balance.combat.healFade.perMove += 0.01),
      "the duels' judge": (data) => (data.settlement.arena.duel.drawMargin += 0.01),
      'the rule of the statistics': (data) => (data.balance.statRule.levelHp += 1),
    };
    for (const [what, change] of Object.entries(numbers)) assert.notEqual(changed(change), mark, what);
    const texts = {
      "a form's name": (data) => (data.evolutions.evolutions[0].name = 'x'),
      "a trait's sentence": (data) => (data.evolutions.evolutions[0].trait.text = 'x'),
      "a skill's sentence": (data) => (data.evolutions.skills[damage].effect = 'x'),
      'a comment': (data) => (data.settlement.arena.$comment = 'x'),
    };
    for (const [what, change] of Object.entries(texts)) assert.equal(changed(change), mark, what);
  });

  test('a mana shield counts as the HP it is, so more mana raises the Moc of who has one', () => {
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

  // The author, 26.12.2026, of a Druid whose Artefakt of Mana „nie zmieni
  // Mocy”, though its summons have their HP out of its mana.
  test('the HP of summons out of mana counts, as much of it as a fight takes', () => {
    const lines = linesOf(content);
    const at = { arcanist: 62, druid: 128, archdruid: 235, primordial: 330, 'elder-druid': 330, 'wilds-father': 430 };
    const manaMore = (character, shares) => ({ ...character, core: { absorbed: Array.from({ length: shares }, () => ({ element: 'none', size: 'small', rarity: 'common', roll: 0, traits: ['mana'], upgrade: 0 })), gem: null } });
    for (const [id, level] of Object.entries(at)) {
      const { character, equipped } = playerAs(lines.find((line) => line.id === id), level, 0, content);
      const values = valuesOf({ character, equipped });
      assert.ok(values.guard > 0, id);
      // Each summon at most 0.7 of its summoner's HP, as many as may stand.
      const standing = content.evolutionsById[id].trait.params.summons ?? 1;
      assert.ok(values.guard < 0.7 * values.maxHp * standing, id);
      // Half as much mana again: more Moc, by the summons' HP and since
      // 26.12.2026 by their blows too (summonBlows), as the duels say: 4 to
      // 11% (tools/form-power.mjs' yardstick), never as much as so many more
      // HP would give (a fifth and more).
      const now = exactPower(values, content);
      const more = exactPower(valuesOf({ character: manaMore(character, 50), equipped }), content) / now;
      assert.ok(more > 1.03 && more < 1.14, `${id}: ${more}`);
      // And even a little more of it shows.
      const little = exactPower(valuesOf({ character: manaMore(character, 1), equipped }), content) - now;
      assert.ok(little >= 0.01, `${id}: ${little}`);
    }
    // The wolves and the skeletons have a share of their summoner's own HP,
    // which the Moc counts already; the others have no summons.
    for (const id of ['master-hunter', 'necromancer', 'berserker', 'marksman', 'high-priest']) {
      const { character, equipped } = playerAs(lines.find((line) => line.id === id), 128, 0, content);
      assert.equal(valuesOf({ character, equipped }).guard, 0, id);
    }
    // A Łowca's and a Nekromanta's strike harder by Percepcja: beside what it
    // gives everybody, and only with a skill that calls them.
    for (const [id, level] of [['master-hunter', 128], ['necromancer', 128], ['hunt-god', 430], ['navia-emperor', 430]]) {
      const { character, equipped } = playerAs(lines.find((line) => line.id === id), level, 0, content);
      const keen = { ...character, points: { ...character.points, perception: (character.points.perception ?? 0) + 300 } };
      const [now, then] = [character, keen].map((one) => valuesOf({ character: one, equipped }));
      assert.ok(then.summonForce > now.summonForce && now.summonForce > 0.2, id);
      assert.ok(exactPower(then, content) / exactPower({ ...then, calls: now.calls }, content) > 1.002, id);
      assert.equal(valuesOf({ character: { ...character, skills: {} }, equipped }).calls, 1, id);
    }
    // More summons known than may stand at once: the strongest of them.
    const one = { params: { hpFrom: 'mana', hp: 0.8 } };
    assert.equal(summonGuard({ maxHp: 1000, maxMana: 500, feat: null, skills: [one, { params: { hpFrom: 'mana', hp: 0.4 } }] }), summonGuard({ maxHp: 1000, maxMana: 500, feat: null, skills: [one] }));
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
