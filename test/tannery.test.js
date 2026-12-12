// The Garbarnia (the Osada; the author's 325 A: "Niech sprzedaje i
// skupuje skóry (drożej) na podobieństwo Jagny / To troche ułatwi
// dodatkowo sprawę tym, którym braknie pare materiałów do Zleceń w
// Osadzie", then "Niech Garbarnia zajmuje się nie tylko skórami ale
// wszystkimi materiałami włącznie z łuskami żmii i podobnymi"): Wszebor the
// tanner buys ordinary creatures' materials for more than the scrapper,
// more with a better relation, and sells them, a few kinds of each rarity a
// day, rarer ones and cheaper with a better relation (#262); the trade
// raises the relation with him and the hunters' reputation up to a limit a
// day. He also re-stitches pieces of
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
  tanneryLegendary,
  tanneryLegendaryOffer,
  tanneryLegendaryPieces,
  tanneryLevelGrowth,
  tanneryPremium,
  tanneryPrice,
  tanneryRarest,
  tanneryStock,
  tanneryTopRarity,
  tannerTakes,
} from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const tuning = content.settlement.tannery;
const { standings } = content.settlement;
// Every ordinary creature's material (no elite's or champion's trophy).
const ordinary = content.materials.filter((material) => ordinaryMaterial(material.id, content));
const rank = (key) => content.rarities.findIndex((rarity) => rarity.id === parseStack(key).rarityId);
// Each of them as he sells it, at its species' own rarity.
const kinds = ordinary.map((material) => stackKey(material.id, material.rarity));
// The rarities he has materials of.
const rarities = content.rarities.map((rarity) => rarity.id).filter((id) => ordinary.some((material) => material.rarity === id));
// A moment of a day (noon in Poland), and the days after it.
const NOON = Date.UTC(2026, 11, 11, 11);
const DAY = 24 * 60 * 60 * 1000;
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

  test('he sells three kinds of each rarity a day, rarer ones with a better relation: a stranger the common, a friend up to the epic (#262)', () => {
    const { daily, topRarity } = tuning.sell;
    assert.equal(daily, 3);
    assert.deepEqual(rarities, ['common', 'rare', 'unique', 'epic']);
    assert.deepEqual(standings.map((standing) => tanneryTopRarity(standing.points, content)), topRarity);
    assert.deepEqual(topRarity, ['common', 'rare', 'unique', 'unique', 'epic']);
    const stocks = standings.map((standing) => tanneryGoods(standing.points, NOON, content));
    stocks.forEach(({ goods }, index) => {
      // Of each rarity up to the standing's top, as many kinds as a day has,
      // his materials at their species' own rarity, the commonest first.
      const top = rarities.indexOf(topRarity[index]);
      assert.deepEqual(
        goods.map((key) => parseStack(key).rarityId),
        rarities.slice(0, top + 1).flatMap((id) => Array(daily).fill(id)),
        standings[index].id,
      );
      for (const key of goods) assert.ok(kinds.includes(key), key);
      goods.forEach((key, i) => i > 0 && assert.ok(rank(key) >= rank(goods[i - 1]), key));
      // A better relation keeps the day's commoner kinds and adds rarer.
      if (index > 0) assert.deepEqual(goods.slice(0, stocks[index - 1].goods.length), stocks[index - 1].goods, standings[index].id);
    });
    // The standing that sells a rarer rarity, past one that sells none.
    assert.deepEqual(
      stocks.map(({ next }) => next),
      [
        { standing: standings[1].name, rarity: 'rare' },
        { standing: standings[2].name, rarity: 'unique' },
        { standing: standings[4].name, rarity: 'epic' },
        { standing: standings[4].name, rarity: 'epic' },
        null,
      ],
    );
    // The stock carries the same goods and the standing above.
    const stock = tanneryStock(standings[2].points, 100, NOON, content);
    assert.deepEqual([stock.goods.map((good) => good.key), stock.next], [stocks[2].goods, stocks[2].next]);
  });

  test('his goods are the same all day, for everyone, and change at midnight (Polish time); over the days he sells all kinds (#262)', () => {
    const friend = standings.at(-1).points;
    const today = tanneryGoods(friend, NOON, content).goods;
    // Noon in Poland is 11:00 UTC in the winter: the day runs from 23:00
    // UTC the day before to 23:00 UTC.
    const start = Date.UTC(2026, 11, 10, 23);
    for (const moment of [start, start + 1, NOON + 5 * 60 * 60 * 1000, start + DAY - 1]) assert.deepEqual(tanneryGoods(friend, moment, content).goods, today, new Date(moment).toISOString());
    assert.notDeepEqual(tanneryGoods(friend, start - 1, content).goods, today);
    assert.notDeepEqual(tanneryGoods(friend, start + DAY, content).goods, today);
    // Two months of days show most of his materials of each rarity.
    const seen = new Set();
    for (let day = 0; day < 60; day++) for (const key of tanneryGoods(friend, NOON + day * DAY, content).goods) seen.add(key);
    for (const id of rarities) {
      const all = kinds.filter((key) => parseStack(key).rarityId === id);
      const shown = all.filter((key) => seen.has(key));
      assert.ok(shown.length >= Math.min(all.length, 40), `${id}: ${shown.length} of ${all.length}`);
    }
  });

  test('from Zaufany he also sells three kinds of his materials at the legendary rarity a day, five pieces of them all a day to a character (#289)', () => {
    assert.equal(tuning.sell.legendary.rarity, 'legendary');
    assert.deepEqual(
      standings.map((standing) => tanneryLegendaryPieces(standing.points, content)),
      [0, 0, 0, 5, 5],
    );
    const trusted = standings.find((standing) => standing.id === 'trusted');
    const offers = standings.map((standing) => tanneryLegendary(standing.points, NOON, content));
    // Below Zaufany none, and the shop names the standing that sells them.
    for (const offer of offers.slice(0, 3)) assert.deepEqual(offer, { goods: [], pieces: 0, from: { standing: trusted.name, pieces: 5 } });
    // From Zaufany three kinds of his materials, at the legendary rarity;
    // a friend gets the same.
    const { goods } = offers[3];
    assert.equal(goods.length, tuning.sell.daily);
    for (const key of goods) {
      assert.equal(parseStack(key).rarityId, 'legendary', key);
      assert.ok(tannerTakes(key, content), key);
      assert.ok(ordinary.some((material) => material.id === parseStack(key).materialId), key);
    }
    assert.equal(new Set(goods).size, goods.length);
    assert.deepEqual(offers[3], { goods, pieces: 5, from: null });
    assert.deepEqual(offers[4], offers[3]);
    // The same all day for everyone, others the next day; over two months
    // most of his materials come up.
    const start = Date.UTC(2026, 11, 10, 23);
    for (const moment of [start, NOON + 5 * 60 * 60 * 1000, start + DAY - 1]) assert.deepEqual(tanneryLegendary(trusted.points, moment, content).goods, goods);
    assert.notDeepEqual(tanneryLegendary(trusted.points, start + DAY, content).goods, goods);
    const seen = new Set();
    for (let day = 0; day < 60; day++) for (const key of tanneryLegendary(trusted.points, NOON + day * DAY, content).goods) seen.add(parseStack(key).materialId);
    assert.ok(seen.size > 100, String(seen.size));
    // A draw of their own: the day's other goods are as tanneryGoods gives
    // them, and the stock prices them as the rest.
    const stock = tanneryStock(trusted.points, 300, NOON, content);
    assert.deepEqual(stock.goods.map((good) => good.key), tanneryGoods(trusted.points, NOON, content).goods);
    assert.deepEqual(stock.legendary.goods.map((good) => good.key), goods);
    for (const { key, price } of stock.legendary.goods) {
      assert.equal(price, tanneryPrice(key, trusted.points, 300, content), key);
      // Above the most anyone pays for a legendary piece.
      assert.ok(tanneryPrice(key, standings.at(-1).points, 1, content) > buyCeiling({ kind: 'material', key }, content), key);
    }
  });

  test("the day's legendary pieces count from the record of the buys, anew each day; a record of a later day leaves none (#289)", () => {
    const trusted = standings.find((standing) => standing.id === 'trusted').points;
    const today = tanneryLegendaryOffer(null, trusted, NOON, content);
    assert.deepEqual([today.pieces, today.left], [5, 5]);
    const record = today.after(3);
    assert.equal(record.count, 3);
    assert.equal(typeof record.day, 'string');
    assert.equal(tanneryLegendaryOffer(record, trusted, NOON, content).left, 2);
    assert.deepEqual(tanneryLegendaryOffer(record, trusted, NOON, content).after(2), { day: record.day, count: 5 });
    assert.equal(tanneryLegendaryOffer({ day: record.day, count: 5 }, trusted, NOON, content).left, 0);
    // The next day five again; a record of a day after `now` leaves none.
    assert.equal(tanneryLegendaryOffer({ day: record.day, count: 5 }, trusted, NOON + DAY, content).left, 5);
    assert.equal(tanneryLegendaryOffer(tanneryLegendaryOffer(null, trusted, NOON + DAY, content).after(1), trusted, NOON, content).left, 0);
    // Below Zaufany none.
    assert.equal(tanneryLegendaryOffer(null, standings[2].points, NOON, content).left, 0);
  });

  test('the Bractwo Łowców gives the rarest kinds of the rarest rarity a standing sells, whatever the day', () => {
    for (const standing of standings) {
      const top = tanneryTopRarity(standing.points, content);
      const rarest = tanneryRarest(standing.points, 3, content);
      assert.deepEqual(rarest, kinds.filter((key) => parseStack(key).rarityId === top).slice(-3), standing.id);
    }
  });

  test('his price is always above the most anyone in the game pays for the material, and falls with the relation (287 A)', () => {
    for (const key of kinds) {
      assert.ok(buyCeiling({ kind: 'material', key }, content) >= materialPrice(parseStack(key).rarityId, content) * topSkup * (1 + Math.max(...tuning.premium)), key);
      const prices = standings.map((standing) => tanneryPrice(key, standing.points, 1, content));
      for (const price of prices) assert.ok(price > buyCeiling({ kind: 'material', key }, content), key);
      prices.forEach((one, index) => index > 0 && assert.ok(one <= prices[index - 1], key));
      assert.ok(prices[0] > prices.at(-1), key);
      // Bought and sold back to him at his best, with the Skup złomu at its
      // top, a hide only loses gold.
      assert.ok(prices.at(-1) > materialPrice(parseStack(key).rarityId, content) * topSkup * (1 + Math.max(...tuning.premium)), key);
    }
  });

  test('his prices rise with the character level from the first levels, a stranger paying an hour of exploring a common piece, and the relation slows the rise (#261, #262)', () => {
    const levels = [1, 10, 20, 30, 40, 50, 100, 200, 300, 500];
    const { levelGrowth, minutesPerSell } = tuning.sell;
    assert.equal(minutesPerSell, 60);
    assert.equal(levelGrowth[0], 1);
    levelGrowth.forEach((share, index) => index > 0 && assert.ok(share <= levelGrowth[index - 1]));
    assert.deepEqual(standings.map((standing) => tanneryLevelGrowth(standing.points, content)), levelGrowth);
    for (const key of kinds) {
      const table = standings.map((standing) => levels.map((level) => tanneryPrice(key, standing.points, level, content)));
      table.forEach((prices, index) => {
        // At the first level as before #261: margin above the most anyone
        // pays, less the relation's discount.
        const before = Math.ceil(buyCeiling({ kind: 'material', key }, content) * tuning.sell.margin * (1 - relationDiscount(standings[index].points, content)));
        assert.equal(prices[0], before, key);
        // Never cheaper with the level, and dearer by the 20th.
        prices.forEach((price, i) => i > 0 && assert.ok(price >= prices[i - 1], key));
        assert.ok(prices[2] > before, `${key} at level 20`);
        // A better standing never pays more at any level.
        if (index > 0) prices.forEach((price, i) => assert.ok(price <= table[index - 1][i], `${key} ${standings[index].id} level ${levels[i]}`));
      });
      // A friend's rise up to the 500th level is about half a stranger's.
      const rise = (prices) => prices.at(-1) - prices[0];
      const ratio = rise(table.at(-1)) / rise(table[0]);
      assert.ok(ratio > levelGrowth.at(-1) - 0.05 && ratio < levelGrowth.at(-1) + 0.05, `${key}: ${ratio}`);
    }
    // A common piece from a stranger: 67 zł at the first level, then an
    // hour of exploring at the character's level: 390 at the 30th, 1390 at
    // the 100th, 10 700 at the 500th; each rarity up twice as much.
    const common = kinds.find((key) => parseStack(key).rarityId === 'common');
    assert.deepEqual([1, 30, 100, 500].map((level) => tanneryPrice(common, 0, level, content)), [67, 390, 1390, 10700]);
    for (const level of [30, 100, 500]) assert.equal(tanneryPrice(common, 0, level, content), Math.ceil(exploringHourGold(level, content)), String(level));
    const epic = kinds.find((key) => parseStack(key).rarityId === 'epic');
    assert.equal(tanneryPrice(epic, 0, 100, content), Math.ceil(8 * exploringHourGold(100, content)));
    // The day's goods carry the same prices.
    for (const { key, price } of tanneryStock(standings.at(-1).points, 300, NOON, content).goods) assert.equal(price, tanneryPrice(key, standings.at(-1).points, 300, content), key);
  });
});

