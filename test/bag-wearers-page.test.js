// The bag's corners around the items the character's companions can wear (the
// author, 2.12.2026: „Zrób ramkę w plecaku wokół dostępnych przedmiotów dla
// towarzyszy, może być nawet obwódka jakaś sensowna […] i niech tego samego
// koloru będzie info wszędzie że Towarzysz może założyć”), on just enough of
// a page (helpers/narrator-page.js): the tile of an item better for a
// companion who can wear it now than what it wears (the server's
// `betterFor`; the author, 10.12.2026: „Niech różowe rogi […] pokazują się
// tylko wtedy, gdy ten przedmiot jest lepszy od założonego”) has the
// companions' corners (`slot--companion`) and says for whom in its label, in
// the bag and in "Rozbierz kilka"; the item's card has the
// Targowisko's frame of who of the companions can wear it, „Może założyć:”
// in the companions' colour (`market-wearers-label--now`); nothing of it on
// a worn item's card nor without companions. The server's side:
// bag-wearers.test.js.

import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
let state;
let itemSheet;
let mountCharacter;
let salvagePicker;
let wearersFrame;
let dialog;

const TEAM = [
  { id: 'r', name: 'Radosław', appearance: 'male', className: 'Berserker', level: 168 },
  { id: 'm', name: 'Milena', appearance: 'female', className: 'Wielka Inkwizytorka', level: 168 },
  { id: 'b', name: 'Bogdan', appearance: 'male', className: 'Strzelec Wyborowy', level: 168 },
];
const line = (id, label, value) => ({ id, label, value, text: `+${value}` });
const item = (id, name, slot, more = {}) => ({
  id,
  name,
  base: 'jousting-shield',
  slot,
  slotName: 'Druga ręka',
  level: 190,
  rarity: 'epic',
  rarityName: 'epicki',
  color: '#a87fd6',
  price: 120,
  properties: ['Pancerz: +1200'],
  lines: [line('armor', 'Pancerz', 1200)],
  classIds: ['warrior', 'cleric'],
  classNames: ['Wojownik', 'Kleryk'],
  classLevel: 100,
  ...more,
});
// Radosław and Milena can wear the shield now, and it is better for both
// than what they wear, Bogdan never; nobody the one of level 271 yet; the
// ring the character has no companion for.
const SHIELD = item(1, 'Tarcza turniejowa', 'offhand', { wearers: ['r', 'm'], betterFor: ['r', 'm'], companionVerdicts: { r: 'better', m: 'better' }, wearFrom: [{ id: 'b', never: true }] });
const HIGH = item(2, 'Wysoka Tarcza', 'offhand', {
  level: 271,
  wearLevel: 229,
  wearers: [],
  wearFrom: [
    { id: 'r', classLevel: null, level: 229 },
    { id: 'm', classLevel: null, level: 229 },
    { id: 'b', never: true },
  ],
});
const RING = item(3, 'Pierścień', 'ring', { base: 'ring', slotName: 'Pierścień', classIds: null, classNames: null, classLevel: null });

function character({ team = TEAM, bag = [SHIELD, HIGH, RING], equipment = {} } = {}) {
  return {
    id: 7,
    name: 'Tarczowniczka',
    level: 168,
    classLevel: 190,
    classId: 'warrior',
    className: 'Berserker',
    position: 'front',
    appearance: 'female',
    gear: ['sword', 'axe', 'shield', 'helmet', 'chainmail'],
    features: [],
    tutorial: null,
    activity: null,
    settlementOpen: false,
    market: null,
    team,
    bag,
    bagUsed: bag.length,
    bagCapacity: 30,
    equipment: { offhand: null, ring: null, ...equipment },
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
  state.content = { ...state.content, rarities: [], materials: [], slots: [] };
  dialog = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  globalThis.HTMLElement ??= globalThis.Node;
  // The portrait's layers ask whether a picture is drawn (cosmetics.js).
  globalThis.SVGElement ??= class {};
  globalThis.fetch = async (path) => new Response(JSON.stringify(String(path).includes('/preview') ? { changes: {}, verdict: 'same' } : {}), { status: 200 });
  ({ itemSheet, mountCharacter, salvagePicker } = await import('../src/client/screens/character.js'));
  ({ wearersFrame } = await import('../src/client/screens/market.js'));
});

const frameIn = (root) => root.find((node) => node.classList.contains('market-wearers'))[0] ?? null;
const frameLines = (frame) => frame.find((node) => node.classList.contains('market-wearers-line')).map((node) => node.textContent);
const nowLabels = (root) => root.find((node) => node.classList.contains('market-wearers-label--now')).map((node) => node.textContent);

