// Payments for Punkty Systemu (src/server/payments.js, src/engine/payments.js;
// DECISIONS.md, "Płatności za Punkty Systemu: podwaliny"): off without
// PAYMENTS; with the tests' own gateway, an order before any payment, the
// points only from the gateway's signed news, once however often it comes,
// for the order's own amount; the won points spent first; a purchase given
// back within the days while its points are unspent; a chargeback taking
// back what is left and stopping the account's purchases; the limits, of
// an account and of the quarter (804 A, an unregistered activity); an
// unpaid order closing after a day; and the author's record of the sales.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import rules from '../data/payments.json' with { type: 'json' };
import { chargedBack, credited, orderBlock, packOf, quarterAt, quarterFits, spentFrom, spentLately, withdrawalBlock, withdrawn } from '../src/engine/index.js';
import { testSignature } from '../src/server/payment-providers.js';
import { useServer } from './helpers/server.js';

const HOUR = 3600000;
const DAY = 24 * HOUR;
const pack = (id) => packOf(rules, id);
// The game has had no limit of its own since 29.12.2026; the rules can still hold one.
const LIMITED = { ...rules, monthlyLimit: 40000, quarterLimit: 1081350 };

describe('payments in the engine', () => {
  test('a pack by its id; nothing for another', () => {
    assert.deepEqual(pack('ps-250'), { id: 'ps-250', points: 250, price: 609, playId: 'ps_250' });
    assert.equal(pack('ps-7'), null);
    assert.equal(pack(250), null);
  });

  test('an order needs the terms, being of age, an account not stopped and room under the limit', () => {
    const consents = { terms: true, adult: true };
    const ok = { rules, pack: pack('ps-500'), consents, spent: 0, blocked: false };
    assert.equal(orderBlock(ok), null);
    assert.equal(orderBlock({ ...ok, pack: null }).code, 'invalid_pack');
    assert.equal(orderBlock({ ...ok, consents: { adult: true } }).code, 'terms_required');
    assert.equal(orderBlock({ ...ok, consents: { terms: true } }).code, 'adult_required');
    assert.equal(orderBlock({ ...ok, blocked: true }).code, 'purchases_blocked');
    assert.deepEqual([rules.monthlyLimit, rules.quarterLimit], [null, null]);
    assert.equal(orderBlock({ ...ok, spent: 10 ** 9, taken: 10 ** 9 }), null);
    assert.equal(orderBlock({ ...ok, rules: LIMITED, spent: 40000 - 1198 }).code, 'monthly_limit');
    assert.equal(orderBlock({ ...ok, rules: LIMITED, spent: 40000 - 1199 }), null);
    const zl = (grosze) => new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN' }).format(grosze / 100);
    assert.equal(orderBlock({ ...ok, rules: LIMITED, spent: 40000 - 500 }).message, `Limit zakupów to ${zl(40000)} na 30 dni. Do wykorzystania zostało ${zl(500)}.`);
    assert.match(zl(40000), /^400,00\s+zł$/);
  });

  test('the limit counts the paid and waiting purchases of the last days, not the refunded, failed or long unpaid', () => {
    const now = 100 * DAY;
    const purchases = [
      { status: 'paid', price: 999, createdAt: now - DAY },
      { status: 'pending', price: 499, createdAt: now - 2 * HOUR },
      { status: 'pending', price: 1999, createdAt: now - 2 * DAY },
      { status: 'refunded', price: 1999, createdAt: now - DAY },
      { status: 'failed', price: 4999, createdAt: now - DAY },
      { status: 'paid', price: 4999, createdAt: now - 31 * DAY },
    ];
    assert.equal(spentLately(purchases, now, rules), 1498);
  });

  test('a quarter of the year on the Polish clock', () => {
    const quarter = quarterAt(Date.UTC(2026, 10, 11, 6), rules);
    assert.equal(new Date(quarter.startsAt).toISOString(), '2026-09-30T22:00:00.000Z');
    assert.equal(new Date(quarter.endsAt).toISOString(), '2026-12-31T23:00:00.000Z');
    // Half an hour into the new year in Poland is the next quarter, which
    // ends on the Polish summer time.
    const next = quarterAt(Date.UTC(2026, 11, 31, 23, 30), rules);
    assert.equal(next.startsAt, quarter.endsAt);
    assert.equal(new Date(next.endsAt).toISOString(), '2027-03-31T22:00:00.000Z');
  });

  test('a pack is sold while the quarter has room for it, and again from the next quarter', () => {
    const quarter = quarterAt(Date.UTC(2026, 10, 11, 6), rules);
    const ok = { rules: LIMITED, pack: pack('ps-500'), consents: { terms: true, adult: true }, spent: 0, blocked: false, quarter };
    assert.equal(orderBlock({ ...ok, taken: LIMITED.quarterLimit - 1199 }), null);
    const paused = orderBlock({ ...ok, taken: LIMITED.quarterLimit - 1198 });
    assert.equal(paused.code, 'sales_paused');
    assert.equal(paused.message, 'Ten pakiet będzie można kupić od 1.01.2027.');
    assert.equal(quarterFits(rules, 10 ** 9, pack('ps-2500')), true);
  });

  test('spending takes the won points first, the bought last', () => {
    const bought = credited({ systemPoints: 100, systemPointsPaid: 0 }, 250);
    assert.deepEqual(bought, { systemPoints: 350, systemPointsPaid: 250 });
    assert.deepEqual(spentFrom(bought, 100), { systemPoints: 250, systemPointsPaid: 250 });
    assert.deepEqual(spentFrom(bought, 300), { systemPoints: 50, systemPointsPaid: 50 });
    assert.deepEqual(spentFrom(bought, 350), { systemPoints: 0, systemPointsPaid: 0 });
  });

  test('a purchase goes back within the days while its points are unspent', () => {
    const purchase = { status: 'paid', points: 250, paidAt: 10 * DAY };
    const balance = { systemPoints: 300, systemPointsPaid: 250 };
    const at = (now, more = {}) => withdrawalBlock({ rules, purchase, balance, now, ...more });
    assert.equal(at(10 * DAY + rules.withdrawalDays * DAY), null);
    assert.equal(at(10 * DAY + rules.withdrawalDays * DAY + 1).code, 'withdrawal_expired');
    assert.equal(at(11 * DAY, { balance: { systemPoints: 300, systemPointsPaid: 249 } }).code, 'points_spent');
    assert.equal(at(11 * DAY, { purchase: { ...purchase, status: 'refunded' } }).code, 'not_withdrawable');
    assert.equal(at(11 * DAY, { purchase: null }).code, 'not_withdrawable');
    assert.deepEqual(withdrawn(balance, 250), { systemPoints: 50, systemPointsPaid: 0 });
  });

  test('a chargeback takes back what is left, never below none', () => {
    assert.deepEqual(chargedBack({ systemPoints: 300, systemPointsPaid: 250 }, 250), { systemPoints: 50, systemPointsPaid: 0, debt: 0 });
    assert.deepEqual(chargedBack({ systemPoints: 100, systemPointsPaid: 100 }, 250), { systemPoints: 0, systemPointsPaid: 0, debt: 150 });
  });
});

