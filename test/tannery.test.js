// The Garbarnia (the Osada; the author's 325 A: "Niech sprzedaje i
// skupuje skóry (drożej) na podobieństwo Jagny / To troche ułatwi
// dodatkowo sprawę tym, którym braknie pare materiałów do Zleceń w
// Osadzie", then "Niech Garbarnia zajmuje się nie tylko skórami ale
// wszystkimi materiałami włącznie z łuskami żmii i podobnymi"): Wszebor the
// tanner buys ordinary creatures' materials for more than the scrapper,
// more with a better relation, and sells them, more of them and cheaper
// with a better relation; the trade raises the relation with him and the
// hunters' reputation up to a limit a day. He also re-stitches pieces of
// those materials one rarity up for gold, as often as it pays, dearer each
// time, and that counts as trade with him (#258; of materials, not items,
// since #259).

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import {
  buyCeiling,
  exploringHourGold,
  materialPrice,
  ordinaryMaterial,
  parseStack,
  relationDiscount,
  saleGold,
  stackKey,
  stitchOffer,
  tanneryGoods,
  tanneryLevelGrowth,
  tanneryPremium,
  tanneryPrice,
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
    const stocks = standings.map((standing) => tanneryStock(standing.points, 1, content));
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
    for (const { key } of tanneryStock(standings.at(-1).points, 1, content).goods) {
      assert.ok(buyCeiling({ kind: 'material', key }, content) >= materialPrice(parseStack(key).rarityId, content) * topSkup * (1 + Math.max(...tuning.premium)), key);
      const prices = standings.map((standing) => tanneryStock(standing.points, 1, content).goods.find((good) => good.key === key)?.price).filter(Boolean);
      for (const price of prices) assert.ok(price > buyCeiling({ kind: 'material', key }, content), key);
      prices.forEach((one, index) => index > 0 && assert.ok(one <= prices[index - 1], key));
      // A hide he has from a lower standing on costs less with a better one.
      if (prices.length > 2) assert.ok(prices[0] > prices.at(-1), key);
      // Bought and sold back to him at his best, with the Skup złomu at its
      // top, a hide only loses gold.
      assert.ok(prices.at(-1) > materialPrice(parseStack(key).rarityId, content) * topSkup * (1 + Math.max(...tuning.premium)), key);
    }
  });

  test('his prices rise with the character level from about the 30th, and the relation slows the rise (#261)', () => {
    const levels = [1, 10, 20, 30, 40, 50, 100, 200, 300, 500];
    const { levelGrowth } = tuning.sell;
    assert.equal(levelGrowth[0], 1);
    levelGrowth.forEach((share, index) => index > 0 && assert.ok(share <= levelGrowth[index - 1]));
    assert.deepEqual(standings.map((standing) => tanneryLevelGrowth(standing.points, content)), levelGrowth);
    for (const key of tanneryGoods(standings.at(-1).points, content).goods) {
      const table = standings.map((standing) => levels.map((level) => tanneryPrice(key, standing.points, level, content)));
      table.forEach((prices, index) => {
        // Up to the 20th level as before #261: margin above the most anyone
        // pays, less the relation's discount.
        const before = Math.ceil(buyCeiling({ kind: 'material', key }, content) * tuning.sell.margin * (1 - relationDiscount(standings[index].points, content)));
        assert.deepEqual(prices.slice(0, 3), [before, before, before], key);
        // Never cheaper with the level, and dearer by the 40th.
        prices.forEach((price, i) => i > 0 && assert.ok(price >= prices[i - 1], key));
        assert.ok(prices[4] > before, `${key} at level 40`);
        // A better standing never pays more at any level.
        if (index > 0) prices.forEach((price, i) => assert.ok(price <= table[index - 1][i], `${key} ${standings[index].id} level ${levels[i]}`));
      });
      // A friend's rise up to the 500th level is about half a stranger's.
      const rise = (prices) => prices.at(-1) - prices[0];
      const ratio = rise(table.at(-1)) / rise(table[0]);
      assert.ok(ratio > levelGrowth.at(-1) - 0.05 && ratio < levelGrowth.at(-1) + 0.05, `${key}: ${ratio}`);
      // The stock carries the same prices.
      assert.equal(tanneryStock(standings.at(-1).points, 300, content).goods.find((good) => good.key === key).price, table.at(-1)[levels.indexOf(300)], key);
    }
    // A common piece from a stranger: 67 zł up to the 30th level, 232 at the 100th, 1784 at the 500th.
    const common = tanneryGoods(0, content).goods[0];
    assert.deepEqual([1, 30, 100, 500].map((level) => tanneryPrice(common, 0, level, content)), [67, 67, 232, 1784]);
  });
});

