// The pace of a server (data/pace.json, src/engine/pace.js; DECISIONS.md,
// „Tempo serwera w jednym miejscu” and „Dwa razy wolniejsze poziomy i
// ograniczenia poziomów na serwerze 0”): server 1 is the plan the author
// accepted (3563), and server 0, the game, has its openings and levels that
// take twice the XP. The data without a pace (`before`) is the game as it was
// until 26.12.2026. The server's gates are in test/pace-gates.test.js, and
// what the characters of before keep in test/pace-old.test.js. The names are
// synthetic.

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, test } from 'node:test';

import * as e from '../src/engine/index.js';
import { questContext } from '../src/server/characters.js';
import { OVERLAYS, contentIn, publicContent } from '../src/server/content.js';
import { readFeatures } from '../src/server/features.js';
import { runInLanguage } from '../src/server/i18n.js';
import { varsOf } from '../tools/legal-pages.mjs';
import { checkPace, loadData, validateData } from '../tools/validate-data.mjs';
import { content as before, newCharacter } from './helpers/content.js';
import { NEEDS_BEFORE } from './helpers/needs-before.js';

const raw = loadData();
const server0 = e.buildContent(e.withPace(raw, '0'));
const server1 = e.buildContent(e.withPace(raw, '1'));
const { levels, settlement: osada } = raw.pace.servers[1];
const LEVELS = Array.from({ length: before.balance.progression.maxLevel }, (_, index) => index + 1);
const PLACES = before.settlement.places.map((place) => place.id);

// From which level each thing opens, as a table: an unlock of data/unlocks.json
// ({ id: level }, a class's level as "class 50"), a place of the Osada, and the
// other openings, which stand elsewhere in the data.
function openings(content) {
  const at = ({ level, classLevel }) => (level === undefined ? `class ${classLevel}` : level);
  const first = (open) => LEVELS.find(open) ?? null;
  return {
    unlocks: Object.fromEntries(content.unlocks.filter((unlock) => unlock.level ?? unlock.classLevel).map((unlock) => [unlock.id, at(unlock)])),
    places: Object.fromEntries(PLACES.map((id) => [id, at(e.placeUnlock(id, content))])),
    professions: Object.fromEntries(content.professions.map((profession) => [profession.id, first((level) => e.professionOpen(profession, level, content))])),
    longest: LEVELS.slice(0, 100).map((level) => e.longestHunt(level, content)).reduce((steps, minutes, index) => (minutes === steps.at(-1)?.[1] ? steps : [...steps, [index + 1, minutes]]), []),
    hard: first((level) => e.challengeOpen(true, { level }, content)),
    hell: first((level) => e.challengeOpen('hell', { level }, content)),
    harderFrom: content.balance.challenge.fromLevel,
    mounts: Object.fromEntries(content.settlement.stable.mounts.map((mount) => [mount.id, mount.level])),
    guildFrom: content.guilds.found.level,
    cardsDropFrom: first((level) => e.cardsDrop(level, content)),
    cardStakesFrom: content.cards.live.minLevel,
    freeResetOver: [first((level) => !e.freeReset({ level, classLevel: 1 }, content)), first((classLevel) => !e.freeReset({ level: 1, classLevel }, content))],
  };
}

