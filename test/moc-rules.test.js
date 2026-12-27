// The rules the Moc keeps whatever the numbers of the balance are (the audit
// of the statistics' draft, 23.12.2026; the author: „żeby w nim wszystko
// działało i Moc też się dobrze liczyła”): a level gained never lowers it,
// what comes back after a fight counts a little and no more, a character
// has the number of its class before the first evolution, a companion's Moc
// counts what its character's does, and the blows without a skill weigh as
// much as the data says.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  autoDistribute,
  buildContent,
  combatValues,
  companionAt,
  companionBoost,
  companionCharacter,
  companionForm,
  companionPower,
  corePowers,
  exactPower,
  gearKey,
  gearPower,
  manaShield,
  playerCombatant,
  powerGear,
  statAsOf,
  statGivesOf,
  summonBlows,
  summonGuard,
  towerHelp,
  weaponStatsOf,
} from '../src/engine/index.js';
import { companionsOf, playerOf } from '../tools/difficulty-sim.mjs';
import { loadData } from '../tools/validate-data.mjs';
import { content } from './helpers/content.js';

// The simulations' player of a class's line at a level (`path`: the skill
// that leads another line than the first).
const model = (classId, level, path = null) => playerOf('realistic', classId, level, content, 0, path);
const valuesOf = ({ character, equipped }, game = content) => combatValues(character, powerGear(equipped, game), game);
// The Moc before it is rounded.
const exact = (player, game = content) => exactPower(valuesOf(player, game), game);
const numbersOf = (values) => exactPower({ ...values, form: 1 }, content);
const ownerOf = ({ character }) => ({ level: character.level, classLevel: character.classLevel });
const classSkills = (classId) => content.skills.filter((skill) => skill.classId === classId && !skill.evolution).map((skill) => skill.id);

describe('a level gained never lowers the Moc', () => {
  // The points given out anew as the game advises („Rozdaj według klasy”).
  const advised = (character) => ({ ...character, points: autoDistribute({ ...character, points: {} }, content) });

  test('not at the level the explorations get harder from, where half as much HP comes back after a fight', () => {
    const { challenge, hunt } = content.balance;
    const to = challenge.fromLevel;
    assert.ok(challenge.recoveryAfterFight < hunt.recoveryAfterFight);
    for (const { id } of content.classes) {
      const { character, equipped } = model(id, to - 1);
      assert.equal(character.level, to - 1);
      const before = { character: advised(character), equipped };
      for (const [what, grown] of [['a level', { level: to }], ['a level and a class level', { level: to, classLevel: character.classLevel + 1 }]]) {
        const after = { character: advised({ ...character, ...grown }), equipped };
        assert.ok(exact(after) >= exact(before), `${id}, ${what}: the Moc ${exact(before).toFixed(1)} -> ${exact(after).toFixed(1)}`);
        assert.ok(gearPower(after.character, equipped, content) >= gearPower(before.character, equipped, content), `${id}, ${what}`);
      }
    }
  });

  test("what comes back to everybody of the level is no strength: more of it for all raises nobody's Moc, a companion's neither", () => {
    const raw = loadData();
    raw.balance.challenge.recoveryAfterFight += 0.2;
    const generous = buildContent(raw);
    for (const { id } of content.classes) {
      const player = model(id, 60);
      assert.ok(valuesOf(player, generous).recovery > valuesOf(player).recovery + 0.1, id);
      assert.ok(exact(player, generous) <= exact(player), `${id}: the Moc ${exact(player).toFixed(1)} -> ${exact(player, generous).toFixed(1)}`);
      for (const companion of companionsOf(player.plan, 60, 0, content)) {
        assert.ok(companionPower(companion, ownerOf(player), generous) <= companionPower(companion, ownerOf(player), content), `a ${companion.classId} beside the ${id}`);
      }
    }
  });
});

