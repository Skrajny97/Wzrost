// „Zagrożenie” tells the chance an exploration really ends in a faint, with
// companions too (19.11.2026). Its sample fights alone start the companions
// at full HP each time, while on the way their HP goes from fight to fight
// and some of them fall, after which the creatures turn on the character: a
// realistic player of level 100 with two companions was shown 1.8% where
// about one 4-hour exploration in five ended in a faint. So a build with
// companions also goes on explorations of 1, 2 and 4 hours, fight after
// fight as simulateHunt fights them (threatSamples' `trips`), and each
// length takes their share fainted within its number of fights, weighed to
// its odds of each kind of encounter (the elite and the champion avoided or
// sought too), moved by the sample fights' recursion for its rest and HP.
// Since 1429 B (2.12.2026) a character alone too, as its mana goes on from
// fight to fight while the sample fights start with full mana.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { THREAT_LEVELS, THREAT_TRIPS, THREAT_TRIP_MINUTES, explorationPace, faintChances, playerCombatant, simulateHunt, threatLevel, threatSamples } from '../src/engine/index.js';
import { companionsOf, newestArea, playerOf, roadKit, withArea } from '../tools/difficulty-sim.mjs';
import { typicalCharacter } from '../tools/simulate.mjs';
import { content } from './helpers/content.js';

const near = (actual, expected, within) => assert.ok(Math.abs(actual - expected) <= within, `${actual} vs ${expected} (±${within})`);

// A realistic player of tools/difficulty-sim.mjs in the newest place of its
// level: its gear set and companions by `build`, the healing potions it
// takes on a 4-hour exploration, also by id. Its companions with the gear
// they come with from the Karczma (a common weapon and body armour): since
// 1287 B (1.12.2026) companions with the player's hand-me-downs in all nine
// slots hardly ever let an exploration end in a faint (at 300 about 1% on 4
// hours), so they would leave the estimate nothing to measure; with the
// Karczma's gear about 2% at 100 and 19% at 300 still do.
function realistic(classId, level, build) {
  const area = newestArea(level, content);
  const local = withArea(area, content);
  const one = playerOf('realistic', classId, level, local, build % 8);
  const companions = companionsOf({ ...one.plan, companionGear: 'starting', companionUpgrade: 0 }, level, build, local);
  const kit = roadKit(one.plan, area, 240, local);
  const [id] = Object.keys(kit.potions);
  const healing = { count: kit.potions[id], amount: local.potionsById[id].effect.heal, below: kit.healBelow, potions: kit.potions };
  const maxHp = playerCombatant({ character: one.character, equipped: one.equipped, name: 'Próba', area }, local).maxHp;
  return { area, local, character: one.character, equipped: one.equipped, companions, kit, healing, maxHp };
}

// The share of `count` explorations of `minutes` of that very build that
// end in a faint, as the game runs them.
function simulated({ area, local, character, equipped, companions, kit, maxHp }, minutes, count, tag) {
  let faints = 0;
  for (let i = 0; i < count; i++) {
    const hunt = simulateHunt({ character, equipped, hp: maxHp, name: 'Próba', areaId: area.id, minutes, seed: `zagrożenie:${tag}:${minutes}:${i}`, companions, potions: kit.potions, healBelow: kit.healBelow }, local);
    if (hunt.result === 'fainted') faints += 1;
  }
  return faints / count;
}

