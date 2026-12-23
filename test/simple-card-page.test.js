// The card of a bag item in the simplified mode (1690 A) when the character
// cannot wear it, on just enough of a page (helpers/narrator-page.js): as
// short as the card of one it can (the author, 12.12.2026: „tryb uproszczony
// miałem włączony a jeden z przedmiotów dalej normalnie się pokazywał a nie w
// uproszczeniu”), its head, at once why, and all its numbers under
// „Szczegóły: wszystkie liczby”; out of the simplified mode the whole card,
// with why at its bottom, as before.

import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
let state;
let itemSheet;
let dialog;

const STAFF = {
  id: 1,
  name: 'Kostur burzy',
  base: 'staff',
  slot: 'weapon',
  slotName: 'Broń',
  level: 86,
  rarity: 'rare',
  rarityName: 'rzadki',
  color: '#4f8fe0',
  price: 258,
  properties: ['Obrażenia: 58–90 (magiczne)', 'Intelekt: +40'],
  lines: [{ id: 'intellect', label: 'Intelekt', value: 40, text: '+40' }],
  classIds: ['mage'],
  classNames: ['Mag'],
  classLevel: null,
};

function character(simpleMode) {
  return {
    id: 7,
    name: 'Prostoduszna',
    level: 90,
    classLevel: 90,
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
    bag: [STAFF],
    bagUsed: 1,
    bagCapacity: 30,
    equipment: { weapon: null },
    stats: [],
    crafting: { pace: 0, queue: [], limit: 5, materials: [], parts: [] },
    camp: { buildings: [] },
    professions: null,
    herbStack: 20,
    simpleMode,
  };
}

before(async () => {
  await page.ready;
  ({ state } = page);
  state.content = { ...state.content, rarities: [], materials: [], slots: [] };
  dialog = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.SVGElement ??= class {};
  globalThis.fetch = async () => new Response(JSON.stringify({}), { status: 200 });
  ({ itemSheet } = await import('../src/client/screens/character.js'));
});

const WHY = 'Twoja klasa nie może używać tego przedmiotu. Sprzedasz go złomiarzowi.';
const has = (node, name) => node.classList.contains(name);
const body = () => dialog.children[0].children;
const head = () => body().find((node) => has(node, 'item-details'));
const why = () => body().findIndex((node) => node.textContent === WHY);

describe('the simplified card of an item the character cannot wear', () => {
  test('its head, at once why, and every number under „Szczegóły: wszystkie liczby”', async () => {
    state.character = character(true);
    itemSheet(STAFF, { equipped: false });
    await settled();
    assert.equal(head().find((node) => has(node, 'item-properties')).length, 0);
    // Why at once under the head, over its star.
    assert.equal(why(), body().indexOf(head()) + 1);
    assert.ok(why() < body().findIndex((node) => has(node, 'favorite-row')));
    const [fold] = dialog.find((node) => has(node, 'simple-more'));
    assert.equal(fold.find((node) => has(node, 'simple-more-title'))[0].textContent, 'Szczegóły: wszystkie liczby');
    const lines = fold.find((node) => has(node, 'item-properties'))[0];
    assert.ok(lines.textContent.includes('Intelekt: +40'));
    assert.ok(lines.textContent.includes('Dla klasy: Mag'));
    assert.ok(lines.textContent.includes('U złomiarza: 258 złota'));
    // Once.
    assert.equal(dialog.find((node) => node.textContent === WHY).length, 1);
  });

  test('out of the simplified mode the whole card, why at its bottom', async () => {
    state.character = character(false);
    itemSheet(STAFF, { equipped: false });
    await settled();
    assert.equal(head().find((node) => has(node, 'item-properties')).length, 1);
    assert.equal(dialog.find((node) => has(node, 'simple-more')).length, 0);
    assert.ok(why() > body().findIndex((node) => has(node, 'favorite-row')));
  });

  // The Statystyki draw themselves anew with every news of the character and
  // every tap on a stat: „Szczegóły” closed under the player's finger.
  test('a fold the player opened on a page stays open there when the page is drawn anew, until the player closes it', async () => {
    const { detailsFold } = await import('../src/client/power.js');
    const isOpen = (fold) => fold.open === true || fold.attributes.open !== undefined;
    const toggled = (fold, open) => {
      fold.open = open;
      for (const listener of [fold.listeners.toggle].flat()) listener({ currentTarget: fold });
    };
    const drawn = (keep) => detailsFold('Szczegóły', [], { keep });
    globalThis.location.hash = '#/postac/statystyki';
    const fold = drawn('stats');
    assert.equal(isOpen(fold), false);
    toggled(fold, true);
    assert.equal(isOpen(drawn('stats')), true);
    // Another fold of the page, and one that is not kept, stay closed.
    assert.equal(isOpen(drawn('traits')), false);
    assert.equal(isOpen(detailsFold('Szczegóły', [])), false);
    toggled(drawn('stats'), false);
    assert.equal(isOpen(drawn('stats')), false);
    toggled(drawn('stats'), true);
    // On its own page only, and there again after a look at another.
    globalThis.location.hash = '#/towarzysz/1';
    assert.equal(isOpen(drawn('stats')), false);
    globalThis.location.hash = '#/postac/statystyki';
    assert.equal(isOpen(drawn('stats')), true);
  });
});
