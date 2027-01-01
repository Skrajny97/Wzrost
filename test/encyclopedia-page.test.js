// The Encyklopedia's page (src/client/screens/encyclopedia.js) on just enough of a page
// (helpers/narrator-page.js): its parts as pockets with how much of each is discovered in
// place of ten grey tabs (3797; the author, 28.12.2026: „takie interfejsy zakładkowe i
// generyczne musimy je powoli zmieniać na kafelki”), the tiers and the lands as folding
// lines with a bar, and the explanations under them. DECISIONS.md, „Encyklopedia w
// kieszeniach”.

import assert from 'node:assert/strict';
import { afterEach, before, beforeEach, describe, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';
import { rulesOf } from './helpers/rules-window.js';

const page = narratorPage();
const CHEST = { gold: 100, timePoints: 0, systemPoints: 1 };
const entry = (id, name, found) => ({ id, name, found, rarity: 'common', sources: ['Skądś.'] });
const BOOK = {
  tabs: [
    ['bestiary', 'Bestiariusz'],
    ['trophies', 'Trofea'],
    ['items', 'Przedmioty'],
    ['herbs', 'Zioła'],
    ['cards', 'Karty'],
  ].map(([id, name]) => ({ id, name })),
  items: {
    found: 1,
    all: 4,
    note: 'Uwaga o przedmiotach.',
    tiers: [
      { index: 1, name: 'Ranga I', range: 'od początku', current: true, entries: [entry('axe', 'Topór', true), entry('sword', 'Miecz', false)], sets: [{ id: 'items:1:warrior', name: 'Wojownik', bases: ['axe', 'sword'], have: 1, need: 2, chest: CHEST }] },
      { index: 2, name: 'Ranga II', range: 'od 10. poziomu klasy', entries: [entry('mace', 'Buława', false), entry('spear', 'Włócznia', false)], sets: [] },
    ],
  },
  herbs: { found: 3, all: 4, chests: [{ id: 'herbs:3', have: 3, need: 3, ready: true, chest: CHEST }], tiers: [{ index: 1, name: 'Ranga I', range: 'poziomy 1–25', entries: [entry('nettle', 'Pokrzywa', true), entry('mugwort', 'Bylica', true), entry('comfrey', 'Żywokost', true), entry('arnica', 'Arnika', false)] }] },
  trophies: { summary: 'Zdobyte: 1 z 2', how: [{ name: 'Pamiątka', art: 'materials/stag-antler', text: 'Każdy stwór ma jedno trofeum.' }, { name: 'Szansa', art: 'materials/fox-pelt', text: 'Masz ją przy każdym stworze.' }], chests: [], lands: [{ id: 'glade', name: 'Wiatrołomy', minLevel: 1, maxLevel: 25, count: '1 z 2', trophies: [entry('wolf-pelt', 'Skóra wilka', true), entry('fox-pelt', 'Skóra lisa', false)] }] },
  cards: { summary: 'Kolekcja: 0 z 1', bonus: [], note: 'O kartach.', unknown: 'Nieodkryta', lands: [{ id: 'glade', name: 'Wiatrołomy', minLevel: 1, maxLevel: 25, count: '0 z 1', cards: [{ id: 'wolf', found: false }] }] },
};

let state;
let mounted;
let screen;
let ways;

const under = (node, name) => node.find((one) => one.classList.contains(name));
const plain = (text) => text.replace(/\s+/g, ' ').trim();
const pockets = () => under(screen, 'encyclopedia-pocket');
const pocket = (name) => pockets().find((one) => plain(one.textContent).endsWith(name));
const width = (node) => under(node, 'encyclopedia-fold-bar')[0].children[0].style.width;

before(async () => {
  await page.ready;
  ({ state } = page);
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.history = { state: null, replaceState: (_state, _title, address) => ways.push(address) };
  globalThis.fetch = async () => new Response(JSON.stringify({ encyclopedia: structuredClone(BOOK) }), { status: 200 });
});
beforeEach(() => {
  ways = [];
  const dangers = (...ids) => ids.map((monsterId) => ({ monsterId, name: monsterId, chance: 1 }));
  state.content = {
    ...state.content,
    rarities: [{ id: 'common', name: 'pospolity', color: '#999' }],
    regions: [{ id: 'glade', name: 'Wiatrołomy', minLevel: 1, maxLevel: 25, dangers: dangers('wolf', 'bear'), chest: CHEST, areas: [{ id: 'edge', name: 'Skraj', minLevel: 1, maxLevel: 10, dangers: dangers('wolf', 'fox', 'boar'), chest: CHEST }] }],
  };
  state.character = { id: 1, name: 'Próbna', level: 5, classLevel: 5, classId: 'warrior', gold: 100, features: [], activity: null, bag: [], equipment: {}, met: ['wolf', 'boar'], bestiary: [], encyclopedia: { ready: 1 } };
});
afterEach(() => {
  mounted?.unmount();
  mounted = null;
});

async function open(tab) {
  const { mountEncyclopedia } = await import('../src/client/screens/encyclopedia.js');
  screen = globalThis.document.createElement('main');
  mounted = mountEncyclopedia(screen, { params: tab ? { tab } : {} });
  await settled();
}

describe('the Encyklopedia in pockets', () => {
  test('every part has a pocket with how much of it is discovered; the one with a chest to open stands out', async () => {
    await open();
    assert.deepEqual(
      pockets().map((one) => plain(one.textContent)),
      ['2/4Bestiariusz', '1/2Trofea', '1/4Przedmioty', '3/4Zioła', '0/1Karty'],
    );
    assert.deepEqual(
      pockets().map((one) => one.getAttribute('aria-selected')),
      ['false', 'false', 'true', 'false', 'false'],
    );
    assert.deepEqual(
      pockets().map((one) => one.classList.contains('encyclopedia-pocket--ready')),
      [false, false, false, true, false],
    );
    assert.equal(pocket('Zioła').getAttribute('aria-label'), 'Zioła: skrzynia do odebrania');
    assert.equal(pocket('Przedmioty').getAttribute('aria-label'), 'Przedmioty: Odkryte: 1 z 4');
    // A small phone reads the open part's name under the pockets.
    assert.equal(under(screen, 'encyclopedia-pockets-open')[0].textContent, 'Przedmioty');
  });

  test('a tap opens another part and keeps it in the address; the address opens it too', async () => {
    await open();
    pocket('Zioła').click();
    assert.deepEqual([ways, pocket('Zioła').getAttribute('aria-selected'), under(screen, 'encyclopedia-counts').length], [['#/encyklopedia/herbs'], 'true', 1]);
    pocket('Przedmioty').click();
    assert.equal(ways.at(-1), '#/encyklopedia');
    await open('trophies');
    assert.equal(pocket('Trofea').getAttribute('aria-selected'), 'true');
  });

  test('a tier and a land fold as a line with a bar, and the explanations stand under them', async () => {
    await open();
    assert.deepEqual(under(screen, 'encyclopedia-section').map(width), ['50%', '0%']);
    const said = () => plain(screen.textContent);
    assert.ok(said().indexOf('Ranga II') < said().indexOf('Uwaga o przedmiotach.') && said().indexOf('Uwaga o przedmiotach.') < said().indexOf('Jak to działa?'));
    pocket('Trofea').click();
    assert.deepEqual(under(screen, 'encyclopedia-land').map(width), ['50%']);
    // The trophies' own rules in place of the Encyklopedia's, one button on each part.
    const helps = () => screen.find((node) => node.textContent === 'Jak to działa?' && ['BUTTON', 'SUMMARY'].includes(node.tagName) && !node.hidden && !node.parentNode.parentNode.hidden);
    assert.equal(helps().length, 1);
    assert.ok(said().indexOf('poz. 1–25') < said().indexOf('Jak to działa?'));
    assert.deepEqual(rulesOf(page, screen), ['PamiątkaKażdy stwór ma jedno trofeum.', 'SzansaMasz ją przy każdym stworze.']);
    pocket('Bestiariusz').click();
    // A creature of the land and of its place counts once: two of four are met.
    assert.deepEqual(under(screen, 'encyclopedia-land').map(width), ['50%']);
    pocket('Karty').click();
    assert.deepEqual(under(screen, 'encyclopedia-land').map(width), ['0%']);
  });
});
