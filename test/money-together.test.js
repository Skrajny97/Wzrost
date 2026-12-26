// The money of both servers counted as one (DECISIONS.md, „Pieniądze obu
// serwerów liczone razem”; src/server/money-together.js): the 400 zł of an
// account and the quarter's limit are one for both, also of two orders at one
// moment; a server that does not answer lets neither of them be passed and
// loses no payment; a purchase in Google Play or at Apple is credited once, on
// the server its order is from; a gateway's news and a bank's chargeback reach
// both. Two Workers and two databases, as a release leaves them, with Stripe,
// Google and Apple played by local servers. All names and numbers are made up.

import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { after, beforeEach, describe, test } from 'node:test';

import { quarterAt } from '../src/engine/index.js';
import { KEY, WEBHOOK, fakeStripe } from './helpers/fake-stripe.js';
import { useTwoServers } from './helpers/two-servers.js';

const rules = JSON.parse(readFileSync(new URL('../data/payments.json', import.meta.url), 'utf8'));
const DAY = 24 * 3600000;

const stripe = await fakeStripe();

// Google Play and Apple's store: the purchases each knows, by their number.
const google = { packs: new Map(), passes: new Map(), consumed: [], down: false };
const apple = new Map();
const signed = (claims) => `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.x`;
const stores = createServer((request, response) => {
  request.resume();
  request.on('end', () => {
    const send = (status, value) => response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(value));
    const path = decodeURIComponent(new URL(request.url, 'http://local').pathname);
    if (path === '/token') return send(200, { access_token: 'dostep', expires_in: 3600 });
    if (path.startsWith('/apple/')) {
      const found = apple.get(path.split('/').at(-1));
      return found ? send(200, { signedTransactionInfo: signed(found) }) : send(404, { errorCode: 4040010 });
    }
    if (google.down) return send(503, {});
    const [, product, token, consume] = /products\/([^/]+)\/tokens\/([^/:]+)(:consume)?$/.exec(path) ?? [];
    if (consume) google.consumed.push(token);
    const pack = google.packs.get(token);
    if (product) return pack?.productId === product ? send(200, pack) : send(404, {});
    const pass = google.passes.get(/tokens\/([^/:]+)/.exec(path)?.[1]);
    return pass ? send(200, pass) : send(404, {});
  });
});
await new Promise((resolve) => stores.listen(0, '127.0.0.1', resolve));
const address = `http://127.0.0.1:${stores.address().port}`;
after(() => {
  stripe.close();
  stores.close();
});
const pem = (kind, options) => generateKeyPairSync(kind, options).privateKey.export({ type: 'pkcs8', format: 'pem' });

const VARS = {
  PAYMENTS: 'google-play',
  PAYMENTS_FOR: '',
  PAYMENTS_WEB: 'stripe',
  PAYMENTS_WEB_FOR: '',
  PAYMENTS_APP: 'app-store',
  PAYMENTS_APP_FOR: '',
  INSIGHT: 'on',
  INSIGHT_FOR: '',
  AUTHOR_LOGINS: 'szef',
  STRIPE_SECRET_KEY: KEY,
  STRIPE_WEBHOOK_SECRET: WEBHOOK,
  STRIPE_API: stripe.url,
  GOOGLE_PLAY_SERVICE_ACCOUNT: JSON.stringify({ type: 'service_account', client_email: 'gra@example.iam.gserviceaccount.com', private_key: pem('rsa', { modulusLength: 2048 }) }),
  GOOGLE_PLAY_API: `${address}/apps`,
  GOOGLE_PLAY_TOKEN_URL: `${address}/token`,
  ASC_ISSUER_ID: 'wydawca',
  APPLE_IAP_KEY_ID: 'klucz',
  APPLE_IAP_KEY_P8: pem('ec', { namedCurve: 'P-256' }),
  APP_STORE_API: `${address}/apple`,
};
const APP = { 'X-Insight-App': 'ios/1' };

