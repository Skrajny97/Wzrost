// Stripe, the way of paying on the game's page in a browser (1589 B;
// src/server/payment-providers.js, payments.js): an order paid "via web" gets
// a Checkout Session of its pack, and only Stripe's signed event of it paid
// credits it, once; news with a wrong signature or an old time is refused;
// a purchase given back within the days is refunded through Stripe, done at
// once or by its later event; a refund in Stripe's panel takes the points
// back, a part of one does not, and a dispute stops the account; an order
// given up closes its Stripe page too; the way back from Stripe's page; and
// Stripe's test keys or PAYMENTS_WEB_FOR "authors" keep it for the author's
// accounts. Stripe is a local server here, at the address the tests give
// the Worker. The keys are put together at run time, so no text in the code
// looks like a real one.

import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';
import { after, beforeEach, describe, test } from 'node:test';

import { stripeGateway } from '../src/server/payment-providers.js';
import { useServer } from './helpers/server.js';

const KEY = ['sk', 'live', 'insight'].join('_');
const TEST_KEY = ['sk', 'test', 'insight'].join('_');
const WEBHOOK = ['whsec', 'insight'].join('_');

// Stripe, played by a local server: the sessions it made, the refunds and
// the sessions closed, kept for the tests to look at. A session asked again
// with the same idempotency key is the same one. `refundStatus`: what its
// refunds answer.
const stripe = { sessions: [], refunds: [], expired: [], refundStatus: 'succeeded', port: 0 };
const byKey = new Map();
const mock = createServer((request, response) => {
  let body = '';
  request.on('data', (chunk) => {
    body += chunk;
  });
  request.on('end', () => {
    const send = (status, value) => {
      response.writeHead(status, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify(value));
    };
    if (![`Bearer ${KEY}`, `Bearer ${TEST_KEY}`].includes(request.headers.authorization)) return send(401, { error: { message: 'Invalid API Key provided' } });
    const form = Object.fromEntries(new URLSearchParams(body));
    const asked = { headers: request.headers, form };
    const path = new URL(request.url, 'http://local').pathname;
    if (request.method === 'POST' && path === '/v1/checkout/sessions') {
      const key = request.headers['idempotency-key'];
      if (key && byKey.has(key)) return send(200, byKey.get(key));
      const id = `cs_test_${stripe.sessions.length + 1}`;
      const session = { id, object: 'checkout.session', url: `https://checkout.stripe.com/c/pay/${id}`, status: 'open' };
      stripe.sessions.push({ ...asked, id });
      if (key) byKey.set(key, session);
      return send(200, session);
    }
    const expire = /^\/v1\/checkout\/sessions\/([^/]+)\/expire$/.exec(path);
    if (request.method === 'POST' && expire) {
      stripe.expired.push(expire[1]);
      return send(200, { id: expire[1], status: 'expired' });
    }
    if (request.method === 'POST' && path === '/v1/refunds') {
      stripe.refunds.push(asked);
      return send(200, { id: `re_${stripe.refunds.length}`, object: 'refund', status: stripe.refundStatus });
    }
    return send(404, { error: { message: 'Unrecognized request URL' } });
  });
});
await new Promise((resolve) => mock.listen(0, '127.0.0.1', resolve));
stripe.port = mock.address().port;
after(() => mock.close());

// An event as Stripe sends it, and its Stripe-Signature header.
let events = 0;
const event = (type, object) => ({ id: `evt_${(events += 1)}`, object: 'event', type, livemode: true, data: { object } });
const completed = (orderId, more = {}) =>
  event('checkout.session.completed', {
    id: `cs_${orderId}`,
    object: 'checkout.session',
    client_reference_id: orderId,
    metadata: { order_id: orderId },
    payment_status: 'paid',
    amount_total: 609,
    currency: 'pln',
    payment_intent: `pi_${orderId}`,
    ...more,
  });
