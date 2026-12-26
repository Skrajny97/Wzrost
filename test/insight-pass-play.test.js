// „Autorski Wgląd” bought in the app from the Sklep Play (src/server/
// insight-pass.js, google-play.js): the subscription the app buys, taken once
// and only by Google's word, and confirmed to Google; its renewals, which the
// game finds by asking; one whose payment is late, on hold and back; the end
// of the renewals and Google Play's own way back to them; a payment given
// back, voided at Google, a tester's, one Google did not answer about, one
// without its order, and an account deleted. Google is a local server here, at
// the addresses the tests give the Worker, and the clock the tests'.

import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { createServer } from 'node:http';
import { after, beforeEach, describe, test } from 'node:test';

import { useServer } from './helpers/server.js';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
// 26 December 2026, 18:30 Polish time, and a month of the calendar later.
const T0 = Date.UTC(2026, 11, 26, 17, 30);
const JANUARY = Date.UTC(2027, 0, 26, 17, 30);
const FEBRUARY = Date.UTC(2027, 1, 26, 17, 30);
const MARCH = Date.UTC(2027, 2, 26, 17, 30);

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const ACCOUNT = JSON.stringify({ type: 'service_account', client_email: 'insight@gra.iam.gserviceaccount.com', private_key: privateKey });

// Google, played by a local server (its key check is in payments-play.test.js):
// the subscriptions a test puts in `bought`, by their token, as
// purchases.subscriptionsv2.get answers them, and what the game asked of them.
const google = { bought: new Map(), asked: [], voided: [], down: false };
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
    const url = new URL(request.url, 'http://local');
    if (url.pathname === '/token') return send(200, { access_token: 'dostep', expires_in: 3600 });
    if (google.down) return send(503, { error: { code: 503 } });
    const path = decodeURIComponent(url.pathname.replace('/apps/com.insightrpg.app/', ''));
    if (path === 'purchases/voidedpurchases') return send(200, { voidedPurchases: url.searchParams.get('type') === '1' ? google.voided : [] });
    let match = /^purchases\/subscriptions\/autorski_wglad\/tokens\/([^/:]+):acknowledge$/.exec(path);
    if (match && request.method === 'POST') {
      google.asked.push([match[1], 'acknowledge']);
      google.bought.get(match[1]).acknowledgementState = 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED';
      return send(200, {});
    }
    match = /^purchases\/subscriptionsv2\/tokens\/([^/:]+)(?::(cancel|revoke))?$/.exec(path);
    const one = match && google.bought.get(match[1]);
    if (!one) return send(404, { error: { code: 404 } });
    if (!match[2]) return send(200, one);
    const said = JSON.parse(body);
    google.asked.push([match[1], match[2], said.cancellationContext?.cancellationType ?? Object.keys(said.revocationContext)[0]]);
    if (match[2] === 'revoke') Object.assign(one, { subscriptionState: 'SUBSCRIPTION_STATE_EXPIRED' });
    else Object.assign(one, { subscriptionState: 'SUBSCRIPTION_STATE_CANCELED' });
    one.lineItems[0].autoRenewingPlan.autoRenewEnabled = false;
    return send(200, {});
  });
});
await new Promise((resolve) => mock.listen(0, '127.0.0.1', resolve));
const address = `http://127.0.0.1:${mock.address().port}`;
after(() => mock.close());

// A subscription as Google has it: the order of its last payment, its end.
const sold = (token, order, until, more = {}) => {
  const one = {
    kind: 'androidpublisher#subscriptionPurchaseV2',
    regionCode: 'PL',
    subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
    acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING',
    lineItems: [{ productId: 'autorski_wglad', expiryTime: new Date(until).toISOString(), latestSuccessfulOrderId: order, autoRenewingPlan: { autoRenewEnabled: true } }],
    ...more,
  };
  google.bought.set(token, one);
  return one;
};
const change = (token, state, until, order) => {
  const one = google.bought.get(token);
  one.subscriptionState = `SUBSCRIPTION_STATE_${state}`;
  if (until) one.lineItems[0].expiryTime = new Date(until).toISOString();
  if (order) one.lineItems[0].latestSuccessfulOrderId = order;
};
const askedOf = (token) => google.asked.filter(([of]) => of === token).map(([, ...rest]) => rest.join(' '));

