// The way of a guest through a Chata (src/client/house-way.js; DECISIONS.md, „Kto
// zajrzał do Chaty”), worked out beforehand, looked at every few ms in the house of each
// level: in and out by the door, on the floors of the rooms the house has, never in the
// air nor out of a wall, standing on both feet, and never slipping.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import animations from '../data/animations.json' with { type: 'json' };
import { HOUSE } from '../src/client/house-plan.js';
import { STEP, lengthOf, momentOf, walkedOf, wayThrough } from '../src/client/house-way.js';
import { content } from './helpers/content.js';

const { walk } = animations;
const levels = Array.from({ length: content.house.building.maxLevel }, (_, index) => index + 1);
const roomsAt = (level) => content.house.rooms.filter((room) => room.from <= level).map(({ id }) => id);
const boxOf = (id) => HOUSE.rooms[id].box;
const floorOf = (id) => boxOf(id)[1] + boxOf(id)[3] + 1;
const EACH = 20;
// Some ways of each kind: by turns the first stop of a room, the last, and both.
const chances = () => {
  let turn = 0;
  return [() => 0, () => 0.999, () => (turn = (turn + 0.37) % 1)];
};
const moments = (way) => Array.from({ length: Math.ceil(lengthOf(way) / EACH) }, (_, index) => momentOf(way, index * EACH));
const inside = (id, { x, floor }) => floor === floorOf(id) && x >= boxOf(id)[0] && x <= boxOf(id)[0] + boxOf(id)[2];

describe('a guest on his way through the Chata', () => {
  test('his steps are the walk’s own: a picture of it takes him as far as the ground goes back', () => {
    assert.equal(walk.walker.frames, 8);
    assert.equal(STEP, walk.pathSpeed / walk.walker.fps / 2);
  });

  test('he comes in by the door, stands in every room the house has to walk in, and leaves by the door', () => {
    for (const level of levels) {
      const rooms = walkedOf(roomsAt(level));
      assert.deepEqual(rooms, { 1: ['main'], 2: ['main'], 3: ['main', 'hunter'], 4: ['main', 'guest', 'hunter'], 5: ['main', 'guest', 'common', 'hunter'] }[level]);
      for (const random of chances()) {
        const way = wayThrough(roomsAt(level), { leaves: true, random });
        const seen = moments(way);
        const [first, last] = [seen[0], momentOf(way, lengthOf(way) - 1)];
        assert.deepEqual([first.alpha, first.open, last.alpha < 0.1, last.open], [0, true, true, true]);
        const door = HOUSE.layers.find(({ art }) => art === 'door-open-logs');
        for (const { x, floor } of [first, last]) assert.ok(floor === floorOf('main') && x > door.x + 6 && x < door.x + 22, `${x}`);
        const stood = new Set(way.filter(({ kind }) => kind === 'stand').flatMap((leg) => rooms.filter((id) => inside(id, leg))));
        assert.deepEqual([...stood].sort(), [...rooms].sort(), `level ${level}`);
        // Before it and after it he is not there, and nobody waits a minute for him.
        assert.deepEqual([momentOf(way, -1), momentOf(way, lengthOf(way))], [null, null]);
        assert.ok(lengthOf(way) < 60_000, `${lengthOf(way)} ms at level ${level}`);
      }
    }
  });

  test('he is seen on the floor of a room, between two rooms of a floor, or half behind an outer wall, and changes floors only behind one', () => {
    const reach = 37;
    for (const level of levels) {
      const rooms = walkedOf(roomsAt(level));
      for (const random of chances()) {
        const seen = moments(wayThrough(roomsAt(level), { leaves: true, reach, random }));
        for (const [index, now] of seen.entries()) {
          const floor = rooms.filter((id) => floorOf(id) === now.floor);
          assert.ok(floor.length > 0, `no floor at ${now.floor} at level ${level}`);
          const [left, right] = [Math.min(...floor.map((id) => boxOf(id)[0])), Math.max(...floor.map((id) => boxOf(id)[0] + boxOf(id)[2]))];
          assert.ok(now.x >= left - reach && now.x <= right + reach, `${now.x} at level ${level}`);
          const before = seen[index - 1];
          if (!before) continue;
          if (before.floor !== now.floor) assert.ok([before, now].every(({ x }) => x <= left - reach + 1 || x >= right + reach - 1), `${before.x} → ${now.x}`);
          // Never faster than he walks.
          assert.ok(Math.abs(now.x - before.x) <= (STEP / 140) * EACH * 1.01, `${before.x} → ${now.x}`);
        }
      }
    }
  });

  test('he stands with both feet on the ground, and his pictures follow the ground he has covered', () => {
    for (const random of chances()) {
      const way = wayThrough(roomsAt(5), { leaves: true, random });
      for (const leg of way) if (leg.kind !== 'walk') assert.equal(leg.picture, 2, leg.kind);
      for (const [index, leg] of way.entries()) {
        if (leg.kind !== 'walk') continue;
        const pictures = Math.abs(leg.to - leg.x) / STEP;
        const ends = (leg.picture + pictures) % 8;
        // To a stop he comes with a whole stride; behind a wall it does not matter.
        if (way[index + 1].kind !== 'away') assert.ok(Math.abs(ends - 2) < 1e-6 || Math.abs(ends - 10) < 1e-6, `${ends}`);
        assert.ok(Math.abs(leg.ms - pictures * 140) <= 0.5);
        assert.equal(leg.face, Math.sign(leg.to - leg.x));
      }
    }
  });

  test('one who stays goes round again from in front of the door, without coming in anew', () => {
    const first = wayThrough(roomsAt(5));
    const again = wayThrough(roomsAt(5), { again: true });
    const [last, next] = [first.at(-1), again[0]];
    assert.deepEqual([last.kind, last.x, last.floor, last.picture], ['stand', next.x, next.floor, next.picture]);
    assert.ok(![...first.slice(2), ...again].some(({ kind, open }) => kind === 'in' || kind === 'out' || open));
  });
});
