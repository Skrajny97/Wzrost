// The phone's keyboard gone and Safari not knowing of it (src/client/keyboard-gone.js;
// a player's iPhone, 1.01.2027): when the fixed parts are moved down, and by how much.
// The numbers are those of Safari in Apple's simulator of iOS 18.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { driftOf } from '../src/client/keyboard-gone.js';

const page = { height: 760, offsetTop: 0, scale: 1 };
const shorter = { height: 481.7, offsetTop: 278.3, scale: 1 };

test('nothing is moved while nothing is wrong: no keyboard, one in use, Safari’s own bars, a page zoomed by the fingers', () => {
  assert.equal(driftOf(page, 760, false), null);
  assert.equal(driftOf(shorter, 760, true), null);
  // The bars come and go in both numbers at once, and the bar over a keyboard is no keyboard.
  assert.equal(driftOf({ ...page, height: 842 }, 842, false), null);
  assert.equal(driftOf({ ...page, height: 715 }, 760, false), null);
  assert.equal(driftOf({ height: 380, offsetTop: 150, scale: 2 }, 760, false), null);
});

test('a keyboard gone that the page still has: as far down as it is seen too low', () => {
  assert.equal(driftOf(shorter, 760, false), 278);
  assert.equal(driftOf({ ...shorter, offsetTop: 120.6 }, 760, false), 121);
  // Scrolled back up, the parts stand where they should, and it is still watched.
  assert.equal(driftOf({ ...shorter, offsetTop: -0.3 }, 760, false), 0);
  // And with the game drawn at a size of the player's own.
  assert.equal(driftOf({ height: 535, offsetTop: 309, scale: 0.9 }, 844, false, 0.9), 309);
  assert.equal(driftOf({ height: 535, offsetTop: 309, scale: 1.4 }, 844, false, 0.9), null);
});
