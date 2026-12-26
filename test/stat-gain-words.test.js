// „Wzrośnie: …” on the Statystyki (src/client/screens/stats.js, gainWords):
// what the points chosen and not given yet will raise. A gain above zero is
// never written as zero: one point at the 25th level read „Wzrośnie: unik
// +0% · przebicie pancerza +0% · szybkość +0” (the audit of 23.12.2026).

import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();
let gainWords;
let gainsOf;
let formatNotZero;
let formatDecimal;
let formatNumber;
before(async () => {
  await page.ready;
  ({ gainWords, gainsOf } = await import('../src/client/screens/stats.js'));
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

  test('a usual gain has two decimals, the HP none', () => {
    assert.equal(gainWords({ maxHp: 620, regen: 0.8 }), 'Wzrośnie: maks. HP +620 · regeneracja +0,80 HP/min');
    assert.equal(gainWords({ damage: 0.123, crit: 0.0149 }), 'Wzrośnie: obrażenia +12,30% · trafienie krytyczne +1,49%');
    assert.equal(gainWords({ dodge: 0.001 }), 'Wzrośnie: unik +0,10%');
  });

  // A player's film, 26.12.2026: 2 to 13 points read +0,03%, +0,04%, +0,1%,
  // +0,3%, +0,5%, +0,5%, +0,6% and +0,6%.
  test('every point chosen shows in the line', () => {
    for (const each of [0.00057, 0.0001, 0.00005, 0.0021]) {
      const lines = Array.from({ length: 20 }, (_, n) => gainWords({ damage: each * (n + 1) }, n + 1));
      assert.equal(new Set(lines).size, 20, lines.join(' '));
    }
    assert.deepEqual([1, 2, 3, 4].map((n) => gainWords({ damage: 0.00057 * n }, n)), ['0,06', '0,11', '0,17', '0,23'].map((value) => `Wzrośnie: obrażenia +${value}%`));
  });

  test('until the next answer comes each more point counts by the last one', () => {
    const answer = { points: 4, gains: { damage: 0.004, maxHp: 19, potions: 0.01 }, each: { damage: 0.001, maxHp: 4.7 } };
    assert.equal(gainsOf(undefined, 1), null);
    assert.equal(gainsOf(answer, 4), answer.gains);
    const more = gainsOf(answer, 7);
    assert.ok(Math.abs(more.damage - 0.007) < 1e-12);
    assert.equal(gainWords(more, 7), 'Wzrośnie: obrażenia +0,70% · maks. HP +33 · mikstury leczenia i many +1,00%');
    assert.equal(gainWords(gainsOf(answer, 1), 1), 'Wzrośnie: obrażenia +0,10% · maks. HP +5 · mikstury leczenia i many +1,00%');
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