const refunded = (payment, more = {}) => event('charge.refunded', { id: 'ch_1', object: 'charge', payment_intent: payment, amount: 609, amount_refunded: 609, refunded: true, currency: 'pln', metadata: {}, ...more });
const disputed = (payment) => event('charge.dispute.created', { id: 'dp_1', object: 'dispute', payment_intent: payment, charge: 'ch_1', amount: 609, currency: 'pln', metadata: {} });
const expiredSession = (orderId) => event('checkout.session.expired', { id: `cs_${orderId}`, object: 'checkout.session', metadata: { order_id: orderId }, payment_status: 'unpaid', amount_total: 609, currency: 'pln', payment_intent: null });
const signature = (body, secret = WEBHOOK, time = Math.floor(Date.now() / 1000)) => `t=${time},v1=${createHmac('sha256', secret).update(`${time}.${body}`).digest('hex')}`;

describe("Stripe's gateway", () => {
  const env = { STRIPE_SECRET_KEY: KEY, STRIPE_WEBHOOK_SECRET: WEBHOOK };
  const news = (value, header) => {
    const body = JSON.stringify(value);
    return new Request('https://insightrpg.com/api/payments/notify/stripe', { method: 'POST', body, headers: { 'Stripe-Signature': header ?? signature(body) } });
  };

  test('is ready only with both keys, and its test keys are a sandbox', () => {
    assert.equal(stripeGateway.ready(env), true);
    assert.equal(stripeGateway.ready({ STRIPE_SECRET_KEY: KEY }), false);
    assert.equal(stripeGateway.ready({ STRIPE_WEBHOOK_SECRET: WEBHOOK }), false);
    assert.equal(stripeGateway.sandbox(env), false);
    assert.equal(stripeGateway.sandbox({ ...env, STRIPE_SECRET_KEY: TEST_KEY }), true);
  });

  test("reads a signed event; any of the header's v1 signatures may be the right one", async () => {
    const value = completed('o-1');
    const body = JSON.stringify(value);
    const time = Math.floor(Date.now() / 1000);
    const good = signature(body, WEBHOOK, time).split(',v1=')[1];
    const header = `t=${time},v1=${'0'.repeat(64)},v1=${good},v0=${'1'.repeat(64)}`;
    assert.deepEqual(await stripeGateway.verify(news(value, header), env, Date.now()), { orderId: 'o-1', ref: 'pi_o-1', status: 'paid', amount: 609, currency: 'PLN' });
    // Another kind of event, or a session not paid yet, changes nothing.
    assert.equal(await stripeGateway.verify(news(event('customer.created', { id: 'cus_1' })), env, Date.now()), null);
    assert.equal(await stripeGateway.verify(news(completed('o-1', { payment_status: 'unpaid' })), env, Date.now()), null);
  });

  test('refuses an event with another signature or out of its five minutes', async () => {
    const value = completed('o-2');
    const body = JSON.stringify(value);
    await assert.rejects(stripeGateway.verify(news(value, signature(body, 'whsec_inny')), env, Date.now()), { status: 401 });
    await assert.rejects(stripeGateway.verify(news(value), env, Date.now() + 6 * 60 * 1000), { status: 401 });
    await assert.rejects(stripeGateway.verify(news(value, 'v1=abc'), env, Date.now()), { status: 401 });
  });
});

