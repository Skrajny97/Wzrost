// The Stół rozbiórki in the Plecak's pockets and tiles (src/client/craft-table.js;
// the author, 28.12.2026: „Wszędzie tam gdzie są takie interfejsy zakładkowe i
// generyczne musimy je powoli zmieniać na kafelki itp. ładniejsze,
// przystępniejsze GUI”), on just enough of a page (helpers/narrator-page.js):
// the five pockets with their names and counts, the exchange of the camp's
// resources one of them; what the table works on now under each of them but the
// queue; a tap on a tile opens the card of the thing, whose "Przerób" and
// "Rozbierz" are the same as from the bag; many materials marked at once, each
// with how many pieces, and many items ("Rozbierz kilka"); and what the table
// says when it does not stand, takes no more, or has nothing to do. DECISIONS.md,
// „Stół rozbiórki w kieszeniach i kafelkach”. The queue's own buttons:
// craft-cancel.test.js and craft-move.test.js.

import assert from 'node:assert/strict';
import { afterEach, before, beforeEach, describe, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
let craftTableSection;
let leaveTable;
// What the page asked the server, and what it answers.
let sent = [];
let answers;
// The game's one sheet (index.html's #sheet).
let dialog;
let holder;
// The updates the camp's screen runs every second.
let ticks;

const MINUTE = 60000;
const COLORS = { common: '#9b9b9b', rare: '#7fae5c', epic: '#a87fd6' };
const material = (rarity, adjective, count, part, minutes, needs = null) => ({ key: `material:${rarity}`, materialId: 'material', name: `Materiał ${adjective}`, label: `materiał ${adjective}`, rarity, rarityName: adjective, color: COLORS[rarity], count, part, price: 10, minutes, needs });
const MATERIALS = [material('common', 'pospolity', 200, 'Ścinki', 30), material('rare', 'rzadki', 46, 'Rzemienie', 11), material('epic', 'epicki', 5, 'Okruchy kryształu', null, 4)];
const PARTS = [
  { id: 'scraps', name: 'Ścinki', description: 'Skrawki skóry, kości i piór.', rarity: 'common', color: COLORS.common, count: 1140 },
  { id: 'amber', name: 'Bursztyn', description: 'Ciepła bryłka żywicy sprzed wieków.', rarity: 'legendary', color: '#e0a03c', count: 0 },
];
const TEXTS = { cancel: 'Usuń z kolejki', cancelAll: 'Usuń wszystkie', old: '', move: 'Przesuń w kolejce: {what}', moveHint: 'Przytrzymaj ≡ i przeciągnij zlecenie na nowe miejsce.', confirm: {} };
const order = (id, name, count, startsAt, minutes) => ({ id, kind: 'material', materialId: 'material', name, count, rarity: 'rare', color: COLORS.rare, part: 'Rzemienie', parts: count, startsAt, endsAt: startsAt + minutes * MINUTE, cancellable: true, counted: false, minerals: [], patterns: [] });
const salvage = (part, parts, minutes, more = {}) => ({ part, color: COLORS.rare, parts, minutes, needs: null, pattern: null, minerals: null, gem: null, ...more });
const item = (id, name, extra = {}) => ({ id, base: 'amulet', name, slot: 'amulet', slotName: 'Amulet', level: 30, rarity: 'rare', rarityName: 'rzadki', color: COLORS.rare, price: 10, properties: [], lines: [], salvage: salvage('Rzemienie', 3, 2), ...extra });
const BAG = [
  item(21, 'Amulet dzika'),
  item(22, 'Amulet łosia', { salvage: salvage('Rzemienie', 4, 2) }),
  item(23, 'Amulet żubra', { rarity: 'epic', rarityName: 'epicki', color: COLORS.epic, salvage: salvage('Okruchy kryształu', 9, null, { needs: 4 }) }),
  item(24, 'Amulet kruka', { favorite: true }),
  // Nothing the table can take apart.
  item(25, 'Bilet', { salvage: null }),
];
const crafting = (more = {}) => ({ pace: 1, level: 3, limit: 5, auto: null, texts: TEXTS, materials: MATERIALS, parts: PARTS, queue: [], ...more });

const withClass = (name, within = holder) => within.find((node) => node.classList.contains(name));
const one = (name, within = holder) => withClass(name, within)[0] ?? null;
const words = (name, within = holder) => one(name, within)?.textContent ?? null;
const buttonNamed = (text, within = holder) => within.find((node) => node.tagName === 'BUTTON' && node.textContent === text)[0] ?? null;
const craftButton = (what) => holder.find((node) => node.getAttribute?.('data-craft') === what)[0] ?? null;
const tap = async (node) => {
  assert.ok(node);
  node.click();
  await settled();
};
const pockets = () => withClass('bag-pocket');
const pocket = (name) => pockets().find((each) => each.getAttribute('aria-label').startsWith(`${name}: `));
const label = (node) => node.getAttribute('aria-label').split(',')[0];
const tiles = () => withClass('slot');
const tile = (name) => tiles().find((each) => label(each) === name);
const pressed = (within = holder) => withClass('slot', within).filter((each) => each.getAttribute('aria-pressed') === 'true').map(label);
const sheet = () => (dialog.open ? dialog : null);
const posts = () => sent.filter(({ method }) => method === 'POST');
// A button that takes no tap: drawn so, or turned off since.
const off = (node) => Boolean(node.disabled) || node.getAttribute('disabled') !== null;

// The camp's screen draws the table again with every change of the character.
const draw = (exchange = { rate: 7, view: () => Object.assign(document.createElement('section'), { className: 'resource-exchange' }) }) => {
  holder?.remove();
  holder = document.createElement('div');
  document.body.append(holder);
  ticks = [];
  holder.append(...craftTableSection(ticks, { exchange }).filter(Boolean));
};
const table = (more, bag = BAG) => {
  Object.assign(page.state.character, { crafting: crafting(more), bag });
  draw();
};

before(async () => {
  await page.ready;
  page.state.user = { testMode: false };
  page.state.content = {
    ...page.state.content,
    materials: [{ id: 'material', description: 'Skóry, łuski, pióra i kły zebrane z pokonanych stworów.' }],
    parts: PARTS,
    rarities: [
      { id: 'common', name: 'pospolity', color: COLORS.common, forms: { pl: 'pospolite' } },
      { id: 'rare', name: 'rzadki', color: COLORS.rare, forms: { pl: 'rzadkie' } },
      { id: 'epic', name: 'epicki', color: COLORS.epic, forms: { pl: 'epickie' } },
    ],
    slots: [],
  };
  globalThis.fetch = async (path, options = {}) => {
    const body = options.body ? JSON.parse(options.body) : null;
    sent.push({ method: options.method ?? 'GET', path: String(path), body });
    const { status = 200, data = {} } = answers(String(path), body) ?? {};
    return new Response(JSON.stringify(status < 400 ? { character: { ...page.state.character, serverTime: Date.now() }, ...data } : data), { status });
  };
  page.state.character = {
    id: 1,
    name: 'Krzesława',
    level: 30,
    classLevel: 30,
    gold: 100,
    features: [],
    tutorial: null,
    market: null,
    bag: BAG,
    bagUsed: BAG.length,
    bagCapacity: 30,
    equipment: { amulet: null },
    stats: [],
    team: [],
    resources: {},
    camp: { buildings: [{ id: 'craft-table', crafts: true, level: 3 }] },
    professions: null,
    crafting: crafting(),
  };
  globalThis.HTMLElement ??= globalThis.Node;
  dialog = document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  page.places.set('#sheet[open]', {
    get 0() {
      return dialog.open ? dialog : undefined;
    },
  });
  ({ craftTableSection, leaveTable } = await import('../src/client/craft-table.js'));
});

beforeEach(() => {
  sent = [];
  answers = () => null;
  page.toastBox.textContent = '';
  table();
});

afterEach(async () => {
  // The pocket open last stays while the page is open, what is marked till the
  // screen is left.
  leaveTable();
  table();
  await tap(pocket('Materiały'));
  dialog.close();
});

describe("the table's pockets", () => {
  test('five of them with their names and how much is in each, the exchange with its rate; the one open last stays open', async () => {
    assert.deepEqual(
      pockets().map((each) => [each.getAttribute('aria-label'), words('bag-pocket-count', each), words('bag-pocket-name', each), each.getAttribute('aria-pressed')]),
      [
        ['Materiały: 251', '251', 'Materiały', 'true'],
        ['Przedmioty: 4', '4', 'Przedmioty', 'false'],
        ['Kolejka: 0/5', '0/5', 'Kolejka', 'false'],
        // The narrow count of the Plecak's pockets, the whole one for a reader.
        ['Części: 1140', '1140', 'Części', 'false'],
        ['Wymiana: 7 za 1', '7 za 1', 'Wymiana', 'false'],
      ],
    );
    await tap(pocket('Wymiana'));
    assert.ok(one('resource-exchange'), 'the exchange is in its own pocket');
    draw();
    assert.equal(pocket('Wymiana').getAttribute('aria-pressed'), 'true');
    assert.ok(one('resource-exchange'));
    // A table that has no exchange opens with its materials.
    draw(null);
    assert.equal(pocket('Wymiana'), undefined);
    assert.deepEqual(tiles().map(label), ['Materiał pospolity', 'Materiał rzadki', 'Materiał epicki']);
  });

  test('what the table works on now stands under the pockets, and a tap on it opens the queue, which has it itself', async () => {
    assert.equal(one('craft-now'), null, 'nothing on an empty table');
    const now = Date.now();
    const queue = [order('a', 'Materiał rzadki', 40, now - 2 * MINUTE, 8), order('b', 'Materiał pospolity', 12, now + 6 * MINUTE, 4)];
    table({ queue });
    const ready = new Intl.DateTimeFormat('pl-PL', { hour: '2-digit', minute: '2-digit' }).format(new Date(queue[0].endsAt));
    assert.equal(words('item-name', one('craft-now')), 'Materiał rzadki ×40');
    assert.equal(words('item-meta', one('craft-now')), `daje: Rzemienie ×40 · Gotowe o ${ready}`);
    for (const tick of ticks) tick(now);
    assert.equal(words('craft-countdown', one('craft-now')), '06:00');
    for (const name of ['Przedmioty', 'Części', 'Wymiana']) {
      await tap(pocket(name));
      assert.ok(one('craft-now'), name);
    }
    await tap(one('craft-now'));
    assert.equal(pocket('Kolejka').getAttribute('aria-pressed'), 'true');
    assert.equal(pocket('Kolejka').getAttribute('aria-label'), 'Kolejka: 2/5');
    assert.equal(one('craft-now'), null);
    assert.deepEqual(withClass('craft-row').map((row) => words('item-name', row)), ['Materiał rzadki ×40', 'Materiał pospolity ×12']);
    // Its own countdown runs there.
    for (const tick of ticks) tick(now + MINUTE);
    assert.equal(words('craft-countdown'), '05:00');
    assert.equal(withClass('craft-cancel').length, 2);
    assert.ok(buttonNamed('Usuń wszystkie'));
  });

  test('the parts, those there are none of dimmed; a tap opens the part’s card, which sells and keeps only what there is', async () => {
    await tap(pocket('Części'));
    assert.deepEqual(tiles().map((each) => [label(each), words('slot-level', each), each.classList.contains('craft-tile--none')]), [['Ścinki', '1140', false], ['Bursztyn', '0', true]]);
    await tap(tile('Ścinki'));
    assert.equal(words('item-title', sheet()), 'Ścinki');
    assert.match(sheet().textContent, /Skrawki skóry, kości i piór\./);
    await tap(tile('Bursztyn'));
    assert.match(sheet().textContent, /Ciepła bryłka żywicy sprzed wieków\./);
    assert.deepEqual(sheet().find((node) => node.tagName === 'BUTTON').map((each) => each.textContent).filter(Boolean), [], 'nothing to do with none of it');
  });
});

describe('the materials', () => {
  test('each a tile with how many there are, the one the table does not take yet with its level; a tap opens the card with what the table makes and how long', async () => {
    assert.deepEqual(tiles().map((each) => [label(each), words('slot-level', each)]), [['Materiał pospolity', '200'], ['Materiał rzadki', '46'], ['Materiał epicki', '5']]);
    assert.deepEqual(tiles().map((each) => each.classList.contains('craft-tile--waits')), [false, false, true]);
    await tap(tile('Materiał rzadki'));
    const makes = () => sheet().find((node) => /^Stół rozbiórki zrobi/.test(node.textContent) && node.tagName === 'P')[0].textContent.replaceAll('\u00a0', ' ');
    // The server tells the time of the whole stack: of a part of it, about as much.
    assert.equal(makes(), 'Stół rozbiórki zrobi z tego: Rzemienie ×1, w około 1 min.');
    await tap(buttonNamed('wszystkie', sheet()));
    assert.equal(makes(), 'Stół rozbiórki zrobi z tego: Rzemienie ×46, w 11 min.');
    await tap(sheet().find((node) => node.getAttribute('aria-label') === 'Mniej')[0]);
    assert.equal(makes(), 'Stół rozbiórki zrobi z tego: Rzemienie ×45, w około 11 min.');
    answers = () => ({ data: { ordered: 1, skipped: 0 } });
    await tap(buttonNamed('Przerób 45 szt.', sheet()));
    assert.deepEqual(posts(), [{ method: 'POST', path: '/api/craft/materials', body: { key: 'material:rare', count: 45 } }]);
    assert.equal(page.toastBox.textContent, 'Materiał trafił na stół.');
    // The one that waits for a higher level of the table says so, and no time.
    await tap(tile('Materiał epicki'));
    assert.equal(makes(), 'Stół rozbiórki zrobi z tego: Okruchy kryształu ×1.');
    assert.match(sheet().textContent, /Ten materiał Stół rozbiórki przerobi od swojego poziomu 4\./);
    assert.ok(off(buttonNamed('Przerób 1 szt.', sheet())));
  });

  test('„Przerób zaznaczone”: a tap marks one piece, the bar asks how many of the one marked last, and says which', async () => {
    await tap(craftButton('pick'));
    assert.deepEqual(tiles().map(label), ['Materiał pospolity', 'Materiał rzadki'], 'only those the table takes');
    assert.equal(words('sale-bar-sum'), 'Nic jeszcze nie zaznaczono.');
    assert.ok(off(craftButton('marked')));
    assert.equal(one('craft-pieces'), null);
    await tap(tile('Materiał pospolity'));
    await tap(tile('Materiał rzadki'));
    assert.deepEqual(pressed(), ['Materiał pospolity', 'Materiał rzadki']);
    assert.equal(words('craft-mark-name'), 'Materiał rzadki');
    await tap(holder.find((node) => node.getAttribute('aria-label') === 'Więcej')[0]);
    assert.equal(words('sale-bar-sum'), 'Zaznaczone: 2');
    assert.equal(words('mark-names'), 'Materiał pospolity ×1, Materiał rzadki ×2');
    assert.deepEqual(withClass('craft-tile-chosen').map((each) => each.textContent), ['×1', '×2']);
    // One marked again off: the bar asks for the other.
    await tap(tile('Materiał rzadki'));
    assert.equal(words('craft-mark-name'), 'Materiał pospolity');
    assert.deepEqual(withClass('craft-tile-chosen').map((each) => each.textContent), ['×1', '']);
    await tap(buttonNamed('wszystkie'));
    // The marks stay while the screen draws again, not where there is less now.
    page.state.character.crafting.materials = [{ ...MATERIALS[0], count: 150 }, MATERIALS[1]];
    draw();
    assert.equal(words('mark-names'), 'Materiał pospolity ×150');
    answers = () => ({ data: { ordered: 1, skipped: 0 } });
    assert.equal(craftButton('marked').textContent, 'Przerób zaznaczone (1)');
    await tap(craftButton('marked'));
    assert.deepEqual(posts(), [{ method: 'POST', path: '/api/craft/materials', body: { keys: ['material:common'], counts: { 'material:common': 150 } } }]);
    // Done with the marking.
    draw();
    assert.equal(one('sale-bar'), null);
    await tap(craftButton('pick'));
    assert.deepEqual(pressed(), []);
  });

  test('refused by the table, the marks stay; „Anuluj” and another pocket take them off', async () => {
    await tap(craftButton('pick'));
    await tap(tile('Materiał rzadki'));
    answers = () => ({ status: 409, data: { error: { code: 'queue_full', message: 'Kolejka stołu jest pełna.' } } });
    await tap(craftButton('marked'));
    assert.equal(page.toastBox.textContent, 'Kolejka stołu jest pełna.');
    draw();
    assert.deepEqual(pressed(), ['Materiał rzadki']);
    await tap(buttonNamed('Anuluj'));
    assert.equal(one('sale-bar'), null);
    await tap(craftButton('pick'));
    assert.deepEqual(pressed(), []);
    await tap(tile('Materiał rzadki'));
    await tap(pocket('Części'));
    await tap(pocket('Materiały'));
    assert.equal(one('sale-bar'), null);
    // Left with something marked, the screen opens as usual the next time.
    await tap(craftButton('pick'));
    leaveTable();
    draw();
    assert.equal(one('sale-bar'), null);
    assert.deepEqual(posts().length, 1);
  });

  test('more marked than the queue has room for: it says so, and nothing goes', async () => {
    const now = Date.now();
    table({ limit: 2, queue: [order('a', 'Materiał rzadki', 1, now, 4)] });
    await tap(craftButton('pick'));
    await tap(tile('Materiał pospolity'));
    assert.equal(one('region-warning').hidden, true);
    assert.ok(!off(craftButton('marked')));
    await tap(tile('Materiał rzadki'));
    assert.equal(one('region-warning').hidden, false);
    assert.equal(words('region-warning'), 'Każdy materiał to osobne zlecenie stołu. Zaznaczone potrzebują ich: 2, a wolne miejsca w kolejce: 1.');
    assert.ok(off(craftButton('marked')));
  });

  test('„Przerób wszystko” one tap away: a question with every material the table takes', async () => {
    await tap(craftButton('all'));
    assert.match(sheet().textContent, /Stół rozbiórki przerobi wszystkie te materiały: Materiał pospolity ×200, Materiał rzadki ×46\./);
    answers = () => ({ data: { ordered: 2, skipped: 1 } });
    await tap(buttonNamed('Przerób wszystko', sheet()));
    assert.deepEqual(posts(), [{ method: 'POST', path: '/api/craft/materials', body: { all: true } }]);
    assert.equal(page.toastBox.textContent, 'Na stole: 2 zlecenia. Na wyższy poziom stołu czeka: 1 materiał.');
  });

  test('a full queue, a table that does not stand yet, and no materials at all', async () => {
    const now = Date.now();
    table({ queue: ['a', 'b', 'c', 'd', 'e'].map((id, at) => order(id, 'Materiał rzadki', 1, now + at * 4 * MINUTE, 4)) });
    assert.equal(pocket('Kolejka').getAttribute('aria-label'), 'Kolejka: 5/5');
    assert.deepEqual([craftButton('all'), craftButton('pick')].map(off), [true, true]);
    assert.equal(words('system-hint'), 'Kolejka jest pełna (5 zleceń). Poczekaj, aż skończy się pierwsze.');
    // The card of a material says it too, and sells it all the same.
    await tap(tile('Materiał rzadki'));
    assert.match(sheet().textContent, /Kolejka stołu jest pełna \(5 zleceń\)\. Poczekaj, aż skończy się pierwsze\./);
    assert.deepEqual([buttonNamed('Przerób 1 szt.', sheet()), buttonNamed('Sprzedaj za 10 złota', sheet())].map(off), [true, false]);
    table({ pace: 0, limit: 5 });
    assert.deepEqual([craftButton('all'), craftButton('pick')], [null, null]);
    assert.equal(words('system-hint'), 'Zbuduj stół, żeby przerabiać materiały i rozbierać przedmioty.');
    assert.equal(tiles().length, 3, 'what there is stays in sight, to sell too');
    table({ materials: [] }, []);
    assert.equal(words('system-hint'), 'Z pokonanych stworów zdobędziesz różne materiały, które można przerobić na części do rzemiosła.');
    // A table with nothing at all to do has the System's word over it.
    assert.match(holder.children[0].textContent, /Stół czeka na materiały i przedmioty z plecaka\. Zdobędziesz je na wyprawach\./);
  });
});

describe('the items', () => {
  beforeEach(() => tap(pocket('Przedmioty')));

  test('those to take apart in the bag’s tiles, a tap opens the item’s card with „Rozbierz”', async () => {
    assert.deepEqual(tiles().map(label).sort(), ['Amulet dzika', 'Amulet kruka', 'Amulet łosia', 'Amulet żubra'].sort());
    assert.deepEqual(tiles().filter((each) => each.classList.contains('craft-tile--waits')).map(label), ['Amulet żubra']);
    assert.match(one('craft-body').textContent, /Przyciemnionych stół jeszcze nie bierze: ich rzadkość wymaga wyższego poziomu Stołu rozbiórki\./);
    await tap(tile('Amulet dzika'));
    assert.match(sheet().textContent, /Amulet dzika/);
    assert.ok(buttonNamed('Rozbierz', sheet()));
    assert.deepEqual(posts(), []);
  });

  test('„Rozbierz kilka” marks them on the tiles, the bar says what comes of them; they go after a question, and the marking ends', async () => {
    await tap(craftButton('pick'));
    assert.equal(words('sale-bar-sum'), 'Nic jeszcze nie zaznaczono.');
    assert.ok(off(buttonNamed('Rozbierz')));
    await tap(tile('Amulet dzika'));
    assert.equal(words('mark-names'), 'Amulet dzika');
    // Its numbers under the tiles, not in the bar, which would hide them.
    assert.match(words('salvage-last'), /Amulet dzika/);
    assert.equal(one('salvage-last', one('sale-bar')), null);
    // Every one the table takes, never a favourite.
    await tap(holder.find((node) => node.getAttribute('data-salvage') === 'all')[0]);
    assert.deepEqual(pressed().sort(), ['Amulet dzika', 'Amulet łosia']);
    assert.equal(words('sale-bar-sum'), 'Zaznaczone: 2');
    assert.equal(words('salvage-sum').replaceAll('\u00a0', ' '), 'Stół zrobi z nich: Rzemienie ×7, w 4 min.');
    answers = (path) => (path === '/api/items/salvage' ? { data: { salvaged: { count: 2, parts: [], minutes: 4, minerals: [], gems: [], patterns: [] } } } : null);
    await tap(buttonNamed('Rozbierz (2)'));
    assert.match(sheet().textContent, /Do rozbiórki: Amulet dzika, Amulet łosia\./);
    await tap(buttonNamed('Rozbierz', sheet()));
    assert.deepEqual(posts(), [{ method: 'POST', path: '/api/items/salvage', body: { ids: [21, 22] } }]);
    draw();
    assert.equal(one('sale-bar'), null);
  });

  test('not taken apart after all, or refused: the marks are still there', async () => {
    await tap(craftButton('pick'));
    await tap(tile('Amulet dzika'));
    await tap(buttonNamed('Rozbierz (1)'));
    await tap(buttonNamed('Anuluj', sheet()));
    assert.deepEqual([pressed(), posts()], [['Amulet dzika'], []]);
    answers = () => ({ status: 409, data: { error: { code: 'queue_full', message: 'Kolejka stołu jest pełna.' } } });
    await tap(buttonNamed('Rozbierz (1)'));
    await tap(buttonNamed('Rozbierz', sheet()));
    assert.equal(posts().length, 1);
    draw();
    assert.deepEqual(pressed(), ['Amulet dzika']);
    await tap(buttonNamed('Anuluj'));
    assert.equal(one('sale-bar'), null);
  });

  test('the Dąb’s automatic taking apart is chosen there, and its first item of the day is said', async () => {
    page.state.character.oak = { twice: true };
    table({ auto: { chosen: ['common'], rarities: [{ id: 'common', name: 'pospolity', color: COLORS.common, takes: true }, { id: 'rare', name: 'rzadki', color: COLORS.rare, takes: true }] } });
    assert.match(one('craft-body').textContent, /Pierwszy rozebrany dziś przedmiot da dwa razy więcej części\./);
    const choice = holder.find((node) => node.getAttribute('data-choice') === 'quick-scrap')[0];
    assert.deepEqual(withClass('rarity-option', choice).map((each) => each.getAttribute('aria-pressed')), ['true', 'false']);
    await tap(withClass('rarity-option', choice)[1]);
    assert.deepEqual(posts(), [{ method: 'POST', path: '/api/craft/auto', body: { rarities: ['common', 'rare'] } }]);
    delete page.state.character.oak;
  });

  test('without a table, or with nothing to take apart, it says so', async () => {
    table({ pace: 0 });
    assert.deepEqual([tiles().length, words('system-hint')], [0, 'Zbuduj stół, żeby przerabiać materiały i rozbierać przedmioty.']);
    table({}, []);
    assert.deepEqual([tiles().length, words('system-hint')], [0, 'W plecaku nie ma przedmiotów do rozbiórki. Łupy z wypraw trafiają do plecaka.']);
    await tap(pocket('Kolejka'));
    assert.equal(words('system-hint'), 'Kolejka jest pusta. Przerób materiały albo rozbierz przedmioty, a zlecenia staną tutaj.');
  });
});
