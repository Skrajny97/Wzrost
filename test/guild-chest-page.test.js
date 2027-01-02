// The Skrzynia Gildii in the Plecak's pockets, panes and tiles (src/client/guild-chest.js; 3808, 28.12.2026, in the look of the Skrzynia Konta,
// 3783–3785), on just enough of a page (helpers/narrator-page.js): all it did as a list it does still (the pockets, how much lies in each and
// what waits for this character; by whom things are for; their cards with "Weź", "Zabierz" or why not; "Włóż" for all or for one member; how
// many pieces; the level and the Nowicjusz; the last moves and the rules), and many things marked go in one request. DECISIONS.md, „Skrzynia
// Gildii w kieszeniach i kafelkach (3808)”.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, before, beforeEach, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
let mountGuildChest;
let sent = [];
// What the server answers: the chest as it is, and to an action (`refuse`: with its reason).
let view;
let after;
let dialog;

// The chest's own words, with their numbers in, as the server gives them (cardTexts).
const { capacity, texts: words } = JSON.parse(readFileSync(new URL('../data/guilds.json', import.meta.url), 'utf8')).chest;
const vars = { capacity: `${capacity} przedmiotów`, level: 20 };
const filled = (text) => text.replace(/\{(capacity|level)\}/g, (_, name) => vars[name]);
const TEXTS = { ...words, how: words.how.map((rule) => ({ ...rule, text: filled(rule.text) })), full: filled(words.full), level: filled(words.level) };

const AT = Date.UTC(2026, 11, 28, 12);
const item = (id, name, extra = {}) => ({ id, base: 'amulet', name, slot: 'amulet', slotName: 'Amulet', level: 30, rarity: 'rare', rarityName: 'rzadki', color: '#3aa655', properties: [], usable: true, wornFrom: null, ...extra });
const stored = (id, name, from, extra = {}) => ({ ...item(id, name), from, own: false, forName: null, forYou: false, putAt: AT, canTake: true, wearers: [], wearFrom: [], ...extra });
const ITEMS = [
  stored(11, 'Amulet sowy', 'Wyszomir', { forName: 'Krzesława', forYou: true }),
  stored(12, 'Amulet kruka', 'Wyszomir', { usable: false }),
  stored(13, 'Amulet lisa', 'Krzesława', { own: true }),
  stored(14, 'Amulet wilka', 'Wyszomir', { forName: 'Bogna', canTake: false }),
];
const stack = (kind, key, name, count, extra = {}) => ({ kind, key, name, count, forId: null, forName: null, forYou: false, own: 0, canTake: count, from: [{ name: 'Wyszomir', count }], color: null, ...extra });
const GOODS = [
  stack('herb', 'nettle', 'Pokrzywa', 6, { forId: 1, forName: 'Krzesława', forYou: true }),
  stack('herb', 'comfrey', 'Żywokost', 64, { own: 4, from: [{ name: 'Wyszomir', count: 60 }, { name: 'Krzesława', count: 4 }] }),
  stack('herb', 'nettle', 'Pokrzywa', 9, { forId: 2, forName: 'Bogna', own: 5, canTake: 5, from: [{ name: 'Krzesława', count: 5 }, { name: 'Wyszomir', count: 4 }] }),
  stack('herb', 'comfrey', 'Żywokost', 3, { forId: 2, forName: 'Bogna', canTake: 0 }),
  stack('pantry', 'soup', 'Grochówka', 6, { group: 'dish' }),
  stack('pantry', 'carp', 'Karp', 9),
];
const MEMBERS = [
  { id: 2, name: 'Bogna', classId: 'warrior', level: 41, nameColor: null },
  { id: 3, name: 'Wyszomir', classId: 'mage', level: 1200, nameColor: null },
];
const LOG = [
  { id: 4, kind: 'take', name: 'Bogna', forName: null, at: AT, item: { name: 'Amulet żubra', color: '#3aa655', base: 'amulet' } },
  { id: 3, kind: 'put', name: 'Wyszomir', forName: 'Krzesława', at: AT, item: { name: 'Pokrzywa ×6', color: null, base: null } },
  { id: 2, kind: 'put', name: 'Wyszomir', forName: null, at: AT, item: { name: 'Amulet kruka', color: '#3aa655', base: 'amulet' } },
  { id: 1, kind: 'war', name: '', forName: null, at: AT, item: { name: 'Amulet kruka', color: '#3aa655', base: 'amulet' } },
];
const chestWith = (more = {}) => ({ guild: { name: 'Leśni Bracia', tag: 'LB' }, capacity, locked: false, novice: null, count: (more.items ?? ITEMS).length, waiting: 2, items: ITEMS, goods: GOODS, members: MEMBERS, team: [], log: LOG, setting: [23], texts: TEXTS, ...more });
const answer = (data, status = 200) => new Response(JSON.stringify(data), { status });

