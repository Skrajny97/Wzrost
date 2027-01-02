// The pace of the game (data/pace.json, src/engine/pace.js; DECISIONS.md,
// „Tempo serwera w jednym miejscu” and „Dwa razy wolniejsze poziomy i
// ograniczenia poziomów na serwerze 0”), on every server the same: levels about
// twice as long by one even curve (3695), and the openings of the plan the
// author accepted (3563), but for the longer explorations. The data without the
// pace (`before`) is the game as it was until 0.8.95. The server's gates are in
// test/pace-gates.test.js, and what the characters of before keep in
// test/pace-old.test.js. The names are synthetic.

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
const game = e.buildContent(e.withPace(raw, '0'));
const { settlement: osada } = raw.pace;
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
  test('any other name leaves the data untouched', () => {
    for (const id of ['data', '', '1', 'constructor', undefined]) assert.equal(e.withPace(raw, id), raw, String(id));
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

const hoursOf = (level, content) => e.xpToNext(level, content) / e.xpPerHour(level, content);
// The hours of exploring in place from the first level to `level`.
const wayTo = (level, content) => LEVELS.slice(0, level - 1).reduce((sum, one) => sum + hoursOf(one, content), 0);

describe('the pace of the game: levels about twice as long, and the openings of the accepted plan', () => {
  test('the game and the test version run it', () => {
    assert.deepEqual([varsOf().PACE, varsOf('test').PACE], ['0', '0']);
  });

  test('each level needs more than the last, by a percent that never rises, and so does a class', () => {
    for (const need of [e.xpToNext, e.classXpToNext]) {
      const needs = LEVELS.map((level) => BigInt(need(level, game)));
      for (const level of LEVELS.slice(1)) assert.ok(needs[level - 1] > needs[level - 2], `${need.name}, level ${level}`);
      for (const level of LEVELS.slice(2)) assert.ok(needs[level - 1] * needs[level - 3] <= needs[level - 2] ** 2n, `${need.name}, level ${level}`);
    }
    // Before, the levels 7 and 8 needed half as much again as the one behind them, and past the 200th the percent rose
    // to over five at the 250th: the wall.
    const most = (content, from, to) => Math.max(...LEVELS.slice(from - 1, to).map((level) => 100 * (e.xpToNext(level, content) / e.xpToNext(level - 1, content) - 1)));
    assert.deepEqual([[3, 20], [100, 300]].map(([from, to]) => [before, game].map((content) => Math.round(10 * most(content, from, to)) / 10)), [[50, 28.9], [5.3, 2.4]]);
  });

  test('no level is quicker than it was, and the way to a level takes about twice as long', () => {
    const times = (level) => hoursOf(level, game) / hoursOf(level, before);
    assert.ok(times(1) > 1 && LEVELS.slice(1).every((level) => times(level) > 1.12));
    const ways = [50, 100, 200, 250, 300, 400, 500].map((level) => Math.round((10 * wayTo(level, game)) / wayTo(level, before)) / 10);
    assert.deepEqual(ways, [1.9, 2, 2.7, 3.1, 2.1, 1.8, 1.9]);
    // The levels before the wall took nearly as long one as another, so there an even curve is dearest: about four times.
    for (const level of LEVELS.slice(189, 240)) assert.ok(times(level) > 3.3 && times(level) < 4.4, `${level}: ${times(level)}`);
    // A class's level takes the same hours, in its own XP.
    for (const level of LEVELS) assert.equal(e.classXpToNext(level, game), e.xpToNext(level, game) * 0.6, `class ${level}`);
  });

  test('the first exploration still ends the first level, and the first skill is within the first day', () => {
    // The narrator leads from the first report to the Statystyki, open from level 2: the first exploration has to bring it.
    for (const { id: classId } of game.classes) {
      const character = newCharacter(classId, { level: 1, classLevel: 1 });
      const area = game.areasById['windfalls-edge'];
      const { maxHp } = e.playerCombatant({ character, equipped: [], name: 'Mira', area }, game);
      const { result, xp } = e.simulateHunt({ character, equipped: [], hp: maxHp, name: 'Mira', areaId: area.id, minutes: 30, seed: `first:${classId}` }, game);
      assert.ok(result === 'success' && xp >= e.xpToNext(1, game) && xp < e.xpToNext(1, game) + e.xpToNext(2, game), `${classId}: ${xp} XP`);
    }
    // Whoever looks in four times a day gathers most of the first day's XP at the second place, open from the sixth level (the
    // model of two players, DECISIONS.md): with these sums the skill comes after 15 hours, also with less haste than there.
    const sum = (need, to) => LEVELS.slice(0, to - 1).reduce((all, level) => all + need(level, game), 0);
    assert.ok(sum(e.xpToNext, 6) <= 2975 && sum(e.classXpToNext, 10) <= 6096, `${sum(e.xpToNext, 6)}, ${sum(e.classXpToNext, 10)}`);
  });

  test('everything opens where the plan says, the Osada in modules, and the longer explorations where they did', () => {
    const was = openings(before);
    assert.deepEqual(openings(game), {
      ...was,
      unlocks: {
        ...was.unlocks,
        mining: 15, jewelcrafting: 15, fishing: 20, farming: 20, cooking: 20, arena: 40, guild: 15, labyrinth: 45,
        'settlement-crafts': 25, 'settlement-tavern': 30, 'settlement-market': 35, 'settlement-trials': 45, 'settlement-stable': 50, 'settlement-hermitage': 'class 50',
      },
      places: {
        board: 20, herbalist: 25, tannery: 25, forge: 25, tavern: 30, casino: 30, market: 30, enchanter: 35, arena: 40, 'trial-hall': 45, stable: 50, hermitage: 'class 50', oak: 100,
      },
      professions: { herbalism: 10, alchemy: 10, crafting: 15, mining: 15, jewelcrafting: 15, fishing: 20, farming: 20, cooking: 20 },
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

  test('what has gone up keeps the level it opened at', () => {
    const kept = Object.fromEntries(game.unlocks.filter((unlock) => unlock.before !== undefined).map((unlock) => [unlock.id, unlock.before]));
    assert.deepEqual(kept, {
      'settlement-crafts': 20, 'settlement-tavern': 20, 'settlement-market': 20, 'settlement-trials': 20, 'settlement-stable': 20, 'settlement-hermitage': 20, arena: 25, labyrinth: 30,
    });
    assert.deepEqual([game.balance.challenge.hard.before, game.balance.challenge.hell.before, game.cards.live.before, ...game.settlement.stable.mounts.map((mount) => mount.before)], [10, 10, 20, 20, 50, 100]);
    // Whoever had that level on the day of the change has the thing open, below its new level and above it.
    const open = (level, was) => {
      const who = { level, classLevel: level, kept: was };
      return {
        places: PLACES.filter((id) => e.placeUnlocked(id, who, game)).length,
        arena: e.isUnlocked('arena', level, game, level, was),
        labyrinth: e.isUnlocked('labyrinth', level, game, level, was),
        harder: [true, 'hell'].map((hard) => e.challengeOpen(hard, who, game)),
        mounts: game.settlement.stable.mounts.filter((mount) => e.reached(mount, who)).length,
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
    for (const id of ['towers', 'oak', 'party']) assert.equal(e.isUnlocked(id, 1, game, 1, 500), false, id);
  });

  test('nothing but the need reads the new levels', () => {
    // Whatever a fight, a reward or a place is counted by stays.
    for (const level of LEVELS) {
      const [was, now] = [before, game].map((content) => [e.gearLevel(level, content), e.huntingHours(level, content), e.xpPerHour(level, content)]);
      assert.deepEqual(now, was, `level ${level}`);
    }
    // The hundredth level after 1178 hours of exploring in place of 596.
    assert.deepEqual([before, game].map((content) => Math.round(wayTo(100, content))), [596, 1178]);
  });

  test('a faint takes and the Plac treningowy gives what they did', () => {
    const plan = { hours: 4, share: 0.25, levelShare: 0.04 };
    for (const level of LEVELS) {
      assert.equal(e.faintPenalty(level, Infinity, game), e.faintPenalty(level, Infinity, before), `level ${level}`);
      assert.equal(e.trainingXp(level, level + 5, plan, game), e.trainingXp(level, level + 5, plan, before), `level ${level}`);
    }
    // The yard's page tells the true share of a level here.
    const share = (content) => e.trainingLevelShare(60, 1000, content);
    assert.ok(Math.abs(share(before) / share(game) - 1.93) < 0.02);
    // And so does the building's own line, whatever level its owner's class is.
    const yard = (content, classLevel) => /co najmniej (\S+) poziomu klasy/.exec(e.effectText(content.buildingsById['training-yard'], 10, content, { classLevel }))[1];
    assert.deepEqual([before, game].map((content) => yard(content, 60)), ['10%', '5,2%']);
    assert.deepEqual([10, 60, 200, 300].map((classLevel) => yard(game, classLevel)), ['7%', '5,2%', '2,4%', '7,6%']);
  });

  test('an exploration is the same fight for the same reward as before', () => {
    for (const [classId, level] of [['warrior', 26], ['mage', 40], ['shadow', 90]]) {
      const character = newCharacter(classId, { level, classLevel: level + 4 });
      const area = before.areas.filter((one) => one.minLevel <= level).at(-1);
      const walk = (content) => {
        const equipped = [];
        const { maxHp } = e.playerCombatant({ character, equipped, name: 'Mściwoj', area }, content);
        return e.simulateHunt({ character, equipped, hp: maxHp, name: 'Mściwoj', areaId: area.id, minutes: 60, seed: `pace:${classId}`, potions: { 'healing-potion': 5 } }, content);
      };
      assert.deepEqual(walk(game), walk(before), `${classId} ${level}`);
    }
  });

  test('the professions go as many times slower as the levels, and the extra chests end with the first hours', () => {
    assert.deepEqual([before, game].map((content) => [...new Set(content.professions.map((profession) => profession.levelMinutes))]), [[10], [20]]);
    // A character has found as many items by its twentieth level as before: twice as long at a level, extra chests for half as many.
    assert.deepEqual([1, 7, 8, 9, 10, 11, 12, 25].map((level) => Number(e.youngChestFactor(level, game).toFixed(3))), [4, 4, 3.4, 2.8, 2.2, 1.6, 1, 1]);
  });

  test('the rewards give no goods of a profession still closed', () => {
    const kinds = (content, level) => {
      const goods = Array.from({ length: 60 }, (_, seed) => e.rewardGoods({ level, pieces: 6, seed }, content));
      const keys = (store) => goods.flatMap((one) => Object.keys(one[store]));
      const groups = new Set(keys('pantry').map((id) => content.pantryById[id].group));
      return [keys('herbs').length > 0 && 'herb', ...['fish', 'crop', 'dish'].filter((group) => groups.has(group)), keys('potions').length > 0 && 'potion'].filter(Boolean);
    };
    const all = ['herb', 'fish', 'crop', 'dish', 'potion'];
    assert.deepEqual([9, 10, 19, 20].map((level) => kinds(game, level)), [[], ['herb', 'potion'], ['herb', 'potion'], all]);
    // Before, whatever a character of the level would know.
    assert.deepEqual([5, 19].map((level) => kinds(before, level)), [all, all]);
    const drawn = (content, level) => e.questRewardKinds('weekly', { level, classLevel: level }, content).map(([kind]) => kind);
    assert.deepEqual([9, 10, 14, 15].map((level) => ['herb', 'mineral'].filter((kind) => drawn(game, level).includes(kind))), [[], ['herb'], ['herb'], ['herb', 'mineral']]);
    assert.deepEqual(drawn(before, 3), ['gold', 'resource', 'part', 'herb', 'mineral', 'material', 'scroll']);
  });

  test('no event comes from a resident nobody can have met yet', () => {
    const events = (content, strangers) => {
      const met = new Set(content.areas.flatMap((area) => e.eventsIn(area.id, false, content, true, [], strangers).map((event) => event.id)));
      return ['stuck-merchant', 'bog-herbalist', 'star-iron', 'refugees'].filter((id) => met.has(id));
    };
    assert.deepEqual(events(before, []), ['stuck-merchant', 'bog-herbalist', 'star-iron', 'refugees']);
    assert.deepEqual(events(game, ['merchant', 'smith']), ['bog-herbalist', 'refugees']);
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
  assert.deepEqual([14, 15, 20, 29, 30, 39, 40, 44, 45].map((level) => asked('0', level)), [
    [], ['mineAny'], ['wanted', 'mineAny', 'fishAny'], ['wanted', 'mineAny', 'fishAny'],
    ['wanted', 'cards', 'mineAny', 'fishAny'], ['wanted', 'cards', 'mineAny', 'fishAny'],
    ['wanted', 'cards', 'arena', 'mineAny', 'fishAny'], ['wanted', 'cards', 'arena', 'mineAny', 'fishAny'], FOR,
  ]);
  const was = [[19, []], [20, ['wanted', 'cards']], [24, ['wanted', 'cards']], [25, ['wanted', 'cards', 'arena', 'mineAny', 'fishAny']], [29, ['wanted', 'cards', 'arena', 'mineAny', 'fishAny']], [30, FOR]];
  assert.deepEqual(was.map(([level]) => asked('data', level)), was.map(([, kinds]) => kinds));
  // Of a character of before, for all it had then, with the works that open earlier now besides.
  assert.deepEqual([20, 25, 30].map((level) => asked('0', level, level)), [['wanted', 'cards', 'mineAny', 'fishAny'], ['wanted', 'cards', 'arena', 'mineAny', 'fishAny'], FOR]);
});

describe('the words', () => {
  const strings = (value) => (typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(strings) : []);

  test('every level a text names is put in', () => {
    for (const pace of ['data', '0']) {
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
    for (const { level, message } of own.filter((module) => module.level)) assert.ok(heard.some(([at, text]) => at === level && text === message), message);
    assert.deepEqual(classes, [game.unlocksById.evolution.message, own.at(-1).message]);
    assert.ok(heard.some(([level, text]) => level === 40 && text === game.unlocksById.arena.message) && heard.some(([level, text]) => level === 20 && text.startsWith('Odblokowano Osadę. Na początek czeka tam Tablica zleceń')));
    const english = OVERLAYS.en.pace.settlement.modules;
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
    assert.deepEqual(slower.settlementPlaces.filter((place) => !place.opens).map((place) => place.id), ['board']);
    assert.equal(slower.freeResetBelowClass, 50);
    assert.deepEqual(slower.unlocks.find((unlock) => unlock.id === 'settlement-crafts'), { id: 'settlement-crafts', name: 'Chata zielarki, Garbarnia i Kuźnia', level: 25, classLevel: undefined, condition: undefined, locked: undefined });
  });
});

describe('the rules a pace is checked by', () => {
  const VARS = { gra: { PACE: '0' }, 'wersja testowa': { PACE: '0' } };
  const problems = (change, vars = VARS) => {
    const data = structuredClone(raw);
    change(data.pace, data);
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
      [(pace) => { pace.levels.xp[8] = 9; }, /9\. poziom postaci nie kosztuje więcej niż poprzedni/],
      [(pace) => { pace.levels.xp.pop(); }, /pace\.json: levels\.xp ma 499 liczb, a poziomów jest 500/],
      [(pace) => { pace.levels.xp[30] += 5000; }, /pace\.json: 31\. poziom postaci drożeje o większy procent niż poprzedni/],
      [(pace) => { pace.unlocks.fishing.level = 5; }, /fishing otwiera się na poziomie 5, przed zakładką Profesje/],
      [(pace) => { pace.unlocks['hunts-2h'] = { level: 60 }; }, /musi wydłużać eksploracje/],
      [(pace) => { pace.harder.hell = 20; }, /przed Trudną/],
    ];
    for (const [change, error] of cases) assert.ok(problems(change).some((problem) => error.test(problem)), `${error}: ${problems(change).join(' | ')}`);
    assert.ok(modules.length === 8);
    // The game keeps its pace: a wrong switch stops the deployment.
    assert.match(problems(() => {}, { ...VARS, gra: { PACE: 'data' } }).join(), /a gra idzie tempem „0”/);
    assert.match(problems(() => {}, { ...VARS, gra: {} }).join(), /a gra idzie tempem „0”/);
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
