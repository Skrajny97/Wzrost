// The ranges of the rarities on the Artefakty's cards (src/client/screens/core.js;
// the author, 16.12.2026: „Zakresy powinny być różne i wraz z poziomem
// rzadkości - Artefakty silniejsze”, after a moderator saw a pospolity and a
// rzadki Mały Artefakt trucizny both at 0,20%: „Czy to normalne?”), on just
// enough of a page (helpers/narrator-page.js): under each number of an
// Artefakt, and of a large one's ability, "Zakres rzadkości: …" as the server
// gives it; where the Rdzeń has a gem, the card says whether its numbers have
// it in them: an absorbed one's do („Wartości z klejnotem Rdzenia: +35%.”),
// a stored one's not yet („Wartości bez klejnotu Rdzenia: po wchłonięciu
// wzrosną o 35%.”); without a gem no such line. The same under „Cechy” in
// the simplified mode.

import assert from 'node:assert/strict';
import { afterEach, before, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
let mountCore;
let core;

const poison = (id, extra = {}) => ({
  id,
  name: 'Mały Artefakt trucizny',
  element: 'poison',
  elementName: 'Trucizna',
  color: '#5a9e3a',
  size: 'small',
  sizeName: 'Mały',
  sockets: 1,
  rarity: 'rare',
  rarityName: 'rzadki',
  rarityColor: '#7fae5c',
  traits: [{ id: 'lifesteal', name: 'Wysysanie', text: '0,23% zadanych obrażeń wraca jako HP', range: '0,20–0,25%' }],
  ability: null,
  gem: 0,
  upgrade: 0,
  maxUpgrade: 10,
  nextCost: 2,
  breakShards: 2,
  dissolveShards: 0,
  ...extra,
});
const nature = (id) =>
  poison(id, {
    name: 'Duży Artefakt natury',
    element: 'nature',
    size: 'large',
    sizeName: 'Duży',
    sockets: 3,
    rarity: 'epic',
    traits: [
      { id: 'hp', name: 'HP', text: '+3% maks. HP', range: '2,8–3,4%' },
      { id: 'vitality', name: 'Witalność', text: '+4% Witalności', range: '3,7–4,5%' },
    ],
    ability: { id: 'rally', name: 'Drugi oddech', text: 'Raz na walkę, gdy HP postaci spadnie poniżej 30% maks. HP, wraca jej 13% maks. HP.', range: '13–14%' },
    gem: 0.35,
  });
const DIAMOND = { id: 'diamond', name: 'Diament', bonus: 0.35, color: '#f2d675' };
const view = (absorbed, stored, gem = DIAMOND) => ({ open: true, sockets: 13, free: 7, perSockets: 10, shards: 5, gem, absorbed, stored, resonance: [], resonanceCounts: [2, 4, 6], effects: [] });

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

const stash = () => holder.find((node) => node.classList.contains('core-list--stash'))[0];
const texts = (root, className) => root.find((node) => node.classList.contains(className)).map((node) => node.textContent);

// An Artefakt's sheet, opened by a tap on the sockets of an absorbed one or on the tile of one
// in the Skrytka.
async function sheetOf(index, className = 'core-socket--taken') {
  const dialog = document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  globalThis.HTMLElement ??= globalThis.Node;
  try {
    holder.find((node) => node.classList.contains(className))[index].click();
    await settled();
  } finally {
    page.places.delete('#sheet');
  }
  return dialog;
}

test('each number of an Artefakt has its rarity\'s range under it; a stored one says its numbers wait for the gem, an absorbed one that they have it', async () => {
  core = view([nature(1)], [poison(2)]);
  await open();
  // The card of one in the Skrytka: the range under the number, and no gem in it yet.
  const stored = await sheetOf(0, 'core-tile');
  assert.deepEqual(texts(stored, 'core-range'), ['Zakres rzadkości: 0,20–0,25%']);
  assert.deepEqual(texts(stored, 'core-gem-note'), ['Wartości bez klejnotu Rdzenia: po wchłonięciu wzrosną o 35%.']);
  const trait = stored.find((node) => node.classList.contains('core-traits'))[0].find((node) => node.tagName === 'LI')[0];
  assert.equal(trait.textContent, '0,23% zadanych obrażeń wraca jako HPZakres rzadkości: 0,20–0,25%');
  // The absorbed one's sheet: each trait's range and the ability's, with the gem.
  const sheet = await sheetOf(0);
  assert.deepEqual(texts(sheet, 'core-range'), ['Zakres rzadkości: 2,8–3,4%', 'Zakres rzadkości: 3,7–4,5%', 'Zakres rzadkości: 13–14%']);
  assert.deepEqual(texts(sheet, 'core-gem-note'), ['Wartości z klejnotem Rdzenia: +35%.']);
});

test('without a gem in the Rdzeń no line of the gem; a number the server gives no range keeps its line alone', async () => {
  core = view([], [poison(2), poison(3, { traits: [{ id: 'lifesteal', name: 'Wysysanie', text: '0,15% zadanych obrażeń wraca jako HP' }] })], null);
  await open();
  const [first, second] = [await sheetOf(0, 'core-tile'), await sheetOf(1, 'core-tile')];
  assert.deepEqual([texts(first, 'core-range'), texts(second, 'core-range')], [['Zakres rzadkości: 0,20–0,25%'], []]);
  assert.deepEqual([texts(first, 'core-gem-note'), texts(second, 'core-gem-note')], [[], []]);
});

test('the simplified mode has the same lines under „Cechy”', async () => {
  core = { ...view([{ ...nature(1), power: 1.5, upgradePower: 0.2 }], [{ ...poison(2), power: 0.4, fits: true }]), power: { now: 120, core: 1.5 } };
  await open();
  // The Moc it would add stands under its tile.
  assert.deepEqual(texts(stash(), 'core-tile-power'), ['+0,4']);
  const fold = (await sheetOf(0, 'core-tile')).find((node) => node.tagName === 'DETAILS')[0];
  assert.ok(fold, 'the „Cechy” fold');
  assert.deepEqual(texts(fold, 'core-range'), ['Zakres rzadkości: 0,20–0,25%']);
  assert.deepEqual(texts(fold, 'core-gem-note'), ['Wartości bez klejnotu Rdzenia: po wchłonięciu wzrosną o 35%.']);
  const sheet = await sheetOf(0);
  assert.deepEqual(texts(sheet, 'core-range'), ['Zakres rzadkości: 2,8–3,4%', 'Zakres rzadkości: 3,7–4,5%', 'Zakres rzadkości: 13–14%']);
  assert.deepEqual(texts(sheet, 'core-gem-note'), ['Wartości z klejnotem Rdzenia: +35%.']);
});

test('how high in its range an Artefakt was drawn stands under its tile, on its card and on the socket of an absorbed one', async () => {
  core = view([{ ...nature(1), roll: 0.34 }], [{ ...poison(2), roll: 0.72 }, { ...poison(3), roll: 0 }]);
  await open();
  const shares = (root, className) => root.find((node) => node.classList.contains(className)).map((node) => node.style.getPropertyValue('--roll'));
  assert.deepEqual(shares(stash(), 'core-roll'), ['72%', '0%']);
  assert.deepEqual(texts(await sheetOf(0, 'core-tile'), 'core-roll-note'), ['Wylosowane wartości: 72% zakresu']);
  assert.deepEqual(shares(holder, 'core-socket-roll'), ['34%']);
  const sheet = await sheetOf(0);
  assert.deepEqual(texts(sheet, 'core-roll-note'), ['Wylosowane wartości: 34% zakresu']);
});
