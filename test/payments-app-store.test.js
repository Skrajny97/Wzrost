// Punkty Systemu bought in the iPhone app through Apple (src/server/
// app-store.js, payments.js; stage 3), against a stand-in for Apple's
// server: credited once and only by Apple's word, to the order the purchase
// was made for; given back, taken back; a tester's free purchases limited;
// and nothing of the other ways shown there. The key is made here, the ids
// are made up.

import assert from 'node:assert/strict';
import { generateKeyPairSync, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { after, beforeEach, describe, test } from 'node:test';

import { orderMark, orderOfMark } from '../src/server/app-store.js';
import { useServer } from './helpers/server.js';

const APP = { 'X-Insight-App': 'ios/1' };
const BUNDLE = 'com.insightrpg.app';
const key = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const part = (claims) => `${Buffer.from('{"alg":"ES256"}').toString('base64url')}.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.x`;

// Apple's store and its sandbox: the purchases each knows, by number.
const apple = { store: new Map(), sandbox: new Map(), asked: [], down: false };
const http = createServer((request, response) => {
  const send = (status, data) => response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(data));
  apple.asked.push({ path: request.url, authorization: request.headers.authorization });
  if (apple.down) return send(500, { errorCode: 5000000 });
  const books = request.url.startsWith('/sandbox') ? apple.sandbox : apple.store;
  const found = books.get(request.url.split('/').at(-1));
  return found ? send(200, { signedTransactionInfo: part(found) }) : send(404, { errorCode: 4040010, errorMessage: 'Transaction id not found.' });
});
await new Promise((resolve) => http.listen(0, '127.0.0.1', resolve));
after(() => http.close());

const RULES = JSON.parse(readFileSync(new URL('../data/payments.json', import.meta.url), 'utf8'));
const VARS = {
  PAYMENTS: '',
  PAYMENTS_APP: 'app-store',
  APP_STORE_API: `http://127.0.0.1:${http.address().port}`,
  ASC_ISSUER_ID: 'made-up-issuer',
  APPLE_IAP_KEY_ID: 'made-up-key',
  APPLE_IAP_KEY_P8: key.privateKey.export({ type: 'pkcs8', format: 'pem' }),
  AUTHOR_LOGINS: 'szef',
};

test('an order’s number goes with the purchase as a UUID and comes back, and no other UUID names an order', () => {
  const order = '0123456789abcdef01234567';
  assert.equal(orderMark(order), '01234567-89ab-cdef-0123-456700000000');
  assert.equal(orderOfMark(orderMark(order).toUpperCase()), order);
  for (const other of [null, '', 'x', '01234567-89ab-cdef-0123-456789abcdef']) assert.equal(orderOfMark(other), null);
});

