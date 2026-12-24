// The windows of the points of the statistics (src/client/stat-points.js;
// DECISIONS.md, „Rozdawanie punktów od nowa”) on just enough of a page
// (helpers/narrator-page.js): the suggested spread is the server's, the
// request has no way out but its two choices, the sliders send only when
// every point is given, a report just made may be looked through first, and
// an exploration under way has its line. The names are made up.

import assert from 'node:assert/strict';
import { before, beforeEach, describe, test } from 'node:test';

import { autoDistribute, autoPointsOf, pointSpreadOf } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
let state;
let points;
let sheet;
before(async () => {
  await page.ready;
  ({ state } = page);
  state.content = { ...state.content, stats: content.stats.map(({ id, name }) => ({ id, name })) };
  points = await import('../src/client/stat-points.js');
  globalThis.HTMLElement ??= class {};
  sheet = globalThis.document.createElement('dialog');
  globalThis.document.body.append(sheet);
  page.places.set('#sheet', [sheet]);
});

// A Kleryk with `pool` points to give anew, as the server shows her.
const shares = pointSpreadOf({ classId: 'cleric', evolution: null }, content);
const lives = autoPointsOf('cleric', content);
const stat = (id) => ({ id, accusative: id, text: `Co daje ${id}.`, own: Boolean(lives[id]), main: ['wisdom', 'intellect'].includes(id), share: shares[id] ?? 0, fixed: 0, had: 0 });
const kleryk = (pool, when = 'now') => ({
  id: 1,
  name: 'Jagna',
  level: 60,
  classId: 'cleric',
  className: 'Kleryk',
  appearance: 'female',
  skin: 'light',
  freePoints: 0,
  activity: when === 'trip' ? { kind: 'hunt', endsAt: Date.now() + 60000 } : null,
  stats: content.stats.map(({ id, name }) => ({ id, name })),
  giving: { each: 14, auto: false, stats: ['wisdom', 'intellect', 'vitality', 'endurance', 'strength', 'dexterity', 'perception', 'will'].map(stat), anew: when && { when, points: pool } },
});
const find = (name) => sheet.find((node) => node.classList.contains(name));
const text = (label) => sheet.find((node) => node.tagName === 'BUTTON' && node.textContent === label)[0];

describe('the points given anew, on the page', () => {
  beforeEach(() => {
    globalThis.location.hash = '#/walka';
    state.freshReport = null;
    page.sent.length = 0;
    sheet.close();
    sheet.className = '';
  });

  test('the spread it suggests is the one the server gives by the class', () => {
    for (const cls of content.classes) {
      const parts = pointSpreadOf({ classId: cls.id, evolution: null }, content);
      const stats = content.statIds.map((id) => ({ id, share: parts[id] ?? 0 }));
      for (const level of [2, 13, 57, 300]) {
        const character = { classId: cls.id, evolution: null, level, classLevel: 1, points: {} };
        const given = autoDistribute(character, content);
        const pool = Object.values(given).reduce((sum, value) => sum + value, 0);
        const mine = Object.fromEntries(Object.entries(points.suggested(pool, stats)).filter(([, value]) => value > 0));
        assert.deepEqual(mine, given, `${cls.id} ${level}`);
      }
    }
  });

  test('the request is locked, and „Rozdaj według klasy” gives them at one tap', async () => {
    state.character = kleryk(826);
    points.offerPointsAnew();
    assert.equal(sheet.open, true);
    assert.equal(sheet.dataset.locked, 'true');
    assert.ok(sheet.classList.contains('sheet--forced'));
    assert.match(sheet.textContent, /826/);
    assert.doesNotMatch(sheet.textContent, /[Pp]óźniej/);
    find('points-choice--main')[0].click();
    await settled();
    assert.deepEqual(page.sent.filter((one) => one.method === 'POST'), [{ method: 'POST', path: '/api/character/points/anew', body: { auto: true } }]);
    assert.equal(sheet.open, false);
  });

  test('from the sliders they go only when none is left', async () => {
    state.character = kleryk(100);
    points.offerPointsAnew();
    find('points-choice')[1].click();
    const send = text('Zatwierdź');
    assert.equal(send.disabled, true);
    assert.match(find('points-still')[0].textContent, /Rozdaj jeszcze 100 punktów/);
    const [wisdom, intellect] = find('points-input');
    wisdom.value = '60';
    wisdom.listeners.change[0]();
    assert.equal(send.disabled, true);
    // Never more than there are.
    intellect.value = '900';
    intellect.listeners.change[0]();
    assert.equal(intellect.value, '40');
    assert.equal(send.disabled, false);
    send.click();
    await settled();
    assert.deepEqual(page.sent.find((one) => one.path === '/api/character/points/anew').body, { points: { wisdom: 60, intellect: 40 } });
  });

  test('a report just made is looked through first; afterwards nothing holds the window', () => {
    state.character = kleryk(100);
    state.freshReport = '7';
    globalThis.location.hash = '#/raport/7';
    points.offerPointsAnew();
    assert.equal(points.lootFirst(), true);
    assert.equal(sheet.open, false);
    points.goToPoints();
    assert.equal(points.lootFirst(), false);
    assert.equal(sheet.open, true);
  });

  test('during an exploration one line says so, and the window waits', () => {
    state.character = kleryk(100, 'trip');
    points.offerPointsAnew();
    assert.equal(sheet.open, false);
    assert.equal(points.pointsTripLine().textContent, 'Po tej wyprawie rozdasz punkty na nowo.');
    // Over since the character was read: its loot first.
    state.character.activity.endsAt = Date.now() - 1000;
    assert.equal(points.lootWaits(), true);
    state.character = kleryk(100, null);
    assert.equal(points.pointsTripLine(), null);
  });

  test('given on another device, the window closes by itself', () => {
    state.character = kleryk(100);
    points.offerPointsAnew();
    assert.equal(sheet.open, true);
    state.character = kleryk(100, null);
    points.offerPointsAnew();
    assert.equal(sheet.open, false);
  });
});
