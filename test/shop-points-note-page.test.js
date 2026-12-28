// The Sklep Systemu's "Kup Punkty Systemu" by the points (screens/shop.js,
// #477): a player on Android saw no purchase at all. An icon added to the
// home screen from the browser (the game's „Zainstaluj jako aplikację” until
// 0.6.58) opens in a window just like the app from the Sklep Play, so it was
// taken for that app: the purchase on Stripe's page hidden (Google Play's
// rules) and no Google Play there. The icon now opens with a mark of its own
// (the manifest's start_url) and keeps its purchase; where Google Play does
// not answer in the app, or in a window only taken for it, the shop says why
// and what to do, with no word of another way of paying. In a browser the
// button stays. On just enough of a page (helpers/narrator-page.js).
//
// The game's own app (android/, #480) opens the game in Chrome whenever the
// phone has it and marks the address with its build (app=2). The package
// from PWABuilder runs in the phone's default browser: there the note names
// that browser and sends the player to the app's update, never to another
// default browser.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';
import { NO_SPACE } from './helpers/shop-page.js';

const page = narratorPage();
const data = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const cosmetics = data('cosmetics');
const winter = data('winter');

const NOTHING = { owned: [], frame: null, background: null, mountSkin: null, aura: null, trail: null, pet: null, outfit: null, form: null, campStyle: null, nameFromFrame: false };
const hero = { id: 1, name: 'Ala', classId: 'warrior', appearance: 'female', skin: 'tan', systemPoints: 67, ...NO_SPACE, features: [], formLooks: [], cosmetics: NOTHING };
const payments = { provider: 'google-play', web: 'stripe', currency: 'PLN', packs: [], purchases: [], blocked: false };

const stored = new Map();
const kept = {};
const hadSvg = 'SVGElement' in globalThis;
const hadHistory = 'history' in globalThis;
before(async () => {
  await page.ready;
  if (!hadSvg) globalThis.SVGElement = class SVGElement {};
  if (!hadHistory) globalThis.history = { state: null, replaceState() {} };
  kept.sessionStorage = globalThis.sessionStorage;
  globalThis.sessionStorage = {
    getItem: (key) => stored.get(key) ?? null,
    setItem: (key, value) => stored.set(key, String(value)),
    removeItem: (key) => stored.delete(key),
  };
  page.state.content = {
    ...page.state.content,
    cosmetics: { items: cosmetics.items, space: cosmetics.space, texts: cosmetics.texts },
    winter: { texts: winter.texts },
    skins: { default: 'light', tones: [{ id: 'light', drawn: false }, { id: 'tan', drawn: false }] },
    evolutionArt: { forms: {}, skills: {} },
    animations: { walk: { path: 'art/scenes/path.png' } },
  };
  globalThis.HTMLElement ??= globalThis.Node;
  const answer = globalThis.fetch;
  globalThis.fetch = async (path, options = {}) =>
    String(path) === '/api/payments' ? new Response(JSON.stringify(payments), { status: 200 }) : answer(path, options);
});
after(() => {
  if (!hadSvg) delete globalThis.SVGElement;
  if (!hadHistory) delete globalThis.history;
  if (kept.sessionStorage === undefined) delete globalThis.sessionStorage;
  else globalThis.sessionStorage = kept.sessionStorage;
  delete globalThis.document?.referrer;
});

// The shop as a page load opens it: its own copy of the screen's module,
// which asks the server once a load whether the account can buy here.
async function shop(load) {
  const { mountShop } = await import(`../src/client/screens/shop.js?${load}`);
  page.state.character = hero;
  globalThis.document.body.replaceChildren();
  const screen = globalThis.document.createElement('main');
  globalThis.document.body.append(screen);
  mountShop(screen, { params: {} });
  await settled();
  await settled();
  return screen;
}
const named = (root, className) => root.find((node) => node.classList.contains(className));

// An Android phone's window of its own: the user agent and the display mode
// the page sees there, for one test (Chrome's unless another is given).
const CHROME = 'Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const SAMSUNG = 'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36';
const WEBVIEW = 'Mozilla/5.0 (Linux; Android 14; K; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36';
const FIREFOX = 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0';
async function onAndroidWindow(run, userAgent = CHROME) {
  const keptNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const keptMedia = globalThis.window.matchMedia;
  Object.defineProperty(globalThis, 'navigator', { value: { userAgent }, configurable: true, writable: true });
  globalThis.window.matchMedia = (query) => ({ matches: query === '(display-mode: standalone)', addEventListener() {} });
  try {
    return await run();
  } finally {
    if (keptNavigator) Object.defineProperty(globalThis, 'navigator', keptNavigator);
    else delete globalThis.navigator;
    globalThis.window.matchMedia = keptMedia;
  }
}
const noOtherWay = /Stripe|kartą|BLIK|w przeglądarce/i;

