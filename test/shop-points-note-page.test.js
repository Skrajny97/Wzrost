// The Sklep Systemu's "Kup Punkty Systemu" by the points (screens/shop.js,
// #477): a player on Android saw no purchase at all, as in the app from the
// Sklep Play (or a shortcut taken for it) Google Play's billing did not
// answer and the purchase on Stripe's page is never offered there. In its
// place the shop now says why and what to do, with no word of another way
// of paying (Google Play's rules); in a browser the button stays. On just
// enough of a page (helpers/narrator-page.js).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const data = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const cosmetics = data('cosmetics');
const winter = data('winter');

const NOTHING = { owned: [], frame: null, background: null, mountSkin: null, aura: null, trail: null, pet: null, outfit: null, form: null, campStyle: null, nameFromFrame: false };
const hero = { id: 1, name: 'Ala', classId: 'warrior', appearance: 'female', skin: 'tan', systemPoints: 67, features: [], formLooks: [], cosmetics: NOTHING };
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
    cosmetics: { items: cosmetics.items, texts: cosmetics.texts },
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

test('in the app from the Sklep Play without Google Play billing the shop says why there is no purchase, naming no other way of paying', async () => {
  stored.clear();
  globalThis.document.referrer = 'android-app://com.insightrpg.app/';
  const screen = await shop('play');
  assert.equal(named(screen, 'shop-buy-points').length, 0);
  const note = named(screen, 'shop-points-note');
  assert.equal(note.length, 1);
  assert.match(note[0].textContent, /przez Google Play w aplikacji Insight ze Sklepu Play/);
  assert.match(note[0].textContent, /Zaktualizuj Sklep Play i Chrome/);
  assert.doesNotMatch(note[0].textContent, /Stripe|kartą|BLIK|w przeglądarce/i);
});

test('in a browser the button "Kup Punkty Systemu" stays, with no note', async () => {
  stored.clear();
  globalThis.document.referrer = '';
  const screen = await shop('web');
  assert.equal(named(screen, 'shop-buy-points').length, 1);
  assert.equal(named(screen, 'shop-points-note').length, 0);
});
