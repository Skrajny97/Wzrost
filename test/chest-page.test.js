// The Skrzynia Konta's screen in its look of 13.12.2026
// (src/client/screens/chest.js; the author: „Skrzynię Konta trzeba zrobić
// przyjemniejszą w obsłudze bo jest niewygodna bardzo i na pewno oddzielić
// potrawy gotowe od składników tak jak w Plecaku”), on just enough of a page
// (helpers/narrator-page.js): a chip for "Przedmioty" and for each kind of
// goods the chest or the character has; under "Przedmioty" the chest and
// the bag in the bag's tiles, an item of the chest opening its card with
// "Wyjmij"; under a kind one line for each good, with how many lie in the
// chest and how many the character has, its "Wyjmij" and "Włóż" asking how
// many; the Spiżarnia's dishes apart from its ingredients. DECISIONS.md,
// „Skrzynia Konta w nowym wyglądzie (#328, 1767–1768, 13.12.2026, od
// 0.7.51)”.

import assert from 'node:assert/strict';
import { afterEach, before, beforeEach, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
let mountChest;
// What the page asked the server.
let sent = [];
// The game's one sheet (index.html's #sheet).
let dialog;

const item = (id, name, extra = {}) => ({ id, base: 'amulet', name, slot: 'amulet', slotName: 'Amulet', level: 30, rarity: 'rare', rarityName: 'rzadki', color: '#3aa655', properties: [], ...extra });
const CHEST_ITEMS = [item(11, 'Amulet sowy', { own: true, from: 'Ala', usable: true, wornFrom: null }), item(12, 'Amulet kruka', { own: false, from: 'Ola', usable: false, wornFrom: null })];
const BAG = [item(21, 'Amulet dzika'), item(22, 'Amulet łosia')];
const GOODS = [
  { kind: 'herb', id: 'comfrey', name: 'Żywokost', count: 64, own: 64 },
  { kind: 'material', id: 'material:rare', name: 'Materiał rzadki', count: 7, own: 7, materialId: 'material', rarity: 'rare' },
  { kind: 'material', id: 'material:common', name: 'Materiał pospolity', count: 6, own: 4, materialId: 'material', rarity: 'common' },
  { kind: 'pantry', id: 'soup', name: 'Grochówka', count: 6, own: 6, group: 'dish' },
  { kind: 'pantry', id: 'carp', name: 'Karp', count: 9, own: 9 },
];
// The data's order of each kind (chestView's `order`).
const ORDER = { pantry: ['baked-turnip', 'soup', 'perch', 'carp'], herb: ['comfrey'] };
const chestWith = (items = CHEST_ITEMS, goods = GOODS) => ({ slots: 30, items, goods, order: ORDER });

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
    if (String(path) === '/api/chest/take') return new Response(JSON.stringify({ chest: chestWith(CHEST_ITEMS.filter((one) => one.id !== body.id)), character }), { status: 200 });
    if (String(path) === '/api/chest/goods/take') return new Response(JSON.stringify({ chest: chestWith(), character }), { status: 200 });
    if (String(path) === '/api/chest') return new Response(JSON.stringify({ chest: chestWith() }), { status: 200 });
    // What a thing gives (src/server/chest.js, getGoodsCard).
    if (String(path).startsWith('/api/goods/card')) return new Response(JSON.stringify({ goods: { kind: 'pantry', key: 'x', count: 1, name: 'x', group: 'dish', description: 'Opis rzeczy.', bonus: '+15% materiałów' } }), { status: 200 });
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
    bagUsed: 2,
    bagCapacity: 30,
    resources: {},
    potions: [],
    herbs: [],
    minerals: [],
    pantry: [
      { id: 'baked-turnip', name: 'Pieczona rzepa', count: 4, group: 'dish' },
      { id: 'perch', name: 'Okoń', count: 11 },
    ],
    scrollGoods: [],
    crafting: { pace: 0, queue: [], limit: 5, materials: [{ key: 'material:common', materialId: 'material', label: 'materiał pospolity', rarity: 'common', count: 5 }], parts: [] },
  };
  // The sheet, found as the page finds it, and the element type it asks the
  // focus about.
  globalThis.HTMLElement ??= globalThis.Node;
  dialog = document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  page.places.set('#sheet[open]', {
    get 0() {
      return dialog.open ? dialog : undefined;
    },
  });
  ({ mountChest } = await import('../src/client/screens/chest.js'));
});

let holder;
beforeEach(async () => {
  sent = [];
  page.toastBox.textContent = '';
  holder = document.createElement('div');
  document.body.append(holder);
  mountChest(holder, () => {});
  await settled();
});

afterEach(() => {
  holder.remove();
  dialog.close();
});

const withClass = (name, within = holder) => within.find((node) => node.classList.contains(name));
const tap = async (node) => {
  assert.ok(node);
  node.click();
  await settled();
};
const chip = (id) => holder.find((node) => node.getAttribute('data-chest-tab') === id)[0];
const sheet = () => (dialog.open ? dialog : null);
const shut = (node) => node.getAttribute('disabled') !== null;
// A kind's lines: the name, the two counts and the note on others' pieces.
const lines = (within = holder) =>
  withClass('chest-good-row', within).map((row) => [withClass('chest-good-name', row)[0].textContent, ...withClass('chest-count', row).map((one) => one.textContent), ...withClass('chest-note', row).map((one) => one.textContent)]);

