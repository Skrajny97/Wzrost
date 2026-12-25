// The Fridays of the Sklep Systemu (src/engine/friday-sale.js, src/server/
// friday-sale.js; the author, 22.12.2026: „w piątki robić rabaty ogólne na
// rzeczy w sklepie systemu, które najrzadziej schodzą - 5 takich itemów,
// każdy z innej kategorii. Rabat też 20%”): five of the standing goods, each
// of another kind, the least bought ones, 20% cheaper for one Polish day,
// picked once before it and the same for everybody.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { discountOn, fridayGoods, fridayToPick, loweredGoods, standingGood } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

// A moment of the Polish winter and summer clock.
const winterTime = (year, month, day, hour = 12, minute = 0) => Date.UTC(year, month - 1, day, hour - 1, minute);
const summerTime = (year, month, day, hour = 12, minute = 0) => Date.UTC(year, month - 1, day, hour - 2, minute);
const SECOND = 1000;
const PLAYERS = { warrior: 20, archer: 20, mage: 20, cleric: 20, shadow: 20 };
const standing = content.cosmetics.filter(standingGood);
const kindOf = (id) => content.cosmeticsById[id].kind;
// Everything standing had by `count` characters, but for `rest`.
const sold = (count, rest = {}, players = PLAYERS) => ({ players, owners: { ...Object.fromEntries(standing.map((item) => [item.id, count])), ...rest } });
const friday = (key, goods, percent = 20) => ({ id: `friday-${key}`, percent, from: key, until: key, goods });
const later = (key, days) => new Date(Date.parse(key) + days * 86400000).toISOString().slice(0, 10);
// The data with some items changed or added.
const withItems = (change = {}, more = []) => {
  const cosmetics = [...content.cosmetics.map((item) => ({ ...item, ...change[item.id] })), ...more];
  return { ...content, cosmetics, cosmeticsById: Object.fromEntries(cosmetics.map((item) => [item.id, item])) };
};

