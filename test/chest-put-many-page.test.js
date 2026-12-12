// "Włóż wszystko" and "Włóż zaznaczone" on the Skrzynia Konta's screen
// (src/client/screens/chest.js; the author, 12.12.2026: „Do skrzyni konta
// powinna być opcja włóż wszystko i włóż zaznaczone.”), on just enough of a
// page (helpers/narrator-page.js): over the character's own list of a tab
// the two buttons; "Włóż wszystko" sends the tab whole, and "Włóż
// zaznaczone" turns the list into the marking of "Wyjmij zaznaczone" and
// sends the things marked. An item a gem is being set in stays in the bag
// and is not offered. The message says how many went in, and of how many
// when the chest had no place for the rest. DECISIONS.md, „Skrzynia konta:
// włóż wszystko i zaznaczone (12.12.2026, od 0.7.34)”.

import assert from 'node:assert/strict';
import { afterEach, before, beforeEach, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
let mountChest;
// What the page asked the server, and how the server answers a put-in.
let sent = [];
let answer;

const item = (id, name, level) => ({ id, base: 'amulet', name, slot: 'amulet', slotName: 'Amulet', level, rarity: 'rare', rarityName: 'rzadki', color: '#3aa655', properties: [] });
// The bag: a gem is being set in the second (the chest's `setting`).
const BAG = [item(21, 'Amulet wilka', 30), item(22, 'Amulet sowy', 31), item(23, 'Amulet dzika', 32)];
const CHEST_ITEMS = [{ ...item(11, 'Amulet', 30), own: true, from: 'Ala', usable: true, wornFrom: null }];
// The chest as the screen opens, its places and the items being set.
let slots = 30;
const chestWith = (items = CHEST_ITEMS) => ({ slots, items, goods: [], setting: [22] });

before(async () => {
  await page.ready;
  page.state.content = {
    ...page.state.content,
    resources: [],
    materials: [],
    rarities: [
      { id: 'common', forms: { pl: 'pospolite' } },
      { id: 'rare', forms: { pl: 'rzadkie' } },
    ],
    slots: [],
  };
  globalThis.fetch = async (path, options = {}) => {
    const body = options.body ? JSON.parse(options.body) : null;
    sent.push({ method: options.method ?? 'GET', path: String(path), body });
    const character = { ...page.state.character, serverTime: Date.now() };
    if (String(path) === '/api/chest/put-many') return new Response(JSON.stringify({ ...answer(body), character }), { status: 200 });
    if (String(path) === '/api/chest') return new Response(JSON.stringify({ chest: chestWith() }), { status: 200 });
    return new Response(JSON.stringify({ character }), { status: 200 });
  };
  page.state.character = {
    id: 1,
    name: 'Ala',
    level: 30,
    classLevel: 30,
    gold: 100,
    features: [],
    tutorial: null,
    bag: BAG,
    resources: {},
    potions: [],
    herbs: [{ id: 'comfrey', name: 'Żywokost', count: 12 }],
    minerals: [],
    pantry: [],
    scrollGoods: [],
    crafting: { pace: 0, queue: [], limit: 5, materials: [{ key: 'wolf-pelt:rare', materialId: 'wolf-pelt', label: 'rzadka skóra wilka', rarity: 'rare', count: 2 }], parts: [] },
  };
  ({ mountChest } = await import('../src/client/screens/chest.js'));
});

let holder;
const mount = async () => {
  holder = document.createElement('div');
  document.body.append(holder);
  mountChest(holder, () => {});
  await settled();
};
beforeEach(async () => {
  sent = [];
  slots = 30;
  page.toastBox.textContent = '';
  await mount();
});

afterEach(() => holder.remove());

const withClass = (name) => holder.find((node) => node.classList.contains(name));
const buttonNamed = (text) => holder.find((node) => node.tagName === 'BUTTON' && node.textContent === text)[0];
const tap = async (node) => {
  assert.ok(node);
  node.click();
  await settled();
};
const puts = () => sent.filter((one) => one.path === '/api/chest/put-many').map((one) => one.body);
const tiles = () => withClass('salvage-pick');
const pressed = () => tiles().map((tile) => tile.getAttribute('aria-pressed'));
const bar = () => ({ sum: withClass('sale-bar-sum')[0]?.textContent, go: holder.find((node) => node.getAttribute('data-chest-put') === 'marked')[0] });
// A tab of the chest by the start of its name (the tab open last stays open).
const tab = (name) => holder.find((node) => node.getAttribute('role') === 'tab' && node.textContent.startsWith(name))[0];

test('„Włóż wszystko” over the bag and over the goods sends each whole, and the message says how many went in, or of how many', async () => {
  await tap(tab('Przedmioty'));
  // Over the bag, the two buttons; over the chest, its own two.
  assert.ok(buttonNamed('Włóż zaznaczone'));
  assert.ok(buttonNamed('Wyjmij wszystko'));
  answer = () => ({ chest: chestWith([...CHEST_ITEMS, ...BAG]), put: { count: 2, of: 2 } });
  await tap(buttonNamed('Włóż wszystko'));
  assert.deepEqual(puts(), [{ all: 'items' }]);
  assert.equal(page.toastBox.textContent, 'Włożono 2 przedmioty.');

  // The chest had no place for all of them.
  answer = () => ({ chest: chestWith(), put: { count: 1, of: 2 } });
  await tap(buttonNamed('Włóż wszystko'));
  assert.equal(page.toastBox.textContent, 'Włożono 1 z 2. Reszta została w plecaku, bo w Skrzyni zabrakło miejsca.');

  // The goods, each whole.
  await tap(tab('Towary'));
  answer = () => ({ chest: chestWith(), put: { count: 2, of: 2 } });
  await tap(buttonNamed('Włóż wszystko'));
  assert.deepEqual(puts().at(-1), { all: 'goods' });
  assert.equal(page.toastBox.textContent, 'Włożono 2 towary.');
});

test('„Włóż zaznaczone” marks the bag\'s items but the one being set, the bar counts them, and only the marked go; „Anuluj” leaves it', async () => {
  await tap(tab('Przedmioty'));
  await tap(buttonNamed('Włóż zaznaczone'));
  // The bag to mark, without the item being set; of the chest only its head.
  assert.deepEqual(
    tiles().map((tile) => tile.getAttribute('aria-label').split(',')[0]),
    ['Amulet wilka', 'Amulet dzika'],
  );
  assert.deepEqual(pressed(), ['false', 'false']);
  assert.equal(withClass('bag-note')[0].textContent, 'Wybierz przedmioty do włożenia. Ponowny wybór odznacza przedmiot.');
  assert.equal(buttonNamed('Wyjmij wszystko'), undefined);
  assert.equal(buttonNamed('Włóż wszystko'), undefined);
  assert.equal(buttonNamed('Włóż'), undefined);
  assert.equal(bar().sum, 'Nic jeszcze nie zaznaczono.');
  assert.equal(bar().go.textContent, 'Włóż zaznaczone');
  assert.equal(bar().go.disabled, true);

  // A tap on a tile, or on the words beside it, marks; a second tap unmarks.
  await tap(tiles()[0]);
  await tap(withClass('chest-pick-words')[1]);
  assert.deepEqual(pressed(), ['true', 'true']);
  assert.equal(bar().sum, 'Zaznaczone: 2');
  assert.equal(bar().go.textContent, 'Włóż zaznaczone (2)');
  await tap(tiles()[0]);
  assert.equal(bar().go.textContent, 'Włóż zaznaczone (1)');

  answer = () => ({ chest: chestWith([...CHEST_ITEMS, BAG[2]]), put: { count: 1, of: 1 } });
  await tap(bar().go);
  assert.deepEqual(puts(), [{ items: [23] }]);
  assert.equal(page.toastBox.textContent, 'Włożono 1 przedmiot.');
  // Out of the marking: the lists as before, with their buttons.
  assert.equal(tiles().length, 0);
  assert.equal(bar().go, undefined);
  assert.ok(buttonNamed('Włóż wszystko'));
  assert.ok(buttonNamed('Wyjmij wszystko'));

  // „Anuluj” leaves the marking without a word to the server.
  await tap(buttonNamed('Włóż zaznaczone'));
  await tap(tiles()[1]);
  await tap(buttonNamed('Anuluj'));
  assert.equal(tiles().length, 0);
  assert.equal(puts().length, 1);

  // The goods: each marked by "kind:id", and they go in whole.
  await tap(tab('Towary'));
  await tap(buttonNamed('Włóż zaznaczone'));
  assert.equal(withClass('bag-note')[0].textContent, 'Wybierz towary do włożenia. Wejdą w całości, ze wszystkimi sztukami. Ponowny wybór odznacza towar.');
  assert.equal(tiles().length, 2);
  await tap(tiles()[1]);
  await tap(tiles()[0]);
  answer = () => ({ chest: chestWith(), put: { count: 2, of: 2 } });
  await tap(bar().go);
  assert.deepEqual(puts().at(-1), { goods: ['herb:comfrey', 'material:wolf-pelt:rare'] });
  assert.equal(page.toastBox.textContent, 'Włożono 2 towary.');
});

test('a full chest shuts both buttons over the bag, not over the goods', async () => {
  holder.remove();
  slots = CHEST_ITEMS.length;
  await mount();
  const shut = (name) => buttonNamed(name).getAttribute('disabled') !== null;
  await tap(tab('Przedmioty'));
  assert.equal(shut('Włóż wszystko'), true);
  assert.equal(shut('Włóż zaznaczone'), true);
  await tap(tab('Towary'));
  assert.equal(shut('Włóż wszystko'), false);
  assert.equal(shut('Włóż zaznaczone'), false);
});
