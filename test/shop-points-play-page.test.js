// The Kup Punkty Systemu page in the app (screens/shop-points.js) when
// Google Play's window does not open on the first tap (the author's first
// test purchase, 1.12.2026): the order written stays, the toast says why,
// and the button opens the window at once on a second tap, with no wait
// for the server before it; the purchase then goes to the server as
// before. A second refusal closes the order. On just enough of a page
// (helpers/narrator-page.js).

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const shop = {
  provider: 'google-play',
  currency: 'PLN',
  packs: [{ id: 'ps-250', points: 250, price: 499, playId: 'ps_250', available: true }],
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
// What Google Play's window does at each show(): an error to throw, or a
// purchase's token.
let windows = [];
// The server's answer to the purchase's token.
let played = { status: 200, body: { state: 'paid' } };
// Google's list of the purchases not consumed as the page opens.
let unfinished = [];
let kept;
before(async () => {
  await page.ready;
  kept = { fetch: globalThis.fetch, PaymentRequest: globalThis.PaymentRequest };
  globalThis.window.getDigitalGoodsService = async () => ({
    getDetails: async (ids) => ids.map((itemId) => ({ itemId, price: { currency: 'PLN', value: '4.99' } })),
    listPurchases: async () => unfinished,
  });
  globalThis.PaymentRequest = class {
    async show() {
      const next = windows.shift();
      if (next instanceof Error) throw next;
      return { details: { purchaseToken: next }, complete: async () => {} };
    }
  };
  const answers = { '/api/payments': shop, '/api/payments/order': { orderId: 'o-1', sku: 'ps_250', url: null } };
  globalThis.fetch = async (path, options = {}) => {
    sent.push({ method: options.method ?? 'GET', path: String(path), body: options.body ? JSON.parse(options.body) : null });
    if (String(path) === '/api/payments/play') return new Response(JSON.stringify(played.body), { status: played.status });
    return new Response(JSON.stringify(answers[String(path)] ?? {}), { status: 200 });
  };
});
after(() => {
  globalThis.fetch = kept.fetch;
  globalThis.PaymentRequest = kept.PaymentRequest;
  if (globalThis.window) delete globalThis.window.getDigitalGoodsService;
});

const refusal = (name, message) => Object.assign(new Error(message), { name });
// A node's words, with the narrow spaces of the money's format as plain ones.
const words = (node) => node.textContent.replace(/\s/g, ' ');

// The page with the pack chosen and both ticks given: its buy button.
async function ready() {
  globalThis.document.body.replaceChildren();
  page.state.character = { name: 'Kupująca', level: 30, classLevel: 30, systemPoints: 0, features: [] };
  const { mountShopPoints } = await import('../src/client/screens/shop-points.js');
  const screen = globalThis.document.createElement('main');
  globalThis.document.body.append(screen);
  mountShopPoints(screen);
  await settled();
  screen.find((node) => node.classList.contains('points-pack'))[0].click();
  for (const id of ['points-terms', 'points-adult']) {
    const box = screen.find((node) => node.getAttribute('id') === id)[0];
    box.checked = true;
    box.dispatchEvent({ type: 'change' });
  }
  const buy = () => screen.find((node) => node.classList.contains('points-buy'))[0];
  return { buy, label: () => words(buy()) };
}

test('a window that does not open on the first tap opens on the second, and the purchase goes to the server', async () => {
  sent.length = 0;
  windows = [refusal('SecurityError', 'PaymentRequest.show() requires transient user activation'), 'token-1'];
  const { buy, label } = await ready();
  assert.equal(label(), 'Kupuję i płacę 4,99 zł');
  buy().click();
  await settled();
  // The order stays, the toast says why, the button opens the window.
  assert.match(words(page.toastBox), /nie otworzyło\. Stuknij „Otwórz Google Play”\. \(SecurityError: PaymentRequest\.show\(\) requires transient user activation\)/);
  assert.equal(label(), 'Otwórz Google Play (4,99 zł)');
  assert.deepEqual(sent.filter((one) => one.method === 'POST').map((one) => one.path), ['/api/payments/order']);
  buy().click();
  await settled();
  const posts = sent.filter((one) => one.method === 'POST');
  assert.deepEqual(posts.map((one) => one.path), ['/api/payments/order', '/api/payments/play']);
  assert.deepEqual(posts[1].body, { orderId: 'o-1', token: 'token-1', sku: 'ps_250' });
  assert.equal(label(), 'Kupuję i płacę 4,99 zł');
});

test('a second refusal closes the order, and the toast says why', async () => {
  sent.length = 0;
  windows = [refusal('NotSupportedError', 'The payment method is not supported.'), refusal('NotSupportedError', 'The payment method is not supported.')];
  const { buy, label } = await ready();
  buy().click();
  await settled();
  buy().click();
  await settled();
  assert.deepEqual(
    sent.filter((one) => one.method === 'POST').map((one) => one.path),
    ['/api/payments/order', '/api/payments/cancel'],
  );
  assert.match(words(page.toastBox), /Spróbuj jeszcze raz\. \(NotSupportedError: The payment method is not supported\.\)/);
  assert.equal(label(), 'Kupuję i płacę 4,99 zł');
});

test("the player's own closing of the window closes the order at once, with no toast", async () => {
  sent.length = 0;
  page.toastBox.replaceChildren();
  windows = [refusal('AbortError', 'Payment app returned RESULT_CANCELED code.')];
  const { buy, label } = await ready();
  buy().click();
  await settled();
  assert.deepEqual(
    sent.filter((one) => one.method === 'POST').map((one) => one.path),
    ['/api/payments/order', '/api/payments/cancel'],
  );
  assert.doesNotMatch(words(page.toastBox), /nie otworzyło/);
});

test("a purchase the server could not confirm says the server's reason in the toast", async () => {
  sent.length = 0;
  windows = ['token-3'];
  played = { status: 502, body: { error: { code: 'gateway_error', message: 'Google Play nie odpowiada. Spróbuj za chwilę. (purchase not read (403))' } } };
  const { buy } = await ready();
  buy().click();
  await settled();
  assert.deepEqual(
    sent.filter((one) => one.method === 'POST').map((one) => one.path),
    ['/api/payments/order', '/api/payments/play'],
  );
  assert.match(words(page.toastBox), /gra jeszcze go nie potwierdziła\. Punkty dojdą, gdy otworzysz tę stronę ponownie\. \(Google Play nie odpowiada\. Spróbuj za chwilę\. \(purchase not read \(403\)\)\)/);
  played = { status: 200, body: { state: 'paid' } };
});

test('a purchase left unfinished goes to the server as the page opens, and the toast tells the points that came', async () => {
  sent.length = 0;
  page.toastBox.replaceChildren();
  unfinished = [{ itemId: 'ps_250', purchaseToken: 'token-zalegly' }];
  played = { status: 200, body: { state: 'paid', credited: true, purchase: { points: 250 } } };
  await ready();
  await settled();
  assert.deepEqual(
    sent.filter((one) => one.method === 'POST').map((one) => one.body),
    [{ token: 'token-zalegly', sku: 'ps_250' }],
  );
  assert.match(words(page.toastBox), /^Dodano 250 Punktów Systemu\.$/);
  unfinished = [];
  played = { status: 200, body: { state: 'paid' } };
});
