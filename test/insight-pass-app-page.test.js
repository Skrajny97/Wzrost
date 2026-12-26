// „Autorski Wgląd” in the app from the Sklep Play (screens/insight-pass.js,
// play-billing.js): the one way of paying there is, with Google's price and in
// Google's window, and no word of another (Google Play's rules); a window that
// does not open on the first tap, and one the player closes; and the
// subscription Google lists for the phone, given to the server as the game
// starts. On just enough of a page (helpers/narrator-page.js).

import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const JANUARY = Date.UTC(2027, 0, 25, 17);
const OFFER = {
  price: 4999,
  currency: 'PLN',
  days: 30,
  pointsPerDay: 80,
  withdrawalDays: 14,
  state: 'new',
  until: null,
  worksUntil: null,
  renewal: null,
  points: { today: 0, earlier: 0, total: 0, tomorrow: false },
  things: [],
  monthThing: null,
  withdrawal: null,
  waiting: null,
  refund: null,
  // The server has Stripe's way for the account too; the app does not say so.
  pay: { web: { provider: 'stripe', ways: ['monthly', 'once'] }, app: { provider: 'google-play', ways: ['monthly'] } },
  blocks: { monthly: null, once: null },
  resumesAt: Date.UTC(2027, 2, 31, 22),
  news: { answers: 0, votes: 0, talks: false, toVote: false },
};
const BOUGHT = { ...OFFER, state: 'active', until: JANUARY, worksUntil: JANUARY + 86400000, renewal: { provider: 'google-play', status: 'active', price: 4999, nextAt: JANUARY, stop: null, payUrl: null, resumable: false }, points: { today: 80, earlier: 0, total: 80, tomorrow: true } };

const server = { pass: OFFER, answers: {} };
const sent = [];
// What Google Play's window does at each show(): an error to throw, or a
// purchase's token; and Google's list of the phone's purchases.
const windows = [];
const listed = [];
const OTHER_WAYS = /Stripe|BLIK|Przelewy|kart[aę]|Apple|przeglądar/i;
let kept;
before(async () => {
  await page.ready;
  kept = { fetch: globalThis.fetch, location: globalThis.location, PaymentRequest: globalThis.PaymentRequest };
  globalThis.window.getDigitalGoodsService = async () => ({
    getDetails: async (ids) => ids.map((itemId) => ({ itemId, price: { currency: 'PLN', value: '49.99' } })),
    listPurchases: async () => listed,
  });
  globalThis.PaymentRequest = class {
    async show() {
      const next = windows.shift();
      if (next instanceof Error) throw next;
      return { details: { purchaseToken: next }, complete: async () => {} };
    }
  };
  globalThis.fetch = async (path, options = {}) => {
    const body = options.body ? JSON.parse(options.body) : null;
    sent.push({ method: options.method ?? 'GET', path: String(path), body });
    const [value, status = 200] = server.answers[path]?.(body) ?? (String(path) === '/api/insight/order' ? [{ orderId: 'o-2', url: null, sku: 'autorski_wglad' }, 201] : [{ pass: server.pass }]);
    return new Response(JSON.stringify(value), { status });
  };
});
after(() => {
  for (const [name, value] of Object.entries(kept)) {
    if (value === undefined) delete globalThis[name];
    else globalThis[name] = value;
  }
  delete globalThis.document?.referrer;
  if (globalThis.window) delete globalThis.window.getDigitalGoodsService;
});
beforeEach(() => {
  Object.assign(server, { pass: OFFER, answers: {} });
  for (const list of [sent, windows, listed]) list.length = 0;
  page.toastBox.replaceChildren();
  globalThis.location = { hash: '#/sklep/wglad', pathname: '/', search: '' };
  globalThis.document.referrer = 'android-app://com.insightrpg.app';
});

const words = (node) => node.textContent.replace(/\s/g, ' ');
const posts = () => sent.filter((one) => one.method === 'POST');
const tap = async (node) => {
  node.click();
  await settled();
};
async function open() {
  globalThis.document.body.replaceChildren();
  page.state.content = { ...page.state.content, insight: { price: 4999, currency: 'PLN', days: 30, pointsPerDay: 80, playId: 'autorski_wglad' }, cosmetics: { items: [] } };
  page.state.character = { id: 1, name: 'Kupująca', classId: 'mage', appearance: 'female', level: 30, classLevel: 30, systemPoints: 0, features: [], cosmetics: { owned: [] } };
  const { mountInsightPass } = await import('../src/client/screens/insight-pass.js');
  const screen = globalThis.document.createElement('main');
  globalThis.document.body.append(screen);
  const mounted = mountInsightPass(screen);
  await settled();
  const all = (name) => screen.find((node) => node.classList.contains(name));
  const tick = (id) => {
    const box = screen.find((node) => node.getAttribute('id') === `insight-${id}`)[0];
    box.checked = true;
    box.dispatchEvent({ type: 'change' });
  };
  return { all, tick, buy: () => all('points-buy')[0], text: () => words(screen), leave: () => mounted.unmount() };
}

