// The Mapa za Bramą's engine (src/engine/guild-map.js, data/guilds.json
// `map`): the bands of class levels, a week's map for guilds of every size
// and for a start on each day, how its roads open, the votes, who fills the
// empty seats, a trip's fights, the strength measured on the band itself,
// and the chests.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  bandOf,
  createRng,
  deedOf,
  fillFive,
  fiveLevel,
  fiveTrip,
  greatShare,
  guildMap,
  heartReached,
  heartWeaker,
  mapBands,
  mapChest,
  mapChestPlan,
  mapVote,
  measuredStrength,
  placeStates,
  trialFives,
} from '../src/engine/index.js';
import { playerOf } from '../tools/difficulty-sim.mjs';
import { guildOf, weekOf } from '../tools/guild-map-sim.mjs';
import { KINDS } from '../tools/guild-gate-sim.mjs';
import { content } from './helpers/content.js';

const rules = content.guilds.map;
const GUARD = { areaId: 'black-tarn', monsterId: 'mamuna' };
const fighter = (classId, level, name = 'Wit') => ({ name, ...playerOf('realistic', classId, level, content) });
const five = (level) => ['warrior', 'archer', 'mage', 'cleric', 'shadow'].map((classId) => fighter(classId, level));
// The class levels of a guild of `size` from 15 to 250.
const levelsOf = (size) => Array.from({ length: size }, (_, index) => Math.round(15 + (235 * index) / Math.max(1, size - 1)));

describe('the bands of class levels', () => {
  test('hold every member once, from the lowest up, at most 50 levels apart, 75 above the hundredth', () => {
    for (const size of [1, 2, 5, 12, 30, 50]) {
      const levels = levelsOf(size);
      const bands = mapBands(levels, content);
      assert.equal(bands.reduce((sum, band) => sum + band.size, 0), size);
      bands.forEach((band, index) => {
        assert.ok(band.to - band.from <= (band.from > 100 ? 75 : 50), JSON.stringify(band));
        if (index > 0) assert.ok(band.from >= bands[index - 1].to);
      });
    }
  });

  test('a small guild near one level is one band, and nobody is alone where it can be helped', () => {
    assert.deepEqual(mapBands([88, 97], content), [{ from: 88, to: 97, size: 2 }]);
    // 60 goes with the higher three, or with the lower three.
    assert.deepEqual(mapBands([20, 30, 60, 90, 100, 105], content).map((band) => band.size), [3, 3]);
  });

  test('a member that grew past its band, or came later, sits in the nearest', () => {
    const bands = [{ from: 20, to: 60 }, { from: 90, to: 140 }];
    assert.deepEqual([10, 20, 61, 75, 76, 140, 300].map((level) => bandOf(level, bands)), [0, 0, 0, 0, 1, 1, 1]);
  });
});

