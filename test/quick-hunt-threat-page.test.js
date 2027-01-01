// The threat of a place's screen is asked of the server only for a screen
// somebody sees (src/client/screens/combat.js, loadOptions and loadLand), on
// just enough of a page (helpers/narrator-page.js). A Szybkie or a Błyskawiczne
// polowanie answers with the character after it, which draws the place anew a
// moment before its report opens: up to 0.8.123 the page then asked twice or
// three times more, and once for the loot (hunt-yield.js), for a screen that was
// gone by the time the answers came. Where the player stays at the place, or
// comes back to it, the threat comes as it did. The names are synthetic.

import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const place = (id, name, minLevel) => ({ id, name, minLevel, maxLevel: minLevel + 4, unlockClassLevel: 1, description: 'Polana.', dangers: [] });
const [CALM, HARSH] = [place('calm', 'Cicha Polana', 1), place('harsh', 'Wilczy Jar', 20)];
const region = { id: 'windfalls', name: 'Wiatrołomy', minLevel: 1, maxLevel: 24, areas: [CALM, HARSH] };
const each = (value) => ({ 5: value, 15: value, 30: value });
const answerOf = ({ id }) => ({ id, threat: each(id === 'harsh' ? 'high' : 'low'), threatAvoiding: each('low'), threatSeeking: each('high'), faint: each(id === 'harsh' ? 0.3 : 0) });
const QUICK = { left: 3, backAt: null, count: 5, minutes: 15, refillHours: 12, flash: { left: 2, backAt: null, count: 5, minutes: 10, refillHours: 6 } };

let state;
let kept;
let dialog;
let stop;
let sent;
let opened;
let view;
let screen;
// What an answer of the two waits for, and a refusal in its place, or null.
let hold;
let refusal;

// Till the page has asked the server for nothing more for a while.
const quiet = async () => {
  for (let still = 0, count = -1; still < 3; still = sent.length === count ? still + 1 : 0) {
    count = sent.length;
    await settled();
  }
};
// The loot is asked for a moment after the length was set (hunt-yield.js).
const lootComes = () => new Promise((done) => setTimeout(done, 400));
const reply = (status, data) => new Response(JSON.stringify(data), { status });
const refused = (message) => reply(400, { error: { code: 'refused', message } });

before(async () => {
  await page.ready;
  ({ state } = page);
  const { onCharacterChange } = await import('../src/client/state.js');
  // As the game draws the open screen anew with every news of the character (app.js).
  stop = onCharacterChange(() => view?.update());
  kept = { fetch: globalThis.fetch, content: state.content, user: state.user };
  state.content = { ...state.content, regions: [region], resources: [], lengths: [{ name: 'krótka' }], rarities: [] };
  state.user = { testMode: false };
  dialog = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.fetch = async (path, options = {}) => {
    const url = new URL(String(path), 'http://game');
    sent.push(`${options.method ?? 'GET'} ${url.pathname}${url.search}`);
    const kind = url.pathname === '/api/hunts/options' ? 'options' : url.pathname === '/api/hunts/quick' ? 'quick' : null;
    const refuses = refusal[kind];
    await hold[kind];
    if (refuses) return refused(refuses);
    if (kind === 'options') return reply(200, { areas: region.areas.filter(({ id }) => [id, null].includes(url.searchParams.get('area'))).map(answerOf) });
    if (kind !== 'quick') return reply(200, {});
    // The character after the hunt: weaker, its companions closer, one hunt fewer.
    const { character } = state;
    const quickHunts = { ...character.quickHunts, left: character.quickHunts.left - 1 };
    const summary = { xp: 10, classXp: 10, gold: 5, penalty: 0, bestFind: null };
    return reply(200, { report: { id: `szybki-${sent.length}`, result: 'success', areaName: HARSH.name, summary }, character: { ...character, hp: character.hp - 20, companionsKey: `${character.companionsKey}+`, quickHunts, serverTime: Date.now() } });
  };
});
after(() => {
  stop();
  globalThis.fetch = kept.fetch;
  state.content = kept.content;
  state.user = kept.user;
  page.places.delete('#sheet');
});

let people = 0;
beforeEach(() => {
  sent = [];
  opened = [];
  hold = {};
  refusal = {};
  dialog.open = false;
  dialog.replaceChildren();
  page.toastBox.textContent = '';
  people += 1;
  state.character = {
    id: people,
    name: `Próbna${people}`,
    level: 30,
    classLevel: 30,
    className: `Wojownik ${people}`,
    xp: 100,
    tutorial: null,
    features: [],
    hp: 100,
    maxHp: 100,
    regen: null,
    timePoints: 0,
    timePointsGain: { since: Date.now(), minutes: 30 },
    stats: [],
    equipment: {},
    bag: [],
    skills: [],
    buffs: [],
    companionsKey: 'blisko',
    activity: null,
    huntDurations: [5, 15, 30],
    huntNext: null,
    mount: null,
    quickHunts: QUICK,
    hardHunt: null,
    hellHunt: null,
    wanted: null,
    potions: [],
    pantry: [],
    met: [],
  };
});
afterEach(() => leave());