describe("the Rdzeń's Artefakty by the Moc", () => {
  test('„Leczenie po walce”, which wins no fight, adds a little: less than „Szybkość” and less than „Pancerz”', () => {
    const { elements } = content.labyrinth.core;
    const artifact = (trait, index) => ({ id: index + 1, element: elements.find((one) => one.traits.includes(trait)).id, size: 'small', rarity: 'epic', traits: [trait], ability: null, upgrade: 0, spent: 0, roll: 0.5 });
    for (const { id } of content.classes) {
      for (const level of [60, 135, 310]) {
        const { character, equipped } = model(id, level);
        const view = corePowers(character, equipped, { open: true, shards: 0, gem: null, absorbed: [] }, ['recovery', 'speed', 'armor'].map(artifact), level, content);
        const [recovery, speed, armor] = view.stored.map((one) => one.power);
        const told = `${character.evolution ?? id} ${level}: Leczenie po walce +${recovery}, Szybkość +${speed}, Pancerz +${armor}`;
        assert.ok(recovery > 0, told);
        assert.ok(recovery < speed && recovery < armor, told);
      }
    }
  });
});

describe('the number of the class before the first evolution', () => {
  test("a character without an evolution has its class's number in the Moc, a companion before its first form the same", () => {
    for (const { id } of content.classes) {
      const number = content.classPower[id];
      assert.ok(number >= 1, `${id}: ${number}`);
      const player = model(id, 40);
      assert.equal(player.character.evolution ?? null, null);
      const values = valuesOf(player);
      assert.equal(values.form, number);
      assert.equal(gearPower(player.character, player.equipped, content), Math.round(number * numbersOf(values)));
    }
    // A warrior holds no mana shield, so all its Moc over the numbers alone
    // is its class's number.
    const companion = { id: 'c1', name: 'Bratomir', appearance: 'male', classId: 'warrior', level: 40, traits: [], skills: classSkills('warrior').slice(0, 2), profession: 'gathering', story: 0, gear: model('warrior', 40).equipped, relation: 0 };
    const owner = { level: 40, classLevel: 40 };
    assert.equal(companionForm(companionAt(companion, owner, content), content), null);
    const bare = companionPower(companion, owner, content, null, { bare: true });
    assert.ok(Math.abs(companionPower(companion, owner, content) - content.classPower.warrior * bare) <= content.classPower.warrior);
  });

  test("at the first evolution the Moc rises by the form's number over the class's, times what the numbers alone change by", () => {
    const firsts = content.evolutions.filter((form) => !form.from);
    assert.equal(firsts.length, 15);
    for (const form of firsts) {
      const { character, equipped } = model(form.classId, 62, form.path);
      assert.equal(character.evolution, form.id);
      const [before, after] = [null, form.id].map((evolution) => valuesOf({ character: { ...character, evolution }, equipped }));
      assert.equal(before.form, content.classPower[form.classId], form.id);
      assert.equal(after.form, content.formPower[form.id], form.id);
      const rise = exactPower(after, content) / exactPower(before, content);
      const told = ((numbersOf(after) / numbersOf(before)) * content.formPower[form.id]) / content.classPower[form.classId];
      assert.ok(Math.abs(rise / told - 1) < 1e-9, `${form.id}: ×${rise} against ×${told}`);
    }
  });

  test('the Wieża Przymierzy weighs the helpers by the numbers alone, without the number of a class or of a form', () => {
    const [climber, partner] = [model('warrior', 40), model('mage', 40)];
    const bare = ({ character, equipped }) => gearPower(character, equipped, content, { bare: true });
    assert.equal(bare(climber), Math.round(exactPower({ ...valuesOf(climber), shield: 0, form: 1 }, content)));
    assert.ok(gearPower(climber.character, climber.equipped, content) > bare(climber));
    const { shares } = towerHelp({ character: climber.character, equipped: climber.equipped, partners: [partner] }, content);
    assert.deepEqual(shares, [Math.min(1, bare(partner) / bare(climber))]);
  });
});

