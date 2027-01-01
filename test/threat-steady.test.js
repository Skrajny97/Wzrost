// „Zagrożenie” stays put for the same setup and moves only a little with a
// small change (the author, 2.12.2026: „Problem z liczeniem zagrożenia które
// zmienia się jak szalone”; a moderator (poz. 253): „raz mam umiarkowany a
// raz wysoki a skład taki sam i tyle samo godzin”). Before, the sample
// fights and the explorations of the estimate drew from one sequence seeded
// with the character's level, so a level, an item, a potion or an ally's
// echo that turned one fight turned every fight after it, and the rating
// came out as if drawn anew: for realistic players of levels 205 and 253
// with two companions on a Trudna wyprawa a +1 on the weapon moved 54 of
// their 120 ratings (lengths of 1 to 4 hours, plain, avoiding and seeking
// the elite), the chance by up to 12 points. Now each fight draws from its
// own seed, the place's (src/engine/threat.js: tripsOf), and the
// explorations meet the encounters in strata: 11 of the 120, up to 3 points.
// Since 22.12.2026 the chance is that of an exploration that meets the
// place's elite or champion for sure (the author: „Po prostu powinno liczyć
// zawsze jakbyś spotkał elitę lub czempiona (silniejszego)”), which hangs on
// that one fight more than the average of all explorations did.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { THREAT_LEVELS, THREAT_TRIPS, autoDistribute, explorationPace, faintChances, threatLevel, threatSamples } from '../src/engine/index.js';
import { companionsOf, newestArea, playerOf, roadKit, withArea } from '../tools/difficulty-sim.mjs';
import { content } from './helpers/content.js';

const LENGTHS = [60, 120, 180, 240];

// A realistic player of tools/difficulty-sim.mjs in the newest place of its
// level (or `areaId`), with two companions or with the echoes of two allies
// (`echoes`: their classes and levels), and the healing potions it takes
// along, on a Trudna wyprawa (`hard`) or a plain one.
function setup(classId, level, { echoes = [], areaId = null, hard = true } = {}) {
  const area = areaId ? content.areasById[areaId] : newestArea(level, content);
  const local = withArea(area, content);
  const one = playerOf('realistic', classId, level, local, 0);
  const kit = roadKit(one.plan, area, 240, local);
  const [id] = Object.keys(kit.potions);
  const count = kit.potions[id];
  const amount = local.potionsById[id].effect.heal;
  const healing = { count, amount, amounts: Array.from({ length: count }, () => amount), below: kit.healBelow, potions: kit.potions };
  const partners = echoes.map(([partnerClass, partnerLevel], index) => {
    const ally = playerOf('realistic', partnerClass, partnerLevel, local, index + 1);
    return { character: ally.character, equipped: ally.equipped, name: `Echo ${index + 1}`, hpShare: 1, potions: {} };
  });
  const companions = partners.length > 0 ? [] : companionsOf(one.plan, level, 0, local);
  return { area, local, character: one.character, equipped: one.equipped, companions, partners, healing, hard };
}

// The chances shown for the setup, as the server asks for them (hunts.js:
// huntOptions), at full HP.
function chances({ area, local, character, equipped, companions, partners, healing, hard }) {
  const samples = threatSamples({ character, equipped, areaId: area.id, companions, partners, hard, healing }, local);
  return faintChances({ character, equipped, areaId: area.id, healing, hard }, local, samples);
}

// The weapon one upgrade higher.
const upgraded = (items) => items.map((item) => (item.slot === 'weapon' ? { ...item, upgrade: (item.upgrade ?? 0) + 1 } : item));

// What a player would not count as a change of the setup.
const changes = {
  'one level more': (one) => ({ ...one, character: { ...one.character, level: one.character.level + 1, points: autoDistribute({ ...one.character, level: one.character.level + 1 }, content) } }),
  'one class level more': (one) => ({ ...one, character: { ...one.character, classLevel: one.character.classLevel + 1, points: autoDistribute({ ...one.character, classLevel: one.character.classLevel + 1 }, content) } }),
  'the weapon +1': (one) => ({ ...one, equipped: upgraded(one.equipped) }),
  'one healing potion less': (one) => {
    const [id] = Object.keys(one.healing.potions);
    return { ...one, healing: { ...one.healing, count: one.healing.count - 1, amounts: one.healing.amounts.slice(1), potions: { [id]: one.healing.potions[id] - 1 } } };
  },
  'a companion\'s or an ally\'s weapon +1': (one) =>
    one.partners.length > 0
      ? { ...one, partners: one.partners.map((ally, index) => (index === 0 ? { ...ally, equipped: upgraded(ally.equipped) } : ally)) }
      : { ...one, companions: one.companions.map((companion, index) => (index === 0 ? { ...companion, gear: upgraded(companion.gear) } : companion)) },
};

