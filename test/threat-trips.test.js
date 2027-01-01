// „Zagrożenie” tells the chance of a defeat on an exploration that meets the
// place's elite or its champion, whichever is stronger for the character
// (the author, 22.12.2026: „Po prostu powinno liczyć zawsze jakbyś spotkał
// elitę lub czempiona (silniejszego)”); with them avoided, on one without
// them (the author: „liczy tak jak do tej pory”). It is counted on sample
// explorations fought as simulateHunt fights them, companions and all: from
// the HP the character has, each fight from what the one before left
// (src/engine/threat.js). Before 19.11.2026 it came from single fights from
// full HP, and until 22.12.2026 it was the average over all explorations,
// most of which meet neither: a player whom every champion beat saw „poniżej
// 1%”. Nor did it know of a wanted poster in hand (wanted.js).

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { QUICK_TRIPS, THREAT_LEVELS, THREAT_TRIPS, explorationPace, faintChances, lengthsTo, longestHunt, partySamples, playerCombatant, simulateHunt, threatKey, threatLevel, threatParty, threatSamples, tripLengths } from '../src/engine/index.js';
import { companionsOf, newestArea, playerOf, roadKit, withArea } from '../tools/difficulty-sim.mjs';
import { typicalCharacter } from '../tools/simulate.mjs';
import { content } from './helpers/content.js';

const near = (actual, expected, within, what = '') => assert.ok(Math.abs(actual - expected) <= within, `${what} ${actual} vs ${expected} (±${within})`);
const rank = (chance) => THREAT_LEVELS.indexOf(threatLevel(chance));

// A player of tools/difficulty-sim.mjs in the newest place of its level: its
// gear set and companions by `build`, the healing potions it takes on a
// 4-hour exploration, also by id. Its companions with the gear they come
// with from the Karczma (a common weapon and body armour): since 1287 B
// (1.12.2026) companions with the player's hand-me-downs in all nine slots
// hardly ever let an exploration end in a defeat, so they would leave the
// estimate nothing to measure.
function realistic(classId, level, build, { alone = false, model = 'realistic' } = {}) {
  const area = newestArea(level, content);
  const local = withArea(area, content);
  const one = playerOf(model, classId, level, local, build % 8);
  const companions = alone ? [] : companionsOf({ ...one.plan, companionGear: 'starting', companionUpgrade: 0 }, level, build, local);
  const kit = roadKit(one.plan, area, 240, local);
  const [id] = Object.keys(kit.potions);
  const healing = { count: kit.potions[id], amount: local.potionsById[id].effect.heal, below: kit.healBelow, potions: kit.potions };
  const maxHp = playerCombatant({ character: one.character, equipped: one.equipped, name: 'Próba', area }, local).maxHp;
  return { area, local, character: one.character, equipped: one.equipped, companions, kit, healing, maxHp };
}
const inputOf = (one, extra = {}) => ({ character: one.character, equipped: one.equipped, areaId: one.area.id, companions: one.companions, healing: one.healing, hard: one.hard ?? false, ...extra });
// The place's wanted poster in hand (wanted.js).
function posterFor(area) {
  const variant = content.settlement.wanted.variants.find((one) => one.area === area.id);
  return { id: 'próba', kind: 'creature', areaId: area.id, monsterId: variant.monster, name: variant.name, level: area.maxLevel + 1 };
}
const lostOf = (trips) => trips.filter((trip) => trip.faint).length / trips.length;