const tools = ({ server, db }) => {
  const ask = async (method, path, { cookie, body, headers = APP } = {}) => {
    const response = await server.fetch(path, { method, headers: { ...headers, ...(cookie && { Cookie: cookie }), ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
    return { status: response.status, data: await response.json() };
  };
  const first = async (text, ...binds) => (await db()).prepare(text).bind(...binds).first();
  return { ask, first, sql: async (text, ...binds) => (await db()).prepare(text).bind(...binds).run() };
};

describe('Punkty Systemu in the iPhone app', () => {
  const setup = useServer(VARS);
  const { ask, first, sql } = tools(setup);
  const { call, signUp } = setup;
  beforeEach(() => {
    apple.store.clear();
    apple.sandbox.clear();
    apple.asked.length = 0;
    apple.down = false;
  });

  const player = async (name) => {
    const { cookie } = await signUp(name.toLowerCase());
    await call('POST', '/api/character', { cookie, body: { name, classId: 'mage', appearance: 'female' } });
    return cookie;
  };
  const order = async (cookie, packId = 'ps-500') => ask('POST', '/api/payments/order', { cookie, body: { packId, terms: true, adult: true } });
  let numbers = 1000;
  // What Apple writes down of a purchase in the sheet.
  function bought(mark, { product = 'ps_500', books = apple.store, ...more } = {}) {
    const number = String((numbers += 1));
    books.set(number, { transactionId: number, originalTransactionId: number, bundleId: BUNDLE, productId: product, type: 'Consumable', quantity: 1, appAccountToken: mark, environment: books === apple.store ? 'Production' : 'Sandbox', price: 12990, currency: 'PLN', storefront: 'POL', ...more });
    return number;
  }
  const give = (cookie, transaction) => ask('POST', '/api/payments/app-store', { cookie, body: { transaction } });
  const points = async (name) => (await first('SELECT system_points AS points, system_points_paid AS paid FROM characters WHERE name = ?', name));
  const freeOnes = (status) => first("SELECT COUNT(*) AS count FROM purchases WHERE sandbox = 1 AND status = ?", status);
  const news = (number, type = 'REFUND', environment = 'Production') =>
    ask('POST', '/api/payments/notify/app-store', { headers: {}, body: { signedPayload: part({ notificationType: type, data: { bundleId: BUNDLE, environment, signedTransactionInfo: part({ transactionId: number }) } }) } });

  test('a pack is bought for an order and credited once, whatever is sent how many times', async () => {
    const cookie = await player('Kupiec');
    const shop = (await ask('GET', '/api/payments', { cookie })).data;
    assert.deepEqual([shop.provider, shop.web], ['app-store', null]);
    const made = await order(cookie);
    assert.deepEqual([made.status, made.data.sku, made.data.url], [201, 'ps_500', null]);
    const before = await points('Kupiec');
    const number = bought(made.data.mark);
    const answers = await Promise.all([give(cookie, number), give(cookie, number), give(cookie, number)]);
    assert.ok(answers.every((one) => one.data.state === 'paid' || one.data.error?.code === 'busy'), JSON.stringify(answers.map((one) => one.data.error ?? one.data.state)));
    await give(cookie, number);
    const now = await points('Kupiec');
    assert.deepEqual([now.points - before.points, now.paid - before.paid], [500, 500]);
    const row = await first('SELECT * FROM purchases WHERE public_id = ?', made.data.orderId);
    assert.deepEqual([row.status, row.provider, row.provider_token, row.price, row.charged, row.charged_currency, row.storefront, row.sandbox], ['paid', 'app-store', `apple:${number}`, 1199, 12990, 'PLN', 'POL', 0]);
    // Under the app's own terms (legal/iphone), not the website's.
    assert.equal(JSON.parse(row.consents).terms, RULES.appTermsVersion);
    // Asked with a signature of the game's key, for this app.
    const [head, claims, signature] = apple.asked[0].authorization.replace('Bearer ', '').split('.');
    assert.deepEqual(JSON.parse(Buffer.from(head, 'base64url')), { alg: 'ES256', kid: 'made-up-key', typ: 'JWT' });
    const { iss, aud, bid } = JSON.parse(Buffer.from(claims, 'base64url'));
    assert.deepEqual([iss, aud, bid], ['made-up-issuer', 'appstoreconnect-v1', BUNDLE]);
    assert.ok(verify('sha256', Buffer.from(`${head}.${claims}`), { key: key.publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')));
  });

  test('what Apple does not know, or sold for another app or another thing, gives nothing', async () => {
    const cookie = await player('Oszust');
    const { mark } = (await order(cookie)).data;
    const before = await points('Oszust');
    assert.equal((await give(cookie, '999')).data.error.code, 'invalid_purchase');
    for (const odd of [{ bundleId: 'com.example.other' }, { product: 'ps_1' }, { type: 'Non-Consumable' }]) assert.equal((await give(cookie, bought(mark, odd))).data.error.code, 'invalid_purchase');
    for (const odd of ['', '1/../2', 'abc', null]) assert.equal((await give(cookie, odd)).data.error.code, 'invalid_token');
    apple.down = true;
    assert.equal((await give(cookie, bought(mark))).status, 502);
    assert.deepEqual(await points('Oszust'), before);
  });

  test('a purchase goes to the account it was made for, whoever is signed in on the phone when it arrives', async () => {
    const [buyer, other] = [await player('Kupujaca'), await player('Innagra')];
    const { mark } = (await order(buyer)).data;
    const [mine, theirs] = [await points('Kupujaca'), await points('Innagra')];
    const number = bought(mark);
    const answer = (await give(other, number)).data;
    assert.deepEqual(answer, { state: 'paid', credited: false, purchase: null }, 'the app may finish it, and learns nothing more');
    assert.equal((await points('Kupujaca')).points - mine.points, 500);
    assert.deepEqual(await points('Innagra'), theirs);
  });

  test('a purchase cannot turn into a dearer order, and one with no order of ours still gives its points', async () => {
    const cookie = await player('Sprytny');
    const { mark, orderId } = (await order(cookie, 'ps-2500')).data;
    const before = await points('Sprytny');
    await give(cookie, bought(mark, { product: 'ps_250' }));
    assert.equal((await points('Sprytny')).points - before.points, 250, 'what was bought, not what was ordered');
    assert.equal((await first('SELECT status FROM purchases WHERE public_id = ?', orderId)).status, 'pending');
    assert.equal((await give(cookie, bought(undefined))).data.credited, true);
    assert.equal((await points('Sprytny')).points - before.points, 750);
  });

  test('money given back at Apple takes the points back: by its news, or by the day’s own look when the news is lost', async () => {
    const cookie = await player('Zwrot');
    const before = await points('Zwrot');
    const numbers = [];
    for (let index = 0; index < 2; index += 1) {
      const number = bought((await order(cookie)).data.mark);
      await give(cookie, number);
      numbers.push(number);
    }
    assert.equal((await points('Zwrot')).points - before.points, 1000);
    // News that Apple itself does not confirm changes nothing.
    assert.equal((await news(numbers[0])).status, 200);
    assert.equal((await points('Zwrot')).points - before.points, 1000);
    for (const number of numbers) apple.store.get(number).revocationDate = Date.now();
    assert.equal((await news(numbers[0])).status, 200);
    assert.equal((await points('Zwrot')).points - before.points, 500);
    await news(numbers[0]);
    assert.equal((await points('Zwrot')).points - before.points, 500, 'the same news twice takes them once');
    const { id } = await first('SELECT id FROM purchases WHERE provider_token = ?', `apple:${numbers[1]}`);
    const worker = setup.server.getWorker();
    const hour = 3600000;
    const start = Math.floor(Date.now() / (24 * hour)) * 24 * hour + 24 * hour;
    await worker.scheduled({ cron: '* * * * *', scheduledTime: new Date(start + (id % 24) * hour + 25 * 60000) });
    assert.deepEqual(await points('Zwrot'), before);
  });

  test('news of a purchase the game does not have asks Apple nothing', async () => {
    assert.equal((await news('123456')).status, 200);
    // Apple's trial notice, of no purchase, is taken too (tools/app-store.mjs,
    // "refunds").
    const trial = { headers: {}, body: { signedPayload: part({ notificationType: 'TEST', data: { bundleId: BUNDLE, environment: 'Sandbox' } }) } };
    assert.equal((await ask('POST', '/api/payments/notify/app-store', trial)).status, 200);
    assert.equal((await ask('POST', '/api/payments/notify/app-store', { headers: {}, body: { signedPayload: 'nonsense' } })).status, 200);
    assert.deepEqual(apple.asked, []);
  });

  test('a tester buys for free, marked so and counted by no limit, a few times and no more', async () => {
    const cookie = await player('Tester');
    const before = await points('Tester');
    const states = [];
    for (let index = 0; index < 8; index += 1) states.push((await give(cookie, bought((await order(cookie, 'ps-250')).data.mark, { product: 'ps_250', books: apple.sandbox }))).data.state);
    assert.deepEqual(states, [...Array(6).fill('paid'), 'limit', 'limit']);
    assert.equal((await points('Tester')).points - before.points, 1500);
    assert.equal((await ask('GET', '/api/payments', { cookie })).data.spent, 0);
    // The same number bought in the real store is another purchase.
    const number = bought((await order(cookie)).data.mark);
    apple.sandbox.set(number, { ...apple.store.get(number), environment: 'Sandbox' });
    assert.equal((await give(cookie, number)).data.credited, true);
    assert.equal((await first('SELECT sandbox FROM purchases WHERE provider_token = ?', `apple:${number}`)).sandbox, 0);
  });

  test('a tester who spends the points and gets the free purchase back does not buy again for it', async () => {
    const cookie = await player('Sprytnatesterka');
    const buyFree = async () => {
      const number = bought((await order(cookie, 'ps-2500')).data.mark, { product: 'ps_2500', books: apple.sandbox });
      return { number, state: (await give(cookie, number)).data.state };
    };
    const taken = [];
    for (let index = 0; index < 6; index += 1) taken.push(await buyFree());
    assert.deepEqual(taken.map((one) => one.state), Array(6).fill('paid'));
    // Everything spent, then the money of all six given back at Apple.
    await sql("UPDATE characters SET system_points = 0, system_points_paid = 0 WHERE name = 'Sprytnatesterka'");
    for (const { number } of taken) {
      apple.sandbox.get(number).revocationDate = Date.now();
      await news(number, 'REFUND', 'Sandbox');
    }
    assert.equal((await freeOnes('refunded')).count, 6);
    assert.equal((await buyFree()).state, 'limit');
    assert.equal((await points('Sprytnatesterka')).points, 0);
  });

  test('Apple’s own price is taken as it is, in any country, and is the one the player sees', async () => {
    const cookie = await player('Zagranica');
    const seen = async (orderId) => {
      const { price, currency, status } = (await ask('GET', '/api/payments', { cookie })).data.purchases.find((one) => one.id === orderId);
      return [status, price, currency];
    };
    // 250 points: 6,09 zł in data/payments.json, and at Apple 6,00 zł in
    // Poland, 1,49 EUR in Germany, 200 yen (Apple counts in thousandths).
    // One of them says no price at all.
    const pack = RULES.packs.find((one) => one.playId === 'ps_250');
    assert.equal(pack.price, 609);
    const before = await points('Zagranica');
    const cases = [
      [{ price: 6000, currency: 'PLN', storefront: 'POL' }, 600, 'PLN'],
      [{ price: 1490, currency: 'EUR', storefront: 'DEU' }, 149, 'EUR'],
      [{ price: 200000, currency: 'JPY', storefront: 'JPN' }, 20000, 'JPY'],
      [{ price: undefined, currency: undefined, storefront: 'USA' }, null, null],
    ];
    for (const [apples, price, currency] of cases) {
      const { orderId, mark } = (await order(cookie, 'ps-250')).data;
      // Ours is never shown for it, not even before Apple's is known.
      assert.deepEqual(await seen(orderId), ['pending', null, null]);
      const { state, purchase } = (await give(cookie, bought(mark, { product: 'ps_250', ...apples }))).data;
      assert.deepEqual([state, purchase.price, purchase.currency], ['paid', price, currency]);
      assert.deepEqual(await seen(orderId), ['paid', price, currency]);
      // The books keep the pack's own beside it, for the limits.
      assert.deepEqual(await first('SELECT price, currency FROM purchases WHERE public_id = ?', orderId), { price: 609, currency: 'PLN' });
    }
    const now = await points('Zagranica');
    assert.equal(now.paid - before.paid, cases.length * 250);
    assert.equal((await ask('GET', '/api/payments', { cookie })).data.spent, cases.length * 609);
  });

  // No limit of purchases since 29.12.2026.
  test('an account buys there as much as it wants', async () => {
    const cookie = await player('Bogacz');
    for (let index = 0; index < 6; index += 1) await give(cookie, bought((await order(cookie, 'ps-2500')).data.mark, { product: 'ps_2500' }));
    assert.equal((await order(cookie, 'ps-2500')).status, 201);
    assert.equal((await ask('GET', '/api/payments', { cookie })).data.spent, 7 * 6099);
  });

  test('the app shows no purchase of another way, and the money of its own comes back through Apple only', async () => {
    const cookie = await player('Historia');
    await sql("INSERT INTO purchases (public_id, user_id, character_id, pack_id, points, price, currency, provider, status, consents, created_at, paid_at) SELECT 'stary', user_id, id, 'ps-250', 250, 609, 'PLN', 'stripe', 'paid', '{}', ?, ? FROM characters WHERE name = 'Historia'", Date.now(), Date.now());
    const { orderId, mark } = (await order(cookie)).data;
    await give(cookie, bought(mark));
    const { purchases } = (await ask('GET', '/api/payments', { cookie })).data;
    assert.deepEqual(purchases.map((one) => one.id), [orderId]);
    assert.equal((await ask('POST', '/api/payments/withdraw', { cookie, body: { orderId } })).data.error.code, 'apple_refund');
    assert.equal((await first('SELECT status FROM purchases WHERE public_id = ?', orderId)).status, 'paid');
  });

  test('a browser neither buys through Apple nor gives purchases of Apple’s', async () => {
    const cookie = await player('Przegladarka');
    const { mark } = (await order(cookie)).data;
    assert.equal((await ask('GET', '/api/payments', { cookie, headers: {} })).status, 404);
    assert.equal((await ask('POST', '/api/payments/app-store', { cookie, headers: {}, body: { transaction: bought(mark) } })).status, 404);
  });
});

for (const [why, vars] of Object.entries({ 'without PAYMENTS_APP': { PAYMENTS_APP: '' }, 'without the key': { APPLE_IAP_KEY_P8: '' }, 'for the author’s accounts only': { PAYMENTS_APP_FOR: 'authors' } })) {
  describe(why, () => {
    const setup = useServer({ ...VARS, ...vars });
    const { ask, sql } = tools(setup);
    test('the app has no purchase', async () => {
      const { cookie } = await setup.signUp('gracz');
      await setup.call('POST', '/api/character', { cookie, body: { name: 'Gracz', classId: 'mage', appearance: 'female' } });
      assert.equal((await ask('GET', '/api/payments', { cookie })).status, 404);
      if (!vars.PAYMENTS_APP_FOR) return;
      const { cookie: author } = await setup.signUp('szef');
      await setup.call('POST', '/api/character', { cookie: author, body: { name: 'Szefowa', classId: 'mage', appearance: 'female' } });
      await sql("UPDATE users SET google_sub = 'szef' WHERE login = 'szef'");
      assert.equal((await ask('GET', '/api/payments', { cookie: author })).status, 200);
    });
  });
}