test('in the app from the Sklep Play without Google Play billing the shop says why there is no purchase, naming no other way of paying', async () => {
  stored.clear();
  globalThis.document.referrer = 'android-app://com.insightrpg.app/';
  const screen = await onAndroidWindow(() => shop('play'));
  assert.equal(named(screen, 'shop-buy-points').length, 0);
  const note = named(screen, 'shop-points-note');
  assert.equal(note.length, 1);
  assert.match(note[0].textContent, /^Punkty Systemu kupujesz tu przez Google Play/);
  assert.match(note[0].textContent, /Zaktualizuj aplikację Insight, Sklep Play oraz Chrome i uruchom grę ponownie\.$/);
  assert.doesNotMatch(note[0].textContent, /domyślną przeglądarkę/);
  assert.doesNotMatch(note[0].textContent, noOtherWay);
});

test('an Android window that nothing names is taken for the app: no purchase, and the note sends an icon from the browser to the app from the Sklep Play', async () => {
  stored.clear();
  globalThis.document.referrer = '';
  const screen = await onAndroidWindow(() => shop('unsure'));
  assert.equal(named(screen, 'shop-buy-points').length, 0);
  const note = named(screen, 'shop-points-note');
  assert.equal(note.length, 1);
  assert.match(note[0].textContent, /Grasz z ikony dodanej z przeglądarki\? Zainstaluj tę aplikację\./);
  assert.match(note[0].textContent, /Grasz już w niej\? Zaktualizuj ją, Sklep Play oraz Chrome i uruchom grę ponownie\.$/);
  assert.doesNotMatch(note[0].textContent.replace('Grasz z ikony dodanej z przeglądarki?', ''), noOtherWay);
});

test('an icon added from the browser opens with its mark: the button stays, the address drops the mark, and the tab remembers it', async () => {
  stored.clear();
  globalThis.document.referrer = '';
  const keptLocation = globalThis.location;
  const keptReplace = globalThis.history.replaceState;
  const addresses = [];
  globalThis.location = { ...keptLocation, href: 'https://insightrpg.com/?installed=browser#/sklep' };
  globalThis.history.replaceState = (state, title, address) => addresses.push(address);
  try {
    const screen = await onAndroidWindow(() => shop('icon'));
    assert.equal(named(screen, 'shop-buy-points').length, 1);
    assert.equal(named(screen, 'shop-points-note').length, 0);
    assert.deepEqual(addresses, ['/#/sklep']);
    // A reload loses the mark from the address; the tab still knows the icon.
    globalThis.location = { ...keptLocation, href: 'https://insightrpg.com/#/sklep' };
    const again = await onAndroidWindow(() => shop('icon-reload'));
    assert.equal(named(again, 'shop-buy-points').length, 1);
  } finally {
    globalThis.location = keptLocation;
    globalThis.history.replaceState = keptReplace;
  }
});

test('the app from the Sklep Play wins over the mark: its referrer hides the purchase on Stripe even with the mark in the address', async () => {
  stored.clear();
  globalThis.document.referrer = 'android-app://com.insightrpg.app/';
  const keptLocation = globalThis.location;
  globalThis.location = { ...keptLocation, href: 'https://insightrpg.com/?installed=browser' };
  try {
    const screen = await onAndroidWindow(() => shop('app-marked'));
    assert.equal(named(screen, 'shop-buy-points').length, 0);
    assert.match(named(screen, 'shop-points-note')[0].textContent, /^Punkty Systemu kupujesz tu przez Google Play/);
  } finally {
    globalThis.location = keptLocation;
  }
});

test('in a browser the button "Kup Punkty Systemu" stays, with no note', async () => {
  stored.clear();
  globalThis.document.referrer = '';
  const screen = await shop('web');
  assert.equal(named(screen, 'shop-buy-points').length, 1);
  assert.equal(named(screen, 'shop-points-note').length, 0);
});

test('in the app from PWABuilder run by Samsung Internet the note names it and sends the player to the app\'s update, not to another default browser', async () => {
  stored.clear();
  globalThis.document.referrer = 'android-app://com.insightrpg.app/';
  const screen = await onAndroidWindow(() => shop('samsung'), SAMSUNG);
  assert.equal(named(screen, 'shop-buy-points').length, 0);
  const note = named(screen, 'shop-points-note')[0].textContent;
  assert.match(note, /^Płatności Google Play działają w aplikacji tylko w Chrome, a ta wersja aplikacji Insight otwiera grę w domyślnej przeglądarce telefonu \(Samsung Internet\)\. Nowa wersja sama otwiera grę w Chrome: zaktualizuj aplikację Insight w Sklepie Play i uruchom grę ponownie\.$/);
  assert.doesNotMatch(note, /domyślną przeglądarkę|Ustaw Chrome/);
  // Naming the browser the app runs in is no other way of paying.
  assert.doesNotMatch(note, noOtherWay);
});

