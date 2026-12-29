// The keys to the gates of the Skraj Wszechświata on the page (src/client/edge-keys.js; the
// author, 27.12.2026: „nie będą nigdzie pokazywane, tylko w plecaku, jak już ktoś pierwszy
// zdobędzie”): no pocket of theirs without a key, the pocket with the first one, a key's card
// under a tap, and the card under the System's words as a key comes, on just enough of a page
// (helpers/narrator-page.js).

import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
let state;
let setCharacter;
let mountCharacter;

const MINING = { id: 'mining', name: 'Klucz Górnika', earned: 'Za 180. poziom Górnictwa', description: 'Kruszcu, z którego powstał, nie ma w żadnej kopalni.', fits: 'Gdzieś jest brama, do której pasuje.' };
const COOKING = { id: 'cooking', name: 'Klucz Kucharza', earned: 'Za 180. poziom Gotowania', description: 'Z kociołka wciąż unosi się para.', fits: 'Gdzieś jest brama, do której pasuje.' };

const character = (keys, id = 7) => ({
  id,
  name: 'Tarczowniczka',
  level: 168,
  classLevel: 190,
  classId: 'warrior',
  className: 'Berserker',
  position: 'front',
  appearance: 'female',
  gear: ['sword'],
  features: [],
  tutorial: null,
  activity: null,
  settlementOpen: false,
  market: null,
  team: [],
  bag: [],
  bagUsed: 3,
  bagCapacity: 30,
  equipment: {},
  stats: [],
  combat: { damage: '1 200–1 800', damageKind: 'fizyczne', reduction: 35, magicResist: 12.5, maxHp: 4210, maxMana: 0 },
  crafting: { pace: 0, queue: [], limit: 5, materials: [], parts: [] },
  camp: { buildings: [] },
  professions: null,
  herbs: [],
  herbStack: 20,
  ...(keys && { keys }),
});

const dialog = () => globalThis.document.createElement('dialog');
let sheet;
before(async () => {
  await page.ready;
  ({ state } = page);
  state.content = { ...state.content, rarities: [], materials: [], slots: [{ id: 'head', name: 'Hełm', column: 'left' }] };
  sheet = dialog();
  page.places.set('#sheet', [sheet]);
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.SVGElement ??= class {};
  globalThis.fetch = async (path) => new Response(JSON.stringify(String(path).endsWith('/api/characters') ? { characters: [] } : {}), { status: 200 });
  ({ setCharacter } = await import('../src/client/state.js'));
  ({ mountCharacter } = await import('../src/client/screens/character.js'));
});

const byClass = (root, name) => root.find((node) => node.classList.contains(name));
const pockets = (main) => byClass(main, 'bag-pocket').map((pocket) => pocket.getAttribute('aria-label'));
async function screen() {
  const main = globalThis.document.createElement('main');
  mountCharacter(main);
  await settled();
  return main;
}

describe('the keys in the Plecak', () => {
  test('without a key there is no pocket of keys', async () => {
    state.character = character();
    assert.ok(pockets(await screen()).every((label) => !label.startsWith('Klucze')));
  });

  test('with the first key its pocket comes; a tap on the key shows its card', async () => {
    state.character = character([MINING, COOKING]);
    const main = await screen();
    assert.equal(pockets(main).at(-1), 'Klucze: 2');
    byClass(main, 'bag-pocket').at(-1).click();
    await settled();
    assert.equal(byClass(main, 'bag-pocket-caption')[0].textContent, 'Klucze');
    const tiles = byClass(main, 'slot--bag');
    assert.deepEqual(tiles.map((tile) => tile.getAttribute('aria-label')), ['Klucz Górnika', 'Klucz Kucharza']);
    tiles[0].click();
    for (const words of Object.values(MINING).slice(1)) assert.ok(sheet.textContent.includes(words), words);
    // Another character of the account without a key: back at its things.
    state.character = character(null, 8);
    const other = await screen();
    assert.ok(pockets(other).every((label) => !label.startsWith('Klucze')));
    assert.equal(byClass(other, 'bag-pocket-caption')[0].textContent, 'Przedmioty');
  });

  test('a key that comes shows its card under the System’s words, once; another character’s keys do not', async () => {
    const told = () => sheet.textContent.includes('Nowy klucz leży w plecaku');
    const shut = () => {
      sheet.replaceChildren();
      sheet.open = false;
    };
    const waited = (ms = 760) => new Promise((resolve) => setTimeout(resolve, ms));
    shut();
    setCharacter(character([MINING]));
    await waited();
    const first = told();
    setCharacter(character([MINING, COOKING]));
    await waited();
    assert.ok(told() && sheet.textContent.includes('Klucz Kucharza'));
    shut();
    setCharacter(character([MINING, COOKING]));
    await waited();
    assert.equal(told(), false);
    setCharacter(character([MINING, COOKING], 9));
    await waited();
    assert.equal(told(), false);
    // What the page is opened with is no news either.
    assert.equal(first, false);
    // While another window is on show (many works collected at once) the key waits for it.
    sheet.replaceChildren('Zebrane prace');
    sheet.open = true;
    setCharacter(character([MINING, COOKING, { ...MINING, id: 'fishing', name: 'Klucz Rybaka' }], 9));
    await waited();
    assert.equal(told(), false);
    sheet.open = false;
    sheet.dispatchEvent(new Event('close'));
    await waited();
    assert.ok(told() && sheet.textContent.includes('Klucz Rybaka'));
  });
});
