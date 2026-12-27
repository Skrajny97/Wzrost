// The top bar's two XP bars in one form (the author, 16.12.2026: „jeśli
// jedno xp pokazuje sie w procentach to czemu drugie w liczbach”;
// src/client/ui.js meter and meterTooLong, layout.js updateTopbar): a bar
// whose numbers are too long to show whole shows a percentage
// ("483660 / 907376", 15 characters, still fits), and the character's and
// the class's XP go together: both as a percentage once either's numbers
// are too long, both in numbers while both fit. The words under the mouse
// keep the exact numbers. DECISIONS.md, „Paski XP w jednej formie (#392)”.
// The names are synthetic.

import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();

let ui;
let layout;

before(async () => {
  await page.ready;
  globalThis.HTMLElement ??= globalThis.Node;
  page.state.content = { ...page.state.content, resources: [], unlocks: [] };
  ui = await import('../src/client/ui.js');
  layout = await import('../src/client/layout.js');
});

// The words a bar shows, and the exact numbers under the mouse.
const shown = (bar) => [bar.element.find((node) => node.classList.contains('meter-value'))[0].textContent, bar.element.title];

describe('a bar too long for its numbers', () => {
  test('numbers while they fit, a percentage once they are longer than 15 characters', () => {
    assert.equal(ui.meterTooLong(483660, 907376), false);
    assert.equal(ui.meterTooLong(1234567, 9876543), true);
    const bar = ui.meter({ label: 'XP', value: 0, max: 10, kind: 'xp' });
    bar.set(483660, 907376);
    assert.deepEqual(shown(bar), ['483660 / 907376', '483660 / 907376']);
    bar.set(1234567, 9876543);
    assert.deepEqual(shown(bar), ['12%', '1234567 / 9876543']);
  });

  test('the form given wins over the bar’s own measure', () => {
    const bar = ui.meter({ label: 'XP', value: 0, max: 10, kind: 'xp' });
    bar.set(483660, 907376, { percent: true });
    assert.deepEqual(shown(bar), ['53%', '483660 / 907376']);
    bar.set(1234567, 9876543, { percent: false });
    assert.deepEqual(shown(bar), ['1234567 / 9876543', '1234567 / 9876543']);
  });
});

describe('the top bar’s XP', () => {
  const character = (xp, xpToNext, classXp, classXpToNext) => ({
    id: 1,
    name: 'Wytrwała',
    className: 'Wojownik',
    level: 120,
    classLevel: 100,
    features: [],
    freePoints: 0,
    gold: 1000,
    systemPoints: 0,
    resources: {},
    timePoints: 0,
    timePointsGain: { since: Date.now(), minutes: 10 },
    camp: { construction: null, buildings: [] },
    hp: 100,
    maxHp: 100,
    mana: 20,
    maxMana: 20,
    xp,
    xpToNext,
    classXp,
    classXpToNext,
    skills: { ready: false },
    activity: null,
    tutorial: null,
  });
  // The top bar where the game has it (#topbar), drawn by the game.
  let bar;
  const bars = () => {
    const meters = bar.find((node) => node.classList.contains('meter--xp') || node.classList.contains('meter--class-xp'));
    return meters.map((element) => [element.find((node) => node.classList.contains('meter-value'))[0].textContent, element.title]);
  };

  test('both as a percentage once either is too long, both in numbers while both fit', () => {
    page.state.character = character(51234567, 243000000, 483660, 907376);
    bar = globalThis.document.createElement('header');
    page.places.set('#topbar', [bar]);
    layout.buildTopbar(() => {});
    assert.deepEqual(bars(), [
      ['21%', '51234567 / 243000000'],
      ['53%', '483660 / 907376'],
    ]);
    page.state.character = character(483660, 907376, 51234567, 243000000);
    layout.updateTopbar();
    assert.deepEqual(bars(), [
      ['53%', '483660 / 907376'],
      ['21%', '51234567 / 243000000'],
    ]);
    page.state.character = character(5000, 12000, 300, 900);
    layout.updateTopbar();
    assert.deepEqual(bars(), [
      ['5000 / 12000', '5000 / 12000'],
      ['300 / 900', '300 / 900'],
    ]);
  });

  test('a phone of 320 px has room for ten characters, one of 360 px for fourteen', () => {
    const { innerWidth } = globalThis.window;
    const shownAt = (width, ...numbers) => {
      globalThis.window.innerWidth = width;
      page.state.character = character(...numbers);
      layout.updateTopbar();
      return bars().map(([text]) => text);
    };
    try {
      assert.deepEqual(shownAt(320, 599, 9821366, 300, 900), ['0%', '33%']);
      assert.deepEqual(shownAt(320, 500, 1200, 300, 900), ['500 / 1200', '300 / 900']);
      assert.deepEqual(shownAt(360, 599, 9821366, 300, 900), ['599 / 9821366', '300 / 900']);
      assert.deepEqual(shownAt(360, 483660, 907376, 300, 900), ['53%', '33%']);
      assert.deepEqual(shownAt(375, 483660, 907376, 300, 900), ['483660 / 907376', '300 / 900']);
    } finally {
      globalThis.window.innerWidth = innerWidth;
    }
  });

  // (layout.js, rowInSight.) Its three parts give no way, so on a 360 px phone a
  // long countdown takes some of the bar's margin; letters larger than their size
  // says took the whole page wider than the screen.
  test('the row takes a second line only where it would run past the screen’s edge', () => {
    const { ResizeObserver, document } = globalThis;
    const { documentElement } = document;
    let measure = null;
    globalThis.ResizeObserver = class {
      constructor(look) {
        measure = look;
      }
      observe() {}
      disconnect() {}
    };
    try {
      document.documentElement = { ...documentElement, clientWidth: 360 };
      page.state.character = character(5000, 12000, 300, 900);
      bar = document.createElement('header');
      page.places.set('#topbar', [bar]);
      layout.buildTopbar(() => {});
      const [row] = bar.find((node) => node.classList.contains('topbar-row'));
      assert.equal(row.children.length, 3);
      row.getBoundingClientRect = () => ({ left: 16 });
      const lines = (...widths) => {
        row.children.forEach((part, index) => (part.offsetWidth = widths[index]));
        measure();
        return row.classList.contains('topbar-row--two') ? 2 : 1;
      };
      assert.equal(lines(54, 76, 190), 1);
      // Up to the edge of the screen itself.
      assert.equal(lines(54, 76, 214), 1);
      assert.equal(lines(62, 80, 230), 2);
      assert.equal(lines(54, 76, 190), 1);
    } finally {
      Object.assign(globalThis, { ResizeObserver });
      document.documentElement = documentElement;
    }
  });
});
