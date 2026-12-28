// The Rdzeń's "Sortuj:" over the Skrytka and the sheet of an absorbed
// Artefakt that stays open after "Ulepsz" (src/client/screens/core.js; a
// player through the author, 13.12.2026: „za każdym ulepszeniem trzeba na
// nowo klikać artefakt i dopiero opcję ulepszenia. Dobrze by było, gdyby
// okno ulepszania się nie zamykało za każdym razem. Druga rzecz - brakuje
// możliwości sortowania posiadanych artefaktów według ich rzadkości” and
// „Do tego fajnie by było, gdyby miała było sortować artefakty również
// według rodzaju.”), on just enough of a page (helpers/narrator-page.js): with two
// or more Artefakty in the Skrytka, "Kolejność", "Rzadkość" and "Żywioł"
// under the tabs of the sizes, "Kolejność" (the game's order) at first;
// "Rzadkość" puts the rarest first, the bigger first among equal ones;
// "Żywioł" groups them by element in the game's order, the rarest first
// within each; the order chosen goes with the tab of a size and stays when
// the Rdzeń is opened again. A tap on "Ulepsz" in an absorbed Artefakt's
// sheet leaves the sheet open with the next level, its cost and the
// Odłamki left; "Ulepsz" in the Skrytka opens no sheet. DECISIONS.md,
// „Rdzeń: okno ulepszania zostaje, sortowanie Skrytki (#316–317,
// 13.12.2026)”.