describe('the map of a week', () => {
  const mapOf = (size, days, seed = 'a', more = {}) => guildMap({ seed: `${seed}:${size}:${days}`, bands: mapBands(levelsOf(size), content), days, level: 200, ...more }, content);

  test('gives every band a place on its first day, for each size and each day of the start', () => {
    for (const size of [1, 2, 5, 12, 30, 50]) {
      for (const days of [0, 1, 2, 3, 4, 5, 6]) {
        const bands = mapBands(levelsOf(size), content);
        const map = mapOf(size, days);
        const first = map.places.filter((place) => place.after === null);
        assert.deepEqual([...new Set(first.map((place) => place.band))].sort(), bands.map((_, band) => band), `${size} members, ${days} days`);
        assert.ok(map.places.length <= rules.size.most);
        assert.equal(map.places.length % map.roads, 0);
        // The Serce has a door for each band, and none on a Sunday alone.
        assert.deepEqual(map.doors.map((door) => door.band), days === 0 ? [] : bands.map((_, band) => band));
        if (days <= 1) assert.equal(map.places.length, map.roads);
      }
    }
  });

  test('has three places for a guild of two and twelve for one of thirty', () => {
    const pair = guildMap({ seed: 1, bands: mapBands([88, 97], content), days: 6, level: 90 }, content);
    assert.equal(pair.places.length, 3);
    assert.equal(mapOf(30, 6).places.length, 12);
  });

  test('gives many members of one band more roads, none longer than four places', () => {
    for (const size of [2, 6, 12, 20, 35, 50]) {
      const map = guildMap({ seed: size, bands: [{ from: 80, to: 110, size }], days: 6, level: 100 }, content);
      assert.ok(Math.max(...map.places.map((place) => place.row)) < rules.size.tall, `${size}`);
      assert.equal(map.places.filter((place) => place.after === null).length, map.roads);
      assert.ok(map.places.length <= rules.size.most);
    }
  });

  test('takes turns with the bands along each road, so the strong need the weaker ones', () => {
    const map = mapOf(30, 6);
    for (const place of map.places) {
      if (place.after === null) continue;
      const before = map.places.find((one) => one.id === place.after);
      assert.equal(before.road, place.road);
      assert.equal(before.row, place.row - 1);
      assert.notEqual(before.band, place.band);
    }
  });

  test('is the same for the same seed, and in another land than the week before', () => {
    assert.deepEqual(mapOf(12, 6), mapOf(12, 6));
    const { landId } = mapOf(12, 6);
    for (let week = 0; week < 20; week++) assert.notEqual(mapOf(12, 6, week, { avoid: landId }).landId, landId);
  });

  test('has a place that weakens the Serce, creatures of its land, and no guard twice before all were', () => {
    const helping = new Set(rules.kinds.filter((kind) => kind.effect === 'heart').map((kind) => kind.id));
    for (let week = 0; week < 40; week++) {
      const map = guildMap({ seed: week, bands: mapBands([88, 97], content), days: week % 7, level: 90 }, content);
      assert.ok(map.places.some((place) => helping.has(place.kind)), `week ${week}`);
      assert.equal(new Set(map.places.map((place) => place.monsterId)).size, map.places.length);
      for (const place of map.places) assert.equal(content.areasById[place.areaId].regionId, map.landId);
    }
  });
});

describe('the roads', () => {
  const place = (id, after, kind = 'bridge') => ({ id, after, kind, band: 0, row: after === null ? 0 : 1, road: 0, ...GUARD });
  const map = { landId: 'windfalls', days: 6, roads: 1, places: [place(1, null), place(2, 1, 'chapel'), place(3, 2)], doors: [{ band: 0, ...GUARD }] };

  test('open by the guild\'s deed alone, and show the next place', () => {
    assert.deepEqual(placeStates(map, {}, content), { 1: 'open', 2: 'near', 3: 'fog' });
    assert.deepEqual(placeStates(map, { 1: { chest: true } }, content), { 1: 'taken', 2: 'near', 3: 'fog' });
    assert.deepEqual(placeStates(map, { 1: { guild: true } }, content), { 1: 'taken', 2: 'open', 3: 'near' });
    assert.deepEqual(placeStates(map, { 1: { guild: true, chest: true }, 2: { guild: true } }, content), { 1: 'done', 2: 'taken', 3: 'open' });
  });

  test('the fire of a watchtower shows the whole map', () => {
    const lit = { ...map, places: [place(1, null, 'watchtower'), place(2, 1), place(3, 2), place(4, 3)] };
    assert.deepEqual(placeStates(lit, { 1: { guild: true } }, content), { 1: 'taken', 2: 'open', 3: 'near', 4: 'near' });
  });

  test('lead to the Serce by the last place of one, and some deeds weaken its guards', () => {
    assert.equal(Boolean(heartReached(map, { 1: { guild: true }, 2: { guild: true } })), false);
    assert.equal(Boolean(heartReached(map, { 1: { guild: true }, 2: { guild: true }, 3: { guild: true } })), true);
    assert.equal(heartWeaker(map, { 1: { guild: true } }, content), 0);
    assert.equal(heartWeaker(map, { 2: { guild: true } }, content), rules.heart.weaker);
  });

  test('a five does what most of it chose, the guild\'s deed when even, and what is left when that is done', () => {
    assert.equal(mapVote(['chest', 'chest', 'guild']), 'chest');
    assert.equal(mapVote(['chest', 'guild']), 'guild');
    assert.equal(mapVote([]), 'guild');
    assert.equal(mapVote([null, 'chest', undefined]), 'chest');
    assert.equal(deedOf('chest', {}), 'chest');
    assert.equal(deedOf('chest', { chest: true }), 'guild');
    assert.equal(deedOf('guild', { guild: true }), 'chest');
    assert.equal(deedOf('guild', { guild: true, chest: true }), null);
  });
});

