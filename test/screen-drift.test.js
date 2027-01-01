// What is fixed to the screen kept in its place in Safari on an iPhone (src/client/
// screen-drift.js; a player's pictures, 1.01.2027): when it is moved down, and by how much.
// The numbers are those of Safari in Apple's simulators of iOS 18 and 26.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { driftOf } from '../src/client/screen-drift.js';

const WHOLE = 2625;
const page = { height: 760, whole: WHOLE };
const seen = (over = {}) => ({ height: 760, offsetTop: 0, pageTop: 300, scale: 1, ...over });
const keyboard = { height: 481.7, offsetTop: 278.3 };

test('nothing is moved while nothing is wrong', () => {
  assert.equal(driftOf(seen(), page), null);
  // A part of a pixel, as Safari tells while the page is scrolled.
  assert.equal(driftOf(seen({ offsetTop: 0.3 }), page), null);
  // A keyboard in use, and a page zoomed by the fingers.
  assert.equal(driftOf(seen(keyboard), { ...page, writing: true }), null);
  assert.equal(driftOf(seen({ height: 380, offsetTop: 150, scale: 2 }), page), null);
  // Safari's own bars come and go in both at once, and iOS 26 leaves 24 px at the bottom.
  assert.equal(driftOf(seen({ height: 842 }), { ...page, height: 842 }), null);
  assert.equal(driftOf(seen({ height: 736, offsetTop: 24 }), page), null);
  // Past the page's end, where the game's own scrolling or the finger takes it for a moment.
  assert.equal(driftOf(seen({ offsetTop: 760, pageTop: WHOLE }), page), null);
});

test('the window of the fixed things left behind: down by as much as the two differ', () => {
  assert.equal(driftOf(seen({ offsetTop: 196 }), page), 196);
  assert.equal(driftOf(seen({ offsetTop: 257.4, pageTop: 1400 }), page), 257);
  // And with the game drawn at a size of the player's own.
  assert.equal(driftOf(seen({ offsetTop: 196, scale: 0.9 }), { ...page, drawn: 0.9 }), 196);
  assert.equal(driftOf(seen({ offsetTop: 196, scale: 1.4 }), { ...page, drawn: 0.9 }), null);
});

test('a keyboard gone that Safari still counts: to the bottom of the screen, not over where it was', () => {
  assert.equal(driftOf(seen(keyboard), page), 278);
  assert.equal(driftOf(seen({ ...keyboard, offsetTop: 120.6 }), page), 121);
  // Scrolled back up, all stands where it should, and it is still watched.
  assert.equal(driftOf(seen({ ...keyboard, offsetTop: -0.3 }), page), 0);
});
