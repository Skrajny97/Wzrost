// The Wieże Systemu, endless since 2.12.2026 (src/engine/towers.js,
// src/server/towers.js; DECISIONS.md, „Nowe Wieże: przebudowa”): every
// floor a fixed group of creatures of different lands, the same for
// everyone (1393 A), an elite every 10th floor, a champion with its guards
// every 25th and three champions every 100th; the creatures of level 49 +
// floor, at most 500, the System's strength of curve C and one group factor
// a floor (1397 C), the floors drawn again where their creatures made them
// walls (floors.rerolls), the Wieża Przymierzy's creatures stronger by
// perFighter for each helper (1400 B), by its share of the character's Moc
// (#435); the floors open by the month (1396 A); a win's item
// of the character's level and rarer by the floor (1395 A); the creatures
// of the lands its level has reached into the Bestiariusz (1399 A); a
// realistic climb near curve C's measure; and the towers through the API,
// from level 50, with no daily limit and no class-level cap (1398 A), the
// chest of a tenth floor once, the trophy once, the floors for a board, the
// Wieża Przymierzy with a Drużyna, never on an exploration, their reports
// kept in the Dziennik apart from the explorations', and the migration that
// starts every climb anew (1394 A).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, test } from 'node:test';

import {
  buildContent,
  classLevelFactor,
  createRng,
  expectedExploration,
  explorationPace,
  lowLevelMultiplier,
  luckyRarities,
  materialDrops,
  monsterXp,
  parseStack,
  portalAmount,
  portalById,
  towerChestFloor,
  towerFight,
  towerFloor,
  towerGold,
  towerGroupFactor,
  towerHelp,
  towerItemChance,
  towerItemRarities,
  towerKind,
  towerLand,
  towerLevel,
  towerMaterialOdds,
  towerMaterialRarities,
  towerMaterials,
  towerMet,
  towerNextFloors,
  towerOpenFloors,
  towerOn,
  towerPlace,
  towerSides,
  towerStrength,
  towerTop,
  towerTrophyChampion,
  towerTrophyFloor,
  towerXp,
} from '../src/engine/index.js';
import { encounterCombatants } from '../src/engine/hunt.js';
import { GEAR_SETS, playerOf } from '../tools/difficulty-sim.mjs';
import { STRONG_MANY, aroundRate, findWalls, floorRate, hasEpic, isWall, paths, wallsOf } from '../tools/tower-walls.mjs';
import { loadData } from '../tools/validate-data.mjs';
import { makeClimber, strongClimber } from './helpers/climb.js';
import { content, newCharacter } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const rules = content.towers;
// The first champion's floor whose level gives its trophy (rewards.
// trophiesFrom, 0.5.89): the 125th, of level 174.
const TROPHY = Math.ceil((content.balance.rewards.trophiesFrom - rules.firstFloorLevel + 1) / rules.floors.championEvery) * rules.floors.championEvery;
const floorsUpTo = (last) => Array.from({ length: last }, (_, index) => index + 1);
const index = (id) => content.rarities.findIndex((rarity) => rarity.id === id);
// The share of the rarities from `from` up in a table of weights.
const shareFrom = (weights, from) => {
  const total = Object.values(weights).reduce((sum, weight) => sum + weight, 0);
  return Object.entries(weights)
    .filter(([id]) => index(id) >= index(from))
    .reduce((sum, [, weight]) => sum + weight, 0) / total;
};

