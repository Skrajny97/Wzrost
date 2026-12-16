// „Kto pracuje” over a profession's start (src/client/screens/professions.js,
// workerPicker and firstWorker; DECISIONS.md, „Awatar pierwszy przy
// profesjach (#377)”), on just enough of a page (helpers/narrator-page.js),
// through the Górnictwo's page: a free Awatar chosen first, the one chosen
// last of the two when it is free; Postać chosen while an Awatar is free
// asks first and says the Awatar can do the work, and stays the Awatar
// unless the question is answered yes; with no Awatar free, Postać with no
// question. What is chosen goes to the server.

import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';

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
  // The Górnictwo's page for a character whose Awatary are as asked.
  function show({ activity = null, first = null, second = null, two = false } = {}) {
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
        mining: { professionId: 'mining', place: { id: 'mine', name: 'Kopalnia', description: 'Ciemne chodniki.' }, minerals: [], minutes: [30, 60], spread: 0.2, goldPerHour: 10 },
        avatar: { owned: true, name: 'Awatar Systemu', activity: first, second: { owned: two, name: 'Drugi Awatar Systemu', activity: second } },
      },
    };
    const container = new globalThis.Node('main');
    globalThis.document.body.replaceChildren(container);
    screen.mountProfessions(container, { params: { profession: 'gornictwo' }, navigate() {} });
    return container;
  }
  const byClass = (root, name) => root.find((node) => node.classList.contains(name));
  const options = (root) =>
    byClass(byClass(root, 'worker-picker')[0], 'segmented-option').map((button) => ({ button, name: button.textContent, on: button.getAttribute('aria-pressed') === 'true' }));
  const chosen = (root) => options(root).find((option) => option.on)?.name ?? null;
  const option = (root, name) => options(root).find((one) => one.name === name).button;
  const inSheet = (match) => dialog.find(match);
  const sheetButton = (text) => inSheet((node) => node.tagName === 'BUTTON' && node.textContent === text)[0];
  async function start(root) {
    root.find((node) => node.tagName === 'BUTTON' && node.textContent === 'Zejdź do Kopalni')[0].click();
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

  test('firstWorker: a free Awatar before the character, the remembered one when free', () => {
    const ids = ['character', 'avatar', 'avatar2'];
    assert.equal(screen.firstWorker(ids, { character: true, avatar: true, avatar2: true }, undefined), 'avatar');
    assert.equal(screen.firstWorker(ids, { character: true, avatar: true, avatar2: true }, 'character'), 'avatar');
    assert.equal(screen.firstWorker(ids, { character: true, avatar: true, avatar2: true }, 'avatar2'), 'avatar2');
    assert.equal(screen.firstWorker(ids, { character: true, avatar: true, avatar2: false }, 'avatar2'), 'avatar');
    assert.equal(screen.firstWorker(ids, { character: true, avatar: false, avatar2: false }, 'avatar'), 'character');
    assert.equal(screen.firstWorker(['character', 'avatar'], { character: false, avatar: false }, undefined), 'character');
  });
});
