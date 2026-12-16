// The Garbarnia (the Osada; the author's 325 A: "Niech sprzedaje i
// skupuje skóry (drożej) na podobieństwo Jagny / To troche ułatwi
// dodatkowo sprawę tym, którym braknie pare materiałów do Zleceń w
// Osadzie", then "Niech Garbarnia zajmuje się nie tylko skórami ale
// wszystkimi materiałami włącznie z łuskami żmii i podobnymi"): Wszebor the
// tanner buys materials for more than the scrapper, more with a better
// relation, and sells them, rarer ones and cheaper with a better relation
// (#262); the trade raises the relation with him and the hunters'
// reputation up to a limit a day. He also re-stitches pieces of materials
// one rarity up for gold, as often as it pays, dearer each time, and that
// counts as trade with him (#258; of materials, not items, since #259).
// Since #295 there is one material, the universal one, in each rarity
// (before it every creature had its own, and he sold three kinds of each
// rarity a day and left the elites' and champions' trophies alone).

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import {
  buyCeiling,
  exploringHourGold,
  materialPrice,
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
  tannerySellsFrom,
  tanneryStock,
  tanneryTopRarity,
  tannerTakes,
} from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const tuning = content.settlement.tannery;
const { standings } = content.settlement;
// The universal material in a rarity (#295), as he trades in it.
const stack = (rarityId) => stackKey('material', rarityId);
// The rarities he sells at some standing (topRarity), the commonest first,
// and the material in each of them.
const rarities = [...new Set(tuning.sell.topRarity)];
const kinds = rarities.map(stack);
// A moment of a day (noon in Poland), and the days after it.
const NOON = Date.UTC(2026, 11, 11, 11);
const DAY = 24 * 60 * 60 * 1000;
// The scrapper with the Skup złomu at its top.
const topSkup = 1 + content.buildings.filter((building) => building.effect.kind === 'sellPrice').reduce((sum, building) => sum + building.effect.perLevel * building.maxLevel, 0);

