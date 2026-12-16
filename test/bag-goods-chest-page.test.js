// "Włóż do Skrzyni Konta" on the cards of the bag's goods (#376; the author,
// 15.12.2026: „wszystkim kategoriom przedmiotów trzeba dać przycisk włóż do
// skrzyni taki jak w przedmiotach ekwipowalnych”), on just enough of a page
// (helpers/narrator-page.js): the card of a herb, a potion, a material, a
// part, a mineral and a good of the Spiżarnia has the button under "Wystaw
// na Targowisku" once the chest opens to the character (content's
// `chestLevel`), with the pieces chosen on the card's slider; it puts them
// in through the chest's own API (src/client/chest-put.js), the sheet closes
// and the bag shows what the server answers. Below the chest's level, no
// button, and a part's card no slider either while nothing takes its
// pieces. An item's card: bag-chest-page.test.js. DECISIONS.md, „Włóż do
// Skrzyni Konta na kartach towarów (#376)”.

import assert from 'node:assert/strict';
import { before, beforeEach, describe, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
let state;
let mountCharacter;
let dialog;
// What the page asked the server.
let sent = [];

const HERB = { id: 'mint', name: 'Mięta', count: 5, price: 1, description: 'Chłodna w smaku.' };
const POTION = { id: 'small-heal', name: 'Mała mikstura leczenia', count: 4, price: 2, description: 'Leczy rany.' };
const MATERIAL = { key: 'material:common', materialId: 'material', name: 'Materiał', label: 'materiał pospolity', rarity: 'common', rarityName: 'pospolity', color: '#999', count: 12, part: 'Ścinki', price: 10 };
const PART = { id: 'scraps-common', name: 'Ścinki', count: 7, color: '#999', description: 'Drobne części.' };
const ORE = { id: 'iron-ore', name: 'Ruda żelaza', kind: 'ore', rarityNames: ['pospolita'], color: '#999', count: 6, price: 3, description: 'Szara i ciężka.' };
const FISH = { id: 'carp', name: 'Karp', group: 'fish', count: 9, price: 4, description: 'Spory karp.' };

function character({ level = 30 } = {}) {
  return {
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
    crafting: { pace: 0, queue: [], limit: 5, materials: [MATERIAL], parts: [PART] },
    camp: { buildings: [] },
    professions: null,
    herbStack: 1000,
    herbs: [HERB],
    potions: [POTION],
    minerals: [ORE],
    pantry: [FISH],
  };
}

before(async () => {
  await page.ready;
  ({ state } = page);
  state.content = { ...state.content, chestLevel: 20, rarities: [], materials: [{ id: 'material', name: 'Materiał', description: 'Z pokonanych stworów.' }], slots: [] };
  // The game's one sheet (index.html's #sheet), found as the page finds it.
  dialog = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  globalThis.HTMLElement ??= globalThis.Node;
  // The portrait's layers ask whether a picture is drawn (cosmetics.js).
  globalThis.SVGElement ??= class {};
  globalThis.fetch = async (path, options = {}) => {
    const body = options.body ? JSON.parse(options.body) : null;
    sent.push({ method: options.method ?? 'GET', path: String(path), body });
    // The chest takes the herbs: the character with fewer of them. The
    // account has this character alone.
    const answer =
      String(path) === '/api/characters'
        ? { characters: [] }
        : String(path) === '/api/chest/goods/put'
        ? { chest: { slots: 30, items: [], goods: [] }, character: { ...state.character, herbs: body.kind === 'herb' ? [{ ...HERB, count: HERB.count - body.count }] : state.character.herbs, serverTime: Date.now() } }
        : {};
    return new Response(JSON.stringify(answer), { status: 200 });
  };
  ({ mountCharacter } = await import('../src/client/screens/character.js'));
});

beforeEach(() => {
  sent = [];
  dialog.open = false;
  dialog.replaceChildren();
  page.toastBox.textContent = '';
});

const buttons = (root) => root.find((node) => node.tagName === 'BUTTON');
const chestButton = () => buttons(dialog).find((node) => /Skrzyni Konta$/.test(node.textContent));
const slider = () => dialog.find((node) => node.tagName === 'INPUT' && node.getAttribute('type') === 'range')[0];

// The bag's pocket named `tab` (its label „Zioła: 3”, 1878 A), then the
// card of the tile whose label starts with `name`.
async function openCard(tab, name) {
  const screen = globalThis.document.createElement('main');
  mountCharacter(screen);
  await settled();
  buttons(screen)
    .find((node) => node.classList.contains('bag-pocket') && (node.getAttribute('aria-label') ?? '').startsWith(`${tab}:`))
    .click();
  await settled();
  buttons(screen)
    .find((node) => node.classList.contains('slot--bag') && (node.getAttribute('aria-label') ?? '').startsWith(name))
    .click();
  await settled();
}

describe("„Włóż do Skrzyni Konta” on the cards of the bag's goods", () => {
  const KINDS = [
    { tab: 'Zioła', good: HERB, kind: 'herb', id: 'mint' },
    { tab: 'Mikstury', good: POTION, kind: 'potion', id: 'small-heal' },
    { tab: 'Materiały', good: { ...MATERIAL, name: 'Materiał pospolity' }, kind: 'material', id: 'material:common' },
    { tab: 'Części', good: PART, kind: 'part', id: 'scraps-common' },
    { tab: 'Minerały', good: ORE, kind: 'mineral', id: 'iron-ore' },
    { tab: 'Spiżarnia', good: FISH, kind: 'pantry', id: 'carp' },
  ];
  for (const { tab, good, kind, id } of KINDS) {
    test(`${tab}: the pieces chosen on the card go into the chest at once`, async () => {
      state.character = character();
      await openCard(tab, good.name);
      const button = chestButton();
      assert.ok(button, `${tab}: Włóż do Skrzyni Konta`);
      // One piece to start with, as on the card's slider; "+" twice, three.
      assert.equal(button.textContent, 'Włóż 1 szt. do Skrzyni Konta');
      assert.equal(slider().getAttribute('max'), String(good.count));
      const more = buttons(dialog).find((node) => node.getAttribute('aria-label') === 'Więcej');
      more.click();
      more.click();
      assert.equal(button.textContent, 'Włóż 3 szt. do Skrzyni Konta');
      button.click();
      await settled();
      assert.deepEqual(
        sent.filter((one) => one.path === '/api/chest/goods/put'),
        [{ method: 'POST', path: '/api/chest/goods/put', body: { kind, id, count: 3 } }],
      );
      assert.equal(dialog.open, false);
      assert.equal(page.toastBox.textContent, `${good.name}: 3 szt. w Skrzyni Konta.`);
    });
  }

  test("the bag shows the server's answer: two of five herbs left after three went in", async () => {
    state.character = character();
    await openCard('Zioła', 'Mięta');
    const more = buttons(dialog).find((node) => node.getAttribute('aria-label') === 'Więcej');
    more.click();
    more.click();
    chestButton().click();
    await settled();
    assert.deepEqual(state.character.herbs, [{ ...HERB, count: 2 }]);
  });

  test("below the chest's level, no button; a part's card no slider either while nothing takes its pieces", async () => {
    state.character = character({ level: 19 });
    for (const { tab, good } of KINDS) {
      await openCard(tab, good.name);
      assert.equal(chestButton(), undefined, tab);
    }
    await openCard('Części', 'Ścinki');
    assert.equal(slider(), undefined);
    assert.equal(sent.filter((one) => one.path === '/api/chest/goods/put').length, 0);
  });
});