describe('a five', () => {
  test('takes copies of those without a seat first, then the companions of those who sat, one of each in turn', () => {
    const seated = [{ id: 1, companions: ['a', 'b'] }, { id: 2, companions: ['c'] }];
    const both = fillFive({ seated, others: [{ id: 3, rests: false }, { id: 4, rests: true }], seed: 1 }, content);
    assert.deepEqual(both.echoes.map((one) => one.id), [4, 3]);
    assert.deepEqual(both.companions.map((one) => one.companion), ['a']);
    assert.deepEqual(fillFive({ seated, others: [], seed: 1 }, content).companions.map((one) => one.companion), ['a', 'c', 'b']);
    const full = [1, 2, 3, 4, 5].map((id) => ({ id, companions: ['x'] }));
    assert.deepEqual(fillFive({ seated: full, others: [{ id: 6, rests: true }], seed: 1 }, content), { seated: full, echoes: [], companions: [] });
  });

  test('meets creatures of its own average level, at most three at once, the guard last and alone', () => {
    const fighters = five(110);
    const trip = fiveTrip({ fighters, guard: GUARD, strength: 0.1, seed: 1, record: true }, content);
    assert.equal(fiveLevel(fighters), 110);
    assert.equal(trip.won, true);
    assert.deepEqual(trip.fights.map((fight) => fight.enemies.length), [3, 3, 1]);
    assert.ok(trip.fights.every((fight) => fight.enemies.every((enemy) => enemy.level === 110) && fight.allies.length === 5 && fight.events.length > 0));
    assert.equal(trip.fights.at(-1).enemies[0].monsterId, 'mamuna');
    assert.deepEqual(fiveTrip({ fighters, guard: GUARD, strength: 0.1, seed: 1, record: true }, content), trip);
  });

  test('goes home from the first fight it loses', () => {
    const trip = fiveTrip({ fighters: five(60), guard: GUARD, strength: 5000, seed: 1 }, content);
    assert.equal(trip.won, false);
    assert.equal(trip.fights.length, 1);
  });

  test('of one person and two companions is a five of three fighters with fewer creatures', () => {
    const one = fighter('mage', 110);
    const companion = { id: 'c1', name: 'Bogna', appearance: 'female', classId: 'warrior', level: 110, traits: [], skills: [], profession: 'gathering', story: 0, gear: [], relation: 0 };
    const trip = fiveTrip({ fighters: [one, ...[1, 2].map((id) => ({ kind: 'companion', character: one.character, companion: { ...companion, id: `c${id}` } }))], guard: GUARD, strength: 0.05, seed: 1, record: true }, content);
    assert.deepEqual(trip.fights[0].allies.map((ally) => ally.name), ['Wit', 'Bogna', 'Bogna']);
    assert.equal(trip.fights[0].enemies.length, rules.groups[2]);
  });
});

