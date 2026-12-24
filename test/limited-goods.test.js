// What the Sklep Systemu sells only until some day (src/engine/
// limited-goods.js, src/server/limited-goods.js; the author, 22.12.2026: the
// tab „Limitowane”): taken from the data's own days (the winter goods', the
// winter set's and an item's own `sale`), the soonest to leave first, with
// the Polish midnight each leaves at, and bought only until then.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { cosmeticBlock, discountOn, limitedGoods } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const HOUR = 3600000;
// A moment of the Polish winter and summer clock.
const winterTime = (year, month, day, hour = 12, minute = 0) => Date.UTC(year, month - 1, day, hour - 1, minute);
const summerTime = (year, month, day, hour = 12) => Date.UTC(year, month - 1, day, hour - 2);
const ids = (goods) => goods.map((good) => good.id);
// The data with one more item, or with one item changed.
const withItems = (...items) => {
  const cosmetics = [...content.cosmetics, ...items];
  return { ...content, cosmetics, cosmeticsById: Object.fromEntries(cosmetics.map((item) => [item.id, item])) };
};
const SET = ['frame-szron', 'bg-szczodre', 'aura-sniezyca'];
const DECEMBER = ['reindeer', 'winter-warrior', 'winter-archer', 'winter-mage', 'winter-cleric', 'winter-shadow'];
// New Year's own goods, sold on its two days (newyear.js).
const NEW_YEAR = ['frame-newyear', 'aura-newyear', 'newyear-night'];

describe('the goods sold only until some day', () => {
  test('on 22 December: the winter set to the 24th, then the reindeer and the winter outfits to the 31st', () => {
    const goods = limitedGoods(winterTime(2026, 12, 22), content);
    assert.deepEqual(goods, [
      { id: 'frame-szron', price: 300, endsAt: winterTime(2026, 12, 25, 0) },
      { id: 'bg-szczodre', price: 150, endsAt: winterTime(2026, 12, 25, 0) },
      { id: 'aura-sniezyca', price: 500, endsAt: winterTime(2026, 12, 25, 0) },
      { id: 'reindeer', price: 1000, endsAt: winterTime(2027, 1, 1, 0) },
      ...DECEMBER.slice(1).map((id) => ({ id, price: 800, endsAt: winterTime(2027, 1, 1, 0) })),
    ]);
  });

  test('each comes and goes with its days, at the Polish midnight; outside them nothing is limited', () => {
    assert.deepEqual(limitedGoods(winterTime(2026, 11, 30, 23, 59), content), []);
    assert.deepEqual(ids(limitedGoods(winterTime(2026, 12, 1, 0), content)), DECEMBER);
    assert.deepEqual(ids(limitedGoods(winterTime(2026, 12, 11, 23, 59), content)), DECEMBER);
    assert.deepEqual(ids(limitedGoods(winterTime(2026, 12, 12, 0), content)), [...SET, ...DECEMBER]);
    assert.deepEqual(ids(limitedGoods(winterTime(2026, 12, 24, 23, 59), content)), [...SET, ...DECEMBER]);
    assert.deepEqual(ids(limitedGoods(winterTime(2026, 12, 25, 0), content)), DECEMBER);
    assert.deepEqual(ids(limitedGoods(winterTime(2026, 12, 30, 23, 59), content)), DECEMBER);
    assert.deepEqual(ids(limitedGoods(winterTime(2026, 12, 31, 0), content)), [...DECEMBER, ...NEW_YEAR]);
    assert.deepEqual(ids(limitedGoods(winterTime(2027, 1, 1, 23, 59), content)), NEW_YEAR);
    assert.deepEqual(limitedGoods(winterTime(2027, 1, 2, 0), content), []);
    assert.deepEqual(limitedGoods(summerTime(2027, 6, 15), content), []);
  });

  test('a new item with days of its own shows by itself, whatever its kind, and goes with its last day', () => {
    const own = withItems(
      { id: 'pet-heart', kind: 'pet', name: 'Serduszko', price: 700, sale: { from: '2026-12-20', until: '2026-12-26' } },
      { id: 'camp-heart', kind: 'campStyle', name: 'Obóz', price: 2000, look: 'plain', sale: { until: '2026-12-24' } },
    );
    // Between the set and the December goods; on one day by kind.
    assert.deepEqual(ids(limitedGoods(winterTime(2026, 12, 22), own)), [...SET, 'camp-heart', 'pet-heart', ...DECEMBER]);
    assert.equal(ids(limitedGoods(winterTime(2026, 12, 19), own)).includes('pet-heart'), false);
    assert.equal(ids(limitedGoods(winterTime(2026, 12, 26, 23, 59), own)).includes('pet-heart'), true);
    assert.equal(ids(limitedGoods(winterTime(2026, 12, 27, 0), own)).includes('pet-heart'), false);
    // Over the day the clocks change (28.03.2027), still at midnight.
    const spring = withItems({ id: 'frame-spring', kind: 'frame', name: 'Wiosna', price: 300, sale: { until: '2027-03-30' } });
    assert.deepEqual(limitedGoods(winterTime(2027, 3, 27), spring), [{ id: 'frame-spring', price: 300, endsAt: summerTime(2027, 3, 31, 0) }]);
  });

  test('on the test version the winter goes on every day, so its sales end with the month', () => {
    const february = limitedGoods(winterTime(2027, 2, 15), content, true);
    assert.deepEqual(ids(february).slice(0, 3), ['frame-szron', 'bg-szczodre', 'reindeer']);
    assert.deepEqual([...new Set(february.map((good) => good.endsAt))], [winterTime(2027, 3, 1, 0)]);
    assert.deepEqual(ids(limitedGoods(winterTime(2027, 2, 11), content, true)), DECEMBER);
  });

  test('why one cannot be bought: the winter set and an item with days of its own only while on sale, at its price', () => {
    const rich = { systemPoints: 5000, mount: null, classId: 'mage' };
    assert.equal(cosmeticBlock('frame-szron', {}, rich, content).code, 'event_only');
    assert.equal(cosmeticBlock('frame-szron', {}, { ...rich, sale: { price: 300 } }, content), null);
    assert.equal(cosmeticBlock('frame-szron', {}, { ...rich, systemPoints: 299, sale: { price: 300 } }, content).code, 'not_enough_points');
    assert.equal(cosmeticBlock('frame-szron', { owned: ['frame-szron'] }, { ...rich, sale: { price: 300 } }, content).code, 'owned');
    const own = withItems({ id: 'pet-heart', kind: 'pet', name: 'Serduszko', price: 700, sale: { until: '2026-12-26' } });
    assert.deepEqual(cosmeticBlock('pet-heart', {}, rich, own), { code: 'not_on_sale', message: 'Tego przedmiotu nie ma teraz w sprzedaży.' });
    assert.equal(cosmeticBlock('pet-heart', {}, { ...rich, sale: { price: 700 } }, own), null);
  });
});

