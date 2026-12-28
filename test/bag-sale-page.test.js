// "Zaznacz do sprzedaży" in the Plecak (saleSection in src/client/screens/character.js)
// with the bar shared by every marking (src/client/marking.js; the author, 28.12.2026,
// on that bar: 3791 and 3796), on just enough of a page (helpers/narrator-page.js): the
// bag's items alone, a favourite that is not sold and says why; the bar with how many
// are marked, which, and the gold for them on its button; the question before the sale
// with the upgraded ones and the gems; the sale, "Anuluj" and a refusal. The server's
// side: bag-sale.test.js.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, beforeEach, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const { errors: _refusals, ...PICK } = JSON.parse(readFileSync(new URL('../data/buildings.json', import.meta.url), 'utf8')).find((building) => building.pick).pick;
const item = (id, name, price, more = {}) => ({ id, name, base: 'amulet', slot: 'amulet', slotName: 'Amulet', level: 30, rarity: 'rare', rarityName: 'rzadki', color: '#7fae5c', price, properties: [], lines: [], classIds: null, classNames: null, classLevel: null, ...more });
const BAG = [item(1, 'Amulet dzika', 120), item(2, 'Amulet łosia', 1300, { upgrade: 4, gem: { id: 'agate', name: 'Agat' } }), item(3, 'Amulet kruka', 90, { favorite: true })];
let mountCharacter;
let dialog;
let screen;
let sent;
let answer;

const character = (bag = BAG) => ({
  id: 7,
  name: 'Krzesława',
  level: 60,
  classLevel: 60,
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
  bag,
  bagUsed: bag.length,
  bagCapacity: 30,
  equipment: { amulet: null },
  stats: [],
  crafting: { pace: 0, queue: [], limit: 5, materials: [], parts: [] },
  camp: { buildings: [] },
  professions: null,
  herbStack: 20,
});
const withClass = (name, within = screen) => within.find((node) => node.classList.contains(name));
const one = (name, within) => withClass(name, within)[0] ?? null;
const words = (name) => one(name)?.textContent ?? null;
const buttonNamed = (text, within = screen) => within.find((node) => node.tagName === 'BUTTON' && node.textContent === text)[0] ?? null;
const label = (node) => node.getAttribute('aria-label').split(',')[0];
const tile = (name) => withClass('salvage-pick').find((node) => label(node) === name);
const pressed = () => withClass('salvage-pick').filter((node) => node.getAttribute('aria-pressed') === 'true').map(label);
const sell = () => screen.find((node) => node.getAttribute?.('data-bag-sale') === 'sell')[0] ?? null;
const tap = async (node) => {
  assert.ok(node);
  node.click();
  await settled();
};

before(async () => {
  await page.ready;
  page.state.content = { ...page.state.content, rarities: [], materials: [], slots: [], scrapperPick: PICK };
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.SVGElement ??= class {};
  dialog = document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  globalThis.fetch = async (path, options = {}) => {
    const body = options.body ? JSON.parse(options.body) : null;
    sent.push({ method: options.method ?? 'GET', path: String(path), body });
    const { status = 200, data = {} } = answer(String(path)) ?? {};
    return new Response(JSON.stringify(status < 400 ? { character: { ...page.state.character, serverTime: Date.now() }, ...data } : data), { status });
  };
  ({ mountCharacter } = await import('../src/client/screens/character.js'));
});

beforeEach(async () => {
  sent = [];
  // The account's characters, for the row of busts: this one alone.
  answer = (path) => (path === '/api/characters' ? { data: { characters: [], slots: 1 } } : null);
  page.toastBox.textContent = '';
  page.state.character = character();
  dialog.close();
  screen = document.createElement('main');
  document.body.append(screen);
  mountCharacter(screen);
  await settled();
  await tap(buttonNamed('Zaznacz do sprzedaży'));
});

const posts = () => sent.filter(({ method }) => method === 'POST');

