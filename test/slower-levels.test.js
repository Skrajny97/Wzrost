// The day the levels take longer (0.8.95; DECISIONS.md, „Dwa razy wolniejsze
// poziomy i ograniczenia poziomów na serwerze 0”; migrations/0351_slower_levels.sql,
// src/server/slower-levels.js): the migration changes no bar, so the code of
// before reads them as ever; the new code plays by the old levels for half an
// hour, and then counts every bar anew, once, in one batch. On the game's
// database, and at once on server 1's, whose old curve is nowhere else. And the
// release after, in which server 1 got the pace of the game
// (0353_server_1_levels.sql). The names are synthetic.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, mock, test } from 'node:test';

import * as e from '../src/engine/index.js';
import { readFeatures, serverPace } from '../src/server/features.js';
import { loadData } from '../tools/validate-data.mjs';
import { useServer } from './helpers/server.js';
import { MARK, SERVER_1, freshIsolate } from './helpers/slower-day.js';
import { useTwoServers } from './helpers/two-servers.js';

const raw = loadData();
const [before, game] = ['data', '0'].map((name) => e.buildContent(e.withPace(raw, name)));
const LEVELS = Array.from({ length: 500 }, (_, index) => index + 1);
const ONE = "INSERT INTO server_settings (key, value) VALUES ('server', '1')";
const HERO = { name: 'Dobrawa', classId: 'warrior', appearance: 'female' };
const works = (minutes) => JSON.stringify({ mining: { level: 4, xp: minutes }, cooking: { level: 1, xp: 0 } });
const PREFS = '{"simple":false}';
const T0 = Date.UTC(2026, 11, 28, 5);

const needs = (content) => ({ was: LEVELS.map((level) => e.xpToNext(level, content)), classWas: LEVELS.map((level) => e.classXpToNext(level, content)) });
const markOf = async (base) => JSON.parse((await base.prepare("SELECT value FROM server_settings WHERE key = 'slower_levels'").first('value')) ?? 'null');
const rowsOf = async (base) => (await base.prepare('SELECT * FROM characters ORDER BY id').all()).results;
// The character's bars at these shares of what its levels need by `was` and `classWas`.
const put = (base, { was, classWas }, level, classLevel, [share, classShare]) =>
  base
    .prepare('UPDATE characters SET level = ?, class_level = ?, xp = ?, class_xp = ?, professions = ?, prefs = ?, tutorial = NULL')
    .bind(level, classLevel, Math.floor(was[level - 1] * share), Math.floor(classWas[classLevel - 1] * classShare), works(8), PREFS)
    .run();
// The hours a level took by the needs of a mark.
const hoursBy = ({ was }, levels) => levels.map((level) => Number((was[level - 1] / e.xpPerHour(level, before)).toFixed(1)));
// What the bars come to: the same share of what the levels need from now on.
const moved = (row, { was, classWas }) => ({
  xp: Math.floor((row.xp * e.xpToNext(row.level, game)) / was[row.level - 1]),
  class_xp: Math.floor((row.class_xp * e.classXpToNext(row.class_level, game)) / classWas[row.class_level - 1]),
  version: row.version + 1,
});