describe('the pick of a Friday', () => {
  const KEY = '2026-12-25';

  test('the author’s numbers', () => {
    assert.deepEqual(content.cosmeticFridays, { percent: 20, goods: 5, againDays: 56, newDays: 30 });
  });

  test('is made in the last two hours of a Thursday, or on the Friday itself, by the Polish clock', () => {
    assert.equal(fridayToPick(winterTime(2026, 12, 24, 21, 59), content), null);
    assert.equal(fridayToPick(winterTime(2026, 12, 24, 22), content), KEY);
    assert.equal(fridayToPick(winterTime(2026, 12, 25, 0) - SECOND, content), KEY);
    assert.equal(fridayToPick(winterTime(2026, 12, 25, 0), content), KEY);
    assert.equal(fridayToPick(winterTime(2026, 12, 26, 0) - SECOND, content), KEY);
    assert.equal(fridayToPick(winterTime(2026, 12, 26, 0), content), null);
    assert.equal(fridayToPick(summerTime(2027, 7, 1, 22), content), '2027-07-02');
    assert.equal(fridayToPick(summerTime(2027, 7, 1, 21, 59), content), null);
    // Over the end of a year.
    assert.equal(fridayToPick(winterTime(2026, 12, 31, 23), content), '2027-01-01');
  });

  test('five goods of five kinds, each the least bought of its kind, of the kinds bought least', () => {
    const goods = fridayGoods(KEY, sold(50, { 'frame-dragon': 3, 'bg-throne': 2, stag: 1, 'aura-wrath': 4, 'trail-frost': 5, cat: 30, 'camp-style-future': 40 }), [], content);
    assert.deepEqual(goods, ['frame-dragon', 'bg-throne', 'stag', 'aura-wrath', 'trail-frost']);
    // Nothing bought by anybody: still five kinds.
    const nothing = fridayGoods(KEY, { players: PLAYERS, owners: {} }, [], content);
    assert.equal(nothing.length, 5);
    assert.equal(new Set(nothing.map(kindOf)).size, 5);
    // The same numbers give the same goods, another Friday another order.
    assert.deepEqual(fridayGoods(KEY, { players: PLAYERS, owners: {} }, [], content), nothing);
    const picks = ['2027-01-01', '2027-01-08', '2027-01-15', '2027-01-22'].map((key) => String(fridayGoods(key, { players: PLAYERS, owners: {} }, [], content)));
    assert.ok(new Set([...picks, String(nothing)]).size > 1);
  });

  test('an outfit is counted among the characters of its own class', () => {
    // Had by 10 of 100 Cienie, or by 9 of 10 Magowie: the second sells well,
    // though fewer have it.
    const players = { warrior: 500, archer: 500, mage: 10, cleric: 500, shadow: 100 };
    const outfits = Object.fromEntries(standing.filter((item) => item.kind === 'outfit').map((item) => [item.id, players[item.classId]]));
    const goods = fridayGoods(KEY, sold(1600, { ...outfits, 'night-raven': 10, eclipse: 9 }, players), [], content);
    assert.ok(goods.includes('night-raven'), String(goods));
    assert.ok(!goods.includes('eclipse'));
  });

  test('never what is sold only until some day, nor an event’s things, nor what the data lowers itself', () => {
    const limited = content.cosmetics.filter((item) => !standingGood(item)).map((item) => item.id);
    assert.ok(limited.includes('reindeer') && limited.includes('frame-szron') && limited.includes('newyear-night') && limited.includes('frame-guild-banner'));
    for (let week = 0; week < 60; week += 1) {
      const goods = fridayGoods(later(KEY, week * 7), { players: PLAYERS, owners: {} }, [], content);
      assert.ok(goods.every((id) => !limited.includes(id)));
    }
    // A discount of the data that day, or in the thirty days before it.
    const least = sold(50, { stag: 0 });
    const lowered = (from, until) => ({ ...content, cosmeticDiscounts: [{ id: 'x', percent: 10, from, until, goods: ['stag'] }] });
    assert.ok(fridayGoods(KEY, least, [], content).includes('stag'));
    assert.ok(!fridayGoods(KEY, least, [], lowered('2026-12-20', '2026-12-30')).includes('stag'));
    assert.ok(!fridayGoods(KEY, least, [], lowered('2026-11-20', '2026-11-25')).includes('stag'));
    assert.ok(fridayGoods(KEY, least, [], lowered('2026-11-20', '2026-11-24')).includes('stag'));
    assert.ok(fridayGoods(KEY, least, [], lowered('2026-12-26', '2026-12-30')).includes('stag'));
  });

  test('a new thing waits thirty days, and one lowered comes back after eight weeks', () => {
    const least = sold(50, { stag: 0 });
    const since = (day) => fridayGoods(KEY, least, [], withItems({ stag: { since: day } })).includes('stag');
    assert.equal(since('2026-11-25'), true);
    assert.equal(since('2026-11-26'), false);
    assert.equal(since('2026-12-24'), false);
    // One behind a switch, tried out before its day is named, waits as well.
    const switched = (more) => fridayGoods(KEY, least, [], withItems({ stag: { switch: 'epicSkins', ...more } })).includes('stag');
    assert.equal(switched({}), false);
    assert.equal(switched({ since: '2026-11-26' }), false);
    assert.equal(switched({ since: '2026-11-25' }), true);
    const after = (day) => fridayGoods(KEY, least, [friday(day, ['stag'])], content).includes('stag');
    assert.equal(after('2026-12-18'), false);
    assert.equal(after('2026-11-06'), false);
    assert.equal(after('2026-10-30'), true);
  });

  test('a kind with nothing left makes room for another; with fewer kinds, fewer goods', () => {
    const camp = sold(50, { 'camp-style-future': 0 });
    const first = fridayGoods(KEY, camp, [], content);
    assert.ok(first.includes('camp-style-future'));
    const second = fridayGoods('2027-01-01', camp, [friday(KEY, first)], content);
    assert.equal(second.length, 5);
    assert.ok(!second.includes('camp-style-future'));
    const few = { ...content, cosmetics: content.cosmetics.filter((item) => ['trail', 'pet'].includes(item.kind)) };
    assert.deepEqual(fridayGoods(KEY, camp, [], few).map(kindOf), ['trail', 'pet']);
    assert.deepEqual(fridayGoods(KEY, camp, [], { ...content, cosmetics: [] }), []);
  });

  test('through a whole year: five kinds every week, no thing within eight weeks, the lowest price always the full one', () => {
    const fridays = [];
    for (let week = 0; week < 52; week += 1) {
      const key = later(KEY, week * 7);
      const goods = fridayGoods(key, sold(50, { stag: 0, 'camp-style-future': 0 }), fridays, content);
      assert.equal(goods.length, 5, key);
      assert.equal(new Set(goods.map(kindOf)).size, 5, key);
      fridays.push(friday(key, goods));
      for (const id of goods) {
        const { price } = content.cosmeticsById[id];
        assert.deepEqual(discountOn(id, price, key, content, fridays), { price: price * 0.8, was: price, percent: 20, lowest: price }, `${key} ${id}`);
      }
    }
  });
});