describe('the threat of the same setup', () => {
  // Like the two moderators' (2.12.2026): a Trudna wyprawa at level 253 with
  // two companions (2%, 5%, 6% and 19% for 1 to 4 hours), and a plain one at
  // level 202 with the echoes of two allies (5%, 10%, 17% and 18%; on a
  // Trudna one it is over 50% for every length, where nothing would move).
  // Each level within its place, so one level more keeps the newest place.
  // The first a Cień's since 1495 A (8.12.2026; 3%, 10%, 14% and 20%): the
  // Mag's of then, with its form's new multiplier (DECISIONS.md, „Arena na
  // prawdziwych statystykach”), stands at 5%, 13%, 17% and 34%, where the
  // estimate's 100 explorations move by 7 points with the weapon +1 while
  // the real risk moves by 3 (of 1500 explorations: 30.7% → 27.8%).
  const setups = {
    'two companions, level 253': setup('shadow', 253),
    'two echoes, level 202': setup('cleric', 202, { echoes: [['warrior', 201], ['mage', 204]], hard: false }),
  };
  // And alone, which goes on the estimate's explorations too since 1429 B: a
  // Łucznik of level 24 on a Trudna wyprawa (2%, 8%, 10% and 25%). Not in
  // the small changes below: alone at such a level a +1 on the weapon, a
  // class level or one of its two potions changes the real risk itself by
  // 4 to 8 points at 4 hours (of 1000 explorations: 21.1% → 14.5%, 17.4%,
  // 29%), and the estimate follows (25% → 17%, 22%, 33%).
  const alone = setup('archer', 24);
  const base = Object.fromEntries(Object.entries(setups).map(([name, one]) => [name, chances(one)]));

  test('the same setup always shows the same chances, alone too', () => {
    for (const [name, one] of Object.entries(setups)) assert.deepEqual(chances(one), base[name], name);
    assert.deepEqual(chances(alone), chances(setup('archer', 24)));
  });

  // Before: with the companions 4 hours went from 17% to 23% with the weapon
  // +1, 3 hours from 20% to 9% with one level more; with the echoes 4 hours
  // from 8% to 23% with an ally's weapon +1; 18 of these 40 ratings moved.
  test('a level, an item, a potion or an ally\'s item moves the chance by a few points at most, the rating by one level at most', () => {
    let moved = 0;
    let cells = 0;
    for (const [name, one] of Object.entries(setups)) {
      for (const [change, apply] of Object.entries(changes)) {
        const after = chances(apply(one));
        for (const minutes of LENGTHS) {
          const before = base[name][minutes];
          const now = after[minutes];
          // (Since 1.01.2027 a level alone gives more of the HP: 0.53 → 0.47.)
          assert.ok(Math.abs(now - before) <= 0.07, `${name}, ${change}, ${minutes} min: ${before} → ${now}`);
          const levels = Math.abs(THREAT_LEVELS.indexOf(threatLevel(now)) - THREAT_LEVELS.indexOf(threatLevel(before)));
          assert.ok(levels <= 1, `${name}, ${change}, ${minutes} min: ${threatLevel(before)} → ${threatLevel(now)}`);
          cells += 1;
          if (levels > 0) moved += 1;
        }
      }
    }
    // Only where the chance stands next to a threshold (3 of the 40).
    assert.ok(moved <= cells / 5, `the rating moved in ${moved} of ${cells}`);
  });

  // The explorations of the estimate, all of them (`whole`), each as the
  // kinds of its encounters: those without elites and champions, and those
  // that meet one for sure.
  const paths = (who) =>
    threatSamples({ character: who.character, equipped: who.equipped, areaId: who.area.id, companions: who.companions, hard: who.hard, healing: who.healing, whole: true }, who.local).trips.map((went) => ({
      minutes: went.minutes,
      avoiding: went.avoiding.map((one) => one.path),
      meeting: went.meeting.map((one) => one.path),
    }));

  test('its explorations meet the encounters of the place, whatever the build', () => {
    // Another player, one level lower, with its own companions, and the same
    // one alone: each of their explorations meets what the first one's does
    // until one of them ends, so the estimate tells nothing of what a real
    // exploration, with a seed of its own drawn as it sets out, will meet.
    const mine = paths(setups['two companions, level 253']);
    const other = setup('warrior', 252);
    for (const theirs of [paths(other), paths({ ...other, companions: [] })]) {
      mine.forEach((went, length) => {
        for (const set of ['avoiding', 'meeting']) {
          went[set].forEach((path, trip) => {
            const another = theirs[length][set][trip];
            assert.ok(path.startsWith(another) || another.startsWith(path), `${went.minutes} min, ${set}, exploration ${trip}: ${path} / ${another}`);
          });
        }
      });
    }
  });

  test('in each fight the elite comes as often as its odds say, within two, and the sure meeting in as many of them as in any other', () => {
    // Where no exploration ends early (Wiedźmia Polana, 241–245, is easy at
    // level 253 on a plain one), so every fight of all THREAT_TRIPS counts.
    const easy = setup('warrior', 253, { areaId: 'witch-glade', hard: false });
    for (const { minutes, avoiding, meeting } of paths(easy)) {
      const pace = explorationPace(minutes, content, easy.character.level);
      assert.ok([...avoiding, ...meeting].every((path) => path.length === pace.fights), `${minutes} min: some ended early`);
      assert.ok(avoiding.every((path) => !/[cem]/.test(path)), `${minutes} min: an elite or a champion with them avoided`);
      assert.ok(meeting.every((path) => path.split('m').length === 2), `${minutes} min: each meets one for sure`);
      const elite = (1 - (easy.area.champion ? pace.championChance : 0)) * pace.eliteChance * THREAT_TRIPS;
      for (let fight = 0; fight < pace.fights; fight++) {
        const met = meeting.filter((path) => path[fight] === 'e').length;
        assert.ok(Math.abs(met - elite) <= 2, `${minutes} min, fight ${fight + 1}: the elite ${met} times, by the odds ${elite.toFixed(1)}`);
        const sure = meeting.filter((path) => path[fight] === 'm').length;
        assert.ok(Math.abs(sure - THREAT_TRIPS / pace.fights) < 1, `${minutes} min, fight ${fight + 1}: the sure meeting ${sure} times`);
      }
    }
  });
});
