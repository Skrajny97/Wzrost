// The Kuźnia (question 326 A; the author: "Kowal i to i rzadkość, niech to
// Bractwo ma zastosowanie jakieś"): Żelisław sells Zwoje ochronne, a few a
// day, and raises an item's rarity by one step, once per item, as far as the
// relation with him lets him; the Bractwo Kowali's reputation lowers his
// gold prices. And once per item he raises its level to its owner's (3762-A, the
// players' proposal of 28.12.2026).

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { createRng, forgeDiscount, forgeTopRarity, generateItem, itemLines, itemView, levelOffer, nextRarity, raiseLevel, raiseOffer, raiseRarity, scrollPrice, sellPrice } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const tuning = content.settlement.forge;
const { standings } = content.settlement;
const sword = generateItem({ baseId: 'sword', level: 20, rarityId: 'rare' }, createRng('kowal'), content);
const rank = (id) => content.rarities.findIndex((rarity) => rarity.id === id);

describe('the Kuźnia in the engine', () => {
  test('the next rarity is one step up, none above the top', () => {
    assert.equal(nextRarity({ rarity: 'common' }, content).id, 'rare');
    assert.equal(nextRarity({ rarity: 'mythic' }, content).id, 'divine');
    assert.equal(nextRarity({ rarity: 'divine' }, content), null);
  });

  test('a better relation lets the smith go higher, a better reputation costs less', () => {
    const tops = standings.map((standing) => rank(forgeTopRarity(standing.points, content)));
    tops.forEach((top, index) => index > 0 && assert.ok(top > tops[index - 1], standings[index].id));
    assert.equal(forgeTopRarity(standings.at(-1).points, content), 'divine');
    assert.equal(forgeDiscount(0, content), 0);
    const prices = standings.map((standing) => scrollPrice(standing.points, content));
    assert.equal(prices[0], tuning.scroll.gold);
    prices.forEach((price, index) => index > 0 && assert.ok(price < prices[index - 1], standings[index].id));
  });

  test('raising takes gold by the level and the new rarity and pieces of a material of the item\'s rarity, once per item', () => {
    const offer = raiseOffer(sword, 0, 0, content);
    // The material of the item's own rarity (339 A), as the Kowadło takes.
    assert.deepEqual(offer, { next: 'unique', gold: tuning.raise.goldPerLevel * 20 * content.raritiesById.unique.sell, materials: tuning.raise.materials, material: 'rare' });
    const cheaper = raiseOffer(sword, 0, standings[1].points, content);
    assert.equal(cheaper.gold, Math.round(offer.gold * (1 - tuning.discount[1])));
    assert.deepEqual(raiseOffer({ ...sword, raised: true }, 0, 0, content), { reason: 'raised' });
    assert.deepEqual(raiseOffer({ ...sword, rarity: 'divine' }, standings.at(-1).points, 0, content), { reason: 'top' });
    // A stranger gets his work up to unikalny, not above.
    assert.deepEqual(raiseOffer({ ...sword, rarity: 'unique' }, 0, 0, content), { reason: 'relation', next: 'epic', top: 'unique' });
    assert.equal(raiseOffer({ ...sword, rarity: 'unique' }, standings[1].points, 0, content).next, 'epic');
  });

  test('a raised item says so on its card, where its owner and a buyer on the Targowisko see it (the author, 12.11.2026)', () => {
    const raised = raiseRarity(sword, createRng('karta'), content);
    assert.equal(itemView(raised, content).raised, true);
    assert.equal('raised' in itemView(sword, content), false);
  });

  test('a raised item keeps or grows every affix and gets one more of the kind it has fewer of', () => {
    for (const seed of ['a', 'b', 'c', 'd', 'e']) {
      const item = generateItem({ baseId: 'sword', level: 30, rarityId: 'rare' }, createRng(`miecz-${seed}`), content);
      const raised = raiseRarity(item, createRng(seed), content);
      assert.equal(raised.rarity, 'unique');
      assert.equal(raised.raised, true);
      assert.equal(raised.affixes.length, item.affixes.length + 1);
      item.affixes.forEach((affix, index) => {
        assert.equal(raised.affixes[index].id, affix.id);
        assert.ok(raised.affixes[index].value >= affix.value, affix.id);
      });
      assert.equal(new Set(raised.affixes.map((affix) => affix.id)).size, raised.affixes.length);
      const prefixes = item.affixes.filter((affix) => affix.kind === 'prefix').length;
      const suffixes = item.affixes.length - prefixes;
      const added = raised.affixes.at(-1);
      if (prefixes !== suffixes) assert.equal(added.kind, prefixes < suffixes ? 'prefix' : 'suffix');
      // The same roll gives the same item.
      assert.deepEqual(raiseRarity(item, createRng(seed), content), raised);
    }
  });
});