import assert from 'node:assert/strict';
import { afterEach, before, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
let mountCore;
let core;
let upgraded;
const sent = [];

const SIZES = { small: ['Mały', 1], medium: ['Średni', 2], large: ['Duży', 3] };
const RARITIES = ['common', 'rare', 'unique', 'epic', 'legendary', 'mythic', 'divine'];
const ELEMENTS = ['fire', 'frost', 'water', 'lightning', 'earth', 'nature', 'poison', 'sacred'];
const artifact = (id, size, element, rarity, name, upgrade = 0) => ({
  id,
  name,
  element,
  elementName: element,
  color: '#e25822',
  size,
  sizeName: SIZES[size][0],
  sockets: SIZES[size][1],
  rarity,
  rarityName: rarity,
  rarityColor: '#9b9b9b',
  traits: [{ id: 'damage', name: 'Obrażenia', text: 'Obrażenia +1%' }],
  ability: null,
  upgrade,
  maxUpgrade: 10,
  nextCost: 2 + upgrade,
  breakShards: 1,
  dissolveShards: 0,
});
const view = (absorbed, stored, shards = 5) => ({ open: true, sockets: 13, free: 7, perSockets: 10, shards, gem: null, absorbed, stored, resonance: [], resonanceCounts: [2, 4, 6], effects: [] });

before(async () => {
  await page.ready;
  page.state.content = {
    ...page.state.content,
    unlocks: [],
    rarities: RARITIES.map((id) => ({ id, name: id, forms: {}, color: '#9b9b9b' })),
    elements: ELEMENTS.map((id) => ({ id, name: id, from: id, color: '#e25822' })),
  };
  page.state.character = { id: 1, name: 'Ala', level: 135, classLevel: 140, features: ['core'], tutorial: null, activity: null, professions: null };
  globalThis.fetch = async (path, options) => {
    if (options?.method === 'POST') sent.push({ path: String(path), body: JSON.parse(options.body) });
    const answer = String(path) === '/api/core' ? { core } : String(path) === '/api/core/upgrade' ? { core: upgraded } : {};
    return new Response(JSON.stringify(answer), { status: 200 });
  };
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

const stash = () => holder.find((node) => node.classList.contains('core-list--stash'))[0];
const group = (className) => stash().find((node) => node.classList.contains(className))[0];
const options = (className) => group(className)?.find((node) => node.classList.contains('segmented-option')) ?? [];
const sorts = () => options('bag-sort-options').map((one) => one.textContent);
const sorted = () => options('bag-sort-options').filter((one) => one.getAttribute('aria-pressed') === 'true').map((one) => one.textContent);
const tiles = () => stash().find((node) => node.classList.contains('core-tile'));
// Each tile's Artefakt, with its upgrade in the corner.
const names = () => tiles().map((tile) => [tile.getAttribute('title'), ...tile.find((node) => node.classList.contains('slot-level')).map((node) => node.textContent)].join(' '));
const pocket = async (text) => {
  const [one] = stash().find((node) => node.classList.contains('bag-pocket') && node.getAttribute('aria-label') === text);
  assert.ok(one, text);
  one.click();
  await settled();
};
const tap = async (className, text) => {
  const option = options(className).find((one) => one.textContent === text);
  assert.ok(option, text);
  option.click();
  await settled();
};

const STASH = [
  artifact(3, 'small', 'water', 'rare', 'Mały Artefakt wody'),
  artifact(4, 'large', 'fire', 'common', 'Duży Artefakt ognia'),
  artifact(5, 'medium', 'frost', 'epic', 'Średni Artefakt mrozu'),
  artifact(6, 'large', 'water', 'rare', 'Duży Artefakt wody'),
  artifact(7, 'medium', 'fire', 'epic', 'Średni Artefakt ognia'),
];

test('the Skrytka sorts by the game\'s order, by rarity and by element; the order goes with the pocket of a size and stays', async () => {
  core = view([], STASH);
  await open();
  assert.deepEqual(sorts(), ['Kolejność', 'Rzadkość', 'Żywioł']);
  assert.equal(group('bag-sort-options').getAttribute('aria-label'), 'Kolejność Artefaktów: Skrytka Rdzenia');
  assert.deepEqual(sorted(), ['Kolejność']);
  assert.deepEqual(names(), ['Mały Artefakt wody', 'Duży Artefakt ognia', 'Średni Artefakt mrozu', 'Duży Artefakt wody', 'Średni Artefakt ognia']);

  // The rarest first; among equal ones the bigger, then the game's order.
  await tap('bag-sort-options', 'Rzadkość');
  assert.deepEqual(sorted(), ['Rzadkość']);
  assert.deepEqual(names(), ['Średni Artefakt mrozu', 'Średni Artefakt ognia', 'Duży Artefakt wody', 'Mały Artefakt wody', 'Duży Artefakt ognia']);

  // By element in the game's order (fire, frost, water…), the rarest first within each.
  await tap('bag-sort-options', 'Żywioł');
  assert.deepEqual(names(), ['Średni Artefakt ognia', 'Duży Artefakt ognia', 'Średni Artefakt mrozu', 'Duży Artefakt wody', 'Mały Artefakt wody']);

  // With a size's pocket, its Artefakty alone in the order chosen.
  await pocket('Duże: 2 Artefakty');
  assert.deepEqual(sorted(), ['Żywioł']);
  assert.deepEqual(names(), ['Duży Artefakt ognia', 'Duży Artefakt wody']);
  await pocket('Wszystkie: 5 Artefaktów');
  holder.remove();

  // Opened again: the order chosen stays.
  await open();
  assert.deepEqual(sorted(), ['Żywioł']);
  assert.deepEqual(names(), ['Średni Artefakt ognia', 'Duży Artefakt ognia', 'Średni Artefakt mrozu', 'Duży Artefakt wody', 'Mały Artefakt wody']);
  await tap('bag-sort-options', 'Kolejność');
  holder.remove();

  // One Artefakt: nothing to sort.
  core = view([], [STASH[0]]);
  await open();
  assert.deepEqual(sorts(), []);
  assert.deepEqual(names(), ['Mały Artefakt wody']);
});

test('the sockets hold the Artefakty by element, the rarest first in each, then the bigger, then the one upgraded higher', async () => {
  // A moderator, 27.12.2026: „wszystkie ogniste potem trucizny itd”, „wkurza
  // to jak są tak losowo rozstawione”.
  core = view(
    [
      artifact(1, 'small', 'poison', 'epic', 'trucizna epicka'),
      artifact(2, 'small', 'fire', 'common', 'ogień mały'),
      artifact(3, 'large', 'fire', 'common', 'ogień duży'),
      artifact(4, 'small', 'poison', 'divine', 'trucizna boska'),
      artifact(5, 'small', 'fire', 'common', 'ogień mały', 4),
      artifact(6, 'medium', 'fire', 'rare', 'ogień rzadki'),
    ],
    [],
  );
  await open();
  assert.deepEqual(
    holder.find((node) => node.classList.contains('core-socket--taken')).map((node) => node.attributes.title ?? node.title),
    ['ogień rzadki (rare)', 'ogień duży (common)', 'ogień mały +4 (common)', 'ogień mały (common)', 'trucizna boska (divine)', 'trucizna epicka (epic)'],
  );
});

test('"Ulepsz" leaves the absorbed Artefakt\'s sheet open with the next level, its cost and the Odłamki left', async () => {
  const absorbed = artifact(1, 'large', 'fire', 'epic', 'Duży Artefakt ognia');
  core = view([absorbed], [], 9);
  upgraded = view([artifact(1, 'large', 'fire', 'epic', 'Duży Artefakt ognia', 1)], [], 7);
  const dialog = document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  globalThis.HTMLElement ??= globalThis.Node;
  try {
    await open();
    holder.find((node) => node.classList.contains('core-socket--taken'))[0].click();
    await settled();
    assert.equal(dialog.open, true);
    const sheetText = () => dialog.find((node) => node.classList.contains('core-sheet-shards'))[0]?.textContent;
    const upgrade = () => dialog.find((node) => node.classList.contains('core-upgrade'))[0];
    assert.equal(sheetText(), 'Odłamki Rdzenia: 9');
    assert.equal(upgrade().textContent, 'Ulepsz do +1: 2 Odł.');
    upgrade().click();
    await settled();
    assert.deepEqual(sent.at(-1), { path: '/api/core/upgrade', body: { id: 1 } });
    // Still open, drawn anew.
    assert.equal(dialog.open, true);
    assert.equal(dialog.find((node) => node.classList.contains('item-name'))[0].textContent, 'Duży Artefakt ognia +1');
    assert.equal(upgrade().textContent, 'Ulepsz do +2: 3 Odł.');
    assert.equal(sheetText(), 'Odłamki Rdzenia: 7');
    dialog.close();
    holder.remove();

    // An Artefakt of the Skrytka too: its tile opens the same sheet, which stays open.
    core = view([], [artifact(2, 'medium', 'frost', 'rare', 'Średni Artefakt mrozu'), artifact(3, 'small', 'water', 'rare', 'Mały Artefakt wody')], 9);
    upgraded = view([], [artifact(2, 'medium', 'frost', 'rare', 'Średni Artefakt mrozu', 1), artifact(3, 'small', 'water', 'rare', 'Mały Artefakt wody')], 7);
    await open();
    tiles()[0].click();
    await settled();
    assert.equal(dialog.open, true);
    upgrade().click();
    await settled();
    assert.deepEqual(sent.at(-1), { path: '/api/core/upgrade', body: { id: 2 } });
    assert.equal(dialog.open, true);
    assert.equal(dialog.find((node) => node.classList.contains('item-name'))[0].textContent, 'Średni Artefakt mrozu +1');
    dialog.close();
    assert.deepEqual(names(), ['Średni Artefakt mrozu +1', 'Mały Artefakt wody']);
  } finally {
    page.places.delete('#sheet');
  }
});