describe('the prices on a Friday', () => {
  const fridays = [friday('2027-03-26', ['stag', 'trail-frost'])];

  test('lowered the whole Polish day, over the day the clocks change too, and full before and after it', () => {
    assert.deepEqual(loweredGoods(winterTime(2027, 3, 26, 0) - SECOND, content, fridays), []);
    const day = [
      { id: 'stag', price: 800, was: 1000, percent: 20, lowest: 1000, endsAt: winterTime(2027, 3, 27, 0), today: true },
      { id: 'trail-frost', price: 240, was: 300, percent: 20, lowest: 300, endsAt: winterTime(2027, 3, 27, 0), today: true },
    ];
    assert.deepEqual(loweredGoods(winterTime(2027, 3, 26, 0), content, fridays), day);
    assert.deepEqual(loweredGoods(winterTime(2027, 3, 27, 0) - SECOND, content, fridays), day);
    assert.deepEqual(loweredGoods(winterTime(2027, 3, 27, 0), content, fridays), []);
  });

  test('a discount of the data on a standing thing: the greater counts, with its own last day; the limited goods are not among them', () => {
    const own = { ...content, cosmeticDiscounts: [{ id: 'spring', percent: 30, from: '2027-03-25', until: '2027-03-29', goods: ['stag', 'reindeer'] }, { id: 'less', percent: 10, from: '2027-03-25', until: '2027-03-29', goods: ['trail-frost'] }] };
    assert.deepEqual(
      loweredGoods(winterTime(2027, 3, 26), own, fridays).map(({ id, percent, endsAt, today, lowest }) => [id, percent, endsAt, today, lowest]),
      [
        ['stag', 30, summerTime(2027, 3, 30, 0), false, 1000],
        ['trail-frost', 20, winterTime(2027, 3, 27, 0), true, 270],
      ],
    );
  });
});