describe('the endless Wieże: floors, strength and groups', () => {
  test('a floor\'s creatures are of level 49 + floor, at most 500 (1397 C); the climb goes on above the highest floor won', () => {
    assert.equal(rules.firstFloorLevel, 50);
    assert.equal(rules.firstFloorLevel, content.unlocksById.towers.level);
    assert.equal(rules.levelCap, 500);
    assert.deepEqual([1, 11, 450, 451, 452, 1000].map((floor) => towerLevel(floor, content)), [50, 60, 499, 500, 500, 500]);
    assert.equal(towerTop(undefined), 1);
    assert.equal(towerTop(0), 1);
    assert.equal(towerTop(30), 31);
  });

  test('the System\'s strength is curve C: its points, log-linear between them, the first one\'s before, ×1.005 a floor past the last (1397 C)', () => {
    const points = [[1, 3.49], [51, 3.49], [101, 3.97], [143, 4.8], [181, 4.88], [213, 7.41], [241, 8.19], [263, 11.51], [301, 11.95], [338, 11.95]];
    assert.deepEqual(rules.strength, { points, tail: 0.005 });
    for (const [floor, strength] of points) assert.ok(Math.abs(towerStrength(floor, content) - strength) < 1e-9, `${floor}`);
    // Halfway between two points (in floors) the geometric mean.
    assert.ok(Math.abs(towerStrength(122, content) - Math.sqrt(3.97 * 4.8)) < 1e-9);
    assert.ok(Math.abs(towerStrength(227, content) - Math.sqrt(7.41 * 8.19)) < 1e-9);
    assert.equal(towerStrength(26, content), 3.49);
    assert.ok(Math.abs(towerStrength(339, content) / 11.95 - 1.005) < 1e-12);
    // Floor 1000: some 325 times the creatures' blows and HP.
    assert.ok(Math.abs(towerStrength(1000, content) - 11.95 * 1.005 ** 662) < 1e-6);
    assert.ok(towerStrength(1000, content) > 320 && towerStrength(1000, content) < 330, `${towerStrength(1000, content)}`);
    // Never weaker a floor higher (but for the last digit of a flat stretch).
    for (let floor = 2; floor <= 1500; floor++) assert.ok(towerStrength(floor, content) >= towerStrength(floor - 1, content) - 1e-9, `${floor}`);
  });

  test('every floor has a fixed group, the same at every call and in every build of the game (1393 A)', () => {
    const again = buildContent(loadData());
    for (const floor of [1, 2, 10, 25, 50, 100, 221, 233, 999, 1000, 1500]) {
      assert.deepEqual(towerFloor(floor, content), towerFloor(floor, content));
      assert.deepEqual(towerFloor(floor, again), towerFloor(floor, content), `${floor}`);
    }
  });

  test('2–5 creatures of different lands; an elite every 10th floor, a champion with 1–3 guards every 25th (an elite among them on the 50th, 150th…), three champions every 100th', () => {
    const kinds = { regular: 0, elite: 0, champion: 0, boss: 0 };
    const met = new Set();
    for (const floor of floorsUpTo(1000)) {
      const plan = towerFloor(floor, content);
      const { members } = plan.encounter;
      kinds[plan.kind] += 1;
      assert.equal(plan.kind, towerKind(floor, content));
      assert.equal(plan.level, towerLevel(floor, content));
      assert.ok(members.every((member) => member.level === plan.level), `${floor}`);
      const lands = members.map((member) => towerLand(member.monsterId, content)?.id);
      assert.ok(lands.every(Boolean), `${floor}`);
      assert.equal(new Set(lands).size, members.length, `${floor}: one creature a land`);
      const elites = members.filter((member) => content.monstersById[member.monsterId].elite);
      const champions = members.filter((member) => content.monstersById[member.monsterId].champion);
      assert.deepEqual([elites.length, champions.length], [members.filter((one) => one.elite).length, members.filter((one) => one.champion).length], `${floor}: marked as they are`);
      if (floor % 100 === 0) {
        assert.equal(plan.kind, 'boss');
        assert.equal(champions.length, 3, `${floor}`);
        assert.equal(members.length, 3);
        assert.equal(plan.encounter.champion, true);
      } else if (floor % 25 === 0) {
        assert.equal(plan.kind, 'champion');
        assert.ok(members[0].champion, `${floor}`);
        assert.equal(champions.length, 1);
        assert.ok(members.length >= 2 && members.length <= 4, `${floor}: ${members.length}`);
        assert.equal(elites.length, floor % 10 === 0 ? 1 : 0, `${floor}`);
        assert.equal(plan.encounter.champion, true);
      } else if (floor % 10 === 0) {
        assert.equal(plan.kind, 'elite');
        assert.ok(members[0].elite, `${floor}`);
        assert.deepEqual([elites.length, champions.length], [1, 0]);
        assert.ok(members.length >= 2 && members.length <= 5, `${floor}: ${members.length}`);
        assert.equal(plan.encounter.elite, true);
      } else {
        assert.equal(plan.kind, 'regular');
        assert.deepEqual([elites.length, champions.length], [0, 0], `${floor}`);
        assert.ok(members.length >= 2 && members.length <= 5, `${floor}: ${members.length}`);
        assert.deepEqual([plan.encounter.elite, plan.encounter.champion], [false, false]);
      }
      for (const member of members) met.add(member.monsterId);
    }
    assert.deepEqual(kinds, { regular: 880, elite: 80, champion: 30, boss: 10 });
    // Every size of a regular floor comes, and the creatures of the whole
    // Bestiariusz: nearly every one in the first thousand floors.
    const sizes = new Set(floorsUpTo(200).filter((floor) => towerKind(floor, content) === 'regular').map((floor) => towerFloor(floor, content).encounter.members.length));
    assert.deepEqual([...sizes].sort(), [2, 3, 4, 5]);
    const creatures = new Set(content.areas.flatMap((area) => [...area.encounters, ...area.tough].flatMap((encounter) => encounter.monsters).concat(area.elite ?? [], area.champion ?? [])));
    assert.ok(met.size >= creatures.size - 5, `${met.size} of ${creatures.size}`);
  });

  test('the floors are not tied to the lands: the first ten mix the creatures of most of them, the highest among them', () => {
    const lands = new Set(floorsUpTo(10).flatMap((floor) => towerFloor(floor, content).encounter.members.map((member) => towerLand(member.monsterId, content).id)));
    assert.ok(lands.size >= 12, `${lands.size}`);
    assert.ok(lands.has('sky-boughs') || lands.has('great-trunk') || lands.has('isle-of-buyan'));
  });

  test('the floors in floors.rerolls are drawn again, their number of times over: their walls are gone (1397 C)', () => {
    const rerolls = rules.floors.rerolls;
    // Two of the walls the tool found (tools/tower-walls.mjs), since the
    // measure of 1497 A (8.12.2026, a character's resistances ×8) 229, of
    // the realistic climbers, drawn once, and 265, of the strongest, drawn
    // until its group keeps a creature of epic material (hasEpic); before
    // it 256 and 259 (the measure of 1489 B, 0.6.46), Prawia's 202 and 207,
    // and before Prawia (a new land draws every floor again) the
    // measurement's 221 and 233.
    assert.equal(rerolls['229'], 1);
    assert.equal(rerolls['265'], 2);
    const plain = { ...content, towers: { ...rules, floors: { ...rules.floors, rerolls: {} } } };
    for (const [floor, draw] of Object.entries(rerolls).map(([floor, draw]) => [Number(floor), draw])) {
      const drawn = towerFloor(floor, content);
      assert.equal(drawn.draw, draw);
      assert.equal(towerFloor(floor, plain).draw, 0);
      assert.notDeepEqual(drawn.encounter.members, towerFloor(floor, plain).encounter.members, `${floor}`);
      // Of the same kind as any floor of its number.
      assert.equal(drawn.kind, towerKind(floor, content));
    }
    // A floor not on the list is the plain draw; one put on it changes.
    assert.deepEqual(towerFloor(222, content), towerFloor(222, plain));
    const more = { ...content, towers: { ...rules, floors: { ...rules.floors, rerolls: { ...rerolls, 222: 3 } } } };
    assert.equal(towerFloor(222, more).draw, 3);
    assert.notDeepEqual(towerFloor(222, more).encounter.members, towerFloor(222, content).encounter.members);
    // The walls: Wyrak, Dziuplak and Słońca Poboczne (229), Trzcinownik,
    // Halo, Czarownica, Gadożer and Kurhannik (265), no more.
    const ids = (floor, data) => towerFloor(floor, data).encounter.members.map((member) => member.monsterId);
    assert.deepEqual(ids(229, plain), ['tarsier', 'hollow-dweller', 'sun-dogs']);
    assert.deepEqual(ids(265, plain), ['reedling', 'moon-halo', 'broom-witch', 'snake-hawk', 'barrow-wight']);
    for (const floor of [229, 265]) assert.ok(!ids(floor, content).some((id) => ids(floor, plain).includes(id)), `${floor}`);
  });

  test('the walls\' tool found the wall 229 by its measure (1497 A); since Zręczność\'s armour pierce (1588 B) it is none, nor its new group and the floors around it (tools/tower-walls.mjs)', () => {
    // The tool's measure on floors 219–239 (the ordinary floors' window of
    // 229): the plain draws, then the floors as the data draws them. On the
    // balance of 1497 A (0.6.57) the realistic climbers of level 313 won 13
    // of their 60 fights there against some 97% on the floors around, and
    // all 60 in its new group. With Zręczność's armour pierce and the forms'
    // new numbers (1588 B, 9.12.2026) they win 23 of 60 against 98%, just
    // above the tool's third: no wall, though still the hardest floor of its
    // window by far, so its draw stays as 1497 A chose it (as 265's after
    // #193, below), and they win all 60 in it. With the armour's own
    // Odporność na magię (#203, 9.12.2026) they win 30 of 60 there against
    // 98%, a hair over half the floors around: still the hardest floor of
    // its window, and still no wall. With the Łucznik's late forms stronger
    // (0.6.95) they win 35 of 60 there against 98%, 0.6 of the floors
    // around, and with Wola's 2 Odporności na magię a point and the
    // mages' and the Kleryk's forms stronger (1640 D, 0.7.2) 40 of 60,
    // 0.68 of them. With the armour parts' Odporność na magię about their
    // Pancerz and the spells' pierce (1686 A, 0.7.23) 51 of 60 against
    // 100%, 0.85 of the floors around: still the hardest floor of its
    // window, the next 225 with 53. With the spells half as hard again
    // instead of their pierce (1689 A, 0.7.26) 52 of 60 against 100%, 0.87
    // of the floors around, the next 225 with 54. (The walls 256 and 259 of
    // 1489 B, 8 and 6 of 60 then against some 72% around, came out no walls
    // after the resistances ×8 of 1497 A: 32 and 17 of 60 against 82% and
    // 80%, so they are the plain draws again, as are 37 more walls of that
    // measure. Before them Prawia's walls 202 and 207 came out no walls
    // after the stronger Kleryk forms of 1487 B and 1489 B: 19 and 17 of 60,
    // just above the tool's third of the floors around.)
    const plain = { ...content, towers: { ...rules, floors: { ...rules.floors, rerolls: {} } } };
    const floors = Array.from({ length: 21 }, (_, index) => 219 + index);
    const rates = new Map(floors.map((floor) => [floor, floorRate(floor, 0, plain)]));
    assert.deepEqual(findWalls(rates, plain), []);
    const share = (floor) => rates.get(floor).won / rates.get(floor).fights;
    assert.equal(floors.reduce((hardest, floor) => (share(floor) < share(hardest) ? floor : hardest)), 229);
    const around = aroundRate(229, rates, plain);
    // Since the statistics and the balance of all the forms (22.12.2026) 57
    // of 60 against 100%: still the hardest of its window, by little.
    assert.ok(share(229) < around, `${rates.get(229).won}/${rates.get(229).fights} at ${around}`);
    const drawn = floorRate(229, rules.floors.rerolls['229'], plain);
    assert.ok(!isWall(drawn, around), `${drawn.won}/${drawn.fights} at ${around}`);
  });

  test('the strongest players\' measure found floor 265 a wall for many forms, which the average missed (1485 B, tools/tower-walls.mjs); since the Odporność na magię (#193) none, and its new group none either', () => {
    // Floors 255–275 (the window of 265) in the plain draws, measured by the
    // strongest players of level 265 (bestPlayerOf): four of the floor's
    // five creatures strike with magic, and most forms lost every fight
    // there while they won around it (the moderator's (poz. 265) report).
    // After the resistances ×8 of 1497 A STRONG_MANY of the 15 paths still
    // (the Kleryk's exorcism path won 2 of its 8 fights, the Cień's
    // poisoned-blade path 1). With one Odporność na magię against every
    // element (#193, 9.12.2026) it stops nobody: those two win 5 of 8, all
    // of them 113 of 120. The draw stays as 1485 B chose it.
    const plain = { ...content, towers: { ...rules, floors: { ...rules.floors, rerolls: {} } } };
    const floors = Array.from({ length: 21 }, (_, index) => 255 + index);
    const rates = new Map(floors.map((floor) => [floor, floorRate(floor, 0, plain, { profile: 'strong' })]));
    const { average, manyForms, judge } = wallsOf(rates, plain, STRONG_MANY);
    assert.ok(!average.some((wall) => wall.floor === 265), JSON.stringify(average));
    assert.ok(!manyForms.some((wall) => wall.floor === 265), JSON.stringify(manyForms));
    const own = rates.get(265);
    assert.ok(own.paths.every((won) => won >= 4), own.paths.join(' '));
    // Its draw: the first that is no wall and keeps creatures with epic
    // materials, as its plain group has (hasEpic; the loot pyramid, 0.6.41):
    // the 2nd since 1497 A, the 8th before.
    assert.equal(rules.floors.rerolls['265'], 2);
    assert.ok(hasEpic(265, 0, plain) && hasEpic(265, 2, plain) && !hasEpic(265, 1, plain));
    const drawn = floorRate(265, 2, plain, { profile: 'strong' });
    assert.ok(!judge(265)(drawn), `${drawn.won}/${drawn.fights}: ${drawn.paths.join(' ')}`);
  });

  test('one group factor a floor, √(1.8 / U) against the Wrzosowa Mara: one Mara 1.34, two 0.77, three 0.55 (1397 C)', () => {
    assert.deepEqual(rules.group, { units: 1.8, reference: 'heather-mare' });
    const mares = (count) => Array.from({ length: count }, () => ({ monsterId: 'heather-mare' }));
    for (const level of [50, 200, 500]) {
      assert.ok(Math.abs(towerGroupFactor(mares(1), level, content) - Math.sqrt(1.8)) < 1e-12);
      assert.ok(Math.abs(towerGroupFactor(mares(2), level, content) - Math.sqrt(1.8 / 3)) < 1e-12);
      assert.ok(Math.abs(towerGroupFactor(mares(3), level, content) - Math.sqrt(1.8 / 6)) < 1e-12);
    }
    // A floor's U as the formula counts it: the HP to cut through, the front
    // row first and the weakest first, each times the blows still coming.
    const unit = (id, level) => {
      const one = encounterCombatants({ members: [{ monsterId: id, level }] }, content, { groupFactor: 1 })[0];
      return { hp: one.maxHp, blow: ((one.weapon.min + one.weapon.max) / 2) * one.damageScale, row: { front: 0, middle: 1, back: 2 }[one.position] };
    };
    for (const floor of [3, 40, 233, 300]) {
      const plan = towerFloor(floor, content);
      const ref = unit('heather-mare', plan.level);
      const units = plan.encounter.members.map((member) => unit(member.monsterId, plan.level)).map((one) => ({ hp: one.hp / ref.hp, blow: one.blow / ref.blow, row: one.row }));
      units.sort((a, b) => a.row - b.row || a.hp - b.hp);
      let blows = units.reduce((sum, one) => sum + one.blow, 0);
      let size = 0;
      for (const one of units) {
        size += one.hp * blows;
        blows -= one.blow;
      }
      assert.ok(Math.abs(towerGroupFactor(plan.encounter.members, plan.level, content) - Math.sqrt(1.8 / size)) < 1e-9, `${floor}`);
    }
  });

  test('in a fight every creature of the floor has the floor\'s group factor and its strength, alone with half the late growth (438.3 A)', () => {
    const climber = newCharacter('warrior', { level: 110, classLevel: 100 });
    for (const floor of [3, 60, 150]) {
      const plan = towerFloor(floor, content);
      const strength = towerStrength(floor, content);
      const groupFactor = towerGroupFactor(plan.encounter.members, plan.level, content);
      const fought = towerFight({ character: climber, equipped: [], name: 'Wspinacz', floor, seed: 'grupa' }, content).fights[0].enemiesView;
      const expected = encounterCombatants(plan.encounter, content, { growth: content.balance.monsters.soloGrowth, strength: [strength, strength], classLevel: 100, players: 1, groupFactor });
      assert.deepEqual(
        fought.map((enemy) => enemy.maxHp),
        expected.map((enemy) => enemy.maxHp),
        `${floor}`,
      );
    }
  });

  test('in the Wieża Przymierzy each helper makes the creatures stronger by perFighter times its share of the character\'s Moc, its whole at most (1400 B, #435)', () => {
    assert.equal(rules.perFighter, 0.5);
    const climber = newCharacter('warrior', { level: 60, classLevel: 50 });
    const fighter = (classId, level = 60, classLevel = 50) => ({ character: newCharacter(classId, { level, classLevel }), equipped: [], name: classId });
    const companion = { id: 'c1', name: 'Bratomir', classId: 'warrior', level: 60, gear: [], traits: [], skills: [], relation: 0 };
    const help = (extra) => towerHelp({ character: climber, equipped: [], ...extra }, content);
    // Alone, as in the Wieża Solo.
    assert.deepEqual(help({}), { shares: [], times: 1 });
    // As strong as the character, or stronger: its whole, ×1.5 with two
    // fighters and ×2 with three, as every fighter counted from 1400 B on.
    const twin = { character: climber, equipped: [], name: 'Bliźniak' };
    assert.deepEqual(help({ partners: [twin] }), { shares: [1], times: 1.5 });
    assert.deepEqual(help({ partners: [twin, fighter('warrior', 90)] }), { shares: [1, 1], times: 2 });
    // Weaker: by its share of the character's Moc.
    const weak = help({ partners: [fighter('warrior', 20, 20)] });
    assert.ok(weak.shares[0] > 0 && weak.shares[0] < 0.8, `${weak.shares[0]}`);
    assert.equal(weak.times, 1 + rules.perFighter * weak.shares[0]);
    // A companion without gear beside a character in the gear of its level
    // adds far less than half: the case of gracz (poz. 290), who climbed
    // some 150 floors lower with companions than alone.
    const strong = strongClimber(200);
    const bare = towerHelp({ ...strong, companions: [companion, { ...companion, id: 'c2', name: 'Dobrosław' }] }, content);
    assert.ok(bare.shares.every((share) => share < 0.5), `${bare.shares}`);
    assert.ok(bare.times < 1.5, `${bare.times}`);
    // The creatures as the fight has them: the floor's strength times
    // towerHelp's, and no Drużyna's surcharge for the players (players 1).
    const floor = 3;
    const plan = towerFloor(floor, content);
    const groupFactor = towerGroupFactor(plan.encounter.members, plan.level, content);
    const strength = towerStrength(floor, content);
    const enemy = (extra) => towerFight({ character: climber, equipped: [], name: 'Wspinacz', floor, seed: 'moc', ...extra }, content).fights[0].enemiesView[0].maxHp;
    const expected = (times) => encounterCombatants(plan.encounter, content, { strength: [strength * times, strength * times], classLevel: 50, groupFactor })[0].maxHp;
    const ways = [
      { partners: [fighter('cleric')] },
      { partners: [fighter('cleric'), fighter('mage')] },
      { companions: [companion] },
      { partners: [fighter('cleric')], companions: [companion] },
      { partners: [fighter('warrior', 20, 20)] },
    ];
    for (const extra of ways) assert.equal(enemy(extra), expected(help(extra).times), JSON.stringify(Object.keys(extra)));
  });
});

