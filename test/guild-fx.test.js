// The effects of the Oblężenia's, the Podbój's and the Laboratorium's
// actions (GUILD_FX; src/client/guild-fx.js; DECISIONS.md, "Efekty Oblężeń
// i Podboju" and "Efekty w innych modułach", 1): the page learns of them
// from the game's content only where they are on, with the board, and what
// each effect shows is worked out from the answers
// (src/client/guild-fx-plan.js).

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { chestPieces, donationChange, duelEffect, endOutcome, sameMark, siegeMark, siegeNews, strikeEffect, technologyChange } from '../src/client/guild-fx-plan.js';
import { useServer } from './helpers/server.js';

for (const [vars, on] of [
  [{ GUILD_BOARD: 'on' }, false],
  [{ GUILD_BOARD: 'on', GUILD_FX: 'on' }, true],
  [{ GUILD_FX: 'on' }, false],
]) {
  describe(`the guild's effects with ${JSON.stringify(vars)}`, () => {
    const { call } = useServer(vars);
    test(on ? 'are on for the page' : 'are off for the page', async () => {
      const { status, data } = await call('GET', '/api/content');
      assert.equal(status, 200);
      assert.equal(data.guildFx, on);
    });
  });
}

test('a donation fills the bars it raised and tells when it finished the machine', () => {
  const before = { ready: false, progress: { wood: [1000, 3000], 'iron-ore': [600, 1200] } };
  assert.deepEqual(donationChange(before, { ready: false, progress: { wood: [1000, 3000], 'iron-ore': [900, 1200] } }), {
    resources: [{ resource: 'iron-ore', index: 1, from: 0.5, to: 0.75, have: { from: 600, to: 900 }, need: 1200, added: 300 }],
    built: false,
  });
  const built = donationChange(before, { ready: true, progress: { wood: [3000, 3000], 'iron-ore': [1200, 1200] } });
  assert.equal(built.built, true);
  assert.deepEqual(
    built.resources.map((one) => one.resource),
    ['wood', 'iron-ore'],
  );
  assert.equal(donationChange(before, before), null);
  assert.equal(donationChange(null, before), null);
});

describe("a donation to a technology of the Laboratorium (Efekty w innych modułach, 1)", () => {
  const tech = (level, next) => ({ level, resource: { id: 'wood' }, next });
  const at = (gold, resource, cost = [8000, 600]) => ({ level: 0, cost: { gold: cost[0], resource: cost[1] }, collected: { gold, resource } });

  test('fills the bars it fed from where they stood', () => {
    const change = technologyChange(tech(0, at(2000, 100)), tech(0, at(7000, 100)), { gold: 5000 });
    assert.deepEqual(change, {
      bars: [
        { kind: 'gold', fed: true, from: 0.25, to: 0.875, have: { from: 2000, to: 7000 }, need: 8000 },
        { kind: 'resource', fed: false, from: 100 / 600, to: 100 / 600, have: { from: 100, to: 100 }, need: 600 },
      ],
      raised: false,
      top: false,
      level: 0,
      resource: 'wood',
    });
  });

  test('a level reached: both bars to their end, then the next level from what was carried over', () => {
    const change = technologyChange(tech(0, at(8000, 100)), tech(1, at(0, 0, [16000, 1200])), { resource: 500 });
    assert.equal(change.raised, true);
    assert.equal(change.top, false);
    assert.equal(change.level, 1);
    assert.deepEqual(change.bars[1], { kind: 'resource', fed: true, from: 100 / 600, to: 1, have: { from: 100, to: 600 }, need: 600, anew: { from: 0, to: 0, have: { from: 0, to: 0 }, need: 1200 } });
    assert.deepEqual(change.bars[0].anew, { from: 0, to: 0, have: { from: 0, to: 0 }, need: 16000 });
  });

  test('the top level reached: no bars after it', () => {
    const change = technologyChange(tech(29, at(8000, 100)), tech(30, null), { resource: 500 });
    assert.equal(change.top, true);
    assert.equal(change.level, 30);
    assert.equal(change.bars[0].anew, null);
    assert.equal(change.bars[1].anew, null);
  });

  test('nothing where nothing changed, or no technology before or after', () => {
    assert.equal(technologyChange(tech(0, at(2000, 100)), tech(0, at(2000, 100)), {}), null);
    assert.equal(technologyChange(tech(30, null), tech(30, null), { gold: 100 }), null);
    assert.equal(technologyChange(null, tech(0, at(0, 0))), null);
    assert.equal(technologyChange(tech(0, at(0, 0)), null), null);
  });
});

test("a siege's end and the Sala Narad's duels are a win or a loss for the side shown", () => {
  assert.equal(endOutcome('attack', 'taken'), 'win');
  assert.equal(endOutcome('defend', 'taken'), 'loss');
  assert.equal(endOutcome('attack', 'held'), 'loss');
  assert.equal(endOutcome('defend', 'held'), 'win');
  assert.equal(endOutcome('attack', 'void'), null);
});