describe("the raise of an item's level in the engine (3762-A)", () => {
  const made = (baseId, level, rarityId, more = {}) => ({ ...generateItem({ baseId, level, rarityId }, createRng(`poziom:${baseId}`), content), ...more });

  test('its numbers become those of the same item found at the new level; the rest of it stays', () => {
    for (const baseId of ['sword', 'flamberge', 'hood', 'cloak', 'crown-ring', 'amulet']) {
      for (const rarityId of ['common', 'epic', 'mythic']) {
        const item = made(baseId, 80, rarityId, { upgrade: 7, stars: 0, gem: null });
        const raised = raiseLevel(item, 120, content);
        // The same draws at the higher level: only the numbers differ.
        const found = made(baseId, 120, rarityId, { upgrade: 7, stars: 0, gem: null });
        const { leveled, ...now } = raised;
        assert.deepEqual(now, found, `${baseId} ${rarityId}`);
        assert.deepEqual(leveled, { level: 80, upgrade: 7, stars: 0 });
      }
    }
  });

  test('no number ever falls, also where the smith raised its rarity before', () => {
    const item = raiseRarity(made('sword', 60, 'epic'), createRng('r'), content);
    const raised = raiseLevel(item, 61, content);
    for (const [index, affix] of raised.affixes.entries()) assert.ok(affix.value >= item.affixes[index].value);
    assert.ok(raised.damage.min >= item.damage.min && raised.damage.max >= item.damage.max);
    assert.equal(raised.raised, true);
  });

  test('it costs more with each level it goes up, a higher level and a rarer item, less with a better relation, and is done once', () => {
    const offer = (level, to, rarityId, reputation = 0, more = {}) => levelOffer(made('sword', level, rarityId, more), to, reputation, content);
    // The prices the author accepted.
    assert.deepEqual(offer(98, 120, 'legendary'), { to: 120, gold: 52800, materials: 5, material: 'legendary' });
    assert.deepEqual(offer(180, 200, 'legendary'), { to: 200, gold: 80000, materials: 4, material: 'legendary' });
    assert.deepEqual(offer(280, 300, 'mythic'), { to: 300, gold: 240000, materials: 4, material: 'mythic' });
    assert.ok(offer(90, 120, 'legendary').gold > offer(98, 120, 'legendary').gold);
    assert.equal(offer(98, 120, 'legendary', standings.at(-1).points).gold, Math.round(52800 * (1 - tuning.discount.at(-1))));
    assert.deepEqual([offer(120, 120, 'epic'), offer(130, 120, 'epic')], [{ reason: 'level' }, { reason: 'level' }]);
    assert.deepEqual(levelOffer(raiseLevel(made('sword', 90, 'epic'), 100, content), 120, 0, content), { reason: 'leveled' });
  });

  test("it never pays back at the scrapper's: the gold of its upgrades and stars comes back as it was paid", () => {
    const best = { bonus: 0.6, refund: 1 };
    for (const rarityId of ['common', 'legendary', 'divine']) {
      for (const [upgrade, stars] of [[0, 0], [10, 0], [10, 5]]) {
        for (const [from, to] of [[1, 2], [20, 21], [98, 120], [280, 340]]) {
          const item = made('sword', from, rarityId, { upgrade, stars });
          const more = sellPrice(raiseLevel(item, to, content), content, best) - sellPrice(item, content, best);
          assert.ok(more <= levelOffer(item, to, 1e9, content).gold, `${rarityId} +${upgrade} ${stars}★ ${from}→${to}: ${more}`);
        }
      }
    }
    // What is upgraded after it was paid at the new level.
    const raised = raiseLevel(made('sword', 50, 'epic', { upgrade: 3 }), 100, content);
    assert.ok(sellPrice({ ...raised, upgrade: 6 }, content) - sellPrice(raised, content) > sellPrice(made('sword', 50, 'epic', { upgrade: 6 }), content) - sellPrice(made('sword', 50, 'epic', { upgrade: 3 }), content));
  });
});

