// The tabs of the Artefakty's sizes over the Skrytka Rdzenia, and since
// 1.12.2026 the absorbed Artefakty only in their sockets, a tap opening one,
// formerly the tabs over the Rdzeń's two lists
// (src/client/screens/core.js; a player, 29.11.2026: „w rdzeniu fajnie
// gdyby były zakładki (takie jak w ekwipunku) na rdzenie i podział duże,
// średnie małe”), on just enough of a page (helpers/narrator-page.js): over
// the Artefakty absorbed and over the Skrytka's "Wszystkie", "Duże",
// "Średnie" and "Małe", each with its count while it has any; a tap shows
// that list's Artefakty of the size alone, or the short line of a tab with
// none, and leaves the other list as it was; the tabs chosen stay when the
// Rdzeń is opened again; an empty list has its own line and no tabs.
// DECISIONS.md, „Rdzeń w zakładkach i umiejętności innych postaci
// (29.11.2026)”.

import assert from 'node:assert/strict';
import { afterEach, before, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
let mountCore;
let core;

const SIZES = { small: ['Mały', 1], medium: ['Średni', 2], large: ['Duży', 3] };
const artifact = (id, size, name) => ({
  id,
  name,
  element: 'fire',
  elementName: 'Ogień',
  color: '#e25822',
  size,
  sizeName: SIZES[size][0],
  sockets: SIZES[size][1],
  rarity: 'common',
  rarityName: 'pospolity',
  rarityColor: '#9b9b9b',
  traits: [{ id: 'damage', name: 'Obrażenia', text: 'Obrażenia +1%' }],
  ability: null,
  upgrade: 0,
  maxUpgrade: 10,
  nextCost: 2,
  breakShards: 1,
  dissolveShards: 0,
});
const view = (absorbed, stored) => ({ open: true, sockets: 13, free: 7, perSockets: 10, shards: 5, gem: null, absorbed, stored, resonance: [], resonanceCounts: [2, 4, 6], effects: [] });

before(async () => {
  await page.ready;
  page.state.content = { ...page.state.content, unlocks: [] };
  page.state.character = { id: 1, name: 'Ala', level: 135, classLevel: 140, features: ['core'], tutorial: null, activity: null, professions: null };
  globalThis.fetch = async (path) => new Response(JSON.stringify(String(path) === '/api/core' ? { core } : {}), { status: 200 });
  ({ mountCore } = await import('../src/client/screens/core.js'));
});

let holder;
async function open() {
  holder = document.createElement('div');
  document.body.append(holder);
  mountCore(holder, {});
  await settled();
}
afterEach(() => holder?.remove());

// The list of the absorbed Artefakty, or the Skrytka's.
const list = (stash) => holder.find((node) => node.classList.contains('core-list') && node.classList.contains('core-list--stash') === stash)[0];
// The pockets of the sizes, each with a picture of its own (the author, 28.12.2026).
const pockets = () => list(true).find((node) => node.classList.contains('bag-pocket'));
const said = (nodes) => nodes.map((node) => node.getAttribute('aria-label'));
const pressed = () => said(pockets().filter((one) => one.getAttribute('aria-pressed') === 'true'));
const tiles = () => list(true).find((node) => node.classList.contains('core-tile'));
const names = () => tiles().map((tile) => tile.getAttribute('title'));
const line = () => list(true).find((node) => node.tagName === 'P' && node.classList.contains('muted')).map((node) => node.textContent);
const tap = async (text) => {
  const pocket = pockets().find((one) => one.getAttribute('aria-label') === text);
  assert.ok(pocket, text);
  pocket.click();
  await settled();
};

// The absorbed Artefakty's sockets in the Rdzeń's card.
const sockets = () => holder.find((node) => node.classList.contains('core-socket--taken'));

test('the Skrytka has a pocket for each size, with its picture and count, and tiles in it; a tap shows that size alone', async () => {
  core = view([artifact(1, 'large', 'Duży Artefakt ognia'), artifact(2, 'small', 'Mały Artefakt ognia')], [artifact(3, 'large', 'Duży Artefakt mrozu'), artifact(4, 'medium', 'Średni Artefakt wody'), artifact(5, 'medium', 'Średni Artefakt ziemi')]);
  await open();
  assert.deepEqual(said(pockets()), ['Wszystkie: 3 Artefakty', 'Duże: 1 Artefakt', 'Średnie: 2 Artefakty', 'Małe: 0 Artefaktów']);
  assert.deepEqual(pockets().map((one) => one.find((node) => node.tagName === 'IMG')[0].getAttribute('src')), ['all', 'large', 'medium', 'small'].map((size) => `/art/core-sizes/${size}.png`));
  assert.deepEqual(pressed(), ['Wszystkie: 3 Artefakty']);
  assert.deepEqual(names(), ['Duży Artefakt mrozu', 'Średni Artefakt wody', 'Średni Artefakt ziemi']);
  await tap('Średnie: 2 Artefakty');
  assert.deepEqual(pressed(), ['Średnie: 2 Artefakty']);
  assert.deepEqual(names(), ['Średni Artefakt wody', 'Średni Artefakt ziemi']);
  await tap('Małe: 0 Artefaktów');
  assert.deepEqual([names(), line()], [[], ['W Skrytce nie ma małych Artefaktów.']]);
});

// The author, 1.12.2026: „Wchłonięte Artefakty w Rdzeniu powinny być
// reprezentowane tylko graficznie a ich statystyki itp wyświetlane po
// kliknięciu w zajmowane przez nie gniazda”.
test('the absorbed Artefakty show only in their sockets; a tap on one opens its card with Ulepsz and Rozpuść', async () => {
  core = view([artifact(1, 'large', 'Duży Artefakt ognia'), artifact(2, 'small', 'Mały Artefakt ognia')], []);
  await open();
  // No list of the absorbed ones on the page.
  assert.equal(holder.find((node) => node.classList.contains('core-list') && !node.classList.contains('core-list--stash')).length, 0);
  assert.equal(holder.find((node) => node.classList.contains('core-artifact')).length, 0);
  assert.deepEqual(sockets().map((socket) => [socket.tagName, socket.getAttribute('aria-label')]), [
    // Each with its rarity (#510).
    ['BUTTON', 'Duży Artefakt ognia (pospolity): zobacz cechy'],
    ['BUTTON', 'Mały Artefakt ognia (pospolity): zobacz cechy'],
  ]);
  assert.ok(holder.textContent.includes('Stuknij Artefakt w gnieździe, żeby zobaczyć jego cechy.'));
  // The game's one sheet (index.html's #sheet), found as the page finds it.
  const dialog = document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  globalThis.HTMLElement ??= globalThis.Node;
  sockets()[0].click();
  await settled();
  const sheet = dialog.find((node) => node.classList.contains('core-artifacts--sheet'))[0];
  page.places.delete('#sheet');
  assert.ok(sheet, 'the sheet of the Artefakt');
  assert.equal(sheet.find((node) => node.classList.contains('item-name'))[0].textContent, 'Duży Artefakt ognia');
  const buttons = sheet.find((node) => node.tagName === 'BUTTON').map((button) => button.textContent);
  assert.deepEqual(buttons, ['Ulepsz do +1: 2 Odł.', 'Rozpuść']);
});

test("the Skrytka's pocket chosen stays while the page is open; an empty Skrytka and an empty Rdzeń have their lines", async () => {
  core = view([artifact(1, 'large', 'Duży Artefakt ognia')], [artifact(4, 'medium', 'Średni Artefakt wody'), artifact(6, 'small', 'Mały Artefakt trucizny')]);
  await open();
  assert.deepEqual(pressed(), ['Małe: 1 Artefakt']);
  assert.deepEqual(names(), ['Mały Artefakt trucizny']);
  await tap('Wszystkie: 2 Artefakty');
  assert.deepEqual(names(), ['Średni Artefakt wody', 'Mały Artefakt trucizny']);
  holder.remove();

  core = view([], []);
  await open();
  assert.deepEqual(pockets(), []);
  assert.deepEqual(line(), ['Skrytka jest pusta. Artefakty zostawiają strażnicy Labiryntu Systemu i czempioni Wież.']);
  assert.deepEqual(sockets(), []);
  assert.ok(holder.textContent.includes('Rdzeń nie ma jeszcze Artefaktów. Wchłoń je ze Skrytki poniżej.'));
});