describe("the bag's corners around the items for the companions", () => {
  test("the card of a bag item says who of the companions can wear it, „Może założyć:” in the companions' colour", async () => {
    state.character = character();
    itemSheet(SHIELD, { equipped: false });
    await settled();
    const frame = frameIn(dialog);
    assert.deepEqual(frameLines(frame), ['Może założyć: Radosław i Milena', 'Nie dla klasy: Bogdan (Strzelec Wyborowy)']);
    assert.deepEqual(nowLabels(frame), ['Może założyć:']);
    // Under the item's numbers and its star, over the comparison.
    const body = dialog.children[0].children;
    assert.equal(body.indexOf(frame), body.findIndex((node) => node.classList.contains('favorite-row')) + 1);
    // Nobody can yet: the same frame, without the companions' colour.
    itemSheet(HIGH, { equipped: false });
    await settled();
    assert.deepEqual(frameLines(frameIn(dialog)), ['Jeszcze nie: Radosław i Milena (od 229. poziomu postaci albo klasy)', 'Nie dla klasy: Bogdan (Strzelec Wyborowy)']);
    assert.deepEqual(nowLabels(dialog), []);
  });

  test('no frame on a worn item, a report\'s copy, nor without companions', async () => {
    state.character = character({ equipment: { offhand: SHIELD } });
    itemSheet(SHIELD, { equipped: true });
    await settled();
    assert.equal(frameIn(dialog), null);
    state.character = character();
    itemSheet({ ...SHIELD, id: undefined, wearers: undefined, wearFrom: undefined }, { equipped: false });
    await settled();
    assert.equal(frameIn(dialog), null);
    state.character = character({ team: [], bag: [RING] });
    itemSheet(RING, { equipped: false });
    await settled();
    assert.equal(frameIn(dialog), null);
  });

  test("the bag's tiles: the companions' corners on an item better for one of them, with for whom in its label", async () => {
    state.character = character();
    const screen = globalThis.document.createElement('main');
    mountCharacter(screen);
    await settled();
    const tiles = screen.find((node) => node.classList.contains('slot--bag'));
    assert.equal(tiles.length, 3);
    const marked = tiles.filter((tile) => tile.classList.contains('slot--companion')).map((tile) => tile.getAttribute('aria-label'));
    assert.equal(marked.length, 1);
    assert.match(marked[0], /^Tarcza turniejowa, epicki, Druga ręka, poziom 190, .*Lepszy dla towarzyszy: Radosław, Milena$/);
  });

  test('no corners on an item the companions can wear but have something better than, and one name for one companion', async () => {
    const worse = item(4, 'Stara Tarcza', 'offhand', { wearers: ['r', 'm'], betterFor: [], companionVerdicts: { r: 'worse', m: 'same' }, wearFrom: [{ id: 'b', never: true }] });
    state.character = character({ bag: [{ ...SHIELD, betterFor: ['m'], companionVerdicts: { r: 'worse', m: 'better' } }, worse] });
    const screen = globalThis.document.createElement('main');
    mountCharacter(screen);
    await settled();
    const tiles = screen.find((node) => node.classList.contains('slot--bag'));
    assert.deepEqual(tiles.map((tile) => tile.classList.contains('slot--companion')), [true, false]);
    assert.match(tiles[0].getAttribute('aria-label'), /, Lepszy dla towarzysza: Milena$/);
    assert.doesNotMatch(tiles[1].getAttribute('aria-label'), /Lepszy dla|Może założyć/);
    // Its card still says who can wear it.
    itemSheet(worse, { equipped: false });
    await settled();
    assert.deepEqual(nowLabels(dialog), ['Może założyć:']);
  });

  test("„Rozbierz kilka” marks them too, so none is taken apart unseen", () => {
    const salvage = { part: 'Rzemienie', parts: 3, minutes: 10, color: '#7fae5c' };
    state.character = character({ bag: [{ ...SHIELD, salvage }, { ...HIGH, salvage }, RING] });
    // The grid by its class: since 0.7.31 the simplified mode's „Zaznacz
    // gorsze” may stand above it (false here, out of that mode).
    const grid = salvagePicker(new Set()).nodes.find((node) => node && node.classList.contains('salvage-grid'));
    const tiles = grid.find((node) => node.classList.contains('slot--bag'));
    assert.deepEqual(tiles.map((tile) => tile.classList.contains('slot--companion')), [true, false]);
    assert.match(tiles[0].getAttribute('aria-label'), /, Lepszy dla towarzyszy: Radosław, Milena$/);
  });

  // A player, 2.12.2026: „fajnie by było jakby z mojego plecaka jak klikam
  // Item i jest "może założyć .." towarzysz to po kliknięciu od razu odsyła
  // do niego bo wchodzenie w namiot i szukanie jest uciążliwe”.
  test("each name in „Może założyć:” opens that companion's page at the item's slot, the card closed", async () => {
    const pushed = [];
    globalThis.history = {
      state: null,
      pushState: (data, title, hash) => {
        pushed.push([data, hash]);
        globalThis.location.hash = hash;
      },
    };
    globalThis.window.dispatchEvent = () => true;
    globalThis.HashChangeEvent ??= class {
      constructor(type) {
        this.type = type;
      }
    };
    const { takeCompanionFocus } = await import('../src/client/companions.js');
    state.character = character();
    itemSheet(SHIELD, { equipped: false });
    await settled();
    const links = frameIn(dialog).find((node) => node.classList.contains('market-wearers-link'));
    assert.deepEqual(links.map((link) => link.textContent), ['Radosław', 'Milena']);
    assert.equal(dialog.open, true);
    links[1].click();
    assert.deepEqual(pushed, [[{ oboz: 1 }, '#/towarzysz/m']]);
    assert.equal(dialog.open, false);
    assert.equal(takeCompanionFocus('r'), null);
    assert.deepEqual(takeCompanionFocus('m'), { companionId: 'm', slot: 'offhand', itemId: 1 });
    assert.equal(takeCompanionFocus('m'), null);
    // The Targowisko's frame, for goods not in the bag, has no links.
    assert.deepEqual(wearersFrame(TEAM, ['r'], []).find((node) => node.classList.contains('market-wearers-link')), []);
  });

  test("the Targowisko's frame says „Może założyć:” in the companions' colour too, the other lines in the System's", () => {
    const frame = wearersFrame(TEAM, ['me', 'm'], [
      { id: 'r', classLevel: 200, level: null },
      { id: 'b', never: true },
    ]);
    assert.deepEqual(frame.find((node) => node.classList.contains('market-wearers-label')).map((node) => [node.textContent, node.classList.contains('market-wearers-label--now')]), [
      ['Może założyć:', true],
      ['Jeszcze nie:', false],
      ['Nie dla klasy:', false],
    ]);
  });
});
