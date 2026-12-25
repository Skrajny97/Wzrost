// "Wyjmij wszystko" and "Wyjmij zaznaczone" on the Skrzynia Konta's screen
// (src/client/screens/chest.js; a player's idea the author passed on,
// 27.11.2026), on just enough of a page (helpers/narrator-page.js): over the
// chest's things of a chip the two buttons; "Wyjmij wszystko" sends them
// whole, and "Wyjmij zaznaczone" turns them into the bag's marking (the
// tiles of "Rozbierz kilka" with their tick, the bar of "Zaznacz do
// sprzedaży" with "Anuluj"), and sends the things marked. The message says
// how many came out, and of how many when the bag had no room for the rest.
// DECISIONS.md, „Skrzynia konta: wyjmij wszystko i zaznaczone (27.11.2026)”
// and „Skrzynia Konta w nowym wyglądzie (#328, 1767–1768, 13.12.2026, od
// 0.7.51)”.

import assert from 'node:assert/strict';
import { afterEach, before, beforeEach, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
let mountChest;
// What the page asked the server, and how the server answers a take-out.
let sent = [];
let answer;

const ITEMS = [
  { id: 11, base: 'amulet', name: 'Amulet', slot: 'amulet', slotName: 'Amulet', level: 30, rarity: 'rare', rarityName: 'rzadki', color: '#3aa655', properties: [], own: true, from: 'Ala', usable: true, wornFrom: null },
  { id: 12, base: 'helmet', name: 'Hełm', slot: 'head', slotName: 'Hełm', level: 28, rarity: 'common', rarityName: 'pospolity', color: '#999', properties: [], own: false, from: null, usable: true, wornFrom: null },
  { id: 13, base: 'ring', name: 'Pierścień', slot: 'ring', slotName: 'Pierścień', level: 25, rarity: 'epic', rarityName: 'epicki', color: '#a335ee', properties: [], own: true, from: 'Ala', usable: true, wornFrom: null },
];
const GOODS = [
  { kind: 'resource', id: 'wood', name: 'Drewno', count: 1200, own: 1200 },
  { kind: 'herb', id: 'comfrey', name: 'Żywokost', count: 64, own: 0 },
  { kind: 'herb', id: 'nettle', name: 'Pokrzywa', count: 5, own: 5 },
  { kind: 'material', id: 'material:rare', name: 'Materiał rzadki', count: 7, own: 7, materialId: 'material', rarity: 'rare' },
];
const chestWith = (items = ITEMS, goods = GOODS) => ({ slots: 30, items, goods });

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
    if (String(path) === '/api/chest/take-many') return new Response(JSON.stringify({ ...answer(body), character }), { status: 200 });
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
    bag: [],
    resources: {},
    potions: [],
    herbs: [],
    minerals: [],
    pantry: [],
    scrollGoods: [],
    crafting: { pace: 0, queue: [], limit: 5, materials: [], parts: [] },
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
const takes = () => sent.filter((one) => one.path === '/api/chest/take-many').map((one) => one.body);
const tiles = () => withClass('salvage-pick');
const pressed = () => tiles().map((tile) => tile.getAttribute('aria-pressed'));
const bar = () => ({ sum: withClass('sale-bar-sum')[0]?.textContent, go: holder.find((node) => node.getAttribute('data-chest-take') === 'marked')[0] });
// A chip of the chest (the chip open last stays open), and the chest's two
// buttons over the open one.
const chip = (id) => holder.find((node) => node.getAttribute('data-chest-tab') === id)[0];
const take = (which) => holder.find((node) => node.getAttribute('data-chest-take') === which)[0];
const shut = (node) => node.getAttribute('disabled') !== null;

test('„Wyjmij wszystko” over the chest\'s items and over a kind of goods sends them whole; the message says how many came out, or of how many', async () => {
  await tap(chip('items'));
  // Over the chest's items the two buttons; the bag beside them.
  assert.equal(withClass('chest-pane').length, 2);
  assert.equal(take('all').textContent, 'Wyjmij wszystko');
  assert.equal(take('pick').textContent, 'Wyjmij zaznaczone');
  answer = () => ({ chest: chestWith(ITEMS.slice(2)), taken: { count: 2, of: 3 } });
  await tap(take('all'));
  assert.deepEqual(takes(), [{ all: 'items' }]);
  assert.equal(page.toastBox.textContent, 'Wyjęto 2 z 3. Reszta została w Skrzyni, bo w plecaku zabrakło miejsca.');
  answer = () => ({ chest: chestWith([]), taken: { count: 1, of: 1 } });
  await tap(take('all'));
  assert.equal(page.toastBox.textContent, 'Wyjęto 1 przedmiot.');
  // An empty chest has no buttons over it.
  assert.equal(take('all'), undefined);
  assert.equal(withClass('muted')[0].textContent, 'Skrzynia jest pusta. Włóż do niej przedmiot z plecaka.');

  // A kind of goods: its goods by "kind:id", in the chest's order (a player
  // through the author, 13.12.2026: „W skrzyni konta pod każdą kategorią
  // materiały itd powinna być opcja wyjmij wszystko aby móc zabrać wszystko
  // z konkretnej kategorii”).
  await tap(chip('herb'));
  answer = () => ({ chest: chestWith([], GOODS.filter((good) => good.kind !== 'herb')), taken: { count: 2, of: 2 } });
  await tap(take('all'));
  assert.deepEqual(takes().at(-1), { goods: ['herb:comfrey', 'herb:nettle'] });
  assert.equal(page.toastBox.textContent, 'Wyjęto 2 towary.');
  // The character holds no herbs: their chip went with them.
  assert.equal(chip('herb'), undefined);
});

test('a kind the character has and the chest has not: its chip without a number, both „Wyjmij” off, both „Włóż” on', async () => {
  const kept = page.state.character.potions;
  page.state.character.potions = [{ id: 'healing', name: 'Mikstura leczenia', count: 2 }];
  try {
    holder.remove();
    await mount();
    assert.equal(chip('potion').textContent, 'Mikstury');
    assert.equal(chip('herb').textContent, 'Zioła 2');
    await tap(chip('potion'));
    assert.equal(shut(take('all')), true);
    assert.equal(shut(take('pick')), true);
    assert.equal(shut(buttonNamed('Włóż wszystko')), false);
    assert.equal(shut(buttonNamed('Włóż zaznaczone')), false);
  } finally {
    page.state.character.potions = kept;
    await tap(chip('items'));
  }
});

test('„Wyjmij zaznaczone” marks the chest\'s things in the bag\'s tiles, the bar counts them, and only the marked go; „Anuluj” leaves it', async () => {
  await tap(chip('items'));
  await tap(take('pick'));
  // The chest to mark, with the words of the bag's marking, and no bag beside it.
  assert.deepEqual(pressed(), ['false', 'false', 'false']);
  assert.equal(withClass('bag-note')[0].textContent, 'Wybierz przedmioty do wyjęcia. Ponowny wybór odznacza przedmiot.');
  assert.equal(take('all'), undefined);
  assert.equal(buttonNamed('Włóż wszystko'), undefined);
  assert.equal(withClass('chest-pane').length, 1);
  assert.equal(bar().sum, 'Nic jeszcze nie zaznaczono.');
  assert.equal(bar().go.textContent, 'Wyjmij zaznaczone');
  assert.equal(bar().go.disabled, true);

  // A tap on a tile marks; a second tap unmarks.
  await tap(tiles()[0]);
  await tap(tiles()[2]);
  assert.deepEqual(pressed(), ['true', 'false', 'true']);
  assert.equal(bar().sum, 'Zaznaczone: 2');
  assert.equal(bar().go.textContent, 'Wyjmij zaznaczone (2)');
  assert.equal(bar().go.disabled, false);
  await tap(tiles()[0]);
  assert.deepEqual(pressed(), ['false', 'false', 'true']);
  assert.equal(bar().go.textContent, 'Wyjmij zaznaczone (1)');

  answer = () => ({ chest: chestWith(ITEMS.slice(0, 2)), taken: { count: 1, of: 1 } });
  await tap(bar().go);
  // The oldest, as the last put in stands first.
  assert.deepEqual(takes(), [{ items: [11] }]);
  assert.equal(page.toastBox.textContent, 'Wyjęto 1 przedmiot.');
  // Out of the marking: both panes as before, with their buttons.
  assert.equal(tiles().length, 0);
  assert.equal(bar().go, undefined);
  assert.equal(withClass('chest-pane').length, 2);
  assert.ok(take('all'));

  // „Anuluj” leaves the marking without a word to the server.
  await tap(take('pick'));
  await tap(tiles()[1]);
  await tap(buttonNamed('Anuluj'));
  assert.equal(tiles().length, 0);
  assert.equal(takes().length, 1);

  // A kind of goods: each marked by "kind:id", a tap on its words marks it
  // too, and they come out whole, in the chest's order.
  await tap(chip('herb'));
  await tap(take('pick'));
  assert.equal(withClass('bag-note')[0].textContent, 'Wybierz towary do wyjęcia. Wyjdą w całości, ze wszystkimi sztukami. Ponowny wybór odznacza towar.');
  assert.deepEqual(
    withClass('chest-good-name').map((one) => one.textContent),
    ['Pokrzywa', 'Żywokost'],
  );
  await tap(tiles()[1]);
  await tap(withClass('chest-pick-words')[0]);
  assert.deepEqual(pressed(), ['true', 'true']);
  answer = () => ({ chest: chestWith(ITEMS.slice(0, 2), GOODS.filter((good) => good.kind !== 'herb')), taken: { count: 2, of: 2 } });
  await tap(bar().go);
  assert.deepEqual(takes().at(-1), { goods: ['herb:comfrey', 'herb:nettle'] });
  assert.equal(page.toastBox.textContent, 'Wyjęto 2 towary.');
  await tap(chip('items'));
});