describe('the Kuźnia through the API', () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on' });
  let cookie;
  const material = `${content.materials[0].id}:rare`;

  beforeEach(async () => {
    ({ cookie } = await signUp('kuznia'));
    await call('POST', '/api/character', { cookie, body: { name: 'Kowalka', classId: 'warrior', appearance: 'female' } });
    await (await db()).prepare('UPDATE characters SET level = 25, class_level = 25, gold = 100000').run();
  });

  test('the smith sells a few Zwoje ochronne a day, and the trade raises the relation with him', async () => {
    const buy = (count) => call('POST', '/api/settlement/forge/scrolls', { cookie, body: { count } });
    const view = (await call('GET', '/api/settlement', { cookie })).data.settlement;
    assert.equal(view.residents.find((one) => one.id === tuning.resident).service, 'forge');
    assert.deepEqual(view.forge.scroll, { price: tuning.scroll.gold, daily: tuning.scroll.daily, left: tuning.scroll.daily, have: 0 });
    assert.equal((await buy(0)).data.error.code, 'invalid_count');
    const two = await buy(2);
    assert.equal(two.status, 200);
    assert.equal(two.data.character.gold, 100000 - 2 * tuning.scroll.gold);
    assert.equal(two.data.character.scrolls, 2);
    assert.equal(two.data.settlement.forge.scroll.left, tuning.scroll.daily - 2);
    assert.equal((await buy(tuning.scroll.daily)).data.error.code, 'sold_out');
    // The day's count stays while another place of the Osada saves its JSON.
    await call('GET', '/api/settlement', { cookie });
    const row = await (await db()).prepare('SELECT scrolls, settlement FROM characters').first();
    const stored = JSON.parse(row.settlement);
    assert.equal(stored.forge.scrolls, 2);
    assert.deepEqual([stored.relations, stored.reputation], [{ [tuning.resident]: two.data.bought.points }, {}]);
    assert.ok(two.data.bought.points > 0);
    await (await db()).prepare('UPDATE characters SET gold = 10').run();
    assert.equal((await buy(1)).data.error.code, 'no_gold');
  });

  test('the relation with the smith lowers the price of a scroll, and so does the reputation of before', async () => {
    for (const settlement of [{ relations: { [tuning.resident]: standings[1].points } }, { reputation: { [tuning.brotherhood]: standings[1].points } }]) {
      await (await db()).prepare('UPDATE characters SET settlement = ?').bind(JSON.stringify(settlement)).run();
      const bought = await call('POST', '/api/settlement/forge/scrolls', { cookie, body: { count: 1 } });
      assert.equal(bought.status, 200);
      assert.equal(bought.data.bought.gold, Math.round(tuning.scroll.gold * (1 - tuning.discount[1])));
    }
  });

  test('the smith raises a rare sword to unikalny for gold and five pieces of a rare material, once', async () => {
    const database = await db();
    const { meta } = await database.prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters').bind(JSON.stringify(sword)).run();
    const id = meta.last_row_id;
    const raise = (body) => call('POST', '/api/settlement/forge/raise', { cookie, body: { itemId: id, ...body } });
    const offer = raiseOffer(sword, 0, 0, content);
    // Materials of another rarity are not for a rare item.
    await database.prepare('UPDATE characters SET materials = ?').bind(JSON.stringify({ [`${content.materials[0].id}:unique`]: 50 })).run();
    const none = await raise({});
    assert.equal(none.data.error.code, 'no_material');
    assert.equal(none.data.error.message, `Brakuje ${offer.materials} szt. materiałów tej samej rzadkości co przedmiot (${content.raritiesById.rare.name}).`);
    await database.prepare('UPDATE characters SET materials = ?').bind(JSON.stringify({ [material]: offer.materials })).run();
    const shown = (await call('GET', '/api/settlement', { cookie })).data.settlement.forge.items.find((item) => item.id === id);
    assert.equal(shown.gold, offer.gold);
    assert.equal(shown.have, offer.materials);
    assert.deepEqual(
      shown.takes.map((one) => [one.key, one.count]),
      [[material, offer.materials]],
    );
    // A material named by an older page changes nothing.
    const raised = await raise({ material: `${content.materials[0].id}:unique` });
    assert.equal(raised.status, 200);
    assert.equal(raised.data.raised.afterName, content.raritiesById.unique.name);
    // The rarities by id too, for their colours on the page.
    assert.deepEqual([raised.data.raised.before, raised.data.raised.after], ['rare', 'unique']);
    assert.equal(raised.data.character.gold, 100000 - offer.gold);
    const row = await database.prepare('SELECT materials, settlement FROM characters').first();
    assert.equal(JSON.parse(row.materials)[material], undefined);
    assert.ok(JSON.parse(row.settlement).relations[tuning.resident] > 0);
    const item = JSON.parse((await database.prepare('SELECT data FROM items WHERE id = ?').bind(id).first()).data);
    assert.equal(item.rarity, 'unique');
    assert.equal(item.raised, true);
    assert.equal(item.affixes.length, sword.affixes.length + 1);
    await database.prepare('UPDATE characters SET materials = ?').bind(JSON.stringify({ [`${content.materials[0].id}:epic`]: 50 })).run();
    assert.equal((await raise({})).data.error.code, 'raised');
  });

  test('the universal material of the item\'s rarity pays (#295; 481 B added up the creatures\' own), and too few raise nothing', async () => {
    const database = await db();
    const { meta } = await database.prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters').bind(JSON.stringify(sword)).run();
    const id = meta.last_row_id;
    const raise = () => call('POST', '/api/settlement/forge/raise', { cookie, body: { itemId: id } });
    const offer = raiseOffer(sword, 0, 0, content);
    assert.equal(offer.materials, 5);
    const stock = (materials) => database.prepare('UPDATE characters SET materials = ?').bind(JSON.stringify(materials)).run();
    // Four rare pieces: one short; the common ones do not count.
    await stock({ 'material:rare': 4, 'material:common': 30 });
    const short = await raise();
    assert.equal(short.status, 409);
    assert.equal(short.data.error.code, 'no_material');
    assert.equal(short.data.error.message, `Brakuje 1 szt. materiałów tej samej rzadkości co przedmiot (${content.raritiesById.rare.name}).`);
    let shown = (await call('GET', '/api/settlement', { cookie })).data.settlement.forge.items.find((item) => item.id === id);
    assert.deepEqual([shown.have, shown.takes], [4, null]);
    assert.equal(JSON.parse((await database.prepare('SELECT data FROM items WHERE id = ?').bind(id).first()).data).rarity, 'rare');
    // Six make five and one more: five go, one stays.
    await stock({ 'material:rare': 6, 'material:common': 30 });
    shown = (await call('GET', '/api/settlement', { cookie })).data.settlement.forge.items.find((item) => item.id === id);
    assert.deepEqual(
      shown.takes.map((one) => [one.key, one.label, one.count]),
      [['material:rare', 'materiał rzadki', 5]],
    );
    const raised = await raise();
    assert.equal(raised.status, 200, JSON.stringify(raised.data));
    assert.equal(raised.data.raised.after, 'unique');
    assert.equal(raised.data.character.gold, 100000 - offer.gold);
    assert.deepEqual(JSON.parse((await database.prepare('SELECT materials FROM characters').first()).materials), { 'material:rare': 1, 'material:common': 30 });
  });

  test('a stranger gets his work only up to unikalny', async () => {
    const database = await db();
    const unique = { ...sword, rarity: 'unique' };
    const { meta } = await database.prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters').bind(JSON.stringify(unique)).run();
    const uniqueMaterial = `${content.materials[0].id}:unique`;
    await database.prepare('UPDATE characters SET materials = ?').bind(JSON.stringify({ [uniqueMaterial]: 20 })).run();
    const raise = () => call('POST', '/api/settlement/forge/raise', { cookie, body: { itemId: meta.last_row_id } });
    assert.equal((await raise()).data.error.code, 'relation');
    await database.prepare('UPDATE characters SET settlement = ?').bind(JSON.stringify({ relations: { [tuning.resident]: standings[1].points } })).run();
    const raised = await raise();
    assert.equal(raised.status, 200);
    assert.equal(raised.data.raised.afterName, content.raritiesById.epic.name);
  });

  // „mądra propozycja mechaniki pewnej” (the author of the players' proposal, 28.12.2026).
  test("the smith raises an item to the character's level, once, for gold and materials of its rarity", async () => {
    const database = await db();
    const put = async (item) => (await database.prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters').bind(JSON.stringify(item)).run()).meta.last_row_id;
    const { level } = await database.prepare('SELECT level FROM characters').first();
    const old = { ...generateItem({ baseId: 'sword', level: level - 12, rarityId: 'rare' }, createRng('stary'), content), upgrade: 2 };
    const id = await put(old);
    const even = await put(generateItem({ baseId: 'sword', level, rarityId: 'rare' }, createRng('nowy'), content));
    const raise = (itemId = id) => call('POST', '/api/settlement/forge/level', { cookie, body: { itemId } });
    const kept = async (itemId = id) => JSON.parse((await database.prepare('SELECT data FROM items WHERE id = ?').bind(itemId).first()).data);
    const offer = levelOffer(old, level, 0, content);
    assert.deepEqual([(await raise(0)).status, (await raise(even)).data.error.code, (await raise()).data.error.code], [404, 'level', 'no_material']);
    await database.prepare('UPDATE characters SET materials = ?').bind(JSON.stringify({ [material]: offer.materials * 2 + 1 })).run();
    const shown = (await call('GET', '/api/settlement', { cookie })).data.settlement.forge.items;
    const { up } = shown.find((item) => item.id === id);
    assert.deepEqual([up.to, up.gold, up.materials, up.material, up.have], [level, offer.gold, offer.materials, 'rare', offer.materials * 2 + 1]);
    assert.equal(shown.find((item) => item.id === even).up, undefined);
    // Its numbers before and after, as the window tells them.
    const { lines, power } = (await call('GET', `/api/settlement/forge/level?itemId=${id}`, { cookie })).data;
    const told = (item) => itemLines(item, content).map((line) => line.text);
    assert.deepEqual([lines.map((line) => line.was), lines.map((line) => line.will)], [told(old), told(raiseLevel(old, level, content))]);
    assert.ok(power === undefined || power.change > 0);
    // Two taps at once make and pay one raise.
    const taps = await Promise.all([raise(), raise()]);
    assert.deepEqual(taps.map((one) => one.status).sort(), [200, 409]);
    const done = taps.find((one) => one.status === 200).data;
    assert.deepEqual([done.leveled.before, done.leveled.after, done.leveled.gold], [level - 12, level, offer.gold]);
    assert.equal(done.character.gold, 100000 - offer.gold);
    const saved = await kept();
    assert.deepEqual(told(saved), told(raiseLevel(old, level, content)));
    assert.deepEqual([saved.level, saved.upgrade, saved.rarity, saved.leveled], [level, 2, 'rare', { level: level - 12, upgrade: 2, stars: 0 }]);
    const row = await database.prepare('SELECT materials, settlement FROM characters').first();
    assert.equal(JSON.parse(row.materials)[material], offer.materials + 1);
    assert.ok(JSON.parse(row.settlement).relations[tuning.resident] > 0);
    // Not again, also once its owner is higher; its rarity still goes up.
    await database.prepare('UPDATE characters SET level = level + 5, version = version + 1').run();
    assert.equal((await raise()).data.error.code, 'leveled');
    await database.prepare('UPDATE characters SET materials = ?').bind(JSON.stringify({ [material]: 5 })).run();
    assert.equal((await call('POST', '/api/settlement/forge/raise', { cookie, body: { itemId: id } })).status, 200);
    assert.deepEqual([(await kept()).rarity, (await kept()).level], ['unique', level]);
  });
});