describe('the floors open by the month (1396 A)', () => {
  // Midnight in Warsaw: 23:00 UTC in winter, 22:00 in summer.
  test('1000 floors at the start, 1100 from 1.01.2027, 1200 from 1.02.2027 and so on, at midnight Polish time', () => {
    assert.deepEqual(rules.open, { floors: 1000, perMonth: 100, since: '2027-01' });
    const at = (iso) => towerOpenFloors(Date.parse(iso), content);
    assert.equal(at('2026-12-02T12:00:00Z'), 1000);
    assert.equal(at('2026-12-31T22:59:59Z'), 1000);
    assert.equal(at('2026-12-31T23:00:00Z'), 1100);
    assert.equal(at('2027-01-31T22:59:59Z'), 1100);
    assert.equal(at('2027-01-31T23:00:00Z'), 1200);
    assert.equal(at('2027-03-31T21:59:59Z'), 1300);
    assert.equal(at('2027-03-31T22:00:00Z'), 1400);
    assert.equal(at('2028-01-15T12:00:00Z'), 2300);
  });

  test('the next floors and the moment they open', () => {
    assert.deepEqual(towerNextFloors(Date.parse('2026-12-02T12:00:00Z'), content), { floors: 1100, at: Date.parse('2026-12-31T23:00:00Z') });
    assert.deepEqual(towerNextFloors(Date.parse('2027-01-15T12:00:00Z'), content), { floors: 1200, at: Date.parse('2027-01-31T23:00:00Z') });
    assert.deepEqual(towerNextFloors(Date.parse('2027-03-20T12:00:00Z'), content), { floors: 1400, at: Date.parse('2027-03-31T22:00:00Z') });
    // Months before the first: it opens with the first.
    const later = { ...content, towers: { ...rules, open: { ...rules.open, since: '2027-06' } } };
    assert.equal(towerOpenFloors(Date.parse('2027-02-10T12:00:00Z'), later), 1000);
    assert.deepEqual(towerNextFloors(Date.parse('2027-02-10T12:00:00Z'), later), { floors: 1100, at: Date.parse('2027-05-31T22:00:00Z') });
  });
});

describe('the Bestiariusz from the Wieże (1399 A)', () => {
  test('a creature beaten there counts only once the character\'s level has reached its land\'s first level (regions.json minLevel)', () => {
    // Every creature has its land, whose level is the land's first one.
    for (const region of content.regions) {
      for (const area of region.areas) for (const encounter of area.encounters) for (const monsterId of encounter.monsters) assert.equal(towerLand(monsterId, content).minLevel, region.minLevel, monsterId);
    }
    assert.equal(towerLand('wolf', content).id, 'windfalls');
    const high = content.regions.at(-1);
    const highCreature = high.areas[0].encounters[0].monsters[0];
    assert.deepEqual(towerMet(['wolf', highCreature], 60, content), ['wolf']);
    assert.deepEqual(towerMet(['wolf', highCreature], high.minLevel - 1, content), ['wolf']);
    assert.deepEqual(towerMet(['wolf', highCreature], high.minLevel, content), ['wolf', highCreature]);
    // Floor 1 mixes creatures of every land: at level 50 only some of them
    // count.
    const first = towerFloor(1, content).encounter.members.map((member) => member.monsterId);
    assert.ok(towerMet(first, 50, content).length < first.length, first.join());
  });
});