describe('the data without a pace is the game as it was', () => {
  test('a name no server has leaves the data untouched', () => {
    for (const id of ['data', '', '7', 'constructor', undefined]) assert.equal(e.withPace(raw, id), raw, String(id));
    // Nor has the data anything only a pace lays there.
    assert.deepEqual([before.balance.progression.need, before.balance.progression.freeResetBelowClass, before.balance.challenge.hard.fromLevel, before.balance.challenge.hell.fromLevel], [undefined, undefined, undefined, undefined]);
    assert.ok(before.settlement.places.every((place) => !Object.hasOwn(place, 'opens')));
    assert.deepEqual([before.rewardGoods.onlyOpen, before.quests.rewards.onlyOpen], [undefined, undefined]);
    assert.ok([...before.unlocks, ...before.settlement.stable.mounts, before.cards.live].every((one) => !Object.hasOwn(one, 'before')));
  });

  test('every level needs what it needed', () => {
    assert.deepEqual(LEVELS.map((level) => e.xpToNext(level, before)), NEEDS_BEFORE);
    assert.deepEqual(LEVELS.map((level) => e.classXpToNext(level, before)), NEEDS_BEFORE.map((need) => Math.round(need * 0.6)));
    // A faint takes half of it, a quarter from the 250th on and never more before.
    const quarter = NEEDS_BEFORE[249] / 4;
    assert.deepEqual(LEVELS.map((level) => e.faintPenalty(level, Infinity, before)), NEEDS_BEFORE.map((need, index) => Math.floor(index >= 249 ? need / 4 : Math.min(need / 2, quarter))));
    // And a level of a profession ten minutes for each level behind it.
    assert.deepEqual(before.professions.map((profession) => [1, 10, 199].map((level) => e.professionXpToNext(profession, level))), before.professions.map(() => [10, 100, 1990]));
  });

  test('everything opens where it opened', () => {
    assert.deepEqual(openings(before), {
      unlocks: {
        stats: 2, 'quick-hunts': 2, portals: 3, community: 5, skills: 'class 10', evolution: 'class 50', professions: 10, crafting: 15, 'world-boss': 15,
        mining: 25, jewelcrafting: 25, fishing: 25, farming: 25, cooking: 25, settlement: 20, cultivation: 20, arena: 25, party: 10, guild: 30,
        'hunts-1h': 25, 'hunts-2h': 35, 'hunts-4h': 50, 'hunts-8h': 75, towers: 50, labyrinth: 30, oak: 100,
        // Not decided yet (3682), so whatever the data says.
        house: before.unlocksById.house.level,
      },
      places: Object.fromEntries(PLACES.map((id) => [id, 20])),
      professions: { herbalism: 10, alchemy: 10, crafting: 15, mining: 25, jewelcrafting: 25, fishing: 25, farming: 25, cooking: 25 },
      longest: [[1, 30], [25, 60], [35, 120], [50, 240], [75, 480]],
      hard: 10,
      hell: 10,
      harderFrom: 10,
      mounts: { pony: 20, horse: 50, steed: 100 },
      guildFrom: 30,
      cardsDropFrom: 20,
      cardStakesFrom: 20,
      freeResetOver: [21, null],
    });
    assert.deepEqual(before.balance.rewards.youngChests, { factor: 4, fullTo: 15, until: 25 });
  });
});

