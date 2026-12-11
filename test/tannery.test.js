// The Garbarnia (the Osada; the author's 325 A: "Niech sprzedaje i
// skupuje skóry (drożej) na podobieństwo Jagny / To troche ułatwi
// dodatkowo sprawę tym, którym braknie pare materiałów do Zleceń w
// Osadzie", then "Niech Garbarnia zajmuje się nie tylko skórami ale
// wszystkimi materiałami włącznie z łuskami żmii i podobnymi"): Wszebor the
// tanner buys ordinary creatures' materials for more than the scrapper,
// more with a better relation, and sells them, more of them and cheaper
// with a better relation; the trade raises the relation with him and the
// hunters' reputation up to a limit a day. He also re-stitches an item one
// rarity up for gold, as often as it pays, dearer each time, and that
// counts as trade with him (#258).

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import {
  buyCeiling,
  createRng,
  exploringHourGold,
  generateItem,
  materialPrice,
  ordinaryMaterial,
  parseStack,
  raiseOffer,
  raiseRarity,
  saleGold,
  stackKey,
  stitchOffer,
  stitchRarity,
  tanneryPremium,
  tanneryStock,
  tannerTakes,
} from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const tuning = content.settlement.tannery;
const { standings } = content.settlement;
// Every ordinary creature's material (no elite's or champion's trophy).
const ordinary = content.materials.filter((material) => ordinaryMaterial(material.id, content));
const rank = (key) => content.rarities.findIndex((rarity) => rarity.id === parseStack(key).rarityId);
// The scrapper with the Skup złomu at its top.
const topSkup = 1 + content.buildings.filter((building) => building.effect.kind === 'sellPrice').reduce((sum, building) => sum + building.effect.perLevel * building.maxLevel, 0);

describe('the Garbarnia in the engine', () => {
  test('he trades in every ordinary creature\'s material, at any rarity, but no trophy', () => {
    assert.ok(ordinary.length > 50);
    for (const material of content.materials) {
      const monster = content.monstersById[material.monster];
      const his = Boolean(monster && !monster.elite && !monster.champion);
      for (const rarity of content.rarities) assert.equal(tannerTakes(stackKey(material.id, rarity.id), content), his, `${material.id}:${rarity.id}`);
    }
    // Skins, scales, feathers and fangs alike (the author: "włącznie z
    // łuskami żmii i podobnymi"); a trophy and odd keys not.
    for (const key of ['wolf-pelt:common', 'viper-scales:common', 'crow-feather:rare', 'boar-tusk:rare']) assert.ok(tannerTakes(key, content), key);
    for (const key of ['bird-eater-fang:legendary', 'any:common', 'wolf-pelt:none', 'wolf-pelt', null]) assert.equal(tannerTakes(key, content), false, String(key));
  });

  test('he pays more over the scrapper with each standing of the relation', () => {
    const premiums = standings.map((standing) => tanneryPremium(standing.points, content));
    assert.ok(premiums[0] > 0);
    for (let i = 1; i < premiums.length; i++) assert.ok(premiums[i] >= premiums[i - 1]);
    assert.ok(premiums.at(-1) > premiums[0]);
  });

  test('he sells a share of them at first, the commonest, and more with each standing, all of them to a friend', () => {
    const stocks = standings.map((standing) => tanneryStock(standing.points, content));
    const first = Math.ceil(tuning.sell.stock[0] * ordinary.length);
    assert.equal(stocks[0].goods.length, first);
    assert.ok(stocks[0].goods.slice(0, first - 1).every(({ key }) => parseStack(key).rarityId === 'common'));
    assert.deepEqual(stocks[0].next, { standing: standings[1].name, goods: stocks[1].goods.slice(first).map((good) => good.key) });
    for (let i = 1; i < stocks.length; i++) {
      assert.ok(stocks[i].goods.length > stocks[i - 1].goods.length, standings[i].id);
      // A better relation keeps what he sold before and adds to it.
      assert.deepEqual(
        stocks[i].goods.slice(0, stocks[i - 1].goods.length).map((good) => good.key),
        stocks[i - 1].goods.map((good) => good.key),
      );
    }
    const all = stocks.at(-1).goods.map((good) => good.key);
    assert.deepEqual(all.map((key) => parseStack(key).materialId).sort(), ordinary.map((material) => material.id).sort());
    assert.equal(stocks.at(-1).next, null);
    // The commonest first, each at its species' own rarity.
    all.forEach((key, index) => index > 0 && assert.ok(rank(key) >= rank(all[index - 1]), key));
    for (const key of all) assert.equal(parseStack(key).rarityId, content.materialsById[parseStack(key).materialId].rarity, key);
  });

  test('his price is always above the most anyone in the game pays for the material, and falls with the relation (287 A)', () => {
    for (const { key } of tanneryStock(standings.at(-1).points, content).goods) {
      assert.ok(buyCeiling({ kind: 'material', key }, content) >= materialPrice(parseStack(key).rarityId, content) * topSkup * (1 + Math.max(...tuning.premium)), key);
      const prices = standings.map((standing) => tanneryStock(standing.points, content).goods.find((good) => good.key === key)?.price).filter(Boolean);
      for (const price of prices) assert.ok(price > buyCeiling({ kind: 'material', key }, content), key);
      prices.forEach((one, index) => index > 0 && assert.ok(one <= prices[index - 1], key));
      // A hide he has from a lower standing on costs less with a better one.
      if (prices.length > 2) assert.ok(prices[0] > prices.at(-1), key);
      // Bought and sold back to him at his best, with the Skup złomu at its
      // top, a hide only loses gold.
      assert.ok(prices.at(-1) > materialPrice(parseStack(key).rarityId, content) * topSkup * (1 + Math.max(...tuning.premium)), key);
    }
  });
});

