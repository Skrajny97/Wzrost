// What of a pocket of the backpack lies elsewhere, said over its goods: the
// pieces in the Skrzynia Konta, which the workshops count as at hand, and
// the materials waiting on the Stół rozbiórki (a player's report,
// 23.12.2026: „znikły mi z podglądu, a w warsztacie dalej mam do
// przeróbki”). On just enough of a page (helpers/narrator-page.js).

import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
let state;
let mountCharacter;
let stock = {};

const ORDER = { id: 'a', kind: 'material', materialId: 'material', name: 'Materiał rzadki', count: 40, parts: 40, startsAt: 0, endsAt: 9e15 };
const ITEM = { id: 'b', kind: 'items', materialId: null, name: 'Przedmioty', count: 3, parts: 3, startsAt: 0, endsAt: 9e15 };

const character = ({ queue = [], level = 30, minerals = [] } = {}) => ({
  id: 7,
  name: 'Skrzętna',
  level,
  classLevel: level,
  classId: 'warrior',
  className: 'Wojownik',
  position: 'front',
  appearance: 'female',
  gear: ['sword', 'axe', 'shield', 'helmet', 'chainmail'],
  features: [],
  tutorial: null,
  activity: null,
  settlementOpen: false,
  market: null,
  team: [],
  bag: [],
  bagUsed: 0,
  bagCapacity: 30,
  equipment: {},
  stats: [],
  crafting: { pace: 1, queue, limit: 5, materials: [], parts: [] },
  camp: { buildings: [{ id: 'stol-rozbiorki', crafts: true }] },
  professions: null,
  herbStack: 1000,
  herbs: [],
  potions: [],
  minerals,
  pantry: [],
});

before(async () => {
  await page.ready;
  ({ state } = page);
  state.content = { ...state.content, chestLevel: 20, rarities: [], materials: [], slots: [] };
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.SVGElement ??= class {};
  globalThis.fetch = async (path) => new Response(JSON.stringify(String(path).startsWith('/api/chest/stock') ? { stock } : { characters: [] }), { status: 200 });
  ({ mountCharacter } = await import('../src/client/screens/character.js'));
});

// The pocket named `tab` opened, and what stands in it.
async function pocket(tab) {
  state.chest.at = {};
  const screen = globalThis.document.createElement('main');
  mountCharacter(screen);
  await settled();
  screen
    .find((node) => node.tagName === 'BUTTON' && node.classList.contains('bag-pocket') && (node.getAttribute('aria-label') ?? '').startsWith(`${tab}:`))[0]
    .click();
  await settled();
  await settled();
  const [body] = screen.find((node) => node.classList?.contains('bag-pocket-body'));
  const links = body.find((node) => node.tagName === 'A').map((node) => [node.textContent, node.getAttribute('href')]);
  return { text: body.textContent, links };
}

test('materials ordered on the Stół rozbiórki are named over their empty pocket, items taken apart are not', async () => {
  stock = { material: {} };
  state.character = character({ queue: [ORDER, ITEM] });
  const { text, links } = await pocket('Materiały');
  assert.deepEqual(links, [['W kolejce Stołu rozbiórki: 40 szt.', '#/oboz/stol-rozbiorki']]);
  assert.match(text, /Ta kieszeń plecaka jest pusta\./);
  assert.doesNotMatch(text, /Z pokonanych stworów/);
});

test("the Skrzynia Konta's pieces are named in every pocket of goods", async () => {
  stock = { mineral: { quartz: 1200, agate: 34 } };
  state.character = character({ minerals: [{ id: 'quartz', name: 'Kwarc', kind: 'gem', rarityNames: [], color: '#999', count: 2, price: 1, description: '' }] });
  const { links } = await pocket('Minerały');
  assert.equal(links.length, 1);
  assert.match(links[0][0], /^W Skrzyni Konta: 1.?234 szt\.$/);
  assert.equal(links[0][1], '#/oboz/skrzynia-konta');
});

test('with nothing elsewhere an empty pocket says where its goods come from, and below the chest’s level nothing is asked for', async () => {
  stock = { material: { 'material:rare': 9 } };
  state.character = character({ level: 10 });
  const { text, links } = await pocket('Materiały');
  assert.deepEqual(links, []);
  assert.match(text, /Z pokonanych stworów/);
});