describe('an entry\'s fight', () => {
  const character = newCharacter('warrior', { level: 60, classLevel: 50 });
  // Strong enough for the low floors and the first champions
  // (tests/helpers/climb.js).
  const { character: climber, equipped: gear } = strongClimber();

  test('a floor starts and ends in the towers\' own words, the name after a colon; a boss\'s floor in its own', () => {
    const won = towerFight({ character, equipped: [], name: 'Wspinacz', floor: 3, seed: 'a' }, content);
    const starts = [...rules.texts.fightStart, ...rules.texts.eliteStart, ...rules.texts.championStart, ...rules.texts.bossStart].map((line) => line.split('{enemies}')[0]);
    assert.ok(starts.some((start) => won.entries[0].text.startsWith(start)), won.entries[0].text);
    assert.ok(!/zarośli|drzewami|las /i.test(won.entries[0].text), won.entries[0].text);
    const boss = towerFight({ character: climber, equipped: gear, name: 'Wspinacz', floor: 100, seed: 'boss' }, content);
    assert.ok(rules.texts.bossStart.some((line) => boss.entries[0].text.startsWith(line.split('{enemies}')[0])), boss.entries[0].text);
    assert.equal(boss.tower.kind, 'boss');
    const weak = { ...newCharacter('mage', { level: 60, classLevel: 50 }), stats: { ...newCharacter('mage').stats } };
    const lost = towerFight({ character: weak, equipped: [], name: 'Słaby', floor: 60, seed: 'd' }, content);
    if (!lost.tower.won) assert.match(lost.entries[0].text, /z Wieży: Słaby\./);
  });

  test('a won floor pays the floor\'s XP (towerXp) by the character\'s shares, a champion\'s floor no more; the same seed, the same fight', () => {
    // Alone, as an hour of exploring pays a fight's XP, less for a character
    // far above the floor's creatures; no week in these fights.
    const pace = explorationPace(rules.rewardMinutes, content);
    const paid = (floor) => Math.round(towerXp(floor, content) * lowLevelMultiplier(climber.level, towerLevel(floor, content), content) * (1 + content.balance.hunt.soloXpBonus) * pace.timeFactor * (1 + pace.lengthBonus));
    const won = towerFight({ character: climber, equipped: gear, name: 'Wspinacz', floor: 3, seed: 'a' }, content);
    assert.equal(won.tower.won, true);
    assert.equal(won.result, 'success');
    assert.ok(won.xp > 0 && won.gold > 0);
    assert.equal(won.xp, paid(3));
    assert.equal(won.fights.length, 1);
    // Its place is the character's level's, which names its items.
    assert.equal(won.areaId, towerPlace(climber.level, content).id);
    assert.deepEqual(towerFight({ character: climber, equipped: gear, name: 'Wspinacz', floor: 3, seed: 'a' }, content), won);
    // A champion's floor: no champion's multiplier on the pay.
    const champion = towerFight({ character: climber, equipped: gear, name: 'Wspinacz', floor: 25, seed: 'b' }, content);
    assert.equal(champion.tower.won, true);
    assert.equal(champion.fights[0].champion, true);
    assert.equal(champion.xp, paid(25));
    const enemy = champion.fights[0].enemies.find((one) => content.monstersById[one.monsterId].champion);
    const monster = content.monstersById[enemy.monsterId];
    assert.ok(champion.xp < monsterXp(monster, enemy.level, content) / 2, `${champion.xp} vs ${monsterXp(monster, enemy.level, content)}`);
  });

  // #525, the author, 20.12.2026: „Niech mikstury i bonusy na określoną
  // ilość walk działają w Wieżach […] jedna próba Wieży to 1 walka i zużywa
  // tyle z bonusu/mikstury”.
  test('the strengthening potions, the events\' bonuses and curses and the Ołtarz\'s blessing work in an entry, one fight of each, won or lost (#525)', () => {
    const plain = towerFight({ character: climber, equipped: gear, name: 'Wspinacz', floor: 3, seed: 'a' }, content);
    assert.deepEqual(plain.buffFights, {});
    assert.equal(plain.blessingFights, undefined);
    // Only the kinds with fights left, at their bonus.
    const buffs = { damage: { fights: 3, bonus: 0.2 }, armor: { fights: 1, bonus: 0.15 }, speed: { fights: 0, bonus: 0.25 }, curse: { fights: 2, bonus: 0.1 } };
    assert.deepEqual(towerOn(buffs), { armor: 0.15, damage: 0.2, curse: 0.1 });
    assert.deepEqual(towerOn({}), {});
    // The character fights as with them on an exploration (fightingPlayer).
    const bare = towerSides({ character: climber, equipped: gear, name: 'Wspinacz', floor: 3 }, content).player;
    const { player, on } = towerSides({ character: climber, equipped: gear, name: 'Wspinacz', floor: 3, buffs }, content);
    assert.deepEqual(on, { armor: 0.15, damage: 0.2, curse: 0.1 });
    assert.equal(player.armor, Math.round(bare.armor * 1.15));
    assert.ok(Math.abs(player.damageBonus - ((bare.damageBonus ?? 0) + 0.2 - 0.1)) < 1e-9, String(player.damageBonus));
    assert.equal(player.speed, bare.speed);
    assert.equal(player.hp, bare.hp);
    const strong = towerFight({ character: climber, equipped: gear, name: 'Wspinacz', floor: 3, seed: 'a', buffs }, content);
    assert.deepEqual(strong.buffFights, { armor: 1, damage: 1, curse: 1 });
    // The blessing: its share more gold (or XP) of a win, one fight of it.
    const golden = towerFight({ character: climber, equipped: gear, name: 'Wspinacz', floor: 3, seed: 'a', blessing: { kind: 'gold', bonus: 0.1, fights: 4 } }, content);
    assert.equal(golden.tower.won, true);
    assert.equal(golden.gold, Math.round(towerGold(3, content, climber.classLevel ?? 0) * 1.1));
    assert.equal(golden.xp, plain.xp);
    assert.equal(golden.blessingKind, 'gold');
    assert.equal(golden.blessingFights, 1);
    const wise = towerFight({ character: climber, equipped: gear, name: 'Wspinacz', floor: 3, seed: 'a', blessing: { kind: 'xp', bonus: 0.1, fights: 1 } }, content);
    assert.ok(wise.xp > plain.xp && wise.xp <= Math.ceil(plain.xp * 1.1) + 1, `${wise.xp} vs ${plain.xp}`);
    assert.equal(wise.gold, plain.gold);
    // A blessing with no fights left does nothing.
    assert.equal(towerFight({ character: climber, equipped: gear, name: 'Wspinacz', floor: 3, seed: 'a', blessing: { kind: 'gold', bonus: 0.1, fights: 0 } }, content).gold, plain.gold);
    // A lost entry is a fight too.
    const weak = { ...newCharacter('mage', { level: 60, classLevel: 50 }), stats: { ...newCharacter('mage').stats } };
    const lost = towerFight({ character: weak, equipped: [], name: 'Słaby', floor: 60, seed: 'd', buffs, blessing: { kind: 'xp', bonus: 0.1, fights: 2 } }, content);
    assert.equal(lost.tower.won, false);
    assert.deepEqual(lost.buffFights, { armor: 1, damage: 1, curse: 1 });
    assert.equal(lost.blessingFights, 1);
    assert.equal(lost.xp, 0);
  });

  test('the Ołtarz\'s luck makes the rarer items of a floor more likely, the commonest of it as it is (#525)', () => {
    const weights = towerItemRarities(400, content);
    const ids = Object.keys(weights);
    assert.ok(ids.length > 1, ids.join());
    const lucky = luckyRarities(weights, 0.1, content);
    const commonest = ids.reduce((low, id) => (index(id) < index(low) ? id : low));
    for (const id of ids) assert.ok(Math.abs(lucky[id] - weights[id] * (id === commonest ? 1 : 1.1)) < 1e-9, id);
    assert.deepEqual(luckyRarities(weights, 0, content), weights);
    assert.deepEqual(luckyRarities({ rare: 3 }, 0.1, content), { rare: 3 });
  });

  test('a champion leaves its trophy only when asked (the first win of its floor in the tower), then for certain, one a floor, three champions too (483 A)', () => {
    // Since #295 the trophy is a piece of the universal material, in the
    // champion's species rarity or a rarer one, as the floor's own pieces
    // are: these fights are fought with the floor's pieces taken out
    // (loot.materials.pieces 0), so whatever material comes is the trophy.
    const bare = { ...content, towers: { ...content.towers, loot: { ...content.towers.loot, materials: { ...content.towers.loot.materials, pieces: 0 } } } };
    const pieces = (found) => Object.values(found).reduce((sum, count) => sum + count, 0);
    const its = (found, monsterId) =>
      Object.keys(found).every((key) => parseStack(key).materialId === 'material' && index(parseStack(key).rarityId) >= index(content.materialsByMonster[monsterId].rarity));
    assert.ok(towerTrophyFloor(TROPHY, content) && towerLevel(TROPHY, content) >= content.balance.rewards.trophiesFrom);
    assert.equal(towerTrophyFloor(TROPHY - rules.floors.championEvery, content), false);
    const champion = towerTrophyChampion(towerFloor(TROPHY, content).encounter);
    let wins = 0;
    for (let n = 0; n < 20 && wins < 8; n++) {
      const first = towerFight({ character: climber, equipped: gear, name: 'Wspinacz', floor: TROPHY, seed: `trofeum${n}`, championTrophy: true }, bare);
      if (!first.tower.won) continue;
      wins += 1;
      assert.equal(first.tower.champion, true);
      assert.equal(pieces(first.materials), 1, JSON.stringify(first.materials));
      assert.ok(its(first.materials, champion), JSON.stringify(first.materials));
      const again = towerFight({ character: climber, equipped: gear, name: 'Wspinacz', floor: TROPHY, seed: `trofeum${n}`, championTrophy: false }, bare);
      assert.equal(pieces(again.materials), 0, JSON.stringify(again.materials));
      assert.deepEqual([again.tower.won, again.xp, again.gold], [true, first.xp, first.gold]);
      // Not asked, none.
      assert.equal(pieces(towerFight({ character: climber, equipped: gear, name: 'Wspinacz', floor: TROPHY, seed: `trofeum${n}` }, bare).materials), 0);
    }
    assert.equal(wins, 8);
    // A boss's floor of three champions: one trophy, its first champion's.
    const boss = towerFloor(200, content);
    assert.equal(boss.encounter.members.filter((member) => member.champion).length, 3);
    assert.equal(towerTrophyChampion(boss.encounter), boss.encounter.members[0].monsterId);
    const strong = strongClimber(400);
    const bossWin = Array.from({ length: 20 }, (_, n) => towerFight({ character: strong.character, equipped: strong.equipped, name: 'Wspinacz', floor: 200, seed: `boss${n}`, championTrophy: true }, bare)).find((entry) => entry.tower.won);
    assert.ok(bossWin, 'the boss floor is won');
    assert.equal(pieces(bossWin.materials), 1, JSON.stringify(bossWin.materials));
    assert.ok(its(bossWin.materials, boss.encounter.members[0].monsterId), JSON.stringify(bossWin.materials));
    // Below the trophies' level (the 25th, of level 74) a champion leaves
    // none, even at the first win (0.5.89).
    for (let n = 0; n < 5; n++) {
      const first = towerFight({ character: climber, equipped: gear, name: 'Wspinacz', floor: 25, seed: `nisko${n}`, championTrophy: true }, bare);
      assert.equal(first.tower.won, true);
      assert.equal(pieces(first.materials), 0, JSON.stringify(first.materials));
    }
    // Elsewhere (an exploration, the Bestia Gildii) a champion leaves it by its chance, as before.
    const rng = createRng('czempion');
    const drops = Array.from({ length: 400 }, () => pieces(materialDrops(champion, 15, 1, rng, content)));
    const share = drops.reduce((sum, count) => sum + count, 0) / drops.length;
    assert.ok(Math.abs(share - content.balance.rewards.championMaterialChance) < 0.06, `${share}`);
  });

  test('the chest comes only when asked, with an item of the character\'s class it can wear, of the character\'s level, not the floor\'s (1395 A)', () => {
    assert.deepEqual([10, 20, 25, 30, 100].map((floor) => towerChestFloor(floor, content)), [true, true, false, true, true]);
    const none = towerFight({ character: climber, equipped: gear, name: 'Wspinacz', floor: 10, seed: 'c' }, content);
    assert.equal(none.tower.won, true);
    // An elite's floor: its sure item comes on top (10.12.2026).
    assert.equal(none.tower.sureItems, 1);
    assert.equal(none.items.length, Number(none.tower.lootItem) + none.tower.sureItems);
    assert.equal(none.tower.chest, false);
    const chest = towerFight({ character: climber, equipped: gear, name: 'Wspinacz', floor: 10, seed: 'c', chest: true }, content);
    assert.equal(chest.tower.chest, true);
    assert.equal(chest.tower.lootItem, none.tower.lootItem);
    assert.equal(chest.items.length, 1 + Number(chest.tower.lootItem) + chest.tower.sureItems);
    const [item] = chest.items;
    // The floor's creatures are of level 59, the item of the character's 200.
    assert.equal(towerLevel(10, content), 59);
    assert.equal(item.level, climber.level);
    assert.ok(Object.keys(towerItemRarities(10, content)).includes(item.rarity), item.rarity);
  });

  // The author's 814: the items of the Wieże go by the class level, so Tier
  // VII comes from 125 and not before, whatever the floor.
  test('the items of a win are of the class level: Tier VII from 125 (814)', () => {
    const seventh = new Set(content.bases.filter((base) => base.classLevel === 125).map((base) => base.id));
    const found = (classLevel) =>
      Array.from({ length: 60 }, (_, index) => towerFight({ character: { ...climber, classLevel }, equipped: gear, name: 'Wspinacz', floor: 10, seed: `siodmy${index}`, chest: true }, content))
        .flatMap((entry) => entry.items)
        .filter((item) => seventh.has(item.base)).length;
    assert.equal(found(124), 0);
    assert.ok(found(125) > 0);
  });

  // The author: "zmodyfikować Wieże by dawały więcej niż Portale, o wiele
  // więcej". Since 10.12.2026 on the higher floors as many times more as
  // the Portal Złota pays more on its stages (its lootCurve), so a win
  // stays far above its sweep.
  test('a win pays far more gold than a portal\'s sweep: two hours\' worth of an exploration at the floor\'s level, in the place of that level, more from level 50 by the Portal Złota\'s curve', () => {
    const { rewardMinutes, loot } = rules;
    assert.equal(loot.goldMultiplier, 2);
    assert.deepEqual(loot.goldCurve, portalById('gold', content).lootCurve);
    // Floor 1 is level 50, floor 251 level 300 and from 451 on the creatures
    // stay at level 500, but the gold goes on by the floor (#451): floor
    // 1000 pays as level 1049 would.
    for (const [floor, times] of [[1, 1], [10, 1.126], [50, 1.686], [126, 2.75], [251, 4.5], [351, 5], [451, 5.5], [1000, 5.5]]) {
      const level = floor + rules.firstFloorLevel - 1;
      assert.equal(towerGold(floor, content), Math.round(expectedExploration(towerPlace(level, content), level, rewardMinutes, content).gold * loot.goldMultiplier * times), `${floor}`);
      if (level <= content.portals.maxStage) assert.ok(towerGold(floor, content) > portalAmount(portalById('gold', content), level, false, content) * 2, `${floor}`);
    }
    assert.ok(towerGold(100, content) > towerGold(50, content));
    assert.ok(towerGold(1000, content) > towerGold(451, content) * 2);
    const won = towerFight({ character: climber, equipped: gear, name: 'Wspinacz', floor: 3, seed: 'a' }, content);
    assert.equal(won.tower.won, true);
    assert.equal(won.gold, towerGold(3, content));
  });

  // #451 (18.12.2026), a player: "dlaczego wieża na 380 lv daje 56k golda a
  // na 599 38k". From floor 451 on every floor paid the same, and where a
  // new place began the first floors paid a little less than the last ones
  // of the place before it.
  test('every floor pays more gold than the one below it, past floor 451 too (1396 A: the new floors with better rewards; #456)', () => {
    let below = 0;
    for (let floor = 1; floor <= 1200; floor++) {
      const gold = towerGold(floor, content);
      assert.ok(gold > below, `${floor}: ${gold} ≤ ${below}`);
      below = gold;
    }
    // Floor 2 is the first of a new place (level 51), worth less than floor
    // 1 by its exploration alone: it pays floor 1's gold, loot.minRisePerFloor
    // more.
    const levelGold = (floor) => {
      const level = floor + rules.firstFloorLevel - 1;
      return expectedExploration(towerPlace(level, content), level, rules.rewardMinutes, content).gold * rules.loot.goldMultiplier * classLevelFactor(level, rules.loot.goldCurve);
    };
    assert.ok(levelGold(2) < levelGold(1));
    assert.equal(towerGold(2, content), towerGold(1, content) + rules.loot.minRisePerFloor);
    // The same at every class level (#456; until 0.8.7 half of it from class
    // level 250 on).
    for (const floor of [2, 380, 599, 1000]) for (const classLevel of [250, 500]) assert.equal(towerGold(floor, content, classLevel), towerGold(floor, content), `${floor}, class ${classLevel}`);
  });

  // #456 (18.12.2026), the author: „po prostu na wyższym poziomie Wieży ma
  // być więcej złota i nagród niż niżej, tyle”. A win paid its own
  // creatures' XP: a floor of five creatures paid more than the one above it
  // of two, and from floor 451 on (their levelCap) it grew no more.
  test('every floor pays more XP than the one below it, past floor 451 too, and floors 1 to 450 pay together as much as their creatures did (#456)', () => {
    let below = 0;
    for (let floor = 1; floor <= 1200; floor++) {
      const xp = towerXp(floor, content);
      assert.ok(xp > below, `${floor}: ${xp} ≤ ${below}`);
      below = xp;
    }
    // Their creatures' XP together as 0.8.6 paid it, the elite and the
    // champions as regular creatures (loot.xpMultiplier).
    let before = 0;
    let now = 0;
    for (let floor = 1; floor <= 450; floor++) {
      const plan = towerFloor(floor, content);
      const group = towerGroupFactor(plan.encounter.members, plan.level, content);
      before += plan.encounter.members.reduce((sum, member) => sum + monsterXp({ ...content.monstersById[member.monsterId], elite: false, champion: false }, plan.level, content) * group, 0);
      now += towerXp(floor, content);
    }
    assert.ok(Math.abs(now / before - 1) < 0.03, `${now / before}`);
    // The player's floors of #451: floor 599 above floor 380 in XP too.
    assert.ok(towerXp(599, content) > towerXp(380, content));
  });

  test('the higher the floor, the rarer the items and the materials, capped at the last step (1395 A); the steps up to the 351st are the 0.5.91 ones by the floor\'s level, with epic items 1.25 and rarer ones 1.5 times as likely since 0.8.3 (#446)', () => {
    const steps = rules.loot.items;
    assert.deepEqual(steps.map((step) => step.fromFloor), [1, 51, 101, 151, 251, 351, 501, 701, 1001]);
    assert.deepEqual(rules.loot.materials.rarities.map((step) => step.fromFloor), [1, 51, 101, 151, 251, 351, 501, 701, 1001]);
    assert.deepEqual(towerItemRarities(1, content), { rare: 57.375, unique: 30, epic: 11.875, legendary: 0.75 });
    assert.deepEqual(towerItemRarities(100, content), steps[1].rarities);
    assert.deepEqual(towerItemRarities(300, content), steps[4].rarities);
    assert.deepEqual(towerItemRarities(500, content), steps[5].rarities);
    assert.deepEqual(towerItemRarities(1000, content), steps[7].rarities);
    assert.deepEqual(towerItemRarities(5000, content), steps.at(-1).rarities);
    let items = 0;
    let pieces = 0;
    for (let floor = 1; floor <= 1500; floor++) {
      const item = shareFrom(towerItemRarities(floor, content), 'legendary');
      const piece = shareFrom(towerMaterialRarities(floor, content), 'legendary');
      assert.ok(item >= items && piece >= pieces, `${floor}`);
      [items, pieces] = [item, piece];
    }
    // Even at the cap a legendary or rarer item is one in some eight (one
    // in some eleven before 0.8.3), and a piece rarer than its species' one
    // in seven.
    assert.ok(items < 0.13 && pieces < 0.14, `${items} ${pieces}`);
    // A mythic or divine item below the 51st floor never, below the 101st
    // never divine.
    assert.equal(shareFrom(towerItemRarities(50, content), 'mythic'), 0);
    assert.equal(shareFrom(towerItemRarities(100, content), 'divine'), 0);
  });

  test('a win brings three materials of the floor\'s ordinary creatures, mostly at their own rarity, now and then rarer by the floor, never below the species\' own; a floor of champions alone those of their lands', () => {
    // Since #295 every piece is the universal material, in the species
    // rarity of the ordinary creature drawn or, now and then, a rarer one
    // by the floor (towerMaterialRarities).
    for (const floor of [3, 26, 50, 100, 160, 300]) {
      const { members } = towerFloor(floor, content).encounter;
      const ordinary = members.filter((member) => !member.elite && !member.champion);
      const species = ordinary.map((member) => index(content.materialsByMonster[member.monsterId].rarity));
      const rng = createRng(`materials${floor}`);
      for (let n = 0; n < 100; n++) {
        const found = towerMaterials(floor, members, rng, content);
        assert.equal(Object.values(found).reduce((sum, count) => sum + count, 0), rules.loot.materials.pieces);
        for (const key of Object.keys(found)) {
          const { materialId, rarityId } = parseStack(key);
          assert.equal(materialId, 'material', key);
          if (ordinary.length === 0) continue;
          assert.ok(index(rarityId) >= Math.min(...species), `${floor}: ${key}`);
          if (!species.includes(index(rarityId))) assert.ok(rarityId in towerMaterialRarities(floor, content), `${floor}: ${key}`);
        }
      }
    }
    // The pieces come about as the odds say.
    const floor = 251;
    const enemies = towerFloor(floor, content).encounter.members;
    const odds = towerMaterialOdds(floor, enemies, content);
    assert.ok(Math.abs(Object.values(odds).reduce((sum, share) => sum + share, 0) - 1) < 1e-9);
    const rng = createRng('trzysta');
    const counts = {};
    const draws = 2000;
    for (let n = 0; n < draws; n++) for (const [key, count] of Object.entries(towerMaterials(floor, enemies, rng, content))) counts[parseStack(key).rarityId] = (counts[parseStack(key).rarityId] ?? 0) + count;
    for (const [rarityId, share] of Object.entries(odds)) {
      const seen = (counts[rarityId] ?? 0) / (draws * rules.loot.materials.pieces);
      assert.ok(Math.abs(seen - share) < 0.03, `${rarityId}: ${seen} vs ${share}`);
    }
  });

  test('now and then a win brings an item of the character\'s class, of its level and of the tower\'s items\' rarity on the floor', () => {
    let wins = 0;
    let lucky = 0;
    for (let n = 0; n < 200; n++) {
      const won = towerFight({ character: climber, equipped: gear, name: 'Wspinacz', floor: 20, seed: `łup${n}` }, content);
      if (!won.tower.won) continue;
      wins += 1;
      assert.equal(won.items.length, Number(won.tower.lootItem) + won.tower.sureItems);
      if (won.tower.lootItem) {
        lucky += 1;
        const [item] = won.items;
        assert.equal(item.level, climber.level);
        assert.ok(Object.keys(towerItemRarities(20, content)).includes(item.rarity), item.rarity);
        assert.match(won.entries[0].text, new RegExp(rules.texts.loot.map((line) => line.split('{item}')[0]).join('|')));
      }
    }
    assert.ok(wins > 150, `${wins}`);
    assert.ok(Math.abs(lucky / wins - towerItemChance(20, content)) < 0.08, `${lucky / wins}`);
  });

  test('a lost floor pays nothing and costs no XP', () => {
    const weak = newCharacter('mage', { level: 1, classLevel: 1 });
    const lost = towerFight({ character: weak, equipped: [], name: 'Słaby', floor: 60, seed: 'd' }, content);
    assert.equal(lost.tower.won, false);
    assert.equal(lost.result, 'escaped');
    assert.equal(lost.xp, 0);
    assert.equal(lost.gold, 0);
    assert.deepEqual(lost.items, []);
  });
});