before(async () => {
  await page.ready;
  page.state.content = {
    ...page.state.content,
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
    if (String(path) === '/api/guild/chest') return view();
    if (String(path).startsWith('/api/guild/chest/')) return after(String(path), body);
    if (String(path).startsWith('/api/goods/card')) return answer({ goods: { kind: 'herb', key: 'x', count: 1, name: 'x', description: 'Opis rzeczy.', bonus: '+15% materiałów' } });
    return answer({ character: { ...page.state.character, serverTime: Date.now() } });
  };
  page.state.character = {
    id: 1,
    name: 'Krzesława',
    level: 30,
    classLevel: 30,
    gold: 100,
    features: [],
    tutorial: null,
    bag: [item(21, 'Amulet dzika'), item(22, 'Amulet łosia', { bound: true }), item(23, 'Amulet borsuka'), item(24, 'Amulet jeża')],
    bagUsed: 4,
    bagCapacity: 30,
    equipment: {},
    potions: [],
    herbs: [{ id: 'comfrey', name: 'Żywokost', count: 12 }, { id: 'nettle', name: 'Pokrzywa', count: 2 }],
    minerals: [],
    pantry: [],
    scrollGoods: [],
    crafting: { pace: 0, queue: [], limit: 5, materials: [], parts: [] },
  };
  globalThis.HTMLElement ??= globalThis.Node;
  dialog = document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  page.places.set('#sheet[open]', {
    get 0() {
      return dialog.open ? dialog : undefined;
    },
  });
  ({ mountGuildChest } = await import('../src/client/guild-chest.js'));
});

let holder;
let mounted;
const mount = async (more) => {
  mounted?.unmount();
  holder?.remove();
  if (more) view = () => answer(chestWith(more));
  holder = document.createElement('div');
  document.body.append(holder);
  mounted = mountGuildChest(holder);
  await settled();
};
beforeEach(async () => {
  view = () => answer(chestWith());
  after = () => answer(chestWith({ text: 'Zrobione.' }));
  page.toastBox.textContent = '';
  await mount();
  sent = [];
});
afterEach(async () => {
  // The pocket and the class's chip stay while the page is open.
  if (chip()?.getAttribute('aria-pressed') === 'true') await tap(chip());
  if (pocket('Przedmioty')) await tap(pocket('Przedmioty'));
  dialog.close();
});

const withClass = (name, within = holder) => within.find((node) => node.classList.contains(name));
const texts = (nodes) => nodes.map((node) => node.textContent);
const buttonNamed = (text, within = holder) => within.find((node) => node.tagName === 'BUTTON' && node.textContent === text)[0];
const buttons = (within) => texts(within.find((node) => node.tagName === 'BUTTON'));
const shut = (node) => node.getAttribute('disabled') !== null || node.disabled === true;
const tap = async (node) => {
  assert.ok(node);
  assert.ok(!shut(node), `${node.textContent} is shut`);
  node.click();
  await settled();
};
const pocket = (name) => withClass('bag-pocket').find((one) => one.getAttribute('aria-label').startsWith(`${name}: `));
const panes = () => withClass('chest-pane');
const chip = () => withClass('market-filter')[0];
const sheet = () => (dialog.open ? dialog : null);
const actions = () => buttons(withClass('sheet-actions', sheet())[0]);
const label = (node) => node.getAttribute('aria-label').split(',')[0];
// A pane's tiles, each "name ×count" with whom it is left for, and the titles of its groups.
const tiles = (pane) =>
  pane.find((node) => ['bag-group-title', 'slot', 'guild-stash-for'].some((name) => node.classList.contains(name))).reduce((list, node) => {
    if (node.classList.contains('bag-group-title')) return [...list, `[${node.textContent}]`];
    if (node.classList.contains('guild-stash-for')) return [...list.slice(0, -1), `${list.at(-1)} (${node.textContent})`];
    const [count] = withClass('slot-level', node);
    return [...list, count ? `${label(node)} ×${count.textContent}` : label(node)];
  }, []);
