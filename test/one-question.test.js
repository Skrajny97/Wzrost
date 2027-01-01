// Every request of a player learns who asks and reads the whole character in
// one question to the database (characters.js requirePlayer, 24.12.2026: „serio
// się gra zacina”): asked one after another they were three, some 15 ms each.
// So does the glade of the Teren Bractw (brotherhood-place.js), with its place
// in the same question, and whatever is done there is one more: the change with
// the character as it is after it.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { aimPlace, buildPlace, feedPlace, gatherPlace, getOak, getPlace, loadWagon, sendPerson, skipAtPlace } from '../src/server/brotherhood-place.js';
import { getHuntingGround } from '../src/server/brotherhoods.js';
import { characterProfile, getCharacter, loadCharacter, loadPlayer, requirePlayer } from '../src/server/characters.js';
import { readChat } from '../src/server/chat.js';
import { friendsView, ranking } from '../src/server/community.js';
import { getConquest } from '../src/server/conquest.js';
import { readFeatures } from '../src/server/features.js';
import { getGuildCard } from '../src/server/guild-applications.js';
import { getGuildFameChest } from '../src/server/guild-fame-chest.js';
import { guildRanking } from '../src/server/guild-fame.js';
import { getGuildSiege } from '../src/server/guild-siege.js';
import { getGuild } from '../src/server/guilds.js';
import { claimHunt } from '../src/server/hunts.js';
import { getOnlinePlayers } from '../src/server/online.js';
import { getParty } from '../src/server/parties.js';
import { content } from './helpers/content.js';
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
  const FLAGS = { SETTLEMENT: 'on', BROTHERHOODS: 'on', PACE: 'data' };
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
    await base.prepare(`UPDATE characters SET level = 60, class_level = 60, tutorial = NULL, time_points = 500, pantry = '{"turnip": 40}', resources = '{"wood": 9000, "stone": 9000, "iron-ore": 900}'`).run();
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
      ['skip', skipAtPlace, { minutes: 61 }],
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

// Najazdy (INVASIONS, invasions.js) add nothing to wait for: what lights
// their dot is read with the character, and the Najeźdźca at an
// exploration's end with the exploration (the author's side, 24.12.2026).
describe('with the Najazdy on', () => {
  const FLAGS = { SETTLEMENT: 'on', ARENA: 'on', PACE: 'data' };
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

    // The report, three times of the same kind of exploration, once with a
    // Najeźdźca who has been at its end and once with an echo, which comes
    // where nobody has: picked with the exploration and fought with the report.
    const claimed = async (flags, invaded, at, echo) => {
      assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: content.areas[0].id, minutes: 60 }, now: at })).status, 201);
      if (invaded) {
        const [{ id }, { seed }] = [await base.prepare('SELECT id FROM characters').first(), await base.prepare('SELECT seed FROM activities').first()];
        await base.prepare("INSERT INTO invasions (target_id, seed, invader_id, day, created_at, ratio, invader, winner, settled_at) VALUES (?, ?, NULL, 'x', 1, 1, '{}', 'none', 1)").bind(id, seed).run();
      }
      readFeatures(flags);
      const { DB, count } = rounds(base);
      const answer = await claimHunt({ env: { DB }, request: new Request('https://insightrpg.com/api/hunts/claim', { method: 'POST', headers, body: '{}' }), now: at + 2 * 3_600_000 });
      assert.equal((await answer.json()).report.invasion?.echo, echo);
      return count();
    };
    const plain = await claimed(FLAGS, false, now);
    assert.equal(await claimed({ ...FLAGS, INVASIONS: 'on' }, true, now + 3 * 3_600_000), plain);
    const { cookie: another } = await signUp('drugie');
    await call('POST', '/api/character', { cookie: another, body: { name: 'Drugie', classId: 'mage', appearance: 'female' }, now });
    await base.prepare('INSERT INTO rifts (character_id, open, chosen_at, strength) SELECT id, 1, 1, 100 FROM characters').run();
    assert.equal(await claimed({ ...FLAGS, INVASIONS: 'on' }, false, now + 6 * 3_600_000, true), plain);
    readFeatures({});
  });
});