describe('the strength of a place', () => {
  test('is what about the aimed share of the band\'s fives beats, for five people and for two', () => {
    const won = [];
    for (const members of [five(110), five(60).slice(0, 2)]) {
      const fives = trialFives({ members, seed: 't' }, content).map(({ seated, echoes }) => [...seated, ...echoes]);
      assert.ok(fives.every((some) => some.length === members.length));
      const strength = measuredStrength({ fives, guard: GUARD, aim: 0.8, seed: 't' }, content);
      let wins = 0;
      for (let trip = 0; trip < 120; trip++) wins += fiveTrip({ fighters: fives[trip % fives.length], guard: GUARD, strength, seed: `new:${trip}` }, content).won;
      won.push(wins / 120);
    }
    for (const share of won) assert.ok(share > 0.65 && share < 0.93, won.join(', '));
  });

  test('never falls below half of the weeks before, and holds with nobody to try it', () => {
    const naked = five(110).map((one) => ({ ...one, equipped: [] }));
    const guard = GUARD;
    const bare = measuredStrength({ fives: [naked], guard, aim: 0.8, seed: 1 }, content);
    assert.equal(measuredStrength({ fives: [naked], guard, aim: 0.8, seed: 1, before: [bare * 50] }, content), bare * 25);
    assert.equal(measuredStrength({ fives: [], guard, aim: 0.8, seed: 1, before: [6, 8] }, content), 7);
    assert.equal(measuredStrength({ fives: [], guard, aim: 0.8, seed: 1 }, content), 1);
  });

  // The coordinator's condition, 23.12.2026: a guild of two must be able to
  // win. tools/guild-map-sim.mjs says how often over many weeks.
  test('lets a guild of two take the Serce of its small map', () => {
    let taken = 0;
    for (let week = 0; week < 6; week++) {
      const members = guildOf(2, KINDS.aktywna, createRng(`pair:${week}`), content);
      const played = weekOf({ members, key: `pair:${week}`, seed: `pair:${week}` }, content);
      if (played.doors === 1) taken += 1;
    }
    assert.ok(taken >= 3, `${taken} of 6 weeks`);
  });
});

describe('the chests', () => {
  test('the great one counts the doors that fell and the days the map had', () => {
    assert.equal(greatShare({ doors: 4, fallen: 4, days: 6 }), 1);
    assert.equal(greatShare({ doors: 4, fallen: 3, days: 6 }), 0.75);
    assert.equal(greatShare({ doors: 2, fallen: 1, days: 3 }), 0.25);
    assert.equal(greatShare({ doors: 1, fallen: 0, days: 6 }), 0);
    assert.equal(greatShare({ doors: 0, fallen: 0, days: 0 }), 0);
    const whole = mapChestPlan({ level: 100, classLevel: 80, share: 1 }, content);
    assert.equal(whole.itemChance, 1);
    assert.deepEqual(mapChestPlan({ level: 100, classLevel: 80, share: 0.5 }, content), { gold: whole.gold / 2, pieces: 0, fine: whole.fine / 2, itemChance: 0.5 });
  });

  test('hold the gold, the pieces and an item of the character\'s class, epic or rarer, the same for the same seed', () => {
    const own = { level: 110, classId: 'mage', classLevel: 125, areaId: 'black-tarn' };
    let items = 0;
    for (let seed = 0; seed < 300; seed++) {
      const chest = mapChest({ ...own, seed }, content);
      assert.equal(Object.values(chest.materials).reduce((sum, count) => sum + count, 0), rules.chest.pieces);
      if (chest.item) items += 1;
      if (chest.item) assert.ok(['epic', 'legendary', 'mythic', 'divine'].includes(chest.item.rarity), chest.item.rarity);
    }
    assert.ok(items / 300 > 0.06 && items / 300 < 0.18, `${items}`);
    const great = mapChest({ ...own, seed: 'x', share: 1 }, content);
    assert.ok(great.item);
    assert.deepEqual(mapChest({ ...own, seed: 'x', share: 1 }, content), great);
  });

  test('the great one has better odds than a place\'s, and both better than the bosses\' of the days, at every level', () => {
    const top = (steps, level) => {
      const { rarities } = steps.findLast((step) => step.fromLevel <= level);
      return (rarities.legendary ?? 0) + (rarities.mythic ?? 0) + (rarities.divine ?? 0);
    };
    for (const level of [1, 60, 100, 150, 200, 250, 300, 400]) {
      assert.ok(top(rules.great.items, level) > top(rules.chest.items, level));
      assert.ok(top(rules.chest.items, level) > top(content.guilds.gate.items.day, level), `level ${level}`);
    }
  });
});
