// Every request of a player learns who asks and reads the whole character in
// one question to the database (characters.js requirePlayer, 24.12.2026: „serio
// się gra zacina”): asked one after another they were three, some 15 ms each.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadCharacter, loadPlayer, requirePlayer } from '../src/server/characters.js';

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