describe('a realistic climb (1397 C)', () => {
  // Each path's realistic player (tools/difficulty-sim.mjs), one draw of its
  // gear, alone, climbs from floor 1, up to 20 entries a floor, to the first
  // floor lost every time, with the Encyklopedia's trophies of the creatures
  // of the lands its level has reached; the median of the highest floor won
  // lands near curve C's measure (DECISIONS.md, „Nowe Wieże: przebudowa”:
  // 100. poziom 49, 200. 153, 300. 225), within 15% (the measure took 120
  // climbs a level; the walls rerolled since lift the 300th a little), the
  // 100th within 25% since 1497 A (8.12.2026): a character's resistances ×8
  // lift its climb from the 54th to the 59th floor (the 200th 169 and the
  // 300th 239 as before; DECISIONS.md, „Arena na prawdziwych statystykach”).
  // Since the one Odporność na magię (#193, 9.12.2026) the 100th within 30%
  // and the 200th within 25%: the creatures' resistance to one element is
  // gone, and with it the floors that stopped the Mag, the Kleryk and the
  // Cień by their element, so the climbs at 100 rise from 59 to 63, at 200
  // from 169 to 187 and at 300 from 239 to 248 (DECISIONS.md, „Jedna
  // Odporność na magię”; the author's call on the towers' strength: 1585).
  // Since Wola gives Odporność na magię (1587 A, 9.12.2026; the floors stay
  // as they are, as in 1585 A) the climbs rise a little again: at 100 from
  // 63 to 66, at 200 from 187 to 188 and at 300 from 248 to 255, so the
  // 100th within 40%. With Zręczność's armour pierce and the forms' new
  // numbers (1588 B, 9.12.2026) the 100th climbs to 65 and the 300th to
  // 258, a hair within its 15%. With the armour's own Odporność na magię
  // (#203, 9.12.2026; the floors stay as they are, as in 1585 A) the climbs
  // rise again, at 100 from 65 to 69, at 200 from 188 to 192 and at 300
  // from 258 to 264: the 100th within 45%, the 200th within 30% and the
  // 300th within 20%. With the armour parts' Odporność na magię about their
  // Pancerz and the spells' pierce (1686 A, 11.12.2026; the floors stay as
  // they are, as in 1585 A) the climbs of 0.7.22 rise again, at 100 from 69
  // to 72, at 200 from 189 to 195 and at 300 from 264 to 281: the 100th
  // within 50% and the 300th within 30%. With the spells half as hard
  // again instead of their pierce and the creatures' Odporność na magię
  // up as much (1689 A, 0.7.26) the climbs stay at 72, 195 and 281.
  // Without the Encyklopedia's trophies (#295, 1758 A), which the climbers
  // had against the floors' creatures of the lands their level had
  // reached, they stay there too. With the XP curve of 0.8.12 (#471,
  // 18.12.2026) the typical class level of the 200th is 232 instead of
  // 234, its gear's bases and skills shift with it, and its climb lands on
  // 199, a hair over its 30%: the 200th within 35%.
  test('the median climb at levels 100, 200 and 300 lands near curve C\'s floors 49, 153 and 225', () => {
    const median = (list) => {
      const sorted = [...list].sort((a, b) => a - b);
      return sorted[Math.floor(sorted.length / 2)];
    };
    for (const [level, target, within] of [[100, 49, 0.52], [200, 153, 0.35], [300, 225, 0.35]]) {
      // These players have no professions. Since 22.12.2026 the HP of the
      // level itself makes such a one sturdier, so it climbs higher (74, 199
      // and 303); one like the players' own climbs about as high as before.
      const tops = paths(content).map(([classId, path], index) => {
        const { character, equipped } = playerOf('realistic', classId, level, content, index % GEAR_SETS, path);
        let floor = 1;
        for (; floor < 1000; floor++) {
          let won = false;
          for (let attempt = 0; attempt < 20 && !won; attempt++) won = towerFight({ character, equipped, name: 'Wspinacz', floor, seed: `wspinaczka:${classId}:${path}:${floor}:${attempt}` }, content).tower.won;
          if (!won) break;
        }
        return floor - 1;
      });
      const top = median(tops);
      assert.ok(Math.abs(top / target - 1) <= within, `level ${level}: ${top} (curve C: ${target}); ${tops.join(' ')}`);
    }
  });
});