describe('server 0, the game: twice the XP and the openings of server 1', () => {
  test('the test version runs it, and the game the levels it has had till its curve is accepted', () => {
    assert.deepEqual([varsOf().PACE, varsOf('test').PACE], ['data', '0']);
  });

  const hoursOf = (level, content) => e.xpToNext(level, content) / e.xpPerHour(level, content);
  // By how many percent more than the level before it each takes, from `from` on.
  const growth = (content, from) => LEVELS.slice(from - 1).map((level) => 100 * (hoursOf(level, content) / hoursOf(level - 1, content) - 1));

  test('the first twelve levels need twice the XP, and only the first of the character what it did, as the introduction waits for the second', () => {
    assert.deepEqual(LEVELS.slice(0, 12).map((level) => e.xpToNext(level, server0)), [217, ...NEEDS_BEFORE.slice(1, 12).map((need) => 2 * need)]);
    assert.deepEqual(LEVELS.slice(0, 12).map((level) => e.classXpToNext(level, server0)), NEEDS_BEFORE.slice(0, 12).map((need) => Math.round(2 * need * 0.6)));
    // The narrator leads from the first report to the Statystyki, open from level 2: the first exploration has to bring it.
    for (const { id: classId } of server0.classes) {
      const character = newCharacter(classId, { level: 1, classLevel: 1 });
      const area = server0.areasById['windfalls-edge'];
      const { maxHp } = e.playerCombatant({ character, equipped: [], name: 'Mira', area }, server0);
      const { result, xp } = e.simulateHunt({ character, equipped: [], hp: maxHp, name: 'Mira', areaId: area.id, minutes: 30, seed: `first:${classId}` }, server0);
      assert.ok(result === 'success' && xp >= e.xpToNext(1, server0) && xp < 2 * NEEDS_BEFORE[0], `${classId}: ${xp} XP`);
    }
  });

  test('up to the hundredth level it is twice as long, and then at most three times up to the 250th', () => {
    const times = (level) => hoursOf(level, server0) / hoursOf(level, before);
    for (const level of LEVELS.slice(1, 100)) assert.ok(times(level) > 1.94 && times(level) < 2.08, `${level}: ${times(level)}`);
    for (const level of LEVELS.slice(99, 250)) assert.ok(times(level) < 3, `${level}: ${times(level)}`);
    assert.ok(LEVELS.slice(99, 242).every((level) => times(level) > 1.99));
    // Past the 350th no level is shorter than it was. Before it, from the 268th on, some are: an even curve cannot
    // keep within three times at the 210th and reach what the 300th took too.
    assert.deepEqual([LEVELS.slice(1).find((level) => times(level) < 1), LEVELS.findLast((level) => level > 1 && times(level) < 1)], [268, 349]);
    // A class's level takes the same hours, in its own XP.
    for (const level of LEVELS.slice(1)) assert.equal(e.classXpToNext(level, server0), Math.round(e.xpToNext(level, server0) * 0.6), `class ${level}`);
  });

  test('no part of the way gets steep all of a sudden: past the first levels each is dearer than the last by less and less, never by more', () => {
    let least = Infinity;
    growth(server0, 9).forEach((percent, index) => {
      assert.ok(percent > 0 && percent <= least + 0.02, `level ${index + 9}: ${percent}% after ${least}%`);
      least = Math.min(least, percent);
    });
    // The XP the player sees grows as evenly.
    const xp = LEVELS.slice(9).map((level) => e.xpToNext(level, server0) / e.xpToNext(level - 1, server0));
    assert.ok(xp.every((times, index) => index === 0 || times <= xp[index - 1] + 0.0002));
    // Before, near the 250th level each took over 4% more than the one behind it.
    assert.ok(Math.max(...growth(before, 200)) > 4.5 && Math.max(...growth(server0, 100)) < 1.04);
  });

  test('everything opens where it does on server 1 but the longer explorations, and what has gone up keeps the level it opened at', () => {
    const [here, there] = [openings(server0), openings(server1)];
    const trips = { 'hunts-1h': 25, 'hunts-2h': 35, 'hunts-4h': 50, 'hunts-8h': 75 };
    assert.deepEqual(here, { ...there, unlocks: { ...there.unlocks, ...trips }, longest: openings(before).longest });
    const kept = Object.fromEntries(server0.unlocks.filter((unlock) => unlock.before !== undefined).map((unlock) => [unlock.id, unlock.before]));
    assert.deepEqual(kept, {
      'settlement-crafts': 20, 'settlement-tavern': 20, 'settlement-market': 20, 'settlement-trials': 20, 'settlement-stable': 20, 'settlement-hermitage': 20, arena: 25, labyrinth: 30,
    });
    assert.deepEqual([server0.balance.challenge.hard.before, server0.balance.challenge.hell.before, server0.cards.live.before, ...server0.settlement.stable.mounts.map((mount) => mount.before)], [10, 10, 20, 20, 50, 100]);
    // Whoever had that level on the day of the change has the thing open, below its new level and above it.
    const open = (level, was) => {
      const who = { level, classLevel: level, kept: was };
      return {
        places: PLACES.filter((id) => e.placeUnlocked(id, who, server0)).length,
        arena: e.isUnlocked('arena', level, server0, level, was),
        labyrinth: e.isUnlocked('labyrinth', level, server0, level, was),
        harder: [true, 'hell'].map((hard) => e.challengeOpen(hard, who, server0)),
        mounts: server0.settlement.stable.mounts.filter((mount) => e.reached(mount, who)).length,
      };
    };
    // The Dąb Bractw always opened at 100, and the Arena on its own, at 25.
    const osada20 = PLACES.length - 1;
    assert.deepEqual(open(20, 20), { places: osada20 - 1, arena: false, labyrinth: false, harder: [true, true], mounts: 1 });
    assert.deepEqual(open(29, 25), { places: osada20, arena: true, labyrinth: false, harder: [true, true], mounts: 1 });
    assert.deepEqual(open(49, 10), { places: PLACES.length - 3, arena: true, labyrinth: true, harder: [true, true], mounts: 0 });
    assert.deepEqual(open(50, 50), { places: osada20, arena: true, labyrinth: true, harder: [true, true], mounts: 2 });
    for (const none of [undefined, null, 9]) assert.deepEqual(open(20, none), { places: 1, arena: false, labyrinth: false, harder: [false, false], mounts: 0 });
    // The mark is of the past: it opens nothing whose level is not behind it.
    for (const id of ['towers', 'oak', 'party']) assert.equal(e.isUnlocked(id, 1, server0, 1, 500), false, id);
  });
});

