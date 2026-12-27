// Google Play Billing in the app from the Sklep Play (867 A: the Punkty
// Systemu are bought only there; src/server/google-play.js). The app is a
// Trusted Web Activity whose page has the Digital Goods API (prices and
// unfinished purchases) and the Payment Request API with Google Play's
// method (the purchase itself); a browser has neither, so the purchase is
// not offered there. The server credits a purchase only after Google's
// word on its token and then consumes it (screens/shop-points.js).

import { inIosApp } from './native-app.js';
import { call, state } from './state.js';

export const PLAY_METHOD = 'https://play.google.com/billing';

// Whether the page runs in the app from the Sklep Play. Google Play's rules
// let the app sell only through Google Play and never point to another way
// of paying, so there the game's page hides its own purchase on Stripe's
// page (1589 B; screens/shop-points.js). How the page was opened says it
// (openedBy); when nothing says it, an Android page in a window of its own
// is taken as the app, as is one with Google Play Billing (playBilling).
export function inPlayApp() {
  const opened = openedBy();
  if (opened) return opened === 'app';
  const android = /Android/i.test(String(globalThis.navigator?.userAgent ?? ''));
  const media = (query) => typeof globalThis.window?.matchMedia === 'function' && globalThis.window.matchMedia(query).matches;
  return android && (media('(display-mode: standalone)') || media('(display-mode: fullscreen)') || media('(display-mode: minimal-ui)'));
}

// How the page was opened: 'app' by the app from the Sklep Play, 'icon' by
// an icon added to the home screen from the browser, null when nothing says.
// The app opens the game with its package as the referrer (and its own
// address, PWABuilder's Start URL "/"). An icon from the browser (the game's
// own „Zainstaluj jako aplikację” until 0.6.58, or the browser's menu) opens
// the manifest's start_url, which carries ICON_MARK (#477); such a window
// looks just like the app, so without the mark the icon lost every purchase.
// The app's own build (android/, #480) also puts APP_MARK with its number
// on the address. The app wins over the icon's mark. A reload of the page
// loses them all, so the tab keeps them (sessionStorage; the app's tabs are
// its own), and the address drops the marks.
const PLAY_APP_KEY = 'insight-play-app';
const APP_BUILD_KEY = 'insight-play-app-build';
const ICON_KEY = 'insight-home-screen-icon';
export const ICON_MARK = 'installed';
export const APP_MARK = 'app';
let seenBuild = null;
export function openedBy() {
  let marked = false;
  let build = null;
  try {
    const address = new URL(String(globalThis.location?.href ?? ''));
    marked = address.searchParams.get(ICON_MARK) === 'browser';
    const number = Number(address.searchParams.get(APP_MARK));
    if (Number.isInteger(number) && number >= 2) build = number;
    if (marked || address.searchParams.has(APP_MARK)) {
      address.searchParams.delete(ICON_MARK);
      address.searchParams.delete(APP_MARK);
      globalThis.history?.replaceState(globalThis.history.state, '', address.pathname + address.search + address.hash);
    }
  } catch {}
  if (build) seenBuild = build;
  const fromApp = String(globalThis.document?.referrer ?? '').startsWith('android-app://com.insightrpg.app') || build !== null;
  try {
    if (fromApp) {
      sessionStorage.setItem(PLAY_APP_KEY, '1');
      sessionStorage.removeItem(ICON_KEY);
      if (build) sessionStorage.setItem(APP_BUILD_KEY, String(build));
    } else if (marked) sessionStorage.setItem(ICON_KEY, '1');
    if (sessionStorage.getItem(PLAY_APP_KEY) === '1') return 'app';
    if (sessionStorage.getItem(ICON_KEY) === '1') return 'icon';
  } catch {}
  return fromApp ? 'app' : marked ? 'icon' : null;
}
// As the page loads, while the referrer and the address still say it.
openedBy();

// The build of the app from the Sklep Play that opened the page: 2 and on
// for the game's own (android/, #480), which opens the game in Chrome
// whenever the phone has it; null for the package from PWABuilder, which
// opens it in the default browser.
export function appBuild() {
  try {
    const kept = Number(sessionStorage.getItem(APP_BUILD_KEY));
    if (Number.isInteger(kept) && kept >= 2) return kept;
  } catch {}
  return seenBuild;
}

// Whether the purchase on Stripe's page may be offered here: not in the app
// from the Sklep Play (inPlayApp), nor where Google Play Billing is, nor in
// the iPhone app, which sells only through Apple (and whose server says so
// too, src/server/platform.js).
export async function webPurchaseHere() {
  return !inIosApp() && !inPlayApp() && (await playBilling()) === null;
}