describe('on the day of the release, over both servers', () => {
  const { ask, signUp, bases, turn } = useTwoServers({ TEST_CLOCK: 'on', PACE: 'data', EVENTS: '' });
  const at = (minutes) => ({ 'X-Test-Now': String(T0 + minutes * 60000) });
  const get = (path, minutes) => ask('GET', path, { cookie, headers: at(minutes) });
  const me = async (path, minutes) => (await get(path, minutes)).data.character;
  let cookie;
  let zero;
  let one;
  const had = {};
  // A release: new isolates on the same two databases.
  async function release(vars) {
    await turn(vars);
    [zero, one] = await bases();
  }

  test('the migration changes no bar and leaves the old needs of its database, and nothing where nobody plays', async () => {
    [zero, one] = await bases();
    await zero.prepare(MARK).run();
    assert.equal(await markOf(zero), null);
    ({ cookie } = await signUp('Pierwsza'));
    // As a page does that starts on server 1: the account comes in there first.
    assert.equal((await ask('GET', '/api/s1/me', { cookie })).status, 200);
    for (const path of ['/api/character', '/api/s1/character']) assert.equal((await ask('POST', path, { cookie, body: HERO })).status, 201, path);
    // The mark a deployment of server 1 leaves in its own database.
    await one.prepare(ONE).run();
    await one.prepare(MARK).run();
    had.one = await markOf(one);
    await put(zero, needs(before), 214, 231, [0.99, 0.6]);
    await put(one, had.one, 12, 14, [0.6, 0.35]);
    const rows = [await rowsOf(zero), await rowsOf(one)];
    await zero.prepare(MARK).run();
    assert.deepEqual([await rowsOf(zero), await rowsOf(one)], rows);
    [[had.zeroRow], [had.oneRow]] = rows;
    assert.deepEqual(await markOf(zero), { plays: 'data', ...needs(before) });
    assert.deepEqual([Object.keys(had.one), had.one.was.length, had.one.classWas.length], [['was', 'classWas'], 500, 500]);
    assert.deepEqual(hoursBy(had.one, [10, 20, 50, 100, 150, 250, 300, 500]), [8, 16.2, 28.8, 41, 54, 143.5, 239, 939.4]);
  });

  test('so the code of before gives nobody a level by it', async () => {
    // This game runs since before the migration, by the levels of before, and does not know of the mark.
    const seen = await me('/api/character', 0);
    assert.deepEqual([seen.level, seen.xp, seen.xpToNext], [214, had.zeroRow.xp, e.xpToNext(214, before)]);
    const trip = await ask('POST', '/api/hunts/quick', { cookie, headers: at(0), body: { areaId: 'windfalls-edge' } });
    assert.ok(trip.status < 300, JSON.stringify(trip.data.error));
    const after = await me('/api/character', 0);
    assert.ok(after.level === 214 && after.xp > had.zeroRow.xp && after.xp < after.xpToNext, `${after.level}: ${after.xp}/${after.xpToNext}`);
    [had.zeroRow] = await rowsOf(zero);
  });

  test('the new code plays by the old levels for half an hour from its first request, and server 1 by the new ones at once', async () => {
    await release({ PACE: '0' });
    assert.equal((await get('/api/health', 0)).data.levels, 'waiting');
    assert.equal((await markOf(zero)).since, T0);
    const seen = await me('/api/character', 29.9);
    assert.deepEqual([seen.level, seen.xp, seen.xpToNext], [214, had.zeroRow.xp, e.xpToNext(214, before)]);
    // The page asks for the content again as long as it is the old one.
    const content = await ask('GET', '/api/content', { headers: at(29.9) });
    assert.equal(content.data.unlocks.find((unlock) => unlock.id === 'arena').level, 25);
    assert.equal((await markOf(zero)).since, T0);
    assert.equal((await rowsOf(zero))[0].xp, had.zeroRow.xp);

    const there = await me('/api/s1/character', 1);
    const [row] = await rowsOf(one);
    const { xp, class_xp: classXp, version } = moved(had.oneRow, had.one);
    assert.deepEqual([there.level, there.xp, there.xpToNext, there.classXp, there.classXpToNext], [12, xp, e.xpToNext(12, game), classXp, e.classXpToNext(14, game)]);
    assert.ok(row.version >= version && Math.abs(row.xp / there.xpToNext - 0.6) < 0.001 && Math.abs(row.class_xp / there.classXpToNext - 0.35) < 0.001);
    // Nothing else of server 1 moves by the mark.
    assert.deepEqual([row.professions, JSON.parse(row.prefs).kept, await markOf(one)], [works(8), undefined, null]);
  });

  test('then the first requests count every bar once, however many come together, and the new levels are on', async () => {
    const answers = await Promise.all([1, 2, 3, 4].map(() => me('/api/character', 30.1)));
    const { xp, class_xp: classXp } = moved(had.zeroRow, needs(before));
    for (const seen of answers) assert.deepEqual([seen.level, seen.xp, seen.xpToNext, seen.classLevel, seen.classXp, seen.classXpToNext], [214, xp, e.xpToNext(214, game), 231, classXp, e.classXpToNext(231, game)]);
    const [row] = await rowsOf(zero);
    assert.deepEqual([row.level, row.xp, row.class_xp, row.professions, JSON.parse(row.prefs), await markOf(zero)], [214, xp, classXp, works(16), { simple: false, kept: 214 }, null]);
    assert.equal((await get('/api/health', 30.2)).data.levels, undefined);
    assert.equal((await ask('GET', '/api/content', { headers: at(30.2) })).data.unlocks.find((unlock) => unlock.id === 'arena').level, 40);
    // The next isolate finds nothing to do.
    await release({ PACE: '0', RELEASE: 'next' });
    assert.equal((await me('/api/character', 60)).xp, xp);
    assert.equal((await rowsOf(zero))[0].xp, xp);
  });
});

