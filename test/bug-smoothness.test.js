// The line on how smoothly the game runs that goes with "Zgłoś błąd"
// (3069 A, src/client/smoothness-words.js): what was counted, the animations
// and the phone, in Polish for the author, short enough to go whole.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

globalThis.localStorage = { getItem: () => null, setItem() {} };
const { smoothLine } = await import('../src/client/smoothness-words.js');
const look = (at, fps, screen = 'walka') => ({ at, fps, screen });

describe('the line in "Zgłoś błąd"', () => {
  const facts = { smooth: { usual: 58, slowest: look(0, 31.4), pauses: 4, longest: 1234, looks: 20 }, motion: 'saving', device: 'iPhone, iOS 18.6, Safari 26.1', app: false, size: '390 × 844 (×3)' };
  test('says what was counted, the animations and the phone', () => {
    assert.equal(
      smoothLine(facts),
      'Klatki na sekundę w ostatnich minutach: zwykle 58, najmniej 31 (walka). Dłuższe pauzy: 4, najdłuższa 1,2 s. Animacje oszczędne. iPhone, iOS 18.6, Safari 26.1, ekran 390 × 844 (×3)',
    );
    assert.equal(smoothLine({ ...facts, smooth: null, motion: 'on', device: '', size: '' }), 'Klatek na sekundę gra jeszcze nie policzyła. Animacje pełne.');
    assert.match(smoothLine({ ...facts, smooth: { ...facts.smooth, pauses: 0, longest: 0 } }), /Bez dłuższych pauz\./);
  });
  test('is short enough to go whole with the rest', () => {
    assert.ok(smoothLine(facts).length < 250);
  });
});
