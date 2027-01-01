// "Włóż wszystko" and "Włóż zaznaczone" on the Skrzynia Konta's screen
// (src/client/screens/chest.js; the author, 12.12.2026: „Do skrzyni konta
// powinna być opcja włóż wszystko i włóż zaznaczone.”), on just enough of a
// page (helpers/narrator-page.js): over the character's own things of a
// pocket the two buttons; "Włóż wszystko" sends them whole, and "Włóż
// zaznaczone" turns their tiles into those to mark, as "Wyjmij zaznaczone",
// and sends the things marked, which the bar names. An item a gem is being
// set in stays in the bag and is not offered. The message says how many went
// in, and of how many when the chest had no place for the rest. DECISIONS.md,
// „Skrzynia konta: włóż wszystko i zaznaczone (12.12.2026, od 0.7.34)” and
// „Skrzynia Konta w kieszeniach i kafelkach (3783–3785, przyjęte 28.12.2026,
// od 0.8.102)”.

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
    herbs: [
      { id: 'comfrey', name: 'Żywokost', count: 12 },
      { id: 'nettle', name: 'Pokrzywa', count: 3 },
    ],
    minerals: [],
    pantry: [],
    scrollGoods: [],
    crafting: { pace: 0, queue: [], limit: 5, materials: [{ key: 'material:rare', materialId: 'material', label: 'materiał rzadki', rarity: 'rare', count: 2 }], parts: [] },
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
const bar = () => ({ sum: withClass('sale-bar-sum')[0]?.textContent, names: withClass('mark-names')[0]?.textContent, go: holder.find((node) => node.getAttribute('data-chest-put') === 'marked')[0] });
// A pocket of the chest (the one open last stays open), and the character's
// two buttons in the open one.
const pocket = (name) => withClass('bag-pocket').find((one) => one.getAttribute('aria-label').startsWith(`${name}: `));
const put = (which) => holder.find((node) => node.getAttribute('data-chest-put') === which)[0];
const take = (which) => holder.find((node) => node.getAttribute('data-chest-take') === which)[0];

test('„Włóż wszystko” over the bag and over a kind of goods sends each whole, and the message says how many went in, or of how many', async () => {
  await tap(pocket('Przedmioty'));
  // Over the bag, the two buttons; over the chest, its own two.
  assert.equal(put('all').textContent, 'Włóż wszystko');
  assert.equal(put('pick').textContent, 'Włóż zaznaczone');
  assert.ok(take('all'));
  answer = () => ({ chest: chestWith([...CHEST_ITEMS, ...BAG]), put: { count: 2, of: 2 } });
  await tap(put('all'));
  assert.deepEqual(puts(), [{ all: 'items' }]);
  assert.equal(page.toastBox.textContent, 'Włożono 2 przedmioty.');

  // The chest had no place for all of them.
  answer = () => ({ chest: chestWith(), put: { count: 1, of: 2 } });
  await tap(put('all'));
  assert.equal(page.toastBox.textContent, 'Włożono 1 z 2. Reszta została w plecaku, bo w Skrzyni zabrakło miejsca.');

  // A kind of goods: the character's own of it, each whole, by "kind:id".
  await tap(pocket('Zioła'));
  answer = () => ({ chest: chestWith(), put: { count: 2, of: 2 } });
  await tap(put('all'));
  assert.deepEqual(puts().at(-1), { goods: ['herb:comfrey', 'herb:nettle'] });
  assert.equal(page.toastBox.textContent, 'Włożono 2 towary.');
  await tap(pocket('Przedmioty'));
});

test('a star keeps an item in the bag: „Włóż wszystko” says so, and is off where nothing else is left; „Włóż zaznaczone” still offers it', async () => {
  await tap(pocket('Przedmioty'));
  const starred = { ...item(23, 'Amulet dzika', 32), favorite: true };
  page.state.character.bag = [BAG[0], starred];
  await tap(pocket('Przedmioty'));
  // The answer brings the character with what stayed in its bag.
  answer = () => ({ chest: chestWith([...CHEST_ITEMS, BAG[0]]), put: { count: 1, of: 1 } });
  const going = put('all');
  page.state.character.bag = [starred];
  await tap(going);
  assert.equal(page.toastBox.textContent, 'Włożono 1 przedmiot. Ulubione zostały w plecaku.');
  // Only the favourite is left.
  assert.notEqual(put('all').getAttribute('disabled'), null);
  assert.equal(put('pick').getAttribute('disabled'), null);
  await tap(put('pick'));
  assert.equal(tiles().length, 1);
  await tap(buttonNamed('Anuluj'));
  page.state.character.bag = BAG;
});