describe('the estimate\'s explorations', () => {
  // Players, 24.12.2026: „przelicznik skuteczność wyprawy tak długo szacuje
  // procenty”. An easy place took the most fights of all.
  test('where the first of them leave no doubt the rest are not gone on, and the chances stay the same', () => {
    let quick = 0;
    for (const [classId, level] of [['warrior', 60], ['mage', 209], ['cleric', 130]]) {
      const one = realistic(classId, level, 0);
      const easy = content.regions.flatMap((region) => region.areas).filter((area) => area.maxLevel < level - 10).at(-1);
      for (const area of [easy, one.area]) {
        const ask = inputOf(one, { areaId: area.id });
        const [fast, whole] = [threatSamples(ask, one.local), threatSamples({ ...ask, whole: true }, one.local)];
        for (const [at, went] of fast.trips.entries()) {
          for (const kind of ['avoiding', 'meeting']) {
            const all = whole.trips[at][kind];
            assert.equal(all.length, THREAT_TRIPS);
            assert.ok([QUICK_TRIPS, THREAT_TRIPS].includes(went[kind].length), `${area.id}: ${went[kind].length}`);
            assert.deepEqual(went[kind], all.slice(0, went[kind].length), `${area.id}, ${went.minutes} min: the same explorations, only fewer`);
            // Fewer only of those that all come home.
            if (went[kind].length === QUICK_TRIPS) assert.ok(went[kind].every((trip) => !trip.faint && trip.path.length === went.fights));
            quick += went[kind].length === QUICK_TRIPS ? 1 : 0;
          }
        }
        for (const choice of [{}, { avoidRare: true }, { seekRare: true }]) {
          const [shown, exact] = [fast, whole].map((samples) => faintChances({ ...ask, ...choice }, one.local, samples));
          for (const minutes of Object.keys(exact)) near(shown[minutes], exact[minutes], 0.015, `${classId} ${level}, ${area.id}, ${minutes} min`);
        }
      }
    }
    assert.ok(quick >= 12, `fewer explorations in ${quick} of the lengths`);
  });

  // A Cień with companions, who loses some of them; with gear a rarity lower since
  // the statistics of 22.12.2026, as the realistic one loses none; since
  // 24.12.2026 (0.8.69) that one loses none on a plain exploration either, so on a
  // Trudna one, the first of its builds that loses some of those that meet the
  // elite or the champion. Of level 180 since the creatures of the smooth curve
  // (29.12.2026), which at 300 beat this one every time.
  const builds = [180, 160, 200].flatMap((level) => Array.from({ length: 4 }, (_, build) => ({ ...realistic('shadow', level, build, { model: 'low' }), hard: true })));
  const loses = (build) => faintChances(inputOf(build), build.local)[content.balance.hunt.maxMinutes];
  const one = builds.find((build) => loses(build) > 0.2 && loses(build) < 0.8) ?? builds[0];
  const samples = threatSamples(inputOf(one, { whole: true }), one.local);
  const chances = (extra = {}, from = samples) => faintChances(inputOf(one, extra), one.local, from);

  test('of every length up to the longest THREAT_TRIPS without elites and champions, and as many that meet the stronger of them once for sure', () => {
    assert.ok(['elite', 'champion'].includes(samples.foe));
    assert.deepEqual(samples.trips.map((went) => went.minutes), tripLengths(content.balance.hunt.maxMinutes, content));
    for (const went of samples.trips) {
      assert.equal(went.fights, explorationPace(went.minutes, content, one.character.level).fights);
      assert.equal(went.avoiding.length, THREAT_TRIPS);
      assert.equal(went.meeting.length, THREAT_TRIPS);
      for (const trip of went.avoiding) assert.match(trip.path, /^[tr]+$/);
      for (const trip of went.meeting) {
        // Unless it ended before.
        const met = trip.path.indexOf('m');
        assert.ok(met === trip.meets || (met === -1 && trip.path.length <= trip.meets), trip.path);
      }
    }
    // The same build, the same explorations.
    assert.deepEqual(threatSamples(inputOf(one, { whole: true }), one.local), samples);
  });

  // The circles of a land show an hour's threat alone (24.12.2026).
  test('asked up to a length only, the fights of the lengths beyond it are not fought, and the chances up to it are the very same', () => {
    const longest = content.balance.hunt.maxMinutes;
    const all = tripLengths(longest, content);
    const whole = chances();
    for (const upTo of [5, 30, 45, 60, 180, 240, longest]) {
      const lengths = lengthsTo(upTo, longest, content);
      assert.deepEqual(lengths, all.slice(0, lengths.length));
      if (upTo === 60) assert.deepEqual(lengths, [30, 60]);
      const part = threatSamples(inputOf(one, { whole: true, lengths }), one.local);
      assert.deepEqual(part.trips, samples.trips.slice(0, lengths.length));
      assert.deepEqual(chances({ upTo }, part), Object.fromEntries(Object.entries(whole).filter(([minutes]) => Number(minutes) <= upTo)));
    }
  });

  // An ally of the Przymierze who only gained some XP made the server fight
  // all of them anew (24.12.2026).
  test('they hang on those who go as they fight: the XP does not count them anew, a point, an item or the HP does', () => {
    const keyOf = (extra = {}) => threatKey(threatParty(inputOf(one, extra), one.local));
    const partners = [{ character: one.character, equipped: one.equipped }];
    const richer = { ...one.character, xp: 12345, classXp: 6789, professions: Object.fromEntries(Object.entries(one.character.professions ?? {}).map(([id, held]) => [id, { ...held, xp: 99 }])) };
    assert.equal(keyOf({ character: richer }), keyOf());
    assert.equal(keyOf({ partners: [{ ...partners[0], character: richer }] }), keyOf({ partners }));
    const stronger = { ...one.character, points: { ...one.character.points, vitality: (one.character.points.vitality ?? 0) + 5 } };
    for (const other of [{ character: stronger }, { equipped: one.equipped.slice(1) }, { hpShare: 0.5 }, { partners }, { areaId: 'spider-gully' }]) assert.notEqual(keyOf(other), keyOf(), Object.keys(other)[0]);
    assert.notEqual(keyOf({ partners: [{ ...partners[0], character: stronger }] }), keyOf({ partners }));
    assert.deepEqual(partySamples(threatParty(inputOf(one), one.local), { whole: true }, one.local), samples);
  });

  test('a character\'s own longest is the last of them, and no length is without its fights', () => {
    for (const level of [1, 10, 30, 75, 150, 300]) {
      const longest = longestHunt(level, content);
      const lengths = tripLengths(longest, content);
      const fights = (minutes) => explorationPace(minutes, content, level).fights;
      assert.ok(lengths.length > 0 && lengths.every((minutes) => minutes <= longest), `${level}: ${lengths}`);
      assert.equal(fights(lengths.at(-1)), fights(longest), `level ${level}`);
    }
  });

  test('each of their lengths is their own share lost, never below a shorter one\'s; avoided, of those without elites; sought, more of them', () => {
    const [met, avoided] = [chances(), chances({ avoidRare: true })];
    for (const went of samples.trips) {
      for (const [shown, trips] of [[met, went.meeting], [avoided, went.avoiding]]) {
        if (trips.some((trip) => trip.risks !== null)) continue;
        const before = Math.max(0, ...Object.entries(shown).filter(([minutes]) => Number(minutes) < went.minutes).map(([, chance]) => chance));
        near(shown[went.minutes], Math.max(before, lostOf(trips)), 1e-9, `${went.minutes} min`);
      }
    }
    for (const shown of [met, avoided]) {
      const rising = Object.values(shown);
      assert.ok(rising.every((chance, at) => at === 0 || chance >= rising[at - 1]), JSON.stringify(shown));
    }
    const longest = content.balance.hunt.maxMinutes;
    assert.ok(chances({ avoidRare: true })[longest] < chances()[longest], 'avoiding them is safer');
    // Out of a hundred sample trips each, so a few of them either way tell nothing.
    const few = 0.05;
    assert.ok(chances({ seekRare: true })[longest] >= chances()[longest] - few, 'seeking them no safer');
    // So do a rumor of the Karczma and the reputation's rareOdds, which
    // bring more of them.
    assert.ok(chances({ rumor: 3, rareMore: 0.5 })[longest] >= chances()[longest] - few);
    assert.ok(chances()[60] <= chances()[longest], 'a short exploration no more often than a long one');
  });

  test('the HP it sets out with counts: a quarter of it is more dangerous than all, without potions and with the elites avoided', () => {
    // Until 22.12.2026 it was reckoned from the sample fights from full HP,
    // and came out wrong both ways: 85% shown for a Wojownik of level 243 at
    // half its HP where 12% were lost, 3% for a Łucznik of 272 at a quarter
    // where 22% were.
    const bare = realistic('mage', 200, 0, { alone: true });
    const from = (extra) => faintChances(inputOf(bare, { healing: null, avoidRare: true, ...extra }), bare.local, threatSamples(inputOf(bare, { healing: null, ...extra }), bare.local));
    const full = from({});
    const quarter = from({ hpShare: 0.25 });
    assert.deepEqual(from({ hp: bare.maxHp }), full);
    assert.ok(quarter[60] > full[60], `${quarter[60]} / ${full[60]}`);
  });

  test('a wanted poster in hand for the place counts too, with the elites avoided as well; one for another place does not', () => {
    const wanted = posterFor(one.area);
    const listed = threatSamples(inputOf(one, { wanted, whole: true }), one.local);
    assert.equal(listed.wanted, true);
    for (const went of listed.trips) {
      for (const trip of [...went.avoiding, ...went.meeting]) {
        assert.ok(trip.path[trip.seeks] === 'w' || trip.path.length <= trip.seeks || (went.fights === 1 && trip.seeks === -1), trip.path);
        assert.ok(trip.seeks === -1 || trip.seeks !== trip.meets);
      }
    }
    const longest = content.balance.hunt.maxMinutes;
    assert.ok(chances({ wanted, avoidRare: true }, listed)[longest] >= chances({ avoidRare: true })[longest]);
    // A Wojownik on his own, for whom it is a danger: at the first of these
    // levels where he loses some of the explorations and not all of them.
    const lost = (who, extra = {}) => faintChances(inputOf(who, { avoidRare: true, ...extra }), who.local)[longest];
    const lone = [300, 340, 200, 140, 110].map((level) => realistic('warrior', level, 0, { model: 'low', alone: true })).find((who) => lost(who) > 0.1 && lost(who) < 0.9);
    assert.ok(lone, 'a level where he loses some of them');
    assert.ok(lost(lone, { wanted: posterFor(lone.area) }) > lost(lone));
    assert.ok(chances({ wanted }, listed)[longest] >= chances()[longest]);
    assert.deepEqual(threatSamples(inputOf(one, { wanted: { ...wanted, areaId: 'spider-gully' }, whole: true }), one.local), samples);
  });

  // Players, 29.12.2026: „pokazuje często zagrożenie mniejsze niż 1% a i tak
  // przegrywają”. Those gone for a minute after a harsh target: the page said
  // „z poszukiwanym poniżej 1%” of the elite's fight alone, and 5 of 22 such
  // targets met that afternoon won.
  test('an exploration of a single fight counts the wanted target too, as often as it really wins', () => {
    const single = Object.keys(chances()).map(Number).find((minutes) => explorationPace(minutes, content).fights === 1);
    assert.ok(single, 'a length with a single fight');
    const next = Object.keys(chances()).map(Number).find((minutes) => explorationPace(minutes, content).fights > 1);
    let between = 0;
    for (const [classId, level, harsh] of [['warrior', 210, true], ['cleric', 140, false], ['mage', 110, false], ['archer', 230, false], ['shadow', 170, false]]) {
      const who = realistic(classId, level, 0, { alone: true });
      const bare = { healing: null };
      const wanted = { ...posterFor(who.area), female: false, ...(harsh && { harsh: true }) };
      const listed = threatSamples(inputOf(who, { ...bare, wanted }), who.local);
      const plain = faintChances(inputOf(who, bare), who.local, threatSamples(inputOf(who, bare), who.local))[single];
      let [met, lost] = [0, 0];
      for (let seed = 0; met < 200; seed++) {
        const hunt = simulateHunt({ character: who.character, equipped: who.equipped, hp: who.maxHp, name: 'Próba', areaId: who.area.id, minutes: single, wanted, brief: true, seed: `single:${seed}` }, who.local);
        if (!hunt.fights[0].wanted) continue;
        met += 1;
        lost += hunt.result === 'fainted' ? 1 : 0;
      }
      for (const avoidRare of [false, true]) {
        const told = faintChances(inputOf(who, { ...bare, avoidRare }), who.local, listed);
        assert.ok(told[single] >= lost / met - 0.12, `${classId} ${level}: ${told[single]} against ${lost / met}`);
        // (Where such a fight is won about as often as lost, the estimate's
        // few samples stand up to a quarter away: the Kleryk here 0.83
        // against 0.60 since 1.01.2027; until then it lost every one.)
        if (avoidRare) near(told[single], lost / met, lost / met > 0.2 && lost / met < 0.8 ? 0.25 : 0.12, `${classId} ${level}, the elites avoided`);
        else assert.ok(told[single] >= Math.max(plain, faintChances(inputOf(who, { ...bare, avoidRare: true }), who.local, listed)[single]) - (lost > 0 && lost < met ? 0.15 : 1e-9));
        assert.ok(told[next] >= told[single]);
      }
      between += lost > 0 && lost < met ? 1 : 0;
      if (harsh) assert.ok(lost / met > 0.9, `the harsh target wins: ${lost / met}`);
    }
    assert.ok(between > 0, 'one of them wins some and loses some');
    // Without a poster, or with one for another place, as before.
    assert.ok(samples.trips.every((went) => !('lone' in went)));
  });

  test('a place without an elite and a champion, or a safe one, is as it is: no sure meeting, the same avoided or not', () => {
    const { area, local } = one;
    for (const changed of [{ ...area, elite: null, champion: null }, { ...area, safe: true }]) {
      const game = { ...local, areasById: { ...local.areasById, [area.id]: changed } };
      const went = threatSamples(inputOf(one, { wanted: changed.safe ? posterFor(area) : null }), game);
      assert.equal(went.foe, null);
      assert.equal(went.wanted, false);
      assert.ok(went.trips.every((trip) => trip.meeting === null));
      assert.deepEqual(faintChances(inputOf(one, { avoidRare: true }), game, went), faintChances(inputOf(one), game, went));
    }
  });

  test('near zero the fight they hang on is fought again, so the chance is not a whole hundredth or nothing', () => {
    // A Kleryk of level 184 with companions in the Zbutwiałe Kłody: 127 of
    // its real explorations that met the elite lost 2.4%.
    const low = [];
    for (const [classId, level] of [['cleric', 184], ['mage', 235], ['shadow', 250]]) {
      const player = realistic(classId, level, 1);
      const found = threatSamples(inputOf(player), player.local);
      for (const went of found.trips) {
        const lost = lostOf(went.meeting);
        const steadied = went.meeting.some((trip) => trip.risks !== null);
        assert.equal(steadied, lost <= 0.02, `${classId} ${level}, ${went.minutes} min: ${lost}`);
        if (steadied) low.push([faintChances(inputOf(player), player.local, found)[went.minutes], lost]);
      }
    }
    assert.ok(low.length > 0);
    for (const [chance, lost] of low) near(chance, lost, 0.03);
  });
});