describe("Wszebor's Przeszywanie materiału in the engine (#258, of materials since #259)", () => {
  const { minutesPerSell, growth } = tuning.stitch;
  const floor = (key) => Math.ceil(buyCeiling({ kind: 'material', key }, content));

  test("a stack he trades in goes one rarity up at a time, up to divine, a piece for gold by the character's level, each stitch of the same piece twice the one before (1659 A)", () => {
    const level = 120;
    const hour = exploringHourGold(level, content);
    let key = stackKey('wolf-pelt', 'common');
    let previous = 0;
    for (const [index, rarity] of content.rarities.slice(1).entries()) {
      const target = stackKey('wolf-pelt', rarity.id);
      const offer = stitchOffer(key, level, content);
      assert.deepEqual(offer, { next: rarity.id, target, steps: index, gold: Math.max(floor(target), Math.round((minutesPerSell / 60) * rarity.sell * growth ** index * hour)) });
      // The rarity's price doubles (the author: „drogo pod względem
      // złota, szczególnie kolejne przeszycia”); since 1659 A (0.7.20) the
      // grades above the species add nothing more (growth 1).
      assert.ok(offer.gold > previous * 2 * growth * 0.99, rarity.id);
      previous = offer.gold;
      key = target;
    }
    assert.deepEqual(stitchOffer(key, level, content), { reason: 'top' });
  });

  test('the price grows with the level but not with the grades above the species (1659 A), and never falls below what anyone pays for a piece of the new stack', () => {
    // A higher level pays for more of the same stitch.
    assert.ok(stitchOffer('wolf-pelt:rare', 300, content).gold > stitchOffer('wolf-pelt:rare', 30, content).gold * 5);
    // Since 1659 A (0.7.20) the same step costs the same for a piece
    // already above its species (it was `growth` 2 times as much for each
    // grade): an epic creature's own material against a common's stitched
    // to epic.
    const epic = ordinary.find((material) => material.rarity === 'epic');
    assert.ok(epic);
    const own = stitchOffer(stackKey(epic.id, 'epic'), 200, content);
    const stitched = stitchOffer('wolf-pelt:epic', 200, content);
    assert.deepEqual([own.next, own.steps, stitched.next, stitched.steps], ['legendary', 0, 'legendary', 3]);
    assert.equal(growth, 1);
    assert.equal(stitched.gold, own.gold);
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

  test('a stitch costs no less than the difference of his prices for a stranger, so a commoner piece stitched up is never cheaper than the rarer one bought (#262)', () => {
    assert.equal(minutesPerSell, tuning.sell.minutesPerSell / 2);
    const sold = new Set(rarities);
    for (const level of [1, 10, 30, 100, 300, 500]) {
      for (const key of kinds) {
        const offer = stitchOffer(key, level, content);
        if (!('gold' in offer) || !sold.has(offer.next)) continue;
        const target = stackKey(parseStack(key).materialId, offer.next);
        const difference = tanneryPrice(target, 0, level, content) - tanneryPrice(key, 0, level, content);
        assert.ok(offer.gold >= difference - 1, `${key} at ${level}: ${offer.gold} < ${difference}`);
      }
    }
  });
});

describe('the Garbarnia through the API', () => {
  // TEST_CLOCK: the day his goods are drawn for (#262).
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on', TEST_CLOCK: 'on' });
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

  test("he sells the day's materials for gold straight to the materials, and the trade raises the relation as selling does", async () => {
    await (await db()).prepare('UPDATE characters SET gold = 100000, materials = ?').bind('{}').run();
    const { shop } = (await call('GET', '/api/settlement', { cookie, now: NOON })).data.settlement.tannery;
    // A stranger's goods of the day: three common kinds (#262).
    assert.deepEqual(
      shop.goods.map((good) => good.key),
      tanneryGoods(0, NOON, content).goods,
    );
    assert.deepEqual(shop.goods.map((good) => good.rarity), ['common', 'common', 'common']);
    assert.deepEqual(shop.next, { standing: standings[1].name, rarity: 'rare' });
    assert.equal(shop.daily, tuning.sell.daily);
    assert.equal(shop.discount, 0);
    // A stranger's prices take all the rise with the level (#261).
    assert.equal(shop.slower, 0);
    const good = shop.goods[0];
    assert.equal(good.price, tanneryPrice(good.key, 0, 25, content));
    assert.ok(good.price > good.scrap);
    const bought = await call('POST', '/api/settlement/tannery/buy', { cookie, now: NOON, body: { key: good.key, count: 20 } });
    assert.equal(bought.status, 200);
    assert.ok(bought.data.bought.points > 0);
    assert.equal(bought.data.character.gold, 100000 - good.price * 20);
    const row = await (await db()).prepare('SELECT materials, foreign_stacks FROM characters').first();
    assert.equal(JSON.parse(row.materials)[good.key], 20);
    // Bought, not found: the Encyklopedia leaves it out.
    assert.equal(JSON.parse(row.foreign_stacks)[`material:${good.key}`], 20);
    const after = await stored();
    assert.equal(after.relations[tuning.resident] ?? 0, bought.data.bought.points);
    assert.equal(after.reputation[tuning.brotherhood] ?? 0, bought.data.bought.points);
    assert.equal(after.tanneryTrade.points, bought.data.bought.points);
    // What he sold he buys back for far less.
    const back = bought.data.settlement.tannery.goods.find((one) => one.key === good.key);
    assert.ok(back.price * 20 < good.price * 20);
  });

  test("he sells only the day's goods of the rarities of the relation, for gold the character has; a friend gets three kinds of each rarity up to the epic, cheaper", async () => {
    await (await db()).prepare('UPDATE characters SET gold = 50').run();
    const buy = (body) => call('POST', '/api/settlement/tannery/buy', { cookie, now: NOON, body });
    const friend = standings.at(-1).points;
    const top = tanneryStock(friend, 25, NOON, content).goods.at(-1);
    assert.equal(parseStack(top.key).rarityId, 'epic');
    const today = tanneryGoods(0, NOON, content).goods;
    // A rarity his standing does not sell yet, a common kind he sells
    // tomorrow but not today, and a trophy: none of them his today.
    const tomorrow = NOON + DAY;
    const other = tanneryGoods(0, tomorrow, content).goods.find((key) => !today.includes(key));
    assert.ok(other);
    for (const key of [top.key, other, 'bird-eater-fang:legendary']) assert.equal((await buy({ key, count: 1 })).data.error.code, 'no_goods', key);
    assert.equal((await buy({ key: other, count: 1 })).data.error.message, 'Tego materiału Wszebor dziś nie sprzedaje.');
    // Tomorrow he sells it: only the gold is short.
    assert.equal((await call('POST', '/api/settlement/tannery/buy', { cookie, now: tomorrow, body: { key: other, count: 1 } })).data.error.code, 'not_enough_gold');
    assert.equal((await buy({ key: today[0], count: 0 })).data.error.code, 'invalid_count');
    assert.equal((await buy({ key: today[0], count: 1000 })).data.error.code, 'not_enough_gold');
    await (await db()).prepare('UPDATE characters SET gold = 1000000, settlement = ?').bind(JSON.stringify({ relations: { [tuning.resident]: friend } })).run();
    const { shop } = (await call('GET', '/api/settlement', { cookie, now: NOON })).data.settlement.tannery;
    assert.deepEqual(
      shop.goods.map((good) => good.key),
      tanneryGoods(friend, NOON, content).goods,
    );
    assert.equal(shop.goods.length, tuning.sell.daily * rarities.length);
    assert.equal(shop.next, null);
    assert.equal(shop.discount, content.settlement.relationDiscount.at(-1));
    const bought = await buy({ key: top.key, count: 2 });
    assert.equal(bought.status, 200);
    assert.equal(bought.data.bought.gold, top.price * 2);
    assert.equal((await materials())[top.key], 2);
    // At a higher character level dearer, by a friend's share of the rise (#261).
    assert.equal(shop.slower, 1 - tuning.sell.levelGrowth.at(-1));
    await (await db()).prepare('UPDATE characters SET level = 300').run();
    const high = (await call('GET', '/api/settlement', { cookie, now: NOON })).data.settlement.tannery.shop.goods.find((one) => one.key === top.key);
    assert.equal(high.price, tanneryPrice(top.key, friend, 300, content));
    assert.ok(high.price > top.price);
    assert.equal((await buy({ key: top.key, count: 1 })).data.bought.gold, high.price);
  });

  test('from Zaufany he sells three kinds of legendary materials, five pieces a day of them all, as bought goods; the next day five again (#289)', async () => {
    const trusted = standings.find((standing) => standing.id === 'trusted');
    await (await db())
      .prepare('UPDATE characters SET gold = 100000000, materials = ?, settlement = ?')
      .bind('{}', JSON.stringify({ relations: { [tuning.resident]: trusted.points } }))
      .run();
    const { shop } = (await call('GET', '/api/settlement', { cookie, now: NOON })).data.settlement.tannery;
    const keys = tanneryLegendary(trusted.points, NOON, content).goods;
    assert.deepEqual(
      shop.legendary.goods.map((good) => [good.key, good.rarity, good.price]),
      keys.map((key) => [key, 'legendary', tanneryPrice(key, trusted.points, 25, content)]),
    );
    assert.deepEqual([shop.legendary.pieces, shop.legendary.left, shop.legendary.from], [5, 5, null]);
    // His other goods as at the standing (#262).
    assert.deepEqual(
      shop.goods.map((good) => good.key),
      tanneryGoods(trusted.points, NOON, content).goods,
    );
    const buy = (body, now = NOON) => call('POST', '/api/settlement/tannery/buy', { cookie, now, body });
    // Six at once is more than the day's five.
    assert.equal((await buy({ key: keys[0], count: 6 })).data.error.code, 'daily_limit');
    // Three of one kind and two of another make the day's five.
    const first = await buy({ key: keys[0], count: 3 });
    assert.equal(first.status, 200);
    assert.ok(first.data.bought.points > 0);
    assert.equal(first.data.settlement.tannery.shop.legendary.left, 2);
    const over = await buy({ key: keys[1], count: 3 });
    assert.deepEqual([over.data.error.code, over.data.error.message], ['daily_limit', 'Tyle legendarnych materiałów Wszebor dziś już nie sprzeda.']);
    assert.equal((await buy({ key: keys[1], count: 2 })).status, 200);
    const done = await buy({ key: keys[2], count: 1 });
    assert.deepEqual([done.data.error.code, done.data.error.message], ['daily_limit', 'Na dziś to już wszystkie legendarne materiały od Wszebora. Wróć jutro.']);
    const row = await (await db()).prepare('SELECT gold, materials, foreign_stacks FROM characters').first();
    assert.deepEqual(JSON.parse(row.materials), { [keys[0]]: 3, [keys[1]]: 2 });
    assert.equal(row.gold, 100000000 - 3 * shop.legendary.goods[0].price - 2 * shop.legendary.goods[1].price);
    // Bought, not found: the Encyklopedia leaves them out.
    assert.equal(JSON.parse(row.foreign_stacks)[`material:${keys[0]}`], 3);
    // Another save in the Osada keeps the day's count.
    assert.equal((await call('POST', '/api/settlement/tavern', { cookie, now: NOON })).status, 200);
    assert.equal((await stored()).tanneryLegendary.count, 5);
    const later = (await call('GET', '/api/settlement', { cookie, now: NOON })).data.settlement.tannery.shop.legendary;
    assert.equal(later.left, 0);
    // The next day five again, of the next day's kinds.
    const tomorrow = NOON + DAY;
    const next = tanneryLegendary(trusted.points, tomorrow, content).goods;
    assert.equal((await buy({ key: next[0], count: 5 }, tomorrow)).status, 200);
    // Below Zaufany none, and the shop names Zaufany.
    await (await db()).prepare('UPDATE characters SET settlement = ?').bind(JSON.stringify({ relations: { [tuning.resident]: standings[2].points } })).run();
    const below = (await call('GET', '/api/settlement', { cookie, now: NOON })).data.settlement.tannery.shop.legendary;
    assert.deepEqual(below, { goods: [], pieces: 0, left: 0, from: { standing: trusted.name, pieces: 5 } });
    assert.equal((await buy({ key: keys[0], count: 1 })).data.error.code, 'no_goods');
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
