// Many things at once in the Skrzynia Gildii (src/server/guild-chest-many.js; "Weź zaznaczone" and "Włóż zaznaczone" of its tiles, 3808,
// 28.12.2026): one request moves everything marked on the page, by all the rules of a single thing (guild-chest.test.js,
// guild-chest-goods.test.js), and leaves the same behind as one request for each: the things themselves, whose they are, and a line of the log
// for each. What another member took meanwhile is passed over, what has no place stays where it is, and the answer counts both.
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const { capacity } = content.guilds.chest;
const DAY = 24 * 3600000;
const gem = content.minerals.find((mineral) => mineral.kind === 'gem').id;
const amulet = (level, extra = {}) => ({ base: 'amulet', slot: 'amulet', level, rarity: 'rare', affixes: [], implicit: { stat: 'will', value: 2 }, ...extra });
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
const marks = (forId = null) => GOODS.map(([kind, key]) => ({ kind, key, forId }));

describe('many things at once in the Skrzynia Gildii', () => {
  const { call, db, signUp } = useServer();
  const cookies = {};
  const as = (who, method, path, body) => call(method, path, { cookie: cookies[who], ...(body && { body }) });
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  const all = async (sql, ...binds) => (await (await db()).prepare(sql).bind(...binds).all()).results;
  const chest = async (who) => (await as(who, 'GET', '/api/guild/chest')).data;
  const putMany = (who, things, forId = null) => as(who, 'POST', '/api/guild/chest/put-many', { ...things, forId });
  const takeMany = (who, things) => as(who, 'POST', '/api/guild/chest/take-many', things);
  const put = (who, itemId, forId = null) => as(who, 'POST', '/api/guild/chest/put', { itemId, forId });
  const row = (who) => first('SELECT * FROM characters WHERE name = ?', who);
  const idOf = async (who) => (await row(who)).id;
  const moved = ({ status, data }) => (status === 200 ? data.moved : `${status} ${data.error?.code}`);
  const inBag = async (who, item, slot = null) =>
    (await run('INSERT INTO items (character_id, slot, data, created_at) VALUES ((SELECT id FROM characters WHERE name = ?), ?, ?, 1234)', who, slot, JSON.stringify(item))).meta.last_row_id;
  // `levels` amulets in the bag, one each; their ids.
  const several = async (who, ...levels) => {
    const ids = [];
    for (const level of levels) ids.push(await inBag(who, amulet(level)));
    return ids;
  };
  const bag = async (who) =>
    (await all('SELECT i.data, i.created_at FROM items i JOIN characters c ON c.id = i.character_id WHERE c.name = ? AND i.slot IS NULL ORDER BY i.id', who)).map((one) => ({ ...JSON.parse(one.data), made: one.created_at }));
  // The levels of the items in the bag and in the chest, and the chest's ids by level.
  const levels = async (who) => (await bag(who)).map((item) => item.level);
  const stored = async () => Object.fromEntries((await all("SELECT id, data FROM guild_chest WHERE json_extract(data, '$.goods') IS NULL ORDER BY id")).map((one) => [JSON.parse(one.data).level, one.id]));
  // The log's moves, the oldest first.
  const log = async () =>
    (await all('SELECT kind, name, for_name, data FROM guild_chest_log ORDER BY id')).map(({ kind, name, for_name: forName, data }) => {
      const { goods, level } = JSON.parse(data);
      return [kind, name, forName, goods ? `${goods.key} ×${goods.count}` : level];
    });
  // The character's bag filled up to `free` places short of its capacity.
  async function fill(who, free) {
    const { bagUsed, bagCapacity } = (await as(who, 'GET', '/api/character')).data.character;
    const id = await idOf(who);
    const database = await db();
    const common = JSON.stringify(amulet(1, { rarity: 'common' }));
    const missing = bagCapacity - free - bagUsed;
    await database.batch(Array.from({ length: missing }, () => database.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 1)').bind(id, common)));
  }

  async function join(name) {
    ({ cookie: cookies[name] } = await signUp(name.toLowerCase()));
    await as(name, 'POST', '/api/character', { name, classId: 'warrior', appearance: 'female' });
    await run('UPDATE characters SET level = 30, class_level = 25, gold = 5000, tutorial = NULL WHERE name = ?', name);
    if (name === 'Mira') return as(name, 'POST', '/api/guild/found', { name: 'Leśni Bracia', tag: 'LB' });
    const { guild_id: guildId } = await first('SELECT guild_id FROM guild_members');
    await as('Mira', 'POST', '/api/guild/invite', { name });
    await as(name, 'POST', '/api/guild/accept', { guildId });
    await run('UPDATE guild_members SET probation_until = NULL');
    return null;
  }

  beforeEach(async () => {
    for (const name of ['Mira', 'Bolko', 'Zorka']) await join(name);
    for (const [, key, column] of GOODS) await run(`UPDATE characters SET ${column} = ? WHERE name = 'Mira'`, column === 'scrolls' ? 10 : JSON.stringify({ [key]: 10 }));
  });

  test('marked items go in and come out at once, each as a single "Włóż" and "Weź" moves it, with a line of the log for each', async () => {
    const zorka = await idOf('Zorka');
    const fine = amulet(11, { upgrade: 3, gem });
    const ids = [await inBag('Mira', fine), ...(await several('Mira', 12, 13, 14))];
    await run("UPDATE characters SET favorites = ? WHERE name = 'Mira'", JSON.stringify([ids[1], ids[3]]));
    const done = await putMany('Mira', { items: ids.slice(0, 3) }, zorka);
    assert.equal(done.status, 200, JSON.stringify(done.data).slice(0, 300));
    assert.deepEqual(done.data.moved, { count: 3, of: 3, gone: 0, full: false });
    assert.deepEqual([done.data.count, done.data.character.bag.map((item) => item.level)], [3, [14]]);
    assert.deepEqual(done.data.items.map(({ from, forName, own, canTake }) => [from, forName, own, canTake]), Array(3).fill(['Mira', 'Zorka', true, true]));
    // The star stays with what stayed.
    assert.deepEqual(JSON.parse((await row('Mira')).favorites), [ids[3]]);
    assert.equal((await as('Zorka', 'GET', '/api/guild/todo')).data.todo.chest, true);
    // One of them back to her, as it was; the others to the one they wait for, as from a trade.
    const at = await stored();
    assert.deepEqual(moved(await takeMany('Mira', { items: [at[12]] })), { count: 1, of: 1, gone: 0, full: false });
    const got = await takeMany('Zorka', { items: [at[13], at[11]] });
    assert.deepEqual([got.data.moved, got.data.count, got.data.waiting], [{ count: 2, of: 2, gone: 0, full: false }, 0, 0]);
    assert.deepEqual(await bag('Mira'), [{ ...amulet(14), made: 1234 }, { ...amulet(12), made: 1234 }]);
    assert.deepEqual(await bag('Zorka'), [{ ...amulet(13), traded: 1, made: 1234 }, { ...fine, traded: 1, made: 1234 }]);
    assert.deepEqual(await log(), [
      ['put', 'Mira', 'Zorka', 11],
      ['put', 'Mira', 'Zorka', 12],
      ['put', 'Mira', 'Zorka', 13],
      ['take', 'Mira', null, 12],
      ['take', 'Zorka', null, 13],
      ['take', 'Zorka', null, 11],
    ]);
  });

  test('goods of every kind move whole and leave the same behind as one request for each', async () => {
    const PATHS = { put: '/api/guild/chest/put-goods', take: '/api/guild/chest/take-goods' };
    const seven = { count: 7, of: 7, gone: 0, full: false };
    const columns = [...GOODS.map(([, , column]) => column), 'foreign_stacks'];
    // Mira's 10 of each good, 4 of them got from others, join 2 she left before, beside 3 of Bolko's for all and 5 for Zorka; all for all
    // goes to Zorka, and the 5 too.
    const story = async (many) => {
      const zorka = await idOf('Zorka');
      await run('DELETE FROM guild_chest');
      await run('DELETE FROM guild_chest_log');
      for (const name of ['Mira', 'Bolko', 'Zorka']) {
        const count = { Mira: 12, Bolko: 8, Zorka: 0 }[name];
        for (const [, key, column] of GOODS) await run(`UPDATE characters SET ${column} = ? WHERE name = ?`, column === 'scrolls' ? count : JSON.stringify(count ? { [key]: count } : {}), name);
        await run('UPDATE characters SET foreign_stacks = ? WHERE name = ?', name === 'Mira' ? JSON.stringify(Object.fromEntries(GOODS.map(([kind, key]) => [`${kind}:${key}`, 4]))) : '{}', name);
      }
      const single = async (who, way, count, forId) => {
        for (const [kind, key] of GOODS) assert.equal((await as(who, 'POST', PATHS[way], { kind, key, count, forId })).status, 200, `${who} ${way} ${kind}`);
      };
      await single('Mira', 'put', 2, null);
      await single('Bolko', 'put', 3, null);
      if (many) {
        assert.deepEqual(moved(await putMany('Mira', { goods: marks() })), seven);
        assert.deepEqual(moved(await putMany('Bolko', { goods: marks() }, zorka)), seven);
      } else {
        await single('Mira', 'put', 10, null);
        await single('Bolko', 'put', 5, zorka);
      }
      const full = (await all('SELECT data, put_by_name, for_id FROM guild_chest')).map((one) => JSON.stringify(one)).sort();
      if (many) assert.deepEqual(moved(await takeMany('Zorka', { goods: [...marks(), ...marks(zorka)] })), { ...seven, count: 14, of: 14 });
      else {
        await single('Zorka', 'take', 15, null);
        await single('Zorka', 'take', 5, zorka);
      }
      // What one has given away its own next request takes out of its record of the pieces got from others (settleDiscoveries).
      const people = {};
      for (const name of ['Mira', 'Bolko', 'Zorka']) await as(name, 'GET', '/api/character');
      for (const name of ['Mira', 'Bolko', 'Zorka']) people[name] = await first(`SELECT ${columns.join(', ')} FROM characters WHERE name = ?`, name);
      for (const one of Object.values(people)) for (const column of columns) if (column !== 'scrolls') one[column] = Object.fromEntries(Object.entries(JSON.parse(one[column] ?? '{}')).sort());
      return { full, left: (await all('SELECT id FROM guild_chest')).length, people, log: await log() };
    };
    const one = await story(false);
    const many = await story(true);
    assert.deepEqual(many, one);
    // And what that is: nothing left in the chest or with the two, all 20 of each good with Zorka, all of them got from others.
    assert.equal(many.left, 0);
    assert.deepEqual([many.people.Mira.herbs, many.people.Bolko.herbs, many.people.Zorka.herbs], [{}, {}, { nettle: 20 }]);
    assert.deepEqual([many.people.Mira.scrolls, many.people.Zorka.scrolls], [0, 20]);
    assert.deepEqual(many.people.Zorka.foreign_stacks, Object.fromEntries(GOODS.filter(([kind]) => kind !== 'scroll').map(([kind, key]) => [`${kind}:${key}`, 20]).sort()));
    assert.equal(many.log.length, 6 * GOODS.length);
  });

  test("its own goods come back as they were, and of those for another member only its own", async () => {
    const zorka = await idOf('Zorka');
    await run("UPDATE characters SET foreign_stacks = ? WHERE name = 'Mira'", JSON.stringify({ 'herb:nettle': 4 }));
    await run("UPDATE characters SET herbs = ? WHERE name = 'Bolko'", JSON.stringify({ nettle: 3 }));
    assert.equal((await putMany('Mira', { goods: [{ kind: 'herb', key: 'nettle' }] }, zorka)).status, 200);
    assert.equal((await putMany('Bolko', { goods: [{ kind: 'herb', key: 'nettle' }] }, zorka)).status, 200);
    assert.deepEqual(moved(await takeMany('Mira', { goods: [{ kind: 'herb', key: 'nettle', forId: zorka }] })), { count: 1, of: 1, gone: 0, full: false });
    const { herbs, foreign_stacks: foreign } = await row('Mira');
    assert.deepEqual([JSON.parse(herbs), JSON.parse(foreign)], [{ nettle: 10 }, { 'herb:nettle': 4 }]);
    assert.deepEqual((await chest('Zorka')).goods.map((one) => [one.forName, one.count, one.canTake]), [['Zorka', 3, 3]]);
  });

  test('what another member took meanwhile is passed over and counted; with nothing left the request is refused', async () => {
    assert.equal((await putMany('Mira', { items: await several('Mira', 11, 12, 13), goods: marks() })).status, 200);
    const at = await stored();
    assert.equal((await takeMany('Bolko', { items: [at[12]], goods: marks().slice(0, 2) })).status, 200);
    assert.deepEqual(moved(await takeMany('Zorka', { items: [at[11], at[12], at[13]], goods: marks() })), { count: 7, of: 10, gone: 3, full: false });
    assert.deepEqual([await levels('Zorka'), await levels('Bolko')], [[11, 13], [12]]);
    assert.equal(moved(await takeMany('Zorka', { items: [at[11], at[13]], goods: marks() })), '404 not_in_chest');
    // The same of the bag: one sold or given meanwhile stays out, the rest goes in.
    const [here, away] = await several('Mira', 21, 22);
    await run('DELETE FROM items WHERE id = ?', away);
    assert.deepEqual(moved(await putMany('Mira', { items: [away, here] })), { count: 1, of: 2, gone: 1, full: false });
    assert.equal(moved(await putMany('Mira', { items: [away, here] })), '404 item_not_found');
    assert.equal(moved(await putMany('Mira', { goods: marks() })), '404 item_not_found');
  });

  test('as many items as have a place move, in the order marked; goods take none', async () => {
    assert.equal((await putMany('Mira', { items: await several('Mira', 11, 12, 13), goods: marks() })).status, 200);
    let at = await stored();
    await fill('Bolko', 2);
    assert.deepEqual(moved(await takeMany('Bolko', { items: [at[13], at[11], at[12]] })), { count: 2, of: 3, gone: 0, full: true });
    assert.deepEqual((await levels('Bolko')).slice(-2), [13, 11]);
    assert.equal(moved(await takeMany('Bolko', { items: [at[12]] })), '409 bag_full');
    assert.deepEqual(moved(await takeMany('Bolko', { items: [at[12]], goods: marks() })), { count: 7, of: 8, gone: 0, full: true });
    // The chest with one place left.
    const { guild_id: guild } = await first('SELECT guild_id FROM guild_members');
    const database = await db();
    await database.batch(Array.from({ length: capacity - 2 }, () => database.prepare("INSERT INTO guild_chest (guild_id, data, created_at, put_by, put_by_name, put_at) VALUES (?, ?, 1, NULL, 'Dawny', 1)").bind(guild, JSON.stringify(amulet(5)))));
    const ids = await several('Mira', 31, 32);
    assert.deepEqual(moved(await putMany('Mira', { items: [ids[1], ids[0]] })), { count: 1, of: 2, gone: 0, full: true });
    assert.deepEqual(await levels('Mira'), [31]);
    at = await stored();
    assert.ok(at[32] && !at[31]);
    assert.equal(moved(await putMany('Mira', { items: [ids[0]] })), '409 chest_full');
    assert.equal((await chest('Mira')).count, capacity);
    assert.deepEqual(moved(await putMany('Bolko', { goods: marks() })), { count: 7, of: 7, gone: 0, full: false });
  });

  test('one thing the character may not move refuses the request, and nothing moves', async () => {
    const [zorka, bolko] = [await idOf('Zorka'), await idOf('Bolko')];
    assert.equal((await putMany('Mira', { items: await several('Mira', 11), goods: marks().slice(0, 1) })).status, 200);
    assert.equal((await putMany('Mira', { items: await several('Mira', 12), goods: marks().slice(1, 2) }, zorka)).status, 200);
    const at = await stored();
    const both = { items: [at[11], at[12]], goods: [marks()[0], marks(zorka)[1]] };
    const refused = async (answer, code) => {
      assert.equal(moved(answer), code);
      assert.deepEqual([(await chest('Mira')).items.length, (await chest('Mira')).goods.length], [2, 2], code);
    };
    await refused(await takeMany('Bolko', both), '403 not_yours');
    await refused(await takeMany('Bolko', { goods: both.goods }), '403 not_yours');
    await run('UPDATE guild_members SET probation_until = ? WHERE character_id = ?', Date.now() + DAY, zorka);
    await refused(await takeMany('Zorka', both), '403 novice');
    await refused(await takeMany('Zorka', { goods: both.goods }), '403 novice');
    await run('UPDATE characters SET level = 10 WHERE id = ?', bolko);
    await refused(await takeMany('Bolko', { items: [at[11]] }), '403 chest_level');
    await refused(await takeMany('Bolko', { goods: [marks()[0]] }), '403 chest_level');
    // Into the chest: what stays out of it, for whom, and the level.
    const [good] = await several('Mira', 21);
    const others = { equipped: await inBag('Mira', amulet(22), 'amulet'), item_bound: await inBag('Mira', amulet(23, { bound: true })), setting_under_way: await inBag('Mira', amulet(24)) };
    await run(
      "INSERT INTO activities (character_id, kind, region_id, minutes, started_at, ends_at, seed, hp_at_start, options) VALUES (?, 'jewels', 'workshop', 60, ?, ?, 'x', 100, ?)",
      await idOf('Mira'),
      Date.now(),
      Date.now() + 3600000,
      JSON.stringify({ set: true, item: others.setting_under_way, gem }),
    );
    for (const [code, id] of Object.entries(others)) await refused(await putMany('Mira', { items: [good, id], goods: marks().slice(2) }), `409 ${code}`);
    await refused(await putMany('Mira', { items: [good] }, await idOf('Mira')), '400 self');
    await refused(await putMany('Mira', { items: [good] }, 999999), '404 no_member');
    await refused(await putMany('Mira', { items: [good] }, 'Zorka'), '400 invalid_member');
    await refused(await putMany('Mira', { items: [good] }, bolko), '409 chest_level_other');
    await refused(await putMany('Bolko', { items: await several('Bolko', 25) }), '403 chest_level');
    assert.deepEqual(await levels('Mira'), [21, 23, 24]);
    // Its own a Nowicjusz and one below the level take back, and a Nowicjusz what waits for it.
    assert.equal((await takeMany('Zorka', { items: [at[12]], goods: [marks(zorka)[1]] })).status, 200);
    await run("UPDATE characters SET level = 10 WHERE name = 'Mira'");
    assert.equal((await takeMany('Mira', { items: [at[11]], goods: [marks()[0]] })).status, 200);
    assert.deepEqual([(await chest('Mira')).items, (await chest('Mira')).goods], [[], []]);
  });

  test('members who reach for the same things at once get each of them once, and nothing is lost', async () => {
    const wanted = [11, 12, 13, 14, 15, 16];
    assert.equal((await putMany('Mira', { items: await several('Mira', ...wanted), goods: marks() })).status, 200);
    const at = await stored();
    const answers = await Promise.all([
      takeMany('Bolko', { items: [at[11], at[12], at[13], at[14]], goods: marks().slice(0, 5) }),
      takeMany('Zorka', { items: [at[13], at[14], at[15], at[16]], goods: marks().slice(2) }),
      takeMany('Bolko', { items: [at[11], at[12], at[13], at[14]], goods: marks().slice(0, 5) }),
      takeMany('Mira', { items: [at[12], at[15]], goods: marks().slice(3, 5) }),
    ]);
    // All that was asked for is out, each thing with one of them; a request with nothing left says so.
    const said = JSON.stringify(answers.map(moved));
    for (const answer of answers) assert.ok(answer.status === 200 || ['not_in_chest', 'changed'].includes(answer.data.error.code), said);
    const held = [...(await levels('Bolko')), ...(await levels('Zorka')), ...(await levels('Mira'))];
    assert.deepEqual([...held, ...Object.keys(await stored()).map(Number)].sort(), wanted, said);
    for (const [kind, key, column] of GOODS) {
      const people = await all(`SELECT ${column} AS held FROM characters`);
      const count = people.reduce((sum, one) => sum + (kind === 'scroll' ? one.held : (JSON.parse(one.held ?? '{}')[key] ?? 0)), 0);
      const left = (await chest('Mira')).goods.find((one) => one.kind === kind)?.count ?? 0;
      assert.equal(count + left, 10, `${kind} ${said}`);
    }
    assert.equal((await log()).filter(([kind]) => kind === 'take').length, answers.filter((one) => one.status === 200).reduce((sum, one) => sum + one.data.moved.count, 0));
    // Two taps at once put everything in once, and two members never fill the chest past its places.
    await run('DELETE FROM guild_chest');
    await run('DELETE FROM items');
    const twice = await several('Mira', 21, 22);
    const taps = await Promise.all([putMany('Mira', { items: twice }), putMany('Mira', { items: twice })]);
    assert.deepEqual(taps.map((one) => one.status).filter((status) => status === 200).length, 1, JSON.stringify(taps.map(moved)));
    assert.deepEqual([Object.keys(await stored()).length, await levels('Mira')], [2, []]);
    const { guild_id: guild } = await first('SELECT guild_id FROM guild_members');
    const database = await db();
    await database.batch(Array.from({ length: capacity - 5 }, () => database.prepare("INSERT INTO guild_chest (guild_id, data, created_at, put_by, put_by_name, put_at) VALUES (?, ?, 1, NULL, 'Dawny', 1)").bind(guild, JSON.stringify(amulet(5)))));
    const puts = await Promise.all([putMany('Bolko', { items: await several('Bolko', 31, 32) }), putMany('Zorka', { items: await several('Zorka', 33, 34) })]);
    assert.deepEqual(puts.map((one) => one.data.moved?.count).sort(), [1, 2], JSON.stringify(puts.map(moved)));
    assert.equal((await chest('Mira')).count, capacity);
  });

  test('the old way of one thing at a time goes on beside it, and only what a page marks is a request', async () => {
    const [one, two] = await several('Mira', 11, 12);
    assert.equal((await put('Mira', one)).data.text.endsWith(': w Skrzyni Gildii.'), true);
    assert.equal((await putMany('Mira', { items: [two] })).status, 200);
    const at = await stored();
    assert.equal((await as('Bolko', 'POST', '/api/guild/chest/take', { id: at[12] })).status, 200);
    assert.equal((await takeMany('Bolko', { items: [at[11]] })).status, 200);
    assert.deepEqual(await levels('Bolko'), [12, 11]);
    const herb = { kind: 'herb', key: 'nettle' };
    for (const body of [{}, { items: [] }, { items: 'all' }, { items: [1, 1] }, { items: [1.5] }, { items: ['1'] }, { items: Array.from({ length: 501 }, (_, index) => index + 1) }, { goods: [herb, herb] }, { goods: [null] }, { goods: ['herb:nettle'] }, { goods: [{ kind: 'herb', key: 'quartz' }] }, { goods: [{ kind: 'gold', key: 'gold' }] }, { goods: [{ kind: 'resource', key: 'wood' }] }]) {
      assert.equal(moved(await takeMany('Bolko', body)), '400 invalid_marks', JSON.stringify(body).slice(0, 80));
      assert.equal(moved(await putMany('Bolko', body)), '400 invalid_marks', JSON.stringify(body).slice(0, 80));
    }
    assert.equal((await as('Bolko', 'POST', '/api/guild/leave')).status, 200);
    assert.equal(moved(await takeMany('Bolko', { items: [at[11]] })), '409 no_guild');
    assert.equal(moved(await putMany('Bolko', { goods: [herb] })), '409 no_guild');
  });
});
