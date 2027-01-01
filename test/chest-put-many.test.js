// "Włóż wszystko" and "Włóż zaznaczone" in the Skrzynia Konta (the author,
// 12.12.2026: „Do skrzyni konta powinna być opcja włóż wszystko i włóż
// zaznaczone.”; src/server/chest.js, putManyInChest): everything of a tab
// of the character's own, or the things marked, in one request. Each goes
// in as a single "Włóż" puts it, a good whole; the items in the bag's order
// while the chest has room, and the answer says how many went in of how
// many. The cards keep "Włóż kartę". DECISIONS.md, „Skrzynia konta: włóż
// wszystko i zaznaczone (12.12.2026)”.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const LEVEL = content.balance.account.chestLevel;
const WOOD = content.resources[0].id;
const POTION = content.potions[0].id;
const HERB = content.herbs[0].id;
const OTHER_HERB = content.herbs[1].id;
const MINERAL = content.minerals[0].id;
const PELT = 'material:rare';
const CARD = 'likho';
const CHANGED = 'Coś zmieniło się w międzyczasie. Spróbuj jeszcze raz.';

describe('many things into the Skrzynia Konta at once', () => {
  const { server, call, db, signUp } = useServer({ CARDS: 'on', ENGLISH: 'on' });
  let cookie;

  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  async function create(name, level = LEVEL) {
    const made = await call('POST', '/api/character', { cookie, body: { name, classId: 'warrior', appearance: 'female' } });
    assert.equal(made.status, 201, JSON.stringify(made.data));
    await run('UPDATE characters SET level = ? WHERE name = ?', level, name);
    return (await first('SELECT id FROM characters WHERE name = ?', name)).id;
  }
  const userId = async () => (await first("SELECT id FROM users WHERE login = 'wloz'")).id;
  // An item in the character's bag, its level telling it apart.
  const bagItem = async (id, level) =>
    (
      await run(
        'INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, 0)',
        id,
        JSON.stringify({ base: 'amulet', slot: 'amulet', level, rarity: 'common', affixes: [], implicit: { stat: 'will', value: 2 } }),
      )
    ).meta.last_row_id;
  // An item in the chest, put in by another character, to fill its places.
  const chestItem = async (level) =>
    run(
      'INSERT INTO chest_items (user_id, character_id, item_id, data, created_at, put_at) VALUES (?, 0, 0, ?, 0, 0)',
      await userId(),
      JSON.stringify({ base: 'amulet', slot: 'amulet', level, rarity: 'common', affixes: [], implicit: { stat: 'will', value: 2 } }),
    );
  const holdings = async (name) => {
    const row = await first('SELECT resources, potions, herbs, materials, minerals, foreign_stacks, favorites, scrolls, version FROM characters WHERE name = ?', name);
    return {
      ...Object.fromEntries(['resources', 'potions', 'herbs', 'materials', 'minerals', 'foreign_stacks', 'favorites'].map((column) => [column, JSON.parse(row[column] ?? 'null')])),
      scrolls: row.scrolls,
      version: row.version,
    };
  };
  const bagLevels = async (id) =>
    (await (await db()).prepare('SELECT data FROM items WHERE character_id = ? AND slot IS NULL ORDER BY id').bind(id).all()).results.map((one) => JSON.parse(one.data).level);
  const chestGoods = async () =>
    (await (await db()).prepare('SELECT kind, good, count, traded FROM chest_goods ORDER BY kind, good').all()).results.map((one) => [one.kind, one.good, one.count, one.traded]);
  const chest = async () => (await call('GET', '/api/chest', { cookie })).data.chest;
  const putMany = (body) => call('POST', '/api/chest/put-many', { cookie, body });
  // Requests that start together, as two taps at once (chest-take-many.test.js).
  async function together(bodies) {
    let release;
    const gate = new Promise((resolve) => (release = resolve));
    const answers = bodies.map((body) => {
      const bytes = new TextEncoder().encode(JSON.stringify(body));
      const stream = new ReadableStream(
        {
          async pull(controller) {
            await gate;
            controller.enqueue(bytes);
            controller.close();
          },
        },
        { highWaterMark: 0 },
      );
      return server
        .getWorker()
        .fetch('/api/chest/put-many', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: stream, duplex: 'half' })
        .then(async (response) => ({ status: response.status, data: await response.json() }));
    });
    await new Promise((resolve) => setTimeout(resolve, 300));
    release();
    return Promise.all(answers);
  }

  beforeEach(async () => {
    ({ cookie } = await signUp('wloz'));
  });

  test('„Włóż wszystko”: every item of the bag but the favourites, the newest first, then every good whole; the cards stay; a favourite marked goes in, one no longer', async () => {
    const mira = await create('Mira');
    const [one, two, three] = [await bagItem(mira, 10), await bagItem(mira, 11), await bagItem(mira, 12)];
    await run('UPDATE characters SET favorites = ? WHERE id = ?', JSON.stringify([two]), mira);
    const before = await holdings('Mira');

    const items = await putMany({ all: 'items' });
    assert.equal(items.status, 200, JSON.stringify(items.data));
    // The star keeps an item with the character (1.01.2027).
    assert.deepEqual(items.data.put, { count: 2, of: 2 });
    assert.deepEqual(await bagLevels(mira), [11]);
    assert.deepEqual(items.data.character.bag.map(({ id, favorite }) => [id, favorite]), [[two, true]]);
    assert.deepEqual((await holdings('Mira')).favorites, [two]);
    // With nothing else in the bag there is nothing to put in.
    assert.equal((await putMany({ all: 'items' })).status, 409);
    // Marked, it goes, and is a favourite no longer.
    const marked = await putMany({ items: [two] });
    assert.deepEqual([marked.status, marked.data.put], [200, { count: 1, of: 1 }]);
    assert.deepEqual(await bagLevels(mira), []);
    // As the bag lists them, the newest first; as the character's own.
    assert.deepEqual(
      marked.data.chest.items.map((item) => [item.level, item.own, item.favorite]),
      [
        [12, true, undefined],
        [10, true, undefined],
        [11, true, undefined],
      ],
    );
    assert.equal(await first('SELECT id FROM items WHERE id IN (?, ?, ?)', one, two, three), null);
    const after = await holdings('Mira');
    assert.deepEqual(after.favorites, []);
    assert.equal(after.version, before.version + 2);

    // The goods: all of them, whole, with the pieces got from others marked
    // so; a card of the collection stays where it is.
    await run(
      'UPDATE characters SET resources = ?, potions = ?, herbs = ?, materials = ?, minerals = ?, scrolls = 2, foreign_stacks = ? WHERE id = ?',
      JSON.stringify({ ...before.resources, [WOOD]: 120 }),
      JSON.stringify({ [POTION]: 5 }),
      JSON.stringify({ [HERB]: 30, [OTHER_HERB]: 4 }),
      JSON.stringify({ [PELT]: 4 }),
      JSON.stringify({ [MINERAL]: 3 }),
      JSON.stringify({ [`herb:${HERB}`]: 12, [`material:${PELT}`]: 3 }),
      mira,
    );
    await run('INSERT INTO cards (character_id, monster_id, copies, traded, created_at) VALUES (?, ?, 2, 0, 0)', mira, CARD);
    // The camp's resources it holds, each a good of its own.
    const resources = Object.entries({ ...before.resources, [WOOD]: 120 }).filter(([id, count]) => count > 0 && content.resources.some((resource) => resource.id === id));
    const goods = await putMany({ all: 'goods' });
    assert.equal(goods.status, 200, JSON.stringify(goods.data));
    assert.deepEqual(goods.data.put, { count: resources.length + 6, of: resources.length + 6 });
    const held = await holdings('Mira');
    assert.deepEqual([held.resources, held.potions, held.herbs, held.materials, held.minerals, held.scrolls], [{}, {}, {}, {}, {}, 0]);
    const put = await chestGoods();
    // As the chest lists its rows here: by kind, then by good.
    const order = (a, b) => (a[0] + ':' + a[1] < b[0] + ':' + b[1] ? -1 : 1);
    assert.deepEqual(
      put,
      [
        ['herb', HERB, 30, 12],
        ['herb', OTHER_HERB, 4, 0],
        ['material', PELT, 4, 3],
        ['mineral', MINERAL, 3, 0],
        ['potion', POTION, 5, 0],
        ...resources.map(([id, count]) => ['resource', id, count, 0]),
        ['scroll', content.workshop.scroll.id, 2, 0],
      ].sort(order),
    );
    // The marks of what was got from others stay as they were: the next
    // request drops those of the stacks gone (settleDiscoveries), as after
    // "Włóż".
    assert.deepEqual(held.foreign_stacks, { [`herb:${HERB}`]: 12, [`material:${PELT}`]: 3 });
    assert.deepEqual({ ...(await first('SELECT copies, traded FROM cards WHERE character_id = ? AND monster_id = ?', mira, CARD)) }, { copies: 2, traded: 0 });
    // Taken back, its own pieces come back as they were.
    const back = await call('POST', '/api/chest/take-many', { cookie, body: { goods: [`herb:${HERB}`] } });
    assert.equal(back.status, 200, JSON.stringify(back.data));
    assert.equal((await holdings('Mira')).herbs[HERB], 30);

    // Nothing left: the page missed a change.
    const empty = await putMany({ all: 'items' });
    assert.deepEqual([empty.status, empty.data.error.code, empty.data.error.message], [409, 'character_changed', CHANGED]);
  });

  test('a chest without room for all: the newest items go in, the rest stay and the answer says how much; no room, nothing goes in, but the goods do', async () => {
    const mira = await create('Mira');
    const items = [await bagItem(mira, 10), await bagItem(mira, 11), await bagItem(mira, 12), await bagItem(mira, 13)];
    const { slots } = await chest();
    for (let left = slots - 2; left > 0; left -= 1) await chestItem(5);

    const part = await putMany({ all: 'items' });
    assert.equal(part.status, 200, JSON.stringify(part.data));
    assert.deepEqual(part.data.put, { count: 2, of: 4 });
    assert.equal(part.data.chest.items.length, slots);
    assert.deepEqual(await bagLevels(mira), [10, 11]);

    const full = await putMany({ items: items.slice(0, 2) });
    assert.deepEqual([full.status, full.data.error.code, full.data.error.message], [409, 'chest_full', `Skrzynia Konta mieści ${slots} przedmiotów. Wyjmij coś, żeby włożyć nowy.`]);
    assert.deepEqual(await bagLevels(mira), [10, 11]);

    // The goods take no room: with them, the items that do not fit stay.
    await run('UPDATE characters SET herbs = ? WHERE id = ?', JSON.stringify({ [HERB]: 7 }), mira);
    const mixed = await putMany({ items: [items[0]], goods: [`herb:${HERB}`] });
    assert.equal(mixed.status, 200, JSON.stringify(mixed.data));
    assert.deepEqual(mixed.data.put, { count: 1, of: 2 });
    assert.deepEqual(await bagLevels(mira), [10, 11]);
    assert.deepEqual(await chestGoods(), [['herb', HERB, 7, 0]]);
  });

  test('„Włóż zaznaczone”: only the things marked; one gone meanwhile, a card, a bad list, an item being set or the padlock puts nothing in', async () => {
    const mira = await create('Mira');
    const [one, two, three] = [await bagItem(mira, 10), await bagItem(mira, 11), await bagItem(mira, 12)];
    await run('UPDATE characters SET herbs = ?, materials = ? WHERE id = ?', JSON.stringify({ [HERB]: 8, [OTHER_HERB]: 9 }), JSON.stringify({ [PELT]: 2 }), mira);

    const picked = await putMany({ items: [one, three], goods: [`material:${PELT}`, `herb:${OTHER_HERB}`] });
    assert.equal(picked.status, 200, JSON.stringify(picked.data));
    assert.deepEqual(picked.data.put, { count: 4, of: 4 });
    assert.deepEqual(await bagLevels(mira), [11]);
    // In the bag's order, whatever the order marked.
    assert.deepEqual(
      picked.data.chest.items.map((item) => item.level),
      [12, 10],
    );
    const held = await holdings('Mira');
    assert.deepEqual([held.herbs, held.materials], [{ [HERB]: 8 }, {}]);

    // Marked on a page that missed a put: nothing goes in, also of the rest.
    const stale = await putMany({ items: [two, one], goods: [`herb:${HERB}`] });
    assert.deepEqual([stale.status, stale.data.error.code, stale.data.error.message], [409, 'character_changed', CHANGED]);
    const gone = await putMany({ goods: [`herb:${HERB}`, `material:${PELT}`] });
    assert.deepEqual([gone.status, gone.data.error.code], [409, 'character_changed']);
    assert.deepEqual(await bagLevels(mira), [11]);
    assert.deepEqual((await holdings('Mira')).herbs, { [HERB]: 8 });

    // A list the chest cannot take, a card among them.
    for (const body of [{}, { all: 'gold' }, { items: [] }, { items: ['1'] }, { items: [two, two] }, { goods: ['herb:nothing'] }, { goods: [`card:${CARD}`] }, { goods: HERB }]) {
      const refused = await putMany(body);
      assert.deepEqual([refused.status, refused.data.error.code, refused.data.error.message], [400, 'invalid_put', 'Wybierz, co włożyć do Skrzyni Konta.'], JSON.stringify(body));
    }

    // "Włóż karty spoza talii" (#346, test/chest-cards.test.js) asks for all
    // the cards: Mira has none of her own, so there is nothing to put in.
    const cards = await putMany({ all: 'cards' });
    assert.deepEqual([cards.status, cards.data.error.code], [409, 'no_spare_cards']);

    // An item a gem is being set in (jewelcraft.js): marked, it refuses the
    // request; with "Włóż wszystko" it stays in the bag.
    const setting = await bagItem(mira, 14);
    await run(
      "INSERT INTO activities (character_id, kind, region_id, minutes, started_at, ends_at, seed, hp_at_start, options) VALUES (?, 'jewels', 'workshop', 60, ?, ?, 'x', 100, ?)",
      mira,
      Date.now(),
      Date.now() + 3600000,
      JSON.stringify({ set: true, item: setting, gem: MINERAL }),
    );
    const set = await putMany({ items: [two, setting] });
    assert.deepEqual([set.status, set.data.error.code], [409, 'setting_under_way']);
    const rest = await putMany({ all: 'items' });
    assert.equal(rest.status, 200, JSON.stringify(rest.data));
    assert.deepEqual(rest.data.put, { count: 1, of: 1 });
    assert.deepEqual(await bagLevels(mira), [14]);
    await run('DELETE FROM activities WHERE character_id = ?', mira);

    // Below the chest's level, nothing.
    await run('UPDATE characters SET level = ? WHERE id = ?', LEVEL - 1, mira);
    const locked = await putMany({ all: 'items' });
    assert.deepEqual([locked.status, locked.data.error.code], [403, 'chest_locked']);
    assert.deepEqual(await bagLevels(mira), [14]);

    // The words in English too.
    await run('UPDATE characters SET level = ? WHERE id = ?', LEVEL, mira);
    const english = await server.fetch('/api/chest/put-many', {
      method: 'POST',
      headers: { Cookie: cookie, 'X-Lang': 'en', 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: [] }),
    });
    assert.equal((await english.json()).error.message, 'Choose what to put into the Account Chest.');
  });

  test('two taps at once put each thing in once: none doubled, none lost, the chest never past its places', async () => {
    const mira = await create('Mira');
    await bagItem(mira, 10);
    await bagItem(mira, 11);
    await run('UPDATE characters SET herbs = ?, materials = ? WHERE id = ?', JSON.stringify({ [HERB]: 9 }), JSON.stringify({ [PELT]: 6 }), mira);
    const items = await together([{ all: 'items' }, { all: 'items' }]);
    assert.deepEqual(items.map((one) => one.status).sort(), [200, 409], JSON.stringify(items.map((one) => one.data.error?.code ?? one.status)));
    assert.equal((await first('SELECT COUNT(*) AS rows FROM chest_items')).rows, 2);
    assert.deepEqual(await bagLevels(mira), []);
    const goods = await together([{ all: 'goods' }, { goods: [`material:${PELT}`] }]);
    assert.equal(goods.filter((one) => one.status === 200).length, 1, JSON.stringify(goods.map((one) => one.data.error?.code ?? one.status)));
    const held = await holdings('Mira');
    const left = async (good) => (await first('SELECT COALESCE(SUM(count), 0) AS count FROM chest_goods WHERE good = ?', good)).count;
    assert.equal((held.herbs[HERB] ?? 0) + (await left(HERB)), 9);
    assert.equal((held.materials[PELT] ?? 0) + (await left(PELT)), 6);
  });
});
