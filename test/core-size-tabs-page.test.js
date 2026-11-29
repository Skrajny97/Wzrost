// The tabs of the Artefakty's sizes over the Rdzeń's two lists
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
const tabs = (stash) => list(stash).find((node) => node.classList.contains('segmented-option'));
const tabTexts = (stash) => tabs(stash).map((tab) => tab.textContent);
const pressed = (stash) => tabs(stash).filter((tab) => tab.getAttribute('aria-pressed') === 'true').map((tab) => tab.textContent);
const names = (stash) => list(stash).find((node) => node.classList.contains('core-artifact')).map((card) => card.find((node) => node.classList.contains('item-name'))[0].textContent);
const line = (stash) => list(stash).find((node) => node.tagName === 'P' && node.classList.contains('muted')).map((node) => node.textContent);
const tap = async (stash, text) => {
  const tab = tabs(stash).find((one) => one.textContent === text);
  assert.ok(tab, text);
  tab.click();
  await settled();
};

test('each list has the tabs of the sizes, each with its count; a tap shows that size alone', async () => {
  core = view([artifact(1, 'large', 'Duży Artefakt ognia'), artifact(2, 'small', 'Mały Artefakt ognia')], [artifact(3, 'large', 'Duży Artefakt mrozu'), artifact(4, 'medium', 'Średni Artefakt wody'), artifact(5, 'medium', 'Średni Artefakt ziemi')]);
  await open();
  assert.deepEqual(tabTexts(false), ['Wszystkie (2)', 'Duże (1)', 'Średnie', 'Małe (1)']);
  assert.deepEqual(tabTexts(true), ['Wszystkie (3)', 'Duże (1)', 'Średnie (2)', 'Małe']);
  assert.deepEqual([pressed(false), pressed(true)], [['Wszystkie (2)'], ['Wszystkie (3)']]);
  assert.deepEqual(names(true), ['Duży Artefakt mrozu', 'Średni Artefakt wody', 'Średni Artefakt ziemi']);

  await tap(true, 'Średnie (2)');
  assert.deepEqual(pressed(true), ['Średnie (2)']);
  assert.deepEqual(names(true), ['Średni Artefakt wody', 'Średni Artefakt ziemi']);
  // The other list stays as it was.
  assert.deepEqual(names(false), ['Duży Artefakt ognia', 'Mały Artefakt ognia']);

  await tap(true, 'Małe');
  assert.deepEqual([names(true), line(true)], [[], ['W Skrytce nie ma małych Artefaktów.']]);
  await tap(false, 'Średnie');
  assert.deepEqual([names(false), line(false)], [[], ['Rdzeń nie ma średnich Artefaktów.']]);
  await tap(false, 'Duże (1)');
  assert.deepEqual(names(false), ['Duży Artefakt ognia']);
});

test('the tabs chosen stay while the page is open, and an empty list has no tabs', async () => {
  core = view([artifact(1, 'large', 'Duży Artefakt ognia'), artifact(2, 'small', 'Mały Artefakt ognia')], [artifact(4, 'medium', 'Średni Artefakt wody'), artifact(6, 'small', 'Mały Artefakt trucizny')]);
  await open();
  assert.deepEqual([pressed(false), pressed(true)], [['Duże (1)'], ['Małe (1)']]);
  assert.deepEqual([names(false), names(true)], [['Duży Artefakt ognia'], ['Mały Artefakt trucizny']]);
  await tap(true, 'Wszystkie (2)');
  assert.deepEqual(names(true), ['Średni Artefakt wody', 'Mały Artefakt trucizny']);
  holder.remove();

  core = view([artifact(1, 'large', 'Duży Artefakt ognia')], []);
  await open();
  assert.deepEqual(tabs(true), []);
  assert.deepEqual(line(true), ['Skrytka jest pusta. Artefakty zostawiają strażnicy Labiryntu Systemu i czempioni Wież.']);
});