describe('the estimate\'s explorations, with companions and alone', () => {
  // A Cień of level 300: since the weaker creatures (24.11.2026, halfway
  // back since 25.11.2026) a realistic player of level 100 with companions
  // hardly ever faints in the newest place, so little there would move the
  // estimate.
  const one = realistic('shadow', 300, 0);
  const samples = threatSamples({ character: one.character, equipped: one.equipped, areaId: one.area.id, companions: one.companions, healing: one.healing }, one.local);

  test('every build goes on them, alone too (1429 B): THREAT_TRIPS of each length of THREAT_TRIP_MINUTES, the share fainted growing with the fights', () => {
    const alone = threatSamples({ character: one.character, equipped: one.equipped, areaId: one.area.id, healing: one.healing }, one.local);
    for (const trips of [samples.trips, alone.trips]) {
      assert.deepEqual(
        trips.map((trip) => trip.minutes),
        THREAT_TRIP_MINUTES,
      );
      for (const trip of trips) {
        assert.equal(trip.count, THREAT_TRIPS);
        assert.equal(trip.by.length, explorationPace(trip.minutes, content, one.character.level).fights + 1);
        assert.equal(trip.by[0], 0);
        for (let fights = 1; fights < trip.by.length; fights++) assert.ok(trip.by[fights] >= trip.by[fights - 1]);
      }
    }
    // The same build, the same explorations.
    assert.deepEqual(threatSamples({ character: one.character, equipped: one.equipped, areaId: one.area.id, companions: one.companions, healing: one.healing }, one.local).trips, samples.trips);
  });

  test('each of their lengths from full HP is their share itself; less HP, the elite avoided or sought move it', () => {
    const chances = (input) => faintChances({ character: one.character, equipped: one.equipped, hp: one.maxHp, areaId: one.area.id, healing: one.healing, ...input }, one.local, samples);
    const longest = content.balance.hunt.maxMinutes;
    for (const trip of samples.trips) near(chances({})[trip.minutes], trip.by.at(-1), 1e-9);
    // Less HP at the start moves it where nothing makes up for it: the
    // potions left out of the estimate, since this build's Duże mikstury
    // (50% each) heal more than any of its sample fights costs, so with them
    // a quarter of the HP is as good as full (with the creatures halfway,
    // 25.11.2026, and without the weaker creatures alike; from 24.11 a
    // quarter moved it by less than a point). Without them: 24% → 29%.
    assert.ok(chances({ hp: one.maxHp * 0.25, healing: null })[longest] > chances({ healing: null })[longest]);
    // Avoided, only the explorations that met no elite nor champion count
    // (each weighed by how much likelier its other fights are so).
    const went = samples.trips.at(-1);
    const without = went.paths.map((path, index) => [path, went.faints[index]]).filter(([path]) => !/[ce]/.test(path));
    assert.ok(without.length > 0 && without.length < went.paths.length);
    near(chances({ avoidRare: true })[longest], without.filter(([, faint]) => faint).length / without.length, 0.05);
    assert.ok(chances({ seekRare: true })[longest] >= chances({ avoidRare: true })[longest]);
    // A short exploration less often than a long one.
    assert.ok(chances({})[60] < chances({})[longest]);
  });

  test('alone too, each of their lengths from full HP is their share itself (1429 B; before, the sample fights\' recursion alone)', () => {
    const alone = threatSamples({ character: one.character, equipped: one.equipped, areaId: one.area.id, healing: one.healing }, one.local);
    const chances = faintChances({ character: one.character, equipped: one.equipped, hp: one.maxHp, areaId: one.area.id, healing: one.healing }, one.local, alone);
    for (const trip of alone.trips) near(chances[trip.minutes], trip.by.at(-1), 1e-9);
  });
});

