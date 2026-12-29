// „Autorski Wgląd” paid for on the game's page, through Stripe (src/server/
// insight-pass.js, payments.js, payment-providers.js): what the order asks of
// Stripe, that only Stripe's word brings the pass, once, whatever the news and
// its order; the points of each day and how they wait; the renewals, one late
// and one that never came through; the end of the renewals with one tap, also
// while Stripe does not answer; a payment given back for the days left; a
// refund and a dispute in the bank; the quarter's room, now and a week ahead;
// an account deleted; the author's days for a player, and the switches. Stripe
// is a local server here (helpers/fake-stripe.js), and the clock the tests'.

import assert from 'node:assert/strict';
import { after, beforeEach, describe, test } from 'node:test';

import insight from '../data/insight.json' with { type: 'json' };
import payments from '../data/payments.json' with { type: 'json' };
import { readFeatures } from '../src/server/features.js';
import { getPass, passTaken, wearPassThing, withdrawPass } from '../src/server/insight-pass.js';
import { KEY, WEBHOOK, fakeStripe } from './helpers/fake-stripe.js';
import { useServer } from './helpers/server.js';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const MONTH = 30 * DAY;
// 26 December 2026, 18:30 Polish time.
const T0 = Date.UTC(2026, 11, 26, 17, 30);
// It grows with the minimum wage (1.01.2027), and only the data says it.
const LIMIT = payments.quarterLimit;

const stripe = await fakeStripe();
after(() => stripe.close());
const FLAGS = { INSIGHT: 'on', PAYMENTS_WEB: 'stripe', STRIPE_SECRET_KEY: KEY, STRIPE_WEBHOOK_SECRET: WEBHOOK, STRIPE_API: stripe.url, TEST_CLOCK: 'on' };

