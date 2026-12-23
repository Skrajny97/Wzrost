// „Wzrośnie: …” on the Statystyki (src/client/screens/stats.js, gainWords):
// what the points chosen and not given yet will raise. A gain above zero is
// never written as zero: one point at the 25th level read „Wzrośnie: unik
// +0% · przebicie pancerza +0% · szybkość +0” (the audit of 23.12.2026).

import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();
let gainWords;
let formatNotZero;
let formatDecimal;
let formatNumber;
before(async () => {
  await page.ready;
  ({ gainWords } = await import('../src/client/screens/stats.js'));
  ({ formatNotZero, formatDecimal, formatNumber } = await import('../src/client/format.js'));
});

describe('what the points chosen will raise', () => {
  test('a small gain is written with its first digit, never as zero', () => {
    const line = gainWords({ dodge: 0.0004, armorPierce: 0.00031, speed: 0.004, maxHp: 0.4, mana: 0.3 });
    assert.ok(line.startsWith('Wzrośnie: '), line);
    for (const part of line.slice('Wzrośnie: '.length).split(' · ')) assert.match(part, /[1-9]/, part);
    assert.match(line, /unik \+0,04%/);
    assert.match(line, /przebicie pancerza \+0,03%/);
    assert.match(line, /szybkość \+0,004/);
    assert.match(line, /maks\. HP \+0,4/);
  });

  test('a usual gain reads as before', () => {
    assert.equal(gainWords({ maxHp: 620, regen: 0.8 }), 'Wzrośnie: maks. HP +620 · regeneracja +0,8 HP/min');
    assert.equal(gainWords({ damage: 0.123, crit: 0.0149 }), 'Wzrośnie: obrażenia +12,3% · trafienie krytyczne +1,5%');
    assert.equal(gainWords({ dodge: 0.001 }), 'Wzrośnie: unik +0,1%');
  });

  test('nothing to raise gives no line, and zero stays zero', () => {
    assert.equal(gainWords({}), null);
    assert.equal(gainWords({ maxHp: 0, dodge: 0 }), null);
    assert.equal(gainWords(undefined), null);
    assert.equal(formatNotZero(0, formatDecimal), '0');
    assert.equal(formatNotZero(0.04, formatDecimal), '0,04');
    assert.equal(formatNotZero(0.4, formatNumber), '0,4');
    assert.equal(formatNotZero(12.34, formatDecimal), '12,3');
  });
});