test('a window only taken for the app, run by Samsung Internet, gets both: install the app, or update it', async () => {
  stored.clear();
  globalThis.document.referrer = '';
  const screen = await onAndroidWindow(() => shop('samsung-unsure'), SAMSUNG);
  const note = named(screen, 'shop-points-note')[0].textContent;
  assert.match(note, /Grasz z ikony dodanej z przeglądarki\? Zainstaluj tę aplikację\./);
  assert.match(note, /Grasz już w niej\? Płatności Google Play działają w niej tylko w Chrome, a ta wersja otwiera grę w domyślnej przeglądarce telefonu \(Samsung Internet\)\./);
  assert.doesNotMatch(note, /domyślną przeglądarkę/);
});

test('in the app from PWABuilder run by Firefox the note names Firefox', async () => {
  stored.clear();
  globalThis.document.referrer = 'android-app://com.insightrpg.app/';
  const screen = await onAndroidWindow(() => shop('firefox'), FIREFOX);
  const note = named(screen, 'shop-points-note')[0].textContent;
  assert.match(note, /otwiera grę w domyślnej przeglądarce telefonu \(Firefox\)\. Nowa wersja sama otwiera grę w Chrome/);
});

test('in the app with no browser to run it (a WebView) the note asks for Chrome', async () => {
  stored.clear();
  globalThis.document.referrer = 'android-app://com.insightrpg.app/';
  const screen = await onAndroidWindow(() => shop('webview'), WEBVIEW);
  const note = named(screen, 'shop-points-note')[0].textContent;
  assert.match(note, /^Aplikacja nie znalazła na tym telefonie Chrome/);
  assert.match(note, /Zainstaluj albo zaktualizuj Chrome w Sklepie Play/);
});

// The game's own app (android/, #480). These come last: once the page has
// seen the app's build it keeps it for the whole load, as the app's tab does.
test('the game\'s own app opens with app=2: the address drops the mark, the page is the app, and the note asks only to update the Sklep Play and Chrome', async () => {
  stored.clear();
  globalThis.document.referrer = '';
  const keptLocation = globalThis.location;
  const keptReplace = globalThis.history.replaceState;
  const addresses = [];
  globalThis.location = { ...keptLocation, href: 'https://insightrpg.com/?app=2#/sklep' };
  globalThis.history.replaceState = (state, title, address) => {
    addresses.push(address);
    globalThis.location = { ...globalThis.location, href: new URL(address, 'https://insightrpg.com').href };
  };
  try {
    const screen = await onAndroidWindow(() => shop('own-app'));
    assert.equal(named(screen, 'shop-buy-points').length, 0);
    assert.deepEqual(addresses, ['/#/sklep']);
    assert.equal(stored.get('insight-play-app-build'), '2');
    const note = named(screen, 'shop-points-note')[0].textContent;
    assert.match(note, /^Punkty Systemu kupujesz tu przez Google Play, ale Google Play na tym telefonie teraz nie odpowiada\. Zaktualizuj Sklep Play oraz Chrome i uruchom grę ponownie\.$/);
    assert.doesNotMatch(note, noOtherWay);
  } finally {
    globalThis.location = keptLocation;
    globalThis.history.replaceState = keptReplace;
  }
});

test('the game\'s own app run by another browser means a phone without Chrome, or with it turned off', async () => {
  stored.clear();
  globalThis.document.referrer = 'android-app://com.insightrpg.app/';
  const keptLocation = globalThis.location;
  globalThis.location = { ...keptLocation, href: 'https://insightrpg.com/?app=2' };
  try {
    for (const [load, agent] of [['own-app-samsung', SAMSUNG], ['own-app-webview', WEBVIEW]]) {
      const screen = await onAndroidWindow(() => shop(load), agent);
      const note = named(screen, 'shop-points-note')[0].textContent;
      assert.match(note, /^Płatności Google Play działają w aplikacji tylko w Chrome, a na tym telefonie go nie ma albo jest wyłączony\. Zainstaluj albo włącz Chrome w Sklepie Play i uruchom grę ponownie\.$/);
      assert.doesNotMatch(note, /domyślną przeglądarkę/);
      assert.doesNotMatch(note, noOtherWay);
    }
  } finally {
    globalThis.location = keptLocation;
  }
});
