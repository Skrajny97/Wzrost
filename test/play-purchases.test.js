// The purchases Google Play has that the server did not credit yet
// (play-billing.js), given to the server as the game starts, when the player
// comes back to it (app.js) and as the Kup Punkty Systemu page opens: the
// order kept for its product goes with it and is forgotten once paid, only
// the points this round credited are counted, a purchase Google waits for
// and a refusal are told, and a second ask while a round runs gets that
// round. On just enough of a page (helpers/narrator-page.js).

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();
// Google's list of the purchases not consumed, and the server's answer to
// each token.
let purchases = [];
let answers = {};
const posts = [];
const stored = new Map();
let kept;
before(async () => {
  await page.ready;
  kept = { fetch: globalThis.fetch, localStorage: globalThis.localStorage };
  globalThis.window.getDigitalGoodsService = async () => ({ getDetails: async () => [], listPurchases: async () => purchases });
  globalThis.localStorage = { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value), removeItem: (key) => stored.delete(key) };
  globalThis.fetch = async (path, options = {}) => {
    const body = options.body ? JSON.parse(options.body) : null;
    posts.push({ path: String(path), body });
    const answer = answers[body?.token] ?? { status: 200, body: { state: 'paid', credited: false } };
    return new Response(JSON.stringify(answer.body), { status: answer.status });
  };
});
after(() => {
  globalThis.fetch = kept.fetch;
  globalThis.localStorage = kept.localStorage;
  if (globalThis.window) delete globalThis.window.getDigitalGoodsService;
});

test('the order kept goes with its product’s purchase and is forgotten once paid; only the points credited now count', async () => {
  const { settlePlayPurchases } = await import('../src/client/play-billing.js');
  stored.set('insight-play-order', JSON.stringify({ orderId: 'o-7', sku: 'ps_500' }));
  purchases = [
    { itemId: 'ps_250', purchaseToken: 'token-stary' },
    { itemId: 'ps_500', purchaseToken: 'token-nowy' },
  ];
  answers = {
    'token-stary': { status: 200, body: { state: 'paid', credited: false, purchase: { points: 250 } } },
    'token-nowy': { status: 200, body: { state: 'paid', credited: true, purchase: { points: 500 } } },
  };
  posts.length = 0;
  const result = await settlePlayPurchases();
  assert.deepEqual(posts, [
    { path: '/api/payments/play', body: { token: 'token-stary', sku: 'ps_250' } },
    { path: '/api/payments/play', body: { token: 'token-nowy', sku: 'ps_500', orderId: 'o-7' } },
  ]);
  assert.deepEqual(result, { paid: 2, credited: 1, points: 500, waiting: false, failed: null });
  assert.equal(stored.has('insight-play-order'), false);
});

test("a purchase made on the game's other server is told, and brings nothing here", async () => {
  const { settlePlayPurchases } = await import('../src/client/play-billing.js');
  stored.set('insight-play-order', JSON.stringify({ orderId: 'o-tam', sku: 'ps_250' }));
  purchases = [{ itemId: 'ps_250', purchaseToken: 'token-tam' }];
  answers = { 'token-tam': { status: 200, body: { state: 'paid', credited: false, elsewhere: true, purchase: null } } };
  assert.deepEqual(await settlePlayPurchases(), { paid: 1, credited: 0, points: 0, waiting: false, failed: null, elsewhere: true });
  assert.equal(stored.has('insight-play-order'), false);
});

test('a purchase Google waits for and one the server could not confirm are told; a second ask while a round runs gets it', async () => {
  const { settlePlayPurchases } = await import('../src/client/play-billing.js');
  stored.set('insight-play-order', JSON.stringify({ orderId: 'o-8', sku: 'ps_1000' }));
  purchases = [
    { itemId: 'ps_250', purchaseToken: 'token-czeka' },
    { itemId: 'ps_1000', purchaseToken: 'token-blad' },
  ];
  answers = {
    'token-czeka': { status: 200, body: { state: 'pending', credited: false } },
    'token-blad': { status: 502, body: { error: { code: 'gateway_error', message: 'Google Play nie odpowiada. Spróbuj za chwilę.' } } },
  };
  posts.length = 0;
  const first = settlePlayPurchases();
  assert.equal(settlePlayPurchases(), first);
  const result = await first;
  assert.equal(posts.length, 2);
  assert.equal(result.paid, 0);
  assert.equal(result.points, 0);
  assert.equal(result.waiting, true);
  assert.match(result.failed.message, /Google Play nie odpowiada/);
  // The order not paid yet stays for the next round.
  assert.equal(JSON.parse(stored.get('insight-play-order')).orderId, 'o-8');
  // A round over, the next ask is a new one: nothing in Google's list, nothing sent.
  posts.length = 0;
  purchases = [];
  assert.deepEqual(await settlePlayPurchases(), { paid: 0, credited: 0, points: 0, waiting: false, failed: null });
  assert.equal(posts.length, 0);
});