describe("Wszebor's Przeszywanie materiału in the engine (#258)", () => {
  test('an item goes one rarity up at a time, as often as it pays, up to divine, for gold by its level, dearer for each re-stitch it had', () => {
    const level = 40;
    const hour = exploringHourGold(level, content);
    let item = generateItem({ baseId: 'sword', level, rarityId: 'common' }, createRng('szew'), content);
    let previous = 0;
    for (const [index, rarity] of content.rarities.slice(1).entries()) {
      const offer = stitchOffer(item, content);
      assert.deepEqual(offer, { next: rarity.id, stitches: index, gold: Math.round(tuning.stitch.hoursPerSell * rarity.sell * hour * tuning.stitch.growth ** index) });
      // The rarity's price doubles and each earlier re-stitch multiplies it
      // again (the author: „drogo pod względem złota, szczególnie kolejne
      // przeszycia”).
      assert.ok(offer.gold > previous * 2 * tuning.stitch.growth * 0.99, rarity.id);
      previous = offer.gold;
      const next = stitchRarity(item, createRng(`szew-${index}`), content);
      assert.deepEqual([next.rarity, next.stitches, next.affixes.length], [rarity.id, index + 1, item.affixes.length + 1]);
      item.affixes.forEach((affix, place) => {
        assert.equal(next.affixes[place].id, affix.id);
        assert.ok(next.affixes[place].value >= affix.value, affix.id);
      });
      assert.equal(new Set(next.affixes.map((affix) => affix.id)).size, next.affixes.length);
      // Not the smith's raise: he still may raise it once.
      assert.equal('raised' in next, false);
      assert.notEqual(raiseOffer(next, standings.at(-1).points, 0, content).reason, 'raised');
      assert.deepEqual(stitchRarity(item, createRng(`szew-${index}`), content), next);
      item = next;
    }
    // A divine one has as many affixes as one found divine, and nothing above.
    assert.equal(item.affixes.length, content.raritiesById.divine.affixes);
    assert.deepEqual(stitchOffer(item, content), { reason: 'top' });
  });

  test("an item the smith raised keeps his mark, and the re-stitch's price goes by the item's own level", () => {
    const sword = generateItem({ baseId: 'sword', level: 30, rarityId: 'rare' }, createRng('kowal-szew'), content);
    const raised = raiseRarity(sword, createRng('kowal'), content);
    const stitched = stitchRarity(raised, createRng('szew'), content);
    assert.deepEqual([stitched.rarity, stitched.raised, stitched.stitches], ['epic', true, 1]);
    assert.equal(raiseOffer(stitched, standings.at(-1).points, 0, content).reason, 'raised');
    assert.ok(stitchOffer({ ...sword, level: 300 }, content).gold > stitchOffer(sword, content).gold * 5);
  });
});

