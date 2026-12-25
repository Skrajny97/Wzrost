// #403: a guild whose only member has not played that character for a
// week goes by itself at the top of an hour (guilds.js,
// dissolveAbandonedGuilds; the author, 17.12.2026: „Niech gildie, w których
// jest 1 członek, nieaktywny dłużej niż tydzień będą rozwiązywane
// automatycznie.”), the items of its Skrzynia Gildii into the member's
// Skrzynia Konta, its own as they were and another's as from a trade. A
// guild of two, or of one who played within the week, stays.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { useServer } from './helpers/server.js';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe('a guild of one member away for a week dissolves by itself', () => {
  const { server, call, db, signUp } = useServer();
  const cookies = {};

  const as = (login, method, path, body) => call(method, path, { cookie: cookies[login], body });
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  const all = async (sql, ...binds) => (await (await db()).prepare(sql).bind(...binds).all()).results;
  const cron = (at) => server.getWorker().scheduled({ cron: '* * * * *', scheduledTime: new Date(at) });
  const away = (name, at) => run('UPDATE characters SET seen_at = ? WHERE name = ?', at, name);
  const idOf = async (name) => (await first('SELECT id FROM characters WHERE name = ?', name)).id;
  const guildOf = async (name) => (await first('SELECT guild_id FROM guild_members WHERE character_id = ?', await idOf(name)))?.guild_id ?? null;

  async function player(login, name) {
    ({ cookie: cookies[login] } = await signUp(login));
    await call('POST', '/api/character', { cookie: cookies[login], body: { name, classId: 'warrior', appearance: 'female' } });
    await run('UPDATE characters SET level = 30, gold = 5000 WHERE name = ?', name);
  }

  test('at the top of an hour, with its chest into the Skrzynia Konta', async () => {
    for (const [login, name] of [
      ['ala', 'Ala'],
      ['ola', 'Ola'],
      ['iza', 'Iza'],
      ['ewa', 'Ewa'],
    ]) {
      await player(login, name);
    }
    assert.equal((await as('ala', 'POST', '/api/guild/found', { name: 'Strażnicy Puszczy', tag: 'SP' })).status, 200);
    assert.equal((await as('ola', 'POST', '/api/guild/found', { name: 'Bractwo Mgły', tag: 'BM' })).status, 200);
    assert.equal((await as('ewa', 'POST', '/api/guild/found', { name: 'Wilcza Wataha', tag: 'WW' })).status, 200);
    const pair = await guildOf('Ola');
    await as('ola', 'POST', '/api/guild/invite', { name: 'Iza' });
    assert.equal((await as('iza', 'POST', '/api/guild/accept', { guildId: pair })).status, 200);
    // Ala's chest: an item she put in and one the guild won in a war.
    const lone = await guildOf('Ala');
    const ala = await idOf('Ala');
    const item = { data: JSON.stringify({ base: 'sword', rarity: 'rare', level: 12 }) };
    const chest = 'INSERT INTO guild_chest (guild_id, data, created_at, put_by, put_by_name, for_id, put_at, source) VALUES (?, ?, 1, ?, ?, NULL, 2, ?)';
    await run(chest, lone, item.data, ala, 'Ala', 'put');
    await run(chest, lone, item.data, null, '', 'war');
    // And goods (25.12.2026): fish of hers, 2 of them got from others, and
    // herbs another member had left.
    await run(chest, lone, JSON.stringify({ goods: { kind: 'pantry', key: 'roach', count: 6, traded: 2 } }), ala, 'Ala', null);
    await run(chest, lone, JSON.stringify({ goods: { kind: 'herb', key: 'nettle', count: 5 } }), null, 'Dawna', null);
    // The top of an hour to come; Ala, Ola and Iza away for 8 days by then,
    // Ewa for 6.
    const at = Math.ceil(Date.now() / HOUR) * HOUR + HOUR;
    for (const name of ['Ala', 'Ola', 'Iza']) await away(name, at - 8 * DAY);
    await away('Ewa', at - 6 * DAY);
    // Not at the top of an hour: nothing yet.
    await cron(at + MINUTE);
    assert.equal(await guildOf('Ala'), lone);
    await cron(at);
    assert.equal(await guildOf('Ala'), null);
    assert.equal(await first('SELECT id FROM guilds WHERE id = ?', lone), null);
    assert.equal((await all('SELECT id FROM guild_chest WHERE guild_id = ?', lone)).length, 0);
    // The guild of two and the one who played within the week stay.
    assert.equal(await guildOf('Ola'), pair);
    assert.equal(await guildOf('Iza'), pair);
    assert.ok(await guildOf('Ewa'));
    // Both items wait in Ala's Skrzynia Konta: hers as it was, the war's
    // marked as from a trade.
    const kept = await all('SELECT character_id, item_id, data FROM chest_items WHERE user_id = (SELECT user_id FROM characters WHERE id = ?) ORDER BY id', ala);
    assert.equal(kept.length, 2);
    assert.ok(kept.every((row) => row.character_id === ala && row.item_id === 0));
    assert.equal(kept[0].data, item.data);
    assert.equal(JSON.parse(kept[1].data).traded, 1);
    assert.equal(JSON.parse(item.data).traded, undefined);
    // The goods lie there as goods, not as items with nothing to show.
    assert.deepEqual(await all('SELECT kind, good, count, traded FROM chest_goods WHERE character_id = ? ORDER BY kind', ala), [
      { kind: 'herb', good: 'nettle', count: 5, traded: 5 },
      { kind: 'pantry', good: 'roach', count: 6, traded: 2 },
    ]);
    // Ala sees no guild any more.
    assert.ok(!(await as('ala', 'GET', '/api/guild')).data.guild);
    // A later run leaves the guild of two as it is.
    await cron(at + HOUR);
    assert.equal(await guildOf('Ola'), pair);
  });
});
