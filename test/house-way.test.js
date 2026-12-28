// The way of a guest through a Chata (src/client/house-way.js; DECISIONS.md, „Kto
// zajrzał do Chaty”), worked out beforehand, looked at every few ms in the house of each
// level: in and out by the door, on the floors of the rooms the house has, never in the
// air nor out of a wall, standing on both feet, and never slipping. And the names over the
// heads of the three who come on the host's return, which never lie over one another.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import animations from '../data/animations.json' with { type: 'json' };
import { HOUSE } from '../src/client/house-plan.js';
import { EACH, STEP, lengthOf, momentOf, slid, upsOf, walkedOf, wayThrough } from '../src/client/house-way.js';
import { content } from './helpers/content.js';

const { walk } = animations;
const levels = Array.from({ length: content.house.building.maxLevel }, (_, index) => index + 1);
const roomsAt = (level) => content.house.rooms.filter((room) => room.from <= level).map(({ id }) => id);
const boxOf = (id) => HOUSE.rooms[id].box;
const floorOf = (id) => boxOf(id)[1] + boxOf(id)[3] + 1;
const OFTEN = 20;
// Some ways of each kind: by turns the first stop of a room, the last, and both.
const chances = () => {
  let turn = 0;
  return [() => 0, () => 0.999, () => (turn = (turn + 0.37) % 1)];
};
const moments = (way) => Array.from({ length: Math.ceil(lengthOf(way) / OFTEN) }, (_, index) => momentOf(way, index * OFTEN));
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
          assert.ok(Math.abs(now.x - before.x) <= (STEP / 140) * OFTEN * 1.01, `${before.x} → ${now.x}`);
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

// The author's page shows three guests a return, 6.5 s apart.
describe('the names over the heads of three guests', () => {
  const [HIGH, BESIDE] = [20, 6];
  const at = (left, top, wide = 60, floor = 312) => ({ floor, box: [left, top, left + wide, top + HIGH] });
  const flat = (turns, place) => Array.from({ length: turns }, () => place);

  test('the first stays in its place, one near it goes over it and a third over both; one apart or on another floor stays too', () => {
    const [first, second, third, apart, above] = upsOf([flat(40, at(0, 100)), flat(40, at(30, 96)), flat(40, at(-20, 104)), flat(40, at(120, 100)), flat(40, at(0, 100, 60, 240))], BESIDE);
    assert.deepEqual([first[0], second[0], third[0], apart[0], above[0]], [0, 18, 48, 0, 0]);
    // The boxes themselves: a line, two pixels, the next line.
    assert.deepEqual([100 - (96 - 18 + HIGH), 96 - 18 - (104 - 48 + HIGH)], [2, 2]);
  });

  test('it goes up before they meet, stays while they are near and for a moment’s parting, and comes down once they have parted', () => {
    // Near in the turns 40 to 80 and 95 to 100, and from 300 on.
    const near = (turn) => (turn >= 40 && turn < 80) || (turn >= 95 && turn < 100) || turn >= 300;
    const [, ups] = upsOf([flat(320, at(0, 100)), Array.from({ length: 320 }, (_, turn) => at(near(turn) ? 50 : 90, 100))], BESIDE);
    const changes = ups.flatMap((up, turn) => (turn > 0 && up !== ups[turn - 1] ? [[turn, up]] : []));
    assert.deepEqual(changes, [[35, 22], [101, 0], [295, 22]]);
    // On its way it slides, most of the way by the time they meet; coming into sight it is there.
    assert.deepEqual([slid(null, 22, 16), slid(0, 0, 16), slid(21.7, 22, 16)], [22, 0, 22]);
    assert.ok(slid(0, 22, 4 * EACH) > 21 && slid(0, 22, 16) > 0 && slid(0, 22, 16) < 8 && slid(22, 0, 16) > 14);
  });

  test('in no return do two of them touch, and none goes up and down within a second, in the house of each level', () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const level of levels) {
      const rooms = walkedOf(roomsAt(level));
      const [left, right] = [Math.min(...rooms.map((id) => boxOf(id)[0])), Math.max(...rooms.map((id) => boxOf(id)[0] + boxOf(id)[2]))];
      for (const [px, wide] of [[1, 70], [1, 150], [2, 150]]) {
        for (let turn = 0; turn < 12; turn += 1) {
          const guests = [0, 1, 2].map((one) => ({ way: wayThrough(roomsAt(level), { leaves: true, reach: 26 + random() * 11, random }), rows: 48 + Math.floor(random() * 15), begins: one * 6500, up: null, changed: -1e6 }));
          const placeAt = ({ way, rows, begins }, ms) => {
            const now = momentOf(way, ms - begins);
            if (!now || now.alpha === 0) return null;
            const floor = rooms.filter((id) => floorOf(id) === now.floor).map(boxOf);
            if (!floor.some(([x]) => now.x > x) || !floor.some(([x, , across]) => now.x < x + across)) return null;
            const x = Math.max(0, Math.min((right - left) * px - wide, (now.x - left) * px - wide / 2));
            return at(x, (now.floor - rows - 3) * px - HIGH, wide, now.floor);
          };
          const end = 13_000 + lengthOf(guests[2].way);
          const ups = upsOf(guests.map((guest) => Array.from({ length: Math.ceil(end / EACH) + 1 }, (_, one) => placeAt(guest, one * EACH))), BESIDE * px);
          for (let ms = 0; ms < end; ms += 33) {
            const boxes = guests.flatMap((guest, index) => {
              const place = placeAt(guest, ms);
              const target = ups[index][Math.round(ms / EACH)];
              if (guest.up !== null && place && target !== guest.target) {
                assert.ok(ms - guest.changed > 1000, `level ${level}: changed again after ${ms - guest.changed} ms`);
                guest.changed = ms;
              }
              Object.assign(guest, { target, up: place && slid(guest.up, target, 33) });
              return place ? [[place.box[0], place.box[1] - guest.up, place.box[2], place.box[3] - guest.up]] : [];
            });
            for (const [index, one] of boxes.entries()) {
              for (const other of boxes.slice(index + 1)) assert.ok(one[0] >= other[2] || one[2] <= other[0] || one[1] >= other[3] || one[3] <= other[1], `level ${level}, ${wide} px, after ${ms} ms: ${one} and ${other}`);
            }
          }
        }
      }
    }
  });
});
