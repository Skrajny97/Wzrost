// "Włóż do Skrzyni Konta" on an item's card (a player through the author,
// 9.12.2026: „przydałby się przycisk włóż do skrzyni jak wejdziesz w
// przedmiot”), on just enough of a page (helpers/narrator-page.js): an item
// in the bag has the button under "Wystaw na Targowisku" once the chest
// opens to the character (content's `chestLevel`); it puts the item in
// through the chest's own API, the sheet closes and the bag shows what the
// server answers. No button below the chest's level, on a worn item's card,
// on a report's copy nor on the chests' own screens (`chest: false`).
// DECISIONS.md, „Podgrupy materiałów i przycisk Włóż do Skrzyni Konta”.

import assert from 'node:assert/strict';
import { before, beforeEach, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
let state;
let itemSheet;
let dialog;
// What the page asked the server.
let sent = [];

const AMULET = { id: 41, base: 'amulet', name: 'Lisi Amulet', slot: 'amulet', slotName: 'Amulet', level: 30, rarity: 'rare', rarityName: 'rzadki', color: '#3aa655', price: 60, properties: ['Wola +2'], lines: [] };

function character({ level = 30, bag = [AMULET], equipment = {} } = {}) {
  return {
    id: 7,
    name: 'Skrzętna',
    level,
    classLevel: level,
    classId: 'warrior',
    features: [],
    tutorial: null,
    activity: null,
    settlementOpen: false,
    market: null,
    bag,
    equipment: { amulet: null, ...equipment },
    stats: [],
    crafting: { pace: 0, queue: [], limit: 5, materials: [], parts: [] },
    camp: { buildings: [] },
    professions: null,
    herbStack: 20,
  };
}

before(async () => {
  await page.ready;
  ({ state } = page);
  state.content = { ...state.content, chestLevel: 20, rarities: [], materials: [], slots: [] };
  // The game's one sheet (index.html's #sheet), found as the page finds it.
  dialog = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.fetch = async (path, options = {}) => {
    const body = options.body ? JSON.parse(options.body) : null;
    sent.push({ method: options.method ?? 'GET', path: String(path), body });
    // The chest takes the item: the bag without it.
    const answer =
      String(path) === '/api/chest/put'
        ? { chest: { slots: 30, items: [], goods: [] }, character: { ...state.character, bag: state.character.bag.filter((item) => item.id !== body.itemId), serverTime: Date.now() } }
        : String(path).includes('/preview')
          ? { changes: {}, verdict: 'same' }
          : {};
    return new Response(JSON.stringify(answer), { status: 200 });
  };
  ({ itemSheet } = await import('../src/client/screens/character.js'));
});

beforeEach(() => {
  sent = [];
  dialog.open = false;
  dialog.replaceChildren();
  page.toastBox.textContent = '';
});

const buttonNamed = (text) => dialog.find((node) => node.tagName === 'BUTTON' && node.textContent === text)[0];
const chestButton = () => buttonNamed('Włóż do Skrzyni Konta');

test("a bag item's card puts it in the Skrzynia Konta: the sheet closes and the bag shows the server's answer", async () => {
  state.character = character();
  itemSheet(AMULET, { equipped: false });
  await settled();
  const button = chestButton();
  assert.ok(button, 'Włóż do Skrzyni Konta');
  // Over the row of "Wyrzuć" and "Załóż", with only the line on binding
  // between: the amulet binds to the account once put on (#418, #453).
  const body = dialog.children[0].children;
  const at = (node) => body.findIndex((one) => one === node || one.contains(node));
  assert.equal(at(button) + 2, at(buttonNamed('Wyrzuć')));
  assert.equal(body[at(button) + 1].textContent, 'Po założeniu przypisze się do konta: nie trafi już do Wymiany, na Targowisko ani do Skrzyni Gildii.');
  button.click();
  await settled();
  assert.deepEqual(
    sent.filter((one) => one.path === '/api/chest/put'),
    [{ method: 'POST', path: '/api/chest/put', body: { itemId: 41 } }],
  );
  assert.equal(dialog.open, false);
  assert.equal(page.toastBox.textContent, 'Lisi Amulet: w Skrzyni Konta.');
  assert.deepEqual(state.character.bag, []);
});

test('no button below the chest\'s level, on a worn item, on a report\'s copy, nor on the chests\' own screens', async () => {
  state.character = character({ level: 19 });
  itemSheet(AMULET, { equipped: false });
  await settled();
  assert.equal(chestButton(), undefined);

  state.character = character({ bag: [], equipment: { amulet: AMULET } });
  itemSheet(AMULET, { equipped: true });
  await settled();
  assert.equal(chestButton(), undefined);

  // A report's copy has no id.
  state.character = character();
  itemSheet({ ...AMULET, id: undefined }, { equipped: false });
  await settled();
  assert.equal(chestButton(), undefined);

  itemSheet(AMULET, { equipped: false, chest: false });
  await settled();
  assert.equal(chestButton(), undefined);

});

// An item bound to the account (#418; since #453 not to the character) has
// the button too, as its card says, but no "Wystaw na Targowisku" and no
// line on binding before „Załóż”.
test('an item bound to the account has the button, and its card says where it may go', async () => {
  state.character = character();
  itemSheet({ ...AMULET, bound: true }, { equipped: false });
  await settled();
  assert.ok(chestButton());
  assert.equal(buttonNamed('Wystaw na Targowisku'), undefined);
  assert.ok(buttonNamed('Wyrzuć'));
  const lines = dialog.find((node) => node.tagName === 'LI' || node.tagName === 'P').map((node) => node.textContent);
  assert.ok(lines.includes('Przypisany do konta: nie trafi do Wymiany, na Targowisko ani do Skrzyni Gildii, ale przez Skrzynię Konta przekażesz go innej swojej postaci.'), lines.join(' | '));
  assert.ok(!lines.some((line) => line.startsWith('Po założeniu przypisze się')), lines.join(' | '));
});
