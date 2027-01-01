// The Skrzynia Konta's screen in the Plecak's pockets and tiles
// (src/client/screens/chest.js; the author, 28.12.2026: „Wszędzie tam gdzie są
// takie interfejsy zakładkowe i generyczne musimy je powoli zmieniać na kafelki
// itp. ładniejsze, przystępniejsze GUI”), on just enough of a page
// (helpers/narrator-page.js): the row of pockets with how much of each lies in
// the chest; under it two panes, what lies in the chest and the character's own,
// each in tiles; a tap on a tile opens the card of the thing itself with "Wyjmij"
// from the chest and "Włóż" from the bag; the Spiżarnia's dishes apart from its
// ingredients, the scrolls from the parts; Talia Systemu's cards; what an empty
// pocket, a locked chest and one that did not come say. DECISIONS.md, „Skrzynia
// Konta w kieszeniach i kafelkach (3783–3785, przyjęte 28.12.2026, od 0.8.102)”.

import assert from 'node:assert/strict';
import { afterEach, before, beforeEach, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
let mountChest;
// What the page asked the server, and the chest it has.
let sent = [];
let kept;
let putMany;
// The game's one sheet (index.html's #sheet).
let dialog;

const item = (id, name, extra = {}) => ({ id, base: 'amulet', name, slot: 'amulet', slotName: 'Amulet', level: 30, rarity: 'rare', rarityName: 'rzadki', color: '#3aa655', properties: [], ...extra });
const CHEST_ITEMS = [item(11, 'Amulet sowy', { own: true, from: 'Krzesława', usable: true, wornFrom: null }), item(12, 'Amulet kruka', { own: false, from: 'Wyszomir', usable: false, wornFrom: null })];
const BAG = [item(21, 'Amulet dzika'), item(22, 'Amulet łosia')];
// The goods as the server gives them: kind by kind, each in the data's order.
const GOODS = [
  { kind: 'herb', id: 'comfrey', name: 'Żywokost', count: 64, own: 64 },
  { kind: 'herb', id: 'nettle', name: 'Pokrzywa', count: 128, own: 0 },
  { kind: 'material', id: 'material:common', name: 'Materiał pospolity', count: 6, own: 4, materialId: 'material', rarity: 'common' },
  { kind: 'material', id: 'material:rare', name: 'Materiał rzadki', count: 7, own: 7, materialId: 'material', rarity: 'rare' },
  { kind: 'part', id: 'straps', name: 'Rzemienie', count: 21, own: 21 },
  { kind: 'mineral', id: 'agate', name: 'Agat', count: 3, own: 0 },
  { kind: 'mineral', id: 'ruby', name: 'Rubin', count: 1, own: 0 },
  { kind: 'scroll', id: 'ward-scroll', name: 'Zwój ochronny', count: 2, own: 2 },
  { kind: 'pantry', id: 'soup', name: 'Grochówka', count: 6, own: 6, group: 'dish' },
  { kind: 'pantry', id: 'carp', name: 'Karp', count: 9, own: 9 },
];
const FACE = { id: 'wolf', name: 'Wilk', rarity: 'rare', color: '#7fae5c', type: 'beast', level: 1, attack: 5, life: 9, area: null, levels: [1, 2, 3].map((level) => ({ level, attack: 4 + level, life: 8 + level })) };
const CARD_WORDS = {
  collection: 'Karty w kolekcji: {count}',
  put: 'Włóż kartę',
  pickText: 'Wybierz kartę z kolekcji.',
  pickEmpty: 'Ta postać nie ma jeszcze kart.',
  copies: '{count} szt.',
  busy: 'w partii',
  putRepeats: 'Włóż powtórki ({copies} szt.)',
  putRepeatsDone: 'Powtórki w Skrzyni Konta: {copies} szt. Twoje karty zostały na {level}. poziomie.',
  putSpare: 'Włóż karty spoza talii ({count})',
  own: 'Twoja',
  ownSome: 'Twoje: {count} szt.',
  others: 'Od innych postaci',
  takeChest: 'W Skrzyni Konta: {count} szt.',
  takeNew: 'Tej karty jeszcze nie masz. Weźmiesz ją na {level}. poziomie.',
  takeButton: 'Weź {count} szt.',
  takeDone: '{name} w Twojej kolekcji, {level}. poziom.',
  rule: 'Karta od innej postaci nie liczy się w Encyklopedii.',
};
const chestWith = (more = {}) => ({ slots: 30, items: CHEST_ITEMS, goods: GOODS, ...more });
const answer = (data, status = 200) => new Response(JSON.stringify(data), { status });

before(async () => {
  await page.ready;
  page.state.content = {
    ...page.state.content,
    resources: [{ id: 'wood', name: 'Drewno' }],
    materials: [],
    parts: [{ id: 'straps', name: 'Rzemienie', rarity: 'rare' }],
    rarities: [
      { id: 'common', color: '#9b9b9b', forms: { pl: 'pospolite' } },
      { id: 'rare', color: '#7fae5c', forms: { pl: 'rzadkie' } },
    ],
    slots: [],
  };
  globalThis.fetch = async (path, options = {}) => {
    const body = options.body ? JSON.parse(options.body) : null;
    sent.push({ method: options.method ?? 'GET', path: String(path), body });
    const character = { ...page.state.character, serverTime: Date.now() };
    if (String(path) === '/api/chest/take') return answer({ chest: chestWith({ items: CHEST_ITEMS.filter((one) => one.id !== body.id) }), character });
    if (String(path).startsWith('/api/chest/goods/')) return answer({ ...(await kept().json()), character });
    if (String(path) === '/api/chest/put-many') return putMany();
    if (String(path) === '/api/chest') return kept();
    // What a thing gives (src/server/chest.js, getGoodsCard).
    if (String(path).startsWith('/api/goods/card')) return answer({ goods: { kind: 'pantry', key: 'x', count: 1, name: 'x', group: 'dish', description: 'Opis rzeczy.', bonus: '+15% materiałów' } });
    return answer({ character });
  };
  page.state.character = {
    id: 1,
    name: 'Krzesława',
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
    herbs: [{ id: 'comfrey', name: 'Żywokost', count: 12 }],
    // The character knows agate, not the ruby another one put in.
    minerals: [{ id: 'agate', kind: 'gem', name: 'Agat', count: 2, color: '#7fae5c' }],
    pantry: [
      { id: 'baked-turnip', name: 'Pieczona rzepa', count: 4, group: 'dish' },
      { id: 'perch', name: 'Okoń', count: 11 },
    ],
    scrollGoods: [],
    crafting: { pace: 0, queue: [], limit: 5, materials: [{ key: 'material:common', materialId: 'material', label: 'materiał pospolity', rarity: 'common', color: '#9b9b9b', count: 5 }], parts: [] },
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
const mount = async () => {
  holder?.remove();
  holder = document.createElement('div');
  document.body.append(holder);
  mountChest(holder, () => {});
  await settled();
};
beforeEach(async () => {
  sent = [];
  kept = () => answer({ chest: chestWith() });
  page.toastBox.textContent = '';
  await mount();
});

afterEach(async () => {
  // The pocket open last stays while the page is open.
  if (pocket('Przedmioty')) await tap(pocket('Przedmioty'));
  holder.remove();
  dialog.close();
});

const withClass = (name, within = holder) => within.find((node) => node.classList.contains(name));
const buttonNamed = (text, within = holder) => within.find((node) => node.tagName === 'BUTTON' && node.textContent === text)[0];
const buttons = (within) => within.find((node) => node.tagName === 'BUTTON').map((one) => one.textContent);
const tap = async (node) => {
  assert.ok(node);
  node.click();
  await settled();
};
const pockets = () => withClass('bag-pocket');
const pocket = (name) => pockets().find((one) => one.getAttribute('aria-label').startsWith(`${name}: `));
const panes = () => withClass('chest-pane');
const title = (pane) => withClass('section-title', pane)[0].textContent;
const sheet = () => (dialog.open ? dialog : null);
const label = (node) => node.getAttribute('aria-label').split(',')[0];
// A pane's tiles, each "name ×count", with the title of its group before them.
const tiles = (pane) =>
  pane.find((node) => node.classList.contains('bag-group-title') || node.classList.contains('slot')).map((node) => {
    if (!node.classList.contains('slot')) return `[${node.textContent}]`;
    const [count] = withClass('slot-level', node);
    return count ? `${label(node)} ×${count.textContent}` : label(node);
  });
const tile = (pane, name) => withClass('slot', pane).find((one) => label(one) === name);
const sort = (name) => holder.find((node) => node.classList.contains('segmented-option') && node.textContent === name)[0];

test("the Plecak's pockets with how much of each lies in the chest, the scrolls with the parts; only those with something on either side", async () => {
  assert.deepEqual(
    pockets().map((one) => [one.getAttribute('aria-label'), withClass('bag-pocket-count', one)[0].textContent, one.getAttribute('aria-pressed')]),
    [
      ['Przedmioty: 2', '2/30', 'true'],
      ['Materiały: 13', '13', 'false'],
      ['Części i zwoje: 23', '23', 'false'],
      ['Zioła: 192', '192', 'false'],
      ['Minerały: 4', '4', 'false'],
      ['Spiżarnia: 15', '15', 'false'],
    ],
  );
  assert.equal(withClass('bag-pocket-caption')[0].textContent, 'Przedmioty');
  await tap(pocket('Zioła'));
  assert.equal(pocket('Zioła').getAttribute('aria-pressed'), 'true');
  assert.equal(pocket('Przedmioty').getAttribute('aria-pressed'), 'false');
  assert.equal(withClass('bag-pocket-caption')[0].textContent, 'Zioła');
  // The one open last is open when the screen is opened again.
  await mount();
  assert.equal(pocket('Zioła').getAttribute('aria-pressed'), 'true');
});

test('„Przedmioty”: what lies in the chest and the Plecak, each in its own frame; an item of the chest opens its card, whose „Wyjmij” takes it out', async () => {
  const [inChest, inBag] = panes();
  assert.equal(title(inChest), 'W skrzyni (2/30)');
  assert.equal(title(inBag), 'Plecak (2/30)');
  // The Plecak looks as on the Postać tab, and the narrator points at the chest.
  assert.deepEqual([inChest, inBag].map((one) => one.classList.contains('bag--pack')), [false, true]);
  assert.deepEqual([inChest, inBag].map((one) => one.getAttribute('data-guide')), ['account-chest', null]);
  // The last put in first, as "Najnowsze" says.
  assert.deepEqual(tiles(inChest), ['Amulet kruka', 'Amulet sowy']);
  assert.deepEqual(tiles(inBag).sort(), ['Amulet dzika', 'Amulet łosia']);
  // An item of another class dimmed, its card says why.
  assert.deepEqual(
    withClass('slot', inChest).map((one) => one.classList.contains('chest-tile--other')),
    [true, false],
  );

  await tap(tile(inChest, 'Amulet kruka'));
  assert.match(withClass('chest-sheet-note', sheet())[0].textContent, /^Od postaci Wyszomir · nie dla tej klasy$/);
  await tap(tile(inChest, 'Amulet sowy'));
  assert.equal(withClass('chest-sheet-note', sheet())[0].textContent, 'Twój przedmiot');
  assert.equal(withClass('muted', sheet())[0].textContent, 'W miejscu „Amulet” postać nic teraz nie nosi.');
  await tap(sheet().find((node) => node.getAttribute('data-chest-item-take') === '11')[0]);
  assert.deepEqual(sent.at(-1), { method: 'POST', path: '/api/chest/take', body: { id: 11 } });
  assert.equal(page.toastBox.textContent, 'Amulet sowy: w plecaku.');
  assert.equal(title(panes()[0]), 'W skrzyni (1/30)');
});

test('one „Sortuj:” for both panes; the items by Tier, each Tier under its name, the rarest first within it', async () => {
  const bag = page.state.character.bag;
  const mine = { own: true, usable: true, wornFrom: null };
  kept = () => answer({ chest: chestWith({ items: [...CHEST_ITEMS, item(13, 'Amulet lisa', { ...mine, tier: 'Ranga II', classLevel: 10 }), item(14, 'Amulet wilka', { ...mine, tier: 'Ranga III', classLevel: 25, rarity: 'common' })] }) });
  page.state.character.bag = [item(21, 'Amulet dzika', { tier: 'Ranga I', classLevel: null }), item(22, 'Amulet łosia', { tier: 'Ranga X', classLevel: 200, rarity: 'common' }), item(23, 'Amulet żubra', { tier: 'Ranga X', classLevel: 200 })];
  try {
    await mount();
    const row = () => withClass('bag-sort-options');
    assert.deepEqual(row().map((one) => buttons(one).join(' ')), ['Najnowsze Rzadkość Ranga Poziom Rodzaj']);
    await tap(row()[0].children[2]);
    assert.equal(row()[0].children[2].getAttribute('aria-pressed'), 'true');
    const shown = (pane) => withClass('bag-grid', pane)[0].children.map((place) => (place.classList.contains('bag-tier') ? place.textContent : label(place.children[0])));
    assert.deepEqual(shown(panes()[0]), ['Ranga III', 'Amulet wilka', 'Ranga II', 'Amulet lisa', 'Amulet kruka', 'Amulet sowy']);
    assert.deepEqual(shown(panes()[1]), ['Ranga X', 'Amulet żubra', 'Amulet łosia', 'Ranga I', 'Amulet dzika']);
    // Back as it was, for the tests after this one.
    await tap(row()[0].children[0]);
  } finally {
    page.state.character.bag = bag;
  }
});

test("a pocket of goods: the chest's and the character's own in tiles, each with its count and its rarity's frame, and „Sortuj:” within each pane", async () => {
  await tap(pocket('Materiały'));
  const [inChest, inBag] = panes();
  assert.equal(title(inChest), 'W skrzyni 13 szt.');
  assert.equal(title(inBag), 'Plecak 5 szt.');
  assert.deepEqual(tiles(inChest), ['Materiał pospolity ×6', 'Materiał rzadki ×7']);
  assert.deepEqual(tiles(inBag), ['Materiał pospolity ×5']);
  const frames = (pane) => withClass('slot', pane).map((one) => one.style.getPropertyValue('--rarity') || null);
  assert.deepEqual(frames(inChest), ['#9b9b9b', '#7fae5c']);
  // A part's frame from the game's data; a mineral's as the character knows it.
  await tap(pocket('Części i zwoje'));
  assert.deepEqual(frames(panes()[0]), ['#7fae5c', null]);
  await tap(pocket('Minerały'));
  assert.deepEqual(frames(panes()[0]), ['#7fae5c', null]);

  await tap(pocket('Zioła'));
  assert.deepEqual(tiles(panes()[0]), ['Żywokost ×64', 'Pokrzywa ×128']);
  for (const name of ['Liczba', 'Nazwa']) {
    await tap(sort(name));
    assert.equal(sort(name).getAttribute('aria-pressed'), 'true');
    assert.deepEqual(tiles(panes()[0]), ['Pokrzywa ×128', 'Żywokost ×64'], name);
  }
  await tap(sort('Kolejność'));
  assert.deepEqual(tiles(panes()[0]), ['Żywokost ×64', 'Pokrzywa ×128']);
});

test("a tap on a tile opens the thing's own card with how many there are and how many to move: „Wyjmij” from the chest, „Włóż” from the bag (28.12.2026)", async () => {
  await tap(pocket('Zioła'));
  const asked = sent.length;
  await tap(tile(panes()[0], 'Żywokost'));
  assert.deepEqual(sent.slice(asked).map((one) => one.path), ['/api/goods/card?kind=herb&id=comfrey']);
  const facts = () => withClass('thing-facts', sheet())[0].textContent;
  assert.match(facts(), /Opis rzeczy\..*Posiłek: \+15% materiałów przez 4 godziny wypraw\./);
  // How many there are the card says once, in the chest's words.
  assert.doesNotMatch(facts(), /Masz/);
  const counts = () => withClass('chest-counts', sheet())[0].children.map((one) => one.textContent);
  const notes = () => withClass('chest-note', sheet()).map((one) => one.textContent);
  assert.deepEqual(counts(), ['W skrzyni: 64', 'Masz: 12']);
  assert.deepEqual(notes(), []);
  // One way from the chest's tile, all of it at first; one less and one more.
  assert.deepEqual(buttons(withClass('sheet-actions', sheet())[0]), ['Anuluj', 'Wyjmij 64 szt.']);
  await tap(buttonNamed('−', sheet()));
  assert.ok(buttonNamed('Wyjmij 63 szt.', sheet()));
  await tap(buttonNamed('+', sheet()));
  assert.ok(buttonNamed('Wyjmij 64 szt.', sheet()));
  await tap(buttonNamed('−', sheet()));
  await tap(buttonNamed('−', sheet()));
  await tap(buttonNamed('Wyjmij 62 szt.', sheet()));
  assert.deepEqual(sent.at(-1), { method: 'POST', path: '/api/chest/goods/take', body: { kind: 'herb', id: 'comfrey', count: 62 } });
  assert.equal(page.toastBox.textContent, 'Żywokost: 62 szt. u postaci.');
  assert.equal(sheet(), null);

  // The pieces from the account's other characters, which the Encyklopedia leaves out.
  await tap(tile(panes()[0], 'Pokrzywa'));
  assert.deepEqual(counts(), ['W skrzyni: 128', 'Masz: 0']);
  assert.deepEqual(notes(), ['128 szt. od innych postaci']);

  // The other way from the character's own tile.
  await tap(tile(panes()[1], 'Żywokost'));
  assert.deepEqual(counts(), ['W skrzyni: 64', 'Masz: 12']);
  assert.deepEqual(notes(), ['To, co włożysz, czeka w Skrzyni Konta na każdą postać tego konta.']);
  assert.deepEqual(buttons(withClass('sheet-actions', sheet())[0]), ['Anuluj', 'Włóż 12 szt.']);
  await tap(buttonNamed('Włóż 12 szt.', sheet()));
  assert.deepEqual(sent.at(-1), { method: 'POST', path: '/api/chest/goods/put', body: { kind: 'herb', id: 'comfrey', count: 12 } });
  assert.equal(page.toastBox.textContent, 'Żywokost: 12 szt. w Skrzyni Konta.');
  // The server is asked once for what a thing gives.
  assert.equal(sent.filter((one) => one.path === '/api/goods/card?kind=herb&id=comfrey').length, 1);
});

test('the dishes stand apart from the ingredients, and the scrolls from the parts; no buttons over an empty side', async () => {
  await tap(pocket('Spiżarnia'));
  assert.deepEqual(tiles(panes()[0]), ['[Potrawy]', 'Grochówka ×6', '[Składniki]', 'Karp ×9']);
  assert.deepEqual(tiles(panes()[1]), ['[Potrawy]', 'Pieczona rzepa ×4', '[Składniki]', 'Okoń ×11']);
  await tap(pocket('Części i zwoje'));
  assert.deepEqual(tiles(panes()[0]), ['[Części]', 'Rzemienie ×21', '[Zwoje]', 'Zwój ochronny ×2']);
  assert.deepEqual(buttons(withClass('bag-actions', panes()[0])[0]), ['Wyjmij wszystko', 'Wyjmij zaznaczone']);
  assert.equal(withClass('bag-actions', panes()[1]).length, 0);
  assert.equal(withClass('muted', panes()[1])[0].textContent, 'Ta kieszeń plecaka jest pusta.');
});

test("the camp's resources are the character's own, not the Plecak's; an empty side says so", async () => {
  page.state.character.resources = { wood: 340 };
  try {
    await mount();
    await tap(pocket('Zasoby obozu'));
    assert.deepEqual(panes().map(title), ['W skrzyni', 'Twoje zasoby 340 szt.']);
    assert.equal(withClass('muted', panes()[0])[0].textContent, 'Ta kieszeń skrzyni jest pusta.');
    await tap(tile(panes()[1], 'Drewno'));
    assert.ok(buttonNamed('Włóż 340 szt.', sheet()));

    // A million and more as „1,2 mln” on the tile, whole on the card.
    kept = () => answer({ chest: chestWith({ goods: [{ kind: 'resource', id: 'wood', name: 'Drewno', count: 1240000, own: 0 }] }) });
    page.state.character.resources = {};
    await mount();
    await tap(pocket('Zasoby obozu'));
    assert.deepEqual(tiles(panes()[0]).map((one) => one.replace(/\s/g, ' ')), ['Drewno ×1,2 mln']);
    assert.equal(withClass('muted', panes()[1])[0].textContent, 'Nie masz teraz zasobów obozu.');
    await tap(tile(panes()[0], 'Drewno'));
    assert.equal(withClass('chest-counts', sheet())[0].children[0].textContent.replace(/\s/g, ' '), 'W skrzyni: 1 240 000');
  } finally {
    page.state.character.resources = {};
  }
});

test("Talia Systemu's cards: a tile opens the card at the level it would have, and says whose copies they are; the collection stays behind „Włóż kartę”", async () => {
  const goods = [
    { kind: 'card', id: 'wolf', name: 'Karta: Wilk', cardName: 'Wilk', count: 3, own: 1, have: 0, face: FACE },
    { kind: 'card', id: 'fox', name: 'Karta: Lis', cardName: 'Lis', count: 1, own: 0, have: 0, face: { ...FACE, id: 'fox', name: 'Lis' } },
  ];
  const own = [{ kind: 'card', id: 'badger', cardName: 'Borsuk', copies: 2, busy: false, decks: [], face: { ...FACE, id: 'badger', name: 'Borsuk' } }];
  const nothing = { xp: 0, gold: 0 };
  const cards = { texts: CARD_WORDS, maxLevel: 3, own, spare: { count: 1, copies: 2, bonus: { now: nothing, after: nothing } } };
  kept = () => answer({ chest: chestWith({ goods, cards }) });
  await mount();
  // The goods' „Sortuj:” leaves the cards in the server's order: they have none.
  await tap(pocket('Spiżarnia'));
  await tap(sort('Nazwa'));
  await tap(pocket('Karty'));
  const [inChest, collection] = panes();
  assert.deepEqual(panes().map(title), ['W skrzyni 4 szt.', 'Karty w kolekcji: 1']);
  assert.equal(withClass('bag-sort-options').length, 0);
  assert.deepEqual(tiles(inChest), ['Karta: Wilk ×3', 'Karta: Lis ×1']);
  assert.deepEqual(buttons(collection), ['Włóż kartę', 'Włóż karty spoza talii (1)']);

  await tap(tile(inChest, 'Karta: Wilk'));
  const words = () => withClass('sheet-text', sheet()).map((one) => one.textContent);
  assert.deepEqual(words(), ['W Skrzyni Konta: 3 szt. · Twoje: 1 szt.', 'Tej karty jeszcze nie masz. Weźmiesz ją na 3. poziomie.']);
  assert.equal(withClass('chest-card-rule', sheet())[0].textContent, CARD_WORDS.rule);
  await tap(buttonNamed('−', sheet()));
  assert.equal(words()[1], 'Tej karty jeszcze nie masz. Weźmiesz ją na 2. poziomie.');
  await tap(buttonNamed('Weź 2 szt.', sheet()));
  assert.deepEqual(sent.at(-1), { method: 'POST', path: '/api/chest/goods/take', body: { kind: 'card', id: 'wolf', count: 2 } });
  assert.equal(page.toastBox.textContent, 'Wilk w Twojej kolekcji, 2. poziom.');

  // „Włóż kartę” shows the collection's faces to choose from.
  await mount();
  await tap(pocket('Karty'));
  await tap(buttonNamed('Włóż kartę'));
  assert.equal(withClass('sheet-title', sheet())[0].textContent, 'Włóż kartę');
  assert.deepEqual(withClass('chest-card-copies', sheet()).map((one) => one.textContent), ['2 szt.']);
  await tap(pocket('Spiżarnia'));
  await tap(sort('Kolejność'));
});

// A player through the author, 1.01.2027: „Czy mozesz zrobic opcje wrzucenia wszystkich kart powyzej
// 5 co mam do skrzyni konta. Cos w stylu powtorek”.
test('„Włóż powtórki” puts in the copies above the top level at one tap, without a question', async () => {
  const nothing = { xp: 0, gold: 0 };
  const own = [{ kind: 'card', id: 'badger', cardName: 'Borsuk', copies: 10, busy: false, decks: [1], face: { ...FACE, id: 'badger', name: 'Borsuk' } }];
  const cards = (copies) => ({ texts: CARD_WORDS, maxLevel: 3, own, repeats: { count: copies && 1, copies }, spare: { count: 0, copies: 0, bonus: { now: nothing, after: nothing } } });
  kept = () => answer({ chest: chestWith({ goods: [], cards: cards(7) }) });
  putMany = () => answer({ chest: chestWith({ goods: [], cards: cards(0) }), put: { count: 1, copies: 7, of: 1 }, character: page.state.character });
  await mount();
  await tap(pocket('Karty'));
  assert.deepEqual(buttons(panes()[1]), ['Włóż kartę', 'Włóż powtórki (7 szt.)']);
  await tap(buttonNamed('Włóż powtórki (7 szt.)'));
  assert.deepEqual(sent.at(-1), { method: 'POST', path: '/api/chest/put-many', body: { all: 'repeats' } });
  assert.equal(page.toastBox.textContent, 'Powtórki w Skrzyni Konta: 7 szt. Twoje karty zostały na 3. poziomie.');
  assert.deepEqual(buttons(panes()[1]), ['Włóż kartę'], 'none left to put in');
  await tap(pocket('Spiżarnia'));
});

test('the rules under the panes: what lies in the chest is at hand, but for the items, the potions and the cards; the Encyklopedia always', async () => {
  const rules = () => withClass('chest-rule').map((one) => one.textContent);
  const encyclopedia = 'Encyklopedia nie zaliczy przedmiotu ani towaru od innej postaci: liczy się tylko to, co postać sama zdobędzie albo wytworzy.';
  assert.deepEqual(rules(), [encyclopedia]);
  await tap(pocket('Zioła'));
  assert.deepEqual(rules(), ['Tego, co leży w skrzyni, nie musisz wyjmować. Praca, ulepszanie i budowa same po to sięgną, gdy postaci czegoś zabraknie.', encyclopedia]);
});

test('below its level the chest says when it opens, and nothing else; one that did not come says why', async () => {
  kept = () => answer({ chest: { locked: { level: 20 } } });
  await mount();
  assert.equal(withClass('system-text')[0].textContent, 'Skrzynia Konta otworzy się na 20. poziomie postaci.');
  assert.equal(pockets().length + panes().length, 0);

  kept = () => answer({ error: { code: 'internal', message: 'Serwer nie odpowiada.' } }, 500);
  await mount();
  assert.equal(withClass('muted')[0].textContent, 'Serwer nie odpowiada.');
  assert.equal(page.toastBox.textContent, 'Serwer nie odpowiada.');
});