describe('payments on the game\'s page, through Stripe', () => {
  const { server, call, db, signUp } = useServer({
    PAYMENTS_WEB: 'stripe',
    STRIPE_SECRET_KEY: KEY,
    STRIPE_WEBHOOK_SECRET: WEBHOOK,
    STRIPE_API: `http://127.0.0.1:${stripe.port}/v1`,
  });
  let cookie;

  beforeEach(async () => {
    ({ cookie } = await signUp('kupiec'));
    await call('POST', '/api/character', { cookie, body: { name: 'Kupiec', classId: 'warrior', appearance: 'male' } });
    await (await db()).prepare("UPDATE characters SET system_points = 100 WHERE name = 'Kupiec'").run();
    stripe.refundStatus = 'succeeded';
  });

  const order = (body = {}) => call('POST', '/api/payments/order', { cookie, body: { packId: 'ps-250', terms: true, adult: true, via: 'web', ...body } });
  const points = async () => (await db()).prepare("SELECT system_points, system_points_paid FROM characters WHERE name = 'Kupiec'").first();
  const purchase = async (id) => (await db()).prepare('SELECT * FROM purchases WHERE public_id = ?').bind(id).first();
  async function notify(value, { secret, time } = {}) {
    const body = JSON.stringify(value);
    const response = await server.fetch('/api/payments/notify/stripe', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Stripe-Signature': signature(body, secret, time) }, body });
    return response.status;
  }

  test("an order gets Stripe's page of its pack; only its paid event credits it, once", async () => {
    const shop = (await call('GET', '/api/payments', { cookie })).data;
    assert.equal(shop.provider, null);
    assert.equal(shop.web, 'stripe');
    // The main way is off here: an order without `via` has nowhere to go.
    assert.equal((await order({ via: undefined })).status, 404);
    const { status, data } = await order();
    assert.equal(status, 201);
    assert.match(data.url, /^https:\/\/checkout\.stripe\.com\//);
    const made = stripe.sessions.at(-1);
    assert.equal(made.headers['idempotency-key'], `checkout-${data.orderId}`);
    assert.equal(made.form.mode, 'payment');
    assert.equal(made.form['line_items[0][price_data][unit_amount]'], '609');
    assert.equal(made.form['line_items[0][price_data][currency]'], 'pln');
    assert.equal(made.form['line_items[0][price_data][product_data][name]'], 'Insight – Punkty Systemu: 250');
    assert.equal(made.form['metadata[order_id]'], data.orderId);
    assert.equal(made.form['payment_intent_data[metadata][order_id]'], data.orderId);
    assert.match(made.form.success_url, /\/api\/payments\/return$/);
    assert.match(made.form.cancel_url, /\/api\/payments\/return\?przerwana=1$/);
    assert.equal(made.form.locale, 'pl');
    // The author sells, not Stripe (Managed Payments off).
    assert.equal(made.form['managed_payments[enabled]'], 'false');
    // The address for the receipt the player gives on Stripe's page.
    assert.equal(made.form.customer_email, undefined);
    const row = await purchase(data.orderId);
    assert.equal(row.provider, 'stripe');
    assert.equal(row.status, 'pending');
    assert.equal(row.provider_ref, made.id);
    assert.equal(row.sandbox, 0);
    // A payment whose money comes later: nothing yet.
    assert.equal(await notify(completed(data.orderId, { payment_status: 'unpaid' })), 200);
    assert.deepEqual(await points(), { system_points: 100, system_points_paid: 0 });
    // Paid: the pack's points, as bought ones, once.
    assert.equal(await notify(completed(data.orderId)), 200);
    assert.equal(await notify(event('checkout.session.async_payment_succeeded', completed(data.orderId).data.object)), 200);
    assert.deepEqual(await points(), { system_points: 350, system_points_paid: 250 });
    const paid = await purchase(data.orderId);
    assert.equal(paid.status, 'paid');
    assert.equal(paid.provider_ref, `pi_${data.orderId}`);
    const listed = (await call('GET', '/api/payments', { cookie })).data.purchases[0];
    assert.equal(listed.provider, 'stripe');
  });

  test('news with another signature, an old time or another amount credits nothing', async () => {
    const { data } = await order();
    assert.equal(await notify(completed(data.orderId), { secret: 'whsec_inny' }), 401);
    assert.equal(await notify(completed(data.orderId), { time: Math.floor(Date.now() / 1000) - 600 }), 401);
    assert.equal(await notify(completed(data.orderId, { amount_total: 1 })), 200);
    assert.equal(await notify(completed('nieznane')), 200);
    assert.equal((await purchase(data.orderId)).status, 'pending');
    assert.deepEqual(await points(), { system_points: 100, system_points_paid: 0 });
  });

  test('a purchase given back: the points go at once, the money through a refund done now or by its event', async () => {
    const first = (await order()).data;
    await notify(completed(first.orderId));
    const back = await call('POST', '/api/payments/withdraw', { cookie, body: { orderId: first.orderId } });
    assert.equal(back.status, 200);
    assert.equal(back.data.purchase.status, 'refunded');
    assert.equal(stripe.refunds.at(-1).form.payment_intent, `pi_${first.orderId}`);
    assert.equal(stripe.refunds.at(-1).headers['idempotency-key'], `refund-${first.orderId}`);
    assert.deepEqual(await points(), { system_points: 100, system_points_paid: 0 });
    // Stripe does it a little later: the purchase waits for its event, which
    // names the payment alone.
    stripe.refundStatus = 'pending';
    const second = (await order()).data;
    await notify(completed(second.orderId));
    assert.equal((await call('POST', '/api/payments/withdraw', { cookie, body: { orderId: second.orderId } })).data.purchase.status, 'refunding');
    assert.equal((await purchase(second.orderId)).refund_state, 'asked');
    assert.equal(await notify(refunded(`pi_${second.orderId}`)), 200);
    assert.equal((await purchase(second.orderId)).status, 'refunded');
    assert.deepEqual(await points(), { system_points: 100, system_points_paid: 0 });
  });

  test("a refund in Stripe's panel takes the points back, a part of one does not, a dispute stops the account", async () => {
    const first = (await order()).data;
    await notify(completed(first.orderId));
    assert.equal(await notify(refunded(`pi_${first.orderId}`)), 200);
    assert.equal((await purchase(first.orderId)).status, 'refunded');
    assert.deepEqual(await points(), { system_points: 100, system_points_paid: 0 });
    const second = (await order()).data;
    await notify(completed(second.orderId));
    assert.equal(await notify(refunded(`pi_${second.orderId}`, { refunded: false, amount_refunded: 100 })), 200);
    assert.equal((await purchase(second.orderId)).status, 'paid');
    assert.equal(await notify(disputed(`pi_${second.orderId}`)), 200);
    assert.equal((await purchase(second.orderId)).status, 'charged_back');
    assert.deepEqual(await points(), { system_points: 100, system_points_paid: 0 });
    assert.equal((await call('GET', '/api/payments', { cookie })).data.blocked, true);
  });

  test('an order given up closes its Stripe page; one Stripe closed unpaid closes too; the way back', async () => {
    const { data } = await order();
    assert.equal((await call('POST', '/api/payments/cancel', { cookie, body: { orderId: data.orderId } })).status, 200);
    assert.equal((await purchase(data.orderId)).status, 'expired');
    assert.equal(stripe.expired.at(-1), stripe.sessions.at(-1).id);
    // Paid after all: credited.
    assert.equal(await notify(completed(data.orderId)), 200);
    assert.equal((await purchase(data.orderId)).status, 'paid');
    const other = (await order()).data;
    assert.equal(await notify(expiredSession(other.orderId)), 200);
    assert.equal((await purchase(other.orderId)).status, 'expired');
    const left = await (await server.fetch('/api/payments/return?przerwana=1')).text();
    assert.match(left, /url=\/\?platnosc=przerwana#\/sklep\/punkty"/);
    const back = await (await server.fetch('/api/payments/return')).text();
    assert.match(back, /url=\/#\/sklep\/punkty"/);
  });
});

describe("Stripe's test keys, and Stripe only for the author first", () => {
  const { call, db, signUp } = useServer({
    PAYMENTS_WEB: 'stripe',
    STRIPE_SECRET_KEY: TEST_KEY,
    STRIPE_WEBHOOK_SECRET: WEBHOOK,
    STRIPE_API: `http://127.0.0.1:${stripe.port}/v1`,
    AUTHOR_LOGINS: 'szef',
  });

  test("a player does not see them; the author's purchases are a tester's", async () => {
    const { cookie } = await signUp('kupiec');
    await call('POST', '/api/character', { cookie, body: { name: 'Kupiec', classId: 'warrior', appearance: 'male' } });
    assert.equal((await call('GET', '/api/payments', { cookie })).status, 404);
    assert.equal((await call('POST', '/api/payments/order', { cookie, body: { packId: 'ps-250', terms: true, adult: true, via: 'web' } })).status, 404);
    const { cookie: author } = await signUp('szef');
    await (await db()).prepare("UPDATE users SET google_sub = 'szef' WHERE login = 'szef'").run();
    await call('POST', '/api/character', { cookie: author, body: { name: 'Szef', classId: 'mage', appearance: 'female' } });
    assert.equal((await call('GET', '/api/payments', { cookie: author })).data.web, 'stripe');
    const { status, data } = await call('POST', '/api/payments/order', { cookie: author, body: { packId: 'ps-250', terms: true, adult: true, via: 'web' } });
    assert.equal(status, 201);
    assert.equal((await (await db()).prepare('SELECT sandbox FROM purchases WHERE public_id = ?').bind(data.orderId).first()).sandbox, 1);
  });
});