describe("a companion's Moc counts what its character's does", () => {
  const POINTS = 200;
  const LEVEL = 135;
  // One more affix of a statistic on the weapon.
  const plus = (gear, stat) => gear.map((item, index) => (index === 0 ? { ...item, affixes: [...(item.affixes ?? []), { stat, value: POINTS }] } : item));
  // A player of a line and a companion of the same form in the same gear,
  // with what an affix of `stat` adds to the Moc of each, as a share of it.
  // A companion drinks no potions, so the character's Moc is taken without
  // what its potions restore.
  const pair = (classId, path, stat) => {
    const player = model(classId, LEVEL, path);
    const skills = classSkills(classId);
    const lead = path ?? skills[0];
    const companion = { id: 'c1', name: 'Dobrosław', appearance: 'male', classId, level: LEVEL, traits: [], skills: [lead, skills.find((id) => id !== lead)], profession: 'gathering', story: 0, gear: player.equipped, relation: 0 };
    const owner = ownerOf(player);
    assert.equal(companionForm(companionAt(companion, owner, content), content)?.id, player.character.evolution);
    const own = (gear) => exactPower({ ...valuesOf({ character: player.character, equipped: gear }), potions: 0 }, content);
    const its = (gear) => companionPower(companion, owner, content, gear);
    return {
      name: `${player.character.evolution} ${stat}`,
      character: own(plus(player.equipped, stat)) / own(player.equipped) - 1,
      companion: its(plus(player.equipped, stat)) / its(player.equipped) - 1,
    };
  };
  const lines = content.classes.flatMap((cls) => classSkills(cls.id).map((path, index) => ({ classId: cls.id, path: index === 0 ? null : path, form: model(cls.id, LEVEL, index === 0 ? null : path).character.evolution })));
  const alike = ({ name, character, companion }) => {
    assert.ok(character > 0.001, `${name}: the character's Moc +${(100 * character).toFixed(2)}%`);
    assert.ok(companion > 0, `${name}: the companion's Moc +${(100 * companion).toFixed(2)}%`);
    assert.ok(companion >= 0.6 * character && companion <= 1.5 * character, `${name}: the character's +${(100 * character).toFixed(2)}%, the companion's +${(100 * companion).toFixed(2)}%`);
  };

  test('a side Siła, which strengthens the blows without a skill, raises it as it raises a character of the same form in the same gear', () => {
    // The forms that do not hit with Siła and have it strengthen their plain blows.
    const side = lines.filter(({ classId, form }) => {
      const key = gearKey(classId, form, content);
      return !weaponStatsOf(key, content).includes('strength') && !statAsOf(key, content).strength && (statGivesOf({ classId, evolution: form }, content).strength?.plain ?? 0) > 0;
    });
    assert.ok(side.length >= 6, `${side.length}`);
    for (const { classId, path } of side) alike(pair(classId, path, 'strength'));
  });

  test("Mądrość, which brings more HP back after a fight, raises the Moc of a Wojownik's, a Łucznik's and a Cień's companion as it raises their own", () => {
    const others = lines.filter(({ classId }) => ['warrior', 'archer', 'shadow'].includes(classId));
    assert.equal(others.length, 9);
    for (const { classId, path } of others) alike(pair(classId, path, 'wisdom'));
  });

  test("Mądrość raises a healer's companion's Moc by its stronger heals too, as the healer's own", () => {
    const healers = lines.filter(({ classId, path }) => valuesOf(model(classId, LEVEL, path)).healing > 0);
    assert.ok(healers.length >= 1, `${healers.length}`);
    for (const { classId, path } of healers) alike(pair(classId, path, 'wisdom'));
  });
});