test('„Włóż zaznaczone” marks the bag\'s items but the one being set, the bar counts them, and only the marked go; „Anuluj” leaves it', async () => {
  await tap(pocket('Przedmioty'));
  await tap(put('pick'));
  // The bag to mark, without the item being set, and no chest beside it.
  assert.deepEqual(
    tiles().map((tile) => tile.getAttribute('aria-label').split(',')[0]),
    ['Amulet wilka', 'Amulet dzika'],
  );
  assert.deepEqual(pressed(), ['false', 'false']);
  assert.equal(withClass('bag-note')[0].textContent, 'Wybierz przedmioty do włożenia. Ponowny wybór odznacza przedmiot.');
  assert.equal(take('all'), undefined);
  assert.equal(put('all'), undefined);
  assert.equal(withClass('chest-pane').length, 1);
  assert.equal(bar().sum, 'Nic jeszcze nie zaznaczono.');
  assert.equal(bar().go.textContent, 'Włóż zaznaczone');
  assert.equal(bar().go.disabled, true);

  // A tap on a tile marks; a second tap unmarks.
  await tap(tiles()[0]);
  await tap(tiles()[1]);
  assert.deepEqual(pressed(), ['true', 'true']);
  assert.equal(bar().sum, 'Zaznaczone: 2');
  assert.equal(bar().go.textContent, 'Włóż zaznaczone (2)');
  assert.equal(bar().names, 'Amulet wilka, Amulet dzika');
  await tap(tiles()[0]);
  assert.equal(bar().go.textContent, 'Włóż zaznaczone (1)');
  assert.equal(bar().names, 'Amulet dzika');

  answer = () => ({ chest: chestWith([...CHEST_ITEMS, BAG[2]]), put: { count: 1, of: 1 } });
  await tap(bar().go);
  assert.deepEqual(puts(), [{ items: [23] }]);
  assert.equal(page.toastBox.textContent, 'Włożono 1 przedmiot.');
  // Out of the marking: both panes as before, with their buttons.
  assert.equal(tiles().length, 0);
  assert.equal(bar().go, undefined);
  assert.ok(put('all'));
  assert.ok(take('all'));

  // „Anuluj” leaves the marking without a word to the server.
  await tap(put('pick'));
  await tap(tiles()[1]);
  await tap(buttonNamed('Anuluj'));
  assert.equal(tiles().length, 0);
  assert.equal(puts().length, 1);

  // A kind of goods: each marked by "kind:id", named in the bar with how many
  // of it go, and they go in whole, in the character's order.
  await tap(pocket('Zioła'));
  await tap(put('pick'));
  assert.equal(withClass('bag-note')[0].textContent, 'Wybierz towary do włożenia. Wejdą w całości, ze wszystkimi sztukami. Ponowny wybór odznacza towar.');
  assert.equal(tiles().length, 2);
  await tap(tiles()[1]);
  await tap(tiles()[0]);
  assert.equal(bar().names, 'Żywokost ×12, Pokrzywa ×3');
  answer = () => ({ chest: chestWith(), put: { count: 2, of: 2 } });
  await tap(bar().go);
  assert.deepEqual(puts().at(-1), { goods: ['herb:comfrey', 'herb:nettle'] });
  assert.equal(page.toastBox.textContent, 'Włożono 2 towary.');

  // The materials alone: one marked.
  await tap(pocket('Materiały'));
  await tap(put('pick'));
  await tap(tiles()[0]);
  await tap(bar().go);
  assert.deepEqual(puts().at(-1), { goods: ['material:material:rare'] });
  await tap(pocket('Przedmioty'));
});

test('a full chest shuts both buttons over the bag, not over the goods', async () => {
  holder.remove();
  slots = CHEST_ITEMS.length;
  await mount();
  const shut = (which) => put(which).getAttribute('disabled') !== null;
  await tap(pocket('Przedmioty'));
  assert.equal(shut('all'), true);
  assert.equal(shut('pick'), true);
  await tap(pocket('Zioła'));
  assert.equal(shut('all'), false);
  assert.equal(shut('pick'), false);
  await tap(pocket('Przedmioty'));
});