test("in the app from the Sklep Play: Google's one way, its price and its window, and never a word of another", async () => {
  const { all, tick, buy, text, leave } = await open();
  assert.deepEqual(all('insight-way').map(words), ['Co miesiąc49,99 złOdnawia się samo, a zrezygnujesz, kiedy zechcesz.Google Play']);
  assert.doesNotMatch(text(), OTHER_WAYS);
  for (const id of ['terms', 'adult', 'now']) tick(id);
  // The window does not open on the first tap: the button opens it on the second.
  windows.push(Object.assign(new Error('requires transient user activation'), { name: 'SecurityError' }), 'token-kupna');
  server.answers['/api/insight/play'] = () => [{ state: 'paid', credited: true, pass: BOUGHT }];
  await tap(buy());
  assert.equal(words(buy()), 'Otwórz Google Play (49,99 zł)');
  await tap(buy());
  assert.deepEqual(posts().map(({ path, body }) => [path, body]), [
    ['/api/insight/order', { way: 'monthly', terms: true, adult: true, now: true }],
    ['/api/insight/play', { orderId: 'o-2', token: 'token-kupna' }],
  ]);
  assert.match(text(), /Działa\.Następna płatność: 25 stycznia, 49,99 zł\./);
  assert.match(words(page.toastBox), /Autorski Wgląd już działa\./);
  assert.doesNotMatch(text(), OTHER_WAYS);
  leave();
});

test("the player's own closing of Google's window closes the order; a purchase the server could not take yet waits", async () => {
  const closed = await open();
  for (const id of ['terms', 'adult', 'now']) closed.tick(id);
  windows.push(Object.assign(new Error('RESULT_CANCELED'), { name: 'AbortError' }));
  await tap(closed.buy());
  assert.deepEqual(posts().map(({ path }) => path), ['/api/insight/order', '/api/payments/cancel']);
  assert.equal(words(page.toastBox), '');
  sent.length = 0;
  windows.push('token-zapomniany');
  server.answers['/api/insight/play'] = () => [{ error: { code: 'gateway_error', message: 'Google Play nie odpowiada. Spróbuj za chwilę.' } }, 502];
  await tap(closed.buy());
  assert.deepEqual(posts().map(({ path }) => path), ['/api/insight/order', '/api/insight/play']);
  assert.match(words(page.toastBox), /Zakup jest w Google Play, ale gra jeszcze go nie potwierdziła\. Autorski Wgląd włączy się, gdy otworzysz tę stronę ponownie\. \(Google Play nie odpowiada/);
  closed.leave();
});

test("bought on the game's page in a browser, it is all here, and still no word of how it was paid", async () => {
  server.pass = { ...BOUGHT, renewal: { ...BOUGHT.renewal, provider: 'stripe', status: 'late', payUrl: 'https://invoice.stripe.com/i/1' } };
  const { text, all, leave } = await open();
  assert.match(text(), /Działa\.Do 26 stycznia\. Ostatnia płatność nie przeszła/);
  assert.doesNotMatch(text(), OTHER_WAYS);
  assert.doesNotMatch(text(), /Zapłać teraz/);
  assert.ok(all('button').every((node) => !/stripe/.test(node.getAttribute('href') ?? '')));
  leave();
  // Its renewals end here with one tap, but no payment outside Google Play begins here.
  server.pass = { ...BOUGHT, renewal: { ...BOUGHT.renewal, provider: 'stripe', status: 'ending', stop: 'player', resumable: true } };
  const ending = await open();
  assert.match(ending.text(), /Działa\.Do 25 stycznia\. Nic więcej nie zapłacisz\./);
  assert.doesNotMatch(ending.text(), /Wznów|Bez odnawiania/);
  ending.leave();
});

test('no room in the quarter for one more renewed pass: the app has no other way, so it only says so', async () => {
  const full = { code: 'renewals_full', message: 'Odnawianie jest teraz niedostępne.' };
  server.pass = { ...OFFER, blocks: { monthly: full, once: null } };
  const { all, text, leave } = await open();
  assert.match(text(), /Autorskiego Wglądu nie można teraz kupić\. Zajrzyj tu za jakiś czas\./);
  assert.deepEqual([all('insight-way').length, all('points-buy').length], [0, 0]);
  leave();
});

test("the app gives the server Google's subscription as it starts, once an hour, and no pack's way for it", async () => {
  listed.push({ itemId: 'autorski_wglad', purchaseToken: 'token-dawny' }, { itemId: 'ps_250', purchaseToken: 'token-paczki' });
  server.answers['/api/insight/play'] = () => [{ state: 'paid', credited: true, pass: BOUGHT }];
  server.answers['/api/payments/play'] = () => [{ state: 'paid', credited: true, purchase: { points: 250 } }];
  const { settlePlayPurchases } = await import('../src/client/play-billing.js');
  const came = await settlePlayPurchases();
  assert.deepEqual([came.pass, came.points, came.failed], [true, 250, null]);
  assert.deepEqual(posts().map(({ path, body }) => [path, body.token]), [['/api/insight/play', 'token-dawny'], ['/api/payments/play', 'token-paczki']]);
  sent.length = 0;
  assert.equal((await settlePlayPurchases()).pass, undefined);
  assert.deepEqual(posts().map(({ path }) => path), ['/api/payments/play']);
});