describe('server 1 is the accepted plan', () => {
  test('everything opens where the plan says, the Osada in modules', () => {
    const was = openings(before);
    assert.deepEqual(openings(server1), {
      ...was,
      unlocks: {
        ...was.unlocks,
        mining: 15, jewelcrafting: 15, fishing: 20, farming: 20, cooking: 20, arena: 40, guild: 15, labyrinth: 45,
        'hunts-1h': 5, 'hunts-2h': 10, 'hunts-4h': 15, 'hunts-8h': 20,
        'settlement-crafts': 25, 'settlement-tavern': 30, 'settlement-market': 35, 'settlement-trials': 45, 'settlement-stable': 50, 'settlement-hermitage': 'class 50',
      },
      places: {
        board: 20, herbalist: 25, tannery: 25, forge: 25, tavern: 30, casino: 30, market: 35, enchanter: 35, arena: 40, 'trial-hall': 45, stable: 50, hermitage: 'class 50', oak: 100,
      },
      professions: { herbalism: 10, alchemy: 10, crafting: 15, mining: 15, jewelcrafting: 15, fishing: 20, farming: 20, cooking: 20 },
      longest: [[1, 30], [5, 60], [10, 120], [15, 240], [20, 480]],
      hard: 35,
      hell: 65,
      mounts: { pony: 50, horse: 100, steed: 150 },
      guildFrom: 15,
      // The Talia comes with the Salon Gier.
      cardsDropFrom: 30,
      cardStakesFrom: 30,
      freeResetOver: [null, 50],
    });
  });

  test('a level takes the hours of the plan, and nothing but the need reads them', () => {
    for (const level of LEVELS.slice(0, levels.asToday)) assert.equal(e.xpToNext(level, server1), NEEDS_BEFORE[level - 1], `level ${level}`);
    const hoursOf = (level, content) => e.xpToNext(level, content) / e.xpPerHour(level, content);
    for (const { level, hours } of levels.hours.filter((point) => point.level > levels.asToday && point.level < levels.growth[0][0])) {
      assert.ok(Math.abs(hoursOf(level, server1) - hours) < 0.001 * hours, `level ${level}: ${hoursOf(level, server1)} h`);
    }
    // Past the 150th it goes on evenly, as on server 0, whose levels stay the shorter ones all the way.
    const percent = (level) => 100 * (hoursOf(level, server1) / hoursOf(level - 1, server1) - 1);
    for (const level of LEVELS.slice(150)) assert.ok(percent(level) < 1.04 && (level < 171 || percent(level) <= percent(level - 1) + 0.02), `level ${level}: ${percent(level)}%`);
    assert.ok(LEVELS.slice(1).every((level) => level < 6 || hoursOf(level, server1) > 1.18 * hoursOf(level, server0)));
    for (const need of [e.xpToNext, e.classXpToNext]) assert.ok(LEVELS.slice(1).every((level) => need(level, server1) >= need(level - 1, server1)));
    // Whatever a fight, a reward or a place is counted by stays.
    for (const level of LEVELS) {
      const [was, ...servers] = [before, server0, server1].map((content) => [e.gearLevel(level, content), e.huntingHours(level, content), e.xpPerHour(level, content)]);
      for (const one of servers) assert.deepEqual(one, was, `level ${level}`);
    }
    // The hundredth level after 2573 hours of exploring in place of 596: some four months for whoever
    // looks in four times a day, two for whoever plays all day (3563). On server 0 twice the 596.
    const upTo100 = (content) => Math.round(LEVELS.slice(0, 99).reduce((sum, level) => sum + hoursOf(level, content), 0));
    assert.deepEqual([before, server0, server1].map(upTo100), [596, 1191, 2573]);
  });

  test('the first ten levels of a class cost what they did, so the first skill comes on the first day', () => {
    const plain = NEEDS_BEFORE.map((need) => Math.round(need * 0.6));
    for (const level of LEVELS.slice(0, 10)) assert.equal(e.classXpToNext(level, server1), plain[level - 1], `class ${level}`);
    for (const level of LEVELS.slice(17)) assert.equal(e.classXpToNext(level, server1), Math.round(e.xpToNext(level, server1) * 0.6), `class ${level}`);
    // Between them each level is as many times dearer against server 0 as the one before: no jump.
    for (let level = 11; level < 18; level += 1) assert.ok(e.classXpToNext(level, server1) / e.classXpToNext(level - 1, server1) < 2.6, `class ${level}`);
  });

  test('a faint takes and the Plac treningowy gives what they did, on both servers', () => {
    const plan = { hours: 4, share: 0.25, levelShare: 0.04 };
    for (const content of [server0, server1]) {
      for (const level of LEVELS) {
        assert.equal(e.faintPenalty(level, Infinity, content), e.faintPenalty(level, Infinity, before), `level ${level}`);
        assert.equal(e.trainingXp(level, level + 5, plan, content), e.trainingXp(level, level + 5, plan, before), `level ${level}`);
      }
    }
    // The yard's page tells the true share of a level here.
    const share = (content) => e.trainingLevelShare(60, 1000, content);
    assert.ok(share(server1) < share(before) / 3 && Math.abs(share(before) / share(server0) - 2) < 0.02);
    // And so does the building's own line, whatever level its owner's class is.
    const yard = (content, classLevel) => /co najmniej (\S+) poziomu klasy/.exec(e.effectText(content.buildingsById['training-yard'], 10, content, classLevel))[1];
    assert.deepEqual([before, server0, server1].map((content) => yard(content, 60)), ['10%', '5%', '2,5%']);
    assert.deepEqual([10, 60, 200, 300].map((classLevel) => yard(server0, classLevel)), ['5%', '5%', '3,4%', '13,6%']);
  });

  test('an exploration is the same fight for the same reward as before, on both servers', () => {
    for (const [classId, level] of [['warrior', 26], ['mage', 40], ['shadow', 90]]) {
      const character = newCharacter(classId, { level, classLevel: level + 4 });
      const area = before.areas.filter((one) => one.minLevel <= level).at(-1);
      const walk = (content) => {
        const equipped = [];
        const { maxHp } = e.playerCombatant({ character, equipped, name: 'Mściwoj', area }, content);
        return e.simulateHunt({ character, equipped, hp: maxHp, name: 'Mściwoj', areaId: area.id, minutes: 60, seed: `pace:${classId}`, potions: { 'healing-potion': 5 } }, content);
      };
      const was = walk(before);
      for (const content of [server0, server1]) assert.deepEqual(walk(content), was, `${classId} ${level}`);
    }
  });

  test('the professions go as many times slower as the levels, and the extra chests end with the first hours', () => {
    assert.deepEqual([before, server0, server1].map((content) => [...new Set(content.professions.map((profession) => profession.levelMinutes))]), [[10], [20], [40]]);
    assert.deepEqual([1, 4, 5, 6, 7, 8, 20].map((level) => e.youngChestFactor(level, server1)), [4, 4, 3.25, 2.5, 1.75, 1, 1]);
    // On server 0 a character has found as many items by its twentieth level as before: twice as long at a level, extra chests for half as many.
    assert.deepEqual([1, 7, 8, 9, 10, 11, 12, 25].map((level) => Number(e.youngChestFactor(level, server0).toFixed(3))), [4, 4, 3.4, 2.8, 2.2, 1.6, 1, 1]);
  });

  test('the rewards give no goods of a profession still closed', () => {
    const kinds = (content, level) => {
      const goods = Array.from({ length: 60 }, (_, seed) => e.rewardGoods({ level, pieces: 6, seed }, content));
      const keys = (store) => goods.flatMap((one) => Object.keys(one[store]));
      const groups = new Set(keys('pantry').map((id) => content.pantryById[id].group));
      return [keys('herbs').length > 0 && 'herb', ...['fish', 'crop', 'dish'].filter((group) => groups.has(group)), keys('potions').length > 0 && 'potion'].filter(Boolean);
    };
    const all = ['herb', 'fish', 'crop', 'dish', 'potion'];
    for (const content of [server0, server1]) assert.deepEqual([9, 10, 19, 20].map((level) => kinds(content, level)), [[], ['herb', 'potion'], ['herb', 'potion'], all]);
    // Before, whatever a character of the level would know.
    assert.deepEqual([5, 19].map((level) => kinds(before, level)), [all, all]);
    const drawn = (content, level) => e.questRewardKinds('weekly', { level, classLevel: level }, content).map(([kind]) => kind);
    for (const content of [server0, server1]) assert.deepEqual([9, 10, 14, 15].map((level) => ['herb', 'mineral'].filter((kind) => drawn(content, level).includes(kind))), [[], ['herb'], ['herb'], ['herb', 'mineral']]);
    assert.deepEqual(drawn(before, 3), ['gold', 'resource', 'part', 'herb', 'mineral', 'material', 'scroll']);
  });

  test('no event comes from a resident nobody can have met yet', () => {
    const events = (content, strangers) => {
      const met = new Set(content.areas.flatMap((area) => e.eventsIn(area.id, false, content, true, [], strangers).map((event) => event.id)));
      return ['stuck-merchant', 'bog-herbalist', 'star-iron', 'refugees'].filter((id) => met.has(id));
    };
    assert.deepEqual(events(before, []), ['stuck-merchant', 'bog-herbalist', 'star-iron', 'refugees']);
    assert.deepEqual(events(server0, ['merchant', 'smith']), ['bog-herbalist', 'refugees']);
    assert.deepEqual([...new Set(e.likedBy(before.eventsById['bog-herbalist']))], ['herbalist']);
  });
});