// What the tests do with a server: a buyer (made long before T0, signed in for
// good), his requests at a moment, Stripe's news and the cron.
function player({ server, call, db, signUp }) {
  const settled = async () => {
    const base = await db();
    await base.batch([base.prepare('UPDATE users SET created_at = 1'), base.prepare('UPDATE characters SET created_at = 1'), base.prepare('UPDATE sessions SET expires_at = 9000000000000')]);
  };
  const tools = {
    async buyer(login = 'kupiec', name = 'Kupiec') {
      const { cookie } = await signUp(login);
      await call('POST', '/api/character', { cookie, body: { name, classId: 'warrior', appearance: 'male' } });
      await settled();
      return cookie;
    },
    settled,
    get: async (cookie, now) => (await call('GET', '/api/insight/pass', { cookie, now })).data.pass,
    post: (cookie, now, path, body = {}) => call('POST', `/api/insight/${path}`, { cookie, now, body }),
    order: (cookie, now, more = {}) => call('POST', '/api/insight/order', { cookie, now, body: { way: 'monthly', via: 'web', terms: true, adult: true, now: true, ...more } }),
    async notify(event, now) {
      const body = JSON.stringify(event);
      const response = await server.fetch('/api/payments/notify/stripe', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Test-Now': String(now), 'Stripe-Signature': stripe.signature(body, WEBHOOK, Math.floor(now / 1000)) }, body });
      return response.status;
    },
    cron: (now) => server.getWorker().scheduled({ cron: '* * * * *', scheduledTime: new Date(now) }),
    rows: async (sql, ...binds) => (await (await db()).prepare(sql).bind(...binds).all()).results,
    // The pass bought at `now` and paid at once, Stripe's news of it taken.
    async buy(cookie, now, more = {}) {
      const { data } = await tools.order(cookie, now, more);
      const session = stripe.pay(data.orderId, now + 60000);
      assert.equal(await tools.notify(stripe.event('checkout.session.completed', session), now + 61000), 200);
      return { orderId: data.orderId, session, subscription: stripe.subscriptions.get(session.subscription) };
    },
    points: async (name = 'Kupiec') => (await tools.rows('SELECT system_points, system_points_paid FROM characters WHERE name = ?', name))[0],
  };
  return tools;
}
const ledger = 'SELECT public_id, pack_id, points, price, status, refund_state, refund_amount, provider_ref, paid_at, sandbox FROM purchases ORDER BY id';
const minuteOf = (now, minute) => Math.floor(now / HOUR) * HOUR + HOUR + minute * 60000;

beforeEach(() => Object.assign(stripe, { down: false, refundStatus: 'succeeded' }));

describe('„Autorski Wgląd” renewed every 30 days', () => {
  const setup = useServer(FLAGS);
  const { buyer, get, post, order, notify, cron, rows, buy, points } = player(setup);
  const { call } = setup;
  let cookie;
  beforeEach(async () => {
    cookie = await buyer();
  });

  test("the page before the purchase, and what the order asks of Stripe: the author's price every 30 days, with the duty to pay on the button", async () => {
    const page = await get(cookie, T0);
    assert.deepEqual([page.state, page.price, page.days, page.pointsPerDay, page.until, page.renewal, page.withdrawal], ['new', 4999, 30, 80, null, null, null]);
    assert.deepEqual(page.pay, { web: { provider: 'stripe', ways: ['monthly', 'once'] }, app: null });
    assert.deepEqual(page.blocks, { monthly: null, once: null });
    for (const [body, status, code] of [
      [{ terms: false }, 400, 'terms_required'],
      [{ adult: false }, 403, 'adult_required'],
      [{ now: undefined }, 400, 'start_required'],
      [{ way: 'yearly' }, 400, 'invalid_pack'],
    ]) {
      const refused = await order(cookie, T0, body);
      assert.deepEqual([refused.status, refused.data.error.code], [status, code]);
    }
    assert.equal((await order(cookie, T0, { via: undefined })).status, 404, 'no main way here');
    const { status, data } = await order(cookie, T0);
    assert.equal(status, 201);
    assert.match(data.url, /^https:\/\/checkout\.stripe\.com\//);
    const { form } = [...stripe.sessions.values()].at(-1);
    assert.equal(form.mode, 'subscription');
    assert.equal(form['line_items[0][price_data][unit_amount]'], '4999');
    assert.equal(form['line_items[0][price_data][currency]'], 'pln');
    assert.equal(form['line_items[0][price_data][recurring][interval]'], 'day');
    assert.equal(form['line_items[0][price_data][recurring][interval_count]'], '30');
    assert.equal(form['line_items[0][price_data][product_data][name]'], 'Insight – Autorski Wgląd, co 30 dni');
    assert.equal(form['subscription_data[metadata][order_id]'], data.orderId);
    assert.equal(form['payment_intent_data[metadata][order_id]'], undefined, 'not for a subscription');
    assert.equal(form.submit_type, undefined, 'Stripe takes none on a subscription');
    assert.equal(form['custom_text[submit][message]'], 'Zamawiasz z obowiązkiem zapłaty. Płacisz teraz i co 30 dni, dopóki nie zrezygnujesz w grze.');
    assert.equal(form['managed_payments[enabled]'], 'false');
    assert.match(form.success_url, /\/api\/payments\/return\?strona=wglad$/);
    assert.match(form.cancel_url, /\/api\/payments\/return\?przerwana=1&strona=wglad$/);
    // The consents are kept with the order, with the version of its own terms.
    const [{ consents }] = await rows('SELECT consents FROM purchases');
    assert.deepEqual(JSON.parse(consents), { terms: '2026-12-26', adult: true, start: true, at: T0 });
    // It waits, on its own page alone; nothing works until Stripe says so.
    const waiting = await get(cookie, T0 + 1000);
    assert.deepEqual([waiting.state, waiting.waiting.orderId], ['new', data.orderId]);
    assert.deepEqual((await call('GET', '/api/payments', { cookie, now: T0 })).data.purchases, []);
    // The way back to that page, paid or not.
    const back = await setup.server.fetch('/api/payments/return?przerwana=1&strona=wglad');
    assert.match(await back.text(), /url=\/\?platnosc=przerwana#\/sklep\/wglad"/);
    assert.match(await (await setup.server.fetch('/api/payments/return?strona=wglad')).text(), /url=\/#\/sklep\/wglad"/);
    assert.match(await (await setup.server.fetch('/api/payments/return?strona=//zla.pl')).text(), /url=\/#\/sklep\/punkty"/);
  });

  test("Stripe's word brings the pass, once, whatever news comes first and how often", async () => {
    const { data } = await order(cookie, T0);
    const session = stripe.pay(data.orderId, T0 + 60000);
    const subscription = stripe.subscriptions.get(session.subscription);
    const [invoice] = stripe.invoices.slice(-1);
    // The invoice's news before the session's, all at once, and again; one of them thin.
    const news = [stripe.event('invoice.paid', invoice), stripe.event('checkout.session.completed', session), stripe.event('customer.subscription.updated', subscription), stripe.thin('invoice.paid', 'invoice', invoice.id), stripe.thin('customer.subscription.updated', 'subscription', subscription.id)];
    // A thin one's object is read from Stripe first: only the subscription here.
    assert.deepEqual(await Promise.all(news.filter((one) => one.type !== 'v1.invoice.paid').map((one) => notify(one, T0 + 61000))), [200, 200, 200, 200]);
    assert.equal(await notify(news[1], T0 + 62000), 200);
    const page = await get(cookie, T0 + 2 * HOUR);
    assert.equal(page.state, 'active');
    assert.equal(page.until, T0 + 60000 + MONTH);
    assert.deepEqual([page.renewal.status, page.renewal.nextAt, page.renewal.price, page.renewal.stop, page.renewal.provider], ['active', T0 + 60000 + MONTH, 4999, null, 'stripe']);
    assert.deepEqual(page.points, { today: 80, earlier: 0, total: 80, tomorrow: true });
    assert.equal(page.waiting, null);
    assert.deepEqual(await rows(ledger), [{ public_id: data.orderId, pack_id: 'insight-monthly', points: 0, price: 4999, status: 'paid', refund_state: null, refund_amount: null, provider_ref: stripe.intentOf(invoice), paid_at: T0 + 60000, sandbox: 0 }]);
    assert.equal((await rows('SELECT id FROM insight_passes')).length, 1);
    // The ledger's list on the page of the points has it by its own name.
    const shop = (await call('GET', '/api/payments', { cookie, now: T0 + HOUR })).data;
    assert.deepEqual([shop.purchases[0].packId, shop.purchases[0].name, shop.purchases[0].price, shop.spent], ['insight-monthly', 'Autorski Wgląd, 30 dni', 4999, 4999]);
    // It gave no Punkty Systemu by itself, and no second one is sold while it works.
    assert.deepEqual(await points(), { system_points: 0, system_points_paid: 0 });
    assert.deepEqual([(await order(cookie, T0 + HOUR)).data.error.code, (await order(cookie, T0 + HOUR, { way: 'once' })).data.error.code], ['insight_active', 'insight_active']);
    // Another subscription of Stripe's, not the game's, changes nothing.
    assert.equal(await notify(stripe.event('customer.subscription.updated', { id: 'sub_obca', object: 'subscription' }), T0 + HOUR), 200);
  });

  test('news lost: the page itself asks Stripe about the order, and so does the cron', async () => {
    const first = (await order(cookie, T0)).data;
    stripe.pay(first.orderId, T0 + 60000);
    assert.equal((await get(cookie, T0 + 90000)).state, 'active');
    const other = await buyer('druga', 'Druga');
    const second = (await order(other, T0)).data;
    stripe.pay(second.orderId, T0 + 60000);
    await cron(minuteOf(T0, 5));
    assert.equal((await rows("SELECT status FROM purchases WHERE public_id = ?", second.orderId))[0].status, 'paid');
  });

  test('80 a day that wait to be claimed, once, by the character in play; also after the end', async () => {
    await (await setup.db()).prepare('UPDATE characters SET system_points = 300, system_points_paid = 250').run();
    const { session } = await buy(cookie, T0);
    assert.equal(session.mode, 'subscription');
    // Two taps at once, and one more.
    const taps = await Promise.all([post(cookie, T0 + HOUR, 'claim'), post(cookie, T0 + HOUR, 'claim')]);
    assert.deepEqual(taps.map(({ status }) => status).sort(), [200, 409]);
    const claimed = taps.find(({ status }) => status === 200).data;
    assert.deepEqual([claimed.claimed, claimed.character.systemPoints, claimed.pass.points], [80, 380, { today: 0, earlier: 0, total: 0, tomorrow: true }]);
    assert.equal((await post(cookie, T0 + 2 * HOUR, 'claim')).data.error.code, 'nothing_to_claim');
    // As points won in the game: a pack given back still counts only its own.
    assert.deepEqual(await points(), { system_points: 380, system_points_paid: 250 });
    // Three days later, the days not played and today's.
    assert.equal((await post(cookie, T0 + 3 * DAY, 'claim')).data.claimed, 240);
    // He stops, and long after its end the rest of the days paid for waits.
    await post(cookie, T0 + 4 * DAY, 'stop');
    assert.equal(stripe.renew(session.subscription), null);
    await cron(T0 + MONTH + HOUR);
    const page = await get(cookie, T0 + 90 * DAY);
    assert.deepEqual([page.state, page.points.total], ['ended', 2400 - 80 - 240]);
    const door = async (now) => (await call('GET', '/api/insight/door', { cookie, now })).data.door;
    assert.deepEqual([await door(T0 + 5 * DAY), await door(T0 + 90 * DAY)], [{ until: T0 + 60000 + MONTH, points: true }, { until: null, points: true }]);
    assert.equal((await post(cookie, T0 + 90 * DAY, 'claim')).data.claimed, 2080);
    assert.deepEqual(await points(), { system_points: 300 + 2400, system_points_paid: 250 });
    assert.deepEqual(await rows('SELECT points FROM insight_claims'), [{ points: 2400 }]);
  });

  test('renewed: a purchase of its own with each payment, and its 30 days go on where the ones before ended', async () => {
    const { subscription } = await buy(cookie, T0);
    const end = T0 + 60000 + MONTH;
    const invoice = stripe.renew(subscription.id, { after: HOUR });
    // It works also in the hour before Stripe takes the payment.
    assert.equal((await get(cookie, end + 30 * 60000)).state, 'active');
    for (const type of ['invoice.paid', 'customer.subscription.updated']) assert.equal(await notify(stripe.event(type, type === 'invoice.paid' ? invoice : subscription), end + HOUR + 1000), 200);
    assert.equal(await notify(stripe.thin('invoice.paid', 'invoice', invoice.id), end + HOUR + 2000), 502, 'read from Stripe first: not there');
    const page = await get(cookie, end + 2 * HOUR);
    assert.deepEqual([page.state, page.until, page.renewal.nextAt], ['active', end + MONTH, end + MONTH]);
    const purchases = await rows(ledger);
    assert.deepEqual(
      purchases.map(({ pack_id: pack, price, status, paid_at: paid }) => [pack, price, status, paid]),
      [
        ['insight-monthly', 4999, 'paid', T0 + 60000],
        ['insight-monthly', 4999, 'paid', end + HOUR],
      ],
    );
    assert.equal(page.points.total, 31 * 80);
    // A renewal nobody told of is found by the cron, a little after it was due.
    stripe.renew(subscription.id);
    await cron(end + MONTH + 5 * 60000);
    assert.equal((await rows(ledger)).length, 3);
    assert.equal((await get(cookie, end + MONTH + HOUR)).until, end + 2 * MONTH);
    assert.equal((await post(cookie, end + 3 * MONTH, 'claim')).data.claimed, 3 * 2400);
  });

  test('a payment that does not pass: it works while Stripe tries, gives no days, and ends when Stripe gives up', async () => {
    const { subscription } = await buy(cookie, T0);
    const end = T0 + 60000 + MONTH;
    await post(cookie, end - HOUR, 'claim');
    const invoice = stripe.renew(subscription.id, { paid: false });
    assert.equal(await notify(stripe.event('invoice.payment_failed', invoice), end + HOUR), 200);
    const late = await get(cookie, end + 2 * DAY);
    assert.deepEqual([late.state, late.renewal.status, late.renewal.payUrl, late.until, late.worksUntil, late.points.total], ['active', 'late', invoice.hosted_invoice_url, end, end + 7 * DAY, 0]);
    // Paid on the third day: the days begin where they should have.
    stripe.payInvoice(invoice, end + 3 * DAY);
    assert.equal(await notify(stripe.event('invoice.paid', invoice), end + 3 * DAY), 200);
    const paid = await get(cookie, end + 3 * DAY + HOUR);
    assert.deepEqual([paid.renewal.status, paid.renewal.payUrl, paid.until, paid.points.total], ['active', null, end + MONTH, 4 * 80]);
    // The next one never passes: Stripe ends the subscription, and so does the game.
    stripe.renew(subscription.id, { paid: false });
    assert.equal(await notify(stripe.event('customer.subscription.updated', subscription), end + MONTH + HOUR), 200);
    assert.equal((await get(cookie, end + MONTH + 6 * DAY)).state, 'active');
    subscription.status = 'canceled';
    assert.equal(await notify(stripe.event('customer.subscription.deleted', subscription), end + MONTH + 6 * DAY + HOUR), 200);
    const over = await get(cookie, end + MONTH + 6 * DAY + 2 * HOUR);
    assert.deepEqual([over.state, over.renewal, over.until], ['ended', null, end + MONTH]);
    assert.equal((await rows(ledger)).length, 2);
  });

  test('never longer than its days of grace: then the game ends it, so Stripe charges nobody weeks later', async () => {
    const { subscription } = await buy(cookie, T0);
    const end = T0 + 60000 + MONTH;
    const invoice = stripe.renew(subscription.id, { paid: false });
    await notify(stripe.event('invoice.payment_failed', invoice), end + HOUR);
    assert.equal((await get(cookie, end + 6 * DAY)).state, 'active');
    // Stripe would try for longer (or keep it so for ever, as its panel may
    // say). Until the game has ended it there, the page says how to pay.
    stripe.down = true;
    const over = await get(cookie, end + 7 * DAY + 60000);
    assert.deepEqual([over.state, over.renewal.status, over.renewal.payUrl], ['ended', 'late', invoice.hosted_invoice_url]);
    stripe.down = false;
    await cron(end + 7 * DAY + 6 * HOUR);
    assert.equal(subscription.status, 'canceled');
    const page = await get(cookie, end + 7 * DAY + 7 * HOUR);
    assert.deepEqual([page.state, page.renewal, page.blocks], ['ended', null, { monthly: null, once: null }]);
    assert.equal((await order(cookie, end + 7 * DAY + 7 * HOUR)).status, 201);
  });

  test('„Zrezygnuj z odnawiania”: one tap, it works to its end, and until then it may be renewed again', async () => {
    const { subscription } = await buy(cookie, T0);
    const end = T0 + 60000 + MONTH;
    const stopped = (await post(cookie, T0 + DAY, 'stop')).data.pass;
    assert.equal(subscription.cancel_at_period_end, true);
    assert.deepEqual([stopped.state, stopped.until, stopped.renewal.status, stopped.renewal.stop, stopped.renewal.resumable], ['active', end, 'ending', 'player', true]);
    // Again changes nothing.
    assert.equal((await post(cookie, T0 + DAY, 'stop')).status, 200);
    const again = (await post(cookie, T0 + 2 * DAY, 'resume')).data.pass;
    assert.equal(subscription.cancel_at_period_end, false);
    assert.deepEqual([again.renewal.status, again.renewal.stop, again.renewal.nextAt], ['active', null, end]);
    assert.equal((await post(cookie, T0 + 2 * DAY, 'resume')).data.error.code, 'not_resumable');
    await post(cookie, T0 + 3 * DAY, 'stop');
    assert.equal(stripe.renew(subscription.id), null);
    assert.equal(await notify(stripe.event('customer.subscription.deleted', subscription), end + 1000), 200);
    const over = await get(cookie, end + HOUR);
    assert.deepEqual([over.state, over.renewal], ['ended', null]);
    assert.equal((await rows(ledger)).length, 1);
    // Then it can be bought anew.
    assert.equal((await order(cookie, end + HOUR)).status, 201);
  });

  test('the wish to stop holds while Stripe does not answer: asked again, and a payment taken after it goes back whole', async () => {
    const { subscription } = await buy(cookie, T0);
    const end = T0 + 60000 + MONTH;
    stripe.down = true;
    const page = (await post(cookie, end - HOUR, 'stop')).data.pass;
    assert.deepEqual([page.renewal.stop, page.renewal.status], ['player', 'active']);
    // Still down as it renews, and the payment passes.
    await cron(end - 50 * 60000);
    const invoice = stripe.renew(subscription.id);
    stripe.down = false;
    await cron(end + 30 * 60000);
    assert.equal(subscription.status, 'canceled', 'its days are over, so it ends at once');
    const [, second] = await rows(ledger);
    assert.deepEqual([second.provider_ref, second.status, second.refund_state, second.refund_amount], [stripe.intentOf(invoice), 'refunded', 'done', null]);
    assert.deepEqual(stripe.refunds.at(-1).amount, 4999);
    const over = await get(cookie, end + HOUR);
    assert.deepEqual([over.state, over.until, over.points.total], ['ended', end, 2400]);
  });

  test('stopped while its payment is late: Stripe tries no more and it ends at once', async () => {
    const { subscription } = await buy(cookie, T0);
    const end = T0 + 60000 + MONTH;
    const invoice = stripe.renew(subscription.id, { paid: false });
    await notify(stripe.event('invoice.payment_failed', invoice), end + HOUR);
    const page = (await post(cookie, end + DAY, 'stop')).data.pass;
    assert.equal(subscription.status, 'canceled');
    assert.deepEqual([page.state, page.renewal], ['ended', null]);
  });
});

describe('„Autorski Wgląd” once, and given back', () => {
  const setup = useServer(FLAGS);
  const { buyer, get, post, order, notify, cron, rows, buy, points } = player(setup);
  const { call } = setup;
  let cookie;
  beforeEach(async () => {
    cookie = await buyer();
  });

  test('once: one payment, also one whose money comes later (BLIK, Przelewy24), no renewal, and bought again after its end', async () => {
    const { data } = await order(cookie, T0, { way: 'once' });
    const { form } = [...stripe.sessions.values()].at(-1);
    assert.deepEqual([form.mode, form['payment_intent_data[metadata][order_id]'], form['line_items[0][price_data][recurring][interval]']], ['payment', data.orderId, undefined]);
    assert.equal(form['line_items[0][price_data][product_data][name]'], 'Insight – Autorski Wgląd, 30 dni');
    const session = stripe.pay(data.orderId, T0);
    assert.equal(await notify(stripe.event('checkout.session.completed', { ...session, payment_status: 'unpaid' }), T0 + 1000), 200);
    assert.equal((await rows('SELECT id FROM insight_passes')).length, 0);
    // The money comes the next day: its 30 days begin then.
    const paidAt = T0 + 20 * HOUR;
    assert.equal(await notify(stripe.event('checkout.session.async_payment_succeeded', session), paidAt), 200);
    assert.equal(await notify(stripe.event('checkout.session.completed', session), paidAt + 1000), 200);
    const page = await get(cookie, paidAt + HOUR);
    assert.deepEqual([page.state, page.until, page.renewal], ['active', paidAt + MONTH, null]);
    assert.equal((await order(cookie, paidAt + MONTH - HOUR, { way: 'once' })).data.error.code, 'insight_active');
    assert.equal((await get(cookie, paidAt + MONTH)).state, 'ended');
    assert.equal((await order(cookie, paidAt + MONTH + 1000, { way: 'once' })).status, 201);
    assert.equal(stripe.subscriptions.size > 0 && [...stripe.subscriptions.values()].some((one) => one.metadata.order_id === data.orderId), false);
  });

  test('one order at a time: a new one closes the page of the one before, and the two paid after all follow each other', async () => {
    const first = (await order(cookie, T0, { way: 'once' })).data;
    const second = (await order(cookie, T0 + HOUR)).data;
    assert.equal((await rows('SELECT status FROM purchases WHERE public_id = ?', first.orderId))[0].status, 'expired');
    const [closed] = [...stripe.sessions.values()].filter(({ session }) => session.client_reference_id === first.orderId);
    assert.equal(closed.session.status, 'expired');
    // An order given up closes too.
    assert.equal((await call('POST', '/api/payments/cancel', { cookie, now: T0 + HOUR, body: { orderId: second.orderId } })).status, 200);
    assert.equal((await get(cookie, T0 + HOUR)).waiting, null);
    // The bank sends the money of both, against all odds: nothing is lost.
    await notify(stripe.event('checkout.session.async_payment_succeeded', stripe.pay(first.orderId, T0 + 2 * HOUR)), T0 + 2 * HOUR);
    await notify(stripe.event('checkout.session.completed', stripe.pay(second.orderId, T0 + 3 * HOUR)), T0 + 3 * HOUR);
    const page = await get(cookie, T0 + 4 * HOUR);
    assert.deepEqual([page.until, page.renewal.nextAt], [T0 + 2 * HOUR + 2 * MONTH, T0 + 3 * HOUR + MONTH]);
    // Two orders at once: one of them.
    const other = await buyer('druga', 'Druga');
    const both = await Promise.all([order(other, T0), order(other, T0)]);
    assert.equal((await rows("SELECT COUNT(*) AS count FROM purchases WHERE status = 'pending'"))[0].count, 1);
    assert.ok(both.some(({ status }) => status === 201));
  });

  test('given back on the fourth day: four days are paid for, the rest goes back, and the renewals end', async () => {
    const { subscription, session } = await buy(cookie, T0);
    await post(cookie, T0 + HOUR, 'claim');
    const now = T0 + 3 * DAY;
    const { withdrawal } = await get(cookie, now);
    assert.deepEqual([withdrawal.used, withdrawal.back, withdrawal.provider], [4, 4333, 'stripe']);
    // Another day began since the page was drawn: asked again.
    assert.equal((await post(cookie, now, 'withdraw', { used: 3 })).data.error.code, 'withdrawal_changed');
    const { status, data } = await post(cookie, now, 'withdraw', { used: 4 });
    assert.equal(status, 200);
    assert.deepEqual(stripe.refunds.at(-1).amount, 4333);
    assert.equal(subscription.status, 'canceled');
    assert.deepEqual([data.pass.state, data.pass.until, data.pass.renewal, data.pass.withdrawal, data.pass.refund], ['ended', now, null, null, { back: 4333, provider: 'stripe', done: true }]);
    // The points of the four days are the player's: the claimed ones and those that waited.
    assert.equal(data.pass.points.total, 3 * 80);
    assert.equal((await post(cookie, now + DAY, 'claim')).data.claimed, 240);
    assert.equal((await points()).system_points, 320);
    const [row] = await rows(ledger);
    assert.deepEqual([row.status, row.refund_state, row.refund_amount], ['refunded', 'done', 4333]);
    // Stripe's news of the part given back, and of the end, change nothing.
    const [invoice] = stripe.invoices.filter((one) => one.parent.subscription_details.subscription === session.subscription);
    assert.equal(await notify(stripe.event('charge.refunded', { id: 'ch_1', object: 'charge', payment_intent: stripe.intentOf(invoice), amount: 4999, amount_refunded: 4333, refunded: false, currency: 'pln', metadata: {} }), now + 1000), 200);
    assert.equal(await notify(stripe.event('customer.subscription.deleted', subscription), now + 1000), 200);
    assert.deepEqual(await rows(ledger), [row]);
    assert.equal((await post(cookie, now + 1000, 'withdraw', { used: 4 })).data.error.code, 'withdrawal_expired');
    // The game took what it kept: 6,66 zł of the quarter's.
    assert.equal((await rows("SELECT price - refund_amount AS kept FROM purchases"))[0].kept, 666);
    // It may be bought again at once.
    assert.equal((await order(cookie, now + HOUR)).status, 201);
  });

  test('the 14 days end with the fourteenth; a renewal has its own; a slow refund is asked about until it is done, a refused one again', async () => {
    const { subscription } = await buy(cookie, T0);
    // Paid on 26 December: to the end of 9 January, Polish time.
    assert.equal((await get(cookie, Date.UTC(2027, 0, 9, 22, 59))).withdrawal.used, 15);
    assert.equal((await get(cookie, Date.UTC(2027, 0, 9, 23))).withdrawal, null);
    const end = T0 + 60000 + MONTH;
    const invoice = stripe.renew(subscription.id);
    await notify(stripe.event('invoice.paid', invoice), end + 1000);
    const now = end + 2 * DAY;
    stripe.refundStatus = 'pending';
    const { data } = await post(cookie, now, 'withdraw', { used: 3 });
    assert.deepEqual([data.pass.state, data.pass.refund], ['ended', { back: 4500, provider: 'stripe', done: false }]);
    assert.equal(data.pass.points.total, 33 * 80, 'all of the first month, and its three days');
    const refund = stripe.refunds.at(-1);
    assert.deepEqual([refund.payment_intent, refund.amount], [stripe.intentOf(invoice), 4500]);
    const state = async () => (await rows('SELECT status, refund_state FROM purchases ORDER BY id DESC LIMIT 1'))[0];
    assert.deepEqual(await state(), { status: 'refunding', refund_state: 'asked' });
    // The way of paying did not take it: it waits for the author, and is asked for again.
    refund.status = 'failed';
    await cron(minuteOf(now, 7) + HOUR);
    assert.deepEqual(await state(), { status: 'refunding', refund_state: 'refused' });
    refund.status = 'succeeded';
    await cron(minuteOf(now, 7) + 3 * HOUR);
    assert.deepEqual(await state(), { status: 'refunded', refund_state: 'done' });
  });

  test("money given back whole in Stripe's panel takes the pass and its points back; the bank's dispute stops the account too", async () => {
    await (await setup.db()).prepare('UPDATE characters SET system_points = 50').run();
    const { subscription } = await buy(cookie, T0);
    await post(cookie, T0 + 2 * DAY, 'claim');
    // Two of the three days are spent by then.
    await (await setup.db()).prepare('UPDATE characters SET system_points = 130').run();
    const [invoice] = stripe.invoices.slice(-1);
    const charge = { id: 'ch_2', object: 'charge', payment_intent: stripe.intentOf(invoice), amount: 4999, amount_refunded: 4999, refunded: true, currency: 'pln', metadata: {} };
    assert.equal(await notify(stripe.event('charge.refunded', charge), T0 + 3 * DAY), 200);
    assert.equal(await notify(stripe.event('charge.refunded', charge), T0 + 3 * DAY), 200);
    assert.deepEqual(await points(), { system_points: 0, system_points_paid: 0 }, 'never below none');
    assert.deepEqual(await rows('SELECT * FROM insight_claims'), []);
    // Its renewals end at Stripe a minute later.
    assert.equal(subscription.status, 'active');
    await cron(T0 + 3 * DAY + 60000);
    assert.equal(subscription.status, 'canceled');
    assert.equal((await get(cookie, T0 + 3 * DAY + HOUR)).state, 'new', 'as if it had never been');
    const other = await buyer('druga', 'Druga');
    const second = await buy(other, T0);
    const [paid] = stripe.invoices.slice(-1);
    assert.equal(await notify(stripe.event('charge.dispute.created', { id: 'dp_1', object: 'dispute', payment_intent: stripe.intentOf(paid), amount: 4999, currency: 'pln', metadata: {} }), T0 + DAY), 200);
    await cron(T0 + DAY + 60000);
    assert.equal(second.subscription.status, 'canceled');
    assert.deepEqual((await get(other, T0 + DAY + 120000)).blocks.once.code, 'purchases_blocked');
    assert.equal((await order(other, T0 + DAY + 120000, { way: 'once' })).status, 403);
  });

  test('a dispute of a pack stops the renewals of the account too', async () => {
    const { subscription } = await buy(cookie, T0);
    const pack = (await call('POST', '/api/payments/order', { cookie, now: T0 + HOUR, body: { packId: 'ps-250', terms: true, adult: true, via: 'web' } })).data;
    const session = stripe.pay(pack.orderId, T0 + HOUR);
    await notify(stripe.event('checkout.session.completed', session), T0 + HOUR);
    await notify(stripe.event('charge.dispute.created', { id: 'dp_2', object: 'dispute', payment_intent: session.payment_intent, amount: 609, currency: 'pln', metadata: {} }), T0 + DAY);
    await cron(T0 + DAY + 60000);
    assert.equal(subscription.status, 'canceled');
    const page = await get(cookie, T0 + DAY + 120000);
    assert.equal(page.state, 'active', 'the days paid for stay');
  });

  test('the account deleted: Stripe takes nothing more, and what it took after all goes back whole', async () => {
    const { subscription } = await buy(cookie, T0);
    const gone = await call('DELETE', '/api/me', { cookie, now: T0 + DAY, body: { login: 'kupiec' } });
    assert.equal(gone.status, 200);
    assert.deepEqual(await rows('SELECT COUNT(*) AS count FROM insight_members UNION ALL SELECT COUNT(*) FROM insight_passes'), [{ count: 0 }, { count: 0 }]);
    stripe.down = true;
    await cron(T0 + DAY + 60000);
    stripe.down = false;
    const invoice = stripe.renew(subscription.id);
    await cron(T0 + DAY + 20 * 60000);
    assert.equal(subscription.status, 'canceled');
    assert.deepEqual([stripe.refunds.at(-1).payment_intent, stripe.refunds.at(-1).amount], [stripe.intentOf(invoice), 4999]);
    const purchases = await rows('SELECT user_id, status FROM purchases ORDER BY id');
    assert.ok(purchases.every((row) => row.user_id < 0));
    assert.deepEqual(purchases.map((row) => row.status), ['paid', 'refunded']);
    // An order paid only after the account went: back too.
    const other = await buyer('druga', 'Druga');
    const { data } = await order(other, T0, { way: 'once' });
    await call('DELETE', '/api/me', { cookie: other, now: T0 + 1000, body: { login: 'druga' } });
    const session = stripe.pay(data.orderId, T0 + 2000);
    await notify(stripe.event('checkout.session.completed', session), T0 + 2000);
    await cron(minuteOf(T0, 7));
    assert.deepEqual((await rows('SELECT status FROM purchases WHERE public_id = ?', data.orderId))[0].status, 'refunded');
    assert.equal(stripe.refunds.at(-1).payment_intent, session.payment_intent);
  });
});

describe("the month's thing of „Autorski Wgląd”", () => {
  const setup = useServer(FLAGS);
  const { buyer, rows, buy, settled } = player(setup);
  const JANUARY = Date.UTC(2027, 0, 2, 12);
  let cookie;
  let env;

  // No month has its thing yet, so the server's own functions are asked here,
  // on its database, with months of the tests' (of things the game has).
  beforeEach(async () => {
    insight.months.splice(0, Infinity, { month: '2026-12', item: 'frame-rift' }, { month: '2027-01', item: 'aura-rift' });
    env = { ...(await setup.server.getWorker().getEnv()), ...FLAGS };
    readFeatures(env);
    cookie = await buyer();
  });
  after(() => insight.months.splice(0));
  const ask = async (handler, now, body) => {
    const request = new Request('http://local/', { method: body ? 'POST' : 'GET', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, ...(body && { body: JSON.stringify(body) }) });
    return (await handler({ request, env, now, params: {} })).json();
  };
  const wear = (now, id) => ask(wearPassThing, now, { id });
  const things = async (now) => (await ask(getPass, now)).pass.things.map(({ item, owned, worn }) => [item, owned, worn]);
  const owned = async () => Object.fromEntries((await rows('SELECT name, cosmetics FROM characters')).map((row) => [row.name, JSON.parse(row.cosmetics ?? '{}').owned ?? []]));

  test("each month's in its month, worn at once and kept for good, for every character of the account", async () => {
    await buy(cookie, T0);
    assert.deepEqual((await ask(getPass, T0 + HOUR)).pass.monthThing, { item: 'frame-rift', until: Date.UTC(2026, 11, 31, 23) });
    assert.deepEqual((await ask(getPass, JANUARY)).pass.monthThing, { item: 'aura-rift', until: null });
    assert.deepEqual(await things(T0 + HOUR), [['frame-rift', false, false]]);
    // Not January's yet, nor a thing of no month.
    for (const id of ['aura-rift', 'mount-rift', 'nic', undefined]) await assert.rejects(wear(T0 + HOUR, id), { status: 404 });
    const { character } = await wear(T0 + HOUR, 'frame-rift');
    assert.deepEqual([character.cosmetics.frame, character.cosmetics.owned], ['frame-rift', ['frame-rift']]);
    assert.deepEqual(await things(T0 + HOUR), [['frame-rift', true, true]]);
    assert.deepEqual(await things(JANUARY), [['aura-rift', false, false]], "December's is his already");
    // Another of his characters takes both.
    await setup.call('POST', '/api/character', { cookie, body: { name: 'Druga', classId: 'mage', appearance: 'female' } });
    await settled();
    assert.deepEqual(await things(JANUARY), [['frame-rift', false, false], ['aura-rift', false, false]]);
    await wear(JANUARY, 'frame-rift');
    await wear(JANUARY, 'aura-rift');
    assert.deepEqual(await owned(), { Kupiec: ['frame-rift'], Druga: ['frame-rift', 'aura-rift'] });
    // It stays long after the pass has ended, and none of a later month comes.
    insight.months.push({ month: '2027-03', item: 'mount-rift' });
    assert.deepEqual(await things(Date.UTC(2027, 2, 5)), []);
    assert.equal((await ask(getPass, Date.UTC(2027, 2, 5))).character.cosmetics.owned.length, 2);
  });

  test('gone with a payment given back or taken by the bank, unless another pass gives it', async () => {
    const base = await setup.db();
    await buy(cookie, T0);
    await wear(JANUARY, 'frame-rift');
    await wear(JANUARY, 'aura-rift');
    // A day in December given by the author gives December's as well.
    await base.prepare('INSERT INTO insight_passes (user_id, starts_at, ends_at, days, created_at) SELECT id, ?, ?, 1, 1 FROM users').bind(T0 - 5 * DAY, T0 - 4 * DAY).run();
    assert.equal((await ask(withdrawPass, JANUARY, { used: 8 })).pass.state, 'ended');
    assert.deepEqual(await owned(), { Kupiec: ['frame-rift'] });
    // The bank's dispute of another payment, written only with the token of its change.
    await base.prepare("UPDATE characters SET cosmetics = '{\"owned\":[\"stag\",\"frame-rift\"]}'").run();
    await buy(cookie, JANUARY + DAY);
    await wear(JANUARY + 2 * DAY, 'aura-rift');
    const [purchase] = await rows("SELECT * FROM purchases WHERE status = 'paid'");
    await base.prepare("UPDATE purchases SET credit_token = 'znak' WHERE id = ?").bind(purchase.id).run();
    await base.batch(await passTaken(base, purchase, 'inny', JANUARY + 3 * DAY));
    assert.deepEqual(await owned(), { Kupiec: ['stag', 'frame-rift', 'aura-rift'] });
    await base.batch(await passTaken(base, purchase, 'znak', JANUARY + 3 * DAY));
    assert.deepEqual(await owned(), { Kupiec: ['stag', 'frame-rift'] });
    assert.equal((await ask(getPass, JANUARY + 3 * DAY)).pass.state, 'ended');
  });
});

describe("the quarter's room for „Autorski Wgląd”", () => {
  const setup = useServer({ ...FLAGS, AUTHOR_LOGINS: 'szef' });
  const { buyer, get, order, notify, cron, rows, buy } = player(setup);
  const { call, db } = setup;
  // 5 January 2027: the quarter has room for three payments of one renewed now.
  const NOW = Date.UTC(2027, 0, 5, 12);
  const taken = async (price, at = NOW - HOUR) =>
    (await db())
      .prepare("INSERT INTO purchases (public_id, user_id, character_id, pack_id, points, price, currency, provider, status, consents, created_at, paid_at) VALUES (?, -9, -9, 'ps-250', 250, ?, 'PLN', 'stripe', 'paid', '{}', ?, ?)")
      .bind(`dane-${price}-${at}`, price, at, at)
      .run();

  test('sold renewed only with room for every payment of this quarter and the next; once while there is room for one', async () => {
    const cookie = await buyer();
    await taken(LIMIT - 3 * 4999 + 1);
    const page = await get(cookie, NOW);
    assert.deepEqual([page.blocks.monthly.code, page.blocks.once], ['renewals_full', null]);
    assert.equal((await order(cookie, NOW)).data.error.code, 'renewals_full');
    assert.equal((await order(cookie, NOW, { way: 'once' })).status, 201);
    await taken(3 * 4999 - 4999);
    const full = await get(cookie, NOW);
    assert.deepEqual([full.blocks.monthly.code, full.blocks.once.code], ['sales_paused', 'sales_paused']);
    assert.equal(full.resumesAt, Date.UTC(2027, 2, 31, 22));
    assert.match((await order(cookie, NOW, { way: 'once' })).data.error.message, /od 1\.04\.2027/);
  });

  test('what the renewals are to take is kept for them: the packs are not sold over it', async () => {
    const cookie = await buyer();
    await buy(cookie, NOW);
    // Two more payments are to come in the quarter, 4 February and 6 March.
    await taken(LIMIT - 3 * 4999 - 600);
    const other = await buyer('druga', 'Druga');
    const shop = (await call('GET', '/api/payments', { cookie: other, now: NOW })).data;
    assert.ok(shop.packs.every((pack) => !pack.available));
    const refused = await call('POST', '/api/payments/order', { cookie: other, now: NOW, body: { packId: 'ps-250', terms: true, adult: true, via: 'web' } });
    assert.equal(refused.data.error.code, 'sales_paused');
    // He stops: their room is free again.
    await call('POST', '/api/insight/stop', { cookie, now: NOW + HOUR, body: {} });
    const again = await call('POST', '/api/payments/order', { cookie: other, now: NOW + HOUR, body: { packId: 'ps-250', terms: true, adult: true, via: 'web' } });
    assert.equal(again.status, 201);
    // And while a pack took it, he cannot turn the renewals back on.
    await taken(2 * 4999, NOW + HOUR);
    assert.equal((await call('POST', '/api/insight/resume', { cookie, now: NOW + 2 * HOUR, body: {} })).data.error.code, 'renewals_full');
  });

  test('a renewal the quarter has no room for is ended a week ahead, charged for nothing, and its page says why', async () => {
    const cookie = await buyer();
    const { subscription } = await buy(cookie, NOW);
    const end = NOW + 60000 + MONTH;
    await taken(LIMIT - 4999, NOW + DAY);
    await cron(minuteOf(end - 8 * DAY, 37));
    assert.equal(subscription.status, 'active', 'not yet');
    await cron(minuteOf(end - 7 * DAY, 37));
    assert.equal(subscription.status, 'canceled');
    const page = await get(cookie, end - 6 * DAY);
    assert.deepEqual([page.state, page.until, page.renewal.stop, page.renewal.resumable, page.resumesAt], ['active', end, 'quarter', false, Date.UTC(2027, 2, 31, 22)]);
    assert.equal(stripe.renew(subscription.id), null);
    assert.equal((await get(cookie, end + HOUR)).state, 'ended');
    assert.equal((await rows("SELECT COUNT(*) AS count FROM purchases WHERE pack_id = 'insight-monthly'"))[0].count, 1);
  });

  test("a renewal's payment counts to the quarter it came in, and the author's record has it", async () => {
    const cookie = await buyer();
    const { subscription } = await buy(cookie, Date.UTC(2026, 11, 20, 12));
    const at = Date.UTC(2027, 0, 19, 13);
    await notify(stripe.event('invoice.paid', stripe.renew(subscription.id)), at);
    const boss = await buyer('szef', 'Szef');
    await (await db()).prepare("UPDATE users SET google_sub = 'g-1' WHERE login = 'szef'").run();
    const record = (await call('GET', '/api/author/payments', { cookie: boss, now: at + HOUR })).data;
    // One paid in January, and two to come, on 18 February and 20 March.
    assert.deepEqual([record.quarter.paid, record.quarter.waiting, record.quarter.renewals], [4999, 0, 2 * 4999]);
    assert.ok(record.purchases.every((one) => one.name === 'Autorski Wgląd, 30 dni' && one.price === 4999));
    assert.deepEqual(record.waiting, []);
    assert.equal((await call('POST', '/api/author/payments/action', { cookie: boss, now: at + HOUR, body: { orderId: record.purchases[0].id, action: 'restore' } })).status, 409);
  });
});

describe('who has „Autorski Wgląd”: the switches, the iPhone app, and the days the author gives', () => {
  const setup = useServer({ ...FLAGS, INSIGHT_FOR: 'authors', AUTHOR_LOGINS: 'szef', ENGLISH: 'on' });
  const { buyer, get, post } = player(setup);
  const { call, db } = setup;
  let cookie;
  let boss;
  beforeEach(async () => {
    cookie = await buyer();
    boss = await buyer('szef', 'Szef');
    await (await db()).prepare("UPDATE users SET google_sub = 'g-1' WHERE login = 'szef'").run();
  });

  test('kept for the author at first: he sees it, the others do not, until he gives it to them', async () => {
    assert.deepEqual([(await call('GET', '/api/insight/pass', { cookie, now: T0 })).status, (await call('GET', '/api/insight/door', { cookie, now: T0 })).status], [404, 404]);
    assert.equal((await get(boss, T0)).state, 'new');
    // Only the author gives days, to a character by its name.
    assert.equal((await call('POST', '/api/author/insight', { cookie, now: T0, body: { name: 'Kupiec', days: 3 } })).status, 404);
    for (const body of [{ name: 'Kupiec', days: 0 }, { name: 'Kupiec', days: 1.5 }, { name: 'Kupiec' }]) assert.equal((await call('POST', '/api/author/insight', { cookie: boss, now: T0, body })).data.error.code, 'bad_days');
    assert.equal((await call('POST', '/api/author/insight', { cookie: boss, now: T0, body: { name: 'Nikt', days: 3 } })).data.error.code, 'no_character');
    const given = (await call('POST', '/api/author/insight', { cookie: boss, now: T0, body: { name: 'kupiec', days: 3 } })).data;
    assert.deepEqual([given.active, given.ever, given.renewing, given.gifts.length, given.gifts[0].name, given.gifts[0].days, given.gifts[0].works], [1, 1, 0, 1, 'Kupiec', 3, true]);
    const page = await get(cookie, T0 + DAY);
    assert.deepEqual([page.state, page.until, page.renewal, page.withdrawal, page.points.total], ['active', T0 + 3 * DAY, null, null, 160]);
    // Three more follow those; ended by the author, the days it worked stay.
    await call('POST', '/api/author/insight', { cookie: boss, now: T0 + DAY, body: { name: 'Kupiec', days: 3 } });
    assert.equal((await get(cookie, T0 + DAY)).until, T0 + 6 * DAY);
    const { gifts } = (await call('GET', '/api/author/insight', { cookie: boss, now: T0 + DAY })).data;
    for (const gift of gifts) assert.equal((await call('POST', '/api/author/insight/end', { cookie: boss, now: T0 + DAY, body: { id: gift.id } })).status, 200);
    const ended = await get(cookie, T0 + DAY + HOUR);
    assert.deepEqual([ended.state, ended.until, ended.points.total], ['ended', T0 + DAY, 160]);
    assert.equal((await call('POST', '/api/author/insight/end', { cookie: boss, now: T0 + DAY, body: { id: gifts[0].id } })).status, 404);
    // Nobody paid for them, so nobody can be given money back.
    assert.equal((await post(cookie, T0 + DAY, 'withdraw', { used: 2 })).data.error.code, 'withdrawal_expired');
  });

  test('on the test version a tester sees its page before the purchase, once bought and after the end; what was paid for stays as it is', async () => {
    const state = async (to, now = T0) => (await call('POST', '/api/test/insight', { cookie: boss, now, body: { state: to } })).data.pass;
    const active = await state('active');
    // As on the accepted screen: today's points and two days' before.
    assert.deepEqual([active.state, active.until, active.points], ['active', T0 + 28 * DAY, { today: 80, earlier: 2, total: 240, tomorrow: true }]);
    const ended = await state('ended');
    assert.deepEqual([ended.state, ended.points.total], ['ended', 2400]);
    assert.equal((await state('new')).state, 'new');
    assert.equal((await call('POST', '/api/test/insight', { cookie: boss, now: T0, body: { state: 'inny' } })).status, 400);
    // A payment's pass is not the tester's to change.
    const { orderId } = (await post(boss, T0, 'order', { way: 'once', via: 'web', terms: true, adult: true, now: true })).data;
    stripe.pay(orderId, T0);
    assert.equal((await get(boss, T0 + 1000)).state, 'active');
    assert.equal((await state('new', T0 + 2000)).state, 'active');
  });

  test("a refund Stripe did not take waits in the author's panel, asked for again every hour, until he closes it", async () => {
    const { orderId } = (await post(boss, T0, 'order', { way: 'once', via: 'web', terms: true, adult: true, now: true })).data;
    stripe.pay(orderId, T0);
    stripe.refundStatus = 'failed';
    assert.equal((await get(boss, T0 + 1000)).state, 'active');
    const now = T0 + DAY;
    const { pass } = (await post(boss, now, 'withdraw', { used: 2 })).data;
    assert.deepEqual([pass.state, pass.refund.done], ['ended', false]);
    const panel = (at) => call('GET', '/api/author/insight', { cookie: boss, now: at });
    assert.deepEqual((await panel(now)).data.refunds, [{ orderId, amount: 4999 - 333, state: 'refused', provider: 'stripe' }]);
    const asked = stripe.asked.filter(({ path }) => path === '/refunds').length;
    await player(setup).cron(minuteOf(now, 7) + HOUR);
    assert.equal(stripe.asked.filter(({ path }) => path === '/refunds').length, asked + 1);
    assert.equal((await call('POST', '/api/author/payments/action', { cookie: boss, now: now + 3 * HOUR, body: { orderId, action: 'refund_done' } })).status, 200);
    assert.deepEqual((await panel(now + 3 * HOUR)).data.refunds, []);
    assert.equal((await get(boss, now + 3 * HOUR)).refund.done, true);
  });

  test('nothing of it in the iPhone app', async () => {
    const ios = async (path, body) => (await setup.server.fetch(path, { method: body ? 'POST' : 'GET', headers: { Cookie: boss, 'X-Insight-App': 'ios/1', ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) })).status;
    assert.deepEqual([await ios('/api/insight/pass'), await ios('/api/insight/order', { way: 'once' }), await ios('/api/insight/claim', {})], [404, 404, 404]);
    for (const lang of ['pl', 'en']) {
      const said = await (await setup.server.fetch('/api/content', { headers: { 'X-Insight-App': 'ios/1', 'X-Lang': lang } })).text();
      assert.equal(JSON.parse(said).insight, null);
      assert.doesNotMatch(said, /Autorsk\p{L}* Wgląd|Author's Insight/u, lang);
    }
    const whole = await (await setup.server.fetch('/api/content')).json();
    assert.deepEqual(whole.insight, { price: 4999, currency: 'PLN', days: 30, pointsPerDay: 80, playId: 'autorski_wglad', waits: true });
  });
});

describe('„Autorski Wgląd” where it is off', () => {
  const setup = useServer({ ...FLAGS, INSIGHT: '' });
  const { buyer } = player(setup);
  const { call } = setup;

  test('its routes answer "not found", the page is told nothing, and the cron goes on for what was sold before', async () => {
    const cookie = await buyer();
    for (const [method, path] of [['GET', '/api/insight/pass'], ['POST', '/api/insight/order'], ['POST', '/api/insight/claim'], ['POST', '/api/insight/stop'], ['POST', '/api/insight/withdraw'], ['GET', '/api/author/insight']]) {
      assert.equal((await call(method, path, { cookie, now: T0, ...(method === 'POST' && { body: {} }) })).status, 404, path);
    }
    assert.equal((await (await setup.server.fetch('/api/content')).json()).insight, null);
    // A renewal sold while it was on, of an account deleted since.
    const base = await setup.db();
    const subscription = { id: 'sub_dawna', object: 'subscription', status: 'active', cancel_at_period_end: false, metadata: { order_id: 'dawne' }, items: { data: [{ current_period_start: T0 / 1000, current_period_end: (T0 + MONTH) / 1000 }] } };
    stripe.subscriptions.set(subscription.id, subscription);
    await base.batch([
      base.prepare("INSERT INTO purchases (id, public_id, user_id, character_id, pack_id, points, price, currency, provider, status, consents, created_at, paid_at) VALUES (77, 'dawne', -5, -5, 'insight-monthly', 0, 4999, 'PLN', 'stripe', 'paid', '{}', ?, ?)").bind(T0, T0),
      base.prepare("INSERT INTO insight_renewals (user_id, purchase_id, provider, provider_ref, status, price, next_at, stop, stop_at, look_at, created_at) VALUES (-5, 77, 'stripe', 'sub_dawna', 'active', 4999, ?, 'account', ?, ?, ?)").bind(T0 + MONTH, T0, T0, T0),
    ]);
    await setup.server.getWorker().scheduled({ cron: '* * * * *', scheduledTime: new Date(T0 + 60000) });
    assert.equal(subscription.status, 'canceled');
  });
});