describe("a companion's Moc is the Moc of the character it fights as", () => {
  const firsts = content.evolutions.filter((form) => !form.from);
  const LEVELS = [60, 90, 150, 250, 300, 420];
  // A companion of a line at a level: no traits, no relation, a character's
  // gear of its class, its form's by companionAt.
  const mateOf = (first, level) => {
    const { character, equipped } = model(first.classId, level, first.path);
    const other = classSkills(first.classId).find((id) => id !== first.path);
    return {
      companion: { id: 'c1', name: 'Bratomir', appearance: 'male', classId: first.classId, level, traits: [], skills: [first.path, other], profession: 'gathering', story: 0, gear: equipped, relation: 0 },
      owner: { level, classLevel: character.classLevel },
    };
  };

  // The two are counted in two places (companionPower and combatValues), so
  // in 0.8.91 the companion's went on counting the HP its level multiplies,
  // which the character's leaves out: twice its Moc at the 300th level.
  // Everything that may differ is named here and nothing else does: how many
  // times stronger its owner's class level makes its blows and its HP
  // (companionBoost), its summons (`companionSummons` of its form), and the
  // potions, of which it drinks none.
  test('the same by every number, but the boost, its summons and the potions', () => {
    for (const first of firsts) {
      for (const level of LEVELS) {
        const { companion, owner } = mateOf(first, level);
        const at = companionAt(companion, owner, content);
        const form = companionForm(at, content);
        const character = companionCharacter(at, content);
        const gear = powerGear(at.gear, content);
        const unit = playerCombatant({ character, equipped: gear, name: '' }, content);
        const values = combatValues(character, gear, content);
        const boost = companionBoost(owner.classLevel, content);
        const its = { ...unit, maxHp: Math.round(unit.maxHp * boost), summonForce: (1 + (unit.summonForce ?? 0)) * (form?.companionSummons ?? 1) - 1 };
        const expected = exactPower({ ...values, damage: values.damage * boost, maxHp: its.maxHp, potions: 0, shield: manaShield(its), guard: summonGuard(its), calls: summonBlows(its, content) }, content);
        const found = companionPower(companion, owner, content);
        assert.ok(Math.abs(found - expected) <= 1 + expected * 1e-4, `${form?.id ?? first.classId} ${level}: ${found}, its character's ${expected.toFixed(1)}`);
        if (boost === 1 && !form?.companionSummons) assert.ok(Math.abs(found - exactPower({ ...values, potions: 0 }, content)) <= 1, `${form?.id ?? first.classId} ${level}`);
      }
    }
  });

  test('the HP a level alone multiplies is no strength, of a character, of a companion or of a helper in the Wieża Przymierzy', () => {
    const raw = loadData();
    raw.balance.statRule.hpGrowth = [[1, 1]];
    const flat = buildContent(raw);
    const near = (now, then, told) => assert.ok(Math.abs(now / then - 1) < 0.002, `${told}: ${then} -> ${now}`);
    for (const first of firsts) {
      for (const level of [150, 300]) {
        const { companion, owner } = mateOf(first, level);
        const player = model(first.classId, level, first.path);
        assert.ok(valuesOf(player).maxHp > valuesOf(player, flat).maxHp * 1.5);
        // (Lodowa zbroja and the like hold up to a share of that HP, so those
        // who have one are asked by their numbers alone.)
        const bare = { bare: true };
        near(gearPower(player.character, player.equipped, content, bare), gearPower(player.character, player.equipped, flat, bare), `${first.id} ${level}`);
        near(companionPower(companion, owner, content, null, bare), companionPower(companion, owner, flat, null, bare), `a companion ${first.id} ${level}`);
        const help = (game) => towerHelp({ ...player, companions: [companion] }, game).times;
        near(help(content), help(flat), `beside ${first.id} ${level}`);
      }
    }
  });
});

describe('the blows without a skill in the Moc', () => {
  const values = { damage: 100, crit: 0.1, speed: 1, reduction: 0.2, magicResist: 0.1, dodge: 0.05, maxHp: 1000 };

  test('they weigh their share of the blows, a number of the data, and the skills the rest', () => {
    const share = content.plainShare;
    assert.ok(share > 0 && share < 1, `${share}`);
    const raw = loadData();
    assert.equal(share, raw['form-power'].plain);
    for (const plain of [share, 0.2, 0.8]) {
      const game = buildContent({ ...raw, 'form-power': { ...raw['form-power'], plain } });
      const even = exactPower({ ...values, plain: 1, skillPower: 1 }, game);
      // The Moc is the geometric mean of the attack and the toughness.
      assert.ok(Math.abs(exactPower({ ...values, plain: 1.2, skillPower: 1.6 }, game) / even - Math.sqrt(plain * 1.2 + (1 - plain) * 1.6)) < 1e-12, `${plain}`);
    }
  });

  test('a character with the same strength of both has the Moc it had, whatever the share', () => {
    const raw = loadData();
    const [more, less] = [0.8, 0.2].map((plain) => buildContent({ ...raw, 'form-power': { ...raw['form-power'], plain } }));
    assert.equal(exactPower({ ...values, skillPower: 1 }, more), exactPower({ ...values, skillPower: 1 }, less));
  });
});