// The author, 22.12.2026: „myślę o przecenieniu tych limitowanych rzeczy,
// które są do 24 grudnia właśnie w dzień 24 grudnia na przykład o 50%, a do
// tego od 24 grudnia do 31 grudnia reszta (czyli renifer i reszta limitek) o
// 20%”.
describe('the discounts of the Święta', () => {
  const priced = (goods) => Object.fromEntries(goods.map(({ id, price, was, percent, lowest }) => [id, was ? [price, was, percent, lowest] : price]));

  test('nothing is lowered before 24 December', () => {
    assert.ok(limitedGoods(winterTime(2026, 12, 23, 23, 59), content).every((good) => good.was === undefined));
  });

  test('on the 24th the winter set at half its price, the reindeer and the winter outfits 20% cheaper to the 31st', () => {
    const outfits = Object.fromEntries(DECEMBER.slice(1).map((id) => [id, [640, 800, 20, 800]]));
    assert.deepEqual(priced(limitedGoods(winterTime(2026, 12, 24, 0), content)), {
      'frame-szron': [150, 300, 50, 300],
      'bg-szczodre': [75, 150, 50, 150],
      'aura-sniezyca': [250, 500, 50, 500],
      reindeer: [800, 1000, 20, 1000],
      ...outfits,
    });
    assert.deepEqual(priced(limitedGoods(winterTime(2026, 12, 25, 0), content)), { reindeer: [800, 1000, 20, 1000], ...outfits });
    // New Year's goods come on the 31st at their first price, so there is
    // nothing yet to lower it from.
    assert.deepEqual(priced(limitedGoods(winterTime(2026, 12, 31, 23, 59), content)), {
      reindeer: [800, 1000, 20, 1000],
      ...outfits,
      'frame-newyear': 300,
      'aura-newyear': 500,
      'newyear-night': 800,
    });
    // Next December they cost the full price again.
    assert.ok(limitedGoods(winterTime(2027, 12, 24), content).every((good) => good.was === undefined));
  });

  test('the greater of two counts, and the lowest price is of the thirty days before', () => {
    const own = {
      ...content,
      cosmeticDiscounts: [
        { id: 'a', percent: 20, from: '2027-03-01', until: '2027-03-10', goods: ['x'] },
        { id: 'b', percent: 50, from: '2027-03-05', until: '2027-03-05', goods: ['x'] },
        { id: 'c', percent: 10, from: '2027-04-04', until: '2027-04-04', goods: ['x'] },
        { id: 'd', percent: 10, from: '2027-05-04', until: '2027-05-04', goods: ['x'] },
        { id: 'e', percent: 10, from: '2027-08-04', until: '2027-08-04', goods: ['x'] },
      ],
    };
    const on = (key) => discountOn('x', 505, key, own);
    assert.deepEqual(on('2027-03-04'), { price: 404, was: 505, percent: 20, lowest: 505 });
    assert.deepEqual(on('2027-03-05'), { price: 252, was: 505, percent: 50, lowest: 404 });
    // Thirty days after the 5th of March still counts it, a day later not.
    assert.equal(on('2027-04-04')?.lowest, 252);
    assert.equal(on('2027-05-04')?.lowest, 454);
    assert.equal(on('2027-08-04')?.lowest, 505);
    assert.equal(on('2027-03-11'), null);
    assert.equal(discountOn('y', 505, '2027-03-05', own), null);
  });
});