const tile = (pane, name, at = 0) => withClass('slot', pane).filter((one) => label(one) === name)[at];
const way = (name) => withClass('notice-way').find((one) => one.textContent.startsWith(name));
const last = () => sent.filter((one) => one.path.startsWith('/api/guild/chest')).at(-1);
const mark = (put) => holder.find((node) => node.getAttribute(put ? 'data-stash-put' : 'data-stash-take') === 'pick')[0];
const go = (put) => holder.find((node) => node.getAttribute(put ? 'data-stash-put' : 'data-stash-take') === 'marked')[0];

test("the Plecak's seven pockets with how much of each lies in the chest, a dot where something waits for this character, and how much of it there is in all", async () => {
  assert.deepEqual(
    withClass('bag-pocket').map((one) => [one.getAttribute('aria-label'), withClass('bag-pocket-count', one)[0].textContent, withClass('guild-stash-pocket-dot', one).length]),
    [
      ['Przedmioty: 4', '4/50', 1],
      ['Materiały: 0', '0', 0],
      ['Części i zwoje: 0', '0', 0],
      ['Zioła: 82', '82', 1],
      ['Mikstury: 0', '0', 0],
      ['Minerały: 0', '0', 0],
      ['Spiżarnia: 15', '15', 0],
    ],
  );
  assert.deepEqual([withClass('bag-pocket-caption')[0].textContent, withClass('guild-stash-waiting')[0].textContent], ['Przedmioty', 'Czeka na Ciebie: 2.']);
  assert.deepEqual(withClass('section-title').map((one) => one.textContent), ['W skrzyni (4/50)', 'Plecak (4/30)']);
  // The one open last is open when the screen is opened again; nothing waits: no words of it.
  await tap(pocket('Zioła'));
  await mount({ waiting: 0 });
  assert.equal(pocket('Zioła').getAttribute('aria-pressed'), 'true');
  assert.equal(withClass('guild-stash-waiting').length, 0);
});

test('the items by whom they are for, the name under those for others; a tap opens the card with who left it, for whom and when, and „Weź”, „Zabierz” or whom it waits for', async () => {
  const [inChest] = panes();
  assert.deepEqual(tiles(inChest), ['[Dla Ciebie]', 'Amulet sowy', '[Dla wszystkich]', 'Amulet kruka', 'Amulet lisa', '[Dla innych]', 'Amulet wilka (Bogna)']);
  assert.match(tile(inChest, 'Amulet wilka').getAttribute('aria-label'), /Od: Wyszomir · Dla: Bogna · /);
  const said = () => withClass('guild-stash-sheet-note', sheet())[0].textContent;
  await tap(tile(inChest, 'Amulet kruka'));
  assert.match(said(), /^Od: Wyszomir · Dla wszystkich · .*28.* · nie dla tej klasy$/);
  assert.deepEqual(actions(), ['Zamknij', 'Weź']);
  await tap(tile(inChest, 'Amulet wilka'));
  assert.match(said(), /^Od: Wyszomir · Dla: Bogna · /);
  assert.deepEqual([actions(), withClass('guild-stash-waits', sheet())[0].textContent], [['Zamknij'], 'Czeka na: Bogna']);
  await tap(tile(inChest, 'Amulet lisa'));
  assert.deepEqual(actions(), ['Zamknij', 'Zabierz']);
  await tap(tile(inChest, 'Amulet sowy'));
  assert.match(said(), /^Od: Wyszomir · Dla Ciebie · /);
  assert.match(sheet().textContent, /W miejscu „Amulet” postać nic teraz nie nosi\./);
  // The bag's pane follows the character, as the answer brings it.
  const { character } = page.state;
  try {
    after = () => answer({ ...chestWith({ items: ITEMS.slice(1), text: 'Zrobione.' }), character: { ...character, bag: [...character.bag, item(25, 'Amulet sowy')], bagUsed: 5, serverTime: Date.now() } });
    await tap(buttonNamed('Weź', sheet()));
    assert.deepEqual(last(), { method: 'POST', path: '/api/guild/chest/take', body: { id: 11 } });
    assert.deepEqual([sheet(), page.toastBox.textContent], [null, 'Zrobione.']);
    assert.deepEqual([tile(panes()[0], 'Amulet sowy'), withClass('section-title', panes()[1])[0].textContent], [undefined, 'Plecak (5/30)']);
    assert.ok(tile(panes()[1], 'Amulet sowy'));
  } finally {
    page.state.character = character;
  }
});

