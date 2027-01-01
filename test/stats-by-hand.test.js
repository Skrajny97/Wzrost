// The points of the statistics given by the player (STATS_BY_HAND;
// DECISIONS.md, „Rozdawanie punktów od nowa”, the author's words of
// 22.12.2026): on the day of the change every character gives all its points
// anew before anything else of the game, by the sliders or by its class, once
// no exploration is under way; the server refuses the rest meanwhile. The
// numbers of the rule come from the engine and the data, never from here.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { autoDistribute, createRng, earnedPoints, generateItem, levelUpMessages, mainStatsOf, ownStatsOf, pointsMissing, statSentence } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const DAY = 24 * 3600000;
const sum = (points) => Object.values(points).reduce((total, value) => total + value, 0);
const counted = (classId, level, classLevel, evolution = null) => ({ classId, evolution, level, classLevel, points: {}, professions: {}, skills: {}, position: 'front' });

describe('what the screens of the points tell (engine)', () => {
  test('each class has two main stats at least, all its own, and a sentence for every stat', () => {
    for (const cls of content.classes) {
      const character = counted(cls.id, 50, 40);
      const own = ownStatsOf(character, content);
      const main = mainStatsOf(character, content);
      assert.ok(main.length >= 2, cls.id);
      for (const stat of main) assert.ok(own.includes(stat), `${cls.id} ${stat}`);
      for (const stat of content.statIds) assert.ok(statSentence(stat, character, content).length > 0, `${cls.id} ${stat}`);
    }
    // In the class's words, and otherwise outside it.
    const { main, mainQuick, mainFast, mainKeen, mainDeft, mainMana, mainSummons, texts } = content.statPoints;
    assert.equal(statSentence('strength', counted('warrior', 50, 40), content), main);
    assert.equal(statSentence('dexterity', counted('archer', 50, 40), content), mainQuick);
    // A side one names the main one, which strengthens the same more (the
    // author, 24.12.2026).
    assert.equal(statSentence('strength', counted('mage', 50, 40), content), texts.strength.side.replace('{main}', 'Intelekt'));
    assert.equal(statSentence('intellect', counted('warrior', 50, 40), content), texts.intellect.side.replace('{main}', 'Siła'));
    for (const text of [texts.strength.side, texts.intellect.side]) assert.ok(text.includes('{main}'), text);
    assert.equal(statSentence('endurance', counted('warrior', 50, 40), content), texts.endurance.own);
    assert.equal(statSentence('endurance', counted('mage', 50, 40), content), texts.endurance.side);
    // Mądrość gives each class something else, and the summons of a Druid
    // have their HP from the mana.
    assert.equal(statSentence('wisdom', counted('mage', 50, 40), content), texts.wisdom.mage);
    assert.equal(statSentence('wisdom', counted('cleric', 50, 40), content), texts.wisdom.cleric);
    assert.equal(statSentence('wisdom', counted('archer', 50, 40), content), texts.wisdom.side);
    assert.equal(statSentence('wisdom', counted('mage', 230, 210, 'archdruid'), content), texts.wisdom.summons);
    // A form that hits with another stat has it in the old one's place, its
    // speed and its dodge too.
    assert.equal(statSentence('intellect', counted('archer', 90, 90, 'storm-archer'), content), mainQuick);
    assert.equal(statSentence('strength', counted('archer', 90, 90, 'hunter'), content), mainKeen);
    // From the second evolution on the main one gives a part of what the
    // second one of the class does (1.01.2027): its critical hits, its speed,
    // what its summons strike with; a Łowca's Siła the critical hits at once,
    // a Mag's Intelekt the speed, an Arkanista's the mana too.
    assert.equal(statSentence('intellect', counted('archer', 120, 110, 'thunder-lord'), content), mainKeen);
    assert.equal(statSentence('dexterity', counted('shadow', 120, 110, 'kingslayer'), content), mainKeen);
    assert.equal(statSentence('strength', counted('warrior', 120, 110, 'arena-champion'), content), mainDeft);
    assert.equal(statSentence('strength', counted('warrior', 120, 110, 'berserker'), content), main);
    assert.equal(statSentence('strength', counted('cleric', 120, 110, 'grand-inquisitor'), content), mainFast);
    assert.equal(statSentence('strength', counted('archer', 120, 110, 'master-hunter'), content), `${mainKeen} ${mainSummons}`);
    assert.equal(statSentence('intellect', counted('mage', 60, 60, 'arcanist'), content), `${mainFast} ${mainMana}`);
    assert.equal(statSentence('intellect', counted('mage', 60, 60, 'ice-lord'), content), mainFast);
    assert.equal(statSentence('intellect', counted('cleric', 60, 60, 'healer'), content), main);
    assert.equal(statSentence('intellect', counted('mage', 230, 210, 'archdruid'), content), `${mainFast} ${mainMana}`);
    assert.equal(statSentence('dexterity', counted('warrior', 120, 110, 'gladiator'), content), texts.dexterity.own);
  });

  test('nobody has fewer points after the change than before it: the difference is added (3335)', () => {
    const { before } = content.statPoints;
    for (const [classId, evolution, level, classLevel] of [['warrior', null, 12, 13], ['cleric', 'saint', 300, 290], ['mage', null, 10, 45], ['warrior', 'berserker', 60, 150], ['shadow', null, 2, 2]]) {
      const character = counted(classId, level, classLevel, evolution);
      const stages = [50, 100, 200, 300, 400];
      const grew = Array.from({ length: classLevel - 1 }, (_, index) => before.growth[classId][evolution ? stages.filter((at) => index + 2 > at).length : 0]).reduce((all, value) => all + value, 0);
      const was = grew + before.level * (level - 1) + before.classLevel * (classLevel - 1);
      const grows = (form) => sum((form ? content.evolutionsById[form] : content.classesById[classId]).growth);
      const line = [];
      for (let form = evolution; form; form = content.evolutionsById[form].from ?? null) line.unshift(form);
      const now = Array.from({ length: classLevel - 1 }, (_, index) => grows([null, ...line][evolution ? stages.filter((at) => index + 2 > at).length : 0])).reduce((all, value) => all + value, 0) + earnedPoints(character, content);
      assert.equal(pointsMissing(character, content), Math.max(0, was - now), `${classId} ${level}/${classLevel}`);
    }
  });

  test('a level says how many points it gave, and that they went out by themselves', () => {
    const character = { ...counted('warrior', 30, 20), appearance: 'male' };
    const gained = earnedPoints({ ...character, level: 31 }, content) - earnedPoints(character, content);
    assert.ok(levelUpMessages(character, { level: 31 }, content).some((line) => line.includes(`+${gained}`)));
    assert.ok(levelUpMessages({ ...character, autoPoints: true }, { level: 31 }, content).some((line) => line.includes('Rozdały się same')));
  });
});

