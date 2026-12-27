// The Sklep Systemu's tab Obóz (screens/shop.js; #292, the author,
// 13.12.2026: „oczywiście nowy wyglad obozu do kupienia w Sklepie
// Systemu?”): the looks of the whole camp with the camp's own, „Stary Obóz”
// among them (old-boards.js), the same cards as the camp's „Ozdoby Obozu”
// (camp-decorations.js) with pieces of the camp's new board, bought and
// switched on as there. On just enough of a page (helpers/narrator-page.js);
// the cards' own test: camp-decorations-page.test.js.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const data = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const cosmetics = data('cosmetics');
const winter = data('winter');

const NOTHING = { owned: [], frame: null, background: null, mountSkin: null, aura: null, trail: null, pet: null, outfit: null, form: null, campStyle: null, nameFromFrame: false };
const hero = (worn = {}) => ({
  id: 1,
  name: 'Ala',
  classId: 'warrior',
  appearance: 'female',
  skin: 'tan',
  systemPoints: 2500,
  features: [],
  formLooks: [],
  cosmetics: { ...NOTHING, ...worn },
});

let mountShop;
let dialog;
// The fake page has no SVG nodes, nor the history a tab keeps in the address.
const hadSvg = 'SVGElement' in globalThis;
const hadHistory = 'history' in globalThis;
before(async () => {
  await page.ready;
  if (!hadSvg) globalThis.SVGElement = class SVGElement {};
  if (!hadHistory) globalThis.history = { state: null, replaceState() {} };
  page.state.content = {
    ...page.state.content,
    campBoard: data('camp').board,
    cosmetics: { items: cosmetics.items, texts: cosmetics.texts },
    winter: { texts: winter.texts },
    skins: { default: 'light', tones: [{ id: 'light', drawn: false }, { id: 'tan', drawn: false }] },
    evolutionArt: { forms: {}, skills: {} },
    animations: { walk: { path: 'art/scenes/path.png' } },
  };
  // The game's one sheet (index.html's #sheet), for the question before a purchase.
  dialog = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  globalThis.HTMLElement ??= globalThis.Node;
  ({ mountShop } = await import('../src/client/screens/shop.js'));
});
after(() => {
  if (!hadSvg) delete globalThis.SVGElement;
  if (!hadHistory) delete globalThis.history;
});
beforeEach(() => {
  page.sent.length = 0;
  dialog.open = false;
  dialog.replaceChildren();
});

async function shop(character, tab) {
  page.state.character = character;
  globalThis.document.body.replaceChildren();
  const screen = globalThis.document.createElement('main');
  globalThis.document.body.append(screen);
  mountShop(screen, { params: { tab } });
  await settled();
  page.sent.length = 0;
  return screen;
}
const named = (root, className) => root.find((node) => node.classList.contains(className));
const buttonNamed = (root, text) => root.find((node) => node.tagName === 'BUTTON' && node.textContent === text)[0];
const textOf = (node) => node.textContent.replace(/\s+/g, ' ').trim();
const card = (one) => [
  one.find((node) => node.tagName === 'IMG')[0].getAttribute('src'),
  textOf(named(one, 'camp-style-name')[0]),
  one.find((node) => node.tagName === 'BUTTON')[0]?.textContent ?? null,
];

test('the tab Obóz, between Skórki and Rozszerzenia: the camp’s own look, „Obóz przyszłości” and „Stary Obóz”, bought and worn at once', async () => {
  const screen = await shop(hero(), 'oboz');
  const tabs = named(screen, 'shop-tabs')[0].find((node) => node.tagName === 'BUTTON');
  assert.deepEqual(
    tabs.map((tab) => tab.textContent),
    ['Ramki', 'Tła', 'Aury', 'Ślady', 'Wierzchowiec', 'Chowańce', 'Skórki', 'Obóz', 'Rozszerzenia'],
  );
  assert.equal(tabs[7].getAttribute('aria-pressed'), 'true');
  assert.equal(named(screen, 'shop-items').length, 0);
  assert.deepEqual(named(screen, 'camp-style').map(card), [
    ['/art/camp-board/style-plain.png', 'Zwykły W użyciu', null],
    ['/art/camp-board/style-future.png', 'Obóz przyszłości', 'Kup'],
    ['/art/camp-board/style-old.png', 'Stary Obóz', 'Kup'],
  ]);
  for (const [at, id, price] of [[1, 'camp-style-future', 2000], [2, 'camp-style-old', 500]]) {
    page.sent.length = 0;
    buttonNamed(named(screen, 'camp-style')[at], 'Kup').click();
    await settled();
    assert.equal(named(dialog, 'sheet-title')[0].textContent, 'Kupić wygląd Obozu?');
    assert.ok(textOf(named(dialog, 'sheet-text')[0]).includes(`${price}`), textOf(named(dialog, 'sheet-text')[0]));
    buttonNamed(dialog, 'Kup').click();
    await settled();
    assert.deepEqual(page.sent, [
      { method: 'POST', path: '/api/cosmetics/buy', body: { id, price } },
      { method: 'POST', path: '/api/cosmetics/wear', body: { kind: 'campStyle', id } },
    ]);
  }
});

test('owned and worn: „Włącz” on the camp’s own look takes it off; too few Punkty Systemu: how many are missing', async () => {
  const worn = await shop(hero({ owned: ['camp-style-future'], campStyle: 'camp-style-future' }), 'oboz');
  assert.deepEqual(named(worn, 'camp-style').map(card), [
    ['/art/camp-board/style-plain.png', 'Zwykły', 'Włącz'],
    ['/art/camp-board/style-future.png', 'Obóz przyszłości W użyciu', null],
    ['/art/camp-board/style-old.png', 'Stary Obóz', 'Kup'],
  ]);
  buttonNamed(worn, 'Włącz').click();
  await settled();
  assert.deepEqual(page.sent, [{ method: 'POST', path: '/api/cosmetics/wear', body: { kind: 'campStyle', id: null } }]);
  const poor = await shop({ ...hero(), systemPoints: 120 }, 'oboz');
  const [button] = named(poor, 'camp-style')[1].find((node) => node.tagName === 'BUTTON');
  assert.equal(button.textContent, 'Brakuje 1880 PS');
  assert.equal(typeof button.getAttribute('disabled'), 'string');
});
