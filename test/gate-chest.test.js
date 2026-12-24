// The opening of a chest of the Brama Wypraw (src/client/gate-chest-fx.js;
// DECISIONS.md, "Brama Wypraw: tydzień bossów"): when each of its parts
// plays (gate-chest-plan.js), how large its chest stands, and its pictures.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

import { GATE_CHESTS, gateArt } from '../src/client/art.js';
import { RARITY_RANKS, chestScale, gateChestPlan, rarityRank } from '../src/client/gate-chest-plan.js';

const rarities = JSON.parse(readFileSync(new URL('../data/rarities.json', import.meta.url), 'utf8'));

describe("the opening's parts in turn", () => {
  test('the rarities stand in the order of the game', () => {
    assert.deepEqual(
      RARITY_RANKS,
      rarities.map((rarity) => rarity.id),
    );
    assert.equal(rarityRank('divine'), 6);
    assert.equal(rarityRank(undefined), 0);
  });

  test('the chest comes, trembles, bursts, its gold and goods come out, and the item last and alone', () => {
    const plan = gateChestPlan({ pieces: 4, rarity: 'legendary', weekly: true });
    assert.ok(plan.arrive < plan.burst && plan.burst < plan.gold.start);
    assert.equal(plan.pieces.length, 4);
    plan.pieces.forEach((piece, index) => assert.ok(piece.start > (plan.pieces[index - 1]?.start ?? plan.burst)));
    const last = plan.pieces.at(-1);
    // It leaves the chest as the last of the goods settles in its place.
    assert.ok(plan.item.start >= last.start + last.flight - 80);
    assert.ok(plan.item.lands < plan.total);
  });

  test('about two and a half seconds without an item, some three with an epic one', () => {
    const plain = gateChestPlan({ pieces: 3 });
    assert.equal(plain.item, null);
    assert.ok(plain.total >= 2400 && plain.total <= 2800, `${plain.total}`);
    const epic = gateChestPlan({ pieces: 3, rarity: 'epic' });
    assert.ok(epic.total > plain.total && epic.total <= 3500, `${epic.total}`);
  });

  test('the rarer the item the longer its moment, and never over four and a half seconds', () => {
    const totals = ['epic', 'legendary', 'mythic', 'divine'].map((rarity) => gateChestPlan({ pieces: 9, rarity, weekly: true }).total);
    totals.forEach((total, index) => assert.ok(index === 0 || total > totals[index - 1], `${totals}`));
    assert.ok(totals.at(-1) <= 4500, `${totals}`);
  });

  // The browser refuses a motion whose moments go back: a chest with little
  // in it, the second in a row, would have opened with nothing to see.
  test("the light's moments never go back, however little the chest holds", () => {
    for (const pieces of [0, 1, 2, 3, 9])
      for (const rarity of [null, 'common', 'epic', 'divine'])
        for (const weekly of [false, true])
          for (const empty of [false, true])
            for (const quick of [false, true]) {
              const plan = gateChestPlan({ pieces, rarity, weekly, empty, quick });
              const moments = [0, plan.arrive, plan.burst, plan.burst + 90, plan.glare, plan.dims, plan.total];
              moments.forEach((moment, index) => assert.ok(index === 0 || moment >= moments[index - 1], `${JSON.stringify({ pieces, rarity, weekly, empty, quick })}: ${moments}`));
            }
  });

  test('many goods take no longer than a few', () => {
    const few = gateChestPlan({ pieces: 6 }).total;
    assert.ok(gateChestPlan({ pieces: 14 }).total <= few + 1);
    assert.ok(gateChestPlan({ pieces: 0 }).total <= few);
  });

  test('an empty chest is shorter, and from the second in a row all of it but the moment of a legendary item', () => {
    const whole = gateChestPlan({ pieces: 3 });
    assert.ok(gateChestPlan({ empty: true }).total < gateChestPlan({}).total);
    const quick = gateChestPlan({ pieces: 3, quick: true });
    assert.ok(quick.total <= whole.total * 0.6, `${quick.total}`);
    assert.ok(gateChestPlan({ pieces: 3, rarity: 'epic', quick: true }).total <= 2000);
    const slow = gateChestPlan({ pieces: 3, rarity: 'mythic' }).item;
    const next = gateChestPlan({ pieces: 3, rarity: 'mythic', quick: true }).item;
    assert.deepEqual([next.rise, next.hang, next.fall], [slow.rise, slow.hang, slow.fall]);
  });

  test('a great chest of a round number has a second act: its card, the item of that number, then the rest one by one', () => {
    for (const rarity of [null, 'epic', 'divine'])
      for (const quick of [false, true])
        for (const round of [{ rarity: 'mythic', rows: 1 }, { rarity: 'divine', rows: 2 }, { rarity: 'legendary' }, { rows: 2 }]) {
          const first = gateChestPlan({ pieces: 3, rarity, weekly: true, quick });
          const plan = gateChestPlan({ pieces: 3, rarity, weekly: true, quick, round });
          const say = JSON.stringify({ rarity, quick, round });
          // The first act stays as it is, and is over before the second one.
          assert.deepEqual({ ...plan, round: null, total: first.total }, first, say);
          assert.ok(plan.round.start > (first.item?.lands ?? first.pieces.at(-1).start), say);
          assert.equal(Boolean(plan.round.item), Boolean(round.rarity), say);
          const moments = [plan.round.start, plan.round.start + plan.round.stamp, ...(plan.round.item ? [plan.round.item.start, plan.round.item.lands] : []), ...plan.round.rows, plan.total];
          moments.forEach((moment, index) => assert.ok(index === 0 || moment >= moments[index - 1], `${say}: ${moments}`));
          assert.equal(plan.round.rows.length, round.rows ?? 0, say);
          // Whole for the second chest in a row too, and never over three and a half seconds.
          assert.ok(plan.total - plan.round.start <= 3500, `${say}: ${plan.total - plan.round.start}`);
        }
    assert.equal(gateChestPlan({ pieces: 3 }).round, null);
  });
});

describe('the chest large', () => {
  const art = GATE_CHESTS.day;

  test("each of its pixels a whole number of the screen's", () => {
    for (const ratio of [1, 1.5, 2, 2.625, 3]) {
      for (let height = 60; height < 500; height += 7) {
        const scale = chestScale(art, { width: 366, height }, { ratio, most: 2 });
        const dots = scale * ratio;
        assert.ok(scale === 1 || Math.abs(dots - Math.round(dots)) < 1e-6, `${ratio} ${height} ${scale}`);
        assert.ok(scale >= 1 && scale <= 2);
        assert.ok(scale === 1 || art.height * scale <= height);
      }
    }
  });

  test('its pictures, shut, breaking with light and open, are all there, of one size', () => {
    for (const { id, width, height, seam, mouth } of Object.values(GATE_CHESTS)) {
      for (const state of ['closed', 'crack', 'open']) {
        const bytes = readFileSync(new URL(`../src/client${gateArt(`${id}-${state}`)}`, import.meta.url));
        assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [width, height], `${id}-${state}`);
      }
      assert.ok(mouth < seam && seam < height);
    }
  });
});
