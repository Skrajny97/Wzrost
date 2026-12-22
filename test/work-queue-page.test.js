// The queue of orders in the Profesje on the page (src/client/work-queue.js,
// src/client/screens/work-queue.js; DECISIONS.md, „Kolejka zleceń w
// Profesjach”; the look 3197), on just enough of a page
// (helpers/narrator-page.js): who works on the tab, a worker's queue with
// the work under way and the orders waiting, an order added once however
// often it is sent, removed and all removed, a queue that stands, the
// places, and everything that ended collected at once with one mini-game.

import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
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
    globalThis.window.scrollTo = () => {};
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
  function character({ own = {}, avatar = {}, places = 3, next = { step: 1, places: 5, price: 500 }, later = { step: 2, places: 8, price: 500 }, points = 620 } = {}) {
    const one = (worker, { done = [], waiting = [], left = 24 * HOUR }) => ({ worker, done, waiting, left });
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
        queue: { places, hours: 24, next, later, workers: [one(0, own), one(1, avatar)] },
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
  const clock = (at) => new Intl.DateTimeFormat('pl-PL', { hour: '2-digit', minute: '2-digit' }).format(new Date(at)).replace(/^0/, '');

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
    assert.match(texts(full, 'wq-more').join(), /Więcej miejsc5 zleceń zamiast 3 za 500 Punktów Systemu/);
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

  test('more places are bought by their step, only with the points for them', async () => {
    character({ own: { work: dig(0.5) } });
    const { root } = queueOf('postac');
    byClass(root, 'wq-more').at(-1).click();
    await settled();
    assert.match(dialog.textContent, /5 zleceń zamiast 3, na zawsze.*620 Punktów Systemu.*do 8 zleceń, za kolejne 500/);
    await press(dialog, 'Kup za 500 Punktów Systemu');
    assert.deepEqual(sent.find((one) => one.path.endsWith('/places')).body, { step: 1 });
    character({ own: { work: dig(0.5) }, places: 5, next: { step: 2, places: 8, price: 500 }, later: null, points: 120 });
    byClass(queueOf('postac').root, 'wq-more').at(-1).click();
    await settled();
    assert.match(dialog.textContent, /Brakuje jeszcze 380 Punktów Systemu\./);
    assert.doesNotMatch(dialog.textContent, /za kolejne/);
    const [buy] = dialog.find((node) => node.tagName === 'BUTTON' && node.textContent.startsWith('Kup za'));
    assert.notEqual(buy.getAttribute('disabled'), null);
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

  test("a profession's own screen gives a busy one the work as an order, and with no place left says so", async () => {
    const work = dig(0.5);
    character({ own: { work }, avatar: { work: dig(0.2) } });
    const { root } = mount(tab.mountProfessions, { profession: 'gornictwo' });
    assert.match(texts(root, 'worker-picker')[0], /pracuje\. To zlecenie ruszy o \d+:\d\d, po Górnictwie\./);
    await press(root, 'Dodaj do kolejki');
    assert.match(sent[0].body.queue, /^[0-9a-f]{24}$/);
    const waiting = [setting(3, work.endsAt), setting(4, work.endsAt + HOUR)];
    character({ own: { work, waiting }, avatar: { work: dig(0.2), waiting } });
    const locked = mount(tab.mountProfessions, { profession: 'gornictwo' }).root;
    assert.match(texts(locked, 'work-locked')[0], /^Zablokowane, bo wszyscy są zajęci, a w kolejce nie ma miejsca:/);
    // What comes after the work under way, leading to the queue.
    assert.match(texts(locked, 'wq-more--next')[0], new RegExp(`^Potem Oprawianie, o ${clock(work.endsAt)}Kolejka postaci: 3 zlecenia, koniec o`));
  });
});
