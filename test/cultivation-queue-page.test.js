// A Kultywacja among the orders of the queues on the page (DECISIONS.md,
// „Kultywacja w kolejce zleceń (29.12.2026)”; src/client/cultivation.js,
// work-queue.js, screens/work-queue.js), on just enough of a page
// (helpers/narrator-page.js): „Dodaj do kolejki” on its own card for one at a
// work or meditating already, who else cannot and why, what it gives after
// the ones before it, its report with all else that is ready; its square, its
// time and its line in the queue's window; the dots; and a character without
// the Profesje.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';

import { cultivationMinutes, cultivationPlan, cultivationProgress } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const animations = JSON.parse(readFileSync(new URL('../data/animations.json', import.meta.url), 'utf8'));
const HOUR = 3600000;
const levels = { level: 104, xp: 0, classLevel: 124 };
const lengths = cultivationMinutes(content);
const planOf = (character = levels, own = { level: 0, xp: 0 }) => cultivationPlan(character, own, lengths, content);
const base = { level: 0, xp: 0, xpToNext: 240, maxLevel: 200, bonus: 0, perLevel: 0.01, firstMinutes: 240, lastMinutes: 3980, avatarShare: 1 };

describe('a Kultywacja in the queues on the page', () => {
  let state;
  let card;
  let screen;
  let tab;
  let modes;
  let kept;
  let stored;
  let sent;
  let answer;
  let went;
  let dialog;
  before(async () => {
    await page.ready;
    ({ state } = page);
    const names = ['location', 'fetch', 'localStorage', 'ResizeObserver', 'HTMLElement'];
    kept = { content: state.content, character: state.character, user: state.user, globals: names.map((name) => [name, globalThis[name]]) };
    state.user = { testMode: false };
    state.content = { ...state.content, unlocks: [{ id: 'cultivation', name: 'Kultywacja', level: 20 }], animations };
    stored = new Map([['insight.motion', 'off']]);
    globalThis.localStorage = { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, String(value)), removeItem: (key) => stored.delete(key) };
    globalThis.location = { hash: '#/kultywacja', replace: (hash) => went.push(hash) };
    globalThis.ResizeObserver = class {
      observe() {}
      disconnect() {}
    };
    globalThis.HTMLElement ??= globalThis.Node;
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
    card = await import('../src/client/cultivation.js');
    screen = await import('../src/client/screens/work-queue.js');
    tab = await import('../src/client/screens/professions.js');
    modes = await import('../src/client/combat-modes.js');
  });
  after(() => {
    Object.assign(state, { content: kept.content, character: kept.character, user: kept.user });
    for (const [name, value] of kept.globals) globalThis[name] = value;
  });
  beforeEach(() => {
    sent = [];
    went = [];
    answer = () => null;
    for (const key of ['wzrost.cultivation-choice', 'wzrost.cultivation-worker']) stored.delete(key);
    dialog.open = false;
    dialog.replaceChildren();
  });

  // A work begun `ago` hours before now, or an order (`id`) that waits.
  const work = (kind, minutes, ago, more = {}) => {
    const startedAt = Date.now() - ago * HOUR;
    return { kind, ...(kind === 'minerals' && { profession: 'mining' }), placeName: kind === 'cultivation' ? 'Kultywacja' : 'Kopalnia', minutes, startedAt, endsAt: startedAt + minutes * 60000, ...more };
  };
  const waiting = (id, kind, minutes, startedAt) => work(kind, minutes, 0, { id, span: minutes * 60000, startedAt, endsAt: startedAt && startedAt + minutes * 60000 });
  // The character with two Awatary, each with `work`, what ended (`done`) and
  // what waits; `view`, what the server tells of its Kultywacja.
  function character({ own = {}, avatar = {}, second = {}, view = {}, places = 3, haste = 0, professions = true, ...more } = {}) {
    const one = (worker, { done = [], waiting: orders = [], left = 14 * HOUR }) => ({ worker, done, waiting: orders, left });
    state.character = {
      id: 1,
      ...levels,
      features: ['cultivation', 'professions'],
      gold: 1000,
      systemPoints: 0,
      timePoints: 500,
      timePointsGain: { since: Date.now(), minutes: 30 },
      equipment: {},
      bag: [],
      camp: { queueSize: 3 },
      space: { bag: false, queue: false, chest: false, chestSlots: 60 },
      activity: own.work ?? null,
      cultivation: { ...base, plan: planOf(), avatarPlan: planOf(), ...view },
      professions: professions
        ? {
            haste,
            list: [{ id: 'mining', name: 'Górnictwo', level: 12, maxLevel: 200, xp: 10, xpToNext: 100, stats: [{ name: 'Siła', bonus: 40 }] }],
            mining: { professionId: 'mining', place: { id: 'mine', name: 'Kopalnia', description: 'Ciemne chodniki.' }, minerals: [], minutes: [60, 480], spread: 0.2, goldPerHour: 10 },
            avatar: { owned: true, name: 'Awatar Systemu', activity: avatar.work ?? null, second: { owned: true, name: 'Drugi Awatar Systemu', activity: second.work ?? null } },
            queue: { places, hours: 15, next: null, later: null, workers: [one(0, own), one(1, avatar), one(2, second)] },
          }
        : null,
      ...more,
    };
  }
  const mount = (screenOf, params = {}) => {
    const container = new globalThis.Node('main');
    globalThis.document.body.replaceChildren(container);
    const mounted = screenOf(container, { params, navigate: (hash) => went.push(hash) });
    return { root: container, mounted };
  };
  const show = () => mount(card.mountCultivation).root;
  const queueOf = (worker, step, picks) => mount(screen.mountWorkQueue, { worker, step, picks }).root;
  const byClass = (root, name) => root.find((node) => node.classList.contains(name));
  const texts = (root, name) => byClass(root, name).map((node) => node.textContent);
  const options = (root) => byClass(root, 'segmented-option').map((button) => [button.textContent, button.getAttribute('disabled') === null, button.getAttribute('aria-pressed') === 'true']);
  const notes = (root) => texts(byClass(root, 'worker-picker')[0], 'muted');
  const buttonOf = (root, text) => root.find((node) => ['BUTTON', 'A'].includes(node.tagName) && node.textContent === text)[0];
  const press = async (root, text) => {
    assert.ok(buttonOf(root, text), `no „${text}” in: ${root.textContent}`);
    buttonOf(root, text).click();
    await settled();
  };
  const clock = (at) => new Intl.DateTimeFormat('pl-PL', { hour: '2-digit', minute: '2-digit' }).format(new Date(at));

  test('with everyone at a work it goes behind the one that ends the soonest, and the order has a mark', async () => {
    const digs = { own: { work: work('minerals', 240, 0.5) }, avatar: { work: work('minerals', 60, 0.5) }, second: { work: work('minerals', 120, 0.5) } };
    character(digs);
    const root = show();
    assert.deepEqual(options(root), [['Postać', true, false], ['Awatar', true, true], ['Drugi Awatar', true, false]]);
    assert.equal(notes(root)[0], `Awatar pracuje. To zlecenie ruszy o ${clock(digs.avatar.work.endsAt)}, po Górnictwie.`);
    await press(root, 'Dodaj do kolejki');
    const { path, body } = sent[0];
    assert.equal(path, '/api/cultivation');
    assert.match(body.queue, /^[0-9a-f]{24}$/);
    assert.deepEqual({ ...body, queue: null }, { minutes: 480, avatar: true, queue: null });
    assert.equal(page.toastBox.textContent, 'Zlecenie czeka w kolejce.');
    // The character chosen: behind its own work.
    const again = show();
    byClass(again, 'segmented-option')[0].click();
    assert.deepEqual(notes(again), [`Postać pracuje. To zlecenie ruszy o ${clock(digs.own.work.endsAt)}, po Górnictwie.`]);
    // One of them free: it first, at once.
    character({ ...digs, second: {} });
    const free = show();
    assert.deepEqual(options(free).map(([, , on]) => on), [false, false, true]);
    sent = [];
    await press(free, 'Medytuj · 8 h');
    assert.deepEqual(sent[0], { path: '/api/cultivation', body: { minutes: 480, avatar: 2 } });
  });

  test('while one meditates the next one may be added under it, by the same one alone, with what comes after it in the queue', async () => {
    const own = { work: work('cultivation', 480, 1), waiting: [] };
    const running = { xp: 1000, level: 104, capped: false, cultivationXp: 480, cultivationLevel: 1 };
    const from = { level: 105, cultivationLevel: 1 };
    character({ own, view: { plan: { ...planOf({ ...levels, level: 105 }, { level: 1, xp: 240 }), from }, avatarPlan: undefined, running } });
    const root = show();
    // The meditation on top, with one scene on the whole screen.
    assert.equal(byClass(root, 'countdown').length, 1);
    assert.equal(byClass(root, 'scene-stage').length, 1);
    assert.deepEqual(options(root), [['Postać', true, true], ['Awatar', false, false], ['Drugi Awatar', false, false]]);
    assert.deepEqual(notes(root), [
      `Postać medytuje. To zlecenie ruszy o ${clock(own.work.endsAt)}, po Kultywacji.`,
      'Postać ma już Kultywację. Dopóki jej nie skończy, nikt inny nie może medytować.',
    ]);
    // It counts on from the level the one before it leaves.
    const grown = cultivationProgress({ level: 1, xp: 240 }, 480, content).level;
    assert.ok(grown > 1);
    assert.equal(texts(root, 'cultivation-gain--level')[0], `Kultywacja: +480 XP · poziom 1 → ${grown}`);
    // What still misses to the class is told only while nothing changes it.
    assert.doesNotMatch(root.textContent, /Do poziomu klasy/);
    await press(root, 'Dodaj do kolejki');
    assert.equal(sent[0].body.avatar, undefined);
    assert.ok(sent[0].body.queue);
    // An order behind it, with the way to the queue; and with no place left no more to add.
    const orders = [waiting(3, 'minerals', 60, own.work.endsAt), waiting(4, 'cultivation', 60, own.work.endsAt + HOUR)];
    character({ own: { ...own, waiting: orders }, view: { plan: { ...planOf(), from }, avatarPlan: undefined, running } });
    const full = show();
    assert.match(texts(full, 'wq-more--next')[0], new RegExp(`^Potem Górnictwo, o ${clock(own.work.endsAt)}Kolejka postaci: 3 zlecenia, koniec o `));
    assert.equal(byClass(full, 'cultivation-picker').length, 0);
    // „Przerwij” tells what becomes of the queue.
    await press(full, 'Przerwij Kultywację');
    assert.match(dialog.textContent, /Przerwać Kultywację\?.*Twoja postać przestanie medytować od razu, bez doświadczenia\. Kolejka postaci stanie i poczeka, aż ją wznowisz\./);
    await press(dialog, 'Przerwij');
    assert.deepEqual(sent.at(-1), { path: '/api/hunts/cancel', body: {} });
  });

  test('the slider ends where the hours of the queue do, for the one chosen, and says so', async () => {
    const busy = { own: { work: work('minerals', 120, 0.5), left: 5 * HOUR }, avatar: { work: work('minerals', 60, 0.5), left: 14 * HOUR }, second: { work: work('minerals', 480, 0.5), left: 5 * 60000 } };
    character({ ...busy, haste: 0.1 });
    const root = show();
    const shown = () => [texts(root, 'duration-value')[0], !byClass(root, 'small')[0].hidden];
    // The first Awatar ends the soonest and has room for eight hours; the second for none.
    assert.deepEqual(options(root), [['Postać', true, false], ['Awatar', true, true], ['Drugi Awatar', false, false]]);
    assert.deepEqual(shown(), ['8 h', false]);
    byClass(root, 'segmented-option')[0].click();
    // Five hours are five hours: the Mechanika shortens no Kultywacja.
    assert.deepEqual(shown(), ['5 h', true]);
    assert.equal(byClass(root, 'small')[0].textContent, 'Cała kolejka może trwać najwyżej 15 h.');
    await press(root, 'Dodaj do kolejki');
    assert.equal(sent[0].body.minutes, 300);
    // One that begins at once has all of them.
    character();
    assert.equal(texts(show(), 'duration-value')[0], '5 h');
    byClass(globalThis.document.body, 'duration-step')[1].click();
    assert.equal(texts(globalThis.document.body, 'duration-value')[0], '5 h 10 min');
  });

  test('an earlier one that is enough to catch the class up leaves only its own level to the next', () => {
    const near = { level: 123, xp: 0, classLevel: 124 };
    const after = { ...planOf({ ...near, level: 124 }, { level: 1, xp: 240 }), from: { level: 124, cultivationLevel: 1 } };
    character({ ...near, own: { work: work('cultivation', 480, 1) }, view: { plan: after, avatarPlan: undefined, running: { xp: 10, level: 124, capped: true, cultivationXp: 480, cultivationLevel: 1 } } });
    const root = show();
    assert.equal(texts(root, 'cultivation-gain')[0], 'XP postaci: +0, bo wcześniejsza Kultywacja wystarczy, żeby dogonić klasę');
    assert.equal(texts(root, 'cultivation-note')[0], 'Twoja postać dogoni klasę już po wcześniejszej Kultywacji. Ta rozwinie tylko poziom Kultywacji.');
    // With the class caught up already it is said as before.
    character({ ...near, level: 124, view: { plan: planOf({ ...near, level: 124 }), avatarPlan: undefined } });
    assert.equal(texts(show(), 'cultivation-gain')[0], 'XP postaci: +0, bo postać dogoniła klasę');
  });

  test('somebody has it in a full queue: the card says who, and leads there; on an exploration nothing goes behind it', () => {
    const dig = work('minerals', 60, 0.5);
    character({ avatar: { work: dig, waiting: [waiting(3, 'cultivation', 60, dig.endsAt), waiting(4, 'minerals', 60, dig.endsAt + HOUR)] }, view: { plan: undefined } });
    const root = show();
    assert.deepEqual(texts(root, 'system-text'), ['Awatar Systemu ma już Kultywację. Dopóki jej nie skończy, nikt inny nie może medytować.', 'Kolejka Awatara jest pełna.']);
    assert.equal(buttonOf(root, 'Do kolejki').getAttribute('href'), '#/profesje/kolejka/awatar');
    // The character away and both Awatary with full queues, and nobody has one.
    const full = { work: dig, waiting: [waiting(5, 'minerals', 60, dig.endsAt), waiting(6, 'minerals', 60, dig.endsAt + HOUR)] };
    character({ own: { work: { kind: 'hunt', areaName: 'Skraj', startedAt: Date.now(), endsAt: Date.now() + HOUR } }, avatar: full, second: full, view: { plan: undefined } });
    const lines = texts(show(), 'system-text');
    assert.deepEqual(lines, [
      'Postać jest na wyprawie, a oba Awatary są zajęte. Kultywację zaczniesz, gdy któreś z nich będzie wolne.',
      'Awatar kopie w Kopalni.',
      'Drugi Awatar kopie w Kopalni.',
      'Kolejka Awatara jest pełna.',
      'Kolejka Drugiego Awatara jest pełna.',
    ]);
    // With a place for it an Awatar takes it, and the character away says why it does not.
    character({ own: { work: { kind: 'hunt', areaName: 'Skraj', startedAt: Date.now(), endsAt: Date.now() + HOUR } }, avatar: { work: dig }, second: full, view: { plan: undefined } });
    const taken = show();
    assert.deepEqual(options(taken), [['Postać', false, false], ['Awatar', true, true], ['Drugi Awatar', false, false]]);
    assert.deepEqual(notes(taken).slice(1, 3), ['Postać jest na wyprawie, więc medytować będzie Awatar.', 'Kolejka Drugiego Awatara jest pełna.']);
  });

  test('its report comes with all else that is ready, also of one whose queue went on to something else', async () => {
    const report = (id) => ({ id, kind: 'cultivation', cultivation: { xp: 60, levelBefore: 0, levelAfter: 0, bonus: 0 }, summary: { xp: 30, levelBefore: 104, levelAfter: 104, timePoints: 0 }, system: [] });
    answer = (path) => (path.endsWith('/collect') ? { data: { reports: [report(5)] } } : null);
    // Alone, ended in its place.
    character({ own: { work: work('cultivation', 60, 2) }, view: { running: { xp: 30, level: 104, capped: false, cultivationXp: 60, cultivationLevel: 0 }, avatarPlan: undefined } });
    const alone = show();
    await press(alone, 'Odbierz raport');
    assert.deepEqual(sent.map((one) => one.path), ['/api/professions/queue/collect']);
    assert.deepEqual(went, ['#/raport/5']);
    assert.equal(modes.combatModeNews('cultivation'), 'raport czeka');
    // Ended before its queue went on to a dig.
    character({ own: { done: [work('cultivation', 60, 2, { id: 1 })], work: work('minerals', 60, 0.5) }, view: { avatarPlan: undefined } });
    assert.equal(modes.combatModeNews('cultivation'), 'raport czeka');
    const gone = show();
    assert.match(texts(gone, 'system-text')[0], /^Gotowe zlecenia czekają na odbiór\.$/);
    assert.deepEqual(notes(gone).slice(1), ['Postać czeka na odbiór raportu.']);
    sent = [];
    await press(gone, 'Odbierz raport');
    assert.deepEqual(sent.map((one) => one.path), ['/api/professions/queue/collect']);
    // With a dig ready too, all of it.
    character({ own: { done: [work('cultivation', 60, 3, { id: 1 })], work: work('minerals', 60, 2) }, view: { avatarPlan: undefined } });
    assert.ok(buttonOf(show(), 'Odbierz wszystko'));
  });

  test('a work alone ready while its queue goes on is claimed from the screen of its profession too', async () => {
    character({ own: { done: [work('minerals', 60, 2, { id: 1 })], work: work('cultivation', 60, 0.5) }, view: { avatarPlan: undefined } });
    const { root } = mount(tab.mountProfessions, { profession: 'gornictwo' });
    answer = (path) => (path.endsWith('/collect') ? { data: { reports: [] } } : { status: 409, data: { error: { code: 'none', message: 'Bez minigry.' } } });
    await press(root, 'Odbierz raport');
    assert.equal(sent.at(-1).path, '/api/professions/queue/collect');
    // And a dig goes behind the meditation.
    byClass(root, 'segmented-option')[0].click();
    await settled();
    await press(dialog, 'Niech pracuje postać');
    assert.match(notes(root)[0], /^Postać medytuje\. To zlecenie ruszy o \d+:\d\d, po Kultywacji\.$/);
  });

  test('the queue has it with its picture, name and time, large while it is under way', async () => {
    const own = { work: work('cultivation', 120, 0.5) };
    own.waiting = [waiting(3, 'cultivation', 30, own.work.endsAt)];
    character({ own, view: { avatarPlan: undefined } });
    const root = queueOf('postac');
    const [run] = byClass(root, 'wq-run');
    assert.equal(byClass(run, 'scene-stage').length, 1);
    assert.match(run.textContent.replaceAll('\u00a0', ' '), /Kultywacja, do \d+:\d\dMedytacja, 2 h/);
    const [order] = byClass(root, 'wq-order');
    assert.match(order.textContent.replaceAll('\u00a0', ' '), /^2KultywacjaMedytacja, 30 minod \d+:\d\d do \d+:\d\d$/);
    assert.match(byClass(order, 'wq-scene')[0].style.getPropertyValue?.('--scene') ?? byClass(order, 'wq-scene')[0].style['--scene'], /combat-cultivation/);
    order.click();
    await settled();
    // It takes nothing, so nothing comes back with it.
    assert.doesNotMatch(dialog.textContent, /wróci do postaci/);
    await press(dialog, 'Usuń z kolejki');
    assert.deepEqual(sent.find((one) => one.path.endsWith('/remove')).body, { id: 3 });
    // Who works on the tab, with what comes next.
    const people = byClass(mount(tab.mountProfessions).root, 'wq-person');
    assert.match(people[0].textContent, /^PostaćKultywacjajeszcze 1 h 30 minpotem Kultywacja$/);
    assert.equal(byClass(people[0], 'scene-stage').length, 1);
  });

  test('„Jaka praca?” offers it only once it is open, and to nobody while another one has it', () => {
    character();
    const jobs = (worker) => byClass(queueOf(worker, 'nowe'), 'wq-job').map((one) => [one.textContent, one.getAttribute('href')]);
    assert.deepEqual(jobs('postac').at(-1), ['Kultywacja', '#/profesje/kolejka/postac/kultywacja']);
    character({ cultivation: null });
    assert.deepEqual(jobs('postac').map(([name]) => name), ['Górnictwo']);
    // Its address leads back then.
    queueOf('postac', 'kultywacja');
    assert.deepEqual(went, ['#/profesje/kolejka/postac/nowe']);
    character({ avatar: { work: work('minerals', 60, 0.5), waiting: [waiting(3, 'cultivation', 60, Date.now() + HOUR)] }, view: { plan: undefined } });
    assert.deepEqual(jobs('postac').at(-1), ['Kultywacjama ją już Awatar', null]);
    assert.deepEqual(jobs('awatar').at(-1), ['Kultywacja', '#/profesje/kolejka/awatar/kultywacja']);
    character({ own: { work: work('cultivation', 60, 0.5) }, view: { avatarPlan: undefined } });
    assert.deepEqual(jobs('awatar2').at(-1), ['Kultywacjama ją już postać', null]);
  });

  test('its step has the time of its own card, what it gives and when it begins, never shorter for the Mechanika', async () => {
    const dig = work('minerals', 60, 0.5);
    character({ own: { work: dig, left: 5 * HOUR }, haste: 0.1, view: { avatarPlan: undefined } });
    stored.set('wzrost.cultivation-choice', '120');
    const root = queueOf('postac', 'kultywacja');
    assert.equal(texts(root, 'page-title')[0], 'Jak długo?');
    assert.equal(texts(root, 'duration-value')[0], '2 h');
    assert.match(texts(root, 'cultivation-gain')[1], /^Kultywacja: \+120 XP$/);
    assert.deepEqual(texts(root, 'wq-row'), [`Potrwa 2 hruszy o ${clock(dig.endsAt)}`]);
    // Its level and how it works under it.
    assert.match(texts(root, 'cultivation-level')[0], /^Poziom Kultywacji 0 z 200/);
    // The five hours left hold a Kultywacja of five hours whole.
    const [less, more] = byClass(root, 'duration-step');
    for (let step = 0; step < 48; step += 1) more.click();
    assert.equal(texts(root, 'duration-value')[0], '5 h');
    assert.match(root.textContent, /Cała kolejka może trwać najwyżej 15 h\./);
    less.click();
    await press(root, 'Dodaj do kolejki');
    const { path, body } = sent[0];
    assert.deepEqual([path, body.minutes, Boolean(body.queue)], ['/api/cultivation', 290, true]);
    // The card begins with the time chosen here.
    assert.equal(stored.get('wzrost.cultivation-choice'), '290');
    assert.deepEqual(went, ['#/profesje/kolejka/postac']);
    assert.equal(texts(show(), 'duration-value')[0], '4 h 50 min');
    // Free, one begins at once with its own word.
    character();
    const free = queueOf('awatar', 'kultywacja');
    assert.match(free.textContent, /ruszy od razu/);
    sent = [];
    await press(free, 'Medytuj · 4 h 50 min');
    assert.deepEqual(sent[0], { path: '/api/cultivation', body: { minutes: 290, avatar: true } });
    // No time left for the shortest.
    character({ own: { work: dig, left: 5 * 60000 }, view: { avatarPlan: undefined } });
    assert.match(queueOf('postac', 'kultywacja').textContent, /Cała kolejka może trwać najwyżej 15 h\. Kultywacja już się nie zmieści\./);
  });

  test('collected together, it has its line in the sum, and Kultywacje alone no mini-game', async () => {
    const grown = (id, levelBefore, levelAfter) => ({ id, kind: 'cultivation', cultivation: { xp: 480, levelBefore, levelAfter, bonus: 0 }, summary: { xp: 1000, levelBefore: 104, levelAfter: 104, timePoints: 0 }, system: [] });
    const dug = { id: 7, kind: 'minerals', profession: { id: 'mining', name: 'Górnictwo', levelBefore: 12, levelAfter: 13 }, minerals: [{ id: 'quartz', name: 'Kwarc', count: 4 }], gold: 50, summary: { xp: 30, levelBefore: 104, levelAfter: 104, timePoints: 0 }, cards: [] };
    state.collected = [grown(5, 1, 3), dug, grown(6, 3, 4)];
    character();
    const lines = byClass(queueOf('odebrane'), 'wq-sum')[0].children.map((node) => node.textContent.replaceAll('\u00a0', ' '));
    assert.deepEqual(lines, ['Złoto+50', 'XP postaci+2030', 'Kultywacja+960 XP, poziom 4', 'Górnictwopoziom 13']);
    state.collected = [grown(5, 1, 1), grown(6, 1, 1)];
    assert.match(texts(queueOf('odebrane'), 'wq-sum')[0], /Kultywacja\+960 XP$/);
    // Two of them ready: no word of a mini-game, and none is begun.
    character({ own: { done: [work('cultivation', 60, 4, { id: 1 })], work: work('cultivation', 60, 2) }, view: { avatarPlan: undefined } });
    const root = mount(tab.mountProfessions).root;
    assert.deepEqual(texts(root, 'wq-all'), ['Odbierz wszystko2 zlecenia']);
    answer = (path) => (path.endsWith('/collect') ? { data: { reports: [grown(8, 1, 1), grown(9, 1, 2)] } } : null);
    await press(root, 'Odbierz wszystko');
    assert.deepEqual(sent.map((one) => one.path), ['/api/professions/queue/collect']);
    assert.deepEqual(went, ['#/profesje/kolejka/odebrane']);
  });

  test('without the Profesje it begins and is claimed as ever', async () => {
    character({ professions: false, view: { avatarPlan: undefined, avatarShare: undefined } });
    const root = show();
    assert.equal(byClass(root, 'worker-picker').length, 0);
    assert.doesNotMatch(root.textContent, /kolejki zleceń/);
    await press(root, 'Medytuj · 8 h');
    assert.deepEqual(sent[0], { path: '/api/cultivation', body: { minutes: 480 } });
    // Meditating, it has no queue to add to.
    character({ professions: false, own: { work: work('cultivation', 60, 0.5) }, view: { avatarPlan: undefined, running: { xp: 30, level: 104, capped: false, cultivationXp: 60, cultivationLevel: 0 } } });
    const going = show();
    assert.equal(byClass(going, 'countdown').length, 1);
    assert.equal(byClass(going, 'cultivation-picker').length, 0);
    character({ professions: false, own: { work: work('cultivation', 60, 2) }, view: { avatarPlan: undefined, running: { xp: 30, level: 104, capped: false, cultivationXp: 60, cultivationLevel: 0 } } });
    assert.equal(modes.combatModeNews('cultivation'), 'raport czeka');
    sent = [];
    await press(show(), 'Odbierz raport');
    assert.deepEqual(sent[0], { path: '/api/hunts/claim', body: {} });
  });
});
