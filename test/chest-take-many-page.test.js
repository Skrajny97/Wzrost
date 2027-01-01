// "Wyjmij wszystko" and "Wyjmij zaznaczone" on the Skrzynia Konta's screen
// (src/client/screens/chest.js; a player's idea the author passed on,
// 27.11.2026), on just enough of a page (helpers/narrator-page.js): over the
// chest's things of a pocket the two buttons; "Wyjmij wszystko" sends them
// whole, and "Wyjmij zaznaczone" turns their tiles into the bag's to mark
// (those of "Rozbierz kilka" with their tick, the bar of "Zaznacz do
// sprzedaży" with "Anuluj", which names what is marked), and sends the things
// marked. The message says how many came out, and of how many when the bag had
// no room for the rest. DECISIONS.md, „Skrzynia konta: wyjmij wszystko i
// zaznaczone (27.11.2026)” and „Skrzynia Konta w kieszeniach i kafelkach
// (3783–3785, przyjęte 28.12.2026, od 0.8.102)”.

import assert from 'node:assert/strict';
import { afterEach, before, beforeEach, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
let mountChest;
let dialog;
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
    if (String(path) === '/api/chest/take-many' || String(path) === '/api/chest/favorite') return new Response(JSON.stringify({ ...answer(body), character }), { status: 200 });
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
  // The game's one sheet (index.html's #sheet), for an item's card.
  dialog = document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  globalThis.HTMLElement ??= globalThis.Node;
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
const bar = () => ({ sum: withClass('sale-bar-sum')[0]?.textContent, names: withClass('mark-names')[0]?.textContent, go: holder.find((node) => node.getAttribute('data-chest-take') === 'marked')[0] });
// A pocket of the chest (the one open last stays open), and the chest's two
// buttons in the open one.
const pocket = (name) => withClass('bag-pocket').find((one) => one.getAttribute('aria-label').startsWith(`${name}: `));
const take = (which) => holder.find((node) => node.getAttribute('data-chest-take') === which)[0];
const tileNamed = (name) => withClass('slot--bag').find((tile) => tile.getAttribute('aria-label').startsWith(name));
const shut = (node) => node.getAttribute('disabled') !== null;

test('„Wyjmij wszystko” over the chest\'s items and over a kind of goods sends them whole; the message says how many came out, or of how many', async () => {
  await tap(pocket('Przedmioty'));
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
  await tap(pocket('Zioła'));
  answer = () => ({ chest: chestWith([], GOODS.filter((good) => good.kind !== 'herb')), taken: { count: 2, of: 2 } });
  await tap(take('all'));
  assert.deepEqual(takes().at(-1), { goods: ['herb:comfrey', 'herb:nettle'] });
  assert.equal(page.toastBox.textContent, 'Wyjęto 2 towary.');
  // The character holds no herbs: their pocket went with them.
  assert.equal(pocket('Zioła'), undefined);
});

test('the star of an item in the chest: set on its card, shown on its tile; „Wyjmij wszystko” leaves it in and says so', async () => {
  await tap(pocket('Przedmioty'));
  assert.equal(withClass('slot-favorite').length, 0);
  const starred = [ITEMS[0], { ...ITEMS[1], favorite: true }, ITEMS[2]];
  answer = () => ({ chest: chestWith(starred) });
  await tap(tileNamed('Hełm'));
  const star = () => dialog.find((node) => node.classList.contains('favorite-toggle'))[0];
  assert.equal(star().textContent, 'Dodaj do ulubionych');
  await tap(star());
  assert.deepEqual(sent.filter((one) => one.path === '/api/chest/favorite').map((one) => one.body), [{ id: 12, favorite: true }]);
  // The card again, with the star on and what it does here; the tile has its star.
  assert.equal(star().textContent, 'Ulubiony');
  assert.equal(dialog.find((node) => node.classList.contains('favorite-note'))[0].textContent, 'Z gwiazdką zostanie w Skrzyni Konta, gdy użyjesz „Wyjmij wszystko”.');
  assert.equal(withClass('slot-favorite').length, 1);
  assert.match(tileNamed('Hełm').getAttribute('aria-label'), /ulubiony/);

  answer = () => ({ chest: chestWith([starred[1]]), taken: { count: 2, of: 2 } });
  await tap(take('all'));
  assert.equal(page.toastBox.textContent, 'Wyjęto 2 przedmioty. Ulubione zostały w Skrzyni.');
  // Nothing but the favourite: „wszystko” is off, „zaznaczone” is not.
  assert.equal(shut(take('all')), true);
  assert.equal(shut(take('pick')), false);
});

test('a kind the character has and the chest has not: its pocket at 0, no „Wyjmij” over the empty side, both „Włóż” on', async () => {
  const kept = page.state.character.potions;
  page.state.character.potions = [{ id: 'healing', name: 'Mikstura leczenia', count: 2 }];
  try {
    holder.remove();
    await mount();
    assert.equal(pocket('Mikstury').getAttribute('aria-label'), 'Mikstury: 0');
    assert.equal(pocket('Zioła').getAttribute('aria-label'), 'Zioła: 69');
    await tap(pocket('Mikstury'));
    assert.equal(take('all'), undefined);
    assert.equal(take('pick'), undefined);
    assert.equal(shut(buttonNamed('Włóż wszystko')), false);
    assert.equal(shut(buttonNamed('Włóż zaznaczone')), false);
  } finally {
    page.state.character.potions = kept;
    await tap(pocket('Przedmioty'));
  }
});

test('„Wyjmij zaznaczone” marks the chest\'s things in the bag\'s tiles, the bar counts them, and only the marked go; „Anuluj” leaves it', async () => {
  await tap(pocket('Przedmioty'));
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
  // The bar at the bottom of the room for the marking, its two buttons in one
  // row under the words (the author's 3791).
  const [room] = withClass('mark-room');
  assert.ok(room.children.at(-1).classList.contains('mark-bar'));
  assert.deepEqual(
    withClass('mark-bar-buttons', room)[0].children.map((one) => one.textContent),
    ['Anuluj', 'Wyjmij zaznaczone (2)'],
  );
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

  // A kind of goods: each marked by "kind:id", named in the bar with how many
  // of it go, and they come out whole.
  await tap(pocket('Zioła'));
  await tap(take('pick'));
  assert.equal(withClass('bag-note')[0].textContent, 'Wybierz towary do wyjęcia. Wyjdą w całości, ze wszystkimi sztukami. Ponowny wybór odznacza towar.');
  assert.deepEqual(
    tiles().map((tile) => tile.getAttribute('aria-label')),
    ['Żywokost, 64 szt.', 'Pokrzywa, 5 szt.'],
  );
  await tap(tiles()[1]);
  assert.equal(bar().names, 'Pokrzywa ×5');
  await tap(tiles()[0]);
  assert.equal(bar().names, 'Żywokost ×64, Pokrzywa ×5');
  assert.deepEqual(pressed(), ['true', 'true']);
  answer = () => ({ chest: chestWith(ITEMS.slice(0, 2), GOODS.filter((good) => good.kind !== 'herb')), taken: { count: 2, of: 2 } });
  await tap(bar().go);
  assert.deepEqual(takes().at(-1), { goods: ['herb:comfrey', 'herb:nettle'] });
  assert.equal(page.toastBox.textContent, 'Wyjęto 2 towary.');
  await tap(pocket('Przedmioty'));
});