describe('„Autorski Wgląd” in the app from the Sklep Play', () => {
  const setup = useServer({ INSIGHT: 'on', PAYMENTS: 'google-play', GOOGLE_PLAY_SERVICE_ACCOUNT: ACCOUNT, GOOGLE_PLAY_API: `${address}/apps`, GOOGLE_PLAY_TOKEN_URL: `${address}/token`, TEST_CLOCK: 'on' });
  const { call, db, signUp, server } = setup;
  let cookie;

  async function buyer(login = 'kupiec', name = 'Kupiec') {
    const made = await signUp(login);
    await call('POST', '/api/character', { cookie: made.cookie, body: { name, classId: 'warrior', appearance: 'male' } });
    const base = await db();
    await base.batch([base.prepare('UPDATE users SET created_at = 1'), base.prepare('UPDATE characters SET created_at = 1'), base.prepare('UPDATE sessions SET expires_at = 9000000000000')]);
    return made.cookie;
  }
  beforeEach(async () => {
    Object.assign(google, { bought: new Map(), asked: [], voided: [], down: false });
    cookie = await buyer();
  });

  const get = async (now, who = cookie) => (await call('GET', '/api/insight/pass', { cookie: who, now })).data.pass;
  const post = (now, path, body = {}, who = cookie) => call('POST', `/api/insight/${path}`, { cookie: who, now, body });
  const order = async (now = T0, who = cookie) => (await post(now, 'order', { way: 'monthly', terms: true, adult: true, now: true }, who)).data;
  const cron = (now) => server.getWorker().scheduled({ cron: '* * * * *', scheduledTime: new Date(now) });
  const rows = async (sql, ...binds) => (await (await db()).prepare(sql).bind(...binds).all()).results;
  // The first purchase, made at T0 and given to the server a minute later.
  async function buy(token = 'token-pierwszy', orderNumber = 'GPA.1', more = {}) {
    const { orderId } = await order();
    sold(token, orderNumber, JANUARY, more);
    return post(T0 + 60000, 'play', { orderId, token });
  }

  test("the order gives the subscription's product; the purchase is taken once, by Google's word, and confirmed", async () => {
    const page = await get(T0);
    assert.deepEqual(page.pay, { web: null, app: { provider: 'google-play', ways: ['monthly'] } });
    assert.equal((await post(T0, 'order', { way: 'once', terms: true, adult: true, now: true })).data.error.code, 'invalid_pack', 'only renewed there');
    const placed = await order();
    assert.deepEqual([placed.sku, placed.url], ['autorski_wglad', null]);
    sold('token-pierwszy', 'GPA.1', JANUARY);
    // The app gives it twice at once, then as it starts again.
    const both = await Promise.all([post(T0 + 60000, 'play', { orderId: placed.orderId, token: 'token-pierwszy' }), post(T0 + 60000, 'play', { token: 'token-pierwszy' })]);
    assert.deepEqual(both.map(({ data }) => data.state), ['paid', 'paid']);
    const again = (await post(T0 + HOUR, 'play', { token: 'token-pierwszy' })).data;
    assert.deepEqual([again.state, again.credited, again.pass.state], ['paid', false, 'active']);
    assert.deepEqual(await rows('SELECT provider, provider_ref, provider_token, status, price, country, sandbox FROM purchases'), [{ provider: 'google-play', provider_ref: 'GPA.1', provider_token: null, status: 'paid', price: 4999, country: 'PL', sandbox: 0 }]);
    assert.equal((await rows('SELECT days, ends_at FROM insight_passes')).length, 1);
    assert.deepEqual(askedOf('token-pierwszy')[0], 'acknowledge');
    // It works to Google's day, a month of the calendar later, with 30 portions.
    assert.deepEqual([again.pass.until, again.pass.renewal.nextAt, again.pass.renewal.resumable], [JANUARY, JANUARY, false]);
    assert.equal((await get(JANUARY - HOUR)).points.total, 2400);
    const other = await buyer('obcy', 'Obcy');
    assert.equal((await post(T0 + HOUR, 'play', { token: 'token-pierwszy' }, other)).data.error.code, 'not_yours');
    assert.equal((await post(T0 + HOUR, 'play', { token: 'token-obcy' })).data.error.code, 'invalid_purchase');
    assert.equal((await post(T0 + HOUR, 'play', { token: 'x' })).data.error.code, 'invalid_token');
  });

  test('its renewals are found a little after they are due, each a purchase of its own, and the days go on', async () => {
    await buy();
    // Google sends no news: the game asks.
    change('token-pierwszy', 'ACTIVE', FEBRUARY, 'GPA.1..0');
    await cron(JANUARY + 3 * 60000);
    const page = await get(JANUARY + 5 * 60000);
    assert.deepEqual([page.state, page.until, page.renewal.nextAt, page.renewal.status], ['active', FEBRUARY, FEBRUARY, 'active']);
    assert.deepEqual(await rows('SELECT provider_ref, status, paid_at FROM purchases ORDER BY id'), [
      { provider_ref: 'GPA.1', status: 'paid', paid_at: T0 + 60000 },
      { provider_ref: 'GPA.1..0', status: 'paid', paid_at: JANUARY },
    ]);
    // February has 28 days: March's payment comes sooner, with its 30 portions.
    change('token-pierwszy', 'ACTIVE', MARCH, 'GPA.1..1');
    await cron(FEBRUARY + 3 * 60000);
    assert.deepEqual(await rows('SELECT starts_at, ends_at, days FROM insight_passes ORDER BY id'), [
      { starts_at: T0 + 60000, ends_at: JANUARY, days: 30 },
      { starts_at: JANUARY, ends_at: FEBRUARY, days: 30 },
      { starts_at: FEBRUARY, ends_at: MARCH, days: 30 },
    ]);
    assert.equal(askedOf('token-pierwszy').filter((what) => what === 'acknowledge').length, 1, 'a renewal needs no confirmation');
  });

  test("a payment that does not pass: it works for Google's days of grace, not on hold, and goes on once paid", async () => {
    await buy();
    change('token-pierwszy', 'IN_GRACE_PERIOD', JANUARY + 7 * DAY);
    await cron(JANUARY + 3 * 60000);
    const late = await get(JANUARY + 2 * DAY);
    assert.deepEqual([late.state, late.renewal.status, late.until, late.worksUntil, late.renewal.nextAt], ['active', 'late', JANUARY, JANUARY + 7 * DAY, JANUARY]);
    // Paid in those days: from where the days before ended.
    change('token-pierwszy', 'ACTIVE', FEBRUARY, 'GPA.1..0');
    await cron(JANUARY + 3 * DAY);
    assert.deepEqual((await rows('SELECT starts_at, ends_at FROM insight_passes ORDER BY id DESC LIMIT 1'))[0], { starts_at: JANUARY, ends_at: FEBRUARY });
    // The next one never passes: on hold it does not work, and nothing is sold beside it.
    change('token-pierwszy', 'IN_GRACE_PERIOD', FEBRUARY + 7 * DAY);
    await cron(FEBRUARY + 3 * 60000);
    change('token-pierwszy', 'ON_HOLD');
    await cron(FEBRUARY + 7 * DAY + HOUR);
    const held = await get(FEBRUARY + 7 * DAY + 2 * HOUR);
    assert.deepEqual([held.state, held.renewal.status], ['ended', 'held']);
    assert.equal((await post(FEBRUARY + 8 * DAY, 'order', { way: 'monthly', terms: true, adult: true, now: true })).data.error.code, 'insight_active');
    // The card changed in Google Play: a new month from that day.
    const back = FEBRUARY + 10 * DAY;
    change('token-pierwszy', 'ACTIVE', back + 30 * DAY, 'GPA.1..1');
    await cron(back + 6 * HOUR);
    const page = await get(back + 7 * HOUR);
    assert.deepEqual([page.state, page.renewal.status, page.until], ['active', 'active', back + 30 * DAY]);
  });

  test('where Google does not name the last order that passed, only the first of all is taken for paid', async () => {
    const { orderId } = await order();
    const one = sold('token-pierwszy', undefined, JANUARY, { latestOrderId: 'GPA.1' });
    assert.equal((await post(T0 + 60000, 'play', { orderId, token: 'token-pierwszy' })).data.credited, true);
    // Its first renewal did not pass; Google says so a day later.
    one.latestOrderId = 'GPA.1..0';
    change('token-pierwszy', 'ACTIVE', JANUARY + DAY);
    const page = await get(JANUARY + HOUR);
    assert.deepEqual([page.state, page.until, page.points.total], ['active', JANUARY, 2400]);
    assert.equal((await rows('SELECT * FROM purchases')).length, 1);
  });

  test("„Zrezygnuj z odnawiania” ends them at Google, and Google Play's own „renew” turns them back on", async () => {
    await buy();
    const stopped = (await post(T0 + DAY, 'stop')).data.pass;
    assert.deepEqual(askedOf('token-pierwszy').slice(1), ['cancel USER_REQUESTED_STOP_RENEWALS']);
    assert.deepEqual([stopped.state, stopped.until, stopped.renewal.status, stopped.renewal.stop, stopped.renewal.resumable], ['active', JANUARY, 'ending', 'player', false]);
    assert.equal((await post(T0 + DAY, 'resume')).data.error.code, 'not_resumable');
    // He changes his mind in Google Play; the app tells the server as it starts.
    change('token-pierwszy', 'ACTIVE');
    google.bought.get('token-pierwszy').lineItems[0].autoRenewingPlan.autoRenewEnabled = true;
    const again = (await post(T0 + 2 * DAY, 'play', { token: 'token-pierwszy' })).data.pass;
    assert.deepEqual([again.renewal.status, again.renewal.stop], ['active', null]);
    // Stopped in Google Play alone, the page says so as well.
    change('token-pierwszy', 'CANCELED');
    google.bought.get('token-pierwszy').lineItems[0].autoRenewingPlan.autoRenewEnabled = false;
    await cron(T0 + 4 * DAY);
    assert.equal((await get(T0 + 4 * DAY + 1000)).renewal.status, 'ending');
    change('token-pierwszy', 'EXPIRED');
    await cron(JANUARY + 3 * 60000);
    assert.deepEqual([(await get(JANUARY + HOUR)).state, (await get(JANUARY + HOUR)).renewal], ['ended', null]);
  });

  test('given back within the days: Google gives the money for the days left and ends it', async () => {
    await buy();
    const now = T0 + 9 * DAY;
    const { withdrawal } = await get(now);
    assert.deepEqual([withdrawal.used, withdrawal.provider], [10, 'google-play']);
    const { data } = await post(now, 'withdraw', { used: 10 });
    assert.deepEqual(askedOf('token-pierwszy').slice(1), ['revoke proratedRefund']);
    assert.deepEqual([data.pass.state, data.pass.renewal, data.pass.refund.done, data.pass.points.total], ['ended', null, true, 800]);
    assert.deepEqual(await rows('SELECT status, refund_amount FROM purchases'), [{ status: 'refunded', refund_amount: 4999 - 1666 }]);
    // Google lists it among the voided ones: nothing more is taken.
    google.voided = [{ purchaseToken: 'token-pierwszy', orderId: 'GPA.1', voidedReason: 1, voidedSource: 1 }];
    await cron(Math.ceil(now / (10 * 60000)) * 10 * 60000);
    assert.equal((await post(now + HOUR, 'claim')).data.claimed, 800);
  });

  test("a payment voided at Google takes its own days back, found by the order's number, as all have one token", async () => {
    await buy();
    change('token-pierwszy', 'ACTIVE', FEBRUARY, 'GPA.1..0');
    await cron(JANUARY + 3 * 60000);
    google.voided = [{ purchaseToken: 'token-pierwszy', orderId: 'GPA.1..0', voidedReason: 7, voidedSource: 2 }];
    await cron(JANUARY + 10 * 60000 + 30 * 60000);
    assert.deepEqual(await rows('SELECT provider_ref, status FROM purchases ORDER BY id'), [
      { provider_ref: 'GPA.1', status: 'paid' },
      { provider_ref: 'GPA.1..0', status: 'charged_back' },
    ]);
    const page = await get(JANUARY + 2 * HOUR);
    assert.deepEqual([page.state, page.until, page.points.total], ['ended', JANUARY, 2400]);
    await cron(JANUARY + 2 * HOUR);
    assert.ok(askedOf('token-pierwszy').includes('cancel DEVELOPER_REQUESTED_STOP_PAYMENTS'));
  });

  test("a licence tester's renews every few minutes: a portion each, and no money for the quarter", async () => {
    const { orderId } = await order();
    sold('token-testera', 'GPA.T', T0 + 5 * 60000, { testPurchase: {} });
    await post(T0 + 60000, 'play', { orderId, token: 'token-testera' });
    change('token-testera', 'ACTIVE', T0 + 10 * 60000, 'GPA.T..0');
    await cron(T0 + 8 * 60000);
    assert.deepEqual(await rows('SELECT days FROM insight_passes'), [{ days: 1 }, { days: 1 }]);
    assert.deepEqual(await rows('SELECT DISTINCT sandbox FROM purchases'), [{ sandbox: 1 }]);
    assert.equal((await call('GET', '/api/payments', { cookie, now: T0 + 9 * 60000 })).data.spent, 0);
  });

  test('while Google does not answer, or waits for the money, the purchase waits and is found later', async () => {
    const { orderId } = await order();
    sold('token-pierwszy', 'GPA.1', JANUARY);
    google.down = true;
    assert.equal((await post(T0 + 60000, 'play', { orderId, token: 'token-pierwszy' })).status, 502);
    assert.equal((await get(T0 + 90000)).waiting.orderId, orderId);
    google.down = false;
    await cron(T0 + 3 * 60000);
    assert.equal((await get(T0 + 4 * 60000)).state, 'active');
    // Cash in a shop: Google says "pending" for days.
    const other = await buyer('gotowka', 'Gotowka');
    const placed = await order(T0, other);
    sold('token-drugi', '', JANUARY, { subscriptionState: 'SUBSCRIPTION_STATE_PENDING' });
    const waits = (await post(T0 + 60000, 'play', { orderId: placed.orderId, token: 'token-drugi' }, other)).data;
    assert.deepEqual([waits.state, waits.credited, waits.pass.state], ['pending', false, 'new']);
    assert.equal((await get(T0 + 2 * DAY, other)).waiting.orderId, placed.orderId, 'longer than an order waits');
    assert.equal((await post(T0 + 2 * DAY, 'order', { way: 'monthly', terms: true, adult: true, now: true }, other)).data.error.code, 'insight_active');
    change('token-drugi', 'ACTIVE', JANUARY + 2 * DAY, 'GPA.2');
    await cron(T0 + 2 * DAY + 7 * HOUR);
    const page = await get(T0 + 2 * DAY + 8 * HOUR, other);
    assert.deepEqual([page.state, page.until, page.waiting], ['active', JANUARY + 2 * DAY, null]);
  });

  test("a purchase whose order the app lost has a new one; a deleted account's ends at Google for good", async () => {
    sold('token-pierwszy', 'GPA.1', JANUARY);
    const found = (await post(T0, 'play', { token: 'token-pierwszy' })).data;
    assert.deepEqual([found.state, found.credited, found.pass.state], ['paid', true, 'active']);
    const [{ consents }] = await rows('SELECT consents FROM purchases');
    assert.equal(JSON.parse(consents).recovered, true);
    assert.equal((await call('DELETE', '/api/me', { cookie, now: T0 + DAY, body: { login: 'kupiec' } })).status, 200);
    await cron(T0 + DAY + 60000);
    assert.deepEqual(askedOf('token-pierwszy').slice(1), ['cancel DEVELOPER_REQUESTED_STOP_PAYMENTS']);
    // The phone's next account cannot take it.
    const other = await buyer('druga', 'Druga');
    assert.equal((await post(T0 + 2 * DAY, 'play', { token: 'token-pierwszy' }, other)).data.error.code, 'not_yours');
    // An old one, long over, is no purchase.
    sold('token-stary', 'GPA.0', T0 - DAY, { subscriptionState: 'SUBSCRIPTION_STATE_EXPIRED' });
    assert.equal((await post(T0 + 2 * DAY, 'play', { token: 'token-stary' }, other)).data.error.code, 'canceled');
  });
});