describe('the Wieże through the API', () => {
  const { call, db, signUp } = useServer();
  const cookies = {};
  const set = async (sql, ...binds) => (await db()).prepare(`UPDATE characters SET ${sql}`).bind(...binds).run();

  async function player(login, name, level = 60) {
    ({ cookie: cookies[login] } = await signUp(login));
    await call('POST', '/api/character', { cookie: cookies[login], body: { name, classId: 'warrior', appearance: 'female' } });
    await (await db()).prepare('UPDATE characters SET level = ?, class_level = 50 WHERE name = ?').bind(level, name).run();
  }
  const as = (login, method, path, body) => call(method, path, { cookie: cookies[login], body });
  const enter = (login, body) => as(login, 'POST', '/api/towers/enter', body);
  // Strong enough for the low floors and the first champions
  // (tests/helpers/climb.js), the Wieża Solo climbed to `best`.
  async function strong(best = 60) {
    const database = await db();
    await makeClimber(database, (await database.prepare('SELECT id FROM characters').first()).id);
    await set('towers = ?', JSON.stringify({ best: { solo: best } }));
  }

  beforeEach(async () => {
    await player('wspinacz', 'Wspinacz');
  });

  test('the Wieże open at character level 50', async () => {
    await set('level = 49');
    const locked = await as('wspinacz', 'GET', '/api/towers');
    assert.equal(locked.status, 403);
    assert.equal(locked.data.error.code, 'locked');
    assert.equal((await enter('wspinacz', { tower: 'solo', floor: 1 })).data.error.code, 'locked');
    assert.equal((await as('wspinacz', 'GET', '/api/towers/floors?from=1&to=5')).data.error.code, 'locked');
  });

  test('an entry fights one floor and brings its report at once; at first only floor 1, of level 50; the page shows the floor\'s creatures', async () => {
    const { towers } = (await as('wspinacz', 'GET', '/api/towers')).data;
    assert.equal(towers.left, undefined);
    assert.equal(towers.cycle, undefined);
    const solo = towers.towers.find((tower) => tower.id === 'solo');
    assert.equal(solo.top, 1);
    assert.equal(towers.firstFloorLevel, 50);
    assert.equal(towers.levelCap, 500);
    assert.deepEqual([towers.eliteEvery, towers.championEvery, towers.bossEvery, towers.chestEvery], [10, 25, 100, 10]);
    assert.deepEqual(towers.open, { floors: towerOpenFloors(Date.now(), content), next: towerNextFloors(Date.now(), content) });
    const plan = towerFloor(1, content);
    assert.deepEqual(solo.next, {
      floor: 1,
      level: 50,
      kind: 'regular',
      strength: 3.49,
      members: plan.encounter.members.map((member) => ({ monsterId: member.monsterId, name: content.monstersById[member.monsterId].name, level: 50, elite: false, champion: false })),
      chest: false,
      trophy: false,
      gold: towerGold(1, content, 50),
    });
    assert.equal((await enter('wspinacz', { tower: 'solo', floor: 2 })).data.error.code, 'invalid_floor');
    assert.equal((await enter('wspinacz', { tower: 'solo', floor: 0 })).data.error.code, 'invalid_floor');
    assert.equal((await enter('wspinacz', { tower: 'none', floor: 1 })).data.error.code, 'invalid_tower');
    const entered = await enter('wspinacz', { tower: 'solo', floor: 1 });
    assert.equal(entered.status, 200, JSON.stringify(entered.data).slice(0, 300));
    const { report } = entered.data;
    assert.equal(report.kind, 'tower');
    assert.equal(report.tower.floor, 1);
    assert.equal(report.tower.level, 50);
    assert.equal(report.tower.floorKind, 'regular');
    assert.equal(report.fights.length, 1);
    assert.deepEqual(
      report.fights[0].enemies.map((enemy) => enemy.monsterId),
      plan.encounter.members.map((member) => member.monsterId),
    );
    const row = await (await db()).prepare('SELECT towers FROM characters').first();
    assert.equal(JSON.parse(row.towers).best.solo, report.tower.won ? 1 : 0);
    // When the floor was first won, for the Ranking's Wieże (#531): none after a loss.
    assert.equal(typeof JSON.parse(row.towers).reached?.solo, report.tower.won ? 'number' : 'undefined');
    const journal = (await as('wspinacz', 'GET', '/api/reports')).data.reports;
    assert.equal(journal[0].kind, 'tower');
    assert.equal(journal[0].tower.floor, 1);
  });

  test('an entry is one fight of the strengthening potions and the events\' bonuses at work, which the report names (#525)', async () => {
    await strong(0);
    await set('buffs = ?', JSON.stringify({ damage: { fights: 3, bonus: 0.2 }, armor: { fights: 1, bonus: 0.15 } }));
    const entered = await enter('wspinacz', { tower: 'solo' });
    assert.equal(entered.status, 200, JSON.stringify(entered.data).slice(0, 300));
    const { report, character } = entered.data;
    assert.ok(report.summary.potions.includes('Siła działała w walkach: 1 z 1.'), report.summary.potions.join(' | '));
    assert.ok(report.summary.potions.includes('Twarda skóra działała w walkach: 1 z 1.'), report.summary.potions.join(' | '));
    const row = await (await db()).prepare('SELECT buffs FROM characters').first();
    assert.deepEqual(JSON.parse(row.buffs), { damage: { fights: 2, bonus: 0.2 } });
    assert.deepEqual(
      character.buffs.filter((buff) => buff.fights > 0).map((buff) => [buff.kind, buff.fights]),
      [['damage', 2]],
    );
    // With none at work, nothing changes.
    await set('buffs = ?', '{}');
    const again = await enter('wspinacz', { tower: 'solo' });
    assert.equal(again.status, 200);
    assert.deepEqual(again.data.report.summary.potions, []);
    assert.equal((await (await db()).prepare('SELECT buffs FROM characters').first()).buffs, '{}');
  });

  test('a creature beaten there goes into the Bestiariusz only once the character\'s level has reached its land (1399 A)', async () => {
    await strong(0);
    // The strong climber at level 60: floor 1's creatures of the lands of
    // level 60 or below count, the others not.
    await set('level = 60');
    const fought = towerFloor(1, content).encounter.members.map((member) => member.monsterId);
    const known = towerMet(fought, 60, content);
    assert.ok(known.length > 0 && known.length < fought.length, fought.join());
    const before = JSON.parse((await (await db()).prepare('SELECT met FROM characters').first()).met ?? '[]');
    const { report } = (await enter('wspinacz', { tower: 'solo' })).data;
    assert.equal(report.tower.won, true);
    const met = JSON.parse((await (await db()).prepare('SELECT met FROM characters').first()).met);
    assert.deepEqual(met.filter((id) => !before.includes(id)).sort(), known.filter((id) => !before.includes(id)).sort());
    assert.ok(fought.filter((id) => !known.includes(id)).every((id) => !met.includes(id)));
  });

  test('a floor won opens the next one, whatever the character\'s level; no class level holds it back (1398 A)', async () => {
    await strong(0);
    const solo = async () => (await as('wspinacz', 'GET', '/api/towers')).data.towers.towers.find((tower) => tower.id === 'solo');
    assert.equal((await solo()).top, 1);
    assert.equal((await enter('wspinacz', { tower: 'solo', floor: 2 })).data.error.code, 'invalid_floor');
    const won = (await enter('wspinacz', { tower: 'solo', floor: 1 })).data.report;
    assert.equal(won.tower.won, true);
    assert.equal((await solo()).top, 2);
    assert.equal((await solo()).best, 1);
    // A floor far above the class level (0.5.97 kept it shut): open.
    await set('class_level = 60, towers = ?', JSON.stringify({ best: { solo: 300 } }));
    assert.equal((await solo()).top, 301);
    assert.equal((await solo()).missing, null);
    const high = await enter('wspinacz', { tower: 'solo' });
    assert.equal(high.status, 200, JSON.stringify(high.data).slice(0, 300));
    assert.equal(high.data.report.tower.floor, 301);
    // Never lower than the first floor not won (0.2.19); without a floor
    // named, the entry goes there.
    await set('towers = ?', JSON.stringify({ best: { solo: 40 } }));
    assert.equal((await enter('wspinacz', { tower: 'solo', floor: 39 })).data.error.code, 'invalid_floor');
    assert.equal((await enter('wspinacz', { tower: 'solo' })).data.report.tower.floor, 41);
  });

  test('above the floors open the climb waits for the next month (1396 A)', async () => {
    const open = towerOpenFloors(Date.now(), content);
    await set('towers = ?', JSON.stringify({ best: { solo: open } }));
    const solo = (await as('wspinacz', 'GET', '/api/towers')).data.towers.towers.find((tower) => tower.id === 'solo');
    assert.equal(solo.top, open + 1);
    assert.equal(solo.missing, `Piętro ${open + 1} jeszcze się nie otworzyło. Nowe piętra dochodzą z początkiem każdego miesiąca.`);
    const refused = await enter('wspinacz', { tower: 'solo' });
    assert.deepEqual([refused.status, refused.data.error.code], [409, 'not_open']);
  });

  test('the entries have no daily limit (0.5.93): a record of a day with many entries used still goes in, and keeps going in', async () => {
    assert.equal(rules.entries, undefined);
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: content.quests.timeZone }).format(new Date());
    await set('towers = ?', JSON.stringify({ day, used: 15 }));
    for (let n = 0; n < 3; n++) {
      const entered = await enter('wspinacz', { tower: 'solo' });
      assert.equal(entered.status, 200, JSON.stringify(entered.data).slice(0, 300));
    }
    const record = JSON.parse((await (await db()).prepare('SELECT towers FROM characters').first()).towers);
    assert.equal(record.day, undefined);
    assert.equal(record.used, undefined);
  });

  test('the floors for a board: their number, level, kind, creatures with names, levels and marks, chest and trophy; at most 100 at once, none above those open', async () => {
    const asked = await as('wspinacz', 'GET', '/api/towers/floors?from=95&to=125');
    assert.equal(asked.status, 200, JSON.stringify(asked.data).slice(0, 300));
    const { floors, open } = asked.data;
    assert.deepEqual(floors.map((floor) => floor.floor), Array.from({ length: 31 }, (_, index) => 95 + index));
    assert.equal(open.floors, towerOpenFloors(Date.now(), content));
    const byFloor = Object.fromEntries(floors.map((floor) => [floor.floor, floor]));
    assert.deepEqual([byFloor[99].kind, byFloor[100].kind, byFloor[110].kind, byFloor[125].kind], ['regular', 'boss', 'elite', 'champion']);
    assert.deepEqual([byFloor[100].chest, byFloor[105].chest, byFloor[110].chest], [true, false, true]);
    assert.deepEqual([byFloor[100].trophy, byFloor[125].trophy, byFloor[110].trophy], [false, true, false]);
    assert.equal(byFloor[100].members.filter((member) => member.champion).length, 3);
    assert.ok(byFloor[110].members[0].elite);
    for (const floor of floors) {
      const plan = towerFloor(floor.floor, content);
      assert.equal(floor.level, plan.level);
      assert.deepEqual(
        floor.members.map((member) => [member.monsterId, member.name, member.level]),
        plan.encounter.members.map((member) => [member.monsterId, content.monstersById[member.monsterId].name, plan.level]),
      );
    }
    // Without `to`, a hundred from `from`; more, or above the open ones, no.
    assert.equal((await as('wspinacz', 'GET', '/api/towers/floors?from=1')).data.floors.length, 100);
    for (const query of ['from=1&to=101', 'from=0&to=5', 'from=5&to=4', `from=${open.floors}&to=${open.floors + 1}`, 'from=a&to=b']) {
      const wrong = await as('wspinacz', 'GET', `/api/towers/floors?${query}`);
      assert.deepEqual([wrong.status, wrong.data.error.code], [400, 'invalid_floors'], query);
    }
  });

  test('a tenth floor won brings the chest; then the climb goes on above it, never back to it (0.2.19)', async () => {
    await strong(9);
    let first = null;
    for (let i = 0; i < 5 && !first?.tower.won; i++) first = (await enter('wspinacz', { tower: 'solo', floor: 10 })).data.report;
    assert.equal(first.tower.won, true, 'the floor is won');
    assert.equal(first.tower.chest, true);
    assert.equal(first.items.length, 1 + Number(first.tower.lootItem) + first.tower.sureItems);
    const again = await enter('wspinacz', { tower: 'solo', floor: 10 });
    assert.equal(again.data.error.code, 'invalid_floor');
    assert.equal(again.data.error.message, 'Wejść można tylko na piętro 11.');
    assert.deepEqual(JSON.parse((await (await db()).prepare('SELECT towers FROM characters').first()).towers).chests.solo, [10]);
  });

  test('a champion\'s floor won brings its trophy; the page knows the floors won (483 A)', async () => {
    // Since #295 the trophy is a piece of the universal material, as the
    // floor's own pieces are (the engine's test above counts it apart):
    // here every piece of the report is in the bag.
    const row = async () => (await db()).prepare('SELECT materials, towers FROM characters').first();
    const sum = (counts) => Object.values(counts).reduce((total, count) => total + count, 0);
    const pieces = async () => sum(JSON.parse((await row()).materials));
    const towers = async () => (await as('wspinacz', 'GET', '/api/towers')).data.towers;
    const solo = async () => (await towers()).towers.find((tower) => tower.id === 'solo');
    assert.equal((await towers()).trophiesFrom, content.balance.rewards.trophiesFrom);
    await strong(TROPHY - 1);
    assert.deepEqual((await solo()).champions, []);
    assert.equal((await solo()).next.trophy, true);
    // The report's lines of materials, with their counts.
    const reported = (report) => (report?.summary?.materials ?? []).reduce((total, material) => total + material.count, 0);
    let first = null;
    let all = 0;
    for (let i = 0; i < 5 && !first?.tower.won; i++) {
      first = (await enter('wspinacz', { tower: 'solo', floor: TROPHY })).data.report;
      all += reported(first);
    }
    assert.equal(first.tower.won, true, 'the floor is won');
    assert.equal(first.fights[0].champion, true);
    assert.ok(reported(first) > 0, JSON.stringify(first.summary.materials));
    assert.equal(await pieces(), all);
    assert.deepEqual((await solo()).champions, [TROPHY]);
    assert.deepEqual(JSON.parse((await row()).towers).champions, { solo: [TROPHY] });
  });

  test('the Dziennik keeps the towers\' reports apart from the others: each new report pushes out only the oldest of its own kind (486 A)', async () => {
    const { reports: kept, towerReports } = content.balance.journal;
    const database = await db();
    const { id } = await database.prepare('SELECT id FROM characters').first();
    const insert = database.prepare('INSERT INTO reports (character_id, activity_key, kind, created_at, summary, data) VALUES (?, ?, ?, ?, ?, ?)');
    await database.batch([
      ...Array.from({ length: kept }, (_, index) => insert.bind(id, `old-hunt-${index}`, 'hunt', index, '{}', '{}')),
      ...Array.from({ length: towerReports }, (_, index) => insert.bind(id, `old-tower-${index}`, 'tower', index, '{}', '{}')),
    ]);
    const kinds = async () => Object.fromEntries((await database.prepare('SELECT kind, COUNT(*) AS count FROM reports GROUP BY kind').all()).results.map((one) => [one.kind, one.count]));
    const stays = async (key) => Boolean(await database.prepare('SELECT 1 AS found FROM reports WHERE activity_key = ?').bind(key).first());
    // An entry: the oldest tower report goes, every exploration stays.
    const entered = await enter('wspinacz', { tower: 'solo', floor: 1 });
    assert.equal(entered.status, 200, JSON.stringify(entered.data).slice(0, 300));
    assert.deepEqual(await kinds(), { hunt: kept, tower: towerReports });
    assert.equal(await stays('old-tower-0'), false);
    assert.equal(await stays('old-tower-1'), true);
    assert.equal(await stays('old-hunt-0'), true);
    const journal = (await as('wspinacz', 'GET', '/api/reports')).data.reports;
    assert.equal(journal.length, kept + towerReports);
    assert.equal(journal[0].id, entered.data.report.id);
    // An exploration's report: the oldest exploration goes, the towers' stay.
    assert.equal((await as('wspinacz', 'POST', '/api/hunts', { areaId: 'windfalls-edge', minutes: 5 })).status, 201);
    await database.prepare('UPDATE activities SET started_at = started_at - 300000, ends_at = ends_at - 300000').run();
    let claimed = await as('wspinacz', 'POST', '/api/hunts/claim');
    if (claimed.data.event) claimed = await as('wspinacz', 'POST', '/api/hunts/claim', { choice: claimed.data.event.options[0].id });
    assert.equal(claimed.status, 200, JSON.stringify(claimed.data).slice(0, 300));
    assert.deepEqual(await kinds(), { hunt: kept, tower: towerReports });
    assert.equal(await stays('old-hunt-0'), false);
    assert.equal(await stays('old-tower-1'), true);
  });

  test('the Wieża Przymierzy is shut to one alone (companions too: party-tower-companions.test.js); with a Drużyna it has the same floors, with the character\'s own climb (1400 B)', async () => {
    const shut = await enter('wspinacz', { tower: 'party', floor: 1 });
    assert.equal(shut.data.error.code, 'no_party');
    await player('druh', 'Druh', 55);
    const { data } = await as('wspinacz', 'POST', '/api/party/invite', { name: 'Druh' });
    await as('druh', 'POST', '/api/party/accept', { partyId: data.party.id });
    const party = (await as('wspinacz', 'GET', '/api/towers')).data.towers.towers.find((tower) => tower.id === 'party');
    assert.equal(party.missing, null);
    assert.equal(party.top, 1);
    assert.deepEqual(party.partners.map((partner) => partner.name), ['Druh']);
    assert.equal((await enter('wspinacz', { tower: 'party', floor: 2 })).data.error.code, 'invalid_floor');
    const entered = await enter('wspinacz', { tower: 'party', floor: 1 });
    assert.equal(entered.status, 200, JSON.stringify(entered.data).slice(0, 300));
    assert.deepEqual(entered.data.report.tower.partners, ['Druh']);
    assert.ok(entered.data.report.fights[0].allies.some((unit) => unit.name === 'Druh'));
    // The same floor 1 as the Wieża Solo's.
    assert.deepEqual(
      entered.data.report.fights[0].enemies.map((enemy) => enemy.monsterId),
      towerFloor(1, content).encounter.members.map((member) => member.monsterId),
    );
    // The floors open by the character's own climb in this tower, whatever
    // the levels in the Drużyna and its class level (1398 A).
    await (await db()).prepare("UPDATE characters SET towers = ? WHERE name = 'Wspinacz'").bind(JSON.stringify({ best: { party: 12 } })).run();
    const climbed = (await as('wspinacz', 'GET', '/api/towers')).data.towers.towers.find((tower) => tower.id === 'party');
    assert.equal(climbed.top, 13);
    assert.equal(climbed.missing, null);
    assert.equal(climbed.next.floor, 13);
    // One grown beyond the class levels' range stays in the party (since
    // 1.12.2026), but climbs no more beside it (towers.js, partyFits).
    await (await db()).prepare("UPDATE characters SET class_level = ? WHERE name = 'Druh'").bind(50 + content.balance.parties.classSpread + 1).run();
    const apart = (await as('wspinacz', 'GET', '/api/towers')).data.towers.towers.find((tower) => tower.id === 'party');
    assert.deepEqual(apart.partners, []);
    assert.match(apart.missing, /co najmniej/);
  });

  test('no climb on an exploration or before its report: the report is made with the character as it is then', async () => {
    assert.equal((await as('wspinacz', 'POST', '/api/hunts', { areaId: 'windfalls-edge', minutes: 5 })).status, 201);
    assert.equal((await enter('wspinacz', { tower: 'solo', floor: 2 })).data.error.code, 'busy');
    await (await db()).prepare('UPDATE activities SET started_at = started_at - 300000, ends_at = ends_at - 300000').run();
    assert.equal((await enter('wspinacz', { tower: 'solo', floor: 2 })).data.error.code, 'claim_first');
    let claimed = await as('wspinacz', 'POST', '/api/hunts/claim');
    if (claimed.data.event) claimed = await as('wspinacz', 'POST', '/api/hunts/claim', { choice: claimed.data.event.options[0].id });
    assert.equal(claimed.status, 200);
    const before = await (await db()).prepare('SELECT hp, hp_at, level FROM characters').first();
    const entered = await enter('wspinacz', { tower: 'solo', floor: 1 });
    assert.equal(entered.status, 200, JSON.stringify(entered.data).slice(0, 300));
    const after = await (await db()).prepare('SELECT hp, hp_at, level FROM characters').first();
    if (after.level === before.level) assert.deepEqual(after, before);
  });

  test('the migration of the endless Wieże (0182, 1394 A) starts every record anew, both towers, their chests and trophies, and raises the version', async () => {
    await player('druga', 'Druga');
    await player('trzecia', 'Trzecia');
    const database = await db();
    const records = {
      Wspinacz: { best: { solo: 375, party: 120 }, chests: { solo: [10, 20], party: [10] }, champions: { solo: [25, 125], party: [25] } },
      Druga: { day: '2026-12-01', used: 15 },
    };
    for (const [name, record] of Object.entries(records)) await database.prepare('UPDATE characters SET towers = ? WHERE name = ?').bind(JSON.stringify(record), name).run();
    const versions = Object.fromEntries((await database.prepare('SELECT name, version FROM characters').all()).results.map((row) => [row.name, row.version]));
    const migration = readFileSync(new URL('../migrations/0182_towers_endless.sql', import.meta.url), 'utf8')
      .replace(/^\s*--.*$/gm, '')
      .split(';')
      .map((statement) => statement.trim())
      .filter(Boolean);
    await database.batch(migration.map((statement) => database.prepare(statement)));
    const rows = Object.fromEntries((await database.prepare('SELECT name, towers, version FROM characters').all()).results.map((row) => [row.name, row]));
    assert.deepEqual(Object.values(rows).map((row) => row.towers), ['{}', '{}', '{}']);
    assert.equal(rows.Wspinacz.version, versions.Wspinacz + 1);
    assert.equal(rows.Druga.version, versions.Druga + 1);
    // One with no record changes not.
    assert.equal(rows.Trzecia.version, versions.Trzecia);
    const solo = (await as('wspinacz', 'GET', '/api/towers')).data.towers.towers.find((tower) => tower.id === 'solo');
    assert.deepEqual([solo.top, solo.best, solo.chests, solo.champions], [1, 0, [], []]);
    // A second run changes nothing.
    await database.batch(migration.map((statement) => database.prepare(statement)));
    assert.equal((await database.prepare("SELECT version FROM characters WHERE name = 'Wspinacz'").first()).version, versions.Wspinacz + 1);
  });
});