// The harsh place on the Walka, open until the page shows another screen (app.js, route).
async function arrive() {
  const { mountCombat } = await import('../src/client/screens/combat.js');
  screen = globalThis.document.createElement('main');
  globalThis.document.body.append(screen);
  view = mountCombat(screen, { params: { region: region.id, area: HARSH.id }, navigate: (hash) => opened.push(hash) });
  await quiet();
}
function leave() {
  view?.unmount();
  view = null;
  screen?.remove();
}
const asked = () => sent.filter((one) => one.startsWith('GET /api/hunts/options')).map((one) => one.slice('GET /api/hunts/options?'.length));
const loot = () => sent.filter((one) => one.startsWith('GET /api/hunts/yield')).length;
const tap = (label) => screen.find((node) => node.tagName === 'BUTTON' && node.textContent === label)[0].click();
const gauge = () => screen.find((node) => node.classList.contains('threat-gauge-head'))[0].textContent;
const safer = () => screen.find((node) => node.classList.contains('threat-safer') && !node.hidden).map((node) => node.textContent);
const held = () => {
  let go;
  return [new Promise((done) => (go = done)), async () => (go(), quiet())];
};
const LENGTH = 'area=harsh&minutes=15';
const ALL = 'area=harsh';
const LAND = 'land=windfalls';

describe('the threat of a place nobody sees any more', () => {
  test('the screen asks for the length chosen, for them all, and for the land of a place too dangerous', async () => {
    await arrive();
    assert.deepEqual(asked(), [LENGTH, LAND, ALL]);
    assert.deepEqual([gauge(), safer()], ['Zagrożenie przy 15 minwysokie', ['Bezpieczniej: Cicha Polana, zagrożenie niskie']]);
  });

  for (const label of ['Szybkie Polowanie', 'Błyskawiczne polowanie']) {
    test(`${label}: nothing more is asked for the place its report takes the place of; back there, all of it again`, async () => {
      await arrive();
      await lootComes();
      sent = [];
      tap(label);
      await quiet();
      assert.deepEqual([opened.length, sent], [1, ['POST /api/hunts/quick']]);
      // A second of the game's clock before the page has the new address.
      view.tick(Date.now());
      await quiet();
      leave();
      await lootComes();
      assert.deepEqual([asked(), loot()], [[], 0]);
      await arrive();
      assert.deepEqual(asked(), [LENGTH, LAND, ALL]);
      assert.equal(gauge(), 'Zagrożenie przy 15 minwysokie');
      await lootComes();
      assert.equal(loot(), 1);
    });
  }

  test('a question on its way as the place is left is the last one, and its failure says nothing', async () => {
    let [wait, go] = held();
    hold.options = wait;
    await arrive();
    leave();
    await go();
    assert.deepEqual(asked(), [LENGTH]);
    for (const left of [false, true]) {
      sent = [];
      page.toastBox.textContent = '';
      [hold.options, go] = held();
      refusal.options = 'Nie ma połączenia.';
      await arrive();
      if (left) leave();
      await go();
      assert.deepEqual([asked(), page.toastBox.textContent], [[LENGTH], left ? '' : 'Nie ma połączenia.']);
      leave();
    }
  });

  test('„Poluj 3 razy”: the player stays, so the threat comes once they have all ended, and not between them', async () => {
    await arrive();
    sent = [];
    tap('Poluj 3 razy');
    await quiet();
    assert.deepEqual([dialog.open, opened], [true, []]);
    assert.deepEqual(sent.filter((one) => /quick|options/.test(one)), [...Array(3).fill('POST /api/hunts/quick'), ...[LENGTH, LAND, ALL].map((one) => `GET /api/hunts/options?${one}`)]);
    assert.deepEqual([gauge(), safer().length], ['Zagrożenie przy 15 minwysokie', 1]);
  });

  test('a hunt refused: what was not asked for while it ran is asked for as it ends', async () => {
    // The first answer comes while the hunt is on its way.
    const [options, answer] = held();
    hold.options = options;
    await arrive();
    const [quick, refuse] = held();
    hold.quick = quick;
    refusal.quick = 'Nie masz już Szybkich Polowań.';
    tap('Szybkie Polowanie');
    await quiet();
    hold.options = null;
    await answer();
    view.tick(Date.now());
    await quiet();
    assert.deepEqual([asked(), gauge(), safer()], [[LENGTH], 'Zagrożenie przy 15 minwysokie', []]);
    await refuse();
    assert.equal(page.toastBox.textContent, 'Nie masz już Szybkich Polowań.');
    // The land's answer has every length of this place too.
    view.tick(Date.now());
    await quiet();
    assert.deepEqual([asked(), safer().length, opened], [[LENGTH, LAND], 1, []]);
  });
});