test('„Dla Twojej klasy” leaves only what the class can wear, and says when that is nothing; one „Sortuj:” for both panes', async () => {
  assert.equal(chip().textContent, 'Dla Twojej klasy 3');
  await tap(chip());
  assert.deepEqual([chip().getAttribute('aria-pressed'), tiles(panes()[0])], ['true', ['[Dla Ciebie]', 'Amulet sowy', '[Dla wszystkich]', 'Amulet lisa', '[Dla innych]', 'Amulet wilka (Bogna)']]);
  assert.equal(tiles(panes()[1]).length, 4);
  await mount({ items: ITEMS.slice(0, 2).map((one) => ({ ...one, usable: false })) });
  await tap(chip());
  assert.equal(withClass('muted', panes()[0])[0].textContent, 'W skrzyni nie ma przedmiotów, które może nosić Twoja klasa.');
  assert.deepEqual(withClass('bag-sort-options').map((one) => buttons(one).join(' ')), ['Najnowsze Rzadkość Ranga Poziom Rodzaj']);
  await tap(pocket('Zioła'));
  assert.deepEqual([chip(), withClass('bag-sort-options').map((one) => buttons(one).join(' '))], [undefined, ['Kolejność Liczba Nazwa']]);
});

test('goods by whom they are for, the dishes apart from the ingredients; the card says who left how many, and takes as many as one wants', async () => {
  await tap(pocket('Spiżarnia'));
  assert.deepEqual(tiles(panes()[0]), ['[Potrawy]', 'Grochówka ×6', '[Składniki]', 'Karp ×9']);
  assert.equal(withClass('muted', panes()[1])[0].textContent, 'Ta kieszeń plecaka jest pusta.');
  await tap(pocket('Zioła'));
  assert.deepEqual(withClass('section-title').map((one) => one.textContent), ['W skrzyni 82 szt.', 'Plecak 14 szt.']);
  assert.deepEqual(tiles(panes()[0]), ['[Dla Ciebie]', 'Pokrzywa ×6', '[Dla wszystkich]', 'Żywokost ×64', '[Dla innych]', 'Pokrzywa ×9 (Bogna)', 'Żywokost ×3 (Bogna)']);
  const said = () => withClass('guild-stash-sheet-note', sheet())[0].textContent;
  await tap(tile(panes()[0], 'Żywokost'));
  assert.equal(said(), 'W skrzyni: 64 szt. · Dla wszystkich · Od: Wyszomir (60), Krzesława (4)');
  assert.match(sheet().textContent, /Opis rzeczy\./);
  await tap(buttonNamed('−', sheet()));
  await tap(buttonNamed('Weź 63 szt.', sheet()));
  assert.deepEqual(last().body, { kind: 'herb', key: 'comfrey', count: 63, forId: null });
  // Of those left for another member one takes back its own, and of nobody else's.
  await tap(tile(panes()[0], 'Pokrzywa', 1));
  await tap(buttonNamed('Zabierz 5 szt.', sheet()));
  assert.deepEqual(last(), { method: 'POST', path: '/api/guild/chest/take-goods', body: { kind: 'herb', key: 'nettle', count: 5, forId: 2 } });
  await tap(tile(panes()[0], 'Żywokost', 1));
  assert.deepEqual([actions(), withClass('sheet-text', sheet()).at(-1).textContent], [['Zamknij'], 'Czeka na: Bogna']);
});