describe('payments off', () => {
  const { call, signUp } = useServer();

  test('every route answers "not found" without PAYMENTS', async () => {
    const { cookie } = await signUp('kupiec');
    await call('POST', '/api/character', { cookie, body: { name: 'Kupiec', classId: 'warrior', appearance: 'male' } });
    assert.equal((await call('GET', '/api/payments', { cookie })).status, 404);
    assert.equal((await call('POST', '/api/payments/order', { cookie, body: { packId: 'ps-250', terms: true, adult: true } })).status, 404);
    assert.equal((await call('POST', '/api/payments/notify/test', { body: {} })).status, 404);
    assert.equal((await call('POST', '/api/payments/withdraw', { cookie, body: { orderId: 'x' } })).status, 404);
  });
});

describe('payments only for the author first', () => {
  const { call, db, signUp } = useServer({ PAYMENTS: 'test', PAYMENTS_TEST_SECRET: 'tajny', PAYMENTS_FOR: 'authors', AUTHOR_LOGINS: 'szef' });

  test("a player does not see them yet, the author's account does", async () => {
    const { cookie } = await signUp('kupiec');
    await call('POST', '/api/character', { cookie, body: { name: 'Kupiec', classId: 'warrior', appearance: 'male' } });
    assert.equal((await call('GET', '/api/payments', { cookie })).status, 404);
    assert.equal((await call('POST', '/api/payments/order', { cookie, body: { packId: 'ps-250', terms: true, adult: true } })).status, 404);
    const { cookie: author } = await signUp('szef');
    await (await db()).prepare("UPDATE users SET google_sub = 'szef' WHERE login = 'szef'").run();
    await call('POST', '/api/character', { cookie: author, body: { name: 'Szef', classId: 'mage', appearance: 'female' } });
    assert.equal((await call('GET', '/api/payments', { cookie: author })).status, 200);
    assert.equal((await call('POST', '/api/payments/order', { cookie: author, body: { packId: 'ps-250', terms: true, adult: true } })).status, 201);
  });
});

