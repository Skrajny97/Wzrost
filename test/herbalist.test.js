// The Chata zielarki (the Osada, part III, questions 120 A and 121 A): Jagna
// buys herbs and potions for more than the scrapper, more with a better
// relation, and the trade raises the relation with her and the herbalists'
// reputation up to a limit a day. She also sells herbs (the author: "Niech
// ma na początku 3 podstawowe zioła, a w miarę zwiekszania znajomości coraz
// więcej", "Kup oczywiście zawsze drożej").

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import {
  brewChance,
  buyCeiling,
  exploringHourGold,
  herbalistPremium,
  herbalistPrice,
  herbalistStock,
  potionMinutes,
  potionPrice,
  relationDiscount,
  saleGold,
  tradePoints,
  tradeView,
  tradedHerbs,
} from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const NOW = Date.UTC(2026, 9, 30, 10, 0);
const tuning = content.settlement.herbalist;

describe('the Chata zielarki in the engine', () => {
  test('a sale is rounded down, so one piece at a time never pays more than many at once', () => {
    for (const unit of [2, 2.2, 2.5, 2.6, 2.99, 3.3, 60.75]) {
      for (const count of [1, 2, 3, 7, 10, 100]) assert.ok(saleGold(unit, 1) * count <= saleGold(unit, count), `${unit} × ${count}`);
      assert.equal(saleGold(unit, 10), Math.floor(unit * 10 + 1e-9));
    }
    assert.equal(saleGold(0.3, 1), 1);
  });

  test('Jagna pays more over the scrapper with each standing of the relation', () => {
    const premiums = content.settlement.standings.map((standing) => herbalistPremium(standing.points, content));
    assert.ok(premiums[0] > 0);
    for (let i = 1; i < premiums.length; i++) assert.ok(premiums[i] >= premiums[i - 1]);
  });

  test("the trade's reputation is a point for so much gold a level, at most the day's limit", () => {
    const level = 30;
    const per = tuning.reputation.goldPerPointPerLevel * level;
    assert.equal(tradePoints(per - 1, level, null, NOW, content).points, 0);
    const first = tradePoints(per * 3, level, null, NOW, content);
    assert.equal(first.points, 3);
    const capped = tradePoints(per * 100, level, first.trade, NOW + 60000, content);
    assert.equal(capped.points, tuning.reputation.daily - 3);
    assert.equal(tradePoints(per * 5, level, capped.trade, NOW + 120000, content).points, 0);
    // A new day starts the count again.
    assert.equal(tradePoints(per * 5, level, capped.trade, NOW + 86400000, content).points, 5);
  });

  test('small trades of a day add up to points: the gold short of a point waits for the next trade', () => {
    // The author: "Kupiłem dwa materiały jednego typu i nie wzrosła relacja".
    const level = 37;
    const per = tuning.reputation.goldPerPointPerLevel * level;
    const first = tradePoints(28, level, null, NOW, content);
    assert.deepEqual([first.points, first.trade.points, first.trade.gold], [0, 0, 28]);
    let trade = first.trade;
    let points = 0;
    for (let i = 0; i < 6; i++) {
      const next = tradePoints(28, level, trade, NOW + i * 1000, content);
      points += next.points;
      trade = next.trade;
    }
    // 7 trades of 28 gold are 196, one point of 185, and 11 wait.
    assert.equal(points, 1);
    assert.equal(trade.gold, 7 * 28 - per);
    // What the page says: the point so far, the gold a point takes and what is short.
    const view = tradeView(trade, level, NOW, content);
    assert.deepEqual(view, { today: 1, daily: tuning.reputation.daily, perPoint: per, toNext: per - (7 * 28 - per) });
    // The gold waits only for the day: the next day starts from nothing.
    assert.deepEqual(tradePoints(28, level, trade, NOW + 86400000, content).trade, { day: tradePoints(0, level, null, NOW + 86400000, content).trade.day, points: 0, gold: 28 });
    // With the day's points all given, nothing is kept and nothing is short.
    const full = tradePoints(per * 100 + 50, level, null, NOW, content);
    assert.deepEqual([full.points, full.trade.gold], [tuning.reputation.daily, 0]);
    assert.equal(tradeView(full.trade, level, NOW, content).toNext, null);
  });

  const { standings } = content.settlement;
  const byLevel = [...content.herbs].sort((a, b) => a.level - b.level);

  test('she sells the three simplest herbs at first, and more with each standing, all of them to a friend', () => {
    const stocks = standings.map((standing) => herbalistStock(standing.points, 1, content));
    assert.deepEqual(
      stocks[0].herbs.map((herb) => herb.id),
      byLevel.slice(0, 3).map((herb) => herb.id),
    );
    assert.deepEqual(stocks[0].next, { standing: standings[1].name, herbs: byLevel.slice(3, stocks[1].herbs.length).map((herb) => herb.id) });
    for (let i = 1; i < stocks.length; i++) assert.ok(stocks[i].herbs.length > stocks[i - 1].herbs.length, standings[i].id);
    // All but the herbs of Zielarstwo's mastery (952.1), which are only
    // gathered: up to Kwiat paproci, none of the 100th level or later.
    const mastery = content.professionsById.herbalism.masteryLevel;
    assert.deepEqual(
      stocks.at(-1).herbs.map((herb) => herb.id),
      byLevel.filter((herb) => herb.level < mastery).map((herb) => herb.id),
    );
    assert.deepEqual(tradedHerbs(content).map((herb) => herb.id).at(-1), 'fern-blossom');
    assert.ok(content.herbs.some((herb) => herb.level >= mastery));
    assert.equal(stocks.at(-1).next, null);
  });

  test('her price is always above the most anyone in the game pays for the herb, and falls with the relation (287 A)', () => {
    for (const { id, price } of herbalistStock(standings.at(-1).points, 1, content).herbs) {
      assert.ok(price > buyCeiling({ kind: 'herb', key: id }, content), id);
      // Jagna herself at her best, with the Skup złomu at its top.
      assert.ok(price > content.herbsById[id].price * 2 * (1 + Math.max(...tuning.premium)), id);
      const prices = standings.map((standing) => herbalistStock(standing.points, 1, content).herbs.find((herb) => herb.id === id)?.price).filter(Boolean);
      prices.forEach((one, index) => index > 0 && assert.ok(one <= prices[index - 1], id));
      // A herb she has from a lower standing on costs less with a better one.
      if (prices.length > 1) assert.ok(prices[0] > prices.at(-1), id);
    }
  });

  // #428 (the author, 17.12.2026: „Zioła u Zielarki Jagny też powinny drożeć
  // wraz ze wzrostem poziomu tak jak u Wszebora”).
  test('her prices hold up to the level they start rising at, then grow with the gold of an hour of exploring, the slower the better the relation (#428)', () => {
    const { margin, levelFrom, levelGrowth } = tuning.sell;
    assert.equal(levelGrowth[0], 1);
    for (const { id } of tradedHerbs(content)) {
      const top = buyCeiling({ kind: 'herb', key: id }, content) * margin;
      for (const [index, standing] of standings.entries()) {
        // The price before #428, for any level up to levelFrom.
        const before = Math.ceil(top * (1 - relationDiscount(standing.points, content)));
        for (const level of [1, 20, levelFrom]) assert.equal(herbalistPrice(id, standing.points, level, content), before, `${id} ${standing.id} ${level}`);
        let last = before;
        for (const level of [levelFrom + 1, 50, 100, 200, 300, 500]) {
          const price = herbalistPrice(id, standing.points, level, content);
          assert.ok(price >= last, `${id} ${standing.id} ${level}`);
          last = price;
        }
        assert.ok(last > before, `${id} ${standing.id}`);
        // The standing's share of the stranger's rise, on top of its own price.
        const rise = top * (exploringHourGold(300, content) / exploringHourGold(levelFrom, content) - 1);
        assert.equal(herbalistPrice(id, standing.points, 300, content), Math.ceil(top * (1 - relationDiscount(standing.points, content)) + rise * levelGrowth[Math.min(index, levelGrowth.length - 1)]), `${id} ${standing.id}`);
      }
      // A better standing never pays more, at any level.
      for (const level of [1, levelFrom + 1, 50, 100, 300, 500]) {
        const prices = standings.map((standing) => herbalistPrice(id, standing.points, level, content));
        prices.forEach((one, index) => index > 0 && assert.ok(one <= prices[index - 1], `${id} ${level}`));
      }
    }
  });

  // Since 3051 A a potion's price counts its fish or its crop too; nobody in
  // the game sells those, so gold alone still never makes more gold here.
  test('a potion brewed from her herbs brings no more for the herbs than they cost, and with a fish or a crop of one’s own an hour of it less than an exploration', () => {
    const prices = Object.fromEntries(herbalistStock(standings.at(-1).points, 1, content).herbs.map((herb) => [herb.id, herb.price]));
    // Those of the mastery's herbs (952.2) take a herb she never sells.
    const fromHers = content.potions.filter((potion) => Object.keys(potion.herbs).every((id) => Object.hasOwn(prices, id)));
    assert.ok(fromHers.length > 0 && fromHers.length < content.potions.length);
    for (const potion of fromHers) {
      const cost = Object.entries(potion.herbs).reduce((sum, [id, count]) => sum + prices[id] * count, 0);
      const ofHerbs = potionPrice({ ...potion, ingredients: undefined }, content) / potionPrice(potion, content);
      assert.ok(cost >= buyCeiling({ kind: 'potion', key: potion.id }, content) * ofHerbs - 1e-9, potion.id);
    }
    for (const level of [25, 50, 80, 100]) {
      const now = Object.fromEntries(herbalistStock(standings.at(-1).points, level, content).herbs.map((herb) => [herb.id, herb.price]));
      for (const potion of fromHers.filter((one) => one.level <= level)) {
        const cost = Object.entries(potion.herbs).reduce((sum, [id, count]) => sum + now[id] * count, 0);
        const each = buyCeiling({ kind: 'potion', key: potion.id }, content) * (1 + brewChance(level, content)) - cost;
        // At the Bractwo Zielarzy's shortest brewing.
        assert.ok((each * 60) / potionMinutes(level, content, 0.2) < exploringHourGold(level, content), `${potion.id} at ${level}`);
      }
    }
  });
});

