// The characters of before the levels took longer and some parts of the game
// opened later (DECISIONS.md, „Dwa razy wolniejsze poziomy i ograniczenia
// poziomów na serwerze 0”; migrations/0351_slower_levels.sql, src/server/kept.js),
// over the API of server 0: each keeps its level, the share of its XP bars and
// whatever was open to it on that day, and what it had not reached opens at the
// new level. And the same migration on the other databases it runs on, the test
// version's and server 1's. The names are synthetic.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, test } from 'node:test';

import * as e from '../src/engine/index.js';
import { loadData } from '../tools/validate-data.mjs';
import { useServer } from './helpers/server.js';

const raw = loadData();
const before = e.buildContent(raw);
const [now, server1] = ['0', '1'].map((id) => e.buildContent(e.withPace(raw, id)));
// Its three parts, each of which knows its own database.
const SWITCH = readFileSync(new URL('../migrations/0351_slower_levels.sql', import.meta.url), 'utf8').replace(/^--.*$/gm, '').split(/;\s*\n/).map((part) => part.trim()).filter(Boolean);
// The lists of the needs by name, from the 1st level to the 500th, as often as they stand there.
const lists = (name) => SWITCH.flatMap((part) => [...part.matchAll(new RegExp(`'(\\[[\\d,]*\\])' AS ${name}\\b`, 'g'))].map(([, list]) => JSON.parse(list)));
const LEVELS = Array.from({ length: 500 }, (_, index) => index + 1);
const VARS = { PACE: '0', SETTLEMENT: 'on', ARENA: 'on', LABYRINTH: 'on', CARDS: 'on', TEAM_ARENA: 'on', INVASIONS: 'on', FRIEND_DUELS: 'on', FORTRESS: 'on', STATS_BY_HAND: 'on' };

test('the migration has the need of every level before and now, as the engine counts them', () => {
  const needs = (need, content) => LEVELS.map((level) => need(level, content));
  for (const [name, need, content, times] of [
    ['was_0', e.xpToNext, before, 1], ['now_0', e.xpToNext, now, 2], ['class_was_0', e.classXpToNext, before, 1], ['class_now_0', e.classXpToNext, now, 2],
    ['now_1', e.xpToNext, server1, 1], ['class_now_1', e.classXpToNext, server1, 1],
  ]) {
    assert.deepEqual(lists(name), Array.from({ length: times }, () => needs(need, content)), `${name}: node tools/level-curve.mjs --migration migrations/0351_slower_levels.sql`);
  }
  // The two curves nothing else in the game has any more, by their hours: the test version's first, rejected one, and server 1's own.
  const hours = (name, levels) => levels.map((level) => Number((lists(name)[0][level - 1] / e.xpPerHour(level, before)).toFixed(1)));
  assert.deepEqual([hours('was_test', [20, 50, 100, 200, 250, 300, 500]), hours('was_1', [10, 20, 50, 100, 150, 250, 300, 500])], [[1.6, 12.8, 26.1, 72.5, 120.7, 201, 789.9], [8, 16.2, 28.8, 41, 54, 143.5, 239, 939.4]]);
  assert.deepEqual(['was_test', 'class_was_test', 'was_1', 'class_was_1'].map((name) => lists(name)[0].length), [500, 500, 500, 500]);
});