test("the bag's item goes in from its card, for all or for one member; one bound to the account or with a gem being set in it says why it stays", async () => {
  const [, inBag] = panes();
  assert.deepEqual(withClass('slot', inBag).map((one) => [label(one), one.classList.contains('chest-tile--other')]).sort(), [['Amulet borsuka', true], ['Amulet dzika', false], ['Amulet jeża', false], ['Amulet łosia', true]]);
  for (const [name, why] of [['Amulet łosia', 'Przypisany do konta'], ['Amulet borsuka', 'trwa oprawianie kamienia']]) {
    await tap(tile(inBag, name));
    assert.ok(shut(buttonNamed('Włóż do Skrzyni Gildii', sheet())), name);
    assert.ok(sheet().textContent.includes(why), name);
  }
  await tap(tile(inBag, 'Amulet dzika'));
  await tap(buttonNamed('Włóż do Skrzyni Gildii', sheet()));
  const choices = () => withClass('guild-ask-choice', sheet()).map((one) => [one.textContent, one.getAttribute('aria-pressed')]);
  assert.match(sheet().textContent, /Amulet dzika.*Dla kogo to zostawiasz\?/);
  assert.deepEqual(choices(), [['Dla wszystkich', 'true'], ['Bognapoz. 41', 'false'], ['Wyszomirpoz. 1200', 'false']]);
  await tap(withClass('guild-ask-choice', sheet())[2]);
  assert.deepEqual(choices().map(([, on]) => on), ['false', 'false', 'true']);
  await tap(buttonNamed('Włóż', sheet()));
  assert.deepEqual(last(), { method: 'POST', path: '/api/guild/chest/put', body: { itemId: 21, forId: 3 } });
  assert.deepEqual([sheet(), page.toastBox.textContent], [null, 'Zrobione.']);
  // A good asks how many first.
  await tap(pocket('Zioła'));
  await tap(tile(panes()[1], 'Żywokost'));
  await tap(buttonNamed('−', sheet()));
  await tap(buttonNamed('Włóż', sheet()));
  assert.deepEqual(last(), { method: 'POST', path: '/api/guild/chest/put-goods', body: { kind: 'herb', key: 'comfrey', count: 11, forId: null } });
});

test('„Weź zaznaczone” marks only what one may take and takes it in one request; the message counts what somebody else took and what had no room', async () => {
  await tap(mark(false));
  assert.equal(panes().length, 1);
  assert.equal(withClass('bag-note')[0].textContent, 'Wybierz przedmioty do wyjęcia. Ponowny wybór odznacza przedmiot.');
  assert.deepEqual(tiles(panes()[0]), ['[Dla Ciebie]', 'Amulet sowy', '[Dla wszystkich]', 'Amulet kruka', 'Amulet lisa']);
  assert.ok(shut(go(false)));
  for (const name of ['Amulet sowy', 'Amulet lisa', 'Amulet kruka', 'Amulet kruka']) await tap(tile(panes()[0], name));
  assert.deepEqual([withClass('sale-bar-sum')[0].textContent, withClass('mark-names')[0].textContent, go(false).textContent], ['Zaznaczone: 2', 'Amulet sowy, Amulet lisa', 'Weź zaznaczone (2)']);
  after = () => answer({ ...chestWith({ items: ITEMS.slice(1) }), moved: { count: 1, of: 2, gone: 1, full: false } });
  await tap(go(false));
  assert.deepEqual(last(), { method: 'POST', path: '/api/guild/chest/take-many', body: { items: [11, 13] } });
  assert.equal(page.toastBox.textContent, 'Wyjęto 1 przedmiot. 1 przedmiot wziął już ktoś inny.');
  // Out of the marking, both panes again.
  assert.deepEqual([panes().length, go(false)], [2, undefined]);

  // Goods go whole, of another member's stack only its own pieces.
  await tap(pocket('Zioła'));
  await tap(mark(false));
  assert.deepEqual(tiles(panes()[0]), ['[Dla Ciebie]', 'Pokrzywa ×6', '[Dla wszystkich]', 'Żywokost ×64', '[Dla innych]', 'Pokrzywa ×5 (Bogna)']);
  for (const place of withClass('slot', panes()[0])) await tap(place);
  assert.equal(withClass('mark-names')[0].textContent, 'Pokrzywa ×6, Żywokost ×64, Pokrzywa ×5');
  after = () => answer({ ...chestWith(), moved: { count: 3, of: 3, gone: 0, full: false } });
  await tap(go(false));
  assert.deepEqual(last().body, { goods: [{ kind: 'herb', key: 'nettle', forId: 1 }, { kind: 'herb', key: 'comfrey', forId: null }, { kind: 'herb', key: 'nettle', forId: 2 }] });
  assert.equal(page.toastBox.textContent, 'Wyjęto 3 towary.');
});

