// „Kto pracuje” over a profession's start (src/client/screens/professions.js,
// workerPicker and firstWorker; DECISIONS.md, „Awatar pierwszy przy pracy w
// profesji (#377, …)”), on just enough of a page (helpers/narrator-page.js),
// through the Górnictwo's page: a free Awatar chosen first, the one chosen
// last of the two when it is free; an Awatar at work with room in its queue
// before the character, of two the one free first (1.01.2027); Postać chosen
// while an Awatar is free asks first and says the Awatar can do the work, and
// stays the Awatar unless the question is answered yes; with no Awatar that
// takes the work, Postać with no question. What is picked by hand stays while
// the card is open, and what is chosen goes to the server.

import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';

import { workTimeLeft } from '../src/engine/index.js';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const HOUR = 3600000;
const KEY = 'wzrost.worker-choice';

describe("„Kto pracuje” at the professions", () => {
  let state;
  let screen;
  let dialog;
  let kept;
  let sent;
  let mounted;
  before(async () => {
    await page.ready;
    ({ state } = page);
    kept = { character: state.character, user: state.user, location: globalThis.location, fetch: globalThis.fetch, localStorage: globalThis.localStorage };
    state.user = { testMode: false };
    // A storage that keeps what the page saves, for the choice remembered.
    const stored = new Map();
    globalThis.localStorage = { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, String(value)), removeItem: (key) => stored.delete(key) };
    globalThis.location = { hash: '#/profesje/gornictwo', replace() {} };
    // The game's one sheet (index.html's #sheet), found as the page finds it.
    dialog = globalThis.document.createElement('dialog');
    page.places.set('#sheet', [dialog]);
    globalThis.HTMLElement ??= globalThis.Node;
    globalThis.fetch = async (path, options = {}) => {
      sent.push({ path: String(path), body: options.body ? JSON.parse(options.body) : null });
      return new Response(JSON.stringify({ character: state.character }), { status: 200 });
    };
    screen = await import('../src/client/screens/professions.js');
  });
  after(() => {
    state.character = kept.character;
    state.user = kept.user;
    globalThis.location = kept.location;
    globalThis.fetch = kept.fetch;
    globalThis.localStorage = kept.localStorage;
  });
  beforeEach(() => {
    sent = [];
    dialog.open = false;
    dialog.replaceChildren();
    globalThis.localStorage.removeItem(KEY);
  });

  const away = { kind: 'hunt', areaName: 'Skraj', startedAt: Date.now(), endsAt: Date.now() + HOUR };
  const digging = { kind: 'minerals', placeName: 'Kopalnia', minutes: 60, startedAt: Date.now(), endsAt: Date.now() + HOUR };
  // The Górnictwo's page for a character whose Awatary are as asked, and its queues (`queue`).
  function show({ activity = null, first = null, second = null, one = true, two = false, queue, minutes = [30, 60] } = {}) {
    state.character = {
      id: 1,
      name: 'Druh',
      level: 50,
      gold: 1000,
      activity,
      timePoints: 500,
      timePointsGain: { since: Date.now(), minutes: 30 },
      professions: {
        list: [{ id: 'mining', name: 'Górnictwo', level: 5, maxLevel: 100, xp: 10, xpToNext: 100, stats: [{ name: 'Siła', bonus: 40 }] }],
        mining: { professionId: 'mining', place: { id: 'mine', name: 'Kopalnia', description: 'Ciemne chodniki.' }, minerals: [], minutes, spread: 0.2, goldPerHour: 10 },
        avatar: { owned: one, name: 'Awatar Systemu', activity: first, second: { owned: two, name: 'Drugi Awatar Systemu', activity: second } },
        queue,
      },
    };
    const container = new globalThis.Node('main');
    globalThis.document.body.replaceChildren(container);
    mounted = screen.mountProfessions(container, { params: { profession: 'gornictwo' }, navigate() {} });
    return container;
  }
  // A dig with so many hours to go, and the queues of 3 orders and 15 hours the server tells
  // of: behind each one's work those waiting, told by their hours, and what is left of its own.
  const going = (hours) => ({ ...digging, minutes: 480, startedAt: Date.now() - (8 - hours) * HOUR, endsAt: Date.now() + hours * HOUR });
  function works(...workers) {
    const [activity, first, second] = workers.map((one) => one?.work ?? null);
    const queue = {
      places: 3,
      hours: 15,
      next: null,
      later: null,
      workers: workers.map(({ work = null, waiting = [], done = 0 } = {}, worker) => {
        let at = work?.endsAt ?? Date.now();
        const orders = waiting.map((hours, index) => ({ id: worker * 10 + index, kind: 'minerals', placeName: 'Kopalnia', minutes: hours * 60, span: hours * HOUR, startedAt: at, endsAt: (at += hours * HOUR) }));
        const ended = Array.from({ length: done }, (_, index) => ({ ...going(0), id: 100 + worker * 10 + index }));
        return { worker, done: ended, waiting: orders, left: workTimeLeft({ hours: 15, endsAt: work?.kind === 'hunt' ? null : (work?.endsAt ?? null), waiting: orders, now: Date.now() }), last: null };
      }),
    };
    return { activity, first, second, one: workers.length > 1, two: workers.length > 2, queue };
  }
  const byClass = (root, name) => root.find((node) => node.classList.contains(name));
  const options = (root) =>
    byClass(byClass(root, 'worker-picker')[0], 'segmented-option').map((button) => ({ button, name: button.textContent, on: button.getAttribute('aria-pressed') === 'true' }));
  const chosen = (root) => options(root).find((option) => option.on)?.name ?? null;
  const option = (root, name) => options(root).find((one) => one.name === name).button;
  // When the one chosen would begin the work, as the line in sight says.
  const begins = (root) => byClass(root, 'worker-says').flatMap((box) => box.childNodes.filter((line) => !line.classList.contains('worker-says--other')).map((line) => line.textContent));
  // The form's own length, a step longer or shorter (a work under way has such buttons too).
  const lengthen = (root, sign) => byClass(byClass(root, 'gather-card')[0], 'duration-step')[sign < 0 ? 0 : 1].click();
  const inSheet = (match) => dialog.find(match);
  const sheetButton = (text) => inSheet((node) => node.tagName === 'BUTTON' && node.textContent === text)[0];
  async function start(root, words = 'Zejdź do Kopalni') {
    root.find((node) => node.tagName === 'BUTTON' && node.textContent === words)[0].click();
    await settled();
    return sent.at(-1)?.body ?? null;
  }

  test('a free Awatar is chosen first, and the work goes to it', async () => {
    const root = show();
    assert.deepEqual(
      options(root).map((one) => one.name),
      ['Postać', 'Awatar Systemu'],
    );
    assert.equal(chosen(root), 'Awatar Systemu');
    assert.deepEqual(await start(root), { minutes: 60, avatar: true });
  });

  test('Postać chosen while the Awatar is free asks first, says the Awatar can work, and keeps the Awatar unless answered yes', async () => {
    const root = show();
    option(root, 'Postać').click();
    await settled();
    assert.equal(dialog.open, true);
    const texts = inSheet((node) => node.tagName === 'H2' || node.tagName === 'P').map((node) => node.textContent);
    assert.deepEqual(texts, [
      'Awatar Systemu jest wolny',
      'Awatar Systemu może wykonać tę pracę za postać, a postać będzie w tym czasie wolna, na przykład na wyprawę. Czy mimo to ma pracować postać?',
    ]);
    // „Niech pracuje Awatar Systemu”: the Awatar stays chosen.
    sheetButton('Niech pracuje Awatar Systemu').click();
    await settled();
    assert.equal(dialog.open, false);
    assert.equal(chosen(root), 'Awatar Systemu');
    // Asked again and answered yes: Postać works.
    option(root, 'Postać').click();
    await settled();
    sheetButton('Niech pracuje postać').click();
    await settled();
    assert.equal(chosen(root), 'Postać');
    assert.deepEqual(await start(root), { minutes: 60 });
    // Back to the Awatar with no question.
    option(root, 'Awatar Systemu').click();
    await settled();
    assert.equal(dialog.open, false);
    assert.equal(chosen(root), 'Awatar Systemu');
  });

  test('the Awatar at work: Postać, with no question', async () => {
    const root = show({ first: digging });
    assert.equal(chosen(root), 'Postać');
    option(root, 'Postać').click();
    await settled();
    assert.equal(dialog.open, false);
    assert.deepEqual(await start(root), { minutes: 60 });
  });

  test('with two Awatary, the one chosen last while it is free, else the first free; the question names the one chosen', async () => {
    let root = show({ two: true });
    assert.equal(chosen(root), 'Awatar');
    option(root, 'Drugi Awatar').click();
    await settled();
    assert.equal(dialog.open, false);
    // The second, chosen last, comes first next time.
    root = show({ two: true });
    assert.equal(chosen(root), 'Drugi Awatar');
    option(root, 'Postać').click();
    await settled();
    assert.equal(inSheet((node) => node.tagName === 'H2')[0].textContent, 'Drugi Awatar jest wolny');
    sheetButton('Niech pracuje Drugi Awatar').click();
    await settled();
    // The second at work: the first, still before the character.
    root = show({ two: true, second: digging });
    assert.equal(chosen(root), 'Awatar');
    // The character away: the free Awatar, as before.
    root = show({ activity: away, two: true });
    assert.equal(chosen(root), 'Drugi Awatar');
  });

  // A moderator (1.01.2027): „automatycznie wrzuca mi to na postać, zamiast na awatara, który ma
  // jeszcze sloty kolejki i czas pracy mniejszy niż 15 h”. Any work of the Profesje may be an
  // Awatar's (requireWorker on the server), so there is none that only the character may do.
  test('an Awatar with room in its queue goes before the character, and of two the one free first', async () => {
    const [character, first, second] = ['Postać', 'Awatar', 'Drugi Awatar'];
    const busy = (hours, more) => ({ work: going(hours), ...more });
    for (const [what, workers, expected] of [
      ['nobody works', [{}, {}, {}], first],
      ['the character alone works', [busy(1), {}, {}], first],
      ['one Awatar works, the other is free', [{}, busy(1), {}], second],
      ['the Awatary work, the character is free', [{}, busy(5), busy(3)], second],
      ['the same the other way round', [{}, busy(3), busy(5)], first],
      ['what waits behind them counts too', [{}, busy(3, { waiting: [4] }), busy(5)], second],
      ['all three work, the character ends first', [busy(1), busy(5), busy(3)], second],
      ['the character is on an exploration', [{ work: away }, busy(5), busy(3)], second],
      ['the sooner one has no place left, a report among them', [{}, busy(5), busy(1, { waiting: [1], done: 1 })], first],
      ['the sooner one has no hours left', [{}, busy(6), busy(5, { waiting: [10] })], first],
      ['neither has a place, the character is free', [{}, busy(1, { waiting: [1, 1] }), busy(1, { waiting: [1, 1] })], character],
      ['neither has hours, the character works', [busy(7), busy(7, { waiting: [8] }), busy(5, { waiting: [10] })], character],
      ['a free one whose reports take its places is not free', [busy(2), { done: 3 }, busy(4)], second],
    ]) {
      // Whoever was picked last changes nothing but which of two free ones it is.
      for (const last of ['character', null]) {
        if (last) globalThis.localStorage.setItem(KEY, JSON.stringify({ worker: last }));
        else globalThis.localStorage.removeItem(KEY);
        assert.equal(chosen(show({ ...works(...workers) })), expected, `${what}${last ? ', Postać picked last' : ''}`);
      }
    }
    // The one picked last is not waited for while the other is free sooner.
    globalThis.localStorage.setItem(KEY, JSON.stringify({ worker: 'avatar' }));
    assert.equal(chosen(show(works({}, busy(5), busy(3)))), second);
    // With one Awatar the same, and without any there is no one to choose.
    assert.equal(chosen(show(works({}, busy(5)))), 'Awatar Systemu');
    assert.equal(chosen(show(works(busy(5), {}))), 'Awatar Systemu');
    assert.equal(byClass(show(works({})), 'segmented-option').length, 0);
  });

  test('the work goes into that queue, as the button and the note say', async () => {
    const root = show(works({}, { work: going(5) }, { work: going(3) }));
    assert.equal(begins(root).length, 1);
    assert.match(begins(root)[0], /^Awatar pracuje\. To zlecenie ruszy o \d+:\d\d, po Górnictwie\.$/);
    const { queue: mark, ...body } = await start(root, 'Dodaj do kolejki');
    assert.deepEqual(body, { minutes: 60, avatar: 2 });
    assert.match(mark, /^[0-9a-f]{24}$/);
    // The idle character one tap away, with no question: no Awatar could begin now.
    const other = show(works({}, { work: going(5) }, { work: going(3) }));
    option(other, 'Postać').click();
    await settled();
    assert.equal(dialog.open, false);
    // Its words stand in the place of the Awatar's, so nothing below them moves.
    assert.deepEqual(begins(other), ['To zlecenie ruszy od razu.']);
    assert.equal(byClass(other, 'worker-says')[0].childNodes.length, 3);
    assert.deepEqual(await start(other), { minutes: 60 });
    // With nobody at work there is nothing to say.
    assert.deepEqual(begins(show(works({}, {}, {}))), []);
  });

  test('a work too long for the rest of an Awatar’s hours goes to who can take it, as the slider says', () => {
    const minutes = [60, 480];
    globalThis.localStorage.setItem('wzrost.mine-choice', JSON.stringify({ minutes: 480 }));
    try {
      // Eight hours have just begun for both: seven are left in each queue.
      const root = show({ ...works({}, { work: going(8) }, { work: going(7.9) }), minutes });
      assert.equal(chosen(root), 'Postać');
      lengthen(root, -1);
      assert.equal(chosen(root), 'Drugi Awatar');
      lengthen(root, 1);
      assert.equal(chosen(root), 'Postać');
      // The one with room for it, though the other is free sooner.
      assert.equal(chosen(show({ ...works({}, { work: going(7) }, { work: going(3), waiting: [5] }), minutes })), 'Awatar');
      // With nobody who could take so much, still the Awatar free first.
      assert.equal(chosen(show({ ...works({ work: away }, { work: going(8) }, { work: going(7.9) }), minutes })), 'Drugi Awatar');
    } finally {
      globalThis.localStorage.removeItem('wzrost.mine-choice');
    }
  });

  test('what is picked by hand stays while the card is open, also when it is drawn anew, and the next visit begins anew', async () => {
    const minutes = [60, 480];
    const standing = { ...works({}, { work: going(5) }, { work: going(3) }), minutes };
    const root = show(standing);
    assert.equal(chosen(root), 'Drugi Awatar');
    option(root, 'Postać').click();
    await settled();
    mounted.update();
    assert.equal(chosen(root), 'Postać');
    lengthen(root, 1);
    lengthen(root, -1);
    assert.equal(chosen(root), 'Postać');
    option(root, 'Awatar').click();
    await settled();
    mounted.update();
    assert.equal(chosen(root), 'Awatar');
    // Once it takes no more, the rule again.
    const full = works({}, { work: going(5), waiting: [1, 1] }, { work: going(3) });
    state.character = { ...state.character, professions: { ...state.character.professions, queue: full.queue } };
    mounted.update();
    assert.equal(chosen(root), 'Drugi Awatar');
    assert.equal(chosen(show(standing)), 'Drugi Awatar');
  });

  test('firstWorker: a free Awatar, the one picked last of two; then the one free first; the character last', () => {
    const free = (number) => ({ number, queued: false, endsAt: null });
    const busy = (number, endsAt) => ({ number, queued: true, endsAt });
    const all = [free(0), free(1), free(2)];
    assert.equal(screen.firstWorker(all, -1), 1);
    assert.equal(screen.firstWorker(all, 0), 1);
    assert.equal(screen.firstWorker(all, 2), 2);
    assert.equal(screen.firstWorker([free(0), free(1), busy(2, 5)], 2), 1);
    assert.equal(screen.firstWorker([free(0), busy(1, 9), busy(2, 5)], 1), 2);
    // One whose queue stands begins nothing by itself.
    assert.equal(screen.firstWorker([free(0), busy(1, null), busy(2, 5)], 1), 2);
    assert.equal(screen.firstWorker([free(0), busy(1, 9)], 0), 1);
    assert.equal(screen.firstWorker([free(0)], 2), 0);
    assert.equal(screen.firstWorker([busy(0, 5)], -1), 0);
  });
});