// A guild's crest (3460, src/server/guild-crest.js) is one more word of the
// question for its tag (tag-and-crest.js) or of the row it is read with: no
// look asks the database for anything more once a guild has chosen one.
describe("with a guild's crest", () => {
  const FLAGS = { GUILD_BOARD: 'on', CONQUEST: 'on', CONQUEST_BARS: 'on' };
  const { call, db, signUp } = useServer({ ...FLAGS, TEST_CLOCK: 'on' });

  // A database that counts its questions, those asked together one by one.
  function counting(base) {
    let count = 0;
    const asked = (run) => {
      count += 1;
      return run();
    };
    const statement = (raw) => ({ raw, bind: (...values) => statement(raw.bind(...values)), first: (column) => asked(() => (column === undefined ? raw.first() : raw.first(column))), all: () => asked(() => raw.all()), run: () => asked(() => raw.run()) });
    return {
      DB: {
        prepare: (sql) => statement(base.prepare(sql)),
        batch: (list) => {
          count += list.length;
          return base.batch(list.map((one) => one.raw));
        },
      },
      count: () => count,
    };
  }

  test('every look with the tag of a guild asks for as much as without one', async () => {
    readFeatures(FLAGS);
    // Monday 30 November 2026, 00:10 in Poland, and an hour later.
    const now = Date.UTC(2026, 10, 29, 23, 10);
    const base = await db();
    const run = (sql, ...binds) => base.prepare(sql).bind(...binds).run();
    const cookies = {};
    const as = async (name, method, path, body, at = now) => {
      const { status, data } = await call(method, path, { cookie: cookies[name], body, now: at });
      assert.ok(status < 300, `${path}: ${JSON.stringify(data).slice(0, 300)}`);
      return data;
    };
    for (const [name, guild, tag] of [['Ada', 'Gontyna', 'GT'], ['Dana', 'Kruki', 'KR']]) {
      ({ cookie: cookies[name] } = await signUp(name.toLowerCase()));
      await as(name, 'POST', '/api/character', { name, classId: 'warrior', appearance: 'female' });
      await run('UPDATE characters SET level = 120, class_level = 99, gold = 5000, seen_at = ? WHERE name = ?', now, name);
      await run('UPDATE users SET chat_rules_at = 1, seen_at = ? WHERE login = ?', now, name.toLowerCase());
      await as(name, 'POST', '/api/guild/found', { name: guild, tag }, now - 86_400_000);
      await run("INSERT INTO guild_fame (guild_id, week, points) SELECT id, '2026-W40', 100 FROM guilds WHERE tag = ?", tag);
    }
    const { id } = await base.prepare("SELECT id FROM guilds WHERE tag = 'GT'").first();
    await as('Ada', 'POST', '/api/chat', { channel: 'global', text: 'Dzień dobry' });
    await as('Ada', 'POST', '/api/friends/invite', { name: 'Dana' });
    await as('Ada', 'POST', '/api/party/invite', { name: 'Dana' });
    // One territory of the Podbój in the guild's hands.
    await as('Dana', 'GET', '/api/guild/conquest');
    await run("UPDATE conquest_territories SET guild_id = ?, tenure = tenure + 1, since = ?, ends_at = ? WHERE kind = 'mine' AND copy = 1", id, now, now + 86_400_000);

    const later = now + 3_600_000;
    await run('UPDATE users SET seen_at = ?', later);
    const looks = [
      ['Ada', '/api/character', getCharacter],
      ['Ada', '/api/guild', getGuild],
      ['Ada', '/api/guild/fame-chest', getGuildFameChest],
      ['Ada', '/api/party', getParty],
      ['Dana', '/api/chat?channel=global', readChat],
      ['Dana', '/api/friends', friendsView],
      ['Dana', '/api/online/players', getOnlinePlayers],
      ['Dana', '/api/ranking', ranking],
      ['Dana', '/api/ranking/guilds?period=all', guildRanking],
      ['Dana', '/api/profile/Ada', characterProfile, { name: 'Ada' }],
      ['Dana', `/api/guild/card?id=${id}`, getGuildCard],
      ['Dana', '/api/guild/conquest', getConquest],
      ['Dana', '/api/guild/siege', getGuildSiege],
    ];
    const asked = async () => {
      const counts = {};
      for (const [name, path, look, params] of looks) {
        // The first look makes what the hour or the week brings.
        await as(name, 'GET', path, undefined, later);
        const { DB, count } = counting(base);
        const answer = await look({ env: { DB }, request: new Request(`https://insightrpg.com${path}`, { headers: { Cookie: cookies[name] } }), now: later, params });
        counts[path] = [count(), (await answer.text()).includes('oak-green')];
      }
      return counts;
    };
    const without = await asked();
    await as('Ada', 'POST', '/api/guild/crest', { sign: 'oak', colour: 'green' });
    assert.deepEqual(await asked(), Object.fromEntries(Object.entries(without).map(([path, [count]]) => [path, [count, true]])));
    readFeatures({});
  });
});