// What the server says as a deployment of `PACE` with the game's own switches.
const VARS = varsOf();
const on = (PACE, lang, ask) => {
  readFeatures({ ...VARS, PACE });
  try {
    return runInLanguage(lang, ask);
  } finally {
    readFeatures(VARS);
  }
};

test('the narrator asks only for what is open: the poster, the cards, the Arena, the Labirynt and the professions', () => {
  const FOR = ['wanted', 'cards', 'arena', 'labyrinthFights', 'mineAny', 'fishAny'];
  const asked = (pace, level, kept) => on(pace, 'pl', () => {
    const row = { id: 1, level, xp: 0, class_id: 'warrior', class_level: level, class_xp: 0, points: '{}', settlement: null, created_at: 0, met: '[]', skills: '{}', professions: '{}', prefs: JSON.stringify({ kept }) };
    const context = questContext({ row, buildings: {}, items: [], activity: null }, Date.UTC(2026, 11, 25, 12));
    const kinds = e.questKinds('weekly', context, contentIn('pl'));
    return FOR.filter((kind) => kinds.includes(kind));
  });
  for (const pace of ['0', '1']) {
    assert.deepEqual([14, 15, 20, 29, 30, 39, 40, 44, 45].map((level) => asked(pace, level)), [
      [], ['mineAny'], ['wanted', 'mineAny', 'fishAny'], ['wanted', 'mineAny', 'fishAny'],
      ['wanted', 'cards', 'mineAny', 'fishAny'], ['wanted', 'cards', 'mineAny', 'fishAny'],
      ['wanted', 'cards', 'arena', 'mineAny', 'fishAny'], ['wanted', 'cards', 'arena', 'mineAny', 'fishAny'], FOR,
    ], pace);
  }
  const was = [[19, []], [20, ['wanted', 'cards']], [24, ['wanted', 'cards']], [25, ['wanted', 'cards', 'arena', 'mineAny', 'fishAny']], [29, ['wanted', 'cards', 'arena', 'mineAny', 'fishAny']], [30, FOR]];
  assert.deepEqual(was.map(([level]) => asked('data', level)), was.map(([, kinds]) => kinds));
  // Of a character of before, for all it had then, with the works that open earlier now besides.
  assert.deepEqual([20, 25, 30].map((level) => asked('0', level, level)), [['wanted', 'cards', 'mineAny', 'fishAny'], ['wanted', 'cards', 'arena', 'mineAny', 'fishAny'], FOR]);
});