describe('the estimate against explorations as the game runs them', () => {
  // The share lost of the explorations of `minutes` of that very build, of
  // `count` run with the elites avoided, or of those of `count` that met the
  // elite or the champion the estimate counts, as the game runs them. To
  // have enough of the latter, their game's elites and champions come
  // `often` times as often, and so do the estimate's.
  const OFTEN = 3;
  const often = (local) => ({ ...local, balance: { ...local.balance, hunt: { ...local.balance.hunt, eliteChancePerFight: local.balance.hunt.eliteChancePerFight * OFTEN, championChancePerFight: local.balance.hunt.championChancePerFight * OFTEN } } });
  function explored(one, game, minutes, count, foe, extra = {}) {
    let lost = 0;
    let all = 0;
    for (let i = 0; i < count; i++) {
      const hunt = simulateHunt({ character: one.character, equipped: one.equipped, hp: one.maxHp, name: 'Próba', areaId: one.area.id, minutes, seed: `zagrożenie:${minutes}:${i}`, companions: one.companions, potions: one.kit?.potions ?? {}, healBelow: one.kit?.healBelow, ...extra }, game);
      if (foe && !hunt.fights.some((fight) => fight[foe])) continue;
      all += 1;
      if (hunt.result === 'fainted') lost += 1;
    }
    return [lost, all];
  }

  // Every class at level 250 with two companions (at 300 until the smooth curve of
  // the creatures, 29.12.2026) and at level 200 alone, 4
  // hours. The estimate errs upwards where many are lost before they meet
  // the elite, as a real exploration lost before it is not among those that
  // met it: alone at level 200, where six in ten are lost without any elite,
  // 71.6% against 60.9%. So the wider bound above.
  for (const [level, alone] of [[250, false], [200, true]]) {
    test(`level ${level}${alone ? ' alone' : ' with companions'}, 4 hours: those that met the elite or the champion, and those without them`, () => {
      const sums = { met: 0, real: 0, avoided: 0, calm: 0 };
      for (const cls of content.classes) {
        const one = realistic(cls.id, level, 0, { alone });
        const game = often(one.local);
        const samples = threatSamples(inputOf(one), game);
        const [lost, all] = explored(one, game, 240, 200, samples.foe);
        assert.ok(all >= 30, `${cls.id}: ${all} met the ${samples.foe}`);
        const [fell, went] = explored(one, game, 240, 100, null, { avoidRare: true });
        sums.met += faintChances(inputOf(one), game, samples)[240] / 5;
        sums.real += lost / all / 5;
        sums.avoided += faintChances(inputOf(one, { avoidRare: true }), game, samples)[240] / 5;
        sums.calm += fell / went / 5;
      }
      assert.ok(sums.met >= sums.real - 0.05 && sums.met <= sums.real + 0.15, `met: ${JSON.stringify(sums)}`);
      near(sums.avoided, sums.calm, 0.05, `avoided: ${JSON.stringify(sums)}`);
    });
  }

  // Alone at low levels (1429 B), without gear of its own choosing: the
  // typical character of tools/simulate.mjs, never two levels off with the
  // elites avoided.
  test('alone, levels 16 to 28, the elites avoided: 1 and 4 hours, never two levels off', () => {
    const sums = { 60: [0, 0], 240: [0, 0] };
    let cases = 0;
    for (const [characterLevel, offset] of [[16, 0], [20, 0], [28, 0], [24, 1]]) {
      const area = newestArea(characterLevel, content, offset);
      const local = withArea(area, content);
      for (const cls of content.classes) {
        const { character, equipped } = typicalCharacter(cls.id, characterLevel, content);
        const one = { area, character, equipped, companions: [], maxHp: playerCombatant({ character, equipped, name: 'Próba', area }, local).maxHp };
        const input = { character, equipped, areaId: area.id, avoidRare: true };
        const chances = faintChances(input, local, threatSamples(input, local));
        for (const minutes of [60, 240]) {
          // 150 explorations measure the real share within a few points, and
          // the estimate's 100 too, so a share two levels off is measured
          // again on 1000 before it counts.
          let [lost, all] = explored(one, local, minutes, 150, null, { avoidRare: true });
          if (Math.abs(rank(chances[minutes]) - rank(lost / all)) > 1) [lost, all] = explored(one, local, minutes, 1000, null, { avoidRare: true });
          assert.ok(Math.abs(rank(chances[minutes]) - rank(lost / all)) <= 1, `${cls.id}, level ${characterLevel} in ${area.id}, ${minutes} min: ${chances[minutes]} against ${lost / all}`);
          sums[minutes][0] += chances[minutes];
          sums[minutes][1] += lost / all;
        }
        cases += 1;
      }
    }
    for (const minutes of [60, 240]) near(sums[minutes][0] / cases, sums[minutes][1] / cases, 0.03, `${minutes} min`);
  });
});
