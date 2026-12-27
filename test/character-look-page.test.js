// The Postać tab's look (the author, 16.12.2026: 1877 A „Karta bohatera” and
// 1878 A „kieszenie w jednym rzędzie”), on just enough of a page
// (helpers/narrator-page.js): the figure in its card with the slots on both
// sides and no eye over it; under it the four combat values, a link to the
// Statystyki; the bag's pockets in one row, each with its count, the chosen
// one named under them; beside the bag's title the bar of how full it is;
// over it all the busts of the account's characters, to play another (the
// author: „Pamiętaj o tym, żeby zmiana postaci była dalej dostępna na
// ekranie Postaci”). DECISIONS.md, „Nowy wygląd zakładki Postać i Plecaka”.

import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
let state;
let mountCharacter;
let formatDecimal;
let formatNumber;
// What GET /api/characters answers: the account's characters.
let account = { characters: [] };

const SLOTS = [
  { id: 'head', name: 'Hełm', column: 'left' },
  { id: 'chest', name: 'Pancerz', column: 'left' },
  { id: 'weapon', name: 'Broń', column: 'right' },
  { id: 'ring', name: 'Pierścień', column: 'right' },
];
const HERB = { id: 'mint', name: 'Mięta', count: 5, price: 1, description: 'Chłodna w smaku.' };
const MATERIAL = { key: 'material:common', materialId: 'material', name: 'Materiał', label: 'materiał pospolity', rarity: 'common', rarityName: 'pospolity', color: '#999', count: 12, part: 'Ścinki', price: 10 };
const PART = { id: 'scraps-common', name: 'Ścinki', count: 7, color: '#999', description: 'Drobne części.' };
const COMBAT = { damage: '1 200–1 800', damageKind: 'fizyczne', reduction: 35, magicResist: 12.5, maxHp: 4210, maxMana: 0 };

function character({ bagUsed = 3, combat = COMBAT } = {}) {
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
    team: [],
    bag: [],
    bagUsed,
    bagCapacity: 30,
    equipment: {},
    stats: [],
    combat,
    crafting: { pace: 0, queue: [], limit: 5, materials: [MATERIAL], parts: [PART] },
    camp: { buildings: [] },
    professions: null,
    herbs: [HERB],
    herbStack: 20,
  };
}

before(async () => {
  await page.ready;
  ({ state } = page);
  state.content = { ...state.content, rarities: [], materials: [{ id: 'material', name: 'Materiał', description: 'Z pokonanych stworów.' }], slots: SLOTS };
  page.places.set('#sheet', [globalThis.document.createElement('dialog')]);
  globalThis.HTMLElement ??= globalThis.Node;
  // The portrait's layers ask whether a picture is drawn (cosmetics.js).
  globalThis.SVGElement ??= class {};
  globalThis.fetch = async (path) => new Response(JSON.stringify(String(path).endsWith('/api/characters') ? account : {}), { status: 200 });
  ({ mountCharacter } = await import('../src/client/screens/character.js'));
  ({ formatDecimal, formatNumber } = await import('../src/client/format.js'));
});

const byClass = (root, name) => root.find((node) => node.classList.contains(name));
async function screen(options) {
  const main = globalThis.document.createElement('main');
  mountCharacter(main, options);
  await settled();
  return main;
}

