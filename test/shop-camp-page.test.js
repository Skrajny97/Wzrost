// The Sklep Systemu's part Obóz (screens/shop.js; #292, the author,
// 13.12.2026: „oczywiście nowy wyglad obozu do kupienia w Sklepie
// Systemu?”): the looks of the whole camp with the camp's own, „Stary Obóz”
// among them (old-boards.js), a tile each with a piece of the camp's new board, and in the
// window the same cards as the camp's „Ozdoby Obozu” (camp-decorations.js), bought and
// switched on as there. On just enough of a page (helpers/narrator-page.js);
// the cards' own test: camp-decorations-page.test.js.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';
import { NO_SPACE, buttonNamed, buttonsOf, cardOf, named, openParts, partName, partsOf, shopWindow, textOf, tilesOf, tileWords } from './helpers/shop-page.js';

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
  ...NO_SPACE,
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
    cosmetics: { items: cosmetics.items, space: cosmetics.space, texts: cosmetics.texts },
    winter: { texts: winter.texts },
    skins: { default: 'light', tones: [{ id: 'light', drawn: false }, { id: 'tan', drawn: false }] },
    evolutionArt: { forms: {}, skills: {} },
    animations: { walk: { path: 'art/scenes/path.png' } },
  };
  dialog = shopWindow(page);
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
  globalThis.document.body.append(screen, dialog);
  mountShop(screen, { params: { tab } });
  await settled();
  page.sent.length = 0;
  return screen;
}
const pictureOf = (node) => node.find((one) => one.tagName === 'IMG')[0].getAttribute('src');
const card = (one) => [pictureOf(one), textOf(named(one, 'camp-style-name')[0]), buttonsOf(one)[0]?.textContent ?? null];

test('the part Obóz, between Skórki and Rozszerzenia: the camp’s own look, „Obóz przyszłości” and „Stary Obóz”, bought and worn at once', async () => {
  const screen = await shop(hero(), 'oboz');
  assert.deepEqual(partsOf(screen).map(partName), ['Ramki', 'Tła', 'Aury', 'Ślady', 'Wierzchowiec', 'Chowańce', 'Skórki', 'Obóz', 'Rozszerzenia']);
  assert.deepEqual(openParts(screen), ['Obóz']);
  assert.equal(textOf(named(partsOf(screen)[7], 'bag-pocket-count')[0]), '3');
  assert.deepEqual(tilesOf(screen).map((tile) => [pictureOf(tile), ...tileWords(tile)]), [
    ['/art/camp-board/style-plain.png', 'Zwykły', null, 'W użyciu'],
    ['/art/camp-board/style-future.png', 'Obóz przyszłości', null, '2000 PS'],
    ['/art/camp-board/style-old.png', 'Stary Obóz', null, '500 PS'],
  ]);
  assert.deepEqual(card(cardOf(dialog, tilesOf(screen)[0])), ['/art/camp-board/style-plain.png', 'Zwykły W użyciu', null]);
  for (const [at, id, price, name] of [[1, 'camp-style-future', 2000, 'Obóz przyszłości'], [2, 'camp-style-old', 500, 'Stary Obóz']]) {
    page.sent.length = 0;
    const one = cardOf(dialog, tilesOf(screen)[at]);
    assert.deepEqual(card(one).slice(1), [name, 'Kup']);
    buttonNamed(one, 'Kup').click();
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
  assert.deepEqual(tilesOf(worn).map(tileWords), [
    ['Zwykły', null, 'Masz'],
    ['Obóz przyszłości', null, 'W użyciu'],
    ['Stary Obóz', null, '500 PS'],
  ]);
  assert.deepEqual(card(cardOf(dialog, tilesOf(worn)[1])).slice(1), ['Obóz przyszłości W użyciu', null]);
  buttonNamed(cardOf(dialog, tilesOf(worn)[0]), 'Włącz').click();
  await settled();
  assert.deepEqual(page.sent, [{ method: 'POST', path: '/api/cosmetics/wear', body: { kind: 'campStyle', id: null } }]);
  const poor = await shop({ ...hero(), systemPoints: 120 }, 'oboz');
  const [button] = buttonsOf(cardOf(dialog, tilesOf(poor)[1]));
  assert.equal(button.textContent, 'Brakuje 1880 PS');
  assert.equal(typeof button.getAttribute('disabled'), 'string');
});