test('a chip for the items and for each kind the chest or the character has, in the bag\'s order, with how many lie in the chest', async () => {
  assert.deepEqual(
    holder.find((node) => node.getAttribute('role') === 'tab').map((one) => [one.getAttribute('data-chest-tab'), one.textContent, one.getAttribute('aria-selected')]),
    [
      ['items', 'Przedmioty 2/30', 'true'],
      ['material', 'Materiały 2', 'false'],
      ['herb', 'Zioła 1', 'false'],
      ['pantry', 'Spiżarnia 2', 'false'],
    ],
  );
  await tap(chip('herb'));
  assert.equal(chip('herb').getAttribute('aria-selected'), 'true');
  assert.equal(chip('items').getAttribute('aria-selected'), 'false');
  await tap(chip('items'));
});

test('„Przedmioty”: the chest and the bag in the bag\'s tiles; an item of the chest opens its card, whose „Wyjmij” takes it out', async () => {
  await tap(chip('items'));
  const [inChest, inBag] = withClass('chest-pane');
  assert.equal(withClass('section-title', inChest)[0].textContent, 'W skrzyni · 2 / 30');
  assert.equal(withClass('section-title', inBag)[0].textContent, 'Plecak (2/30)');
  const names = (pane) => withClass('slot', pane).map((tile) => tile.getAttribute('aria-label').split(',')[0]);
  // The last put in first, as "Najnowsze" says.
  assert.deepEqual(names(inChest), ['Amulet kruka', 'Amulet sowy']);
  assert.deepEqual(names(inBag).sort(), ['Amulet dzika', 'Amulet łosia']);
  // An item of another class dimmed, its card says why.
  assert.deepEqual(
    withClass('slot', inChest).map((tile) => tile.classList.contains('chest-tile--other')),
    [true, false],
  );

  await tap(withClass('slot', inChest)[0]);
  assert.match(withClass('chest-sheet-note', sheet())[0].textContent, /^Od postaci Ola · nie dla tej klasy$/);
  await tap(withClass('slot', inChest)[1]);
  assert.equal(withClass('chest-sheet-note', sheet())[0].textContent, 'Twój przedmiot');
  assert.equal(withClass('muted', sheet())[0].textContent, 'W miejscu „Amulet” postać nic teraz nie nosi.');
  await tap(sheet().find((node) => node.getAttribute('data-chest-item-take') === '11')[0]);
  assert.deepEqual(sent.at(-1), { method: 'POST', path: '/api/chest/take', body: { id: 11 } });
  assert.equal(page.toastBox.textContent, 'Amulet sowy: w plecaku.');
  assert.equal(withClass('section-title', withClass('chest-pane')[0])[0].textContent, 'W skrzyni · 1 / 30');
});

test('„Sortuj:” over both panes is one choice; by Tier, each Tier under its name, the rarest first within it', async () => {
  const kept = { chest: [...CHEST_ITEMS], bag: page.state.character.bag };
  CHEST_ITEMS.push(item(13, 'Amulet lisa', { own: true, from: 'Ala', usable: true, wornFrom: null, tier: 'Ranga II', classLevel: 10 }), item(14, 'Amulet wilka', { own: true, from: 'Ala', usable: true, wornFrom: null, tier: 'Ranga III', classLevel: 25, rarity: 'common' }));
  page.state.character.bag = [item(21, 'Amulet dzika', { tier: 'Ranga I', classLevel: null }), item(22, 'Amulet łosia', { tier: 'Ranga X', classLevel: 200, rarity: 'common' }), item(23, 'Amulet żubra', { tier: 'Ranga X', classLevel: 200 })];
  mountChest(holder, () => {});
  await settled();
  await tap(chip('items'));
  const row = () => withClass('bag-sort-options');
  assert.deepEqual(row().map((one) => one.children.map((option) => option.textContent).join(' ')), Array(2).fill('Najnowsze Rzadkość Ranga Poziom Rodzaj'));
  await tap(row()[0].children[2]);
  assert.deepEqual(row().map((one) => one.children[2].getAttribute('aria-pressed')), ['true', 'true']);
  const shown = (pane) => withClass('bag-grid', pane)[0].children.map((place) => (place.classList.contains('bag-tier') ? place.textContent : place.children[0].getAttribute('aria-label').split(',')[0]));
  const [inChest, inBag] = withClass('chest-pane');
  assert.deepEqual(shown(inChest), ['Ranga III', 'Amulet wilka', 'Ranga II', 'Amulet lisa', 'Amulet kruka', 'Amulet sowy']);
  assert.deepEqual(shown(inBag), ['Ranga X', 'Amulet żubra', 'Amulet łosia', 'Ranga I', 'Amulet dzika']);
  // Back as they were, for the tests after this one.
  await tap(row()[0].children[0]);
  CHEST_ITEMS.splice(0, CHEST_ITEMS.length, ...kept.chest);
  page.state.character.bag = kept.bag;
});