describe('the Fridays through the API', () => {
  const { server, call, db, signUp } = useServer({ TEST_CLOCK: 'on', SETTLEMENT: 'on' });
  let cookie;
  const cron = (at) => server.getWorker().scheduled({ cron: '* * * * *', scheduledTime: new Date(at) });
  const character = async (now) => (await call('GET', '/api/character', { cookie, now })).data.character;
  const buy = (now, id, price) => call('POST', '/api/cosmetics/buy', { cookie, now, body: { id, ...(price !== undefined && { price }) } });
  const rows = async () => (await (await db()).prepare('SELECT day, goods, percent FROM friday_sales ORDER BY day').all()).results;

  beforeEach(async () => {
    ({ cookie } = await signUp('kupiec'));
    await call('POST', '/api/character', { cookie, body: { name: 'Kupiec', classId: 'mage', appearance: 'female' } });
    const database = await db();
    await database.prepare("UPDATE characters SET level = 30, system_points = 5000 WHERE name = 'Kupiec'").run();
    await database.prepare('UPDATE sessions SET expires_at = ?').bind(Date.UTC(2029, 0, 1)).run();
  });

  // Each test has a year's Fridays of its own: the server keeps a day's in
  // memory.
  test('picked by the cron late on Thursday, once; seen by everybody from midnight to midnight', async () => {
    const midnight = winterTime(2027, 1, 8, 0);
    // What the one character has counts as bought.
    await (await db()).prepare("UPDATE characters SET cosmetics = '{\"owned\":[\"frame-gold\",\"frame-system\",\"frame-forest\",\"frame-dragon\"]}'").run();
    await cron(midnight - 3 * 3600 * SECOND);
    assert.deepEqual(await rows(), []);
    await cron(midnight - 60 * SECOND);
    const [{ day, goods, percent }] = await rows();
    assert.equal(day, '2027-01-08');
    assert.equal(percent, 20);
    const picked = JSON.parse(goods);
    assert.equal(new Set(picked.map(kindOf)).size, 5);
    assert.ok(!picked.some((id) => ['frame-gold', 'frame-system', 'frame-forest', 'frame-dragon'].includes(id)));
    // Bought meanwhile, or asked again: the pick stays.
    await (await db()).prepare('UPDATE characters SET cosmetics = ?').bind(JSON.stringify({ owned: picked.slice(0, 1) })).run();
    await cron(midnight);
    await cron(midnight + 60 * SECOND);
    assert.deepEqual((await rows()).map((row) => row.goods), [goods]);

    assert.deepEqual((await character(midnight - SECOND)).loweredGoods, []);
    const lowered = (await character(midnight)).loweredGoods;
    assert.deepEqual(lowered.map((good) => good.id).sort(), [...picked].sort());
    assert.ok(lowered.every((good) => good.today && good.endsAt === winterTime(2027, 1, 9, 0) && good.price === good.was * 0.8 && good.lowest === good.was));
    assert.deepEqual((await character(winterTime(2027, 1, 9, 0) - SECOND)).loweredGoods, lowered);
    assert.deepEqual((await character(winterTime(2027, 1, 9, 0))).loweredGoods, []);
  });

  test('sold at the lowered price that day only; a page that still shows it after midnight buys nothing', async () => {
    const midnight = winterTime(2027, 1, 15, 0);
    await (await db()).prepare('INSERT INTO friday_sales (day, goods, percent, picked_at) VALUES (?, ?, 20, 0)').bind('2027-01-15', JSON.stringify(['frame-dragon', 'trail-frost', 'fox'])).run();
    // The minute before: the full price.
    const early = await buy(midnight - SECOND, 'trail-frost', 300);
    assert.deepEqual(early.data.bought, { id: 'trail-frost', name: early.data.bought.name, price: 300 });
    const late = winterTime(2027, 1, 16, 0) - SECOND;
    const day = await buy(late, 'frame-dragon', 400);
    assert.equal(day.status, 200, JSON.stringify(day.data));
    assert.equal(day.data.bought.price, 400);
    assert.equal(day.data.character.systemPoints, 5000 - 300 - 400);
    // Past midnight the page's price is over: nothing bought, the new price told.
    const over = await buy(late + SECOND, 'fox', 480);
    assert.equal(over.status, 409);
    assert.deepEqual(over.data.error, { code: 'dearer', message: 'Obniżka już się skończyła. Teraz ten przedmiot kosztuje 600 PS.' });
    // Also where the full price is more than the character has.
    await (await db()).prepare("UPDATE characters SET system_points = 500 WHERE name = 'Kupiec'").run();
    assert.equal((await buy(late + SECOND, 'fox', 480)).data.error.code, 'dearer');
    assert.equal((await buy(late + SECOND, 'fox', 600)).data.error.code, 'not_enough_points');
    // A page from before the Friday agreed to more than it costs now.
    const cheaper = await buy(late, 'fox', 600);
    assert.equal(cheaper.data.bought?.price, 480, JSON.stringify(cheaper.data));
    assert.equal(cheaper.data.character.systemPoints, 20);
  });

  test('where Thursday’s pick failed, the first minute of the Friday makes it', async () => {
    const friday = winterTime(2027, 1, 22, 9);
    await cron(friday);
    assert.equal((await rows())[0].day, '2027-01-22');
    assert.equal((await character(friday)).loweredGoods.length, 5);
  });

  test('the goods of the last eight weeks rest', async () => {
    const database = await db();
    const camp = ['2027-01-29', '2027-02-05', '2027-02-12', '2027-02-19'];
    for (const [index, day] of camp.entries()) await database.prepare('INSERT INTO friday_sales (day, goods, percent, picked_at) VALUES (?, ?, 20, 0)').bind(day, JSON.stringify([['stag', 'camp-style-future'], ['bison'], ['sabertooth', 'turon'], ['dragon', 'bies']][index])).run();
    await cron(winterTime(2027, 2, 26, 1));
    const goods = JSON.parse((await rows()).at(-1).goods);
    assert.equal(goods.length, 5);
    assert.ok(!goods.some((id) => ['mountSkin', 'campStyle'].includes(kindOf(id))), String(goods));
  });
});
