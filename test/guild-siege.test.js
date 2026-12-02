// The Oblężenie Grodu's rules (src/engine/guild-siege.js; data/guilds.json
// siege; 1376–1414): the week's pairs, drawn by lot whatever the guilds'
// strength, each guild attacking once and defending once, the sieges in
// the parts of the week in turn; the turns' clock; an order's strength
// with its machines; the clashes on a section, the strongest with the
// strongest, scouting and a ruse apart, the loser's order at half; what the
// orders do on a section (the ways beating each other, 1391, the attack's
// damage, the menders' patching, the coordination); a turn on the ring
// under attack, the next ring once every section fell, the same inputs the
// same turn; the champions put up or drawn and the Sala Narad's duels; the
// rewards of each ring; and what scouts see.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  autoDistribute,
  championLineup,
  createRng,
  drawChampions,
  generateItem,
  hallDuels,
  hallRing,
  machineBonus,
  machineBuilt,
  orderBase,
  orderStrength,
  pairClashes,
  scoutCount,
  sectionOutcome,
  sectionState,
  siegeChest,
  siegeClock,
  siegePairs,
  siegeRewards,
  siegeTurn,
  siegeTurnEnd,
  siegeWeek,
} from '../src/engine/index.js';
import { content } from './helpers/content.js';

const HOUR = 3600000;
const siege = content.guilds.siege;
// Monday 30 November 2026, a quarter past midnight in Poland.
const MONDAY = Date.UTC(2026, 10, 29, 23, 15);

// A character of `classId` at `level` as it is saved for a fight: its
// class's first form, its skills at 20 and a common item a little below its
// level in each of its class's slots (as the engine's skill preview).
function fighter(name, classId, level) {
  const cls = content.classesById[classId];
  const path = content.skills.find((skill) => skill.classId === classId);
  const evolution = content.evolutions.find((one) => one.classId === classId && !one.from && one.path === path.id) ?? null;
  const skills = evolution ? evolution.skills : content.skills.filter((skill) => skill.classId === classId && !skill.evolution).map((skill) => skill.id);
  const character = { classId, level, classLevel: 90, xp: 0, classXp: 0, points: {}, position: cls.position, appearance: 'male', skin: content.defaultSkin, skills: Object.fromEntries(skills.map((id) => [id, 20])), evolution: evolution?.id ?? null };
  character.points = autoDistribute(character, content);
  const gear = createRng(`siege-test:${name}`);
  const equipped = [cls.weapons[0], cls.offhands[0], ...cls.armor].map((baseId) => generateItem({ baseId, level: Math.max(1, level - 4) }, gear, content));
  return { character, equipped, name };
}

