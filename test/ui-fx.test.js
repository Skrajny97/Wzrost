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
  // First of all: for a moment after a button's answer, what changes is its doing.
  test('what comes by itself is only counted', async () => {
    show(300);
    assert.equal(flying().length, 0);
    await later(60);
    assert.equal(gold.textContent, '300 zł');
  });

  test('what a button brought flies into it and is counted once it lands', async () => {
    const button = element('button', 'order-button');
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