describe('the estimate against explorations as the game runs them', () => {
  // Realistic players of three levels with two companions each, two builds
  // of every class: the estimate for 1 and 4 hours within a few points of
  // the share of 120 explorations of each build that end in a faint. Before
  // 19.11.2026 the recursion alone showed a fraction of it. 120, not 60,
  // since the side stats (1218): at level 100 the first 60 of each build
  // came to 31.2% fainted against the estimate's 36.8%, while 240 of them
  // come to 33.6%. Since the weaker creatures (24.11.2026) hardly any of
  // them faints at levels 50 and 100: none from 24.11, about 1.5% on 4 hours
  // since they stand halfway (25.11.2026), the estimate as much and the
  // recursion alone none. At 300 about 8.4% on 4 hours since the forms'
  // changes of 1271 B (9.3% from 25.11, 6.6% from 24.11), where the
  // recursion alone shows 7.5% (6.4%, 3.7%): still less, if by less than a
  // quarter now.
  for (const level of [50, 100, 300]) {
    test(`level ${level}: 1 and 4 hours`, () => {
      const rows = { 60: { estimate: 0, real: 0, before: 0 }, 240: { estimate: 0, real: 0, before: 0 } };
      let builds = 0;
      for (const cls of content.classes) {
        for (const build of [0, 1]) {
          const one = realistic(cls.id, level, build);
          const samples = threatSamples({ character: one.character, equipped: one.equipped, areaId: one.area.id, companions: one.companions, healing: one.healing }, one.local);
          const input = { character: one.character, equipped: one.equipped, hp: one.maxHp, areaId: one.area.id, healing: one.healing };
          const chances = faintChances(input, one.local, samples);
          const before = faintChances(input, one.local, { ...samples, trips: null });
          for (const minutes of [60, 240]) {
            rows[minutes].estimate += chances[minutes];
            rows[minutes].before += before[minutes];
            rows[minutes].real += simulated(one, minutes, 120, `${cls.id}:${level}:${build}`);
          }
          builds += 1;
        }
      }
      for (const minutes of [60, 240]) {
        const { estimate, real, before } = Object.fromEntries(Object.entries(rows[minutes]).map(([key, sum]) => [key, sum / builds]));
        near(estimate, real, minutes === 60 ? 0.03 : 0.05);
        if (minutes === 240 && level === 300) assert.ok(real >= 0.05 && before < real * 0.95, `before: ${before}, real: ${real}`);
      }
    });
  }

  // Alone (1429 B, 2.12.2026): the typical character of tools/simulate.mjs
  // of every class, at levels 16 to 28 in the newest place of its level and
  // at 20 and 24 in the next one, against 150 explorations each. The sample
  // fights alone start each fight with full mana, where on the way the mana
  // goes on from fight to fight (1220 B), so they showed 26% for 4 hours
  // where 35% of these fainted (a Wojownik of level 24: 2%, where 15% of 400
  // did); with the explorations 34% (the Wojownik 18%).
  test('alone, levels 16 to 28: 1 and 4 hours, never two levels off', () => {
    const level = (chance) => THREAT_LEVELS.indexOf(threatLevel(chance));
    const rows = { 60: { estimate: 0, real: 0, before: 0 }, 240: { estimate: 0, real: 0, before: 0 } };
    let cases = 0;
    for (const [characterLevel, offset] of [[16, 0], [20, 0], [24, 0], [28, 0], [20, 1], [24, 1]]) {
      const area = newestArea(characterLevel, content, offset);
      const local = withArea(area, content);
      for (const cls of content.classes) {
        const { character, equipped } = typicalCharacter(cls.id, characterLevel, content);
        const maxHp = playerCombatant({ character, equipped, name: 'Próba', area }, local).maxHp;
        const input = { character, equipped, hp: maxHp, areaId: area.id };
        const samples = threatSamples({ character, equipped, areaId: area.id }, local);
        const chances = faintChances(input, local, samples);
        const before = faintChances(input, local, { ...samples, trips: null });
        for (const minutes of [60, 240]) {
          // 150 explorations measure the real share within a few points, and
          // the estimate's 100 sample trips too, so near the edges of a level
          // the two may land two levels apart by chance: a Kleryk of level 16
          // on 4 hours since 0.7.23 (1686 A) has the estimate 15%, its 150
          // explorations 4.7% and 1500 of them 9.8%. A share two levels off
          // is measured again on 1500 explorations, the first 150 among them,
          // before it counts.
          const explore = (count) => {
            let faints = 0;
            for (let i = 0; i < count; i++) {
              const hunt = simulateHunt({ ...input, name: 'Próba', minutes, seed: `w pojedynkę:${cls.id}:${characterLevel}:${offset}:${minutes}:${i}` }, local);
              if (hunt.result === 'fainted') faints += 1;
            }
            return faints / count;
          };
          let real = explore(150);
          if (Math.abs(level(chances[minutes]) - level(real)) > 1) real = explore(1500);
          assert.ok(Math.abs(level(chances[minutes]) - level(real)) <= 1, `${cls.id}, level ${characterLevel} in ${area.id}, ${minutes} min: ${chances[minutes]} against ${real}`);
          rows[minutes].estimate += chances[minutes];
          rows[minutes].real += real;
          rows[minutes].before += before[minutes];
        }
        cases += 1;
      }
    }
    for (const minutes of [60, 240]) {
      const { estimate, real, before } = Object.fromEntries(Object.entries(rows[minutes]).map(([key, sum]) => [key, sum / cases]));
      near(estimate, real, 0.03);
      if (minutes === 240) assert.ok(before < real - 0.05, `before: ${before}, real: ${real}`);
    }
  });
});