describe('a character of before the change', () => {
  const { call, db, signUp } = useServer(VARS);
  let cookie;
  let friend;
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const change = async () => {
    const base = await db();
    await base.batch(SWITCH.map((part) => base.prepare(part)));
  };
  const row = async (name = 'Dobrawa') => (await db()).prepare('SELECT * FROM characters WHERE name = ?').bind(name).first();
  const me = async () => (await call('GET', '/api/character', { cookie })).data.character;
  const post = (path, body = {}) => call('POST', path, { cookie, body });
  // The character at `level` and `classLevel` with these shares of its bars, as the game before kept it, and then the day of the change.
  async function old(level, classLevel, { xp = 0, classXp = 0, professions = {}, name = 'Dobrawa' } = {}) {
    await run(
      "UPDATE characters SET level = ?, class_level = ?, xp = ?, class_xp = ?, professions = ?, prefs = '{\"simple\":false}', settlement = '{}', gold = 0 WHERE name = ?",
      level, classLevel, Math.floor(e.xpToNext(level, before) * xp), Math.floor(e.classXpToNext(classLevel, before) * classXp), JSON.stringify(professions), name,
    );
    await change();
  }
  beforeEach(async () => {
    const second = await signUp('druga');
    await call('POST', '/api/character', { cookie: second.cookie, body: { name: 'Mirogniewa', classId: 'mage', appearance: 'female' } });
    friend = second.cookie;
    ({ cookie } = await signUp('pierwsza'));
    await call('POST', '/api/character', { cookie, body: { name: 'Dobrawa', classId: 'warrior', appearance: 'female' } });
    await run('UPDATE characters SET tutorial = NULL');
  });

  test('keeps its levels, the share of its bars and its professions, and a second run of the migration changes nothing', async () => {
    const wrong = [];
    for (const [level, classLevel] of [[1, 1], [2, 2], [5, 11], [9, 17], [20, 22], [28, 31], [100, 118], [190, 208], [214, 231], [249, 250], [268, 290], [300, 322], [480, 499]]) {
      for (const share of [0, 0.01, 0.5, 0.999]) {
        await old(level, classLevel, { xp: share, classXp: share });
        const kept = await me();
        const shares = [kept.xp / kept.xpToNext, kept.classXp / kept.classXpToNext];
        const was = [Math.floor(e.xpToNext(level, before) * share) / e.xpToNext(level, before), Math.floor(e.classXpToNext(classLevel, before) * share) / e.classXpToNext(classLevel, before)];
        if (kept.level !== level || kept.classLevel !== classLevel || shares.some((one, index) => one >= 1 || Math.abs(one - was[index]) > 0.007)) wrong.push(JSON.stringify([level, classLevel, share, kept.level, kept.classLevel, was, shares]));
      }
    }
    assert.deepEqual(wrong, []);
    await old(60, 70, { xp: 0.4, classXp: 0.6, professions: { herbalism: { level: 12, xp: 60 }, mining: { level: 200, xp: 0 }, cooking: { level: 1, xp: 9 } } });
    const once = await row();
    await change();
    assert.deepEqual(await row(), once);
    const list = Object.fromEntries((await me()).professions.list.map((one) => [one.id, [one.level, one.xp, one.xpToNext]]));
    assert.deepEqual([list.herbalism, list.mining, list.cooking], [[12, 120, 240], [200, 0, 0], [1, 18, 20]]);
  });

  test('goes from the numbers of its own database: on the test version and on server 1 only the bars change, and keep their share', async () => {
    const TEST = "INSERT INTO d1_migrations (name) VALUES ('0335_twice_as_slow.sql')";
    const ONE = "INSERT INTO server_settings (key, value) VALUES ('server', '1')";
    const rest = { professions: '{"mining":{"level":4,"xp":7}}', prefs: '{"simple":false}' };
    for (const [marks, was, server] of [[[TEST], 'test', '0'], [[ONE], '1', '1'], [[TEST, ONE], '1', '1']]) {
      await run("DELETE FROM d1_migrations WHERE name = '0335_twice_as_slow.sql'");
      await run("DELETE FROM server_settings WHERE key = 'server'");
      for (const mark of marks) await run(mark);
      const needs = ([kind]) => [`${kind}was_${was}`, `${kind}now_${server}`].map((name) => lists(name)[0]);
      const [own, ofClass] = [needs(['']), needs(['class_'])];
      for (const [level, classLevel] of [[1, 1], [3, 6], [9, 17], [28, 31], [120, 140], [214, 231], [300, 322]]) {
        for (const share of [0, 0.5, 0.999]) {
          const had = [Math.floor(own[0][level - 1] * share), Math.floor(ofClass[0][classLevel - 1] * share)];
          await run("UPDATE characters SET level = ?, class_level = ?, xp = ?, class_xp = ?, professions = ?, prefs = ? WHERE name = 'Dobrawa'", level, classLevel, ...had, rest.professions, rest.prefs);
          await change();
          const { level: stays, class_level: classStays, xp, class_xp: classXp, professions, prefs } = await row();
          assert.deepEqual([stays, classStays, { professions, prefs }], [level, classLevel, rest]);
          for (const [has, [wasNeed, nowNeed], at, before_] of [[xp, own, level, had[0]], [classXp, ofClass, classLevel, had[1]]]) {
            assert.ok(has < nowNeed[at - 1] && Math.abs(has / nowNeed[at - 1] - before_ / wasNeed[at - 1]) < 0.01, `${was}, ${at}: ${before_}/${wasNeed[at - 1]} → ${has}/${nowNeed[at - 1]}`);
          }
        }
      }
    }
  });

  // What the page and the server's gates say is open: the places of the Osada, the Arena, the Labirynt, the two
  // harder explorations, the mounts' levels.
  async function open() {
    const { features, hardHunt, hellHunt } = await me();
    const { places, stable } = (await call('GET', '/api/settlement', { cookie })).data.settlement ?? { places: [], stable: { mounts: [] } };
    const reached = async (path) => (await call('GET', path, { cookie })).status !== 403;
    return {
      places: places.filter((one) => !one.opens || features.includes(one.opens)).map((one) => one.id).sort(),
      arena: [features.includes('arena'), await reached('/api/settlement/arena'), await reached('/api/invasions')],
      labyrinth: [features.includes('labyrinth'), await reached('/api/labyrinth')],
      harder: [Boolean(hardHunt), Boolean(hellHunt)],
      mounts: stable.mounts.map((mount) => mount.level),
    };
  }
  const ALL = raw.settlement.places.map((one) => one.id).filter((id) => id !== 'oak').sort();

  test('keeps open whatever its level opened by then, and comes to the rest at the new levels', async () => {
    // At level 28 it had the whole Osada, the Arena from 25, both harder explorations from 10 and the Kuc from 20; the Labirynt of 30 it had not.
    await old(28, 31);
    assert.deepEqual(await open(), { places: ALL, arena: [true, true, true], labyrinth: [false, false], harder: [true, true], mounts: [20, 100, 150] });
    // At the level the Labirynt opened at before, not yet; at the new one it is there, and nothing has closed meanwhile.
    await run("UPDATE characters SET level = 30 WHERE name = 'Dobrawa'");
    assert.deepEqual((await open()).labyrinth, [false, false]);
    await run("UPDATE characters SET level = 45 WHERE name = 'Dobrawa'");
    assert.deepEqual(await open(), { places: ALL, arena: [true, true, true], labyrinth: [true, true], harder: [true, true], mounts: [20, 100, 150] });
    // One of level 22 had the Osada but no Arena: it comes at 40.
    await old(22, 24);
    const at22 = await open();
    assert.deepEqual([at22.places, at22.arena], [ALL.filter((id) => id !== 'arena'), [false, false, false]]);
    await run("UPDATE characters SET level = 39 WHERE name = 'Dobrawa'");
    assert.deepEqual((await open()).arena, [false, false, false]);
    await run("UPDATE characters SET level = 40 WHERE name = 'Dobrawa'");
    assert.deepEqual((await open()).arena, [true, true, true]);
    // One of level 12 had the harder explorations alone.
    await old(12, 14);
    await run("UPDATE characters SET level = 20 WHERE name = 'Dobrawa'");
    const at12 = await open();
    assert.deepEqual([at12.places, at12.harder], [['board'], [true, true]]);
  });

  test('is told apart from one made since, whose levels are the new ones', async () => {
    await old(28, 31);
    // „Dobrawa” of the same level, but with nothing kept.
    await run("UPDATE characters SET prefs = '{}' WHERE name = 'Dobrawa'");
    assert.deepEqual(await open(), { places: ['board', 'forge', 'herbalist', 'tannery'], arena: [false, false, false], labyrinth: [false, false], harder: [false, false], mounts: [50, 100, 150] });
    // One below the tenth level on the day had nothing yet that opens later now.
    await old(9, 11);
    await run("UPDATE characters SET level = 28, class_level = 31 WHERE name = 'Dobrawa'");
    assert.equal(JSON.parse((await row()).prefs).kept, 9);
    assert.deepEqual((await open()).harder, [false, false]);
  });

  test('goes on a Trudna and a Piekielna as hard as before, buys its Kuc and keeps all this through its settings', async () => {
    await old(28, 31);
    const area = 'windfalls-edge';
    for (const mode of ['hard', 'hell']) {
      const started = await post('/api/hunts', { areaId: area, minutes: 10, [mode]: true });
      assert.equal(started.status, 201, JSON.stringify(started.data.error));
      const { options } = await (await db()).prepare("SELECT options FROM activities WHERE character_id = (SELECT id FROM characters WHERE name = 'Dobrawa')").first();
      assert.equal(JSON.parse(options)[mode], true, options.slice(0, 200));
      await run("DELETE FROM activities WHERE character_id = (SELECT id FROM characters WHERE name = 'Dobrawa')");
    }
    // The fight itself takes the harder creatures, too, not a plain exploration under that name.
    const character = { classId: 'warrior', level: 28, classLevel: 31, kept: 28, points: {}, professions: {}, skills: {}, position: 'front', evolution: null };
    const walk = (hard) => e.simulateHunt({ character, equipped: [], hp: 1e6, name: 'Dobrawa', areaId: area, minutes: 10, seed: 'kept', hard }, now);
    assert.ok(walk(true).xp > walk(false).xp && walk('hell').xp > walk(true).xp);
    await run("UPDATE characters SET gold = 100000 WHERE name = 'Dobrawa'");
    const bought = await post('/api/settlement/stable', { stage: 1 });
    assert.equal(bought.status, 200, JSON.stringify(bought.data.error));
    assert.equal((await post('/api/settlement/stable', { stage: 2 })).data.error.message, 'Koń wierzchowy: od 100. poziomu postaci.');
    // Its settings change beside what is kept.
    assert.equal((await post('/api/character/simple', { on: true })).status, 200);
    assert.equal((await post('/api/character/points/auto-always', { on: true })).status, 200);
    assert.deepEqual([JSON.parse((await row()).prefs).kept, (await open()).arena], [28, [true, true, true]]);
  });

  test('meets rivals who have the Arena too, by the old level or the new one, and duels a friend who has', async () => {
    // Two old characters of 28 on the Arena; made anew at 28, the other is no rival yet, and at 40 it is again.
    await old(28, 31);
    await old(28, 31, { name: 'Mirogniewa' });
    await run("UPDATE characters SET level = 28, xp = 0, prefs = '{\"kept\":28}'");
    const rivals = async () => (await call('GET', '/api/settlement/arena', { cookie })).data.arena.rivals.map((one) => one.name);
    const others = async (sql) => {
      await run(sql);
      await run('DELETE FROM arena_ratings');
      return rivals();
    };
    assert.deepEqual(await rivals(), ['Mirogniewa']);
    assert.deepEqual(await others("UPDATE characters SET prefs = '{}' WHERE name = 'Mirogniewa'"), []);
    assert.deepEqual(await others("UPDATE characters SET level = 40 WHERE name = 'Mirogniewa'"), ['Mirogniewa']);
    // The Znajomi: who may be challenged says each friend's own Arena.
    const ids = Object.fromEntries((await (await db()).prepare('SELECT id, name FROM characters').all()).results.map((one) => [one.name, one.id]));
    await run('INSERT INTO friends (character_id, friend_id, created_at, accepted_at) VALUES (?, ?, 1, 2)', ids.Dobrawa, ids.Mirogniewa);
    const friends = async () => (await call('GET', '/api/friends', { cookie })).data.friends.map((one) => [one.name, one.duels]);
    assert.deepEqual(await friends(), [['Mirogniewa', true]]);
    assert.equal((await post('/api/friends/duel', { id: ids.Mirogniewa })).status, 200);
    await run('DELETE FROM friend_duels');
    await run("UPDATE characters SET level = 39 WHERE name = 'Mirogniewa'");
    assert.deepEqual(await friends(), [['Mirogniewa', false]]);
    const refused = await post('/api/friends/duel', { id: ids.Mirogniewa });
    assert.deepEqual([refused.status, refused.data.error.code], [409, 'friend_locked']);
    assert.ok(friend);
  });

  test('is told of what opens to it at the new levels, and nothing of what it has', () => {
    const messages = (kept, from, to) => {
      const character = { classId: 'warrior', level: from, classLevel: 60, points: {}, skills: {}, professions: {}, ...(kept && { kept }) };
      const texts = e.levelUpMessages(character, { level: to, classLevel: 60 }, { ...now, features: ['settlement', 'arena', 'labyrinth', 'oak', 'crafting'] });
      return Object.fromEntries(['Garbarnię i Kuźnię', 'Karczmę i Salon Gier', 'Targowisko', 'Odblokowano Arenę', 'Salę prób', 'Labirynt', 'Stajnię'].map((words) => [words, texts.some((text) => text.includes(words))]));
    };
    const told = (kept) => Object.entries(messages(kept, 20, 50)).filter(([, said]) => said).map(([words]) => words);
    assert.deepEqual(told(null), ['Garbarnię i Kuźnię', 'Karczmę i Salon Gier', 'Targowisko', 'Odblokowano Arenę', 'Salę prób', 'Labirynt', 'Stajnię']);
    assert.deepEqual([told(20), told(28), told(30)], [['Odblokowano Arenę', 'Labirynt'], ['Labirynt'], []]);
  });
});