describe('the words on both servers', () => {
  const strings = (value) => (typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(strings) : []);

  test('every level a text names is put in', () => {
    for (const pace of ['data', '0', '1']) {
      for (const lang of ['pl', 'en']) {
        const { names, page } = on(pace, lang, () => ({ names: Object.keys(contentIn(lang).namedLevels), page: publicContent() }));
        const left = strings(page).filter((text) => names.some((name) => text.includes(`{${name}}`)));
        assert.deepEqual(left, [], `${pace} ${lang}`);
        for (const level of Object.values(on(pace, lang, () => contentIn(lang).namedLevels))) assert.ok(Number.isInteger(level));
      }
    }
    const core = (pace, lang) => on(pace, lang, () => contentIn(lang).unlocksById.core.locked);
    assert.ok(core('data', 'pl').endsWith('Labirynt znajdziesz w Osadzie, w Sali prób, od 30. poziomu postaci.') && core('0', 'pl').endsWith('Labirynt znajdziesz w Osadzie, w Sali prób, od 45. poziomu postaci.'));
    assert.ok(core('data', 'en').endsWith('from character level 30.') && core('0', 'en').endsWith('from character level 45.'));
  });

  test('the System tells of each module as it opens, in both languages', () => {
    const told = (pace, lang) => on(pace, lang, () => {
      const content = contentIn(lang);
      return { levels: LEVELS.slice(0, 100).flatMap((level) => e.unlockMessages(level, content).map((text) => [level, text])), classes: e.classUnlockMessages(50, content) };
    });
    const { modules } = osada;
    const own = modules.filter((module) => module.message);
    const { levels: heard, classes } = told('0', 'pl');
    // As on server 1, but for the longer explorations, which open there earlier.
    const trips = server0.unlocks.filter((unlock) => unlock.huntMinutes).map((unlock) => unlock.message);
    const rest = ({ levels: said, classes: ofClass }) => [said.filter(([, text]) => !trips.includes(text)), ofClass];
    assert.deepEqual(rest(told('1', 'pl')), rest({ levels: heard, classes }));
    for (const { level, message } of own.filter((module) => module.level)) assert.ok(heard.some(([at, text]) => at === level && text === message), message);
    assert.deepEqual(classes, [server0.unlocksById.evolution.message, own.at(-1).message]);
    assert.ok(heard.some(([level, text]) => level === 40 && text === server0.unlocksById.arena.message) && heard.some(([level, text]) => level === 20 && text.startsWith('Odblokowano Osadę. Na początek czeka tam Tablica zleceń')));
    const english = OVERLAYS.en.pace.servers[1].settlement.modules;
    const abroad = told('0', 'en');
    for (const { id, level } of own) assert.ok(level ? abroad.levels.some(([at, text]) => at === level && text === english[id].message) : abroad.classes.includes(english[id].message), id);
    // In the data alone, where the whole Osada opened at once, not a word of it.
    const was = told('data', 'pl');
    for (const { message } of own) assert.ok(![...was.levels.map(([, text]) => text), ...was.classes].includes(message));
    assert.ok(was.levels.some(([level, text]) => level === 20 && text === raw.unlocks.find((unlock) => unlock.id === 'settlement').message));
  });

  test('the page learns what opens each place, and nothing of it where the data has no pace', () => {
    const page = on('data', 'pl', publicContent);
    assert.ok(page.settlementPlaces.every((place) => !('opens' in place)) && !('freeResetBelowClass' in page));
    const slower = on('0', 'pl', publicContent);
    const seen = ({ unlocks, settlementPlaces }) => [unlocks.filter((unlock) => !unlock.id.startsWith('hunts-')), settlementPlaces];
    assert.deepEqual(seen(slower), seen(on('1', 'pl', publicContent)));
    assert.deepEqual(slower.settlementPlaces.filter((place) => !place.opens).map((place) => place.id), ['board']);
    assert.equal(slower.freeResetBelowClass, 50);
    assert.deepEqual(slower.unlocks.find((unlock) => unlock.id === 'settlement-crafts'), { id: 'settlement-crafts', name: 'Chata zielarki, Garbarnia i Kuźnia', level: 25, classLevel: undefined, condition: undefined, locked: undefined });
  });
});