describe('payments through the test gateway', () => {
  const SECRET = 'tajny-klucz-testowy';
  const { server, call, db, signUp } = useServer({ PAYMENTS: 'test', PAYMENTS_TEST_SECRET: SECRET, AUTHOR_LOGINS: 'szef', SETTLEMENT: 'on' });
  let cookie;

  beforeEach(async () => {
    ({ cookie } = await signUp('kupiec'));
    await call('POST', '/api/character', { cookie, body: { name: 'Kupiec', classId: 'warrior', appearance: 'male' } });
    await (await db()).prepare("UPDATE characters SET level = 30, class_level = 30, system_points = 100 WHERE name = 'Kupiec'").run();
  });

  const order = (body = {}) => call('POST', '/api/payments/order', { cookie, body: { packId: 'ps-250', terms: true, adult: true, ...body } });
  const points = async () => (await db()).prepare("SELECT system_points, system_points_paid FROM characters WHERE name = 'Kupiec'").first();
  const purchase = async (id) => (await db()).prepare('SELECT * FROM purchases WHERE public_id = ?').bind(id).first();
  async function notify(body, secret = SECRET) {
    const text = JSON.stringify(body);
    const response = await server.fetch('/api/payments/notify/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Test-Signature': await testSignature(secret, text) },
      body: text,
    });
    return response.status;
  }
  const paid = (orderId, more = {}) => notify({ orderId, ref: `test-${orderId}`, status: 'paid', amount: 609, currency: 'PLN', ...more });
  // The author's account (AUTHOR_LOGINS, signed in with Google).
  async function authorCookie() {
    const { cookie: author } = await signUp('szef');
    await (await db()).prepare("UPDATE users SET google_sub = 'szef' WHERE login = 'szef'").run();
    return author;
  }

  test('the shop shows the packs, the limit and nothing bought yet', async () => {
    const { status, data } = await call('GET', '/api/payments', { cookie });
    assert.equal(status, 200);
    assert.deepEqual(data.packs, rules.packs.map((one) => ({ ...one, available: true })));
    assert.equal(data.resumesAt, null);
    assert.equal(data.spent, 0);
    assert.equal(data.blocked, false);
    assert.deepEqual(data.purchases, []);
  });

  test('an order waits; only the signed news of its own amount adds the points, once', async () => {
    assert.equal((await order({ terms: false })).status, 400);
    assert.equal((await order({ adult: false })).status, 403);
    assert.equal((await order({ packId: 'ps-9' })).status, 400);
    const { status, data } = await order();
    assert.equal(status, 201);
    assert.equal((await purchase(data.orderId)).status, 'pending');
    // News with a forged signature: nothing.
    assert.equal(await notify({ orderId: data.orderId, ref: `test-${data.orderId}`, status: 'paid', amount: 609, currency: 'PLN' }, 'zly-klucz'), 401);
    assert.deepEqual(await points(), { system_points: 100, system_points_paid: 0 });
    // The gateway's own: the pack's points, as bought ones.
    assert.equal(await paid(data.orderId), 200);
    assert.deepEqual(await points(), { system_points: 350, system_points_paid: 250 });
    // The same news again changes nothing.
    assert.equal(await paid(data.orderId), 200);
    assert.deepEqual(await points(), { system_points: 350, system_points_paid: 250 });
    const stored = await purchase(data.orderId);
    assert.equal(stored.status, 'paid');
    assert.equal(stored.points, 250);
    assert.equal(stored.price, 609);
    assert.equal(JSON.parse(stored.consents).terms, rules.termsVersion);
  });

  test('news of another amount or currency leaves the order waiting', async () => {
    const { data } = await order();
    assert.equal(await paid(data.orderId, { amount: 1 }), 200);
    assert.equal(await paid(data.orderId, { currency: 'EUR' }), 200);
    assert.equal((await purchase(data.orderId)).status, 'pending');
    assert.deepEqual(await points(), { system_points: 100, system_points_paid: 0 });
  });

  test('a cosmetic is paid with the won points first', async () => {
    const { data } = await order();
    await paid(data.orderId);
    const bought = await call('POST', '/api/cosmetics/buy', { cookie, body: { id: 'frame-gold' } });
    assert.equal(bought.status, 200);
    assert.deepEqual(await points(), { system_points: 50, system_points_paid: 50 });
  });

  test('a purchase goes back within the days while its points are unspent, never twice', async () => {
    const { data } = await order();
    await paid(data.orderId);
    const back = await call('POST', '/api/payments/withdraw', { cookie, body: { orderId: data.orderId } });
    assert.equal(back.status, 200);
    assert.equal(back.data.purchase.status, 'refunded');
    assert.deepEqual(await points(), { system_points: 100, system_points_paid: 0 });
    assert.equal((await call('POST', '/api/payments/withdraw', { cookie, body: { orderId: data.orderId } })).data.error.code, 'not_withdrawable');
  });

  test('a purchase whose points were spent, or past the days, does not go back', async () => {
    const first = (await order()).data.orderId;
    await paid(first);
    await call('POST', '/api/cosmetics/buy', { cookie, body: { id: 'frame-gold' } });
    assert.equal((await call('POST', '/api/payments/withdraw', { cookie, body: { orderId: first } })).data.error.code, 'points_spent');
    const second = (await order()).data.orderId;
    await paid(second);
    await (await db()).prepare('UPDATE purchases SET paid_at = paid_at - ? WHERE public_id = ?').bind((rules.withdrawalDays + 1) * DAY, second).run();
    assert.equal((await call('POST', '/api/payments/withdraw', { cookie, body: { orderId: second } })).data.error.code, 'withdrawal_expired');
  });

  test('a chargeback takes the points back, never below none, and stops the purchases', async () => {
    const { data } = await order();
    await paid(data.orderId);
    await call('POST', '/api/cosmetics/buy', { cookie, body: { id: 'frame-gold' } });
    assert.equal(await notify({ orderId: data.orderId, status: 'charged_back', amount: 609, currency: 'PLN' }), 200);
    assert.deepEqual(await points(), { system_points: 0, system_points_paid: 0 });
    assert.equal((await purchase(data.orderId)).status, 'charged_back');
    assert.equal((await order()).data.error.code, 'purchases_blocked');
    assert.equal((await call('GET', '/api/payments', { cookie })).data.blocked, true);
  });

  // The author, 29.12.2026: „limit 400 złotych na 30 dni też można ściągnąć - po co on
  // ma być”, and of the quarter's „ja bym go w ogóle wywalił”.
  test('an account buys as much as it wants, however much the game has sold in the quarter', async () => {
    const now = Date.now();
    await (await db())
      .prepare(
        `INSERT INTO purchases (public_id, user_id, character_id, pack_id, points, price, currency, provider, status, consents, created_at, paid_at)
         VALUES ('inni', 999, 999, 'ps-2500', 2500, ?, 'PLN', 'test', 'paid', '{}', ?, ?)`,
      )
      .bind(5000000, now, now)
      .run();
    for (let i = 0; i < 8; i += 1) assert.equal((await order({ packId: 'ps-2500' })).status, 201);
    const shop = (await call('GET', '/api/payments', { cookie })).data;
    assert.deepEqual([shop.monthlyLimit, shop.resumesAt, shop.spent], [null, null, 8 * 6099]);
    assert.ok(shop.packs.every((one) => one.available));
  });

  test('an order unpaid for longer than it waits closes, and a payment that still comes credits it', async () => {
    const { data } = await order();
    await (await db())
      .prepare('UPDATE purchases SET created_at = created_at - ? WHERE public_id = ?')
      .bind((rules.pendingHours + 1) * HOUR, data.orderId)
      .run();
    // The character was there before its order, as it always is.
    await (await db()).prepare("UPDATE characters SET created_at = created_at - ? WHERE name = 'Kupiec'").bind((rules.pendingHours + 2) * HOUR).run();
    const shop = (await call('GET', '/api/payments', { cookie })).data;
    assert.equal(shop.purchases[0].status, 'expired');
    assert.equal(shop.spent, 0);
    assert.equal(await paid(data.orderId), 200);
    assert.equal((await purchase(data.orderId)).status, 'paid');
    assert.deepEqual(await points(), { system_points: 350, system_points_paid: 250 });
  });

  test('an order whose try of paying failed can still be paid, once', async () => {
    const made = [];
    for (let i = 0; i < 3; i += 1) made.push((await order({ packId: 'ps-2500' })).data.orderId);
    for (const id of made) assert.equal(await notify({ orderId: id, ref: `f-${id}`, status: 'failed', amount: 6099, currency: 'PLN' }), 200);
    assert.ok((await Promise.all(made.map(purchase))).every((one) => one.status === 'failed'));
    assert.equal((await call('GET', '/api/payments', { cookie })).data.spent, 3 * 6099);
    // Paid another way after all: each once.
    for (const id of made) await paid(id, { ref: `s-${id}`, amount: 6099 });
    assert.deepEqual(await points(), { system_points: 100 + 3 * 2500, system_points_paid: 3 * 2500 });
  });

  test("a second payment of an order already paid credits nothing and waits for the author to give it back", async () => {
    const { data } = await order();
    assert.equal(await paid(data.orderId, { ref: 'R1' }), 200);
    assert.equal(await paid(data.orderId, { ref: 'R2' }), 200);
    assert.equal(await paid(data.orderId, { ref: 'R2' }), 200);
    assert.deepEqual(await points(), { system_points: 350, system_points_paid: 250 });
    assert.equal((await purchase(data.orderId)).provider_ref, 'R1');
    const author = await authorCookie();
    let record = (await call('GET', '/api/author/payments', { cookie: author })).data;
    assert.equal(record.extras.length, 1);
    assert.deepEqual([record.extras[0].orderId, record.extras[0].ref, record.extras[0].amount, record.extras[0].status], [data.orderId, 'R2', 609, 'paid']);
    // Given back through the gateway (the test gateway does it at once).
    record = (await call('POST', '/api/author/payments/action', { cookie: author, body: { orderId: data.orderId, action: 'extra_refund', extraId: record.extras[0].id } })).data;
    assert.deepEqual([record.extras[0].status, record.extras[0].refundState], ['refunded', 'done']);
    assert.equal((await purchase(data.orderId)).status, 'paid');
    assert.equal((await call('POST', '/api/author/payments/action', { cookie, body: { orderId: data.orderId, action: 'refund_done' } })).status, 404);
  });

  test('a refund the gateway does not take waits for the author: asked again, restored or marked done', async () => {
    const author = await authorCookie();
    const act = (orderId, action) => call('POST', '/api/author/payments/action', { cookie: author, body: { orderId, action } });
    const { data } = await order();
    await paid(data.orderId, { ref: 'refuse-1' });
    const back = await call('POST', '/api/payments/withdraw', { cookie, body: { orderId: data.orderId } });
    assert.equal(back.data.purchase.status, 'refunding');
    assert.deepEqual(await points(), { system_points: 100, system_points_paid: 0 });
    let record = (await call('GET', '/api/author/payments', { cookie: author })).data;
    assert.deepEqual(
      record.waiting.map((one) => [one.id, one.status, one.refundState]),
      [[data.orderId, 'refunding', 'refused']],
    );
    record = (await act(data.orderId, 'refund_again')).data;
    assert.equal(record.waiting[0].refundState, 'refused');
    // The refund cannot be made: the purchase stays, its points back.
    record = (await act(data.orderId, 'restore')).data;
    assert.deepEqual(record.waiting, []);
    assert.equal((await purchase(data.orderId)).status, 'paid');
    assert.deepEqual(await points(), { system_points: 350, system_points_paid: 250 });
    assert.equal((await act(data.orderId, 'restore')).data.error.code, 'wrong_state');
    // Taken by the gateway and done later: the author marks it done.
    const later = (await order()).data.orderId;
    await paid(later, { ref: 'later-1' });
    await call('POST', '/api/payments/withdraw', { cookie, body: { orderId: later } });
    assert.equal((await purchase(later)).refund_state, 'asked');
    await act(later, 'refund_done');
    assert.equal((await purchase(later)).status, 'refunded');
  });

  test("a purchase refunded in the gateway's own panel has its points taken back by the author", async () => {
    const author = await authorCookie();
    const { data } = await order();
    await paid(data.orderId);
    const record = (await call('POST', '/api/author/payments/action', { cookie: author, body: { orderId: data.orderId, action: 'take_back' } })).data;
    assert.equal(record.purchases.find((one) => one.id === data.orderId).status, 'refunded');
    assert.deepEqual(await points(), { system_points: 100, system_points_paid: 0 });
    assert.equal((await call('POST', '/api/author/payments/action', { cookie: author, body: { orderId: data.orderId, action: 'take_back' } })).data.error.code, 'wrong_state');
  });

  test('a payment never credits a character or an account that took the id of a deleted one', async () => {
    // Alicja's character is the newest; deleted, its id is given again.
    const { cookie: alicja } = await signUp('alicja');
    await call('POST', '/api/character', { cookie: alicja, body: { name: 'Alicja', classId: 'warrior', appearance: 'female' } });
    const ordered = await call('POST', '/api/payments/order', { cookie: alicja, body: { packId: 'ps-250', terms: true, adult: true } });
    assert.equal(ordered.status, 201);
    const old = await (await db()).prepare("SELECT id, user_id FROM characters WHERE name = 'Alicja'").first();
    assert.equal((await call('DELETE', '/api/character', { cookie: alicja })).status, 200);
    assert.equal((await call('POST', '/api/character', { cookie: alicja, body: { name: 'Alicja Druga', classId: 'mage', appearance: 'female' } })).status, 201);
    const second = await (await db()).prepare("SELECT id FROM characters WHERE name = 'Alicja Druga'").first();
    assert.equal(second.id, old.id);
    assert.equal(await paid(ordered.data.orderId), 200);
    assert.deepEqual(await (await db()).prepare("SELECT system_points, system_points_paid FROM characters WHERE name = 'Alicja Druga'").first(), { system_points: 0, system_points_paid: 0 });
    const stored = await purchase(ordered.data.orderId);
    assert.deepEqual([stored.status, stored.character_id], ['paid', -old.id]);
    // Alicja's account deleted: a new account with its id sees none of it.
    assert.equal((await call('DELETE', '/api/me', { cookie: alicja, body: { login: 'alicja' } })).status, 200);
    const { cookie: bartek } = await signUp('bartek');
    const user = await (await db()).prepare("SELECT id FROM users WHERE login = 'bartek'").first();
    assert.equal(user.id, old.user_id);
    await call('POST', '/api/character', { cookie: bartek, body: { name: 'Bartek', classId: 'mage', appearance: 'male' } });
    const shop = (await call('GET', '/api/payments', { cookie: bartek })).data;
    assert.deepEqual([shop.purchases, shop.spent], [[], 0]);
    assert.equal((await call('POST', '/api/payments/withdraw', { cookie: bartek, body: { orderId: ordered.data.orderId } })).data.error.code, 'not_withdrawable');
    assert.equal((await purchase(ordered.data.orderId)).user_id, -old.user_id);
    // The author sees it waiting: paid, its character gone.
    const author = await authorCookie();
    assert.ok((await call('GET', '/api/author/payments', { cookie: author })).data.waiting.some((one) => one.id === ordered.data.orderId));
  });

  test('only the author sees the record of the sales', async () => {
    const { data } = await order();
    await paid(data.orderId);
    assert.equal((await call('GET', '/api/author/payments', { cookie })).status, 404);
    const { cookie: author } = await signUp('szef');
    await (await db()).prepare("UPDATE users SET google_sub = 'szef' WHERE login = 'szef'").run();
    const record = (await call('GET', '/api/author/payments', { cookie: author })).data;
    assert.equal(record.days.length, 1);
    assert.equal(record.days[0].sales, 1);
    assert.equal(record.days[0].gross, 609);
    assert.equal(record.purchases[0].status, 'paid');
    assert.equal(record.quarter.paid, 609);
    assert.equal(record.quarter.waiting, 0);
    assert.equal(record.quarter.limit, null);
    // What the author counts his revenue by: this quarter and the one before, month by
    // month and by the way of paying; what went back is no revenue, nor a tester's.
    const [now, before] = record.sales;
    const { provider } = await purchase(data.orderId);
    assert.deepEqual([now.count, now.sum, now.by, now.months.length, now.months[0].sum], [1, 609, { [provider]: 609 }, 1, 609]);
    assert.deepEqual([before.count, before.sum, before.months, before.endsAt], [0, 0, [], now.startsAt]);
    const add = async (id, price, status, at, back = null, sandbox = 0) =>
      (await db())
        .prepare("INSERT INTO purchases (public_id, user_id, character_id, pack_id, points, price, currency, provider, status, consents, created_at, paid_at, refund_amount, sandbox) VALUES (?, 999, 999, 'ps-500', 500, ?, 'PLN', 'google-play', ?, '{}', ?, ?, ?, ?)")
        .bind(id, price, status, at, at, back, sandbox)
        .run();
    const HOUR_BEFORE = before.endsAt - HOUR;
    await add('dawniej', 1199, 'paid', HOUR_BEFORE);
    await add('czesc', 4999, 'refunded', HOUR_BEFORE, 4000);
    await add('calosc', 1199, 'refunded', HOUR_BEFORE);
    await add('bank', 1199, 'charged_back', HOUR_BEFORE);
    await add('proba', 1199, 'paid', HOUR_BEFORE, null, 1);
    await add('wczesniej', 1199, 'paid', before.startsAt - 1);
    const { sales, salesWhole } = (await call('GET', '/api/author/payments', { cookie: author })).data;
    const old = sales[1];
    assert.deepEqual([old.count, old.sum, old.by, old.months.map((one) => [one.count, one.sum])], [2, 2198, { 'google-play': 2198 }, [[2, 2198]]]);
    // And everything since the first sale: the quarter before those two as well, and all of them together.
    assert.deepEqual([record.sales.length, record.salesWhole.count, record.salesWhole.sum], [2, 1, 609]);
    assert.deepEqual([sales.length, sales[2].count, sales[2].sum, sales[2].endsAt], [3, 1, 1199, before.startsAt]);
    assert.deepEqual([salesWhole.count, salesWhole.sum, salesWhole.since], [4, 609 + 2198 + 1199, before.startsAt - 1]);
    assert.equal(salesWhole.sum, sales.reduce((sum, one) => sum + one.sum, 0));
  });
});