describe('the Postać tab: the figure’s card and the bag’s pockets', () => {
  test('the figure stands in its card with the slots on both sides, no eye over it', async () => {
    state.character = character();
    const main = await screen();
    const [card] = byClass(main, 'hero-card');
    assert.ok(card, 'the figure’s card');
    assert.equal(byClass(main, 'eye-toggle').length, 0);
    const sides = byClass(card, 'slots--beside');
    assert.equal(sides.length, 2);
    assert.deepEqual(
      sides.map((side) => byClass(side, 'slot').map((slot) => slot.getAttribute('aria-label'))),
      [
        ['Hełm: pusty slot', 'Pancerz: pusty slot'],
        ['Broń: pusty slot', 'Pierścień: pusty slot'],
      ],
    );
    assert.equal(byClass(card, 'portrait--hero').length, 1);
  });

  test('under the figure the four combat values, a tap away from the Statystyki', async () => {
    state.character = character();
    const main = await screen();
    const [values] = byClass(main, 'hero-values');
    assert.equal(values.getAttribute('href'), '#/postac/statystyki');
    assert.deepEqual(
      byClass(values, 'hero-value').map((value) => [byClass(value, 'hero-value-label')[0].textContent, byClass(value, 'hero-value-number')[0].textContent]),
      [
        // A break may come after the range's dash.
        ['Obrażenia', '1 200–​1 800'],
        ['Redukcja obrażeń', '35%'],
        ['Odporność na magię', `${formatDecimal(12.5)}%`],
        ['Maks. HP', formatNumber(4210)],
      ],
    );
    // Without the values (an older answer of the server), no strip.
    state.character = character({ combat: null });
    assert.equal(byClass(await screen(), 'hero-values').length, 0);
  });

  test('the pockets in one row with their counts, the chosen one named under them', async () => {
    state.character = character();
    const main = await screen();
    const pockets = () => byClass(main, 'bag-pocket');
    assert.deepEqual(
      pockets().map((pocket) => [pocket.getAttribute('aria-label'), byClass(pocket, 'bag-pocket-count')[0].textContent, pocket.getAttribute('aria-pressed')]),
      [
        ['Przedmioty: 3', '3/30', 'true'],
        ['Materiały: 12', '12', 'false'],
        ['Części: 7', '7', 'false'],
        ['Zioła: 5', '5', 'false'],
      ],
    );
    assert.equal(byClass(main, 'bag-pocket-caption')[0].textContent, 'Przedmioty');
    assert.equal(byClass(main, 'bag-tabs').length, 0);
    pockets()[3].click();
    await settled();
    assert.equal(pockets()[3].getAttribute('aria-pressed'), 'true');
    assert.equal(byClass(main, 'bag-pocket-caption')[0].textContent, 'Zioła');
    // Back to the items for the next tests (the pocket is remembered).
    pockets()[0].click();
    await settled();
    assert.equal(byClass(main, 'bag-pocket-caption')[0].textContent, 'Przedmioty');
  });

  test('a count too wide for a phone’s pocket may put its unit under the number', async () => {
    const { formatCompact, formatPocket } = await import('../src/client/format.js');
    // The space that keeps the two together gives way to an ordinary one.
    assert.equal(formatCompact(36512), '36,5\u00a0tys.');
    assert.equal(formatPocket(36512), '36,5 tys.');
    assert.equal(formatPocket(987), '987');
  });

  test('beside the bag’s title, how full it is; red once full', async () => {
    state.character = character();
    let [meter] = byClass(await screen(), 'bag-meter');
    assert.equal(meter.getAttribute('aria-label'), 'Zajęte miejsca: 3 z 30');
    assert.equal(meter.classList.contains('bag-meter--full'), false);
    state.character = character({ bagUsed: 30 });
    [meter] = byClass(await screen(), 'bag-meter');
    assert.equal(meter.getAttribute('aria-label'), 'Zajęte miejsca: 30 z 30');
    assert.equal(meter.classList.contains('bag-meter--full'), true);
  });

  test('over it all the busts of the account’s characters, to play another', async () => {
    state.character = character();
    account = {
      characters: [
        { id: 7, name: 'Tarczowniczka', classId: 'warrior', appearance: 'female', level: 168, played: true, activity: null },
        { id: 8, name: 'Zorza', classId: 'mage', appearance: 'female', level: 12, played: false, activity: null },
      ],
    };
    const played = [];
    const main = await screen({ switchCharacter: async (id) => played.push(id) });
    const [row] = byClass(main, 'char-switch');
    assert.ok(row, 'the busts’ row');
    // At the top, over the character's name.
    assert.equal(main.children.indexOf(row), 0);
    assert.deepEqual(
      byClass(row, 'char-switch-item').map((one) => one.getAttribute('aria-label')),
      ['Tarczowniczka (grasz teraz)', 'Graj postacią Zorza'],
    );
    byClass(row, 'char-switch-item')[1].click();
    await settled();
    assert.deepEqual(played, [8]);
    account = { characters: [] };
  });
});