describe("a siege's news since this device's last look", () => {
  const siege = (changes = {}) => ({
    startsAt: 1000,
    state: 'going',
    ring: 1,
    results: null,
    hall: null,
    end: null,
    sections: { gate: { durability: 100 }, 'west-wall': { durability: 100 }, 'east-wall': { durability: 100 }, 'north-tower': { durability: 100 } },
    ...changes,
  });

  test('none on the first look at a siege, nor at another siege than the one marked', () => {
    assert.equal(siegeNews(siege(), null, 'attack', 3), null);
    assert.equal(siegeNews(siege({ startsAt: 2000 }), siegeMark(siege()), 'attack', 3), null);
  });

  test('none where nothing changed', () => {
    const now = siege({ results: { turn: 2, rows: [{ section: 'gate', outcome: 'damage', change: 10 }] } });
    assert.equal(siegeNews(now, siegeMark(now), 'attack', 3), null);
    assert.ok(sameMark(siegeMark(now), siegeMark(now)));
    assert.ok(!sameMark(null, siegeMark(now)));
  });

  test("a new turn's sections with their durability before and after it", () => {
    const seen = siegeMark(siege({ results: { turn: 1, rows: [] } }));
    const now = siege({
      sections: { gate: { durability: 0 }, 'west-wall': { durability: 64 }, 'east-wall': { durability: 90 }, 'north-tower': { durability: 100 } },
      results: {
        turn: 2,
        rows: [
          { section: 'gate', outcome: 'broken', change: 30 },
          { section: 'west-wall', outcome: 'damage', change: 16 },
          { section: 'east-wall', outcome: 'repair', change: 5 },
          { section: 'north-tower', outcome: 'held', change: 0 },
        ],
      },
    });
    assert.deepEqual(siegeNews(now, seen, 'attack', 3), {
      rows: [
        { section: 'gate', outcome: 'broken', from: 30, to: 0 },
        { section: 'west-wall', outcome: 'damage', from: 80, to: 64 },
        { section: 'east-wall', outcome: 'repair', from: 85, to: 90 },
      ],
      rings: [],
      end: null,
      hall: null,
    });
  });

  test('the rings fallen since, every one once the fort is taken, and the end for the side shown', () => {
    const seen = siegeMark(siege());
    assert.deepEqual(siegeNews(siege({ ring: 2 }), seen, 'attack', 3).rings, [1]);
    const taken = siegeNews(siege({ ring: 3, state: 'ended', end: { result: 'taken' } }), seen, 'defend', 3);
    assert.deepEqual(taken.rings, [1, 2, 3]);
    assert.equal(taken.end, 'loss');
  });

  test("the Sala Narad's new duels, once", () => {
    const seen = siegeMark(siege({ ring: 3, hall: { last: null } }));
    const now = siege({ ring: 3, hall: { last: { turn: 9, result: 'won' } } });
    assert.equal(siegeNews(now, seen, 'defend', 3).hall, 'win');
    assert.equal(siegeNews(now, siegeMark(now), 'defend', 3), null);
  });
});

test("a strike's effect: its kind, its damage and the guardian's bar before and after", () => {
  assert.deepEqual(strikeEffect({ hp: 800, maxHp: 1000 }, { damage: 300, hp: 500, maxHp: 1000, taken: false, kind: 'strike' }), {
    kind: 'strike',
    damage: 300,
    from: 0.8,
    to: 0.5,
    hp: { from: 800, to: 500 },
  });
  assert.equal(strikeEffect({ hp: 800, maxHp: 1000 }, { damage: 300, hp: 500, maxHp: 1000, taken: false, kind: 'undercut' }).kind, 'undercut');
  assert.equal(strikeEffect({ hp: 0, maxHp: 1000 }, { damage: 0, hp: 0, maxHp: 1000, taken: true }).kind, 'capture');
});

test("a duel's effect: the territory taken, the echo broken or standing", () => {
  assert.equal(duelEffect({ result: 'win', taken: true }).kind, 'capture');
  assert.equal(duelEffect({ result: 'win', taken: false }).kind, 'broken');
  assert.equal(duelEffect({ result: 'loss', taken: false }).kind, 'held');
  assert.equal(duelEffect({ result: 'draw', taken: false }).kind, 'held');
});

test("a chest's pieces: the gold first, then the goods, five at most", () => {
  assert.deepEqual(chestPieces({ gold: 120, resources: { wood: 40 }, materials: { leather: 2 }, herbs: { mint: 0 } }), [
    { kind: 'gold' },
    { kind: 'resource', id: 'wood' },
    { kind: 'material', id: 'leather' },
  ]);
  assert.equal(chestPieces({ gold: 1, resources: { a: 1, b: 1, c: 1, d: 1, e: 1 } }).length, 5);
  assert.deepEqual(chestPieces(null), []);
});