describe('the money of both servers counted as one', () => {
  const { server, zero, other, ask, signUp, bases } = useTwoServers(VARS);
  // Where a request goes, by the server: the game's own, or server 1.
  const AT = ['', '/s1'];

  beforeEach(async () => {
    for (const database of await bases()) {
      const tables = ['insight_claims', 'insight_passes', 'insight_members', 'insight_renewals', 'purchase_extras', 'purchases', 'tokens_elsewhere'];
      await database.batch([...tables.map((table) => database.prepare(`DELETE FROM ${table}`)), database.prepare("DELETE FROM server_settings WHERE key LIKE 'taken%'"), database.prepare('UPDATE users SET purchases_blocked = 0')]);
    }
    Object.assign(google, { packs: new Map(), passes: new Map(), consumed: [], down: false });
    apple.clear();
  });

  // An account with a character on each server.
  async function player(login) {
    const account = await signUp(login);
    await ask('GET', '/api/s1/me', { cookie: account.cookie });
    for (const at of AT) {
      const made = await ask('POST', `/api${at}/character`, { cookie: account.cookie, body: { name: `${login[0].toUpperCase()}${login.slice(1)}`, classId: 'mage', appearance: 'female' } });
      assert.equal(made.status, 201, JSON.stringify(made.data));
    }
    return account;
  }
  const order = (at, { cookie }, packId, more = {}) => ask('POST', `/api${AT[at]}/payments/order`, { cookie, body: { packId, via: 'web', terms: true, adult: true }, ...more });
  const shop = async (at, { cookie }) => (await ask('GET', `/api${AT[at]}/payments`, { cookie })).data;
  const all = async (at, sql, ...binds) => (await (await bases())[at].prepare(sql).bind(...binds).all()).results;
  const points = async ({ id }) => Promise.all([0, 1].map(async (at) => (await all(at, 'SELECT system_points_paid AS paid FROM characters WHERE user_id = ?', id))[0].paid));
  // A purchase of somebody else, so the quarter is as full as a test needs it.
  let made = 0;
  const sold = async (at, price, { userId = 900001, paidAt = Date.now() } = {}) =>
    (await bases())[at]
      .prepare("INSERT INTO purchases (public_id, user_id, character_id, pack_id, points, price, currency, provider, status, consents, created_at, paid_at) VALUES (?, ?, 1, 'ps-2500', 2500, ?, 'PLN', 'stripe', 'paid', '{}', ?, ?)")
      .bind(`dawny-${(made += 1)}`, userId, price, paidAt, paidAt)
      .run();
  // The minute of the ten in which a cron does what the test asks of it.
  const minute = (of, span = 10) => {
    const now = Math.floor(Date.now() / 60000);
    return (now - (now % span) + of) * 60000;
  };
  const cron = async (worker, at) => worker.scheduled({ cron: '* * * * *', scheduledTime: new Date(at) });
  const event = (type, object) => {
    const body = JSON.stringify(stripe.event(type, object));
    return server.fetch('/api/payments/notify/stripe', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Stripe-Signature': stripe.signature(body) }, body });
  };
  // A database that does not answer what needs `table`.
  async function without(at, table, work) {
    const database = (await bases())[at];
    await database.prepare(`ALTER TABLE ${table} RENAME TO ${table}_away`).run();
    try {
      return await work();
    } finally {
      await database.prepare(`ALTER TABLE ${table}_away RENAME TO ${table}`).run();
    }
  }

  test("an account's limit is one: what it ordered on one server counts on the other", async () => {
    const who = await player('oszczedny');
    for (let bought = 0; bought < 6; bought += 1) assert.equal((await order(0, who, 'ps-2500')).status, 201);
    assert.equal((await shop(1, who)).spent, 6 * 6099);
    const refused = await order(1, who, 'ps-2500');
    assert.deepEqual([refused.status, refused.data.error.code], [409, 'monthly_limit']);
    assert.match(refused.data.error.message, /zostało 34,06/);
    // The one refused is not in the ledger, and nobody could pay it.
    assert.deepEqual([(await all(1, 'SELECT id FROM purchases')).length, stripe.sessions.size], [0, 6]);

    assert.equal((await order(1, who, 'ps-1000')).status, 201);
    const back = await order(0, who, 'ps-500');
    assert.deepEqual([back.status, back.data.error.code], [409, 'monthly_limit']);
    assert.match(back.data.error.message, /zostało 9,07/);
    assert.equal((await order(0, who, 'ps-250')).status, 201);
    assert.deepEqual([(await shop(0, who)).spent, (await shop(1, who)).spent], [39702, 39702]);

    // Another account has its own, and one given up on server 1 counts no more
    // once its shop is opened.
    const free = await player('rozrzutna');
    assert.equal((await order(0, free, 'ps-2500')).status, 201);
    const [{ public_id: given }] = await all(1, "SELECT public_id FROM purchases WHERE status = 'pending'");
    assert.equal((await ask('POST', '/api/s1/payments/cancel', { cookie: who.cookie, body: { orderId: given } })).status, 200);
    assert.equal((await shop(1, who)).spent, 39702 - 2499);
    assert.equal((await order(0, who, 'ps-1000')).status, 201);
  });

  test("the quarter's limit is one for the game", async () => {
    const [first, second] = [await player('pierwszy'), await player('druga')];
    // Room for one pack of 11,99 and one of 6,09, and for none of 24,99.
    await sold(1, rules.quarterLimit - 1199 - 609 - 100);
    const available = async (at, who) => (await shop(at, who)).packs.map((pack) => pack.available);
    assert.deepEqual(await available(0, first), [true, true, true, true], 'not told yet');
    await cron(other(), minute(3));
    assert.deepEqual(await available(0, first), [true, true, false, false]);
    assert.equal((await shop(0, first)).resumesAt, quarterAt(Date.now(), rules).endsAt);
    const refused = await order(0, first, 'ps-1000');
    assert.deepEqual([refused.status, refused.data.error.code], [409, 'sales_paused']);
    assert.equal((await order(0, first, 'ps-500')).status, 201);
    const there = await order(1, second, 'ps-500');
    assert.deepEqual([there.status, there.data.error.code], [409, 'sales_paused']);
    assert.equal((await order(1, second, 'ps-250')).status, 201);
    for (const at of [0, 1]) assert.equal((await order(at, first, 'ps-250')).status, 409, AT[at]);
    // The author reads how much of it the other server took.
    const author = await player('szef');
    await (await bases())[0].prepare("UPDATE users SET google_sub = 'autor' WHERE login = 'szef'").run();
    const sums = (await ask('GET', '/api/author/payments', { cookie: author.cookie })).data.quarter;
    assert.deepEqual([sums.paid, sums.waiting, sums.elsewhere], [0, 1199, rules.quarterLimit - 1199 - 100]);
  });

  test('of two orders at one moment, one on each server, never both pass where there is room for one', async () => {
    const who = await player('dwureki');
    let passed = 0;
    for (let round = 0; round < 12; round += 1) {
      for (const database of await bases()) await database.batch([database.prepare('DELETE FROM purchases'), database.prepare("DELETE FROM server_settings WHERE key LIKE 'taken%'")]);
      // 60,99 zł left of the account's 400, or of the game's quarter.
      if (round % 2) await sold(round % 4 === 1 ? 0 : 1, rules.monthlyLimit - 6099, { userId: who.id });
      else await sold(round % 4 === 0 ? 0 : 1, rules.quarterLimit - 6099);
      // As the ten minutes' telling left it.
      await cron(other(), minute(3));
      const answers = await Promise.all([order(0, who, 'ps-2500'), order(1, who, 'ps-2500'), ...(round % 3 ? [] : [order(1, who, 'ps-2500')])]);
      const good = answers.filter(({ status }) => status === 201).length;
      assert.ok(good <= 1, `round ${round}: ${answers.map(({ status }) => status)}`);
      for (const { status, data } of answers) if (status !== 201) assert.ok(['monthly_limit', 'sales_paused'].includes(data.error.code), JSON.stringify(data));
      const waiting = [...(await all(0, "SELECT 1 FROM purchases WHERE status = 'pending'")), ...(await all(1, "SELECT 1 FROM purchases WHERE status = 'pending'"))];
      assert.equal(waiting.length, good, 'only what can be paid stays in a ledger');
      passed += good;
    }
    assert.ok(passed > 0, 'and mostly one does');
  });

  test('words that come out of turn never hide what was sold later', async () => {
    const who = await player('spozniony');
    assert.equal((await order(1, who, 'ps-1000')).status, 201);
    const kept = async () => JSON.parse((await all(0, "SELECT value FROM server_settings WHERE key = 'taken_s1'"))[0].value);
    const now = await kept();
    assert.deepEqual(now.accounts, { [who.id]: 2499 });
    const late = await zero().fetch('https://door/api/taken', { method: 'POST', body: JSON.stringify({ server: '1', now: Date.now(), words: { number: now.number - 1, quarters: {}, accounts: {} } }) });
    // Answered all the same, with the game's own sums.
    assert.deepEqual([late.status, (await late.json()).accounts], [200, {}]);
    assert.deepEqual(await kept(), now);
    // Each server hears only what is meant for it.
    const status = async (worker, what) => (await worker.fetch(`https://door/api/${what}`, { method: 'POST', body: '{}' })).status;
    assert.deepEqual([await status(zero(), 'account'), await status(zero(), 'forget'), await status(zero(), 'payment-news'), await status(other(), 'taken'), await status(other(), 'token')], [404, 404, 404, 404, 404]);
  });

  test('a server that does not answer: server 1 sells nothing without the game, and the game sells on', async () => {
    const who = await player('cierpliwa');
    const sessions = stripe.sessions.size;
    await without(0, 'tokens_elsewhere', async () => assert.equal((await order(1, who, 'ps-250')).status, 201, 'nothing to do with orders'));
    await without(0, 'insight_renewals', async () => {
      const refused = await order(1, who, 'ps-250');
      assert.deepEqual([refused.status, refused.data.error], [503, { code: 'server_away', message: 'Nie udało się teraz przyjąć zamówienia. Spróbuj ponownie za chwilę.' }]);
    });
    assert.deepEqual([(await all(1, 'SELECT id FROM purchases')).length, stripe.sessions.size - sessions], [1, 1]);
    const english = { headers: { 'Accept-Language': 'en' } };
    await without(0, 'insight_renewals', async () => assert.match((await order(1, who, 'ps-250', english)).data.error.message, /^[\x20-\x7e]+$/));

    // Server 1 away: what it last said still counts.
    await sold(1, rules.monthlyLimit - 6099 - 609, { userId: who.id });
    await cron(other(), minute(3));
    await without(1, 'purchases', async () => {
      assert.equal((await order(0, who, 'ps-1000')).status, 201);
      const refused = await order(0, who, 'ps-2500');
      assert.deepEqual([refused.status, refused.data.error.code], [409, 'monthly_limit']);
    });
  });

  test("a payment on server 1 is credited there by the gateway's news to the game's one address, once", async () => {
    const who = await player('kupujaca');
    const { data } = await order(1, who, 'ps-500');
    const { form } = [...stripe.sessions.values()].at(-1);
    // Stripe's page sends the player back to the server he paid on.
    assert.match(form.success_url, /\/api\/s1\/payments\/return$/);
    const back = async (path) => (await server.fetch(path)).text();
    assert.match(await back('/api/s1/payments/return?przerwana=1'), /url=\/\?platnosc=przerwana#\/s1\/sklep\/punkty"/);
    assert.match(await back('/api/payments/return'), /url=\/#\/sklep\/punkty"/);

    const session = stripe.pay(data.orderId, Date.now());
    // Away just then, server 1 hears of it when Stripe sends the news again.
    await without(1, 'purchases', async () => assert.equal((await event('checkout.session.completed', session)).status, 500));
    assert.deepEqual(await points(who), [0, 0]);
    for (let sent = 0; sent < 2; sent += 1) assert.equal((await event('checkout.session.completed', session)).status, 200);
    assert.deepEqual(await points(who), [0, 500]);
    // An order nobody knows is taken by Stripe and changes nothing.
    assert.equal((await event('checkout.session.completed', { ...session, metadata: { order_id: 'nieznane' } })).status, 200);
    assert.deepEqual(await points(who), [0, 500]);

    // With no news at all, server 1's own cron asks Stripe.
    const second = await order(1, who, 'ps-250');
    stripe.pay(second.data.orderId, Date.now());
    await cron(other(), minute(5));
    assert.deepEqual(await points(who), [0, 750]);
    // Given back at Stripe's own panel, by its news.
    assert.equal((await event('charge.refunded', { payment_intent: session.payment_intent, refunded: true, amount: 1199, currency: 'pln' })).status, 200);
    assert.deepEqual(await points(who), [0, 250]);
  });

  test("a bank's chargeback on either server stops the account's purchases and renewals on both", async () => {
    for (const at of [0, 1]) {
      const who = await player(at ? 'sporna' : 'sporny');
      const { data } = await order(at, who, 'ps-250');
      const session = stripe.pay(data.orderId, Date.now());
      assert.equal((await event('checkout.session.completed', session)).status, 200);
      const pass = await ask('POST', `/api${AT[1 - at]}/insight/order`, { cookie: who.cookie, body: { way: 'monthly', via: 'web', terms: true, adult: true, now: true } });
      assert.equal(pass.status, 201, JSON.stringify(pass.data));
      assert.equal((await event('checkout.session.completed', stripe.pay(pass.data.orderId, Date.now()))).status, 200);
      const [renewal] = await all(1 - at, 'SELECT status, stop FROM insight_renewals WHERE user_id = ?', who.id);
      assert.deepEqual(renewal, { status: 'active', stop: null });

      const dispute = { payment_intent: session.payment_intent, amount: 609, currency: 'pln' };
      assert.equal((await event('charge.dispute.created', dispute)).status, 200);
      for (const there of [0, 1]) {
        assert.equal((await all(there, 'SELECT purchases_blocked AS blocked FROM users WHERE id = ?', who.id))[0].blocked, 1, `${at} ${there}`);
        assert.equal((await order(there, who, 'ps-250')).data.error.code, 'purchases_blocked');
      }
      assert.equal((await all(1 - at, 'SELECT stop FROM insight_renewals WHERE user_id = ?', who.id))[0].stop, 'blocked');
      assert.deepEqual(await points(who), [0, 0]);
    }
  });

  describe('a purchase in Google Play', () => {
    const buys = async (at, who, packId = 'ps-250') => (await order(at, who, packId, { body: { packId, terms: true, adult: true } })).data.orderId;
    const give = (at, { cookie }, body) => ask('POST', `/api${AT[at]}/payments/play`, { cookie, body: { sku: 'ps_250', ...body } });
    const bought = (token, more = {}) => google.packs.set(token, { productId: 'ps_250', orderId: `GPA.${token}`, purchaseState: 0, consumptionState: 0, regionCode: 'PL', ...more });
    const said = ({ status, data }) => [status, data.state, data.credited, data.elsewhere ?? false];
    const HERE = [200, 'paid', true, false];
    const THERE = [200, 'paid', false, true];

    test('credits once, on the server that had it first, whichever else it is given to', async () => {
      const who = await player('androidka');
      for (const at of [0, 1]) {
        const token = `token-pierwszy-${at}`;
        bought(token);
        assert.deepEqual(said(await give(at, who, { token, orderId: await buys(at, who) })), HERE);
        assert.deepEqual(said(await give(1 - at, who, { token })), THERE);
        assert.deepEqual(said(await give(at, who, { token })), [200, 'paid', false, false]);
      }
      assert.deepEqual(await points(who), [250, 250]);
      // Given to both at one moment, with its order lost.
      for (let round = 0; round < 6; round += 1) {
        const token = `token-obu-${round}`;
        bought(token);
        const answers = (await Promise.all([give(0, who, { token }), give(1, who, { token })])).map(said);
        assert.equal(answers.filter((one) => one[2]).length, 1, JSON.stringify(answers));
      }
      assert.equal((await points(who)).reduce((sum, one) => sum + one), 500 + 6 * 250);
      assert.equal(new Set(google.consumed).size, google.consumed.length, 'each used up once');
    });

    test('goes to the server its order is from, also when the phone is on the other', async () => {
      const who = await player('przeskakujaca');
      for (const at of [0, 1]) {
        const before = await points(who);
        const orderId = await buys(at, who);
        const token = `token-przerwany-${at}`;
        bought(token);
        // Nobody can say whose it is while the other one is away: it waits.
        await without(at, at ? 'purchases' : 'tokens_elsewhere', async () => {
          const waits = await give(1 - at, who, { token, orderId });
          assert.equal(waits.status, 502, JSON.stringify(waits.data));
        });
        assert.deepEqual(await points(who), before);
        assert.deepEqual(said(await give(1 - at, who, { token, orderId })), THERE);
        assert.deepEqual(await points(who), before.map((one, index) => one + (index === at ? 250 : 0)));
        assert.equal((await all(1 - at, 'SELECT COUNT(*) AS count FROM purchases WHERE provider_token = ?', token))[0].count, 0);
      }
    });

    test('Google silent, its token waits on the order of its own server only, and the cron credits it', async () => {
      const who = await player('czekajaca');
      const orderId = await buys(1, who);
      const lost = await buys(0, who);
      bought('token-cichy');
      google.down = true;
      // The game's own server has an order of the same pack, but not this one.
      assert.equal((await give(0, who, { token: 'token-cichy', orderId })).status, 502);
      assert.equal((await give(1, who, { token: 'token-cichy', orderId })).status, 502);
      google.down = false;
      assert.deepEqual(await all(0, 'SELECT provider_token FROM purchases WHERE public_id = ?', lost), [{ provider_token: null }]);
      for (const worker of [zero(), other()]) await cron(worker, minute(0));
      assert.deepEqual(await points(who), [0, 250]);
    });

    test('„Autorski Wgląd” works on the server it was bought on, though the phone gives it to both', async () => {
      const who = await player('ciekawska');
      const has = () => Promise.all([0, 1].map(async (at) => (await all(at, 'SELECT user_id FROM insight_members WHERE user_id = ?', who.id)).length));
      const { data } = await ask('POST', '/api/s1/insight/order', { cookie: who.cookie, body: { way: 'monthly', terms: true, adult: true, now: true } });
      assert.equal(data.sku, 'autorski_wglad');
      google.passes.set('token-wgladu', {
        regionCode: 'PL',
        subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
        acknowledgementState: 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',
        lineItems: [{ productId: 'autorski_wglad', expiryTime: new Date(Date.now() + 30 * DAY).toISOString(), latestSuccessfulOrderId: 'GPA.wglad', autoRenewingPlan: { autoRenewEnabled: true } }],
      });
      // First to the wrong one, with its order; then as the app does each hour.
      const take = (at, body) => ask('POST', `/api${AT[at]}/insight/play`, { cookie: who.cookie, body: { token: 'token-wgladu', ...body } });
      assert.deepEqual(said(await take(0, { orderId: data.orderId })), THERE);
      assert.deepEqual(await has(), [0, 1]);
      assert.deepEqual(said(await take(0)), THERE);
      assert.deepEqual(said(await take(1)), [200, 'paid', false, false]);
      assert.deepEqual([await has(), (await all(0, 'SELECT id FROM purchases')).length], [[0, 1], 0]);
      // Its renewals to come are counted in the game's own quarters.
      await cron(other(), minute(3));
      const [{ value }] = await all(0, "SELECT value FROM server_settings WHERE key = 'taken_s1'");
      const quarter = quarterAt(Date.now(), rules);
      const { quarters } = JSON.parse(value);
      assert.deepEqual(Object.keys(quarters).map(Number).sort(), [quarter.startsAt, quarter.endsAt].sort());
      assert.ok(quarters[quarter.endsAt] >= 2 * 4999, value);
    });
  });

  test('a renewal is ended a week ahead where the game has filled the quarter it falls in', async () => {
    const who = await player('odnawiajaca');
    const { data } = await ask('POST', '/api/s1/insight/order', { cookie: who.cookie, body: { way: 'monthly', via: 'web', terms: true, adult: true, now: true } });
    assert.equal((await event('checkout.session.completed', stripe.pay(data.orderId, Date.now()))).status, 200);
    const now = minute(37, 60);
    const due = now + 2 * DAY;
    const quarter = quarterAt(due, rules);
    await (await bases())[1].prepare('UPDATE insight_renewals SET next_at = ?, look_at = NULL').bind(due).run();
    const stop = async () => (await all(1, 'SELECT stop FROM insight_renewals'))[0].stop;
    await cron(other(), now);
    assert.equal(await stop(), null);
    // The payment of server 1 falls in this quarter, or in the next one; the
    // game's own takes all of that one with what it has sold or is to renew.
    const full = JSON.stringify({ number: 9e15, quarters: { [quarter.startsAt]: rules.quarterLimit }, accounts: {} });
    if (quarter.startsAt === quarterAt(now, rules).startsAt) await sold(0, rules.quarterLimit);
    else await (await bases())[1].prepare("INSERT OR REPLACE INTO server_settings (key, value) VALUES ('taken_s0', ?)").bind(full).run();
    await cron(other(), now);
    assert.equal(await stop(), 'quarter');
  });

  test("a purchase at Apple goes to its order's server, and the phone is done with it", async () => {
    const who = await player('jablkowa');
    const buys = async (at) => (await order(at, who, 'ps-500', { headers: APP, body: { packId: 'ps-500', terms: true, adult: true } })).data;
    const give = (at, transaction) => ask('POST', `/api${AT[at]}/payments/app-store`, { cookie: who.cookie, headers: APP, body: { transaction } });
    const bought = (number, mark) => apple.set(number, { transactionId: number, bundleId: 'com.insightrpg.app', productId: 'ps_500', type: 'Consumable', appAccountToken: mark, environment: 'Production', price: 12990, currency: 'PLN', storefront: 'POL' });
    for (const at of [0, 1]) {
      const { mark } = await buys(at);
      const number = `70${at}`;
      bought(number, mark);
      await without(at, 'purchases', async () => assert.equal((await give(1 - at, number)).status, 503));
      const before = await points(who);
      const first = await give(1 - at, number);
      assert.deepEqual([first.status, first.data.state, first.data.credited, first.data.elsewhere], [200, 'paid', false, true]);
      const again = await give(at, number);
      assert.deepEqual([again.data.state, again.data.credited], ['paid', false]);
      assert.deepEqual(await points(who), before.map((one, index) => one + (index === at ? 500 : 0)));
    }
    // One with no order of ours, given to both, is credited where it came first.
    bought('710');
    assert.equal((await give(1, '710')).data.credited, true);
    assert.equal((await give(0, '710')).data.elsewhere, true);
    // Apple's news of a purchase of server 1 comes to the game's address too.
    apple.get('701').revocationDate = Date.now();
    const news = { signedPayload: signed({ notificationType: 'REFUND', data: { environment: 'Production', signedTransactionInfo: signed({ transactionId: '701' }) } }) };
    assert.equal((await ask('POST', '/api/payments/notify/app-store', { body: news })).status, 200);
    assert.deepEqual(await points(who), [500, 500]);
  });
});