describe('the Garbarnia through the API', () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on' });
  let cookie;
  const hide = stackKey('wolf-pelt', 'common');
  const rareHide = stackKey('wolf-pelt', 'rare');

  beforeEach(async () => {
    ({ cookie } = await signUp('garbarz'));
    await call('POST', '/api/character', { cookie, body: { name: 'Garbarz', classId: 'archer', appearance: 'male' } });
    await (await db())
      .prepare('UPDATE characters SET level = 25, class_level = 25, gold = 0, materials = ?')
      .bind(JSON.stringify({ [hide]: 400, [rareHide]: 3, 'viper-scales:common': 5, 'bird-eater-fang:legendary': 2 }))
      .run();
  });

  const stored = async () => JSON.parse((await (await db()).prepare('SELECT settlement FROM characters').first()).settlement);
  const materials = async () => JSON.parse((await (await db()).prepare('SELECT materials FROM characters').first()).materials);

  test('the Garbarnia stands on the board with Wszebor, who greets a stranger', async () => {
    const settlement = (await call('GET', '/api/settlement', { cookie })).data.settlement;
    const place = settlement.places.find((one) => one.id === 'tannery');
    assert.deepEqual([place.name, place.resident], ['Garbarnia', tuning.resident]);
    const tanner = settlement.residents.find((one) => one.id === tuning.resident);
    assert.deepEqual([tanner.name, tanner.title, tanner.service, tanner.greeting], ['Wszebor', 'garbarz', 'tannery', content.residentsById[tuning.resident].greetings[0]]);
  });

  test('materials sell to Wszebor for more than to the scrapper and raise the relation and the reputation', async () => {
    const view = (await call('GET', '/api/settlement', { cookie })).data.settlement.tannery;
    // The ordinary creatures' materials, the commonest first, the viper's
    // scales too; the elite's trophy is not his.
    assert.deepEqual(
      view.goods.map((good) => [good.key, good.count]),
      [
        ['viper-scales:common', 5],
        [hide, 400],
        [rareHide, 3],
      ],
    );
    const good = view.goods.find((one) => one.key === hide);
    assert.equal(good.name, 'Skóra wilka');
    assert.equal(view.goods.find((one) => one.key === rareHide).name, 'Rzadka skóra wilka');
    assert.ok(good.price > good.scrap);
    assert.equal(good.price, materialPrice('common', content) * (1 + tuning.premium[0]));
    const sold = await call('POST', '/api/settlement/tannery', { cookie, body: { key: hide, count: 100 } });
    assert.equal(sold.status, 200);
    assert.deepEqual(sold.data.sold, { name: 'Skóra wilka', count: 100, gold: saleGold(good.price, 100), points: sold.data.sold.points });
    assert.equal(sold.data.character.gold, sold.data.sold.gold);
    assert.equal((await materials())[hide], 300);
    const after = await stored();
    assert.equal(after.relations[tuning.resident] ?? 0, sold.data.sold.points);
    assert.equal(after.reputation[tuning.brotherhood] ?? 0, sold.data.sold.points);
    // A rarer piece for more; the last of a stack leaves no empty stack.
    const rare = await call('POST', '/api/settlement/tannery', { cookie, body: { key: rareHide, count: 3 } });
    assert.equal(rare.status, 200);
    assert.equal(rare.data.sold.gold, saleGold(materialPrice('rare', content) * (1 + tuning.premium[0]), 3));
    assert.equal(rareHide in (await materials()), false);
    // No more than the character has; the viper's scales too, no trophy.
    assert.equal((await call('POST', '/api/settlement/tannery', { cookie, body: { key: hide, count: 301 } })).data.error.code, 'not_enough');
    assert.equal((await call('POST', '/api/settlement/tannery', { cookie, body: { key: hide, count: 0 } })).data.error.code, 'not_enough');
    assert.equal((await call('POST', '/api/settlement/tannery', { cookie, body: { key: 'viper-scales:common', count: 2 } })).status, 200);
    assert.equal((await materials())['viper-scales:common'], 3);
    assert.equal((await call('POST', '/api/settlement/tannery', { cookie, body: { key: 'bird-eater-fang:legendary', count: 1 } })).data.error.code, 'invalid_goods');
    assert.equal((await materials())['bird-eater-fang:legendary'], 2);
  });

  test("the day's reputation from his trade stops at the limit, apart from Jagna's; the gold does not", async () => {
    await (await db()).prepare('UPDATE characters SET materials = ?').bind(JSON.stringify({ [hide]: 100000 })).run();
    let points = 0;
    for (let i = 0; i < 3; i++) {
      const sold = await call('POST', '/api/settlement/tannery', { cookie, body: { key: hide, count: 30000 } });
      assert.equal(sold.status, 200);
      assert.ok(sold.data.sold.gold > 0);
      points += sold.data.sold.points;
    }
    assert.equal(points, tuning.reputation.daily);
    const view = (await call('GET', '/api/settlement', { cookie })).data.settlement;
    assert.deepEqual([view.tannery.trade.today, view.tannery.trade.daily, view.tannery.trade.toNext], [tuning.reputation.daily, tuning.reputation.daily, null]);
    assert.equal(view.herbalist.trade.today, 0);
    // Another service's save keeps the day's count.
    assert.equal((await call('POST', '/api/settlement/tavern', { cookie })).status, 200);
    assert.equal((await stored()).tanneryTrade.points, tuning.reputation.daily);
  });

  test('he sells materials for gold straight to the materials, and the trade raises the relation as selling does', async () => {
    // Twenty commons at a stranger's price (67 zł each since 0.1.33, 584 B).
    await (await db()).prepare('UPDATE characters SET gold = 10000, materials = ?').bind('{}').run();
    const { shop } = (await call('GET', '/api/settlement', { cookie })).data.settlement.tannery;
    assert.deepEqual(
      shop.goods.map((good) => good.key),
      tanneryStock(0, content).goods.map((one) => one.key),
    );
    assert.equal(shop.next.standing, standings[1].name);
    assert.equal(shop.next.count, tanneryStock(0, content).next.goods.length);
    assert.equal(shop.discount, 0);
    const good = shop.goods.find((one) => one.key === hide);
    assert.deepEqual([good.name, good.kind, good.rarity, good.material.materialId], ['Skóra wilka', 'material', 'common', 'wolf-pelt']);
    assert.ok(good.price > good.scrap);
    const bought = await call('POST', '/api/settlement/tannery/buy', { cookie, body: { key: hide, count: 20 } });
    assert.equal(bought.status, 200);
    assert.deepEqual(bought.data.bought, { name: 'Skóra wilka', count: 20, gold: good.price * 20, points: bought.data.bought.points });
    assert.ok(bought.data.bought.points > 0);
    assert.equal(bought.data.character.gold, 10000 - good.price * 20);
    const row = await (await db()).prepare('SELECT materials, foreign_stacks FROM characters').first();
    assert.equal(JSON.parse(row.materials)[hide], 20);
    // Bought, not found: the Encyklopedia leaves it out.
    assert.equal(JSON.parse(row.foreign_stacks)[`material:${hide}`], 20);
    const after = await stored();
    assert.equal(after.relations[tuning.resident] ?? 0, bought.data.bought.points);
    assert.equal(after.reputation[tuning.brotherhood] ?? 0, bought.data.bought.points);
    assert.equal(after.tanneryTrade.points, bought.data.bought.points);
    // What he sold he buys back for far less.
    const back = bought.data.settlement.tannery.goods.find((one) => one.key === hide);
    assert.ok(back.price * 20 < good.price * 20);
  });

  test('he sells only what he has at the relation, for gold the character has; a friend gets every material, cheaper', async () => {
    await (await db()).prepare('UPDATE characters SET gold = 50').run();
    const buy = (body) => call('POST', '/api/settlement/tannery/buy', { cookie, body });
    const top = tanneryStock(standings.at(-1).points, content).goods.at(-1);
    assert.equal((await buy({ key: top.key, count: 1 })).data.error.code, 'no_goods');
    assert.equal((await buy({ key: 'bird-eater-fang:legendary', count: 1 })).data.error.code, 'no_goods');
    assert.equal((await buy({ key: hide, count: 0 })).data.error.code, 'invalid_count');
    assert.equal((await buy({ key: hide, count: 1000 })).data.error.code, 'not_enough_gold');
    const friend = standings.at(-1).points;
    await (await db()).prepare('UPDATE characters SET gold = 100000, settlement = ?').bind(JSON.stringify({ relations: { [tuning.resident]: friend } })).run();
    const { shop } = (await call('GET', '/api/settlement', { cookie })).data.settlement.tannery;
    assert.equal(shop.goods.length, ordinary.length);
    assert.equal(shop.next, null);
    assert.equal(shop.discount, content.settlement.relationDiscount.at(-1));
    const bought = await buy({ key: top.key, count: 2 });
    assert.equal(bought.status, 200);
    assert.equal(bought.data.bought.gold, top.price * 2);
    assert.equal((await materials())[top.key], 2);
  });

  test('Wszebor re-stitches an item for gold alone, again and dearer, up to divine, and the gold counts for the relation within the day\'s limit (#258)', async () => {
    const database = await db();
    const sword = generateItem({ baseId: 'sword', level: 25, rarityId: 'legendary' }, createRng('przeszycie'), content);
    const { meta } = await database.prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, ?, 0 FROM characters').bind(JSON.stringify(sword)).run();
    const id = meta.last_row_id;
    const stitch = () => call('POST', '/api/settlement/tannery/stitch', { cookie, body: { itemId: id } });
    const shown = async () => (await call('GET', '/api/settlement', { cookie })).data.settlement.tannery.stitch.items.find((one) => one.id === id);
    const saved = async () => JSON.parse((await database.prepare('SELECT data FROM items WHERE id = ?').bind(id).first()).data);
    const first = stitchOffer(sword, content);
    const listed = await shown();
    assert.deepEqual(
      [listed.rarity, listed.next, listed.nextName, listed.stitches, listed.gold, listed.equipped],
      ['legendary', 'mythic', content.raritiesById.mythic.name, 0, first.gold, false],
    );
    // Not without the gold, and nothing taken.
    await database.prepare('UPDATE characters SET gold = ?').bind(first.gold - 1).run();
    assert.equal((await stitch()).data.error.code, 'no_gold');
    assert.equal((await saved()).rarity, 'legendary');
    await database.prepare('UPDATE characters SET gold = ?').bind(first.gold * 10).run();
    const done = await stitch();
    assert.equal(done.status, 200, JSON.stringify(done.data));
    const { stitched } = done.data;
    assert.deepEqual([stitched.itemId, stitched.before, stitched.after, stitched.afterName, stitched.gold, stitched.stitches], [id, 'legendary', 'mythic', content.raritiesById.mythic.name, first.gold, 1]);
    assert.equal(done.data.character.gold, first.gold * 9);
    // So much gold fills the day's points of his trade at once.
    assert.equal(stitched.points, tuning.reputation.daily);
    const after = await stored();
    assert.equal(after.relations[tuning.resident], stitched.points);
    assert.equal(after.reputation[tuning.brotherhood], stitched.points);
    assert.equal(after.tanneryTrade.points, tuning.reputation.daily);
    const item = await saved();
    assert.deepEqual([item.rarity, item.stitches, item.affixes.length, item.raised], ['mythic', 1, sword.affixes.length + 1, undefined]);
    // The next one dearer, and no more points today.
    const second = stitchOffer(item, content);
    assert.ok(second.gold > first.gold * 2 * tuning.stitch.growth * 0.99);
    assert.deepEqual([(await shown()).stitches, (await shown()).gold], [1, second.gold]);
    await database.prepare('UPDATE characters SET gold = ?').bind(second.gold).run();
    const again = await stitch();
    assert.equal(again.status, 200, JSON.stringify(again.data));
    assert.deepEqual([again.data.stitched.after, again.data.stitched.stitches, again.data.stitched.points, again.data.character.gold], ['divine', 2, 0, 0]);
    assert.equal(again.data.settlement.tannery.trade.today, tuning.reputation.daily);
    // Nothing above divine.
    assert.equal((await shown()).reason, 'top');
    await database.prepare('UPDATE characters SET gold = 100000000').run();
    assert.equal((await stitch()).data.error.code, 'top');
    assert.equal((await call('POST', '/api/settlement/tannery/stitch', { cookie, body: { itemId: 999999 } })).data.error.code, 'item_not_found');
  });
});