describe("the siege's week and turns", () => {
  test('the parts of the week from Monday and Thursday midnight in Poland, 18 turns each, Sunday free', () => {
    const week = siegeWeek(MONDAY, content);
    assert.equal(week.key, '2026-11-30');
    assert.deepEqual(
      week.phases.map((phase) => [new Date(phase.startsAt).toISOString(), new Date(phase.endsAt).toISOString(), phase.turns]),
      [
        ['2026-11-29T23:00:00.000Z', '2026-12-02T23:00:00.000Z', 18],
        ['2026-12-02T23:00:00.000Z', '2026-12-05T23:00:00.000Z', 18],
      ],
    );
    // The week of the clocks' change in March: the change falls on its
    // Sunday, so its parts keep their 18 turns of 4 hours.
    const spring = siegeWeek(Date.UTC(2026, 2, 25, 12), content);
    assert.ok(spring.phases.every((phase) => phase.turns === 18 && phase.endsAt - phase.startsAt === 72 * HOUR));
  });

  test("the clock: the turn going on, those ended and when it ends", () => {
    const one = { startsAt: Date.UTC(2026, 10, 29, 23), turns: 18 };
    assert.deepEqual(siegeClock(one, one.startsAt - 1, content), { due: 0, number: 0, endsAt: null });
    assert.deepEqual(siegeClock(one, one.startsAt, content), { due: 0, number: 1, endsAt: one.startsAt + 4 * HOUR });
    assert.deepEqual(siegeClock(one, one.startsAt + 9 * HOUR, content), { due: 2, number: 3, endsAt: one.startsAt + 12 * HOUR });
    assert.deepEqual(siegeClock(one, one.startsAt + 72 * HOUR, content), { due: 18, number: 19, endsAt: null });
    assert.deepEqual(siegeClock(one, one.startsAt + 200 * HOUR, content), { due: 18, number: 19, endsAt: null });
    assert.equal(siegeTurnEnd(one, 5, content), one.startsAt + 20 * HOUR);
  });

  test('the pairs: each guild attacks once and defends once, never itself, the sieges in the parts in turn', () => {
    for (const count of [2, 3, 4, 5, 8]) {
      const ids = Array.from({ length: count }, (_, index) => 10 + index * 3);
      const pairs = siegePairs(ids, `seed-${count}`, 2);
      assert.equal(pairs.length, count);
      assert.deepEqual(pairs.map((pair) => pair.attacker).sort(), [...ids].sort());
      assert.deepEqual(pairs.map((pair) => pair.defender).sort(), [...ids].sort());
      assert.ok(pairs.every((pair) => pair.attacker !== pair.defender));
      assert.deepEqual(
        pairs.map((pair) => pair.phase),
        pairs.map((_, index) => index % 2),
      );
      // Against two other guilds where there are three or more.
      if (count >= 3) for (const id of ids) assert.notEqual(pairs.find((pair) => pair.attacker === id).defender, pairs.find((pair) => pair.defender === id).attacker);
      // With an even number, each guild attacks in one part and defends in
      // the other.
      if (count % 2 === 0) for (const id of ids) assert.notEqual(pairs.find((pair) => pair.attacker === id).phase, pairs.find((pair) => pair.defender === id).phase);
      assert.deepEqual(siegePairs(ids, `seed-${count}`, 2), pairs);
    }
    assert.deepEqual(siegePairs([7], 'x', 2), []);
    assert.deepEqual(siegePairs([], 'x', 2), []);
    // Another seed, another order (some of the seeds at least).
    const ids = [1, 2, 3, 4, 5, 6];
    assert.ok(['a', 'b', 'c', 'd'].some((seed) => JSON.stringify(siegePairs(ids, seed, 2)) !== JSON.stringify(siegePairs(ids, 'z', 2))));
  });
});

