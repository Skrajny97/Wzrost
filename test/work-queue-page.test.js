// The queue of orders in the Profesje on the page (src/client/work-queue.js,
// src/client/screens/work-queue.js; DECISIONS.md, „Kolejka zleceń w
// Profesjach”; the look 3197), on just enough of a page
// (helpers/narrator-page.js): who works on the tab, a worker's queue with
// the work under way and the orders waiting, an order added once however
// often it is sent, removed and all removed, a queue that stands, the
// places, and everything that ended collected at once with one mini-game.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';

import { publicContent } from '../src/server/content.js';
import { narratorPage, settled } from './helpers/narrator-page.js';
import { rulesOf } from './helpers/rules-window.js';

const page = narratorPage();
const cosmetics = JSON.parse(readFileSync(new URL('../data/cosmetics.json', import.meta.url), 'utf8'));
const HOUR = 3600000;

describe('the queue of orders on the page', () => {
  let state;
  let queue;
  let tab;
  let screen;
  let dialog;
  let kept;
  let sent;
  let answer;
  let went;
  before(async () => {
    await page.ready;
    ({ state } = page);
    const names = ['location', 'fetch', 'localStorage', 'ResizeObserver', 'HTMLElement'];
    kept = { character: state.character, user: state.user, globals: names.map((name) => [name, globalThis[name]]) };
    state.user = { testMode: false };
    const stored = new Map([['insight.motion', 'off']]);
    globalThis.localStorage = { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, String(value)), removeItem: (key) => stored.delete(key) };
    globalThis.location = { hash: '#/profesje', replace: (hash) => went.push(hash) };
    globalThis.ResizeObserver = class {
      observe() {}
      disconnect() {}
    };
    globalThis.HTMLElement ??= globalThis.Node;
    state.content = { ...state.content, cosmetics, how: publicContent().how };
    globalThis.window.scrollTo = () => {};
    globalThis.Node.prototype.replaceWith ??= function replaceWith(node) {
      this.before(node);
      this.remove();
    };
    dialog = globalThis.document.createElement('dialog');
    page.places.set('#sheet', [dialog]);
    globalThis.fetch = async (path, options = {}) => {
      sent.push({ path: String(path), body: options.body ? JSON.parse(options.body) : null });
      const { status = 200, data = {} } = answer(String(path)) ?? {};
      return new Response(JSON.stringify(status < 400 ? { character: { ...state.character, serverTime: Date.now() }, ...data } : data), { status });
    };
    queue = await import('../src/client/work-queue.js');
    tab = await import('../src/client/screens/professions.js');
    screen = await import('../src/client/screens/work-queue.js');
  });
  after(() => {
    state.character = kept.character;
    state.user = kept.user;
    for (const [name, value] of kept.globals) globalThis[name] = value;
  });
  beforeEach(() => {
    sent = [];
    went = [];
    answer = () => null;
    dialog.open = false;
    dialog.replaceChildren();
  });

  // A dig of `minutes`, begun `ago` hours before now; `id` for an order.
  const dig = (ago, minutes = 60, more = {}) => {
    const startedAt = Date.now() - ago * HOUR;
    return { kind: 'minerals', profession: 'mining', placeName: 'Kopalnia', minutes, startedAt, endsAt: startedAt + minutes * 60000, ...more };
  };
  const setting = (id, startedAt = null) => ({ id, kind: 'jewels', profession: 'jewelcrafting', placeName: 'Szlifiernia', minutes: 60, span: HOUR, startedAt, endsAt: startedAt && startedAt + HOUR, set: { gem: 'Rubin', gemId: 'ruby', item: 'Miecz Puszczyka', itemId: 7 } });
  // A character with the first Awatar, each with `work`, what ended (`done`)
  // and what waits.
  function character({ own = {}, avatar = {}, places = 3, next = { step: 1, places: 5, hours: 18, price: 500 }, later = { step: 2, places: 8, hours: 24, price: 500 }, points = 620 } = {}) {
    const one = (worker, { done = [], waiting = [], left = 24 * HOUR, last = null }) => ({ worker, done, waiting, left, last });
    state.character = {
      id: 1,
      name: 'Druh',
      level: 62,
      features: [],
      gold: 1000,
      systemPoints: points,
      timePoints: 500,
      timePointsGain: { since: Date.now(), minutes: 30 },
      equipment: {},
      bag: [],
      bagCapacity: 60,
      camp: { queueSize: 3 },
      space: { bag: false, queue: false, chest: false, chestSlots: 60 },
      activity: own.work ?? null,
      professions: {
        haste: 0,
        list: [
          { id: 'mining', name: 'Górnictwo', level: 12, maxLevel: 200, xp: 10, xpToNext: 100, stats: [{ name: 'Siła', bonus: 40 }] },
          { id: 'jewelcrafting', name: 'Jubilerstwo', level: 5, maxLevel: 200, xp: 10, xpToNext: 100, stats: [{ name: 'Szczęście', bonus: 40 }] },
          { id: 'cooking', name: 'Gotowanie', locked: true, unlockLevel: 70 },
        ],
        mining: { professionId: 'mining', place: { id: 'mine', name: 'Kopalnia', description: 'Ciemne chodniki.' }, minerals: [], minutes: [60, 480], spread: 0.2, goldPerHour: 10 },
        jewelcrafting: { professionId: 'jewelcrafting', place: { id: 'lapidary', name: 'Szlifiernia', description: 'Koła i szkiełka.' }, slots: [] },
        avatar: { owned: true, name: 'Awatar Systemu', activity: avatar.work ?? null, second: { owned: false, name: 'Drugi Awatar Systemu', activity: null } },
        queue: { places, hours: places === 3 ? 15 : 18, next, later, workers: [one(0, own), one(1, avatar)] },
      },
    };
  }
  const mount = (screenOf, params) => {
    const container = new globalThis.Node('main');
    globalThis.document.body.replaceChildren(container);
    const mounted = screenOf(container, { params, navigate: (hash) => went.push(hash) });
    return { root: container, mounted };
  };
  const queueOf = (worker, step, picks) => mount(screen.mountWorkQueue, { worker, step, picks });
  const byClass = (root, name) => root.find((node) => node.classList.contains(name));
  const texts = (root, name) => byClass(root, name).map((node) => node.textContent);
  const press = async (root, text) => {
    const [button] = root.find((node) => ['BUTTON', 'A'].includes(node.tagName) && node.textContent === text);
    assert.ok(button, `no „${text}”`);
    button.click();
    await settled();
  };
  const clock = (at) => new Intl.DateTimeFormat('pl-PL', { hour: '2-digit', minute: '2-digit' }).format(new Date(at));

  test('the tab tells what each one does, how long yet and what comes next, each leading to its own queue', () => {
    const work = dig(0.5);
    character({ own: { work, waiting: [setting(3, work.endsAt)], left: 23 * HOUR }, avatar: { done: [dig(3, 60, { id: 1 })], work: dig(2) } });
    const { root } = mount(tab.mountProfessions, {});
    const people = byClass(root, 'wq-person');
    assert.deepEqual(people.map((one) => one.getAttribute('href')), ['#/profesje/kolejka/postac', '#/profesje/kolejka/awatar']);
    assert.deepEqual(texts(root, 'wq-now'), ['Górnictwo', '2 gotowe']);
    assert.deepEqual(texts(root, 'wq-left'), ['jeszcze 30 min']);
    assert.deepEqual(texts(root, 'wq-next'), ['potem Oprawianie']);
    // All of them collected with one button there.
    assert.deepEqual(texts(root, 'wq-all'), ['Odbierz wszystko2 zlecenia, jedna minigra dla wszystkich']);
  });

  test('a queue shows the work under way and what waits, with the hours of each; the last place is one to add an order to', () => {
    const work = dig(0.5);
    character({ own: { work, waiting: [setting(3, work.endsAt)], left: 23 * HOUR } });
    const { root } = queueOf('postac');
    assert.equal(texts(root, 'page-title')[0], 'Kolejka postaci');
    assert.match(texts(root, 'page-subtitle')[0], /^2 zlecenia, koniec o \d+:\d\d$/);
    assert.equal(byClass(root, 'wq-run').length, 1);
    const [order, add] = byClass(root, 'wq-order');
    assert.match(order.textContent, /^2OprawianieMiecz Puszczyka: Rubinod \d+:\d\d do \d+:\d\d$/);
    assert.match(add.textContent, /^\+Dodaj zlecenieruszy o \d+:\d\d$/);
    assert.equal(add.getAttribute('href'), '#/profesje/kolejka/postac/nowe');
    // Three taken: no more to add, and the places to buy.
    character({ own: { work, waiting: [setting(3, work.endsAt), setting(4, work.endsAt + HOUR)], left: 22 * HOUR } });
    const full = queueOf('postac').root;
    assert.equal(byClass(full, 'wq-order--add').length, 0);
    assert.deepEqual(texts(full, 'space-row'), ['Dłuższa kolejka zleceń5 zleceń zamiast 3500']);
    // And the steps of a new order lead back.
    queueOf('postac', 'nowe');
    assert.deepEqual(went, ['#/profesje/kolejka/postac']);
  });

  test('„Jaka praca?” has a square for each work, the setting its own, and the locked say from which level', () => {
    character({ own: { work: dig(0.5) } });
    const { root } = queueOf('postac', 'nowe');
    assert.deepEqual(texts(root, 'wq-job'), ['Górnictwo', 'Oprawianie', 'Biżuteria', 'Gotowanieod poz. 70']);
    assert.deepEqual(byClass(root, 'wq-job').map((one) => one.getAttribute('href')), ['gornictwo', 'oprawianie', 'bizuteria', null].map((slug) => slug && `#/profesje/kolejka/postac/${slug}`));
  });

  test('under the first step of a work its rules are behind „Jak to działa?”', () => {
    character();
    assert.deepEqual(rulesOf(page, queueOf('postac', 'gornictwo').root), state.content.how.mining.map(({ name, text }) => `${name}${text}`));
  });

  test('an order goes with its mark; sent again after a lost answer it has the same one, and the answer „already there” counts as added', async () => {
    character({ avatar: { work: dig(0.5) } });
    const { root } = queueOf('awatar', 'gornictwo');
    answer = () => ({ status: 503, data: { error: { code: 'down', message: 'Chwila przerwy.' } } });
    const real = globalThis.fetch;
    globalThis.fetch = async (path, options) => {
      await real(path, options);
      throw new TypeError('lost');
    };
    await press(root, 'Dodaj do kolejki');
    globalThis.fetch = real;
    answer = () => ({ status: 409, data: { error: { code: 'already_added', message: 'To zlecenie jest już w kolejce.' } } });
    await press(root, 'Dodaj do kolejki');
    const orders = sent.filter((one) => one.path === '/api/professions/mine');
    assert.equal(orders.length, 2);
    assert.match(orders[0].body.queue, /^[0-9a-f]{24}$/);
    assert.deepEqual(orders[1].body, orders[0].body);
    assert.equal(orders[0].body.avatar, true);
    assert.deepEqual(went, ['#/profesje/kolejka/awatar']);
    // The next order like it is another one.
    answer = () => null;
    await press(queueOf('awatar', 'gornictwo').root, 'Dodaj do kolejki');
    assert.notEqual(sent.at(-1).body.queue ?? sent.findLast((one) => one.body?.queue).body.queue, orders[0].body.queue);
  });

  test('a free one begins at once, with no queue', async () => {
    character();
    const { root } = queueOf('postac', 'gornictwo');
    assert.match(root.textContent, /ruszy od razu/);
    await press(root, 'Zacznij pracę');
    const { path, body } = sent.find((one) => one.path === '/api/professions/mine');
    assert.equal(path, '/api/professions/mine');
    assert.deepEqual(Object.keys(body), ['minutes']);
  });

  // The author, 29.12.2026: „W profesjach można zrobić opcję "Powtórz
  // ostatnie" i jeśli to możliwe to będzie wykonywało dokładnie te sama
  // aktywność”.
  const LAST_DIG = { kind: 'minerals', profession: 'mining', placeName: 'Kopalnia', minutes: 480, path: '/api/professions/mine', body: { minutes: 480 } };
  const LAST_RINGS = { kind: 'jewels', profession: 'jewelcrafting', placeName: 'Szlifiernia', minutes: 0, base: { id: 'ring', name: 'Pierścień' }, rarityName: 'epicki', count: 5, path: '/api/professions/jewel', body: { baseId: 'ring', rarity: 'epic', count: 5 } };

  test('„Powtórz ostatnie” stands under each one who does nothing, says what it was, and begins just that', async () => {
    character({ own: { last: LAST_DIG }, avatar: { last: LAST_RINGS } });
    const { root } = mount(tab.mountProfessions, {});
    assert.deepEqual(texts(root, 'wq-again'), ['Powtórz ostatnieGórnictwo, 8 h'.replace('8 h', '8\u00a0h'), 'Powtórz ostatnie5 × Pierścień (epicki)']);
    const [own, avatar] = byClass(root, 'wq-again');
    assert.equal(avatar.getAttribute('aria-label'), 'Awatar. Powtórz ostatnie: Biżuteria, 5 × Pierścień (epicki)');
    own.click();
    await settled();
    avatar.click();
    await settled();
    assert.deepEqual(sent.map((one) => [one.path, one.body]), [
      ['/api/professions/mine', { minutes: 480 }],
      ['/api/professions/jewel', { baseId: 'ring', rarity: 'epic', count: 5, avatar: true }],
    ]);
  });

  test('„Powtórz ostatnie” is not under one at work, on an exploration or before its first work, but under one whose work ended', () => {
    const under = (own, avatar) => {
      character({ own, avatar });
      return byClass(mount(tab.mountProfessions, {}).root, 'wq-again').map((one) => one.getAttribute('data-worker'));
    };
    assert.deepEqual(under({ work: dig(0.5), last: LAST_DIG }, {}), []);
    assert.deepEqual(under({ work: { kind: 'hunt', areaName: 'Skraj', minutes: 60, startedAt: Date.now(), endsAt: Date.now() + HOUR }, last: LAST_DIG }, { work: dig(2), last: LAST_DIG }), ['1']);
  });

  test('in a queue „Powtórz ostatnie” goes behind what waits, and what is missing is said', async () => {
    const work = dig(0.5);
    character({ avatar: { work, last: LAST_RINGS } });
    const { root } = queueOf('awatar');
    const [row] = byClass(root, 'wq-more--again');
    assert.equal(row.textContent, 'Powtórz ostatnieBiżuteria: 5 × Pierścień (epicki)');
    row.click();
    await settled();
    const [order] = sent;
    assert.equal(order.path, '/api/professions/jewel');
    assert.match(order.body.queue, /^[0-9a-f]{24}$/);
    assert.deepEqual({ ...order.body, queue: null }, { baseId: 'ring', rarity: 'epic', count: 5, avatar: true, queue: null });
    // Refused, it stays to be tried again.
    answer = () => ({ status: 409, data: { error: { code: 'no_minerals', message: 'Brakuje: Ametyst (potrzeba 5).' } } });
    const again = byClass(queueOf('awatar').root, 'wq-more--again')[0];
    again.click();
    await settled();
    assert.equal(again.disabled, false);
    // A full queue takes nothing more.
    character({ avatar: { work, waiting: [setting(3), setting(4)], last: LAST_RINGS } });
    assert.equal(byClass(queueOf('awatar').root, 'wq-more--again').length, 0);
  });

  test('an order waiting opens with what it is, and leaves the queue; all of them only after a question', async () => {
    const work = dig(0.5);
    character({ avatar: { work, waiting: [setting(3, work.endsAt), setting(4, work.endsAt + HOUR)], left: 22 * HOUR } });
    const { root } = queueOf('awatar');
    byClass(root, 'wq-order')[0].click();
    await settled();
    assert.equal(dialog.open, true);
    assert.match(dialog.textContent, /Oprawianie.*Miecz Puszczyka: Rubin.*wszystko wróci do postaci/);
    await press(dialog, 'Usuń z kolejki');
    assert.deepEqual(sent.find((one) => one.path.endsWith('/remove')).body, { id: 3 });
    byClass(root, 'wq-order')[0].click();
    await settled();
    sent = [];
    await press(dialog, 'Usuń wszystkie czekające (2)');
    assert.equal(sent.length, 0);
    assert.match(dialog.textContent, /Usunąć wszystkie czekające zlecenia\?/);
    await press(dialog, 'Usuń');
    assert.deepEqual(sent.find((one) => one.path.endsWith('/remove')).body, { all: true, avatar: true });
  });

  test('a queue that stands says so and goes on with „Wznów”', async () => {
    character({ own: { waiting: [setting(3)] } });
    const { root } = queueOf('postac');
    assert.equal(texts(root, 'page-subtitle')[0], 'kolejka stoi');
    assert.match(byClass(root, 'wq-order')[0].textContent, /potrwa 1 h$/);
    await press(root, 'Wznów');
    assert.deepEqual(sent.map((one) => [one.path, one.body]).at(0), ['/api/professions/queue/resume', {}]);
    // On an exploration it waits, with no button to go on.
    character({ own: { work: { kind: 'hunt', areaName: 'Skraj', startedAt: Date.now(), endsAt: Date.now() + HOUR }, waiting: [setting(3)] } });
    const away = queueOf('postac').root;
    assert.match(away.textContent, /Zlecenia dodasz tu, gdy skończy\./);
    assert.equal(away.find((node) => node.tagName === 'BUTTON' && node.textContent === 'Wznów').length, 0);
  });

  test('more places are sold in the Sklep Systemu: the way there says the next step, and is gone with the last', () => {
    character({ own: { work: dig(0.5) } });
    const [row] = byClass(queueOf('postac').root, 'space-row');
    assert.deepEqual([row.getAttribute('href'), row.getAttribute('data-guide')], ['#/sklep/rozszerzenia/places', 'queue-places']);
    assert.equal(byClass(queueOf('postac').root, 'wq-more').length, 0);
    character({ own: { work: dig(0.5) }, places: 5, next: { step: 2, places: 8, hours: 24, price: 500 }, later: null, points: 120 });
    assert.deepEqual(texts(queueOf('postac').root, 'space-row'), ['Dłuższa kolejka zleceń8 zleceń zamiast 5500']);
    character({ own: { work: dig(0.5) }, places: 8, next: null, later: null });
    assert.equal(byClass(queueOf('postac').root, 'space-row').length, 0);
  });

  test('the bought places are given back from the queue, while they can be', async () => {
    character({ own: { work: dig(0.5) }, places: 5 });
    assert.doesNotMatch(queueOf('postac').root.textContent, /Oddaj kupione miejsca/);
    state.character.professions.queue.returns = { points: 500, places: 3, hours: 15, endsAt: Date.now() + 40 * 86400000 };
    const { root } = queueOf('postac');
    const [row] = byClass(root, 'wq-more').filter((one) => /Oddaj kupione miejsca/.test(one.textContent));
    assert.match(row.textContent, /500 Punktów Systemu z powrotem\. Do \d+ \p{L}+\./u);
    row.click();
    await settled();
    assert.match(dialog.textContent, /z powrotem 500 Punktów Systemu\. Każda Twoja kolejka pomieści znowu 3 zlecenia, ustawione na 15 h/);
    await press(dialog, 'Oddaj za 500 Punktów Systemu');
    assert.ok(sent.some((one) => one.path.endsWith('/places/return')));
    state.character.professions.queue.returns.endsAt = Date.now() - 1000;
    assert.doesNotMatch(queueOf('postac').root.textContent, /Oddaj kupione miejsca/);
  });

  test('everything that ended is collected at once: one report opens, of more their sum', async () => {
    const report = (id) => ({ id, kind: 'minerals', profession: { id: 'mining', name: 'Górnictwo', levelBefore: 12, levelAfter: 13 }, minerals: [{ id: 'quartz', name: 'Kwarc', count: 4 }], gold: 50, summary: { xp: 30, levelBefore: 62, levelAfter: 62, timePoints: 0 }, cards: [] });
    character({ own: { work: dig(2) } });
    answer = (path) => (path.endsWith('/collect') ? { data: { reports: [report(5)] } } : { status: 409, data: { error: { code: 'none', message: 'Bez minigry.' } } });
    await queue.collectAll((hash) => went.push(hash));
    assert.deepEqual(went, ['#/raport/5']);
    went = [];
    answer = (path) => (path.endsWith('/collect') ? { data: { reports: [report(5), report(6)] } } : { status: 409, data: { error: { code: 'none', message: 'Bez minigry.' } } });
    await queue.collectAll((hash) => went.push(hash));
    assert.deepEqual(went, ['#/profesje/kolejka/odebrane']);
    const { root } = queueOf('odebrane');
    assert.deepEqual(texts(root, 'wq-title'), ['2 zlecenia gotowe']);
    assert.deepEqual(texts(root, 'wq-find'), ['×8']);
    assert.match(texts(root, 'wq-sum')[0], /Złoto\+100XP postaci\+60Górnictwopoziom 13/);
    // Collected already on another device: said so, and nothing opens.
    went = [];
    answer = (path) => (path.endsWith('/collect') ? { data: { reports: [] } } : { status: 409, data: { error: { code: 'none', message: 'Bez minigry.' } } });
    await queue.collectAll((hash) => went.push(hash));
    assert.deepEqual(went, []);
    assert.equal(page.toastBox.textContent, 'Te raporty zostały już odebrane.');
  });

  test('the page asks for the character once as the next order begins, and not at all with nothing behind', async () => {
    const work = dig(2);
    character({ own: { work, waiting: [setting(3, work.endsAt)] } });
    queue.watchWorkQueues();
    queue.watchWorkQueues();
    await settled();
    assert.deepEqual(sent.map((one) => one.path), ['/api/character']);
    character({ own: { work: dig(3) } });
    sent = [];
    queue.watchWorkQueues();
    await settled();
    assert.deepEqual(sent, []);
  });

  // What a potion takes of what the character has (the author, 22.12.2026:
  // „powinno ile czego się ma i też wcześniej pokazywało ile czego się
  // zużyje”).
  const brewing = (nettle) => ({
    professionId: 'alchemy',
    place: { id: 'laboratory', name: 'Pracownia', description: 'Kociołek.' },
    potionMinutes: 5,
    bonusChance: 0.05,
    cap: 144,
    recipes: [
      {
        id: 'healing',
        name: 'Mikstura leczenia',
        description: 'Leczy.',
        level: 1,
        count: 12,
        most: 24,
        herbs: [{ id: 'yarrow', name: 'Krwawnik', need: 2, have: 84 }],
        ingredients: [{ id: 'carp', name: 'Karp', need: 1, have: 24, group: 'fish' }],
      },
      { id: 'speed', name: 'Mikstura szybkości', description: 'Przyspiesza.', level: 5, count: 0, most: 0, herbs: [{ id: 'nettle', name: 'Pokrzywa', need: 3, have: nettle }], ingredients: [{ id: 'scraps', name: 'Ścinki', need: 2, have: 0, group: 'part' }] },
      { id: 'mana', level: 9, hidden: true, hint: 'Ukryte przez System do 9. poziomu Alchemii.' },
    ],
  });
  const alchemist = () => {
    character();
    const { professions } = state.character;
    professions.list.push({ id: 'alchemy', name: 'Alchemia', level: 6, maxLevel: 200, xp: 10, xpToNext: 100, stats: [{ name: 'Intelekt', bonus: 40 }] });
    professions.brewing = brewing(1);
  };

  test('each recipe says how many of it one has, and what one takes of what is there, with what is short marked', async () => {
    alchemist();
    const { root } = queueOf('postac', 'alchemia');
    const rows = root.find((node) => node.getAttribute('data-recipe') !== null);
    assert.deepEqual(rows.map((row) => row.getAttribute('data-recipe')), ['speed', 'healing']);
    assert.match(rows[1].textContent, /^Mikstura leczeniapoz\. 1Masz 12 · starczy na 242 z 841 z 24$/);
    assert.match(rows[0].textContent, /Masz 0 · brak składników3 z 12 z 0$/);
    assert.deepEqual(byClass(rows[1], 'wq-chip--short').length, 0);
    assert.deepEqual(byClass(rows[0], 'wq-chip--short').map((chip) => chip.getAttribute('aria-label')), ['Pokrzywa: masz 1, potrzeba 3', 'Ścinki: masz 0, potrzeba 2']);
    // The level of the profession under them, and the hidden ones' levels
    // after a tap.
    assert.match(root.textContent, /Poziom 6 z 200.*Do następnego poziomu: 1 h 30 min warzenia\./);
    byClass(root, 'wq-recipe--hidden')[0].click();
    await settled();
    assert.match(dialog.textContent, /Ukryte przez System do 9\. poziomu Alchemii\./);
  });

  test('the form tells what the order uses of what is there, and follows the slider', () => {
    alchemist();
    const { root } = queueOf('postac', 'alchemia', 'healing');
    const used = () => texts(root, 'wq-good-cell');
    assert.deepEqual(used(), ['Krwawnik12 z 84po 2 na sztukę', 'Karp6 z 24po 1 na sztukę']);
    assert.match(root.textContent, /Masz 12 · poz\. 1/);
    const [, more] = byClass(root, 'duration-step');
    more.click();
    assert.deepEqual(used(), ['Krwawnik14 z 84po 2 na sztukę', 'Karp7 z 24po 1 na sztukę']);
    assert.match(root.textContent, /Potrwa 35 minpo 5 min na sztukę/);
  });

  // A player, and the author on 28.12.2026: „żeby pokazywało jeśli wbije się kolejny poziom
  // albo ile kolejnego poziomu Profesji procent wleci”.
  test('the form tells what the order brings its profession: how much of the next level, or the level it reaches', () => {
    const rowOf = (root) => texts(root, 'wq-row').find((text) => /^Alchemia/.test(text));
    const seven = (root) => {
      byClass(root, 'duration-step')[1].click();
      return rowOf(root);
    };
    alchemist();
    assert.equal(seven(queueOf('postac', 'alchemia', 'healing').root), 'Alchemiateraz 6. poziom i 10%+35% poziomu');
    // The week's share and a side Intelekt's, as the server gives them.
    state.character.professions.xpShare = 1.2;
    assert.equal(seven(queueOf('postac', 'alchemia', 'healing').root), 'Alchemiateraz 6. poziom i 10%+42% poziomu');
    state.character.professions.xpShare = 1;
    // What waits in the queue comes first.
    const potions = (minutes) => ({ id: 9, kind: 'potions', profession: 'alchemy', minutes, span: minutes * 60000, startedAt: null, endsAt: null });
    state.character.professions.queue.workers[0].waiting = [potions(60), setting(4)];
    assert.equal(seven(queueOf('postac', 'alchemia', 'healing').root), 'Alchemiapo kolejce 6. poziom i 70%wejdzie na 7. poziom');
    // More levels at once, and nothing of it at the top.
    const top = state.character.professions.list.find((one) => one.id === 'alchemy');
    top.xpToNext = 120;
    state.character.professions.queue.workers[0].waiting = [potions(400)];
    assert.deepEqual(queue.professionGain('alchemy', 480), { name: 'Alchemia', queued: true, before: { level: 8, part: 150 / 160 }, after: { level: 11, part: 90 / 220 }, part: 3 });
    Object.assign(top, { level: 200, xp: 0, xpToNext: 0 });
    assert.equal(rowOf(queueOf('postac', 'alchemia', 'healing').root), undefined);
  });

  test('a scroll counts what the Skrzynia Konta holds too, as soon as it is told', async () => {
    character();
    const { professions } = state.character;
    professions.list.push({ id: 'crafting', name: 'Rzemiosło', level: 30, maxLevel: 200, xp: 10, xpToNext: 100, stats: [{ name: 'Siła', bonus: 40 }] });
    professions.workshop = { professionId: 'crafting', place: { id: 'workbench', name: 'Warsztat', description: 'Stół.' }, slots: [], scroll: { id: 'ward-scroll', name: 'Zwój ochronny', description: 'Chroni.', owned: 3, level: 20, part: { id: 'crystals', name: 'Okruchy kryształu' }, parts: 2, minutes: 30 } };
    state.character.crafting = { parts: [{ id: 'crystals', name: 'Okruchy kryształu', count: 4 }] };
    const { content, user } = state;
    state.content = { ...content, chestLevel: 20 };
    state.user = { ...user, id: 5 };
    answer = (path) => (path.startsWith('/api/chest/stock') ? { data: { stock: { part: { crystals: 6 }, scroll: { 'ward-scroll': 2 } } } } : null);
    const { root } = queueOf('postac', 'rzemioslo', 'zwoj');
    assert.deepEqual(texts(root, 'wq-good-cell'), ['Okruchy kryształu2 z 4po 2 na sztukę']);
    await settled();
    assert.deepEqual(sent.map((one) => one.path), ['/api/chest/stock?kinds=part,scroll']);
    assert.deepEqual(texts(root, 'wq-good-cell'), ['Okruchy kryształu2 z 10po 2 na sztukęw Skrzyni Konta: 6']);
    assert.match(root.textContent, /Masz 5, w tym 2 ze Skrzyni Konta/);
    state.content = content;
    state.user = user;
  });

  // A player, 25.12.2026: „jak np zioła się zbiera to pokazuje tylko stan na
  // postaci a od zmiany większość trzyma się w skrzyni konta”.
  test('the herbs to gather tell how many of each there are, the Skrzynia Konta’s among them, and so does the step after', async () => {
    character();
    const { professions } = state.character;
    professions.list.push({ id: 'herbalism', name: 'Zielarstwo', level: 6, maxLevel: 200, xp: 10, xpToNext: 100, stats: [{ name: 'Mądrość', bonus: 40 }] });
    const herb = (id, name, count) => ({ id, name, level: 1, count, perHour: 20 });
    professions.gathering = { professionId: 'herbalism', place: { id: 'grove', name: 'Zagajnik', description: 'Las.' }, herbs: [herb('mint', 'Mięta', 4), herb('nettle', 'Pokrzywa', 7)], slots: 2, slotLevels: [], minutes: [30, 60], spread: 0.2 };
    const { content, user } = state;
    state.content = { ...content, chestLevel: 20 };
    state.user = { ...user, id: 6 };
    answer = (path) => (path.startsWith('/api/chest/stock') ? { data: { stock: { herb: { mint: 250 } } } } : null);
    const { root } = queueOf('postac', 'zielarstwo');
    assert.deepEqual(texts(root, 'wq-pick'), ['Pokrzywamasz 7', 'Miętamasz 4']);
    await settled();
    assert.deepEqual(sent.map((one) => one.path), ['/api/chest/stock?kinds=herb']);
    assert.deepEqual(texts(root, 'wq-pick'), ['Pokrzywamasz 7', 'Miętamasz 254w Skrzyni Konta: 250']);
    const next = queueOf('postac', 'zielarstwo', 'czas').root;
    assert.deepEqual(texts(next, 'wq-good-cell'), ['Mięta16–24masz 254w Skrzyni Konta: 250']);
    state.content = content;
    state.user = user;
  });

  test('a form with too little says how much is there and needed, and leads to where each comes from', () => {
    alchemist();
    const { root } = queueOf('postac', 'alchemia', 'speed');
    assert.deepEqual(texts(root, 'wq-good-cell--short'), ['Pokrzywamasz 1, potrzeba 3', 'Ścinkimasz 0, potrzeba 2']);
    assert.deepEqual(
      root.find((node) => node.tagName === 'A' && node.classList.contains('button--world')).map((node) => [node.textContent, node.getAttribute('href')]),
      [
        ['Do Zielarstwa', '#/profesje/zielarstwo'],
        ['Do Stołu rozbiórki', '#/oboz/craft-table'],
      ],
    );
    assert.equal(root.find((node) => node.tagName === 'BUTTON' && node.textContent === 'Zacznij pracę').length, 0);
  });

  test("a profession's own screen gives a busy one the work as an order, and with no place left says so", async () => {
    const work = dig(0.5);
    character({ own: { work }, avatar: { work: dig(0.2) } });
    const { root } = mount(tab.mountProfessions, { profession: 'gornictwo' });
    assert.match(texts(root, 'worker-picker')[0], /pracuje\. To zlecenie ruszy o \d+:\d\d, po Górnictwie\./);
    // Two digs of 60 min under way: 10 of 100, then 21,7 of 108,3 at the 13th level.
    assert.match(root.textContent, /Górnictwo: \+55% poziomu\./);
    await press(root, 'Dodaj do kolejki');
    assert.match(sent.find((one) => one.body).body.queue, /^[0-9a-f]{24}$/);
    const waiting = [setting(3, work.endsAt), setting(4, work.endsAt + HOUR)];
    character({ own: { work, waiting }, avatar: { work: dig(0.2), waiting } });
    const locked = mount(tab.mountProfessions, { profession: 'gornictwo' }).root;
    assert.match(texts(locked, 'work-locked')[0], /^Zablokowane, bo wszyscy są zajęci, a w kolejce nie ma miejsca:/);
    // What comes after the work under way, leading to the queue.
    assert.match(texts(locked, 'wq-more--next')[0], new RegExp(`^Potem Oprawianie, o ${clock(work.endsAt)}Kolejka postaci: 3 zlecenia, koniec o`));
  });
});