describe('the Chata zielarki through the API', () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on' });
  let cookie;
  const herb = content.herbs[0];

  beforeEach(async () => {
    ({ cookie } = await signUp('zielarka'));
    await call('POST', '/api/character', { cookie, body: { name: 'Zielarka', classId: 'cleric', appearance: 'female' } });
    await (await db()).prepare('UPDATE characters SET level = 25, class_level = 25, gold = 0, herbs = ?').bind(JSON.stringify({ [herb.id]: 400 })).run();
  });

  test('herbs sell to Jagna for more than to the scrapper and raise the relation and the reputation', async () => {
    const view = (await call('GET', '/api/settlement', { cookie })).data.settlement.herbalist;
    const good = view.goods.find((one) => one.id === herb.id);
    assert.equal(good.count, 400);
    assert.ok(good.price > good.scrap);
    const sold = await call('POST', '/api/settlement/herbalist', { cookie, body: { kind: 'herb', id: herb.id, count: 100 } });
    assert.equal(sold.status, 200);
    assert.equal(sold.data.sold.gold, saleGold(good.price, 100));
    assert.equal(sold.data.character.gold, sold.data.sold.gold);
    const stored = JSON.parse((await (await db()).prepare('SELECT settlement, herbs FROM characters').first()).settlement);
    assert.equal(stored.relations[tuning.resident] ?? 0, sold.data.sold.points);
    assert.equal(stored.reputation[tuning.brotherhood] ?? 0, sold.data.sold.points);
    assert.equal(JSON.parse((await (await db()).prepare('SELECT herbs FROM characters').first()).herbs)[herb.id], 300);
    // A single piece too (the author: "Powinno się móc tez sprzedać
    // pojedyncze sztuki"), never for more than its share of many at once.
    const one = await call('POST', '/api/settlement/herbalist', { cookie, body: { kind: 'herb', id: herb.id, count: 1 } });
    assert.equal(one.status, 200);
    assert.equal(one.data.sold.gold, saleGold(good.price, 1));
    assert.ok(one.data.sold.gold * 100 <= sold.data.sold.gold);
    assert.equal(JSON.parse((await (await db()).prepare('SELECT herbs FROM characters').first()).herbs)[herb.id], 299);
    // No more than the bag holds, and only herbs and potions.
    assert.equal((await call('POST', '/api/settlement/herbalist', { cookie, body: { kind: 'herb', id: herb.id, count: 300 } })).data.error.code, 'not_enough');
    assert.equal((await call('POST', '/api/settlement/herbalist', { cookie, body: { kind: 'part', id: herb.id, count: 1 } })).data.error.code, 'invalid_goods');
  });

  test("the day's reputation from trade stops at the limit, the gold does not", async () => {
    await (await db()).prepare('UPDATE characters SET herbs = ?').bind(JSON.stringify({ [herb.id]: 100000 })).run();
    let points = 0;
    for (let i = 0; i < 3; i++) {
      const sold = await call('POST', '/api/settlement/herbalist', { cookie, body: { kind: 'herb', id: herb.id, count: 30000 } });
      assert.equal(sold.status, 200);
      assert.ok(sold.data.sold.gold > 0);
      points += sold.data.sold.points;
    }
    assert.equal(points, tuning.reputation.daily);
    const view = (await call('GET', '/api/settlement', { cookie })).data.settlement.herbalist;
    assert.deepEqual([view.trade.today, view.trade.daily, view.trade.toNext], [tuning.reputation.daily, tuning.reputation.daily, null]);
  });

  test('she sells herbs into the bag for gold, and the trade raises the relation as selling does', async () => {
    await (await db()).prepare('UPDATE characters SET gold = 1000, herbs = ?').bind('{}').run();
    const { shop } = (await call('GET', '/api/settlement', { cookie })).data.settlement.herbalist;
    assert.deepEqual(
      shop.goods.map((good) => good.key),
      [...content.herbs].sort((a, b) => a.level - b.level).slice(0, 3).map((herb) => herb.id),
    );
    const good = shop.goods.find((one) => one.key === herb.id);
    assert.equal(shop.next.standing, content.settlement.standings[1].name);
    const bought = await call('POST', '/api/settlement/herbalist/buy', { cookie, body: { id: herb.id, count: 25 } });
    assert.equal(bought.status, 200);
    assert.deepEqual(bought.data.bought, { name: herb.name, count: 25, gold: good.price * 25, points: bought.data.bought.points });
    assert.equal(bought.data.character.gold, 1000 - good.price * 25);
    const row = await (await db()).prepare('SELECT herbs, foreign_stacks, settlement FROM characters').first();
    assert.equal(JSON.parse(row.herbs)[herb.id], 25);
    // Bought, not found: the Encyklopedia leaves it out.
    assert.equal(JSON.parse(row.foreign_stacks)[`herb:${herb.id}`], 25);
    const stored = JSON.parse(row.settlement);
    assert.equal(stored.relations[tuning.resident] ?? 0, bought.data.bought.points);
    assert.equal(stored.reputation[tuning.brotherhood] ?? 0, bought.data.bought.points);
  });

  test('at a higher level her herbs cost more, the shop shows what a purchase takes, and a friend of hers pays less (#428)', async () => {
    await (await db()).prepare('UPDATE characters SET level = 100, class_level = 100, gold = 1000000, herbs = ?').bind('{}').run();
    const { shop } = (await call('GET', '/api/settlement', { cookie })).data.settlement.herbalist;
    const good = shop.goods.find((one) => one.key === herb.id);
    assert.equal(good.price, herbalistPrice(herb.id, 0, 100, content));
    assert.ok(good.price > herbalistPrice(herb.id, 0, tuning.sell.levelFrom, content));
    assert.equal(shop.slower, 0);
    const bought = await call('POST', '/api/settlement/herbalist/buy', { cookie, body: { id: herb.id, count: 3 } });
    assert.equal(bought.status, 200);
    assert.equal(bought.data.bought.gold, good.price * 3);
    assert.equal(bought.data.character.gold, 1000000 - good.price * 3);
    const friend = content.settlement.standings.at(-1).points;
    await (await db()).prepare('UPDATE characters SET settlement = ?').bind(JSON.stringify({ relations: { [tuning.resident]: friend } })).run();
    const after = (await call('GET', '/api/settlement', { cookie })).data.settlement.herbalist.shop;
    assert.equal(after.slower, 1 - tuning.sell.levelGrowth.at(-1));
    assert.equal(after.goods.find((one) => one.key === herb.id).price, herbalistPrice(herb.id, friend, 100, content));
    assert.ok(after.goods.find((one) => one.key === herb.id).price < good.price);
  });

  test('she sells only what she has at the relation, for gold the character has, into any bag', async () => {
    await (await db()).prepare('UPDATE characters SET gold = 50, herbs = ?').bind('{}').run();
    const buy = (body) => call('POST', '/api/settlement/herbalist/buy', { cookie, body });
    // The rarest herb she sells, and one of Zielarstwo's mastery, which she never sells (952.1).
    const top = [...tradedHerbs(content)].sort((a, b) => b.level - a.level)[0];
    const mastered = [...content.herbs].sort((a, b) => b.level - a.level)[0];
    assert.equal((await buy({ id: top.id, count: 1 })).data.error.code, 'no_goods');
    assert.equal((await buy({ id: herb.id, count: 0 })).data.error.code, 'invalid_count');
    assert.equal((await buy({ id: herb.id, count: 1000 })).data.error.code, 'not_enough_gold');
    // A bag full of items takes her herbs all the same: they take no places
    // since 29.11.2026 (the author: „zioła muszą przestać zajmować miejsce w
    // plecaku”).
    await (await db()).prepare('UPDATE characters SET gold = 100000000').run();
    const view = (await call('GET', '/api/character', { cookie })).data.character;
    await (await db())
      .prepare('WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?) INSERT INTO items (character_id, slot, data, created_at) SELECT characters.id, NULL, ?, 0 FROM characters, n')
      .bind(view.bagCapacity - view.bagUsed, JSON.stringify({ base: 'ring', slot: 'ring', level: 1, rarity: 'common', affixes: [] }))
      .run();
    const plenty = await buy({ id: herb.id, count: 1000 });
    assert.equal(plenty.status, 200, JSON.stringify(plenty.data));
    assert.equal(plenty.data.character.herbs.find((one) => one.id === herb.id).count, 1000);
    assert.equal(plenty.data.character.bagUsed, view.bagCapacity);
    // A friend of hers gets every herb she sells, the rarest too, but none of the mastery's.
    const friend = content.settlement.standings.at(-1).points;
    await (await db()).prepare('UPDATE characters SET herbs = ?, settlement = ?').bind('{}', JSON.stringify({ relations: { [tuning.resident]: friend } })).run();
    const all = (await call('GET', '/api/settlement', { cookie })).data.settlement.herbalist.shop;
    assert.equal(all.goods.length, tradedHerbs(content).length);
    assert.equal(all.next, null);
    assert.equal((await buy({ id: top.id, count: 1 })).status, 200);
    assert.equal((await buy({ id: mastered.id, count: 1 })).data.error.code, 'no_goods');
  });
});