describe('without the switch', () => {
  const { call, signUp } = useServer();
  test('nothing of it: no word of it in the character, no way to give anew', async () => {
    const { cookie } = await signUp('dawna');
    await call('POST', '/api/character', { cookie, body: { name: 'Dawna', classId: 'warrior', appearance: 'female' } });
    assert.equal((await call('GET', '/api/character', { cookie })).data.character.giving, undefined);
    assert.equal((await call('POST', '/api/character/points/anew', { cookie, body: { auto: true } })).status, 404);
    assert.equal((await call('POST', '/api/character/points/auto-always', { cookie, body: { on: true } })).status, 404);
  });
});

describe('the points given anew', () => {
  const { call, db, signUp } = useServer({ STATS_BY_HAND: 'on', TEST_CLOCK: 'on', SETTLEMENT: 'on', PROFESSIONS: 'on', CRAFTING: 'on' });
  let cookie;
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  const character = async (options = {}) => (await call('GET', '/api/character', { cookie, ...options })).data.character;
  const stored = async (name = 'Jagna') => JSON.parse((await first('SELECT points FROM characters WHERE name = ?', name)).points);
  const give = (body, options = {}) => call('POST', '/api/character/points/anew', { cookie, body, ...options });
  // A character as the change finds it: its levels, and points given before.
  const before = (level, points, more = '') => run(`UPDATE characters SET level = ?, class_level = ?, points = ?, hp = 1000000, tutorial = NULL${more} WHERE name = 'Jagna'`, level, Math.max(1, level - 5), JSON.stringify(points));

  beforeEach(async () => {
    ({ cookie } = await signUp('jagna'));
    await call('POST', '/api/character', { cookie, body: { name: 'Jagna', classId: 'cleric', appearance: 'female' } });
  });

  test('come before anything else: every action is refused, on the server too, but the account, the FAQ and the giving itself', async () => {
    await before(60, { wisdom: 100 });
    const asked = await character();
    assert.equal(asked.giving.anew.when, 'now');
    assert.equal(asked.giving.anew.points, earnedPoints({ ...counted('cleric', 60, 55) }, content) + pointsMissing(counted('cleric', 60, 55), content));
    // Until then the class spreads them all.
    assert.equal(asked.freePoints, 0);
    assert.equal(asked.canResetPoints, false);
    for (const [method, path, body] of [
      ['POST', '/api/hunts', { areaId: content.areas[0].id, minutes: 15 }],
      ['POST', '/api/hunts/quick', { areaId: content.areas[0].id }],
      ['POST', '/api/chat', { channel: 'global', text: 'hej' }],
      ['POST', '/api/camp/build', { buildingId: 'tent' }],
      ['POST', '/api/character/points', { points: { will: 1 } }],
      ['POST', '/api/character/points/auto', undefined],
      ['POST', '/api/character/points/reset', undefined],
      ['POST', '/api/character/points/auto-always', { on: true }],
      ['POST', '/api/professions/gather', { herbId: 'mint', minutes: 15 }],
      ['POST', '/api/items/sell', { ids: [1] }],
      ['POST', '/api/evolution', { evolutionId: 'healer' }],
      ['POST', '/api/quests/claim-all', {}],
      ['GET', '/api/settlement'],
      ['GET', '/api/market/screen?screen=items'],
      ['GET', '/api/hunts/options'],
      ['GET', '/api/chat'],
      ['GET', '/api/encyclopedia'],
    ]) {
      const answer = await call(method, path, { cookie, body });
      assert.equal(answer.data.error?.code, 'points_first', `${method} ${path} ${JSON.stringify(answer.data).slice(0, 120)}`);
      assert.equal(answer.status, 409);
    }
    for (const [method, path, body] of [
      ['GET', '/api/character'],
      ['GET', '/api/me'],
      ['GET', '/api/content'],
      ['GET', '/api/faq'],
      ['GET', '/api/characters'],
      ['GET', '/api/reports'],
      ['POST', '/api/character/points/preview', { points: { will: 5 } }],
    ]) assert.equal((await call(method, path, { cookie, body })).status, 200, `${method} ${path}`);
  });

  test('by the sliders: all of them and no more, in whole numbers of the stats there are, once', async () => {
    await before(60, { wisdom: 100 });
    const { points: pool } = (await character()).giving.anew;
    const code = async (points) => (await give({ points })).data.error?.code;
    assert.equal(await code({ wisdom: pool - 1 }), 'points_left');
    assert.equal(await code({}), 'points_left');
    assert.equal(await code({ wisdom: pool + 1 }), 'not_enough_points');
    for (const points of [{ wisdom: pool + 1, will: -1 }, { luck: pool }, { wisdom: `${pool}` }, { wisdom: pool - 0.5, will: 0.5 }, { constructor: pool }, [pool], null]) assert.equal(await code(points), 'invalid_points', JSON.stringify(points));
    assert.equal((await stored()).anew, undefined);
    const done = await give({ points: { wisdom: pool - 10, will: 10 } });
    assert.equal(done.status, 200, JSON.stringify(done.data));
    assert.equal(done.data.character.giving.anew, null);
    assert.equal(done.data.character.freePoints, 0);
    assert.equal(done.data.character.stats.find((stat) => stat.id === 'will').sources.character, 10);
    // Kept beside the old ones, which stay as they were.
    const kept = await stored();
    assert.equal(kept.wisdom, 100);
    assert.deepEqual(kept.anew.points, { wisdom: pool - 10, will: 10 });
    // Not twice.
    const again = await give({ points: { vitality: pool } });
    assert.equal(again.status, 409);
    assert.equal(again.data.error.code, 'points_given');
    assert.deepEqual((await stored()).anew.points, { wisdom: pool - 10, will: 10 });
    // And the game goes on.
    assert.notEqual((await call('GET', '/api/settlement', { cookie })).data.error?.code, 'points_first');
  });

  test('two at once from two devices give them once', async () => {
    await before(60, { wisdom: 100 });
    const { points: pool } = (await character()).giving.anew;
    const answers = await Promise.all([give({ points: { wisdom: pool } }), give({ points: { vitality: pool } }), give({ auto: true })]);
    assert.equal(answers.filter((answer) => answer.status === 200).length, 1, JSON.stringify(answers.map((answer) => answer.data.error?.code)));
    assert.equal(sum((await stored()).anew.points), pool);
  });

  test('by the class at a tap: the same as it counted with until then', async () => {
    await before(60, { strength: 300 });
    const asked = await character();
    const { data } = await give({ auto: true });
    const pool = asked.giving.anew.points;
    assert.deepEqual((await stored()).anew.points, autoDistribute({ ...counted('cleric', 60, 55), bonusPoints: pool - earnedPoints(counted('cleric', 60, 55), content) }, content));
    assert.deepEqual(data.character.stats, asked.stats);
    assert.deepEqual(data.character.combat, asked.combat);
  });

  test('others meet the character with its points spread by the class until it comes', async () => {
    await before(60, { strength: 300 });
    const { cookie: other } = await signUp('sasiadka');
    await call('POST', '/api/character', { cookie: other, body: { name: 'Sasiadka', classId: 'mage', appearance: 'female' } });
    const seen = async () => (await call('GET', '/api/profile/Jagna', { cookie: other })).data.profile;
    const waiting = await seen();
    await give({ auto: true });
    assert.deepEqual((await seen()).stats ?? (await seen()).combat, waiting.stats ?? waiting.combat);
  });

  test('wait for the exploration under way, and then for its loot, which ends by what it set out with', async () => {
    const now = Date.now();
    // Set out before the change, with the points of then.
    await before(60, { anew: { points: {} } });
    const start = await call('POST', '/api/hunts', { cookie, body: { areaId: content.areas[0].id, minutes: 15 }, now });
    assert.equal(start.status, 201, JSON.stringify(start.data).slice(0, 200));
    const kept = JSON.parse((await first('SELECT hunt FROM hunt_runs')).hunt);
    await run("UPDATE characters SET points = '{\"wisdom\":100}' WHERE name = 'Jagna'");
    const away = await character({ now: now + 60000 });
    assert.equal(away.giving.anew.when, 'trip');
    assert.equal((await give({ auto: true }, { now: now + 60000 })).data.error.code, 'busy');
    // The rest of the game goes on meanwhile.
    assert.equal((await call('GET', '/api/settlement', { cookie, now: now + 60000 })).data.error?.code === 'points_first', false);
    const after = now + 3600000;
    assert.equal((await character({ now: after })).giving.anew.when, 'loot');
    assert.equal((await call('POST', '/api/camp/collect', { cookie, now: after })).data.error.code, 'loot_first');
    assert.equal((await give({ auto: true }, { now: after })).data.error.code, 'loot_first');
    const claimed = await call('POST', '/api/hunts/claim', { cookie, now: after });
    assert.equal(claimed.status, 200, JSON.stringify(claimed.data).slice(0, 300));
    assert.equal(claimed.data.report.fights.length, kept.fights.length);
    assert.equal(claimed.data.report.summary.gold, kept.gold);
    assert.equal(claimed.data.character.giving.anew.when, 'now');
    // The report stays to be read.
    assert.equal((await call('GET', `/api/reports/${claimed.data.report.id}`, { cookie, now: after })).status, 200);
    assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: content.areas[0].id, minutes: 15 }, now: after })).data.error.code, 'points_first');
    assert.equal((await give({ auto: true }, { now: after })).status, 200);
  });

  test('not in the simplified mode: they go by the class without a window, and stay so when it is switched off', async () => {
    await before(60, { strength: 300 }, ", prefs = '{\"simple\":true}'");
    const simple = await character();
    assert.equal(simple.giving.anew, null);
    assert.equal(simple.freePoints, 0);
    const { anew, strength } = await stored();
    assert.equal(strength, 300);
    assert.ok(sum(anew.points) > 0);
    const off = await call('POST', '/api/character/simple', { cookie, body: { on: false } });
    assert.equal(off.data.character.giving.anew, null);
    assert.equal(off.data.character.freePoints, 0);
    assert.deepEqual(off.data.character.stats, simple.stats);
  });

  test('not for a new character, a low one that never gave any, nor in the introduction', async () => {
    // New: its points wait as after any level, and it knows today's advice.
    assert.deepEqual(await stored(), { anew: { points: {}, advice: 3 } });
    await run("UPDATE characters SET level = 4 WHERE name = 'Jagna'");
    const fresh = await character();
    assert.equal(fresh.giving.anew, null);
    assert.ok(fresh.freePoints > 0);
    // From before the change, never given any.
    await before(4, {});
    const low = await character();
    assert.equal(low.giving.anew, null);
    assert.ok(low.freePoints > 0);
    // Higher up it is asked all the same.
    await before(content.statPoints.quietTo + 1, {});
    assert.equal((await character()).giving.anew.when, 'now');
    // In the introduction, with points given: they go by the class.
    await before(3, { wisdom: 8 });
    await run("UPDATE characters SET tutorial = '[\"welcome\"]' WHERE name = 'Jagna'");
    const learning = await character();
    assert.equal(learning.giving.anew, null);
    assert.equal(learning.freePoints, 0);
  });

  test('every day the points may wait, and a level brings more', async () => {
    await before(60, { wisdom: 1 });
    await give({ auto: true });
    await run("UPDATE characters SET level = 62 WHERE name = 'Jagna'");
    const up = await character();
    const each = up.giving.each;
    assert.equal(up.freePoints, 2 * each);
    const spent = await call('POST', '/api/character/points', { cookie, body: { points: { will: each } } });
    assert.equal(spent.data.character.freePoints, each);
    // What the sliders show: the numbers with the points beside those of now.
    const { data } = await call('POST', '/api/character/points/preview', { cookie, body: { points: { vitality: each } } });
    const hp = data.values.find((one) => one.id === 'maxHp');
    assert.ok(hp.value > hp.from);
    assert.equal(hp.from, spent.data.character.maxHp);
    // „Wyzeruj punkty”, with a Zwój Niepamięci, gives back every point.
    await run("UPDATE characters SET oblivion_scrolls = 1 WHERE name = 'Jagna'");
    const reset = await call('POST', '/api/character/points/reset', { cookie });
    assert.equal(reset.data.character.giving.anew, null);
assert.equal(reset.data.character.freePoints, up.freePoints + up.stats.reduce((all, stat) => all + stat.sources.character, 0));
  });

  test('„Rozdawaj punkty automatycznie”: by the class after every level, until it is switched off or the points taken back', async () => {
    await before(60, { wisdom: 1 });
    await give({ auto: true });
    const on = await call('POST', '/api/character/points/auto-always', { cookie, body: { on: true } });
    assert.equal(on.data.character.giving.auto, true);
    await run("UPDATE characters SET level = 62 WHERE name = 'Jagna'");
    const up = await character();
    assert.equal(up.freePoints, 0);
    const off = await call('POST', '/api/character/points/auto-always', { cookie, body: { on: false } });
    assert.equal(off.data.character.giving.auto, false);
    assert.equal(off.data.character.freePoints, 0);
    assert.deepEqual(off.data.character.stats, up.stats);
    await call('POST', '/api/character/points/auto-always', { cookie, body: { on: true } });
    await run("UPDATE characters SET oblivion_scrolls = 1 WHERE name = 'Jagna'");
    const back = await call('POST', '/api/character/points/reset', { cookie });
    assert.equal(back.data.character.giving.auto, false);
    assert.ok(back.data.character.freePoints > 0);
  });

  // 23.12.2026: what „Rozdaj według klasy” suggests changed for some lines.
  test('where the game gives the points itself, those spread by the suggestion before go out by today\'s; a spread of one\'s own stays', async () => {
    const points = { intellect: 330, vitality: 330, wisdom: 220, endurance: 110, will: 110 };
    const now = { ...counted('cleric', 80, 45), points: {}, bonusPoints: 0 };
    const all = earnedPoints(now, content);
    const old = Object.fromEntries(Object.entries(points).map(([stat, value]) => [stat, Math.floor((value * all) / 1100)]));
    const put = (kept, prefs) => run(`UPDATE characters SET level = 80, class_level = 45, points = '${JSON.stringify({ anew: { points: kept } })}', prefs = '${JSON.stringify(prefs)}' WHERE name = 'Jagna'`);
    const given = async () => Object.fromEntries((await character()).stats.map((stat) => [stat.id, stat.sources.character]).filter(([, value]) => value > 0));
    const today = autoDistribute(now, content);
    for (const prefs of [{ simple: true }, { autoPoints: true }]) {
      await put(old, prefs);
      assert.deepEqual(await given(), today, JSON.stringify(prefs));
      // By hand, or nobody asked the game to: as they were.
      const own = { vitality: all - 100, wisdom: 100 };
      await put(own, prefs);
      assert.deepEqual(await given(), own);
    }
    // Given by hand as the game said before: as many as were given, as it
    // says today.
    await put(old, {});
    assert.deepEqual(await given(), autoDistribute({ ...now, bonusPoints: sum(old) - all }, content));
  });

  // The author's rule of 12.12.2026, „obniżasz jedno a podwyższasz drugie”: a
  // Wojownik who gave the points by hand just as the game advised must not
  // log in to weaker blows because the advice was wrong.
  test("points given by hand as the game suggested before go over to today's suggestion, once, and the page says so", async () => {
    await run("UPDATE characters SET class_id = 'warrior' WHERE name = 'Jagna'");
    const [former] = content.statPoints.before.spread.warrior;
    const base = { ...counted('warrior', 80, 45), points: {}, bonusPoints: 0 };
    const all = earnedPoints(base, content);
    const some = all - 40;
    const parts = Object.values(former).reduce((total, value) => total + value, 0);
    const old = Object.fromEntries(Object.entries(former).map(([stat, value]) => [stat, Math.round((value * some) / parts)]));
    const put = (kept, extra = {}) => run(`UPDATE characters SET level = 80, class_level = 45, prefs = '{}', points = '${JSON.stringify({ anew: { points: kept, ...extra } })}' WHERE name = 'Jagna'`);
    const given = (one) => Object.fromEntries(one.stats.map((stat) => [stat.id, stat.sources.character]).filter(([, value]) => value > 0));

    await put(old);
    const moved = await character();
    const free = all - sum(old);
    assert.equal(moved.giving.moved, true);
    assert.equal(sum(given(moved)), sum(old), 'as many as were given');
    assert.equal(moved.freePoints, free, 'the free ones stay free');
    assert.equal(given(moved).will ?? 0, 0, 'today nothing in Wola');
    assert.deepEqual(given(moved), autoDistribute({ ...base, bonusPoints: -free }, content));
    assert.deepEqual((await stored()).anew.points, old, 'nothing is written by looking');

    // The next points the player gives keep it all as it stands.
    const gave = await call('POST', '/api/character/points', { cookie, body: { points: { will: 3 } } });
    assert.equal(gave.status, 200, JSON.stringify(gave.data).slice(0, 200));
    assert.deepEqual(given(gave.data.character), { ...given(moved), will: 3 });
    assert.equal(gave.data.character.giving.moved, false);
    assert.equal((await stored()).anew.advice, 3);

    // Given since then, the same old spread is the player's own choice.
    await put(old, { advice: 3 });
    const chosen = await character();
    assert.deepEqual(given(chosen), old);
    assert.equal(chosen.giving.moved, false);
    // And a spread of one's own is never touched.
    const own = { strength: some - 100, dexterity: 100 };
    await put(own);
    assert.deepEqual(given(await character()), own);
    assert.equal((await character()).giving.moved, false);

    // 1.01.2027: past the first evolution most points go into the main
    // statistic, so those given 4 : 4 : 2 under the advice before go over too;
    // the Strażnik's line keeps it (and the two that heal), as everybody
    // before the evolution.
    const evolve = (evolution, kept, extra = {}) => run(`UPDATE characters SET level = 80, class_level = ${evolution && content.evolutionsById[evolution].from ? 110 : 60}, evolution = ${evolution ? `'${evolution}'` : 'NULL'}, prefs = '{}', points = '${JSON.stringify({ anew: { points: kept, ...extra } })}' WHERE name = 'Jagna'`);
    const even = { strength: 440, vitality: 440, endurance: 220 };
    for (const [evolution, then] of [['barbarian', { strength: 550, vitality: 330, endurance: 220 }], ['berserker', { strength: 660, vitality: 220, endurance: 220 }], ['guardian', null], ['bastion', null], [null, null]]) {
      await evolve(evolution, even, { advice: 2 });
      const now = await character();
      assert.equal(now.giving.moved, Boolean(then), `${evolution}`);
      assert.deepEqual(given(now), then ?? even, `${evolution}`);
    }
    await evolve('barbarian', even, { advice: 3 });
    assert.deepEqual(given(await character()), even, 'given since then, it is the player’s own choice');
  });

  // The audit of 23.12.2026: the mode counted today's suggestion and kept
  // the one before, so leaving it put the points back, without a word.
  test('the simplified mode keeps the points as it counted them: leaving it does not put them back on the suggestion before', async () => {
    const points = { intellect: 330, vitality: 330, wisdom: 220, endurance: 110, will: 110 };
    const now = { ...counted('cleric', 80, 45), points: {}, bonusPoints: 0 };
    const all = earnedPoints(now, content);
    const old = Object.fromEntries(Object.entries(points).map(([stat, value]) => [stat, Math.floor((value * all) / 1100)]));
    const put = (kept, prefs) => run(`UPDATE characters SET level = 80, class_level = 45, points = '${JSON.stringify({ anew: { points: kept } })}', prefs = '${JSON.stringify(prefs)}' WHERE name = 'Jagna'`);
    const given = (character) => Object.fromEntries(character.stats.map((stat) => [stat.id, stat.sources.character]).filter(([, value]) => value > 0));
    const today = autoDistribute(now, content);
    assert.notDeepEqual(today, old);
    // Left: as the mode counted, and kept so.
    await put(old, { simple: true });
    const inside = await character();
    assert.deepEqual(given(inside), today);
    const off = await call('POST', '/api/character/simple', { cookie, body: { on: false } });
    assert.equal(off.status, 200);
    assert.deepEqual(given(off.data.character), today);
    assert.deepEqual(off.data.character.stats, inside.stats);
    assert.deepEqual((await stored()).anew.points, today);
    assert.deepEqual(given(await character()), today);
    // Entered: the points move, so they are kept at once, and not while exploring.
    await put(old, {});
    const start = await call('POST', '/api/hunts', { cookie, body: { areaId: content.areas[0].id, minutes: 15 } });
    assert.equal(start.status, 201, JSON.stringify(start.data).slice(0, 200));
    assert.equal((await call('POST', '/api/character/simple', { cookie, body: { on: true } })).data.error.code, 'busy');
    assert.deepEqual((await stored()).anew.points, old);
    await run('DELETE FROM hunt_runs');
    await run('DELETE FROM activities');
    const on = await call('POST', '/api/character/simple', { cookie, body: { on: true } });
    assert.equal(on.status, 200, JSON.stringify(on.data).slice(0, 200));
    assert.deepEqual(given(on.data.character), today);
    assert.deepEqual((await stored()).anew.points, today);
    // A spread of the player's own is never touched, either way.
    const own = { vitality: all - 100, wisdom: 100 };
    await put(own, { simple: true });
    await call('POST', '/api/character/simple', { cookie, body: { on: false } });
    assert.deepEqual((await stored()).anew.points, own);
    await call('POST', '/api/character/simple', { cookie, body: { on: true } });
    assert.deepEqual((await stored()).anew.points, own);
  });

  // The two weeks of free changes (3338) ended with 0.8.96, on the author's
  // word (27.12.2026: „Usuń też te darmowe zamienianie afiksów”).
  test('the Zaklinaczka changes no affix free any more: a page still open from then is told so, and nothing is taken', async () => {
    const now = Date.now();
    await before(60, { wisdom: 1 });
    await give({ auto: true }, { now });
    await run("UPDATE characters SET gold = 10000000 WHERE name = 'Jagna'");
    const made = generateItem({ baseId: 'aspergillum', level: 40, rarityId: 'epic', area: content.areas[0] }, createRng('gratis'), content);
    const affixes = made.affixes.map((affix, index) => ({ ...affix, stat: ['perception', 'wisdom'][index] ?? affix.stat }));
    const id = (await run("INSERT INTO items (character_id, slot, data, created_at) VALUES ((SELECT id FROM characters WHERE name = 'Jagna'), NULL, ?, 0)", JSON.stringify({ ...made, affixes }))).meta.last_row_id;
    const { reforge } = (await call('GET', '/api/settlement', { cookie, now })).data.settlement;
    assert.equal(reforge.freeUntil, undefined);
    assert.ok(reforge.items.find((one) => one.id === id).hints.every((hint) => hint.free === undefined));
    const refused = await call('POST', '/api/settlement/reforge', { cookie, now, body: { itemId: id, affix: 0, free: true } });
    assert.deepEqual([refused.status, refused.data.error.code], [409, 'not_free']);
    assert.equal((await first("SELECT gold FROM characters WHERE name = 'Jagna'")).gold, 10000000);
    assert.equal(JSON.parse((await first('SELECT data FROM items WHERE id = ?', id)).data).affixes[0].stat, 'perception');
  });
});