test('a kind of goods: one line for each, with the chest\'s and the character\'s counts and the pieces from others; „Wyjmij” asks how many', async () => {
  await tap(chip('material'));
  // By rarity, the chest's and the character's own in one list.
  assert.deepEqual(lines(), [
    ['Materiał pospolity', 'W skrzyni: 6', 'Masz: 5', '2 szt. od innych postaci'],
    ['Materiał rzadki', 'W skrzyni: 7', 'Masz: 0'],
  ]);
  const row = withClass('chest-good-row')[1];
  const [take, put] = withClass('chest-good-actions', row)[0].find((node) => node.tagName === 'BUTTON');
  assert.equal(take.textContent, 'Wyjmij');
  assert.equal(shut(take), false);
  assert.equal(put.textContent, 'Włóż');
  assert.equal(shut(put), true);
  assert.equal(withClass('chest-count--none', row)[0].textContent, 'Masz: 0');

  // „Wyjmij”: all of it at first, and its button says how many.
  await tap(take);
  const go = sheet().find((node) => node.tagName === 'BUTTON' && node.textContent.startsWith('Wyjmij '))[0];
  assert.equal(go.textContent, 'Wyjmij 7 szt.');
  await tap(go);
  assert.deepEqual(sent.at(-1), { method: 'POST', path: '/api/chest/goods/take', body: { kind: 'material', id: 'material:rare', count: 7 } });
  assert.equal(page.toastBox.textContent, 'Materiał rzadki: 7 szt. u postaci.');
});

test('a tap on a good opens its card: what it is and gives, how many there are, and both ways; the window of how many says it too (28.12.2026)', async () => {
  await tap(chip('pantry'));
  const peaSoup = withClass('chest-good-row').find((row) => withClass('chest-good-name', row)[0].textContent === 'Grochówka');
  const asked = sent.length;
  await tap(withClass('chest-good--open', peaSoup)[0]);
  assert.match(sent.at(-1).path, /^\/api\/goods\/card\?kind=pantry&id=[a-z-]+$/);
  const facts = () => withClass('thing-facts', sheet())[0].textContent;
  assert.match(facts(), /Opis rzeczy\..*Posiłek: \+15% materiałów przez 4 godziny wypraw\./);
  // How many there are the card says once, in the chest's words.
  assert.doesNotMatch(facts(), /Masz/);
  assert.deepEqual(withClass('chest-count', sheet()).map((one) => one.textContent), ['W skrzyni: 6', 'Masz: 0']);
  const [take, put] = withClass('sheet-actions', sheet())[0].find((node) => node.tagName === 'BUTTON');
  assert.deepEqual([take.textContent, shut(take), put.textContent, shut(put)], ['Wyjmij', false, 'Włóż', true]);
  await tap(take);
  assert.match(facts(), /Opis rzeczy\./);
  assert.equal(sheet().find((node) => node.tagName === 'BUTTON' && node.textContent.startsWith('Wyjmij '))[0].textContent, 'Wyjmij 6 szt.');
  // The server is asked once for a thing.
  assert.equal(sent.length, asked + 1);
  await tap(sheet().find((node) => node.tagName === 'BUTTON' && node.textContent === 'Anuluj')[0]);
  await tap(chip('items'));
});

test('the Spiżarnia: the dishes apart from the ingredients, as in the bag, each in the data\'s order', async () => {
  await tap(chip('pantry'));
  const section = withClass('chest-goods')[0];
  assert.deepEqual(
    withClass('bag-group-title', section).map((one) => one.textContent),
    ['Potrawy', 'Składniki'],
  );
  const [dishes, ingredients] = withClass('chest-goods-list', section);
  assert.deepEqual(lines(dishes), [
    ['Pieczona rzepa', 'W skrzyni: 0', 'Masz: 4'],
    ['Grochówka', 'W skrzyni: 6', 'Masz: 0'],
  ]);
  assert.deepEqual(lines(ingredients), [
    ['Okoń', 'W skrzyni: 0', 'Masz: 11'],
    ['Karp', 'W skrzyni: 9', 'Masz: 0'],
  ]);
  // Over them the buttons for the whole kind, both ways.
  assert.deepEqual(
    withClass('chest-goods-actions', section)[0]
      .find((node) => node.tagName === 'BUTTON')
      .map((one) => one.textContent),
    ['Wyjmij wszystko', 'Wyjmij zaznaczone', 'Włóż wszystko', 'Włóż zaznaczone'],
  );

  // "Sortuj:" by how many, the chest's and the character's together, still
  // each group apart; then back to the game's order.
  const sort = (label) => holder.find((node) => node.classList.contains('segmented-option') && node.textContent === label)[0];
  await tap(sort('Liczba'));
  assert.deepEqual(lines(withClass('chest-goods-list')[0]).map(([name]) => name), ['Grochówka', 'Pieczona rzepa']);
  assert.deepEqual(lines(withClass('chest-goods-list')[1]).map(([name]) => name), ['Okoń', 'Karp']);
  await tap(sort('Kolejność'));
  await tap(chip('items'));
});