test('a bag with no room takes what fits, or nothing: then the server says why, the chest is read again and the marks stay', async () => {
  await tap(mark(false));
  for (const name of ['Amulet sowy', 'Amulet lisa']) await tap(tile(panes()[0], name));
  after = () => answer({ error: { code: 'bag_full', message: words.errors.bagFull } }, 409);
  await tap(go(false));
  assert.equal(page.toastBox.textContent, 'Plecak jest pełny. Zrób w nim miejsce, żeby wziąć przedmiot.');
  assert.deepEqual([last().path, go(false).textContent], ['/api/guild/chest', 'Weź zaznaczone (2)']);
  after = () => answer({ ...chestWith(), moved: { count: 1, of: 2, gone: 0, full: true } });
  await tap(go(false));
  assert.equal(page.toastBox.textContent, 'Wyjęto 1 przedmiot. Reszta została w skrzyni, bo plecak jest pełny.');
});

test('„Włóż zaznaczone” leaves out what cannot go in and asks once for whom; „Anuluj” goes back to the marks, then out of them', async () => {
  await tap(mark(true));
  assert.deepEqual(tiles(panes()[0]).sort(), ['Amulet dzika', 'Amulet jeża']);
  for (const name of ['Amulet dzika', 'Amulet jeża']) await tap(tile(panes()[0], name));
  await tap(go(true));
  assert.match(sheet().textContent, /Włóż do Skrzyni Gildii.*Amulet .*, Amulet .*Dla kogo to zostawiasz\?/);
  await tap(buttonNamed('Anuluj', sheet()));
  assert.equal(go(true).textContent, 'Włóż zaznaczone (2)');
  await tap(go(true));
  await tap(withClass('guild-ask-choice', sheet())[1]);
  after = () => answer({ ...chestWith(), moved: { count: 1, of: 2, gone: 0, full: true } });
  await tap(buttonNamed('Włóż zaznaczone (2)', sheet()));
  assert.deepEqual([last().path, last().body.forId, last().body.items.sort()], ['/api/guild/chest/put-many', 2, [21, 24]]);
  assert.deepEqual([sheet(), page.toastBox.textContent], [null, 'Włożono 1 przedmiot. Reszta została w plecaku, bo w skrzyni zabrakło miejsca.']);
  await tap(pocket('Zioła'));
  await tap(mark(true));
  await tap(tile(panes()[0], 'Pokrzywa'));
  await tap(go(true));
  after = () => answer({ ...chestWith(), moved: { count: 1, of: 1, gone: 0, full: false } });
  await tap(buttonNamed('Włóż zaznaczone (1)', sheet()));
  assert.deepEqual(last().body, { goods: [{ kind: 'herb', key: 'nettle' }], forId: null });
  assert.equal(page.toastBox.textContent, 'Włożono 1 towar.');
  await tap(mark(true));
  await tap(buttonNamed('Anuluj'));
  assert.deepEqual([panes().length, go(true)], [2, undefined]);
});

test('below the level the screen says from which one, nothing goes in, and only its own comes back', async () => {
  await mount({ locked: true });
  assert.equal(withClass('bag-note', panes()[0])[0].textContent, 'Skrzynia Gildii otworzy się dla Ciebie na 20. poziomie postaci.');
  assert.ok(shut(mark(true)));
  await tap(tile(panes()[1], 'Amulet dzika'));
  assert.ok(shut(buttonNamed('Włóż do Skrzyni Gildii', sheet())));
  await tap(tile(panes()[0], 'Amulet sowy'));
  await tap(buttonNamed('Weź', sheet()));
  assert.deepEqual([page.toastBox.textContent, sent.filter((one) => one.method === 'POST')], [TEXTS.level, []]);
  await tap(tile(panes()[0], 'Amulet lisa'));
  await tap(buttonNamed('Zabierz', sheet()));
  assert.deepEqual(last().body, { id: 13 });
  after = () => answer(chestWith({ locked: true, moved: { count: 1, of: 1, gone: 0, full: false } }));
  await mount({ locked: true });
  await tap(mark(false));
  assert.deepEqual(tiles(panes()[0]), ['Amulet lisa']);
  await tap(buttonNamed('Anuluj'));
  await tap(pocket('Zioła'));
  await tap(tile(panes()[1], 'Pokrzywa'));
  assert.deepEqual([sheet(), page.toastBox.textContent], [null, TEXTS.level]);
  await tap(tile(panes()[0], 'Żywokost'));
  assert.ok(buttonNamed('Weź 4 szt.', sheet()));
});