describe('the Garbarnia in the engine', () => {
  test("he trades in the universal material at every rarity (#295; up to it in every ordinary creature's material, but no trophy)", () => {
    for (const rarity of content.rarities) assert.ok(tannerTakes(stack(rarity.id), content), rarity.id);
    // A creature's own material of before #295 (the server sums it into the
    // universal one at the first look, canonicalCounts) and odd keys not.
    for (const key of ['wolf-pelt:common', 'bird-eater-fang:legendary', 'any:common', 'material:none', 'material', null]) assert.equal(tannerTakes(key, content), false, String(key));
  });

  test('he pays more over the scrapper with each standing of the relation', () => {
    const premiums = standings.map((standing) => tanneryPremium(standing.points, content));
    assert.ok(premiums[0] > 0);
    for (let i = 1; i < premiums.length; i++) assert.ok(premiums[i] >= premiums[i - 1]);
    assert.ok(premiums.at(-1) > premiums[0]);
  });

  test("he sells the material in each rarity up to the standing's top, the same every day: a stranger the common, from Zaufany up to the epic (#262, #295, #378)", () => {
    const { topRarity } = tuning.sell;
    assert.deepEqual(rarities, ['common', 'rare', 'unique', 'epic']);
    assert.deepEqual(standings.map((standing) => tanneryTopRarity(standing.points, content)), topRarity);
    // The epic one from Zaufany (#378, the author, 16.12.2026: „Wszebor
    // miał sprzedawać epickie od stopnia zaufany, bo legendarne sprzedaje od
    // stopnia Przyjaciel”; up to 0.7.78 from Przyjaciel).
    assert.deepEqual(topRarity, ['common', 'rare', 'unique', 'epic', 'epic']);
    // Up to #295 three kinds of the creatures' materials of each rarity,
    // drawn for the day.
    const stocks = standings.map((standing) => tanneryGoods(standing.points, content));
    assert.deepEqual(
      stocks.map(({ goods }) => goods),
      topRarity.map((top) => kinds.slice(0, rarities.indexOf(top) + 1)),
    );
    // The standing that sells a rarer rarity, past one that sells none.
    assert.deepEqual(
      stocks.map(({ next }) => next),
      [
        { standing: standings[1].name, rarity: 'rare' },
        { standing: standings[2].name, rarity: 'unique' },
        { standing: standings[3].name, rarity: 'epic' },
        null,
        null,
      ],
    );
    // The stock carries the same goods and the standing above.
    const stock = tanneryStock(standings[2].points, 100, content);
    assert.deepEqual([stock.goods.map((good) => good.key), stock.next], [stocks[2].goods, stocks[2].next]);
    // The standing from which he sells each rarity, for the Encyklopedia:
    // the legendary one at Przyjaciel (#289; from Zaufany up to 0.7.35),
    // the mythic and divine never.
    assert.deepEqual(
      content.rarities.map((rarity) => tannerySellsFrom(rarity.id, content)),
      [standings[0].name, standings[1].name, standings[2].name, standings[3].name, standings[4].name, null, null],
    );
  });

  test('at Przyjaciel, the highest standing, he also sells the material at the legendary rarity, five pieces a day to a character (#289, #295)', () => {
    // The author at the mock-up 1759, 13.12.2026: „Nie no Wszebor musi
    // sprzedawać legendarne materiały dopiero na najwyższym stopniu relacji
    // dalej z tą zasadą co była” (from 0.7.30 to 0.7.35 from Zaufany).
    assert.equal(tuning.sell.legendary.rarity, 'legendary');
    assert.deepEqual(
      standings.map((standing) => tanneryLegendaryPieces(standing.points, content)),
      [0, 0, 0, 0, 5],
    );
    const friend = standings.at(-1);
    assert.equal(friend.id, 'friend');
    const offers = standings.map((standing) => tanneryLegendary(standing.points, content));
    // Below Przyjaciel none, and the shop names the standing that sells it.
    for (const offer of offers.slice(0, 4)) assert.deepEqual(offer, { goods: [], pieces: 0, from: { standing: friend.name, pieces: 5 } });
    // At Przyjaciel the universal material at the legendary rarity (up to
    // #295 three kinds of the creatures' materials drawn for the day).
    assert.deepEqual(offers[4], { goods: [stack('legendary')], pieces: 5, from: null });
    assert.ok(tannerTakes(stack('legendary'), content));
    // The stock prices it as the rest.
    const stock = tanneryStock(friend.points, 300, content);
    assert.deepEqual(stock.goods.map((good) => good.key), tanneryGoods(friend.points, content).goods);
    assert.deepEqual(stock.legendary.goods.map((good) => good.key), [stack('legendary')]);
    for (const { key, price } of stock.legendary.goods) {
      assert.equal(price, tanneryPrice(key, friend.points, 300, content), key);
      // Above the most anyone pays for a legendary piece.
      assert.ok(tanneryPrice(key, standings.at(-1).points, 1, content) > buyCeiling({ kind: 'material', key }, content), key);
    }
  });

  test("the day's legendary pieces count from the record of the buys, anew each day; a record of a later day leaves none (#289)", () => {
    const friend = standings.find((standing) => standing.id === 'friend').points;
    const today = tanneryLegendaryOffer(null, friend, NOON, content);
    assert.deepEqual([today.pieces, today.left], [5, 5]);
    const record = today.after(3);
    assert.equal(record.count, 3);
    assert.equal(typeof record.day, 'string');
    assert.equal(tanneryLegendaryOffer(record, friend, NOON, content).left, 2);
    assert.deepEqual(tanneryLegendaryOffer(record, friend, NOON, content).after(2), { day: record.day, count: 5 });
    assert.equal(tanneryLegendaryOffer({ day: record.day, count: 5 }, friend, NOON, content).left, 0);
    // The next day five again; a record of a day after `now` leaves none.
    assert.equal(tanneryLegendaryOffer({ day: record.day, count: 5 }, friend, NOON + DAY, content).left, 5);
    assert.equal(tanneryLegendaryOffer(tanneryLegendaryOffer(null, friend, NOON + DAY, content).after(1), friend, NOON, content).left, 0);
    // Below Przyjaciel none.
    assert.equal(tanneryLegendaryOffer(null, standings[3].points, NOON, content).left, 0);
  });

  test('the Bractwo Łowców gives the material of the rarest rarity a standing sells (#295: one stack; up to it the rarest kinds of it)', () => {
    for (const standing of standings) assert.equal(tanneryRarest(standing.points, content), stack(tanneryTopRarity(standing.points, content)), standing.id);
  });

  test('his price is always above the most anyone in the game pays for the material, and falls with the relation (287 A)', () => {
    for (const key of kinds) {
      assert.ok(buyCeiling({ kind: 'material', key }, content) >= materialPrice(parseStack(key).rarityId, content) * topSkup * (1 + Math.max(...tuning.premium)), key);
      const prices = standings.map((standing) => tanneryPrice(key, standing.points, 1, content));
      for (const price of prices) assert.ok(price > buyCeiling({ kind: 'material', key }, content), key);
      prices.forEach((one, index) => index > 0 && assert.ok(one <= prices[index - 1], key));
      assert.ok(prices[0] > prices.at(-1), key);
      // Bought and sold back to him at his best, with the Skup złomu at its
      // top, a piece only loses gold.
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
    // His goods carry the same prices.
    for (const { key, price } of tanneryStock(standings.at(-1).points, 300, content).goods) assert.equal(price, tanneryPrice(key, standings.at(-1).points, 300, content), key);
  });
});

describe("Wszebor's Przeszywanie materiału in the engine (#258, of materials since #259)", () => {
  const { minutesPerSell, growth } = tuning.stitch;
  const floor = (key) => Math.ceil(buyCeiling({ kind: 'material', key }, content));

  test("a stack goes one rarity up at a time, up to divine, a piece for gold by the character's level, each stitch of the same piece twice the one before (1659 A)", () => {
    const level = 120;
    const hour = exploringHourGold(level, content);
    let key = stack('common');
    let previous = 0;
    for (const [index, rarity] of content.rarities.slice(1).entries()) {
      const target = stack(rarity.id);
      const offer = stitchOffer(key, level, content);
      assert.deepEqual(offer, { next: rarity.id, target, steps: index, gold: Math.max(floor(target), Math.round((minutesPerSell / 60) * rarity.sell * growth ** index * hour)) });
      // The rarity's price doubles (the author: „drogo pod względem
      // złota, szczególnie kolejne przeszycia”); since 1659 A (0.7.20) the
      // grades above common add nothing more (growth 1).
      assert.ok(offer.gold > previous * 2 * growth * 0.99, rarity.id);
      previous = offer.gold;
      key = target;
    }
    assert.deepEqual(stitchOffer(key, level, content), { reason: 'top' });
  });

  test('the price grows with the level but not with the grades above common (1659 A), and never falls below what anyone pays for a piece of the new stack', () => {
    // A higher level pays for more of the same stitch.
    assert.ok(stitchOffer(stack('rare'), 300, content).gold > stitchOffer(stack('rare'), 30, content).gold * 5);
    // Since 1659 A (0.7.20) a step costs by the new rarity alone (it was
    // `growth` 2 times as much for each grade the stack stood above its
    // lowest rarity).
    const epic = stitchOffer(stack('epic'), 200, content);
    assert.deepEqual([epic.next, epic.steps], ['legendary', 3]);
    assert.equal(growth, 1);
    assert.equal(epic.gold, Math.max(floor(stack('legendary')), Math.round((minutesPerSell / 60) * content.raritiesById.legendary.sell * exploringHourGold(200, content))));
    // No stitch pays back in gold, at any level: the most anyone pays for a
    // piece of the new stack is the least it costs.
    for (const level of [1, 10, 60]) {
      for (const rarity of content.rarities.slice(0, -1)) {
        const offer = stitchOffer(stack(rarity.id), level, content);
        assert.ok('gold' in offer && offer.gold >= buyCeiling({ kind: 'material', key: offer.target }, content), `${rarity.id} at ${level}`);
      }
    }
    assert.equal(stitchOffer(stack('common'), 1, content).gold, floor(stack('rare')));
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
  // TEST_CLOCK: the day of his legendary pieces (#289).
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on', TEST_CLOCK: 'on' });
  let cookie;
  const hide = stack('common');
  const rareHide = stack('rare');

  beforeEach(async () => {
    ({ cookie } = await signUp('garbarz'));
    await call('POST', '/api/character', { cookie, body: { name: 'Garbarz', classId: 'archer', appearance: 'male' } });
    await (await db())
      .prepare('UPDATE characters SET level = 25, class_level = 25, gold = 0, materials = ?')
      .bind(JSON.stringify({ [hide]: 400, [rareHide]: 3, [stack('legendary')]: 2 }))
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
    // The universal material in each rarity the character holds, the
    // commonest first, the legendary one too (#295: no trophies apart).
    assert.deepEqual(
      view.goods.map((good) => [good.key, good.count]),
      [
        [hide, 400],
        [rareHide, 3],
        [stack('legendary'), 2],
      ],
    );
    const good = view.goods.find((one) => one.key === hide);
    assert.equal(good.name, 'Materiał pospolity');
    assert.equal(view.goods.find((one) => one.key === rareHide).name, 'Materiał rzadki');
    assert.ok(good.price > good.scrap);
    assert.equal(good.price, materialPrice('common', content) * (1 + tuning.premium[0]));
    const sold = await call('POST', '/api/settlement/tannery', { cookie, body: { key: hide, count: 100 } });
    assert.equal(sold.status, 200);
    assert.deepEqual(sold.data.sold, { name: 'Materiał pospolity', count: 100, gold: saleGold(good.price, 100), points: sold.data.sold.points });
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
    // No more than the character has; the legendary material too, but no
    // creature's own material of before #295 (the first look sums those
    // into the universal one).
    assert.equal((await call('POST', '/api/settlement/tannery', { cookie, body: { key: hide, count: 301 } })).data.error.code, 'not_enough');
    assert.equal((await call('POST', '/api/settlement/tannery', { cookie, body: { key: hide, count: 0 } })).data.error.code, 'not_enough');
    assert.equal((await call('POST', '/api/settlement/tannery', { cookie, body: { key: 'viper-scales:common', count: 1 } })).data.error.code, 'invalid_goods');
    assert.equal((await call('POST', '/api/settlement/tannery', { cookie, body: { key: stack('legendary'), count: 2 } })).status, 200);
    assert.equal(stack('legendary') in (await materials()), false);
  });

  test("a row from before #295 shows the creatures' own materials summed into the universal one of their rarity, the bought pieces too, and he buys them so", async () => {
    await (await db())
      .prepare('UPDATE characters SET materials = ?, foreign_stacks = ?')
      .bind(
        JSON.stringify({ 'wolf-pelt:common': 10, 'viper-scales:common': 5, 'bird-eater-fang:legendary': 2, [rareHide]: 1 }),
        JSON.stringify({ 'material:wolf-pelt:common': 4, 'material:viper-scales:common': 1 }),
      )
      .run();
    const view = (await call('GET', '/api/settlement', { cookie })).data.settlement.tannery;
    assert.deepEqual(
      view.goods.map((good) => [good.key, good.count]),
      [
        [hide, 15],
        [rareHide, 1],
        [stack('legendary'), 2],
      ],
    );
    // The first look wrote it so (canonicalMaterials).
    const row = await (await db()).prepare('SELECT materials, foreign_stacks FROM characters').first();
    assert.deepEqual(JSON.parse(row.materials), { [hide]: 15, [rareHide]: 1, [stack('legendary')]: 2 });
    assert.deepEqual(JSON.parse(row.foreign_stacks), { [`material:${hide}`]: 5 });
    assert.equal((await call('POST', '/api/settlement/tannery', { cookie, body: { key: hide, count: 15 } })).status, 200);
    assert.equal(hide in (await materials()), false);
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

  test('he sells the material for gold straight to the materials, and the trade raises the relation as selling does', async () => {
    await (await db()).prepare('UPDATE characters SET gold = 100000, materials = ?').bind('{}').run();
    const { shop } = (await call('GET', '/api/settlement', { cookie, now: NOON })).data.settlement.tannery;
    // A stranger's goods: the common material (#262, #295).
    assert.deepEqual(
      shop.goods.map((good) => [good.key, good.rarity]),
      [[hide, 'common']],
    );
    assert.deepEqual(
      shop.goods.map((good) => good.key),
      tanneryGoods(0, content).goods,
    );
    assert.deepEqual(shop.next, { standing: standings[1].name, rarity: 'rare' });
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

  test('he sells only the rarities of the relation, for gold the character has; a friend gets the material in each rarity up to the epic, cheaper', async () => {
    await (await db()).prepare('UPDATE characters SET gold = 50').run();
    const buy = (body) => call('POST', '/api/settlement/tannery/buy', { cookie, now: NOON, body });
    const friend = standings.at(-1).points;
    const top = tanneryStock(friend, 25, content).goods.at(-1);
    assert.equal(top.key, stack('epic'));
    // A rarity his standing does not sell yet, the legendary one below
    // Przyjaciel, and a creature's own material of before #295: none his.
    for (const key of [top.key, rareHide, stack('legendary'), 'wolf-pelt:common']) assert.equal((await buy({ key, count: 1 })).data.error.code, 'no_goods', key);
    assert.equal((await buy({ key: rareHide, count: 1 })).data.error.message, 'Tego materiału Wszebor jeszcze Ci nie sprzeda.');
    assert.equal((await buy({ key: hide, count: 0 })).data.error.code, 'invalid_count');
    assert.equal((await buy({ key: hide, count: 1000 })).data.error.code, 'not_enough_gold');
    await (await db()).prepare('UPDATE characters SET gold = 1000000, settlement = ?').bind(JSON.stringify({ relations: { [tuning.resident]: friend } })).run();
    const { shop } = (await call('GET', '/api/settlement', { cookie, now: NOON })).data.settlement.tannery;
    assert.deepEqual(
      shop.goods.map((good) => good.key),
      kinds,
    );
    assert.deepEqual(
      shop.goods.map((good) => good.key),
      tanneryGoods(friend, content).goods,
    );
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

  test('at Przyjaciel he sells the legendary material, five pieces a day, as bought goods; the next day five again (#289, #295)', async () => {
    const friend = standings.find((standing) => standing.id === 'friend');
    await (await db())
      .prepare('UPDATE characters SET gold = 100000000, materials = ?, settlement = ?')
      .bind('{}', JSON.stringify({ relations: { [tuning.resident]: friend.points } }))
      .run();
    const { shop } = (await call('GET', '/api/settlement', { cookie, now: NOON })).data.settlement.tannery;
    const key = stack('legendary');
    assert.deepEqual(tanneryLegendary(friend.points, content).goods, [key]);
    assert.deepEqual(
      shop.legendary.goods.map((good) => [good.key, good.rarity, good.price]),
      [[key, 'legendary', tanneryPrice(key, friend.points, 25, content)]],
    );
    assert.deepEqual([shop.legendary.pieces, shop.legendary.left, shop.legendary.from], [5, 5, null]);
    // His other goods as at the standing (#262).
    assert.deepEqual(
      shop.goods.map((good) => good.key),
      tanneryGoods(friend.points, content).goods,
    );
    const buy = (body, now = NOON) => call('POST', '/api/settlement/tannery/buy', { cookie, now, body });
    // Six at once is more than the day's five.
    assert.equal((await buy({ key, count: 6 })).data.error.code, 'daily_limit');
    // Three and then two make the day's five.
    const first = await buy({ key, count: 3 });
    assert.equal(first.status, 200);
    assert.ok(first.data.bought.points > 0);
    assert.equal(first.data.settlement.tannery.shop.legendary.left, 2);
    const over = await buy({ key, count: 3 });
    assert.deepEqual([over.data.error.code, over.data.error.message], ['daily_limit', 'Tyle legendarnych materiałów Wszebor dziś już nie sprzeda.']);
    assert.equal((await buy({ key, count: 2 })).status, 200);
    const done = await buy({ key, count: 1 });
    assert.deepEqual([done.data.error.code, done.data.error.message], ['daily_limit', 'Na dziś to już wszystkie legendarne materiały od Wszebora. Wróć jutro.']);
    const row = await (await db()).prepare('SELECT gold, materials, foreign_stacks FROM characters').first();
    assert.deepEqual(JSON.parse(row.materials), { [key]: 5 });
    assert.equal(row.gold, 100000000 - 5 * shop.legendary.goods[0].price);
    // Bought, not found: the Encyklopedia leaves them out.
    assert.equal(JSON.parse(row.foreign_stacks)[`material:${key}`], 5);
    // Another save in the Osada keeps the day's count.
    assert.equal((await call('POST', '/api/settlement/tavern', { cookie, now: NOON })).status, 200);
    assert.equal((await stored()).tanneryLegendary.count, 5);
    const later = (await call('GET', '/api/settlement', { cookie, now: NOON })).data.settlement.tannery.shop.legendary;
    assert.equal(later.left, 0);
    // The next day five again.
    assert.equal((await buy({ key, count: 5 }, NOON + DAY)).status, 200);
    // Below Przyjaciel none, Zaufany too (up to 0.7.35 it sold them), and
    // the shop names Przyjaciel.
    await (await db()).prepare('UPDATE characters SET settlement = ?').bind(JSON.stringify({ relations: { [tuning.resident]: standings[3].points } })).run();
    const below = (await call('GET', '/api/settlement', { cookie, now: NOON })).data.settlement.tannery.shop.legendary;
    assert.deepEqual(below, { goods: [], pieces: 0, left: 0, from: { standing: friend.name, pieces: 5 } });
    assert.equal((await buy({ key, count: 1 })).data.error.code, 'no_goods');
  });

  test("Wszebor re-stitches pieces of a material for gold alone, again and dearer, up to divine; they come as bought goods, and the gold counts for the relation within the day's limit (#259)", async () => {
    const database = await db();
    const stitch = (body) => call('POST', '/api/settlement/tannery/stitch', { cookie, body });
    const goods = async () => (await call('GET', '/api/settlement', { cookie })).data.settlement.tannery.stitch.goods;
    const shown = async (key) => (await goods()).find((one) => one.key === key);
    // The material in each rarity the character holds.
    assert.deepEqual((await goods()).map((one) => one.key).sort(), [hide, rareHide, stack('legendary')].sort());
    const first = stitchOffer(hide, 25, content);
    const listed = await shown(hide);
    assert.deepEqual(
      [listed.count, listed.rarity, listed.rarityName, listed.next, listed.nextName, listed.target, listed.steps, listed.gold],
      [400, 'common', content.raritiesById.common.name, 'rare', content.raritiesById.rare.name, rareHide, 0, first.gold],
    );
    // Not without the gold for every piece, nor more pieces than held, nor
    // a creature's own material of before #295, and nothing taken.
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
    assert.deepEqual([rareHide in (await materials()), (await materials())[stack('unique')]], [false, 6]);
    // As often as the gold pays for, up to divine, and nothing above it.
    await database.prepare(`UPDATE characters SET gold = 100000000, materials = json_set(materials, '$."material:mythic"', 1)`).run();
    const last = await stitch({ key: stack('mythic'), count: 1 });
    assert.equal(last.status, 200, JSON.stringify(last.data));
    assert.equal(last.data.stitched.gold, stitchOffer(stack('mythic'), 25, content).gold);
    const divine = await shown(stack('divine'));
    assert.deepEqual([divine.count, divine.reason, divine.gold], [1, 'top', undefined]);
    assert.equal((await stitch({ key: stack('divine'), count: 1 })).data.error.code, 'top');
  });
});