describe('the count itself', () => {
  const { call, db, signUp } = useServer({ PACE: '0' });
  let base;
  beforeEach(async () => {
    const { cookie } = await signUp('pierwsza');
    await call('POST', '/api/character', { cookie, body: HERO });
    base = await db();
    readFeatures({ PACE: '0' });
  });
  // A database that refuses the whole batch for one of its statements.
  const broken = () => ({ prepare: (sql) => base.prepare(sql), batch: (statements) => base.batch([...statements, base.prepare('INSERT INTO nowhere VALUES (1)')]) });
  const quiet = async (work) => {
    const errors = mock.method(console, 'error', () => {});
    try {
      return await work(errors);
    } finally {
      errors.mock.restore();
    }
  };

  test('of two isolates at the same moment one counts, on both databases', async () => {
    for (const plays of ['data', undefined]) {
      if (!plays) await base.prepare(ONE).run();
      for (const [level, classLevel] of [[1, 1], [3, 6], [9, 17], [28, 31], [120, 140], [214, 231], [300, 322]]) {
        for (const share of [0, 0.5, 0.999]) {
          // On that day nobody in the game had a level kept yet.
          await base.prepare('UPDATE characters SET prefs = ?').bind(PREFS).run();
          await base.prepare(MARK).run();
          const mark = await markOf(base);
          assert.equal(mark.plays, plays);
          await put(base, mark, level, classLevel, [share, share]);
          const [was] = await rowsOf(base);
          const isolates = await Promise.all([freshIsolate(), freshIsolate()]);
          const { WAIT } = isolates[0];
          if (plays) await isolates[0].levelsReady({ DB: base }, T0);
          assert.equal((await markOf(base)).since, plays && T0);
          await Promise.all(isolates.map(({ levelsReady }) => levelsReady({ DB: base }, T0 + WAIT + 5000)));
          const [row] = await rowsOf(base);
          assert.deepEqual(row, { ...was, ...moved(was, mark), professions: works(plays ? 16 : 8), prefs: plays ? JSON.stringify({ simple: false, kept: level }) : PREFS }, `${plays}, ${level}/${classLevel}, ${share}`);
          assert.ok(row.xp < e.xpToNext(level, game) && row.class_xp < e.classXpToNext(classLevel, game));
          assert.deepEqual([await markOf(base), serverPace()], [null, '0']);
        }
      }
    }
  });

  test('a batch that fails changes nothing: the game goes on by the old levels, and the next request tries again', async () => {
    await put(base, needs(before), 60, 70, [0.4, 0.6]);
    await base.prepare(MARK).run();
    const rows = await rowsOf(base);
    const { levelsReady, WAIT } = await freshIsolate();
    await levelsReady({ DB: base }, T0);
    assert.equal(serverPace(), 'data');
    await quiet(async (errors) => {
      await levelsReady({ DB: broken() }, T0 + WAIT + 5000);
      assert.equal(errors.mock.callCount(), 1);
    });
    assert.deepEqual([await rowsOf(base), serverPace(), (await markOf(base)).since], [rows, 'data', T0]);
    await levelsReady({ DB: base }, T0 + WAIT + 6000);
    const [row] = await rowsOf(base);
    assert.deepEqual([row.xp, serverPace(), await markOf(base)], [moved(rows[0], needs(before)).xp, '0', null]);
  });

  test('where the old levels are nowhere else any more, a request whose batch fails goes on by the new ones, and the next one counts', async () => {
    await base.prepare(ONE).run();
    await base.prepare(MARK).run();
    const mark = await markOf(base);
    await put(base, mark, 12, 14, [0.6, 0.35]);
    const rows = await rowsOf(base);
    const { levelsReady } = await freshIsolate();
    await quiet(() => levelsReady({ DB: broken() }, T0));
    assert.deepEqual([await rowsOf(base), await markOf(base), serverPace()], [rows, mark, '0']);
    await levelsReady({ DB: base }, T0 + 1000);
    assert.equal((await rowsOf(base))[0].xp, moved(rows[0], mark).xp);
  });

  test('a batch done whose answer got lost is not done again', async () => {
    await put(base, needs(before), 60, 70, [0.4, 0.6]);
    await base.prepare(MARK).run();
    const [was] = await rowsOf(base);
    const { levelsReady, WAIT } = await freshIsolate();
    await levelsReady({ DB: base }, T0);
    const lost = { prepare: (sql) => base.prepare(sql), batch: async (statements) => { await base.batch(statements); throw new Error('Network connection lost.'); } };
    await quiet(() => levelsReady({ DB: lost }, T0 + WAIT + 5000));
    const [{ xp }] = await rowsOf(base);
    assert.deepEqual([xp, await markOf(base), serverPace()], [moved(was, needs(before)).xp, null, '0']);
    await (await freshIsolate()).levelsReady({ DB: base }, T0 + WAIT + 6000);
    assert.equal((await rowsOf(base))[0].xp, xp);
  });

  test('a question the database does not answer stops nobody, and gives nobody a level: that request goes by the new ones', async () => {
    await base.prepare(MARK).run();
    const rows = await rowsOf(base);
    const { levelsReady, WAIT } = await freshIsolate();
    await levelsReady({ DB: base }, T0);
    assert.equal(serverPace(), 'data');
    const silent = { prepare: () => ({ bind: () => ({ first: async () => { throw new Error('D1_ERROR'); } }) }) };
    for (const env of [{ DB: silent }, {}]) {
      await quiet(async (errors) => {
        await levelsReady(env, T0 + WAIT + 5000);
        assert.deepEqual([errors.mock.callCount(), serverPace()], [1, '0']);
      });
      await levelsReady({ DB: base }, T0 + 60000);
      assert.deepEqual([serverPace(), await rowsOf(base)], ['data', rows]);
    }
  });

  test('each release waits the half an hour anew, so one taken back in it and sent out again does too', async () => {
    await base.prepare(MARK).run();
    const rows = await rowsOf(base);
    const [first, second] = [await freshIsolate(), await freshIsolate()];
    const { WAIT } = first;
    await first.levelsReady({ DB: base, APP_VERSION: '0.8.95 (a)' }, T0);
    await second.levelsReady({ DB: base, APP_VERSION: '0.8.95 (b)' }, T0 + WAIT + 5000);
    assert.deepEqual([(await markOf(base)).since, serverPace(), await rowsOf(base)], [T0 + WAIT + 5000, 'data', rows]);
    await second.levelsReady({ DB: base, APP_VERSION: '0.8.95 (b)' }, T0 + 2 * WAIT + 10000);
    assert.deepEqual([await markOf(base), serverPace()], [null, '0']);
  });

  test('the requests begun by the old levels have two seconds to finish in', async () => {
    await base.prepare(MARK).run();
    const { levelsReady, WAIT } = await freshIsolate();
    await levelsReady({ DB: base }, T0);
    const from = performance.now();
    await levelsReady({ DB: base }, T0 + WAIT + 1600);
    assert.ok(performance.now() - from >= 390);
    assert.equal(await markOf(base), null);
  });
});

