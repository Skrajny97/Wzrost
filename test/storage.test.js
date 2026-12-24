// The Przechowalnia of the Warsztat and the Szlifiernia (842, the author,
// 12.11.2026: "Niech w warsztacie będzie przechowalnia niech to nie trafia
// od razu do plecaka i można od razu z pozycji przechowalni rozbierać i
// sprzedawać wyprodukowane albo wlozyc do plecaka jesli jest miejsce"): what
// the orders make waits there, out of the bag and with no limit; marked
// items go to the bag while it has room for all of them, to the scrapper,
// or onto the Stół rozbiórki, and an order taken off the table gives its
// items back there. Since 30.11.2026 the player may choose the bag for
// what is made instead (the author: „gracz, jeśli ma miejsce w Plecaku, ma
// prawo zdecydować czy rzecz wyląduje w Plecaku czy w Przechowalni”): it
// goes there while the bag has room, and the rest waits in the
// Przechowalnia.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { createRng, generateItem, sellPrice } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

describe('the Przechowalnia', () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on' });
  let cookie;

  beforeEach(async () => {
    ({ cookie } = await signUp('skladniczka'));
    await call('POST', '/api/character', { cookie, body: { name: 'Skladniczka', classId: 'warrior', appearance: 'female' } });
    await run(`UPDATE characters SET level = 15, xp = 0, parts = '{"scraps":30}', resources = '{"wood":50,"stone":200,"iron-ore":40}'`);
  });

  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const character = async () => (await call('GET', '/api/character', { cookie })).data.character;
  const act = (kind, ids) => call('POST', `/api/professions/storage/${kind}`, { cookie, body: { ids } });
  const helmet = (seed) => generateItem({ baseId: 'helmet', level: 15, rarityId: 'common' }, createRng(seed), content);
  // An item put straight into the Przechowalnia, by its id there.
  const store = async (item) => (await run('INSERT INTO storage_items (character_id, data, created_at) SELECT id, ?, 0 FROM characters', JSON.stringify(item))).meta.last_row_id;
  // The bag filled up to `free` places left.
  async function fillBag(free) {
    const view = await character();
    for (let left = view.bagCapacity - view.bagUsed; left > free; left--) {
      await run('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters', JSON.stringify({ base: 'ring', slot: 'ring', level: 1, rarity: 'common', affixes: [] }));
    }
  }
  const stored = (view) => view.professions.storage.items;
  // "Gotowe przedmioty trafiają:" with `to` ('bag' or 'storage').
  const destination = (to) => call('POST', '/api/professions/storage/destination', { cookie, body: { to } });
  const craft = (count) => call('POST', '/api/professions/craft', { cookie, body: { baseId: 'sword', rarity: 'common', count } });
  // Moves the character's work `minutes` into the past.
  const age = (minutes) => run('UPDATE activities SET started_at = started_at - ?, ends_at = ends_at - ?', minutes * 60000, minutes * 60000);
  const claim = async () => (await call('POST', '/api/hunts/claim', { cookie })).data;
  const swords = (items) => items.filter((item) => item.base === 'sword').length;

  test('an order of the Warsztat brings its items into the Przechowalnia, however full the bag, with their price and parts', async () => {
    await fillBag(0);
    // The Przechowalnia unless the player chooses the bag.
    assert.equal((await character()).professions.storage.toBag, false);
    const started = await call('POST', '/api/professions/craft', { cookie, body: { baseId: 'sword', rarity: 'common', count: 2 } });
    assert.equal(started.status, 201, JSON.stringify(started.data));
    assert.deepEqual(stored(started.data.character), []);
    await run('UPDATE activities SET started_at = started_at - ?, ends_at = ends_at - ?', 120 * 60000, 120 * 60000);
    const { report, character: after } = (await call('POST', '/api/hunts/claim', { cookie })).data;
    assert.equal(report.items.length, 2);
    assert.equal(report.stored, 'Gotowe przedmioty czekają w Przechowalni, poza plecakiem.');
    assert.equal(after.bagUsed, after.bagCapacity);
    const swords = stored(after);
    assert.deepEqual(swords.map((item) => item.base), ['sword', 'sword']);
    // One made luckier gives its own rarity's part (0.8.50).
    const partOf = (rarity) => content.parts.find((part) => part.rarity === rarity).name;
    for (const item of swords) assert.ok(item.price > 0 && item.salvage.part === partOf(item.rarity) && !('favorite' in item), JSON.stringify([item.rarity, item.salvage]));
  });

  test('"Gotowe przedmioty trafiają:" takes the bag or the Przechowalnia, saved at once, and nothing else', async () => {
    for (const body of [{}, { to: 'plecak' }, { to: true }, { to: null }, { to: ['bag'] }]) {
      const wrong = await call('POST', '/api/professions/storage/destination', { cookie, body });
      assert.deepEqual([wrong.status, wrong.data.error.code], [400, 'invalid_destination'], JSON.stringify(body));
      assert.equal(wrong.data.error.message, 'Wybierz, dokąd mają trafiać gotowe przedmioty.');
    }
    assert.equal((await character()).professions.storage.toBag, false);
    const bag = await destination('bag');
    assert.equal(bag.status, 200, JSON.stringify(bag.data));
    assert.equal(bag.data.character.professions.storage.toBag, true);
    assert.equal((await character()).professions.storage.toBag, true);
    const back = await destination('storage');
    assert.equal(back.status, 200, JSON.stringify(back.data));
    assert.equal(back.data.character.professions.storage.toBag, false);
  });

  test('with the bag chosen, an order of the Warsztat brings its items into the bag', async () => {
    await destination('bag');
    assert.equal((await craft(2)).status, 201);
    await age(120);
    const { report, character: after } = await claim();
    assert.equal(report.items.length, 2);
    assert.equal(report.stored, 'Gotowe przedmioty trafiły do plecaka.');
    assert.equal(swords(after.bag), 2);
    assert.deepEqual(stored(after), []);
  });

  test('with the bag chosen, what does not fit waits in the Przechowalnia, and all of it with the bag full', async () => {
    await destination('bag');
    await fillBag(1);
    assert.equal((await craft(3)).status, 201);
    await age(200);
    const { report, character: after } = await claim();
    assert.equal(report.items.length, 3);
    assert.equal(report.stored, '1 przedmiot zmieścił się w plecaku, a 2 czekają w Przechowalni.');
    assert.equal(swords(after.bag), 1);
    assert.equal(after.bagUsed, after.bagCapacity);
    assert.equal(swords(stored(after)), 2);

    await run(`UPDATE characters SET parts = '{"scraps":30}', resources = '{"wood":50,"stone":200,"iron-ore":40}'`);
    assert.equal((await craft(1)).status, 201);
    await age(60);
    const full = await claim();
    assert.equal(full.report.stored, 'W plecaku nie było miejsca, więc gotowe przedmioty czekają w Przechowalni.');
    assert.equal(swords(full.character.bag), 1);
    assert.equal(swords(stored(full.character)), 3);
  });

  test('called back early with the bag chosen, the items done go into the bag', async () => {
    await destination('bag');
    assert.equal((await craft(3)).status, 201);
    await age(40);
    const { report, character: after } = (await call('POST', '/api/hunts/cancel', { cookie })).data;
    assert.equal(report.items.length, 1);
    assert.equal(report.stored, 'Gotowe przedmioty trafiły do plecaka.');
    assert.equal(swords(after.bag), 1);
    assert.deepEqual(stored(after), []);
  });

  // The bag counted as the claim read it: a claim that lost the race to
  // another change of the character saves nothing (workClaim), so the bag
  // is never filled past its places. Here an item goes into the bag right
  // after the claim read the character, at its first write (the
  // Encyklopedia's record of a herb, settleDiscoveries, as below).
  test('with the bag chosen, a claim that raced a change of the bag fills nothing past its places', async () => {
    await destination('bag');
    await fillBag(1);
    assert.equal((await craft(1)).status, 201);
    await age(60);
    await run(`UPDATE characters SET herbs = '{"comfrey":1}', discovered = '{}'`);
    await run(
      `CREATE TRIGGER filled_meanwhile AFTER UPDATE OF discovered ON characters BEGIN
         INSERT INTO items (character_id, slot, data, created_at) VALUES (NEW.id, NULL, '{"base":"ring","slot":"ring","level":1,"rarity":"common","affixes":[]}', 0);
         UPDATE characters SET version = version + 1 WHERE id = NEW.id;
       END`,
    );
    let raced;
    try {
      raced = await call('POST', '/api/hunts/claim', { cookie });
    } finally {
      await run('DROP TRIGGER IF EXISTS filled_meanwhile');
    }
    assert.equal(raced.status, 409, JSON.stringify(raced.data));
    const view = await character();
    assert.equal(view.bagUsed, view.bagCapacity);
    assert.equal(swords(view.bag), 0);
    // Claimed again, the sword waits in the Przechowalnia, as the bag is full now.
    const { report, character: after } = await claim();
    assert.equal(report.stored, 'W plecaku nie było miejsca, więc gotowe przedmioty czekają w Przechowalni.');
    assert.equal(after.bagUsed, after.bagCapacity);
    assert.equal(swords(stored(after)), 1);
  });

  // The author, 9.12.2026: „nie powinno tak byc, powinno sie liczyc do
  // Encyklopedii”: the Encyklopedia wrote down only the items worn and in
  // the bag, so what the Warsztat made and the player sold or took apart
  // straight from the Przechowalnia never filled it (settleDiscoveries).
  test('what the Warsztat made counts in the Encyklopedia from the Przechowalnia, also sold from there at once', async () => {
    const discovered = async () => JSON.parse((await (await db()).prepare('SELECT discovered FROM characters').first()).discovered ?? '{}');
    await run('DELETE FROM items');
    await run(`UPDATE characters SET discovered = '{}'`);
    assert.equal((await craft(1)).status, 201);
    await age(60);
    const ids = stored((await claim()).character).map((item) => item.id);
    assert.equal(ids.length, 1);
    const sold = await act('sell', ids);
    assert.equal(sold.status, 200, JSON.stringify(sold.data));
    assert.deepEqual(stored(sold.data.character), []);
    assert.equal(swords(sold.data.character.bag), 0);
    assert.ok((await discovered())['item:sword'] >= 1, JSON.stringify(await discovered()));
  });

  test('"Do plecaka" moves every marked item while the bag has room for all of them, and none otherwise', async () => {
    const ids = [await store(helmet('a')), await store(helmet('b')), await store(helmet('c'))];
    await fillBag(2);
    const full = await act('take', ids);
    assert.deepEqual([full.status, full.data.error.code], [409, 'bag_full']);
    assert.equal(full.data.error.message, 'Na zaznaczone przedmioty (3) brakuje miejsca w plecaku: wolnych miejsc jest 2.');
    assert.equal(stored(await character()).length, 3);
    const taken = await act('take', ids.slice(0, 2));
    assert.equal(taken.status, 200, JSON.stringify(taken.data));
    assert.deepEqual(taken.data.taken, { count: 2 });
    assert.deepEqual(stored(taken.data.character).map((item) => item.id), [ids[2]]);
    assert.equal(taken.data.character.bag.filter((item) => item.base === 'helmet').length, 2);
    // Gone from there already, or nothing marked.
    assert.deepEqual([(await act('take', [ids[0]])).status, (await act('take', [ids[0]])).data.error.code], [404, 'item_not_found']);
    assert.equal((await act('take', [])).data.error.code, 'invalid_items');
    assert.equal((await act('take', 'wszystko')).data.error.code, 'invalid_items');
  });

  test('"Sprzedaj" pays the scrapper\'s price for each marked item, once', async () => {
    const items = [helmet('x'), helmet('y')];
    const ids = [await store(items[0]), await store(items[1])];
    const before = await character();
    const sold = await act('sell', ids);
    assert.equal(sold.status, 200, JSON.stringify(sold.data));
    const price = items.reduce((sum, item) => sum + sellPrice(item, content), 0);
    assert.ok(price > 0);
    assert.deepEqual(sold.data.sold, { count: 2, gold: price });
    assert.equal(sold.data.character.gold, before.gold + price);
    assert.deepEqual(stored(sold.data.character), []);
    assert.equal((await act('sell', ids)).status, 404);
    assert.equal((await character()).gold, before.gold + price);
  });

  // The code review, 13.11.2026: with one of the marked items gone at the
  // same moment (sold or taken in another tab), the scrapper paid for the
  // other, but the answer said 0 gold. Here the first goes right after the
  // request read the Przechowalnia, at its first write (the Encyklopedia's
  // record of a herb in the bag, settleDiscoveries).
  test('"Sprzedaj" says the gold paid when one of the marked items went at the same moment', async () => {
    const items = [helmet('p'), helmet('q')];
    const ids = [await store(items[0]), await store(items[1])];
    const before = await character();
    await run(`UPDATE characters SET herbs = '{"comfrey":1}', discovered = '{}'`);
    await run(`CREATE TRIGGER sold_meanwhile AFTER UPDATE OF discovered ON characters BEGIN DELETE FROM storage_items WHERE id = ${ids[0]}; END`);
    let sold;
    try {
      sold = await act('sell', ids);
    } finally {
      await run('DROP TRIGGER IF EXISTS sold_meanwhile');
    }
    assert.equal(sold.status, 200, JSON.stringify(sold.data));
    const price = sellPrice(items[1], content);
    assert.ok(price > 0);
    assert.deepEqual(sold.data.sold, { count: 1, gold: price });
    assert.equal(sold.data.character.gold, before.gold + price);
    assert.deepEqual(stored(sold.data.character), []);
  });

  test('"Rozbierz" puts them on the Stół rozbiórki; taken off its queue, they come back here, whatever the bag', async () => {
    await run("INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'craft-table', 1, 0, 1 FROM characters");
    const ids = [await store(helmet('p')), await store(helmet('q'))];
    const salvaged = await act('salvage', ids);
    assert.equal(salvaged.status, 200, JSON.stringify(salvaged.data));
    assert.equal(salvaged.data.salvaged.count, 2);
    assert.deepEqual(stored(salvaged.data.character), []);
    const { queue } = salvaged.data.character.crafting;
    assert.equal(queue.length, 1);
    assert.deepEqual([queue[0].count, queue[0].stored, queue[0].cancellable], [2, true, true]);
    assert.equal((await act('salvage', ids)).status, 404);

    await fillBag(0);
    const back = await call('POST', '/api/craft/cancel', { cookie, body: { all: true } });
    assert.equal(back.status, 200, JSON.stringify(back.data));
    assert.deepEqual([back.data.cancelled, back.data.items, back.data.stored], [1, 0, 2]);
    assert.equal(stored(back.data.character).length, 2);
    assert.deepEqual(back.data.character.crafting.queue, []);
    // As they were: no mark of where they came from is left on them.
    const { results } = await (await db()).prepare('SELECT data FROM storage_items').all();
    assert.ok(results.every((row) => !('fromStorage' in JSON.parse(row.data))));
  });

  test('without the Warsztat and the Szlifiernia there is no Przechowalnia, and it goes with its character', async () => {
    await run('UPDATE characters SET level = 12');
    assert.equal((await character()).professions.storage, undefined);
    await store(helmet('z'));
    assert.equal((await call('DELETE', '/api/character', { cookie })).status, 200);
    assert.equal((await (await db()).prepare('SELECT COUNT(*) AS count FROM storage_items').first()).count, 0);
  });
});