test('the items alone to mark, a favourite says why it stays; the bar names the marked and has their gold on its button', async () => {
  assert.equal(words('bag-note'), 'Wybierz przedmioty, które ma kupić złomiarz. Ponowny wybór odznacza przedmiot.');
  assert.deepEqual(withClass('salvage-pick').map(label).sort(), ['Amulet dzika', 'Amulet kruka', 'Amulet łosia +4'].sort());
  assert.match(one('bag--sale').textContent, /Przedmiotów z gwiazdką złomiarz nie kupi: to Twoje ulubione\./);
  assert.deepEqual([words('sale-bar-sum'), words('mark-names'), sell().textContent, sell().disabled], ['Nic jeszcze nie zaznaczono.', '', 'Sprzedaj', true]);
  await tap(tile('Amulet kruka'));
  assert.equal(page.toastBox.textContent, 'Ulubiony przedmiot: zdejmij gwiazdkę, żeby go sprzedać.');
  assert.deepEqual(pressed(), []);
  await tap(tile('Amulet dzika'));
  await tap(tile('Amulet łosia +4'));
  assert.deepEqual([pressed().sort(), words('sale-bar-sum'), words('mark-names')], [['Amulet dzika', 'Amulet łosia +4'], 'Zaznaczone: 2', 'Amulet dzika, Amulet łosia +4']);
  assert.equal(sell().textContent, 'Sprzedaj za 1420 złota');
  // The shared bar, at the bottom of its room, outside the pack's frame, its two
  // buttons in one row.
  assert.ok(one('mark-room').children.at(-1).classList.contains('mark-bar'));
  assert.equal(one('mark-bar', one('bag--sale')), null);
  assert.deepEqual(one('mark-bar-buttons').children.map((node) => node.textContent), ['Anuluj', 'Sprzedaj za 1420 złota']);
  await tap(tile('Amulet łosia +4'));
  assert.equal(sell().textContent, 'Sprzedaj za 120 złota');
});

test('sold after a question with the upgraded ones and the gems; the marking ends', async () => {
  await tap(tile('Amulet dzika'));
  await tap(tile('Amulet łosia +4'));
  await tap(sell());
  assert.match(dialog.textContent, /Złomiarz kupi: Amulet dzika, Amulet łosia \+4\. Zapłaci 1420 złota\./);
  assert.match(dialog.textContent, /Ulepszone wśród nich: 1\./);
  assert.match(dialog.textContent, /Kamienie z nich wypadną i wrócą do Twoich minerałów: Agat\./);
  assert.deepEqual(posts(), []);
  answer = (path) => (path === '/api/items/sell' ? { data: { sold: { count: 2, gold: 1420, gems: [{ id: 'agate', name: 'Agat' }] }, character: { ...character([BAG[2]]), serverTime: Date.now() } } } : null);
  await tap(buttonNamed('Sprzedaj', dialog));
  assert.deepEqual(posts(), [{ method: 'POST', path: '/api/items/sell', body: { ids: [1, 2] } }]);
  assert.match(page.toastBox.textContent, /^Złomiarz kupił zaznaczone przedmioty \(2\) za 1420 złota\./);
  assert.deepEqual([one('mark-bar'), withClass('salvage-pick').length], [null, 0]);
});

test('not sold after all, or refused: the marks stay; „Anuluj” leaves with nothing sent', async () => {
  await tap(tile('Amulet dzika'));
  await tap(sell());
  await tap(buttonNamed('Anuluj', dialog));
  assert.deepEqual([pressed(), posts()], [['Amulet dzika'], []]);
  answer = () => ({ status: 409, data: { error: { code: 'busy', message: 'Postać jest na wyprawie.' } } });
  await tap(sell());
  await tap(buttonNamed('Sprzedaj', dialog));
  assert.equal(posts().length, 1);
  assert.deepEqual(pressed(), ['Amulet dzika']);
  await tap(buttonNamed('Anuluj'));
  assert.equal(one('mark-bar'), null);
  assert.ok(buttonNamed('Zaznacz do sprzedaży'));
  assert.equal(posts().length, 1);
});