describe('the orders and the clashes', () => {
  test("an order's strength grows with the level and the side's machines built on its section", () => {
    assert.equal(orderBase(146, content), siege.strength.base + siege.strength.perLevel * 146);
    const ready = new Set(['ram', 'catapult', 'ladders']);
    // The Taran on the Gate strengthens every way, the Drabiny only a
    // storm on the walls, the Katapulta only a volley there.
    assert.equal(machineBonus('attack', 'gate', 'sap', ready, content), 30);
    assert.equal(machineBonus('attack', 'east-wall', 'storm', ready, content), 20);
    assert.equal(machineBonus('attack', 'east-wall', 'volley', ready, content), 25);
    assert.equal(machineBonus('attack', 'east-wall', 'sap', ready, content), 0);
    assert.equal(machineBonus('attack', 'gate', 'sap', new Set(), content), 0);
    // The other side's machines are not this side's.
    assert.equal(machineBonus('defend', 'gate', 'pitch', ready, content), 0);
    assert.equal(orderStrength(146, 'attack', 'gate', 'storm', ready, content), Math.round(orderBase(146, content) * 1.3));
    assert.equal(orderStrength(146, 'attack', 'gate', 'scout', ready, content), 0);
    const ram = siege.machines.attack.find((machine) => machine.id === 'ram');
    assert.equal(machineBuilt(ram, { wood: 3000, 'iron-ore': 1199 }), false);
    assert.equal(machineBuilt(ram, { wood: 3000, 'iron-ore': 1200 }), true);
  });

  test('the clashes pair the strongest with the strongest; scouting and a ruse do not fight', () => {
    const order = (key, way, strength) => ({ key, way, strength });
    const { pairs, alone } = pairClashes(
      [order(1, 'storm', 1300), order(2, 'scout', 9000), order(3, 'sap', 980), order(4, 'volley', 1160)],
      [order(11, 'repair', 1136), order(12, 'man', 1232), order(13, 'feint', 9000)],
      content,
    );
    assert.deepEqual(
      pairs.map((pair) => [pair.attack.key, pair.defend.key]),
      [
        [1, 12],
        [4, 11],
      ],
    );
    assert.deepEqual(
      alone.map((one) => one.key),
      [3],
    );
    // Of two as strong, the lower key first.
    const even = pairClashes([order(9, 'storm', 1000), order(5, 'storm', 1000)], [order(20, 'man', 1000)], content);
    assert.equal(even.pairs[0].attack.key, 5);
    assert.deepEqual(pairClashes([order(1, 'feint', 1000)], [order(12, 'man', 1232)], content), { pairs: [], alone: [order(12, 'man', 1232)] });
  });

  test('what the orders do on a section: the ways beat each other, the attack breaks it, the menders patch it', () => {
    const at = (way, strength = 1000) => ({ way, strength });
    const garrison = 1000;
    const scale = siege.toughness * garrison;
    // Nobody defends: the attack's whole strength takes its durability.
    const free = sectionOutcome({ attack: [at('storm')], defend: [], durability: 100, garrison }, content);
    assert.deepEqual(free, { attack: 1000, defence: 0, outcome: 'damage', change: Math.round((100 * 1000) / scale), durability: 100 - Math.round((100 * 1000) / scale) });
    // A storm breaks through a repair, and smashes into the pitch (1391).
    const intoRepair = sectionOutcome({ attack: [at('storm', 1500)], defend: [at('repair')], durability: 100, garrison }, content);
    const intoPitch = sectionOutcome({ attack: [at('storm', 1500)], defend: [at('pitch')], durability: 100, garrison }, content);
    assert.equal(intoRepair.attack, Math.round(1500 * (1 + siege.edge)));
    assert.equal(intoPitch.attack, Math.round(1500 * (1 - siege.edge)));
    assert.equal(intoRepair.outcome, 'damage');
    assert.equal(intoPitch.outcome, 'held');
    // Each way of attack beats one defence and loses to another.
    for (const way of siege.ways.attack) {
      const beaten = sectionOutcome({ attack: [at(way.id)], defend: [at(way.beats)], durability: 100, garrison }, content);
      const stopped = sectionOutcome({ attack: [at(way.id)], defend: [at(way.stoppedBy)], durability: 100, garrison }, content);
      assert.ok(beaten.attack > stopped.attack, way.id);
    }
    // At no durability left it falls.
    const fall = sectionOutcome({ attack: [at('sap', 9000)], defend: [], durability: 20, garrison }, content);
    assert.deepEqual([fall.outcome, fall.change, fall.durability], ['broken', 20, 0]);
    // A sliver of a surplus still takes a point.
    assert.equal(sectionOutcome({ attack: [at('storm', 1001)], defend: [at('man', 1000)], durability: 100, garrison }, content).change, 1);
    // The defence holds: the menders patch what they had to spare.
    const mended = sectionOutcome({ attack: [], defend: [at('repair', 2000)], durability: 50, garrison }, content);
    assert.deepEqual([mended.outcome, mended.change], ['repair', Math.round((100 * 2000 * siege.mendRate) / scale)]);
    assert.equal(sectionOutcome({ attack: [], defend: [at('repair', 99000)], durability: 90, garrison }, content).durability, 100);
    // Shields alone hold, and patch nothing.
    assert.deepEqual(sectionOutcome({ attack: [at('storm', 500)], defend: [at('man')], durability: 60, garrison }, content).outcome, 'held');
    // Several orders together weigh more than their strengths alone.
    const together = sectionOutcome({ attack: [at('storm'), at('storm'), at('storm')], defend: [], durability: 100, garrison }, content);
    assert.equal(together.attack, Math.round(3000 * (1 + Math.min(siege.together.max, 2 * siege.together.perOrder))));
    assert.equal(sectionState(100), 'whole');
    assert.equal(sectionState(40), 'damaged');
    assert.equal(sectionState(0), 'broken');
  });

  test("a turn: the clashes fought as at the Arena, the loser's order at half, the ring falling once all its sections do", () => {
    const sections = Object.fromEntries(siege.sections.map((section) => [section.id, 100]));
    const fighters = new Map([
      [1, fighter('Ziemowit', 'warrior', 150)],
      [2, fighter('Radogost', 'mage', 150)],
      [11, fighter('Bożydar', 'cleric', 20)],
    ]);
    const order = (key, side, section, way, level) => ({ key, side, section, way, strength: orderStrength(level, side, section, way, new Set(), content) });
    const orders = [order(1, 'attack', 'gate', 'storm', 150), order(2, 'attack', 'gate', 'volley', 150), order(11, 'defend', 'gate', 'man', 20), order(3, 'attack', 'east-wall', 'scout', 150)];
    const turn = { ring: 1, sections, orders, fighters, seed: 'turn-seed', garrison: orderBase(20, content) };
    const result = siegeTurn(turn, content);
    // On the Gate the strongest attacker met the only defender; the other
    // attacker had no pair. The scout fought nothing and the East Wall saw
    // no fighting order.
    assert.deepEqual(
      result.clashes.map((clash) => [clash.section, clash.fights.map((fight) => [fight.attack, fight.defend]), clash.alone.map((one) => one.key)]),
      [['gate', [[result.clashes[0].fights[0].attack, 11]], [result.clashes[0].alone[0].key]]],
    );
    assert.equal(result.clashes[0].fights[0].fight.allies.length, 1);
    assert.deepEqual(
      result.rows.map((row) => row.section),
      ['gate'],
    );
    // A level 150 fighter beats a level 20 one: the defender's shields count
    // at half.
    assert.equal(result.clashes[0].fights[0].result, 'attack');
    const shields = Math.round(orderBase(20, content) * siege.loserShare);
    assert.equal(result.rows[0].defence, shields);
    assert.equal(result.rows[0].outcome, 'broken');
    assert.equal(result.sections.gate, 0);
    // The same turn, the same result.
    assert.deepEqual(siegeTurn(turn, content), result);
    // The last standing sections of the walls fall: the courtyard is next.
    const last = siegeTurn(
      {
        ...turn,
        sections: { ...sections, gate: 0, 'west-wall': 0, 'east-wall': 0, 'north-tower': 5 },
        orders: [order(1, 'attack', 'north-tower', 'sap', 150)],
      },
      content,
    );
    assert.deepEqual([last.fell, last.ring, last.sections['north-tower']], [true, 2, 0]);
    const hold = siegeTurn({ ...turn, orders: [order(11, 'defend', 'gate', 'man', 20)] }, content);
    assert.deepEqual([hold.fell, hold.ring, hold.rows[0].outcome], [false, 1, 'held']);
  });

  test('what scouts see: the fighting orders on the section and three more for each ruse', () => {
    const orders = [
      { section: 'gate', way: 'man' },
      { section: 'gate', way: 'pitch' },
      { section: 'gate', way: 'scout' },
      { section: 'gate', way: 'feint' },
      { section: 'east-wall', way: 'man' },
    ];
    assert.equal(scoutCount(orders, 'defend', 'gate', content), 2 + siege.feint);
    assert.equal(scoutCount(orders, 'defend', 'east-wall', content), 1);
    assert.equal(scoutCount(orders, 'defend', 'west-wall', content), 0);
  });
});