describe("Wszebor's Przeszywanie materiału in the engine (#258, of materials since #259)", () => {
  const { minutesPerSell, growth } = tuning.stitch;
  const floor = (key) => Math.ceil(buyCeiling({ kind: 'material', key }, content));

  test("a stack he trades in goes one rarity up at a time, up to divine, a piece for gold by the character's level, each stitch of the same piece four times the one before", () => {
    const level = 120;
    const hour = exploringHourGold(level, content);
    let key = stackKey('wolf-pelt', 'common');
    let previous = 0;
    for (const [index, rarity] of content.rarities.slice(1).entries()) {
      const target = stackKey('wolf-pelt', rarity.id);
      const offer = stitchOffer(key, level, content);
      assert.deepEqual(offer, { next: rarity.id, target, steps: index, gold: Math.max(floor(target), Math.round((minutesPerSell / 60) * rarity.sell * growth ** index * hour)) });
      // The rarity's price doubles and each grade above the species
      // multiplies it again (the author: „drogo pod względem złota,
      // szczególnie kolejne przeszycia”).
      assert.ok(offer.gold > previous * 2 * growth * 0.99, rarity.id);
      previous = offer.gold;
      key = target;
    }
    assert.deepEqual(stitchOffer(key, level, content), { reason: 'top' });
  });

  test('the price grows with the level and with the grades above the species, and never falls below what anyone pays for a piece of the new stack', () => {
    // A higher level pays for more of the same stitch.
    assert.ok(stitchOffer('wolf-pelt:rare', 300, content).gold > stitchOffer('wolf-pelt:rare', 30, content).gold * 5);
    // The same step costs more for a piece already above its species: an
    // epic creature's own material against a common's stitched to epic.
    const epic = ordinary.find((material) => material.rarity === 'epic');
    assert.ok(epic);
    const own = stitchOffer(stackKey(epic.id, 'epic'), 200, content);
    const stitched = stitchOffer('wolf-pelt:epic', 200, content);
    assert.deepEqual([own.next, own.steps, stitched.next, stitched.steps], ['legendary', 0, 'legendary', 3]);
    // Each rounded to the gold.
    assert.ok(Math.abs(stitched.gold - own.gold * growth ** 3) <= growth ** 3, `${stitched.gold} ${own.gold}`);
    // No stitch pays back in gold, at any level: the most anyone pays for a
    // piece of the new stack is the least it costs.
    for (const level of [1, 10, 60]) {
      for (const material of ordinary) {
        for (const rarity of content.rarities.slice(0, -1)) {
          const offer = stitchOffer(stackKey(material.id, rarity.id), level, content);
          assert.ok('gold' in offer && offer.gold >= buyCeiling({ kind: 'material', key: offer.target }, content), `${material.id}:${rarity.id} at ${level}`);
        }
      }
    }
    assert.equal(stitchOffer('wolf-pelt:common', 1, content).gold, floor('wolf-pelt:rare'));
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
      tanneryGoods(0, content).goods,
    );
    assert.equal(shop.next.standing, standings[1].name);
    assert.equal(shop.next.count, tanneryGoods(0, content).next.goods.length);
    assert.equal(shop.discount, 0);
    // A stranger's prices take all the rise with the level (#261).
    assert.equal(shop.slower, 0);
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
    const top = tanneryStock(standings.at(-1).points, 1, content).goods.at(-1);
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
    // At a higher character level dearer, by a friend's share of the rise (#261).
    assert.equal(shop.slower, 1 - tuning.sell.levelGrowth.at(-1));
    await (await db()).prepare('UPDATE characters SET level = 300').run();
    const high = (await call('GET', '/api/settlement', { cookie })).data.settlement.tannery.shop.goods.find((one) => one.key === top.key);
    assert.equal(high.price, tanneryPrice(top.key, friend, 300, content));
    assert.ok(high.price > top.price);
    assert.equal((await buy({ key: top.key, count: 1 })).data.bought.gold, high.price);
  });

  test("Wszebor re-stitches pieces of a material for gold alone, again and dearer, up to divine; they come as bought goods, and the gold counts for the relation within the day's limit (#259)", async () => {
    const database = await db();
    const stitch = (body) => call('POST', '/api/settlement/tannery/stitch', { cookie, body });
    const goods = async () => (await call('GET', '/api/settlement', { cookie })).data.settlement.tannery.stitch.goods;
    const shown = async (key) => (await goods()).find((one) => one.key === key);
    // His materials the character holds, the trophy not.
    assert.deepEqual((await goods()).map((one) => one.key).sort(), [hide, rareHide, 'viper-scales:common'].sort());
    const first = stitchOffer(hide, 25, content);
    const listed = await shown(hide);
    assert.deepEqual(
      [listed.count, listed.rarity, listed.rarityName, listed.next, listed.nextName, listed.target, listed.steps, listed.gold],
      [400, 'common', content.raritiesById.common.name, 'rare', content.raritiesById.rare.name, rareHide, 0, first.gold],
    );
    // Not without the gold for every piece, nor more pieces than held, nor
    // a trophy, and nothing taken.
    await database.prepare('UPDATE characters SET gold = ?').bind(first.gold * 3 - 1).run();
    assert.equal((await stitch({ key: hide, count: 3 })).data.error.code, 'no_gold');
    assert.equal((await stitch({ key: hide, count: 401 })).data.error.code, 'not_enough');
    assert.equal((await stitch({ key: hide, count: 0 })).data.error.code, 'not_enough');
    assert.equal((await stitch({ key: 'bird-eater-fang:legendary', count: 1 })).data.error.code, 'invalid_goods');
    assert.deepEqual([(await materials())[hide], (await materials())[rareHide]], [400, 3]);
    await database.prepare('UPDATE characters SET gold = ?').bind(first.gold * 30).run();
    const done = await stitch({ key: hide, count: 3 });
    assert.equal(done.status, 200, JSON.stringify(done.data));
    const { stitched } = done.data;
    assert.deepEqual(
      [stitched.key, stitched.before, stitched.after, stitched.afterName, stitched.count, stitched.gold],
      [rareHide, 'common', 'rare', content.raritiesById.rare.name, 3, first.gold * 3],
    );
    assert.equal(done.data.character.gold, first.gold * 27);
    assert.deepEqual([(await materials())[hide], (await materials())[rareHide]], [397, 6]);
    // They come as bought goods, which the Encyklopedia leaves out.
    const row = await database.prepare('SELECT foreign_stacks FROM characters').first();
    assert.equal(JSON.parse(row.foreign_stacks)[`material:${rareHide}`], 3);
    // The gold counts for the relation and the reputation, as his trade.
    assert.ok(stitched.points > 0);
    const after = await stored();
    assert.deepEqual([after.relations[tuning.resident], after.reputation[tuning.brotherhood], after.tanneryTrade.points], [stitched.points, stitched.points, stitched.points]);
    // The next step of the same pieces is dearer, and a whole stack goes.
    const second = stitchOffer(rareHide, 25, content);
    assert.ok(second.gold > first.gold * 2 * tuning.stitch.growth * 0.99);
    assert.equal((await shown(rareHide)).gold, second.gold);
    await database.prepare('UPDATE characters SET gold = ?').bind(second.gold * 6).run();
    const all = await stitch({ key: rareHide, count: 6 });
    assert.equal(all.status, 200, JSON.stringify(all.data));
    assert.deepEqual([all.data.stitched.after, all.data.character.gold], ['unique', 0]);
    assert.deepEqual([rareHide in (await materials()), (await materials())['wolf-pelt:unique']], [false, 6]);
    // As often as the gold pays for, up to divine, and nothing above it.
    await database.prepare(`UPDATE characters SET gold = 100000000, materials = json_set(materials, '$."wolf-pelt:mythic"', 1)`).run();
    const last = await stitch({ key: 'wolf-pelt:mythic', count: 1 });
    assert.equal(last.status, 200, JSON.stringify(last.data));
    assert.equal(last.data.stitched.gold, stitchOffer('wolf-pelt:mythic', 25, content).gold);
    const divine = await shown('wolf-pelt:divine');
    assert.deepEqual([divine.count, divine.reason, divine.gold], [1, 'top', undefined]);
    assert.equal((await stitch({ key: 'wolf-pelt:divine', count: 1 })).data.error.code, 'top');
  });
});
