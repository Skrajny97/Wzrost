// The Jednoręki bandyta in the Salon Gier (#350; the author, 15.12.2026:
// „wizerunki stworów z typowymi zasadami dla jednorękiego bandyty i
// względnie niską szansą na wygraną z możliwością gry wyłącznie złotem i do
// wygrania odpowiednio skalowanymi nagrodami złota w zależności od stawki i
// ustawienia jednorękiego bandyty”): three reels of creatures' pictures,
// 1, 3 or 5 lines, a stake per line up to an hour of exploring's gold at the
// character's level; a line of three of one creature wins the stake times
// its prize, Żmij standing for any, and on average the machine gives back
// less than it takes. The Salon's API spins it in casino.test.js.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  banditBlock,
  banditChances,
  banditHitChance,
  banditReturn,
  banditStakes,
  banditSymbols,
  banditWindow,
  banditWins,
  exploringHourGold,
  lineWin,
  spinBandit,
} from '../src/engine/index.js';
import { content } from './helpers/content.js';

const { bandit } = content.settlement.casino;

describe('the Jednoręki bandyta in the engine', () => {
  test('seven creatures from the cheapest, Żmij the wild with the top prize, on three strips of 33 with each creature as often on each', () => {
    const symbols = banditSymbols(content);
    assert.deepEqual(
      symbols.map((one) => [one.monster, one.pays]),
      [
        ['giant-rat', 6],
        ['fox', 8],
        ['stag', 11],
        ['strzyga', 23],
        ['basilisk', 46],
        ['goldmane', 85],
        ['zmij', 300],
      ],
    );
    assert.deepEqual(
      symbols.filter((one) => one.wild).map((one) => one.monster),
      ['zmij'],
    );
    for (const one of symbols) assert.ok(content.monstersById[one.monster], one.monster);
    const counts = (strip) => Object.fromEntries(symbols.map((one) => [one.monster, strip.filter((picture) => picture === one.monster).length]));
    assert.equal(bandit.reels.length, 3);
    // The cheaper a creature, the more often it comes; one Żmij a reel
    // since 0.7.98 (#441), 33 places since 0.8.29 (#522).
    assert.deepEqual(counts(bandit.reels[0]), { 'giant-rat': 7, fox: 6, stag: 5, strzyga: 5, basilisk: 5, goldmane: 4, zmij: 1 });
    for (const strip of bandit.reels) {
      assert.equal(strip.length, 33);
      assert.deepEqual(counts(strip), counts(bandit.reels[0]));
      // No picture beside itself, round the strip.
      strip.forEach((picture, index) => assert.notEqual(picture, strip[(index + 1) % strip.length], `${index}`));
    }
  });

  test('a line wins in about one spin of 22 and gives back about 94 gold of every 100 (#522, the author: „Niech jednoręki bandyta oddaje 0,94 ze złotówki i niech ten wzrost wynika z szansy na trafienie - nie możliwych nagród”)', () => {
    assert.ok(Math.abs(banditHitChance(content) - 1623 / 35937) < 1e-12, String(banditHitChance(content)));
    // More often than the one spin of 24 of the 40 places (#441, #470).
    assert.ok(banditHitChance(content) > 2650 / 64000);
    const back = banditReturn(content);
    assert.ok(back > 0.935 && back < 0.945, String(back));
  });

  test("the chances are those of every stop of the three reels counted, on every line alike", () => {
    const n = bandit.reels[0].length;
    const total = n ** 3;
    for (const line of [0, 3]) {
      const tally = {};
      let hits = 0;
      let paid = 0;
      for (let a = 0; a < n; a += 1) {
        for (let b = 0; b < n; b += 1) {
          for (let c = 0; c < n; c += 1) {
            const window = banditWindow([a, b, c], content);
            const rows = bandit.lines[line];
            const found = lineWin(
              rows.map((row, reel) => window[reel][row]),
              content,
            );
            if (!found) continue;
            hits += 1;
            paid += found.pays;
            tally[found.monster] = (tally[found.monster] ?? 0) + 1;
          }
        }
      }
      assert.ok(Math.abs(hits / total - banditHitChance(content)) < 1e-12, `line ${line}`);
      assert.ok(Math.abs(paid / total - banditReturn(content)) < 1e-12, `line ${line}`);
      for (const one of banditChances(content)) assert.ok(Math.abs((tally[one.monster] ?? 0) / total - one.chance) < 1e-12, one.monster);
    }
  });

  test('Żmij stands for any creature and three of it take its own prize; two creatures on a line never win', () => {
    const won = (pictures) => lineWin(pictures, content)?.monster ?? null;
    assert.equal(won(['fox', 'fox', 'fox']), 'fox');
    assert.equal(won(['zmij', 'fox', 'fox']), 'fox');
    assert.equal(won(['fox', 'zmij', 'zmij']), 'fox');
    assert.equal(won(['zmij', 'zmij', 'zmij']), 'zmij');
    assert.equal(won(['fox', 'stag', 'fox']), null);
    assert.equal(won(['fox', 'zmij', 'stag']), null);
  });

  test('the lines: the middle row, then the top and the bottom rows, then the two diagonals; only the lines played count', () => {
    assert.deepEqual(bandit.lines, [
      [1, 1, 1],
      [0, 0, 0],
      [2, 2, 2],
      [0, 1, 2],
      [2, 1, 0],
    ]);
    assert.deepEqual(bandit.lineChoices, [1, 3, 5]);
    // Each reel's pictures from the top.
    const rows = [
      ['fox', 'stag', 'basilisk'],
      ['fox', 'stag', 'basilisk'],
      ['fox', 'zmij', 'basilisk'],
    ];
    assert.deepEqual(banditWins(rows, 1, content), [{ line: 0, monster: 'stag', pays: 11 }]);
    assert.deepEqual(banditWins(rows, 3, content), [
      { line: 0, monster: 'stag', pays: 11 },
      { line: 1, monster: 'fox', pays: 8 },
      { line: 2, monster: 'basilisk', pays: 46 },
    ]);
    assert.deepEqual(banditWins(rows, 5, content).length, 3);
    const diagonal = [
      ['fox', 'giant-rat', 'stag'],
      ['stag', 'fox', 'giant-rat'],
      ['giant-rat', 'stag', 'fox'],
    ];
    assert.deepEqual(banditWins(diagonal, 3, content), []);
    assert.deepEqual(banditWins(diagonal, 5, content), [{ line: 3, monster: 'fox', pays: 8 }]);
  });

  test('a spin: each reel stops at a place of its strip from the seed, the same for the same seed, and its lines take the stake times their prizes', () => {
    const one = spinBandit(5, 100, 'seed-1', content);
    assert.deepEqual(spinBandit(5, 100, 'seed-1', content), one);
    assert.equal(one.stops.length, 3);
    assert.deepEqual(one.window, banditWindow(one.stops, content));
    assert.deepEqual(one.wins, banditWins(one.window, 5, content));
    assert.equal(
      one.win,
      one.wins.reduce((sum, line) => sum + line.pays * 100, 0),
    );
    // Every place of every strip comes, and a line wins about as often as
    // its chance says.
    const seen = bandit.reels.map(() => new Set());
    const spins = 20000;
    let hits = 0;
    for (let index = 0; index < spins; index += 1) {
      const spin = spinBandit(1, 10, `spin-${index}`, content);
      spin.stops.forEach((stop, reel) => seen[reel].add(stop));
      if (spin.wins.length > 0) hits += 1;
    }
    for (const places of seen) assert.equal(places.size, 33);
    assert.ok(Math.abs(hits / spins - banditHitChance(content)) < 0.01, String(hits / spins));
  });

  test("the stakes per line go up to an hour of exploring's gold at the character's level, and the first always", () => {
    assert.deepEqual(banditStakes(1, content), [10]);
    assert.deepEqual(banditStakes(20, content), [10, 20, 50, 100, 200]);
    assert.deepEqual(banditStakes(100, content), [10, 20, 50, 100, 200, 500, 1000]);
    for (const level of [1, 5, 20, 50, 100, 150, 250, 400, 500]) {
      const stakes = banditStakes(level, content);
      const top = exploringHourGold(level, content);
      assert.deepEqual(stakes, bandit.stakes.slice(0, stakes.length));
      assert.ok(stakes.slice(1).every((stake) => stake <= top), String(level));
      const next = bandit.stakes[stakes.length];
      assert.ok(next === undefined || next > top, String(level));
    }
  });

  test('a spin needs one of the stakes, 1, 3 or 5 lines and the gold for the stake on every line', () => {
    const stakes = banditStakes(100, content);
    assert.equal(banditBlock(100, 5, { gold: 500, stakes }, content), null);
    assert.equal(banditBlock(100, 5, { gold: 499, stakes }, content).code, 'not_enough_gold');
    for (const stake of [0, 15, 2000, '100', null, 100.5]) assert.equal(banditBlock(stake, 1, { gold: 1e9, stakes }, content).code, 'invalid_stake', String(stake));
    for (const lines of [0, 2, 4, 6, '3', null]) assert.equal(banditBlock(100, lines, { gold: 1e9, stakes }, content).code, 'invalid_lines', String(lines));
  });
});