describe('the Sala Narad and the rewards', () => {
  test('the server draws the champions from those who gave an order, from everyone when they are too few', () => {
    const members = Array.from({ length: 12 }, (_, index) => ({ id: index + 1 }));
    const ordered = members.filter((member) => member.id % 2 === 0);
    const drawn = drawChampions(members, ordered, 5, 'siege-hall:7:13');
    assert.equal(drawn.length, 5);
    assert.equal(new Set(drawn).size, 5);
    assert.ok(drawn.every((one) => ordered.includes(one)));
    // The same draw for the same guild and turn; another turn's differs.
    assert.deepEqual(drawChampions(members, ordered, 5, 'siege-hall:7:13'), drawn);
    assert.ok(['14', '15', '16', '17'].some((turn) => drawChampions(members, ordered, 5, `siege-hall:7:${turn}`).some((one, index) => one !== drawn[index])));
    // Four who gave an order are too few: the five come from all twelve.
    const few = drawChampions(members, ordered.slice(0, 4), 5, 'siege-hall:7:13');
    assert.equal(new Set(few).size, 5);
    assert.ok(few.every((one) => members.includes(one)));
    // A guild of three puts up all three.
    assert.deepEqual(new Set(drawChampions(members.slice(0, 3), [], 5, 'x')), new Set(members.slice(0, 3)));
  });

  test("the champions put up stay, those gone are drawn anew, and a guild that put up none has them all drawn", () => {
    const members = [1, 2, 3, 4, 5, 6, 7, 8];
    const put = championLineup({ saved: [8, 3, 5, 1, 2], members, ordered: [], seed: 's' }, content);
    assert.deepEqual(put, { ids: [8, 3, 5, 1, 2], drawn: false });
    // One of them left the guild: its place drawn from the others.
    const short = championLineup({ saved: [8, 3, 99, 1, 2], members, ordered: [4, 6, 7], seed: 's' }, content);
    assert.deepEqual(short.ids.slice(0, 4), [8, 3, 1, 2]);
    assert.ok(!([8, 3, 1, 2].includes(short.ids[4])) && members.includes(short.ids[4]));
    assert.equal(short.drawn, true);
    const none = championLineup({ saved: [], members, ordered: [2, 4, 6, 7, 8], seed: 's' }, content);
    assert.deepEqual([...none.ids].sort(), [2, 4, 6, 7, 8]);
    assert.equal(none.drawn, true);
    // A guild of two puts up both.
    assert.equal(championLineup({ saved: [], members: [3, 4], ordered: [], seed: 's' }, content).ids.length, 2);
  });

  test('the duels: as many as the smaller lineup, the attackers take the Sala with more won, a tie leaves it held', () => {
    const strong = [fighter('A1', 'warrior', 150), fighter('A2', 'mage', 150), fighter('A3', 'archer', 150)];
    const weak = [fighter('D1', 'cleric', 10), fighter('D2', 'shadow', 10)];
    const duels = hallDuels({ attack: strong, defend: weak, seed: 'hall' }, content);
    assert.equal(duels.duels.length, 2);
    assert.deepEqual([duels.attack, duels.defend, duels.taken], [2, 0, true]);
    const held = hallDuels({ attack: weak, defend: strong, seed: 'hall' }, content);
    assert.deepEqual([held.attack, held.defend, held.taken], [0, 2, false]);
    // One duel each: a tie, and the defenders hold the Sala.
    const tie = hallDuels({ attack: [strong[0], weak[0]], defend: [weak[1], strong[1]], seed: 'hall' }, content);
    assert.deepEqual([tie.attack, tie.defend, tie.taken], [1, 1, false]);
    assert.equal(hallRing(content), siege.rings.length);
  });

  test("each ring's Sława and chests go to the guild that took it or held it", () => {
    const [walls, yard, hall] = siege.rewards.fame;
    assert.deepEqual(siegeRewards(0, content), { attack: { rings: 0, fame: 0, chests: 0 }, defend: { rings: 3, fame: walls + yard + hall, chests: 3 } });
    assert.deepEqual(siegeRewards(1, content), { attack: { rings: 1, fame: walls, chests: 1 }, defend: { rings: 2, fame: yard + hall, chests: 2 } });
    assert.deepEqual(siegeRewards(3, content), { attack: { rings: 3, fame: walls + yard + hall, chests: 3 }, defend: { rings: 0, fame: 0, chests: 0 } });
    const { gold, systemPoints } = siege.rewards.chest;
    assert.deepEqual(siegeChest(150, 2, content), { gold: 2 * Math.round(gold.base + gold.perLevel * 150), systemPoints: 2 * systemPoints });
    assert.deepEqual(siegeChest(150, 0, content), { gold: 0, systemPoints: 0 });
  });
});