describe('the goods sold only until some day through the API', () => {
  const { call, db, signUp } = useServer({ TEST_CLOCK: 'on', SETTLEMENT: 'on' });
  let cookie;
  const buy = (now, id) => call('POST', '/api/cosmetics/buy', { cookie, now, body: { id } });
  const character = async (now) => (await call('GET', '/api/character', { cookie, now })).data.character;

  beforeEach(async () => {
    ({ cookie } = await signUp('kupiec'));
    await call('POST', '/api/character', { cookie, body: { name: 'Kupiec', classId: 'mage', appearance: 'female' } });
    await (await db()).prepare("UPDATE characters SET level = 30, system_points = 2000 WHERE name = 'Kupiec'").run();
    await (await db()).prepare('UPDATE sessions SET expires_at = ?').bind(Date.UTC(2028, 0, 1)).run();
  });

  test('the character carries them at the server’s time, and none once they are over', async () => {
    const now = winterTime(2026, 12, 22);
    assert.deepEqual((await character(now)).limitedGoods, limitedGoods(now, content));
    assert.deepEqual((await character(winterTime(2027, 1, 2, 0))).limitedGoods, []);
    assert.deepEqual((await character(summerTime(2027, 6, 1))).limitedGoods, []);
  });

  test('the winter set and a winter outfit are bought to the last minute of their last day, and stay after it', async () => {
    assert.equal((await buy(winterTime(2026, 12, 11), 'frame-szron')).data.error.code, 'event_only');
    const frame = await buy(winterTime(2026, 12, 25, 0) - 1000, 'frame-szron');
    assert.equal(frame.status, 200, JSON.stringify(frame.data));
    assert.deepEqual(frame.data.bought, { id: 'frame-szron', name: 'Szron', price: 150 });
    assert.equal(frame.data.character.systemPoints, 1850);
    assert.equal((await buy(winterTime(2026, 12, 25, 0), 'bg-szczodre')).data.error.code, 'event_only');
    // An event's thing with no sale is never sold.
    assert.equal((await buy(winterTime(2026, 12, 22), 'snowman')).data.error.code, 'event_only');
    const furs = await buy(winterTime(2027, 1, 1, 0) - 1000, 'winter-mage');
    assert.equal(furs.status, 200, JSON.stringify(furs.data));
    // At the discounts of the Święta.
    assert.equal(furs.data.character.systemPoints, 1210);
    assert.equal((await buy(winterTime(2027, 1, 1, 0), 'reindeer')).data.error.code, 'out_of_season');
    const summer = await character(winterTime(2027, 1, 1, 0) + 200 * 24 * HOUR);
    assert.deepEqual(summer.cosmetics.owned, ['frame-szron', 'winter-mage']);
    const worn = await call('POST', '/api/cosmetics/wear', { cookie, now: summerTime(2027, 6, 1), body: { kind: 'frame', id: 'frame-szron' } });
    assert.equal(worn.data.character.cosmetics.frame, 'frame-szron');
  });

  test('the window of the calendar sells the set at the same lowered price', async () => {
    const eve = winterTime(2026, 12, 24, 18);
    const { sale } = (await call('GET', '/api/winter', { cookie, now: eve })).data.winter;
    assert.deepEqual(sale.items.map(({ id, price, was, lowest }) => [id, price, was, lowest]), [['frame-szron', 150, 300, 300], ['bg-szczodre', 75, 150, 150], ['aura-sniezyca', 250, 500, 500]]);
    const before = (await call('GET', '/api/winter', { cookie, now: eve - 24 * HOUR })).data.winter.sale;
    assert.deepEqual(before.items.map(({ price, was }) => [price, was]), [[300, undefined], [150, undefined], [500, undefined]]);
    await (await db()).prepare("UPDATE characters SET system_points = 250 WHERE name = 'Kupiec'").run();
    const bought = await call('POST', '/api/winter/buy', { cookie, now: eve, body: { id: 'aura-sniezyca' } });
    assert.equal(bought.status, 200, JSON.stringify(bought.data));
    assert.equal((await character(eve)).systemPoints, 0);
  });
});