describe('the rules a pace is checked by', () => {
  const VARS = { gra: { PACE: '0' }, 'wersja testowa': { PACE: '0' } };
  const problems = (change, vars = VARS) => {
    const data = structuredClone(raw);
    change(data.pace.servers[1], data);
    return checkPace(data, vars);
  };

  test('the data as it is keeps them', () => {
    assert.deepEqual(validateData(raw), []);
    assert.deepEqual(problems(() => {}), []);
  });

  test('each mistake is named', () => {
    const { modules } = osada;
    const cases = [
      [(pace) => pace.settlement.modules[0].places.push('board'), /tablica otwiera się razem z Osadą/],
      [(pace) => pace.settlement.modules[0].places.pop(), /miejsce forge jest w 0 modułach/],
      [(pace) => pace.settlement.modules[1].places.push('forge'), /miejsce forge jest w 2 modułach/],
      [(pace) => { pace.unlocks.nowhere = { level: 5 }; }, /nie ma odblokowania "nowhere"/],
      [(pace) => { pace.unlocks.skills = { level: 5 }; }, /skills nie otwiera się na poziomie postaci/],
      [(pace) => { pace.settlement.modules[0].id = 'nowhere'; delete pace.settlement.modules[0].level; }, /moduł nowhere nie ma poziomu/],
      [(pace) => { pace.freeResetUntil = 'stable'; }, /nie otwiera się na poziomie klasy/],
      [(pace) => { delete pace.mounts.pony; }, /mounts: mają tam być pony, horse, steed/],
      [(pace) => { pace.levels.hours[8].hours = 1; }, /kosztuje mniej niż poprzedni/],
      [(pace) => { pace.levels.hours.splice(-2); }, /muszą sięgać od poziomu 4 do 150, gdzie zaczyna się growth/],
      [(pace) => { pace.levels.growth[1][0] = 151; }, /serwer 1\): levels.growth musi iść po poziomach, najwyżej do 500/],
      [(pace) => { pace.unlocks.fishing.level = 5; }, /fishing otwiera się na poziomie 5, przed zakładką Profesje/],
      [(pace) => { pace.unlocks['hunts-2h'].level = 40; }, /musi wydłużać eksploracje/],
      [(pace) => { pace.harder.hell = 20; }, /przed Trudną/],
      // Server 0's own numbers, and whose openings it takes.
      [(_, data) => { data.pace.servers[0].levels.growth.at(-1)[0] = 501; }, /serwer 0\): levels.growth musi iść po poziomach, najwyżej do 500/],
      [(_, data) => { Object.assign(data.pace.servers[0].levels, { classAsToday: 10, classJoins: 10 }); }, /serwer 0\).*classAsToday/],
      [(_, data) => { data.pace.servers[0].unlocks['hunts-2h'].level = 60; }, /serwer 0\).*musi wydłużać eksploracje/],
      [(_, data) => { data.pace.servers[0].like = '7'; }, /serwer 0\): like: nie ma serwera „7”/],
      [(_, data) => { data.pace.servers[0].like = '0'; }, /serwer 0\): like: nie ma serwera „0”/],
    ];
    for (const [change, error] of cases) assert.ok(problems(change).some((problem) => error.test(problem)), `${error}: ${problems(change).join(' | ')}`);
    assert.ok(modules.length === 8);
    // The present game keeps its pace: a wrong switch stops the deployment.
    assert.match(problems(() => {}, { ...VARS, gra: { PACE: '1' } }).join(), /obecny serwer zostaje serwerem 0/);
    assert.match(problems(() => {}, { ...VARS, gra: {} }).join(), /obecny serwer zostaje serwerem 0/);
  });
});

test('every gate of the Osada on the server names a place there is', () => {
  const root = new URL('../src/server/', import.meta.url);
  let gates = 0;
  for (const file of readdirSync(root).filter((name) => name.endsWith('.js'))) {
    const code = readFileSync(new URL(file, root), 'utf8');
    if (file !== 'settlement.js' && !/import \{[^}]*\brequireOpen\b[^}]*\} from '\.\/settlement\.js'/.test(code)) continue;
    for (const [call, args] of code.matchAll(/(?<!function )\brequireOpen\(((?:[^()]|\([^()]*\))*)\)/g)) {
      const [, ...named] = args.split(/,\s*/);
      assert.equal(named.length, 1, `${file}: ${call}`);
      const [, literal] = /^'([^']+)'$/.exec(named[0]) ?? [];
      assert.ok(literal ? [...PLACES, 'settlement'].includes(literal) : /^placeOf\(/.test(named[0]), `${file}: ${call}`);
      gates += 1;
    }
  }
  assert.ok(gates > 50, `${gates} gates found`);
});
