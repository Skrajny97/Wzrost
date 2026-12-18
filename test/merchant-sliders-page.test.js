// The merchants' sliders (the author, 14.12.2026: „przy sprzedaży i kupnie
// rzeczy u handlarzy powinny być suwaki poza samymi plusami”), on just
// enough of a page (helpers/narrator-page.js), through Wszebor's Garbarnia
// (tannery.js): on Kup his materials are tiles (#429, shop-tiles.js), and
// the one tapped opens under them, where the Stół rozbiórki's slider
// (piecesPicker, craft-table.js) beside "−" and "+" chooses how many, one
// to start with, "najwięcej" for as many as the gold allows (or as the
// day's legendary pieces left), and "Kup za" shows the gold they take; a
// second tap folds it, and where nothing can be bought the reason stands in
// place of the slider; his Sprzedaj sheet the same, with "wszystkie" for
// the whole stack. What the slider says goes to the server. DECISIONS.md,
// „Suwaki u handlarzy” and „Sklepy jako kafelki”.

import assert from 'node:assert/strict';
import { before, beforeEach, describe, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
let state;
let tanneryCard;
let dialog;
// What the page asked the server, and what each path answers.
let sent = [];
let applied = [];

const MATERIAL = { key: 'material:rare', rarity: 'rare', color: '#3aa655' };
const GOOD = { kind: 'material', key: 'material:rare', name: 'Materiał rzadki', rarity: 'rare', material: MATERIAL, price: 30 };
const LEGEND = { kind: 'material', key: 'material:legendary', name: 'Materiał legendarny', rarity: 'legendary', material: { ...MATERIAL, key: 'material:legendary', rarity: 'legendary' }, price: 100 };
const STACK = { kind: 'material', key: 'material:rare', name: 'Materiał rzadki', rarity: 'rare', material: MATERIAL, count: 12, price: 2.5, scrap: 2 };

const view = (legendary) => ({
  shop: { goods: [GOOD], discount: 0, slower: 0, next: null, ...(legendary && { legendary }) },
  trade: { today: 0, daily: 50 },
  premium: 0.25,
  best: false,
  goods: [STACK],
  stitch: { goods: [] },
});

before(async () => {
  await page.ready;
  ({ state } = page);
  state.content = { ...state.content, rarities: [] };
  // The game's one sheet (index.html's #sheet), found as the page finds it.
  dialog = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.fetch = async (path, options = {}) => {
    const body = options.body ? JSON.parse(options.body) : null;
    sent.push({ path: String(path), body });
    const answer = String(path).endsWith('/buy')
      ? { bought: { name: 'Materiał rzadki', count: body.count, gold: body.count * 30, points: 0 } }
      : { sold: { gold: Math.floor(body.count * 2.5), points: 0 } };
    return new Response(JSON.stringify(answer), { status: 200 });
  };
  ({ tanneryCard } = await import('../src/client/tannery.js'));
});

beforeEach(() => {
  sent = [];
  applied = [];
  dialog.open = false;
  dialog.replaceChildren();
  page.toastBox.textContent = '';
  state.character = { ...state.character, gold: 1000, level: 40 };
});

// Where the count is chosen: the good open under the tiles on Kup, the
// sheet on Sprzedaj.
let card;
let root;
const inSheet = (match) => root.find(match);
const button = (text) => inSheet((node) => node.tagName === 'BUTTON' && node.textContent === text)[0];
const labelled = (label) => inSheet((node) => node.getAttribute('aria-label') === label)[0];
const slider = () => inSheet((node) => node.getAttribute('type') === 'range')[0];
const shown = () => inSheet((node) => node.classList.contains('fire-trade-amount'))[0].textContent;
const actions = () => inSheet((node) => node.classList.contains('sheet-actions'))[0].children.map((node) => node.textContent);
// The slider moved to `count`, as a finger leaves it.
const slide = (count) => {
  const range = slider();
  range.value = String(count);
  range.dispatchEvent({ type: 'input' });
};
// The tiles of Kup, the good open under them and its "Kup za".
const tiles = () => card.find((node) => node.getAttribute('data-shop-pick') !== null);
const panel = () => card.find((node) => node.getAttribute('data-shop-panel') !== null)[0] ?? null;
const go = () => panel().find((node) => node.getAttribute('data-shop-go') !== null)[0] ?? null;
// The card's tab `tab`: on Kup the tile of its good `row` (the first one at
// first) opened afresh, with one on its slider; on Sprzedaj the sheet of the
// `name` button of its row.
function open(tab, name, { legendary, row = 0 } = {}) {
  card = tanneryCard(view(legendary), { tab, pick() {}, apply: (answer) => applied.push(answer), stitch() {} });
  if (tab === 'buy') {
    // A good left open by the test before is folded first.
    if (tiles()[row].getAttribute('aria-pressed') === 'true') tiles()[row].click();
    tiles()[row].click();
    root = panel();
    return;
  }
  root = dialog;
  card.find((node) => node.tagName === 'BUTTON' && node.textContent === name && node.classList.contains('button--small'))[row].click();
}

describe("the merchants' sliders on the page", () => {
  test('buying from Wszebor: his material a tile with its price, opened under them with one at first, the slider, "−", and "najwięcej" as far as the gold goes; "Kup za" the gold, and the count chosen goes to the server', async () => {
    open('buy', 'Kup');
    assert.equal(dialog.open, false);
    assert.deepEqual(
      tiles().map((tile) => [tile.getAttribute('aria-pressed'), tile.getAttribute('aria-label')]),
      [['true', 'Materiał rzadki: 30 złota za sztukę']],
    );
    assert.equal(card.find((node) => node.classList.contains('shop-tile-price'))[0].textContent, '30');
    assert.equal(inSheet((node) => node.classList.contains('item-title'))[0].textContent, 'Materiał rzadki');
    const range = slider();
    assert.deepEqual([range.getAttribute('min'), range.getAttribute('max'), range.getAttribute('aria-label')], ['1', '33', 'Ile sztuk']);
    assert.equal(shown(), '1 szt.');
    assert.equal(go().textContent, 'Kup za 30 zł');
    assert.equal(labelled('Mniej').disabled, true);
    assert.equal(labelled('Więcej').disabled, false);
    slide(10);
    assert.equal(shown(), '10 szt.');
    assert.equal(range.getAttribute('aria-valuetext'), '10 szt.');
    assert.equal(go().textContent, 'Kup za 300 zł');
    labelled('Mniej').click();
    assert.equal(shown(), '9 szt.');
    // Past the end the slider stops at the most.
    slide(50);
    assert.equal(shown(), '33 szt.');
    labelled('Mniej').click();
    button('najwięcej').click();
    assert.equal(shown(), '33 szt.');
    assert.equal(labelled('Więcej').disabled, true);
    button('Kup za 990 zł').click();
    await settled();
    assert.deepEqual(sent, [{ path: '/api/settlement/tannery/buy', body: { key: 'material:rare', count: 33 } }]);
    assert.equal(applied.length, 1);
    assert.equal(page.toastBox.textContent, 'Kupione: Materiał rzadki ×33 za 990 zł.');
  });

  test('a second tap on the open tile folds it, and the hint stands under the tiles again', () => {
    open('buy', 'Kup');
    tiles()[0].click();
    assert.equal(tiles()[0].getAttribute('aria-pressed'), 'false');
    assert.equal(panel(), null);
    assert.ok(card.find((node) => node.textContent === 'Stuknij towar, żeby zobaczyć, co to jest, i go kupić.').length > 0);
  });

  test('without the gold for one piece the reason stands in place of the slider', () => {
    state.character = { ...state.character, gold: 20 };
    open('buy', 'Kup');
    assert.equal(slider(), undefined);
    assert.equal(go(), null);
    assert.ok(inSheet((node) => node.textContent === 'Brakuje złota: jedna sztuka kosztuje 30 złota.').length > 0);
  });

  test('of the legendary materials the slider goes no further than the pieces left of the day', async () => {
    // The rare material's tile first, the legendary one after it.
    open('buy', 'Kup', { legendary: { goods: [LEGEND], pieces: 5, left: 2, from: null }, row: 1 });
    assert.equal(slider().getAttribute('max'), '2');
    assert.ok(inSheet((node) => node.textContent === 'Dziś zostało: 2 z 5').length > 0);
    button('najwięcej').click();
    assert.equal(shown(), '2 szt.');
    assert.equal(go().textContent, 'Kup za 200 zł');
  });

  test('with none of the day\'s legendary pieces left its tile dims and opens to why', () => {
    open('buy', 'Kup', { legendary: { goods: [LEGEND], pieces: 5, left: 0, from: null }, row: 1 });
    assert.deepEqual(
      tiles().map((tile) => tile.classList.contains('slot--locked')),
      [false, true],
    );
    assert.equal(slider(), undefined);
    assert.ok(inSheet((node) => node.textContent === 'Na dziś Wszebor nie sprzeda Ci już legendarnych materiałów. Wróć jutro.').length > 0);
  });

  test('selling to Wszebor: one at first, the slider and "wszystkie" for the whole stack; "Sprzedaj za" the gold, and the count chosen goes to the server', async () => {
    open('sell', 'Sprzedaj');
    const range = slider();
    assert.deepEqual([range.getAttribute('min'), range.getAttribute('max')], ['1', '12']);
    assert.equal(shown(), '1 szt.');
    assert.deepEqual(actions(), ['Anuluj', 'Sprzedaj za 2 zł.']);
    slide(4);
    assert.deepEqual(actions(), ['Anuluj', 'Sprzedaj za 10 zł.']);
    labelled('Więcej').click();
    assert.equal(shown(), '5 szt.');
    button('wszystkie').click();
    assert.equal(shown(), '12 szt.');
    assert.equal(labelled('Więcej').disabled, true);
    button('Sprzedaj za 30 zł.').click();
    await settled();
    assert.deepEqual(sent, [{ path: '/api/settlement/tannery', body: { key: 'material:rare', count: 12 } }]);
    assert.equal(page.toastBox.textContent, 'Wszebor płaci 30 zł.');
  });
});
