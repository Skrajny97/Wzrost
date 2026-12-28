// The Kronika of a guild (src/server/guild-chronicle.js; DECISIONS.md, „Kronika w Sali
// Narad”): the System's lines are read there, the old ones too, and are no part of the
// guild's chat any more. They are not among its messages, light nothing and take the
// place of none, nor the messages theirs, and the looks at the chat do not pay for them.
// All names are made up.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import guilds from '../data/guilds.json' with { type: 'json' };
import chat from '../data/chat.json' with { type: 'json' };
import { latestChat, readChat } from '../src/server/chat.js';
import { readFeatures } from '../src/server/features.js';
import { chroniclePicture, readChronicle, trimChronicles } from '../src/server/guild-chronicle.js';
import { useServer } from './helpers/server.js';

const VARS = { GUILD_BOARD: 'on', GUILD_FORUM: 'on', TUTORIAL_TESTS: '', ENGLISH: 'on' };
const { shown, icons } = guilds.chronicle;
const joined = icons.find(({ keys }) => keys.includes('joined')).icon;
const { keep } = chat.rules;
// The minute of a day the oldest lines go in.
const TRIM = Date.UTC(2026, 11, 29, 3, 7);

test('a line has a picture of what it names, else its icon', () => {
  const { conquest, laboratory } = guilds;
  const mine = conquest.kinds.find((kind) => kind.id === 'mine');
  const [left, top, right, bottom] = mine.area;
  const at = chroniclePicture('conquestTaken', { territory: { kind: 'mine', copy: 2 }, name: 'Radomira' });
  assert.deepEqual([at.map, at.at], [conquest.art, [(left + right) / 2, (top + bottom) / 2]]);
  assert.deepEqual(chroniclePicture('gateFell', { monster: 'zmij', name: 'Radomira', stage: 2 }), { monster: 'zmij' });
  assert.deepEqual(chroniclePicture('laboratory', { technology: 'economy', level: 3 }), { technology: 'economy' });
  // A building of the old Siedziba by the technology it became.
  const [tactics] = laboratory.technologies;
  assert.deepEqual(chroniclePicture('seat', { building: tactics.id, level: 1 }), { technology: tactics.art });
  assert.deepEqual(chroniclePicture('patron', { god: 'perun' }), { god: 'perun' });
  assert.deepEqual(chroniclePicture('mapRoad', { mapPlace: 'camp' }), { place: 'camp' });
  assert.deepEqual(chroniclePicture('joined', { name: 'Radomira' }), { icon: joined });
  assert.equal(chroniclePicture('gone', {}), null);
});