describe('server 1 gets the pace of the game in the release after', () => {
  const { call, db, signUp } = useServer({ PACE: '0' });
  // What its levels needed in 0.8.95 and what they need from now on, as the migration has them.
  const [was, now] = [...SERVER_1.matchAll(/'(\[\d[^']*\])' AS (?:was|now)/g)].map(([, list]) => JSON.parse(list));
  const steep = { was, classWas: was.map((need) => (need * 3) / 5) };
  let base;
  beforeEach(async () => {
    const { cookie } = await signUp('pierwsza');
    await call('POST', '/api/character', { cookie, body: HERO });
    base = await db();
    readFeatures({ PACE: '0' });
  });

  test('to the levels of the game, none of which needs more than it did there, so the version before gives nobody a level by it', () => {
    assert.deepEqual([now, now.map((need) => (need * 3) / 5)], [needs(game).was, needs(game).classWas]);
    assert.ok(was.length === 500 && was.every((need, index) => need >= now[index]));
    assert.deepEqual(hoursBy(steep, [10, 20, 50, 100, 150, 250, 300, 500]), [1.1, 18, 31.4, 41.8, 68.5, 231.5, 429.4, 1386.9]);
  });

  test('every bar stays filled by the same share, the professions too, and only on its own database', async () => {
    await base.prepare('DELETE FROM server_settings').run();
    await put(base, steep, 12, 14, [0.6, 0.35]);
    const rows = await rowsOf(base);
    await base.prepare(SERVER_1).run();
    assert.deepEqual(await rowsOf(base), rows);
    await base.prepare(ONE).run();
    for (const [level, classLevel] of [[1, 1], [3, 6], [9, 17], [28, 31], [120, 140], [500, 500]]) {
      for (const share of [0, 0.5, 0.999]) {
        await put(base, steep, level, classLevel, [share, share]);
        const [before] = await rowsOf(base);
        await base.prepare(SERVER_1).run();
        const [row] = await rowsOf(base);
        assert.deepEqual(row, { ...before, ...moved(before, steep), professions: works(4) }, `${level}/${classLevel}, ${share}`);
        assert.ok(row.xp < e.xpToNext(level, game) && row.class_xp < e.classXpToNext(classLevel, game));
      }
    }
  });

  test('where the mark of 0.8.95 still waits for the first request, the bars go straight from the curve before it', async () => {
    await base.prepare(ONE).run();
    await base.prepare(MARK).run();
    const mark = await markOf(base);
    await put(base, mark, 12, 14, [0.6, 0.35]);
    const [before] = await rowsOf(base);
    await base.prepare(SERVER_1).run();
    const [waits] = await rowsOf(base);
    assert.deepEqual([waits, await markOf(base)], [{ ...before, professions: works(4), version: before.version + 1 }, mark]);
    await (await freshIsolate()).levelsReady({ DB: base }, T0);
    const [row] = await rowsOf(base);
    assert.deepEqual([row, await markOf(base)], [{ ...waits, ...moved(waits, mark) }, null]);
  });
});

test('a fresh database, also one made without wrangler, has nothing to count and is on the new levels at once', async () => {
  const plain = new DatabaseSync(':memory:');
  const folder = new URL('../migrations/', import.meta.url);
  for (const file of readdirSync(folder).filter((name) => name.endsWith('.sql')).sort()) plain.exec(readFileSync(new URL(file, folder), 'utf8'));
  assert.equal(plain.prepare("SELECT value FROM server_settings WHERE key = 'slower_levels'").get(), undefined);
  // As the database of the Worker answers.
  const asked = [];
  const DB = { prepare: (sql) => ({ bind: (...values) => ({ first: async (column) => { asked.push(sql); return plain.prepare(sql).get(...values)?.[column] ?? null; } }) }) };
  readFeatures({ PACE: '0' });
  const { levelsReady } = await freshIsolate();
  await levelsReady({ DB }, T0);
  await levelsReady({ DB }, T0 + 1000);
  // Asked once, and never again.
  assert.deepEqual([serverPace(), asked.length], ['0', 1]);
  plain.close();
});
