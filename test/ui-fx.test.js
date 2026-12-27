// The interface in motion (src/client/ui-fx.js, UI_FX; the author, 26.12.2026:
// „Trzeba też porobić animacje do Tablicy Zleceń i innych miejsc w Osadzie”),
// on just enough of a page (helpers/narrator-page.js): the gold of the top bar
// ends at its value whatever flies, nothing is left flying, a chest's gold
// waits for it to burst, and with the switch or „Animacje” off nothing moves.

import assert from 'node:assert/strict';
import { afterEach, before, beforeEach, describe, test } from 'node:test';

import { narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();
const later = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let fx;
let earned;
let earnings;
let motion;
let state;
let moves;
let gold;
let row;
let last = 0;

const element = (tag, className = '') => {
  const node = globalThis.document.createElement(tag);
  node.className = className;
  return node;
};
const picture = () => element('i', 'coin');
const show = (value) => fx.showPurse('gold', { element: gold, row, picture, value, format: (number) => `${number} zł` });
const flying = () => globalThis.document.body.find((node) => node.classList.contains('ui-bit'));
const delays = () => moves.filter((one) => one.options.delay !== undefined).map((one) => one.options.delay);

before(async () => {
  await page.ready;
  ({ state } = page);
  fx = await import('../src/client/ui-fx.js');
  earnings = await import('../src/client/earnings.js');
  earned = earnings.noteAnswer;
  motion = await import('../src/client/motion.js');
  // The page's own motion, over before it is asked of.
  globalThis.Node.prototype.animate = function animate(frames, options) {
    moves.push({ node: this, frames, options });
    return { finished: later(1) };
  };
  Object.defineProperty(globalThis.Node.prototype, 'firstElementChild', {
    get() {
      return this.children[0] ?? null;
    },
  });
});

beforeEach(() => {
  moves = [];
  state.content = { ...state.content, uiFx: true };
  motion.setMotion('on');
  gold = element('b');
  row = element('p');
  row.append(picture(), gold);
  globalThis.document.body.append(row);
  show((last = 250));
});

afterEach(() => row.remove());

describe('the gold of the top bar', () => {
  // First of all: for a moment after the answer of an action that brings gold,
  // more gold is its doing.
  test('what comes by itself is only written, whatever button was tapped (the author, 27.12.2026)', async () => {
    show(300);
    assert.equal(gold.textContent, '300 zł');
    // A deck saved while a sale brought gold.
    earned('/api/cards/deck');
    await fx.fromButton(element('button'), async () => show(12300));
    assert.equal(gold.textContent, '12300 zł');
    assert.equal(flying().length, 0);
    assert.equal(moves.length, 0);
  });

  test('the actions that bring gold are the claims, the sales, the chests and the fights, not what only changes something', () => {
    const { earnedNow } = earnings;
    const brings = (path) => {
      const clock = performance.now;
      const at = clock.call(performance) + 1e6 * (brings.count = (brings.count ?? 0) + 1);
      performance.now = () => at;
      earned(path);
      const now = earnedNow();
      performance.now = clock;
      return now;
    };
    for (const path of ['/api/hunts/claim', '/api/quests/claim-all', '/api/items/sell', '/api/items/12/sell', '/api/quests/chest', '/api/market/collect', '/api/settlement/arena/fight', '/api/settlement/herbalist', '/api/settlement/deliver', '/api/labyrinth/room', '/api/gift-code'])
      assert.equal(brings(path), true, path);
    for (const path of ['/api/cards/deck', '/api/items/12/equip', '/api/prefs', '/api/settlement/herbalist/buy', '/api/guild/chest/put', '/api/market/list', '/api/hunts', '/api/chat', '/api/cosmetics/wear', '/api/settlement/wanted', '/api/camp/collector', '/api/camp/build'])
      assert.equal(brings(path), false, path);
    // The player's own collecting from the Staw Midasa; the Zbieracz Systemu
    // collects by itself, and its gold comes with whatever the page asks next.
    assert.equal(brings('/api/camp/collect'), true);
  });

  test('the gold the Zbieracz Systemu collected comes with a refresh and only stands in its place', async () => {
    const { request } = await import('../src/client/api.js');
    const answers = globalThis.fetch;
    const clock = performance.now;
    performance.now = () => clock.call(performance) + 1e9;
    globalThis.fetch = async () => new Response(JSON.stringify({ character: { gold: 5250 } }), { status: 200 });
    try {
      const { character } = await request('GET', '/api/character');
      await fx.fromButton(element('button'), async () => show(character.gold));
      assert.equal(gold.textContent, '5250 zł');
      assert.equal(flying().length, 0);
      assert.equal(moves.length, 0);
      // Collected by the player's own tap, the coins fly.
      const mine = await request('POST', '/api/camp/collect', {});
      await fx.fromButton(element('button'), async () => show(mine.character.gold + 100));
      assert.ok(flying().length > 3);
      await later(60);
    } finally {
      globalThis.fetch = answers;
      performance.now = clock;
    }
  });

  test('what a button brought flies into it and is counted once it lands', async () => {
    const button = element('button', 'order-button');
    earned('/api/quests/claim');
    await fx.fromButton(button, async () => show(last + 14336));
    assert.equal(gold.textContent, '250 zł', 'not before the first coin is there');
    assert.ok(flying().length > 3);
    await later(60);
    assert.equal(gold.textContent, '14586 zł');
    assert.equal(flying().length, 0, 'nothing is left over the page');
  });

  test('a price flies out of it, to the button', async () => {
    await fx.fromButton(element('button'), async () => show(210));
    assert.equal(flying().length, 4);
    await later(60);
    assert.equal(gold.textContent, '210 zł');
  });

  test('a chest shakes first', async () => {
    earned('/api/quests/chest');
    await fx.fromButton(element('button', 'quest-chest'), async () => show(500));
    assert.ok(Math.min(...delays()) >= 400);
    moves = [];
    await later(60);
    await fx.fromButton(element('button'), async () => show(700));
    assert.equal(Math.min(...delays()), 0);
    await later(60);
  });

  for (const [what, off] of [
    ['UI_FX off', () => (state.content = { ...state.content, uiFx: false })],
    ['„Animacje” off', () => motion.setMotion('off')],
  ]) {
    test(`with ${what} the number is there at once and nothing moves`, async () => {
      off();
      earned('/api/quests/claim');
      await fx.fromButton(element('button'), async () => show(999));
      assert.equal(gold.textContent, '999 zł');
      assert.equal(flying().length, 0);
      assert.equal(moves.length, 0);
    });
  }
});

test('the tab just chosen hops, and one drawn again does not', () => {
  page.places.set('.nav:not([hidden]) .nav-item[aria-current="page"] .nav-icon', [element('span', 'nav-icon')]);
  fx.tabChosen('osada');
  moves = [];
  fx.tabChosen('osada');
  assert.equal(moves.length, 0);
  fx.tabChosen('postac');
  assert.equal(moves.length, 1);
});