describe('Kronika gildii', () => {
  const { call, db, signUp } = useServer(VARS);
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const all = async (sql, ...binds) => (await (await db()).prepare(sql).bind(...binds).all()).results;
  const get = (path, cookie) => call('GET', path, { cookie });
  const characterId = async (name) => (await all('SELECT id FROM characters WHERE name = ?', name))[0].id;
  const player = async (login, name) => {
    const { cookie } = await signUp(login);
    await call('POST', '/api/character', { cookie, body: { name, classId: 'mage', appearance: 'female' } });
    await run('UPDATE characters SET level = 30 WHERE name = ?', name);
    await run('UPDATE users SET chat_rules_at = 1 WHERE login = ?', login);
    return cookie;
  };
  const guild = async (name, tag, members) => {
    const { meta } = await run('INSERT INTO guilds (name, name_key, tag, created_at) VALUES (?, ?, ?, 1)', name, name.toLowerCase(), tag);
    for (const [who, role] of members) await run('INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES (?, ?, ?, 1)', await characterId(who), meta.last_row_id, role);
    return meta.last_row_id;
  };
  // `count` lines of the System in a guild, or messages of `who`, the last of them last.
  const written = (guildId, who, { count = 1, system = 0, key = null, params = {}, text = 'Wpis' } = {}) =>
    run(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?1)
       INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at, system, chronicle)
       SELECT ?2, c.user_id, c.id, c.name, 30, 'mage', ?3 || CASE WHEN ?1 > 1 THEN ' ' || i ELSE '' END, 1000 + i, ?4, ?5 FROM n, characters c WHERE c.name = ?6 ORDER BY i`,
      count, `guild:${guildId}`, text, system, key && JSON.stringify({ key, params }), who,
    );
  const line = (guildId, who, key, params) => written(guildId, who, { system: 1, key, params });
  let leader;
  let member;
  let guildId;

  beforeEach(async () => {
    leader = await player('lider', 'Mirogniew');
    member = await player('czlonek', 'Sulimir');
    guildId = await guild('Leśni Bracia', 'LB', [['Mirogniew', 'leader'], ['Sulimir', 'member']]);
  });

  test('the lines are read there, the newest first and page by page, by the members alone, in their own language, and nowhere on the chat', async () => {
    const outside = await player('obcy', 'Witomira');
    const other = await player('inny', 'Wszebor');
    const rival = await guild('Wilcza Sfora', 'WS', [['Wszebor', 'leader']]);
    await line(rival, 'Wszebor', 'joined', { name: 'Wszebor' });
    // One the old version wrote, one without a key (a leader away), a message between.
    await line(guildId, 'Mirogniew', 'laboratory', { technology: 'economy', level: 7 });
    await written(guildId, 'Mirogniew', { text: 'Kto idzie za Bramę?' });
    await written(guildId, 'Mirogniew', { system: 1, text: 'Mirogniew nie zagląda do gry od 4 dni.' });
    await line(guildId, 'Sulimir', 'joined', { name: 'Sulimir' });

    const { data } = await get('/api/guild/chronicle', member);
    assert.deepEqual(data.lines.map(({ text }) => text), ['Nowy członek gildii: Sulimir.', 'Mirogniew nie zagląda do gry od 4 dni.', 'Laboratorium: Gospodarka wchodzi na 7. poziom.']);
    assert.deepEqual(data.lines.map(({ picture }) => picture), [{ icon: joined }, undefined, { technology: 'economy' }]);
    assert.deepEqual([data.next, data.lines[0].at], [null, 1001]);
    assert.deepEqual((await get('/api/guild/chronicle', other)).data.lines.map(({ text }) => text), ['Nowy członek gildii: Wszebor.']);
    const refused = await get('/api/guild/chronicle', outside);
    assert.deepEqual([refused.status, refused.data.error.code], [403, 'no_guild']);
    assert.equal((await get('/api/guild/chronicle')).status, 401);

    // On the chat only what people wrote, and the newest line lights nothing.
    const chatOf = async (cookie, query = '') => (await get(`/api/chat?channel=guild${query}`, cookie)).data.messages.map(({ id, text, system }) => ({ id, text, system }));
    const [said] = await chatOf(member);
    assert.deepEqual([(await chatOf(member)).length, said.text, said.system], [1, 'Kto idzie za Bramę?', undefined]);
    assert.deepEqual(await chatOf(member, `&after=${said.id}&from=${said.id}`), []);
    assert.equal((await get('/api/chat/latest', member)).data.guild.latest, said.id);
    // For the one who wrote it nobody has written anything.
    assert.equal((await get('/api/chat/latest', leader)).data.guild.latest, 0);

    // More of them than a page: the older ones after `next`, each once.
    await written(guildId, 'Mirogniew', { count: shown, system: 1 });
    const first = (await get('/api/guild/chronicle', member)).data;
    assert.deepEqual([first.lines.length, first.lines[0].text, first.next], [shown, `Wpis ${shown}`, first.lines.at(-1).id]);
    const second = (await get(`/api/guild/chronicle?before=${first.next}`, member)).data;
    assert.deepEqual([second.lines.length, second.lines[0].text, second.next], [3, 'Nowy członek gildii: Sulimir.', null]);

    // Who leaves reads them no more.
    assert.equal((await call('POST', '/api/guild/leave', { cookie: member })).status, 200);
    assert.equal((await get('/api/guild/chronicle', member)).data.error.code, 'no_guild');
  });

  test('neither the lines nor the messages push the others out: each keeps its own last ones', async () => {
    const other = await guild('Wilcza Sfora', 'WS', []);
    await written(guildId, 'Sulimir', { count: keep, text: 'Rozmowa' });
    await written(guildId, 'Mirogniew', { count: keep + 2, system: 1, text: 'Linijka' });
    await written(other, 'Mirogniew', { count: 5, system: 1, text: 'Cudza' });
    const count = async (channel, system) => (await all('SELECT COUNT(*) AS n, MIN(id) AS oldest FROM chat_messages WHERE channel = ? AND system = ?', `guild:${channel}`, system))[0];
    const oldest = (await count(guildId, 0)).oldest;

    // One more message takes the place of the oldest message, and of no line.
    assert.equal((await call('POST', '/api/chat', { cookie: leader, body: { channel: 'guild', text: 'Jeszcze jedna.' } })).status, 201);
    assert.deepEqual(await count(guildId, 0), { n: keep, oldest: oldest + 1 });
    assert.equal((await count(guildId, 1)).n, keep + 2);

    // The lines over their own number go once a day, each guild's by themselves.
    const d = await db();
    assert.equal(await trimChronicles(d, TRIM - 60000), 0);
    assert.equal((await count(guildId, 1)).n, keep + 2);
    assert.equal(await trimChronicles(d, TRIM), 2);
    assert.deepEqual([(await count(guildId, 1)).n, (await count(guildId, 0)).n, (await count(other, 1)).n], [keep, keep, 5]);
    assert.equal((await get('/api/guild/chronicle', member)).data.lines[0].text, `Linijka ${keep + 2}`);
  });

  test('the looks at the chat read no line of the System, however many came since a person last wrote', async () => {
    readFeatures(VARS);
    const d = await db();
    // What an address reads of the database, by the game's own code.
    const spent = async (way, path) => {
      let rows = 0;
      const added = (result) => ((rows += result.meta.rows_read), result);
      const counting = (raw) => ({ raw, bind: (...values) => counting(raw.bind(...values)), all: async () => added(await raw.all()), run: async () => added(await raw.run()), first: async (column) => { const row = added(await raw.all()).results[0] ?? null; return column ? row?.[column] : row; } });
      const DB = { prepare: (sql) => counting(d.prepare(sql)), batch: async (statements) => (await d.batch(statements.map((statement) => statement.raw))).map(added) };
      const answer = await way({ env: { ...VARS, DB }, request: new Request(`https://insightrpg.com${path}`, { headers: { Cookie: member } }), now: Date.now() });
      assert.equal(answer.status, 200, path);
      return rows;
    };
    await written(guildId, 'Mirogniew', { count: 60 });
    const [{ last, first }] = await all("SELECT MAX(id) AS last, MIN(id) AS first FROM chat_messages WHERE system = 0");
    const looks = [[latestChat, '/api/chat/latest'], [readChat, '/api/chat?channel=guild'], [readChat, `/api/chat?channel=guild&after=${last}&from=${first}`]];
    // The first look of all marks the reader as online.
    await spent(...looks[0]);
    const before = [];
    for (const look of looks) before.push(await spent(...look));
    await written(guildId, 'Mirogniew', { count: 300, system: 1 });
    for (const [index, look] of looks.entries()) assert.equal(await spent(...look), before[index], look[1]);
    // The Kronika itself: the page asked for and a look at who asks.
    assert.ok((await spent(readChronicle, '/api/guild/chronicle')) < 2 * shown);
  });
});