test('a Nowicjusz reads till when it takes only what is left for it, and from when the rest', async () => {
  const novice = { note: 'Jako nowicjusz (R1) bierzesz tylko to, co zostawiono dla Ciebie.', take: 'Weźmiesz od 30.12, 12:00' };
  await mount({ novice, items: ITEMS.map((one) => (one.id === 12 ? { ...one, canTake: false } : one)), goods: GOODS.map((one) => (one.forId === null ? { ...one, canTake: one.own } : one)) });
  assert.equal(withClass('bag-note', panes()[0])[0].textContent, novice.note);
  await tap(tile(panes()[0], 'Amulet kruka'));
  assert.deepEqual([actions(), withClass('guild-stash-waits', sheet())[0].textContent], [['Zamknij'], novice.take]);
  await tap(mark(false));
  assert.deepEqual(tiles(panes()[0]), ['[Dla Ciebie]', 'Amulet sowy', '[Dla wszystkich]', 'Amulet lisa']);
  await tap(pocket('Spiżarnia'));
  await tap(tile(panes()[0], 'Karp'));
  assert.deepEqual([actions(), withClass('sheet-text', sheet()).at(-1).textContent], [['Zamknij'], novice.take]);
});

test('an empty chest and an empty pocket say so; a full chest and a full bag too', async () => {
  await mount({ items: [], goods: [], waiting: 0, log: [] });
  assert.equal(withClass('muted', panes()[0])[0].textContent, 'W skrzyni nie ma przedmiotów. Włóż do niej coś z plecaka.');
  assert.deepEqual([mark(false), chip(), shut(mark(true))], [undefined, undefined, false]);
  await tap(pocket('Materiały'));
  assert.deepEqual(texts(withClass('muted')), ['Ta kieszeń skrzyni jest pusta.', 'Ta kieszeń plecaka jest pusta.']);
  await tap(way('Ostatnie ruchy'));
  assert.match(sheet().textContent, /W skrzyni nic się jeszcze nie działo\./);

  const { bagUsed } = page.state.character;
  try {
    page.state.character.bagUsed = 30;
    await tap(pocket('Przedmioty'));
    await mount({ count: capacity });
    assert.equal(withClass('region-warning', panes()[0])[0].textContent, 'Plecak jest pełny.');
    assert.equal(withClass('region-warning', panes()[1])[0].textContent, 'W skrzyni nie ma już miejsca na przedmioty. Nowy zmieści się, gdy ktoś jakiś weźmie.');
    assert.ok(shut(mark(true)));
    await tap(tile(panes()[1], 'Amulet dzika'));
    assert.ok(shut(buttonNamed('Włóż do Skrzyni Gildii', sheet())));
    // Goods take no place: they go in still.
    await tap(pocket('Zioła'));
    assert.equal(withClass('region-warning').length, 0);
    assert.ok(!shut(mark(true)));
  } finally {
    page.state.character.bagUsed = bagUsed;
  }
});

test('„Ostatnie ruchy” and „Jak to działa?” open in windows: who moved what for whom and when, and every rule', async () => {
  assert.equal(way('Ostatnie ruchy').textContent, 'Ostatnie ruchyRuchów: 4.');
  await tap(way('Ostatnie ruchy'));
  const moves = withClass('guild-stash-move', sheet()).map((one) => one.children.map((part) => part.textContent));
  assert.deepEqual(moves.map(([what]) => what), ['Amulet żubra', 'Pokrzywa ×6', 'Amulet kruka', 'Amulet kruka']);
  for (const [at, start] of ['Bogna wyjmuje · ', 'Wyszomir wkłada dla: Krzesława · ', 'Wyszomir wkłada · ', 'Skrzynia wojenna za miejsce w lidze wojen · '].entries()) assert.ok(moves[at][1].startsWith(start), moves[at][1]);
  await tap(way('Jak to działa?'));
  const told = sheet().textContent.replaceAll('\u00a0', ' ');
  for (const { name, text } of TEXTS.how) assert.ok(told.includes(`${name}${text}`), name);
});

test('without a guild, and when the chest did not come, the screen says so', async () => {
  view = () => answer({ guild: null, texts: TEXTS });
  await mount();
  assert.match(holder.textContent, /Ze Skrzyni Gildii korzystają członkowie gildii\..*Jak to działa\?/);
  assert.deepEqual([withClass('bag-pocket').length, panes().length], [0, 0]);
  view = () => answer({ error: { code: 'locked', message: 'Gildie odblokujesz na poziomie postaci 5.' } }, 403);
  await mount();
  assert.equal(holder.textContent, 'Gildie odblokujesz na poziomie postaci 5.');
});
