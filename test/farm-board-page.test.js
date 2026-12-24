// The Systemowe Pole's board (src/client/screens/professions.js, farmBoard
// and fieldTitle; DECISIONS.md, „Systemowe Pole: wszystkie grządki od razu i
// bez opisu stadium (#412, #413)”), on just enough of a page
// (helpers/narrator-page.js), through the Rolnictwo's page: all 16 plots at
// once, the ones still locked each with the level of Rolnictwo that opens
// it, the title counting to all of them; the field while it grows the same,
// with no line of the stage in words under it, and the form of the next
// sowing under it locked.

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

import { narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();
const HOUR = 3600000;
// data/professions.json farming.plots
const TIERS = [
  { level: 1, plots: 4 },
  { level: 10, plots: 6 },
  { level: 25, plots: 9 },
  { level: 50, plots: 12 },
  { level: 100, plots: 16 },
];
const TURNIP = { id: 'turnip', name: 'Rzepa' };

describe("the Systemowe Pole's board", () => {
  let state;
  let screen;
  let kept;
  before(async () => {
    await page.ready;
    ({ state } = page);
    kept = { character: state.character, user: state.user, location: globalThis.location, localStorage: globalThis.localStorage };
    state.user = { testMode: false };
    const stored = new Map();
    globalThis.localStorage = { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, String(value)), removeItem: (key) => stored.delete(key) };
    globalThis.location = { hash: '#/profesje/rolnictwo', replace() {} };
    globalThis.HTMLElement ??= globalThis.Node;
    screen = await import('../src/client/screens/professions.js');
  });
  after(() => {
    state.character = kept.character;
    state.user = kept.user;
    globalThis.location = kept.location;
    globalThis.localStorage = kept.localStorage;
  });

  // The Rolnictwo's page at `level`, the field with the plots the level
  // gives (as the server's farmingView sends it), `activity` the
  // character's.
  function show(level, activity = null) {
    const plots = TIERS.filter((tier) => tier.level <= level).at(-1).plots;
    state.character = {
      id: 1,
      name: 'Druh',
      level: 120,
      gold: 1000,
      activity,
      timePoints: 500,
      timePointsGain: { since: Date.now(), minutes: 30 },
      professions: {
        list: [{ id: 'farming', name: 'Rolnictwo', level, maxLevel: 200, xp: 10, xpToNext: 100, stats: [{ name: 'Witalność', bonus: 40 }] }],
        farming: {
          professionId: 'farming',
          place: { id: 'system-field', name: 'Systemowe Pole', description: 'Czarna, tłusta ziemia.' },
          minutes: [30, 60],
          spread: 0.15,
          plots,
          plotLevels: TIERS,
          stages: ['ziarna z kiełkami', 'siewki', 'młode rośliny', 'dojrzałe rośliny'],
          about: [],
          mastery: null,
          crops: [{ ...TURNIP, description: 'Okrągła.', level: 1, perHour: 10, count: 0 }],
        },
        avatar: { owned: false, name: 'Awatar Systemu', activity: null, second: { owned: false, name: 'Drugi Awatar Systemu', activity: null } },
      },
    };
    const container = new globalThis.Node('main');
    globalThis.document.body.replaceChildren(container);
    screen.mountProfessions(container, { params: { profession: 'rolnictwo' }, navigate() {} });
    return container;
  }
  const byClass = (root, name) => root.find((node) => node.classList.contains(name));
  const board = (root) => {
    const cells = byClass(root, 'farm-plot');
    const locked = cells.filter((cell) => cell.classList.contains('farm-plot--locked'));
    return { all: cells.length, locked: locked.map((cell) => byClass(cell, 'farm-plot-name')[0].textContent) };
  };
  const title = (root) => root.find((node) => node.tagName === 'H2' && node.textContent.startsWith('Pole'))[0]?.textContent;
  const locks = (counts) => Object.entries(counts).flatMap(([level, count]) => Array.from({ length: count }, () => `poz. ${level}`));

  test('the field shows all 16 plots at once, each one still locked with the level that opens it', () => {
    let root = show(1);
    assert.deepEqual(board(root), { all: 16, locked: locks({ 10: 2, 25: 3, 50: 3, 100: 4 }) });
    assert.equal(title(root), 'Pole · 4 z 16 grządek');
    // The author's screenshot (#412): 6 plots at level 10, all later ones
    // shown, not just the three of level 25.
    root = show(10);
    assert.deepEqual(board(root), { all: 16, locked: locks({ 25: 3, 50: 3, 100: 4 }) });
    assert.equal(title(root), 'Pole · 6 z 16 grządek');
    root = show(60);
    assert.deepEqual(board(root), { all: 16, locked: locks({ 100: 4 }) });
    assert.equal(title(root), 'Pole · 12 z 16 grządek');
    // All open: no lock, the title only the plots.
    root = show(100);
    assert.deepEqual(board(root), { all: 16, locked: [] });
    assert.equal(title(root), 'Pole · 16 grządek');
  });

  test('the field while it grows: the same board, and no stage in words under it (#413)', () => {
    const growing = { kind: 'crops', placeName: 'Systemowe Pole', minutes: 60, plots: [TURNIP, TURNIP, null, TURNIP, TURNIP, TURNIP], startedAt: Date.now() - HOUR / 2, endsAt: Date.now() + HOUR / 2 };
    const root = show(10, growing);
    // The growing field first; under it the form of the next sowing, locked
    // while no one is free, saying what the character does (the author,
    // 18.12.2026: „Niech po prostu Rzemiosło będzie zablokowane bo Awatar,
    // Postać itd. coś robi”).
    const [field, form] = byClass(root, 'farm-card');
    assert.deepEqual(board(field), { all: 16, locked: locks({ 25: 3, 50: 3, 100: 4 }) });
    assert.equal(title(field), 'Pole · 6 z 16 grządek');
    assert.equal(byClass(form, 'work-locked').length, 1);
    assert.notEqual(form.find((node) => node.tagName === 'BUTTON' && node.textContent === 'Zacznij uprawę')[0].getAttribute('disabled'), null);
    assert.equal(byClass(root, 'farm-stage-note').length, 0);
    assert.equal(root.find((node) => /Stadium|kołyszą/.test(node.textContent ?? '') && node.children.length === 0).length, 0);
  });

  test('a level reached while the field grows opens its plots at once, for the next sowing', () => {
    const growing = { kind: 'crops', placeName: 'Systemowe Pole', minutes: 60, plots: Array.from({ length: 6 }, () => TURNIP), startedAt: Date.now() - HOUR / 2, endsAt: Date.now() + HOUR / 2 };
    const [field] = byClass(show(25, growing), 'farm-card');
    assert.deepEqual(board(field), { all: 16, locked: locks({ 50: 3, 100: 4 }) });
    assert.equal(title(field), 'Pole · 9 z 16 grządek');
    assert.deepEqual(byClass(field, 'farm-plot--fallow').map((cell) => byClass(cell, 'farm-plot-name')[0].textContent), ['nowa', 'nowa', 'nowa']);
    assert.equal(byClass(field, 'farm-legend')[0].textContent, 'Nowe grządki (3) obsiejesz, gdy ustawisz następną uprawę.');
    // With no new plots nothing is said of them.
    const [same] = byClass(show(10, growing), 'farm-card');
    assert.equal(byClass(same, 'farm-legend').length, 0);
  });
});
