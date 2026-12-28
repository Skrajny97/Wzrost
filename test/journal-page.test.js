// The Dziennik in tiles (3806; the author, 28.12.2026: „takie interfejsy zakładkowe i
// generyczne musimy je powoli zmieniać na kafelki”), on just enough of a page
// (helpers/narrator-page.js): its two parts as pictures, a pocket for each kind of reports
// with how many there are, a report with the picture of its place and what it brought, and
// the System's messages by day. DECISIONS.md, „Dziennik i »Co nowego?« na obrazkach”.

import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

describe('Dziennik na stronie', () => {
  const page = narratorPage();
  const HOUR = 3600000;
  const noon = new Date(new Date().setHours(12, 0, 0, 0)).getTime();
  const hunt = (id, at, more) => ({ id, kind: 'hunt', createdAt: at, areaName: 'Mszysty Wądół', regionName: 'Głucha Knieja', area: 'mossy-dell', minutes: 240, result: 'success', xp: 48210, gold: 12640, penalty: 0, bestFind: null, system: [], ...more });
  const REPORTS = () => [
    hunt(9, noon, { bestFind: { name: 'Kostur Zorzy', color: '#a06ee0' }, system: ['Nowy rekord: 14 wygranych walk z rzędu.'] }),
    { id: 8, kind: 'portal', createdAt: noon - HOUR, portal: { id: 'gold', name: 'Portal Złota', stage: 18, loot: '+42 300 złota', series: { range: 'stopnie 9–18', chip: 'pokonane: 10' } }, minutes: 0, result: 'success', xp: 0, gold: 42300, system: [] },
    { id: 7, kind: 'herbs', createdAt: noon - 2 * HOUR, placeName: 'Mokradła Wiłkowe', minutes: 240, herbs: [{ name: 'Pokrzywa', count: 38 }], xp: 5400, professionName: 'Zielarstwo', professionLevel: 112, system: [] },
    { id: 6, kind: 'tower', createdAt: noon - 24 * HOUR, tower: { id: 'solo', name: 'Wieża Solo', floor: 64 }, minutes: 0, result: 'success', xp: 21400, gold: 5200, system: ['Wieża Solo: zdobywasz piętro 64.'] },
    hunt(5, noon - 25 * HOUR, { result: 'fainted', forfeit: true, xp: 0, gold: 0, penalty: 18400, minutes: 480 }),
    { id: 4, kind: 'cultivation', createdAt: noon - 26 * HOUR, xp: 16400, levelBefore: 119, levelAfter: 120, system: [] },
  ];
  let state;
  let kept;
  let reports;
  before(async () => {
    await page.ready;
    ({ state } = page);
    kept = { fetch: globalThis.fetch, content: state.content, character: state.character, location: globalThis.location, storage: globalThis.localStorage };
    state.content = { ...state.content, unlocks: [], community: null };
    globalThis.fetch = async () => new Response(JSON.stringify({ reports }), { status: 200 });
    const items = new Map();
    globalThis.localStorage = { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value)), removeItem: (key) => items.delete(key) };
    globalThis.location = { hash: '#/dziennik' };
  });
  after(() => {
    Object.assign(state, { content: kept.content, character: kept.character });
    globalThis.fetch = kept.fetch;
    globalThis.location = kept.location;
    globalThis.localStorage = kept.storage;
  });
  beforeEach(() => {
    state.character = { id: 1, name: 'Mirogniew', level: 120, features: [] };
    reports = REPORTS();
    globalThis.localStorage.removeItem('insight.journalFilter');
  });
  const open = async (tab) => {
    const { mountJournal } = await import('../src/client/screens/journal.js');
    const screen = globalThis.document.createElement('main');
    globalThis.document.body.append(screen);
    mountJournal(screen, { params: { tab } });
    await settled();
    await settled();
    const all = (name) => screen.find((node) => node.classList.contains(name));
    return { all, said: (name) => all(name).map((node) => node.textContent), pocket: (label) => all('bag-pocket').find((node) => node.textContent.includes(label)) };
  };

  test('two pictures lead to the reports and to the System', async () => {
    const { all } = await open();
    const parts = all('part-row-tile');
    assert.deepEqual(parts.map((part) => [part.textContent, part.getAttribute('aria-selected')]), [['Raporty', 'true'], ['System', 'false']]);
    parts[1].click();
    assert.equal(globalThis.location.hash, '#/dziennik/system');
  });

  test('a pocket for each kind says how many there are, shows only them and is remembered', async () => {
    const first = await open();
    assert.deepEqual(first.said('bag-pocket').map((words) => words.replace(/\D+$/, '')), ['6', '3', '1', '1', '1']);
    assert.equal(first.all('journal-tile').length, 6);
    first.pocket('Wieże').click();
    assert.deepEqual(first.said('report-row-title'), ['Wieża Solo · piętro 64']);
    const again = await open();
    assert.equal(again.pocket('Wieże').getAttribute('aria-pressed'), 'true');
    assert.equal(again.all('journal-tile').length, 1);
    again.pocket('Wszystko').click();
    assert.equal(again.all('journal-tile').length, 6);
  });

  test('by day, each with the picture of its place, how it ended and what it brought', async () => {
    const { all, said } = await open();
    assert.deepEqual(said('journal-day'), ['Dziś', 'Wczoraj']);
    assert.deepEqual(said('report-row-title').map((title) => title.replaceAll('\u00a0', ' ')), ['Mszysty Wądół · 4 h', 'Portal Złota · stopnie 9–18', 'Mokradła Wiłkowe · 4 h', 'Wieża Solo · piętro 64', 'Mszysty Wądół · 8 h', 'Kultywacja']);
    const scenes = all('journal-scene').map((node) => node.style['--scene'] ?? node.style.getPropertyValue?.('--scene'));
    assert.deepEqual(scenes.map((scene) => scene.match(/art\/(.+)\.png/)[1]), ['areas/mossy-dell', 'places/portal-gold', 'squares/professions-herbalism', 'places/tower-solo', 'areas/mossy-dell', 'squares/combat-cultivation']);
    const words = said('journal-tile').map((tile) => tile.replaceAll('\u00a0', ' '));
    assert.match(words[0], /sukces\+48 210 XP12 640Kostur Zorzy/);
    assert.match(words[1], /pokonane: 10\+42 300 złota/);
    assert.match(words[2], /zbieranie\+5400 XPZielarstwo 112Pokrzywa ×38/);
    assert.match(words[3], /zdobyte\+21 400 XP5200/);
    assert.match(words[4], /porażka−18 400 XPłupy przepadły/);
    assert.deepEqual(all('journal-tile').map((tile) => tile.classList.contains('journal-tile--lost')), [false, false, false, false, true, false]);
  });

  test("the System's messages by day, or that there are none", async () => {
    const { said } = await open('system');
    assert.deepEqual(said('journal-day'), ['Dziś', 'Wczoraj']);
    assert.deepEqual(said('system-text'), ['Nowy rekord: 14 wygranych walk z rzędu.', 'Wieża Solo: zdobywasz piętro 64.']);
    reports = [];
    const empty = await open('system');
    assert.deepEqual(empty.said('muted'), ['System nie wysłał jeszcze żadnych komunikatów.']);
    assert.deepEqual((await open()).said('muted'), ['Brak raportów. Wyrusz na pierwszą eksplorację w zakładce Walka.']);
  });
});