// The Digital Goods service, or null outside the app (asked once). Asking
// for it throws where it is not there, so a throw is a null too.
let service = null;
export function playBilling() {
  if (!service) {
    try {
      service = typeof window.getDigitalGoodsService === 'function' ? Promise.resolve(window.getDigitalGoodsService(PLAY_METHOD)).catch(() => null) : Promise.resolve(null);
    } catch {
      service = Promise.resolve(null);
    }
  }
  return service;
}

// Google's prices of the products, by product id: { currency, value }.
export async function playPrices(ids) {
  const goods = await playBilling();
  if (!goods) return new Map();
  const details = await goods.getDetails(ids).catch(() => []);
  return new Map(details.map((item) => [item.itemId, item.price]));
}

// The purchases not yet consumed (the app closed in the middle of one, or
// the server did not answer): [{ itemId, purchaseToken }].
export async function playPurchases() {
  const goods = await playBilling();
  if (!goods) return [];
  return goods.listPurchases().catch(() => []);
}

// The order bought in Google Play's window, kept until the server credits it
// (the app may close in the middle): its id and product.
const PLAY_KEY = 'insight-play-order';
export function keepPlayOrder(order) {
  try {
    localStorage.setItem(PLAY_KEY, JSON.stringify(order));
  } catch {}
}
export function playOrder() {
  try {
    return JSON.parse(localStorage.getItem(PLAY_KEY) ?? 'null');
  } catch {
    return null;
  }
}
export function forgetPlayOrder() {
  try {
    localStorage.removeItem(PLAY_KEY);
  } catch {}
}

// The purchases Google has that the server did not credit yet (the app
// closed in the middle of one, the server did not answer, a promo code
// redeemed in the Sklep Play, a payment Google waited for), given to the
// server, which credits each once (src/server/payments.js); the order kept
// for its product goes with it. One round at a time: a second ask while one
// runs gets the same round. Answers what came of them: `paid` the purchases
// the server has as paid, `credited` and `points` those paid by this round,
// `waiting` whether Google still waits for some money, `failed` the last
// refusal (the server could not confirm one yet), `pass` is there when days of
// the subscription came, and `elsewhere` when one was of the game's other
// server, which has given its points there.
let round = null;
export function settlePlayPurchases() {
  round ??= settleRound().finally(() => {
    round = null;
  });
  return round;
}
async function settleRound() {
  const kept = playOrder();
  const result = { paid: 0, credited: 0, points: 0, waiting: false, failed: null };
  for (const purchase of await playPurchases()) {
    const ours = kept?.sku === purchase.itemId;
    // [Autorski Wgląd]
    if (purchase.itemId === state.content?.insight?.playId) {
      if (await settlePass(purchase.purchaseToken, ours ? kept.orderId : undefined)) result.pass = true;
      continue;
    }
    // [/Autorski Wgląd]
    try {
      const done = await call('POST', '/api/payments/play', { token: purchase.purchaseToken, sku: purchase.itemId, orderId: ours ? kept.orderId : undefined });
      if (done.state === 'paid') {
        result.paid += 1;
        if (ours) forgetPlayOrder();
        if (done.credited) {
          result.credited += 1;
          result.points += done.purchase?.points ?? 0;
        }
        if (done.elsewhere) result.elsewhere = true;
      } else if (done.state === 'pending') result.waiting = true;
    } catch (error) {
      result.failed = error;
    }
  }
  return result;
}

// [Autorski Wgląd]
// The subscription (screens/insight-pass.js) stays in Google's list for as
// long as it renews, so the server is told of it as the game starts, and then
// once an hour: it asks Google itself in between. One of another account of
// this phone is that account's, without a word here. Answers whether days came.
const TOLD_FOR_MS = 60 * 60 * 1000;
let toldAt = 0;
async function settlePass(token, orderId) {
  if (!orderId && Date.now() - toldAt < TOLD_FOR_MS) return false;
  try {
    const { state: how, credited } = await call('POST', '/api/insight/play', { token, orderId });
    toldAt = Date.now();
    if (orderId && how === 'paid') forgetPlayOrder();
    return credited;
  } catch (error) {
    if (/** @type {any} */ (error).status === 409) toldAt = Date.now();
    return false;
  }
}
// [/Autorski Wgląd]

// Google Play's window for a product: its answer, whose details hold the
// purchase's token (details.purchaseToken; details.token is the old name);
// rejected with an AbortError when the player closes it.
export function buyInPlay(sku) {
  // A total the Payment Request API needs; Google's window shows its own.
  const total = { label: 'Total', amount: { currency: 'PLN', value: '0' } };
  const request = new PaymentRequest([{ supportedMethods: PLAY_METHOD, data: { sku } }], { total });
  return request.show();
}
