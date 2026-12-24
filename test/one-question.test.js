// Every request of a player learns who asks and reads the whole character in
// one question to the database (characters.js requirePlayer, 24.12.2026: „serio
// się gra zacina”): asked one after another they were three, some 15 ms each.
// So does the glade of the Teren Bractw (brotherhood-place.js), with its place
// in the same question, and whatever is done there is one more: the change with
// the character as it is after it.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { aimPlace, buildPlace, feedPlace, gatherPlace, getOak, getPlace, loadWagon, sendPerson } from '../src/server/brotherhood-place.js';
import { getHuntingGround } from '../src/server/brotherhoods.js';
import { loadCharacter, loadPlayer, requirePlayer } from '../src/server/characters.js';
import { readFeatures } from '../src/server/features.js';
import { rounds } from './helpers/rounds.js';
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

describe('the glade of the Teren Bractw', () => {
  const FLAGS = { SETTLEMENT: 'on', BROTHERHOODS: 'on' };
  const { call, db, signUp } = useServer(FLAGS);

  test('a look asks once, and once more only to keep a new day; an action asks twice', async () => {
    readFeatures(FLAGS);
    const base = await db();
    const { cookie } = await signUp('sasiadka');
    const as = async (method, path) => {
      const { status, data } = await call(method, path, { cookie });
      assert.equal(status, 200, JSON.stringify(data).slice(0, 300));
      return data;
    };
    await call('POST', '/api/character', { cookie, body: { name: 'Radosta', classId: 'warrior', appearance: 'female' } });
    await base.prepare(`UPDATE characters SET level = 60, class_level = 60, tutorial = NULL, pantry = '{"turnip": 40}', resources = '{"wood": 9000, "stone": 9000, "iron-ore": 900}'`).run();
    const PLACE = '/api/brotherhoods/place';
    const asked = async (handler, path, body) => {
      const { DB, count } = rounds(base);
      const request = new Request(`https://insightrpg.com${path}`, { method: body ? 'POST' : 'GET', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, ...(body && { body: JSON.stringify(body) }) });
      const answer = await handler({ env: { DB }, request, now: Date.now() });
      return { count: count(), data: await answer.json() };
    };
    // What time brought the character is settled by the game's own look.
    await as('GET', '/api/character');
    assert.equal((await asked(getPlace, PLACE)).count, 2, 'the first look makes the place');
    const state = async () => JSON.parse((await base.prepare('SELECT state FROM brotherhood_places').first()).state);
    const keep = (place) => base.prepare('UPDATE brotherhood_places SET state = ?').bind(JSON.stringify(place)).run();
    const again = await asked(getPlace, PLACE);
    assert.equal(again.count, 1);
    // The same as the game says it.
    assert.deepEqual({ ...again.data.place, now: 0 }, { ...(await as('GET', PLACE)).place, now: 0 });
    assert.equal((await asked(getOak, `${PLACE}/oak`)).count, 1);
    assert.equal((await asked(getHuntingGround, '/api/brotherhoods/hunting-ground')).count, 1);

    for (const [name, handler, body, change] of [
      ['aim', aimPlace, { room: 'kitchen', aim: 'wagon' }],
      ['send', sendPerson, { person: 'gniewko', room: 'kitchen' }],
      ['wagon', loadWagon, { back: 'gem' }],
      ['feed', feedPlace, { id: 'turnip', count: 3 }, (place) => { place.stores.food = 1; }],
      ['build', buildPlace, { room: 'kitchen' }, (place) => { place.stores = { food: 400, tools: 300, medicine: 20 }; }],
      ['gather', gatherPlace, { all: true }, (place) => { place.roads = [{ way: 'forest', who: ['gniewko'], own: [], until: place.at, back: true, nth: 1, haul: 1, more: 1 }]; }],
    ]) {
      if (change) {
        const place = await state();
        change(place);
        await keep(place);
      }
      // What the goods given before brought into the Encyklopedia, first.
      await as('GET', '/api/character');
      const { count, data } = await asked(handler, `${PLACE}/${name}`, body);
      assert.ok(data.place && data.character, `${name}: ${JSON.stringify(data).slice(0, 300)}`);
      assert.equal(count, 2, name);
    }
  });
});
