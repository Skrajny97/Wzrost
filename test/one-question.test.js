// Every request of a player learns who asks and reads the whole character in
// one question to the database (characters.js requirePlayer, 24.12.2026: „serio
// się gra zacina”): asked one after another they were three, some 15 ms each.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { getCharacter, loadCharacter, loadPlayer, requirePlayer } from '../src/server/characters.js';
import { readFeatures } from '../src/server/features.js';
import { claimHunt } from '../src/server/hunts.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

// A database that writes down what it is asked and answers with nothing.
function listening() {
  const asked = [];
  const statement = (sql, bound = []) => ({
    sql,
    bound,
    bind: (...values) => statement(sql, values),
    first: async () => (asked.push([sql]), null),
    all: async () => (asked.push([sql]), { results: [] }),
    run: async () => (asked.push([sql]), { meta: { changes: 0 } }),
  });
  return {
    asked,
    prepare: (sql) => statement(sql),
    batch: async (list) => (asked.push(list.map((one) => one.sql)), list.map(() => ({ results: [] }))),
  };
}
const TOKEN = 'a'.repeat(43);
const request = (cookie) => new Request('https://insightrpg.com/api/character', { headers: cookie ? { Cookie: `__Host-sid=${cookie}` } : {} });

test('a request: the session and the character at once', async () => {
  const DB = listening();
  await assert.rejects(requirePlayer({ env: { DB }, request: request(TOKEN), now: Date.UTC(2026, 11, 24) }), { status: 401 });
  assert.equal(DB.asked.length, 1);
  const [together] = DB.asked;
  assert.match(together[0], /FROM sessions s JOIN users u/);
  assert.match(together[1], /^SELECT \* FROM characters WHERE id = /);
  assert.ok(together.length >= 10);
});

test('with no cookie the database is not asked at all', async () => {
  const DB = listening();
  await assert.rejects(requirePlayer({ env: { DB }, request: request(null), now: Date.UTC(2026, 11, 24) }), { status: 401 });
  assert.equal(DB.asked.length, 0);
});

test('a character by its account or its id: once too, and null for none', async () => {
  for (const load of [loadPlayer, loadCharacter]) {
    const DB = listening();
    assert.equal(await load(DB, 7), null);
    assert.equal(DB.asked.length, 1);
  }
});

// Najazdy (INVASIONS, invasions.js) add nothing to wait for: what lights
// their dot is read with the character, and the Najeźdźca at an
// exploration's end with the exploration (the author's side, 24.12.2026).
describe('with the Najazdy on', () => {
  const FLAGS = { SETTLEMENT: 'on', ARENA: 'on' };
  const { call, db, signUp } = useServer({ ...FLAGS, INVASIONS: 'on', TEST_CLOCK: 'on' });

  // A database that answers all it was asked at once together, so each such
  // round waited for the one before it.
  function rounds(base) {
    let count = 0;
    let waiting = [];
    const ask = (question) =>
      new Promise((resolve, reject) => {
        if (waiting.length === 0) setTimeout(answer, 0);
        waiting.push({ question, resolve, reject });
      });
    async function answer() {
      const asked = waiting;
      waiting = [];
      count += 1;
      const answers = await Promise.allSettled(asked.map((one) => one.question()));
      answers.forEach((one, index) => (one.status === 'fulfilled' ? asked[index].resolve(one.value) : asked[index].reject(one.reason)));
    }
    const statement = (raw) => ({ raw, bind: (...values) => statement(raw.bind(...values)), first: () => ask(() => raw.first()), all: () => ask(() => raw.all()), run: () => ask(() => raw.run()) });
    return { DB: { prepare: (sql) => statement(base.prepare(sql)), batch: (list) => ask(() => base.batch(list.map((one) => one.raw))) }, count: () => count };
  }

  test('a look at the character and the report of an exploration wait for as many questions as without them', async () => {
    const now = Math.floor(Date.now() / 86_400_000) * 86_400_000 + 11 * 3_600_000;
    const { cookie } = await signUp('jedno');
    await call('POST', '/api/character', { cookie, body: { name: 'Jedno', classId: 'warrior', appearance: 'female' }, now });
    const base = await db();
    await base.prepare("UPDATE characters SET level = 40, class_level = 40, tutorial = NULL").run();
    const headers = { Cookie: cookie, 'Content-Type': 'application/json' };
    const look = async (flags) => {
      readFeatures(flags);
      const { DB, count } = rounds(base);
      const answer = await getCharacter({ env: { DB }, request: new Request('https://insightrpg.com/api/character', { headers }), now });
      return { count: count(), news: (await answer.json()).invasionNews };
    };
    await look(FLAGS);
    const without = await look(FLAGS);
    const withThem = await look({ ...FLAGS, INVASIONS: 'on' });
    assert.deepEqual([without.news, withThem.news], [0, 'choice']);
    assert.equal(withThem.count, without.count);

    // The report, twice of the same kind of exploration, once with a
    // Najeźdźca who has been at its end.
    const claimed = async (flags, invaded, at) => {
      assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: content.areas[0].id, minutes: 60 }, now: at })).status, 201);
      if (invaded) {
        const [{ id }, { seed }] = [await base.prepare('SELECT id FROM characters').first(), await base.prepare('SELECT seed FROM activities').first()];
        await base.prepare("INSERT INTO invasions (target_id, seed, invader_id, day, created_at, ratio, invader, winner, settled_at) VALUES (?, ?, NULL, 'x', 1, 1, '{}', 'none', 1)").bind(id, seed).run();
      }
      readFeatures(flags);
      const { DB, count } = rounds(base);
      const answer = await claimHunt({ env: { DB }, request: new Request('https://insightrpg.com/api/hunts/claim', { method: 'POST', headers, body: '{}' }), now: at + 2 * 3_600_000 });
      assert.ok((await answer.json()).report);
      return count();
    };
    const plain = await claimed(FLAGS, false, now);
    assert.equal(await claimed({ ...FLAGS, INVASIONS: 'on' }, true, now + 3 * 3_600_000), plain);
    readFeatures({});
  });
});
