// The pockets of the Skrzynia Gildii (src/server/guild-chest.js; the author, 25.12.2026: „Dodaj podziały w Skrzyni Gildii, tak by limit 50
// miejsc obejmował tylko przedmioty, a cała reszta kategorii była możliwa do działania tak jak w Plecaku.”): materials, parts, scrolls, herbs,
// potions, minerals and the Spiżarnia's goods lie in it in stacks, however many, and take none of the places its items have. The rules of an
// item hold for them: the level, the member something waits for, the Nowicjusz; and no piece is ever doubled or lost.
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const { capacity } = content.guilds.chest;
const DAY = 24 * 3600000;
// One good of every kind, with the column its character keeps it in.
const GOODS = [
  ['material', 'material:rare', 'materials'],
  ['part', 'straps', 'parts'],
  ['scroll', 'ward-scroll', 'scrolls'],
  ['herb', 'nettle', 'herbs'],
  ['potion', 'lesser-healing', 'potions'],
  ['mineral', 'quartz', 'minerals'],
  ['pantry', 'roach', 'pantry'],
];

describe('the pockets of the Skrzynia Gildii', () => {
  const { call, db, signUp } = useServer();
  const cookies = {};
  const as = (who, method, path, body) => call(method, path, { cookie: cookies[who], ...(body && { body }) });
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  const row = (who) => first('SELECT * FROM characters WHERE name = ?', who);
  const chest = async (who) => (await as(who, 'GET', '/api/guild/chest')).data;
  const put = (who, kind, key, count, forId = null) => as(who, 'POST', '/api/guild/chest/put-goods', { kind, key, count, forId });
  const take = (who, kind, key, count, forId = null) => as(who, 'POST', '/api/guild/chest/take-goods', { kind, key, count, forId });
  const held = async (who, column, key) => {
    const value = (await row(who))[column];
    return column === 'scrolls' ? value : (JSON.parse(value ?? '{}')[key] ?? 0);
  };
  // The stacks of a chest in short: for whom, the good, how many of it, and how many of them this character may take.
  const short = ({ goods }) => goods.map((one) => [one.forName ?? 'all', one.key, one.count, one.canTake]);

  async function join(name, novice = false) {
    ({ cookie: cookies[name] } = await signUp(name.toLowerCase()));
    await as(name, 'POST', '/api/character', { name, classId: 'warrior', appearance: 'female' });
    await run('UPDATE characters SET level = 30, class_level = 25, gold = 5000, tutorial = NULL WHERE name = ?', name);
    if (name === 'Mira') return as(name, 'POST', '/api/guild/found', { name: 'Leśni Bracia', tag: 'LB' });
    const { guild_id: guildId } = await first('SELECT guild_id FROM guild_members');
    await as('Mira', 'POST', '/api/guild/invite', { name });
    await as(name, 'POST', '/api/guild/accept', { guildId });
    if (!novice) await run('UPDATE guild_members SET probation_until = NULL');
    return null;
  }

  beforeEach(async () => {
    await join('Mira');
    await join('Bolko');
    await join('Zorka');
    for (const [, key, column] of GOODS) for (const name of ['Mira', 'Bolko']) await run(`UPDATE characters SET ${column} = ? WHERE name = ?`, column === 'scrolls' ? 10 : JSON.stringify({ [key]: 10 }), name);
  });

  test('every kind goes in and comes out, and takes no place even in a chest full of items', async () => {
    const database = await db();
    const { guild_id: guild } = await first('SELECT guild_id FROM guild_members');
    const item = JSON.stringify({ base: 'amulet', slot: 'amulet', level: 5, rarity: 'rare', affixes: [], implicit: { stat: 'will', value: 2 } });
    await database.batch(Array.from({ length: capacity }, () => database.prepare("INSERT INTO guild_chest (guild_id, data, created_at, put_by, put_by_name, put_at) VALUES (?, ?, 1, NULL, 'Dawny', 1)").bind(guild, item)));
    for (const [kind, key, column] of GOODS) {
      const answer = await put('Mira', kind, key, 4);
      assert.equal(answer.status, 200, `${kind}: ${JSON.stringify(answer.data.error)}`);
      assert.equal(await held('Mira', column, key), 6, kind);
      // A second time onto the same stack, and another member's beside it.
      assert.equal((await put('Mira', kind, key, 1)).status, 200);
      assert.equal((await put('Bolko', kind, key, 10)).status, 200);
    }
    const seen = await chest('Zorka');
    assert.deepEqual([seen.count, seen.capacity, seen.items.length], [capacity, capacity, capacity]);
    assert.deepEqual(seen.goods.map((one) => [one.kind, one.key, one.count, one.own, one.canTake]), GOODS.map(([kind, key]) => [kind, key, 15, 0, 15]));
    assert.ok(seen.goods.every((one) => one.name && !one.name.includes(':')));
    assert.deepEqual(seen.goods[0].from, [{ name: 'Bolko', count: 10 }, { name: 'Mira', count: 5 }]);
    assert.equal((await first("SELECT COUNT(*) AS n FROM guild_chest WHERE json_extract(data, '$.goods') IS NOT NULL")).n, 2 * GOODS.length);
    for (const [kind, key, column] of GOODS) {
      assert.equal((await take('Zorka', kind, key, 12)).status, 200, kind);
      assert.equal(await held('Zorka', column, key), 12, kind);
    }
    assert.deepEqual((await chest('Zorka')).goods.map((one) => one.count), GOODS.map(() => 3));
  });

  test('its own pieces come back first and as they were; the others count as got from others', async () => {
    // 4 of Mira's 10 were got from others before.
    await run("UPDATE characters SET foreign_stacks = ? WHERE name = 'Mira'", JSON.stringify({ 'herb:nettle': 4 }));
    await put('Bolko', 'herb', 'nettle', 10);
    await put('Mira', 'herb', 'nettle', 10);
    assert.equal(await held('Mira', 'herbs', 'nettle'), 0);
    // Her own 10 first, 4 of them got from others as before, then 3 of Bolko's.
    assert.equal((await take('Mira', 'herb', 'nettle', 13)).status, 200);
    assert.equal(await held('Mira', 'herbs', 'nettle'), 13);
    assert.equal(JSON.parse((await row('Mira')).foreign_stacks)['herb:nettle'], 4 + 3);
    assert.deepEqual(short(await chest('Bolko')), [['all', 'nettle', 7, 7]]);
    assert.deepEqual((await chest('Bolko')).goods[0].from, [{ name: 'Bolko', count: 7 }]);
  });

  test('what waits for one member: only that member takes it, or the one who put it in, back', async () => {
    const zorka = (await row('Zorka')).id;
    await put('Mira', 'mineral', 'quartz', 6, zorka);
    await put('Bolko', 'mineral', 'quartz', 2, zorka);
    await put('Bolko', 'mineral', 'quartz', 3);
    assert.deepEqual(short(await chest('Zorka')), [['Zorka', 'quartz', 8, 8], ['all', 'quartz', 3, 3]]);
    assert.equal((await chest('Zorka')).waiting, 1);
    assert.deepEqual(short(await chest('Mira')), [['all', 'quartz', 3, 3], ['Zorka', 'quartz', 8, 6]]);
    // Bolko takes back his 2 and not a piece more; nobody takes another's as "for all".
    assert.equal((await take('Bolko', 'mineral', 'quartz', 3, zorka)).data.error.code, 'changed');
    assert.equal((await take('Bolko', 'mineral', 'quartz', 2, zorka)).status, 200);
    assert.equal((await take('Bolko', 'mineral', 'quartz', 1, zorka)).data.error.code, 'not_yours');
    assert.equal((await take('Mira', 'mineral', 'quartz', 4)).data.error.code, 'changed');
    assert.equal((await take('Zorka', 'mineral', 'quartz', 6, zorka)).status, 200);
    assert.equal(await held('Zorka', 'minerals', 'quartz'), 6);
    // The one it waited for has left: it is for all.
    await put('Mira', 'mineral', 'quartz', 1, zorka);
    assert.equal((await as('Zorka', 'POST', '/api/guild/leave')).status, 200);
    assert.deepEqual(short(await chest('Bolko')), [['all', 'quartz', 4, 4]]);
    assert.equal((await as('Bolko', 'POST', '/api/guild/leave')).status, 200);
    assert.equal((await as('Mira', 'POST', '/api/guild/leave')).data.error.code, 'chest_not_empty');
  });

  test('a Nowicjusz takes only what waits for it and its own; below the level nothing but its own', async () => {
    await join('Nowy', true);
    await run("UPDATE guild_members SET probation_until = ? WHERE character_id = (SELECT id FROM characters WHERE name = 'Nowy')", Date.now() + DAY);
    const id = (await row('Nowy')).id;
    await put('Mira', 'part', 'straps', 5);
    await put('Mira', 'part', 'straps', 2, id);
    assert.deepEqual(short(await chest('Nowy')), [['Nowy', 'straps', 2, 2], ['all', 'straps', 5, 0]]);
    assert.equal((await take('Nowy', 'part', 'straps', 1)).data.error.code, 'novice');
    assert.equal((await take('Nowy', 'part', 'straps', 2, id)).status, 200);
    assert.equal((await put('Nowy', 'part', 'straps', 1)).status, 200);
    assert.equal((await take('Nowy', 'part', 'straps', 1)).status, 200);
    await run("UPDATE characters SET level = 10 WHERE name = 'Bolko'");
    assert.equal((await put('Bolko', 'part', 'straps', 1)).data.error.code, 'chest_level');
    assert.equal((await take('Bolko', 'part', 'straps', 1)).data.error.code, 'chest_level');
  });

  test('taps at once: no piece doubled, none lost; and only what it has, of what the game knows', async () => {
    await put('Mira', 'potion', 'lesser-healing', 10);
    const takes = await Promise.all(['Bolko', 'Zorka', 'Bolko', 'Zorka'].map((who) => take(who, 'potion', 'lesser-healing', 4)));
    const got = takes.filter((one) => one.status === 200).length;
    const left = (await chest('Mira')).goods[0]?.count ?? 0;
    assert.equal(4 * got + left, 10, JSON.stringify(takes.map((one) => one.data.error?.code ?? 'ok')));
    assert.equal((await held('Bolko', 'potions', 'lesser-healing')) + (await held('Zorka', 'potions', 'lesser-healing')), 10 + 4 * got);
    const puts = await Promise.all([1, 2, 3].map(() => put('Mira', 'herb', 'nettle', 7)));
    assert.equal(puts.filter((one) => one.status === 200).length, 1);
    assert.deepEqual([await held('Mira', 'herbs', 'nettle'), (await chest('Mira')).goods.find((one) => one.kind === 'herb').count], [3, 7]);
    for (const [body, code] of [
      [{ kind: 'herb', key: 'nettle', count: 4 }, 'not_enough'],
      [{ kind: 'herb', key: 'nettle', count: 1.5 }, 'not_enough'],
      [{ kind: 'herb', key: 'nettle', count: -1 }, 'not_enough'],
      [{ kind: 'herb', key: 'quartz', count: 1 }, 'item_not_found'],
      [{ kind: 'resource', key: 'wood', count: 1 }, 'item_not_found'],
      [{ kind: 'gold', key: 'gold', count: 1 }, 'item_not_found'],
    ])
      assert.equal((await as('Mira', 'POST', '/api/guild/chest/put-goods', body)).data.error.code, code, JSON.stringify(body));
    for (const count of [0, -5, 1.5, '3']) assert.equal((await take('Bolko', 'herb', 'nettle', count)).data.error.code, 'invalid_count', String(count));
    assert.equal((await take('Bolko', 'mineral', 'quartz', 1)).data.error.code, 'not_in_chest');
  });
});
