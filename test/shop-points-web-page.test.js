// The Kup Punkty Systemu page in a browser, where the server has Stripe's
// way for the account (1589 B; screens/shop-points.js, play-billing.js): the
// pack is paid on Stripe's page, the order saying so; back from it unpaid,
// the order the player went to pay is closed and the mark taken off the
// address; and in the app from the Sklep Play the page never offers Stripe
// nor names it, also after a reload of the app's page. On just enough of a
// page (helpers/narrator-page.js).

import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const shop = {
  provider: 'google-play',
  web: 'stripe',
  currency: 'PLN',
  packs: [{ id: 'ps-250', points: 250, price: 609, playId: 'ps_250', available: true }],
  purchases: [],
  adultOnly: true,
  monthlyLimit: 40000,
  limitDays: 30,
  spent: 0,
  withdrawalDays: 14,
  blocked: false,
  resumesAt: null,
};
const sent = [];
const assigned = [];
const replaced = [];
const stored = new Map();
let kept;
before(async () => {
  await page.ready;
  kept = { fetch: globalThis.fetch, location: globalThis.location, history: globalThis.history, sessionStorage: globalThis.sessionStorage };
  globalThis.sessionStorage = {
    getItem: (key) => stored.get(key) ?? null,
    setItem: (key, value) => stored.set(key, String(value)),
    removeItem: (key) => stored.delete(key),
  };
  globalThis.history = { replaceState: (...args) => replaced.push(args[2]) };
  const answers = { '/api/payments': shop, '/api/payments/order': { orderId: 'o-1', url: 'https://checkout.stripe.com/c/pay/cs_test_1', sku: null } };
  globalThis.fetch = async (path, options = {}) => {
    sent.push({ method: options.method ?? 'GET', path: String(path), body: options.body ? JSON.parse(options.body) : null });
    return new Response(JSON.stringify(answers[String(path)] ?? {}), { status: 200 });
  };
});
after(() => {
  for (const [name, value] of Object.entries(kept)) {
    if (value === undefined) delete globalThis[name];
    else globalThis[name] = value;
  }
  delete globalThis.document?.referrer;
});
beforeEach(() => {
  sent.length = 0;
  assigned.length = 0;
  replaced.length = 0;
  stored.clear();
  page.toastBox.replaceChildren();
  globalThis.location = { hash: '#/sklep/punkty', pathname: '/', search: '', assign: (url) => assigned.push(url) };
  globalThis.document.referrer = '';
});

// A node's words, with the narrow spaces of the money's format as plain ones.
const words = (node) => node.textContent.replace(/\s/g, ' ');

let mounted;
async function open() {
  globalThis.document.body.replaceChildren();
  page.state.character = { name: 'Kupująca', level: 30, classLevel: 30, systemPoints: 0, features: [] };
  const { mountShopPoints } = await import('../src/client/screens/shop-points.js');
  const screen = globalThis.document.createElement('main');
  globalThis.document.body.append(screen);
  mounted = mountShopPoints(screen);
  await settled();
  await settled();
  return screen;
}

test("in a browser the pack is paid on Stripe's page, and the order says so", async () => {
  const screen = await open();
  assert.match(words(screen), /Płacisz na stronie Stripe: kartą, BLIK-iem, Apple Pay albo Google Pay\./);
  screen.find((node) => node.classList.contains('points-pack'))[0].click();
  for (const id of ['points-terms', 'points-adult']) {
    const box = screen.find((node) => node.getAttribute('id') === id)[0];
    box.checked = true;
    box.dispatchEvent({ type: 'change' });
  }
  const buy = screen.find((node) => node.classList.contains('points-buy'))[0];
  assert.equal(words(buy), 'Kupuję i płacę 6,09 zł');
  buy.click();
  await settled();
  const order = sent.find((one) => one.method === 'POST');
  assert.deepEqual(order, { method: 'POST', path: '/api/payments/order', body: { packId: 'ps-250', terms: true, adult: true, via: 'web' } });
  assert.deepEqual(assigned, ['https://checkout.stripe.com/c/pay/cs_test_1']);
  // Kept for the way back from Stripe's page.
  assert.equal(JSON.parse(stored.get('insight-payment')).orderId, 'o-1');
});

test("back from Stripe's page unpaid: the order is closed, the mark taken off the address", async () => {
  globalThis.location.search = '?platnosc=przerwana';
  stored.set('insight-payment', JSON.stringify({ orderId: 'o-7', at: Date.now() }));
  await open();
  assert.deepEqual(replaced, ['/#/sklep/punkty']);
  assert.deepEqual(
    sent.filter((one) => one.method === 'POST'),
    [{ method: 'POST', path: '/api/payments/cancel', body: { orderId: 'o-7' } }],
  );
  assert.equal(stored.has('insight-payment'), false);
  assert.match(words(page.toastBox), /Płatność przerwana\. Zamówienie anulowane\./);
  // The page loads after it, with the order closed.
  assert.ok(sent.some((one) => one.method === 'GET' && one.path === '/api/payments'));
});

test('a purchase of the iPhone app shows what Apple took for it, and no price while Apple has not said it', async () => {
  const at = { points: 250, createdAt: Date.now(), closedAt: null, provider: 'app-store' };
  shop.purchases = [
    { ...at, id: 'a-1', status: 'paid', price: 149, currency: 'EUR', paidAt: Date.now() },
    { ...at, id: 'a-2', status: 'pending', price: null, currency: null, paidAt: null },
    { ...at, id: 's-1', status: 'paid', price: 609, currency: 'PLN', paidAt: Date.now(), provider: 'stripe' },
  ];
  try {
    const screen = await open();
    const rows = screen.find((node) => node.classList.contains('points-history-row')).map(words);
    assert.deepEqual(rows.map((row) => /1,49 €|6,09 zł/.exec(row)?.[0] ?? null), ['1,49 €', null, '6,09 zł']);
    assert.match(words(screen.find((node) => node.classList.contains('points-waiting'))[0]), /Punktów Systemu\. Pojawią się tu same, zwykle w kilka sekund/);
    assert.doesNotMatch(words(screen), /null|NaN/);
  } finally {
    // The page left, it looks no more for the payment that waits.
    mounted.unmount();
    shop.purchases = [];
  }
});

test('in the app from the Sklep Play the page neither offers Stripe nor names it, also after a reload', async () => {
  globalThis.document.referrer = 'android-app://com.insightrpg.app/';
  let screen = await open();
  assert.doesNotMatch(words(screen), /Stripe/);
  assert.equal(screen.find((node) => node.classList.contains('points-buy')).length, 0);
  // A reload of the app's page loses its referrer; the tab remembers.
  globalThis.document.referrer = '';
  screen = await open();
  assert.doesNotMatch(words(screen), /Stripe/);
  assert.equal(screen.find((node) => node.classList.contains('points-buy')).length, 0);
});
