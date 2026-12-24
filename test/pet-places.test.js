// Where the pets stand on the way (src/client/pet-places.js; the author,
// 22.12.2026: „do 3 […] tak, by sobie te chowańce nie przeszkadzały i nie
// nachodziły na siebie jakoś przesadnie”): every three of the game's pets, on
// foot and on every mount, alone and with a full Drużyna, on a phone 320 px
// wide, on one of 390 and on a computer. What is drawn of a pet is measured
// on its own sheet here, so a new pet is checked by itself.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { petSpots, petsShown, ROOM } from '../src/client/pet-places.js';
import { alphaOf } from './helpers/png.js';

const data = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const { walk } = data('animations');
const { items, petsOnTrip } = data('cosmetics');
const styles = readFileSync(new URL('../src/client/styles.css', import.meta.url), 'utf8');

// The Walka scene's width on the phones and on a computer (tools/layout-check.cjs's sizes).
const WIDTHS = [288, 358, 712];
// The bottoms of the boxes over the scene's (styles.css, .scene-walk).
const bottom = (name) => Number(new RegExp(`--${name}-bottom: (\\d+)px`).exec(styles)[1]);
const FOOT = { width: walk.walker.size * walk.walker.scale, height: walk.walker.size * walk.walker.scale, riding: false, bottom: bottom('walker') };
const ride = (width, height) => ({ width: Math.round(width), height: Math.round(height), riding: true, bottom: bottom('ride') });
// A ride's box as the scene makes it (scenes.js, rideFigure): the mount without
// what its wings or its tail reach over the others (`reach`), and as much
// over it as the rider sits higher, the lowest and the highest of all.
const { rider } = walk;
const MOUNTS = Object.fromEntries(
  Object.entries(walk.mounts).flatMap(([id, { width, height, seats, reach = [0, 0], scale = 1 }]) => {
    const saddle = Math.min(...seats.map((seat) => Math.round(seat[1] * scale)));
    const above = Object.entries(rider.scales).map(([look, factor]) => {
      const box = look.startsWith('companion-') || rider.large.ids.includes(look) ? rider.large : rider;
      return Math.max(0, Math.ceil(((box.seat[1] * Math.round(box.height * factor)) / box.height) - (rider.nudge?.[look]?.[id]?.[1] ?? 0) * factor - saddle));
    });
    const boxes = [...new Set([Math.min(...above), Math.max(...above)])].map((most) => ride(Math.round(width * scale) - reach[0] - reach[1], Math.round(height * scale) + most));
    return boxes.map((box, index) => [index === 0 ? id : `${id}, a higher rider`, box]);
  }),
);

// What is drawn of each pet in its walking frames, all of them together:
// the columns and rows of its 64 px frame, and the lowest row of the first.
const PETS = items
  .filter((item) => item.kind === 'pet')
  .map(({ id, pet }) => {
    const { size, frames, file } = pet.walk;
    const drawn = { left: size, right: 0, top: size, bottom: 0 };
    alphaOf(file).forEach((row, y) =>
      row.forEach((alpha, x) => {
        if (alpha <= 40) return;
        const column = x % size;
        assert.ok(x < size * frames);
        drawn.left = Math.min(drawn.left, column);
        drawn.right = Math.max(drawn.right, column + 1);
        drawn.top = Math.min(drawn.top, y);
        drawn.bottom = Math.max(drawn.bottom, y + 1);
      }),
    );
    return { id, pet, drawn };
  });

const threes = PETS.flatMap((a) => PETS.filter((b) => b !== a).flatMap((b) => PETS.filter((c) => c !== a && c !== b).map((c) => [a, b, c])));
// How far each motion takes a pet from its spot (styles.css).
const REACH = { walk: 0, pace: 4, hop: 19 };
// What is drawn of the pet at its spot, from the scene's middle and bottom.
function box({ pet, drawn }, spot, figure) {
  const base = spot.from === 'figure' ? figure.bottom + spot.rise : spot.rise;
  const reach = REACH[spot.motion];
  return { left: spot.x + drawn.left - reach, right: spot.x + drawn.right + reach, low: base + pet.walk.size - drawn.bottom, high: base + pet.walk.size - drawn.top };
}
const over = (a, b) => ({ x: Math.min(a.right, b.right) - Math.max(a.left, b.left), y: Math.min(a.high, b.high) - Math.max(a.low, b.low) });
const own = (pets) => pets.map(({ pet }) => ({ pet, member: 0 }));

describe('the pets on the way', () => {
  test('one pet goes where it always went', () => {
    for (const { pet, id } of PETS) {
      for (const [figure, place] of [[FOOT, pet.foot], [MOUNTS.horse, pet.ride]]) {
        const [spot] = petSpots([{ pet, member: 0 }], { width: 358, figure });
        const x = (place.edge === 'front' ? figure.width / 2 : -figure.width / 2) + place.x;
        assert.deepEqual(
          [spot.x, spot.rise, spot.from, spot.motion, spot.lag, spot.heights],
          [x, place.bottom ?? figure.height - place.top - pet.walk.size, 'figure', pet.walk.fly ? 'fly' : pet.walk.roam ? 'roam' : 'walk', 0, undefined],
          id,
        );
      }
    }
  });

  test('three together keep apart and in the scene, on foot and on every mount, on every width', () => {
    assert.equal(petsOnTrip, 3);
    for (const figure of [FOOT, ...Object.values(MOUNTS)]) {
      for (const width of WIDTHS) {
        for (const pets of threes) {
          const what = `${pets.map(({ id }) => id).join(', ')}, ${figure.width} px, ${width} px`;
          const spots = petSpots(own(pets), { width, figure });
          const still = spots.map((spot, index) => ({ spot, box: spot.motion === 'fly' || spot.motion === 'roam' ? null : box(pets[index], spot, figure) })).filter((one) => one.box);
          for (const { box: each } of still) {
            // A tail's or a nose's tip may touch the edge beside the widest mounts.
            assert.ok(each.left >= -width / 2 - 8 && each.right <= width / 2 + 8, `${what}: out of the scene, ${each.left} to ${each.right}`);
            assert.ok(each.low >= 0 && each.high <= 192, `${what}: over or under the scene, ${each.low} to ${each.high}`);
          }
          still.forEach((a, index) =>
            still.slice(index + 1).forEach((b) => {
              // At the most a tail under another's paws.
              const { x, y } = over(a.box, b.box);
              assert.ok(x <= 24 || y <= 0, `${what}: ${x} × ${y} over each other`);
              if (a.spot.motion !== 'hop' && b.spot.motion !== 'hop') assert.ok(x <= 9 || y <= 0, `${what}: ${x} × ${y} over each other`);
            }),
          );
          // Never two at the same point of the same loop.
          assert.equal(new Set(spots.map((spot) => `${spot.motion} ${spot.lag}`)).size, 3, what);
        }
      }
    }
  });

  test('the third hides no more than the boots or the hooves, but for a tail', () => {
    for (const figure of [FOOT, ...Object.values(MOUNTS)]) {
      for (const pets of threes) {
        const spots = petSpots(own(pets), { width: 358, figure });
        const ground = spots.map((spot, index) => ({ spot, box: REACH[spot.motion] === undefined ? null : box(pets[index], spot, figure), top: pets[index].pet.foot.top })).filter((one) => one.box && one.top === undefined);
        const third = ground[2];
        if (third && third.spot.motion !== 'hop') assert.ok(third.box.high <= figure.bottom + 28, `${pets.map(({ id }) => id)}: ${third.box.high}`);
      }
    }
  });

  test('those in the air never meet: the wisps and the raven each at heights of their own; one alone there flies as before', () => {
    const rule = /\.scene-pet--fly \{([^}]*)\}/.exec(styles)[1];
    assert.deepEqual(['start', 'top', 'low'].map((place) => Number(new RegExp(`--fly-${place}: -(\\d+)px`).exec(rule)[1])), [72, 128, 40]);
    const by = (id) => PETS.find((one) => one.id === id);
    assert.equal(petSpots(own([by('wisp'), by('fox'), by('cat')]), { width: 358, figure: FOOT })[0].heights, undefined);
    const lines = [null, { half: 173, at: [110, 55, 0, -55, -110] }];
    for (const line of lines) {
      for (const [id, figure] of [['foot', FOOT], ...Object.entries(MOUNTS)]) {
        for (const pets of threes) {
          const spots = petSpots(own(pets), { width: 358, figure, line });
          const air = spots.flatMap((spot, index) => {
            const { pet, drawn } = pets[index];
            const over = (bottom) => [bottom + pet.walk.size - drawn.bottom, bottom + pet.walk.size - drawn.top];
            if (spot.heights) return [{ from: over(spot.heights[0])[0], to: over(spot.heights[1])[1], flies: true, still: spot }];
            if (spot.motion === 'fly') return [{ whole: true, flies: true, still: spot }];
            const head = pet.foot.top !== undefined;
            return head ? [{ from: over(spot.from === 'figure' ? figure.bottom + spot.rise : spot.rise)[0], to: over(spot.from === 'figure' ? figure.bottom + spot.rise : spot.rise)[1] }] : [];
          });
          const what = `${pets.map((each) => each.id).join(', ')}, ${id}${line ? ', in a line' : ''}: ${JSON.stringify(air.map(({ from, to }) => [from, to]))}`;
          assert.equal(air.some((each) => each.whole) && air.length > 1, false, what);
          air.forEach((one, index) => {
            if (one.whole) return;
            assert.ok(one.from >= 36 && one.to <= 194 && one.from < one.to, `${what} out of the sky`);
            for (const other of air.slice(index + 1)) if (one.flies || other.flies) assert.ok(one.from >= other.to - 2 || other.from >= one.to - 2, `${what} meet`);
          });
          const [a, b] = air.filter((each) => each.flies).map((each) => each.still);
          if (b) assert.deepEqual([Math.abs(a.lag - b.lag), Math.abs(a.x - b.x) >= 64], [8, true], what);
        }
      }
    }
  });

  // The exploration under way is seen from farther away on a phone (3437 B,
  // src/client/far-view.js), so there is more of the sky over everybody.
  test('in the higher sky of a scene seen from afar one that flies alone has all of it, and more of them still keep apart', () => {
    const by = (id) => PETS.find((one) => one.id === id);
    const scene = { width: 534, figure: MOUNTS.horse };
    const near = petSpots(own([by('wisp'), by('fox'), by('cat')]), scene)[0];
    assert.deepEqual(petSpots(own([by('wisp'), by('fox'), by('cat')]), { ...scene, sky: 96 })[0], { ...near, heights: [40, 224] });
    for (const pets of threes) {
      const spots = petSpots(own(pets), { ...scene, sky: 96 });
      const flying = spots.map((spot, index) => ({ spot, ...pets[index] })).filter(({ spot }) => spot.heights);
      const what = pets.map(({ id }) => id).join(', ');
      for (const { spot, pet } of flying) assert.ok(spot.heights[0] >= 24 && spot.heights[0] < spot.heights[1] && spot.heights[1] + pet.walk.size - 14 <= 288, `${what}: ${spot.heights}`);
      if (flying.length === 2) assert.ok(flying[0].spot.heights[0] >= flying[1].spot.heights[1] + 35, what);
      // Those on the ground and by the head stand as ever.
      const usual = petSpots(own(pets), scene);
      spots.forEach((spot, index) => spot.motion !== 'fly' && assert.deepEqual(spot, usual[index], what));
    }
  });

  test('with a Drużyna those on the ground go in a row before the boots, those by the head over their owner', () => {
    for (const [width, half, step] of [[288, 138, 37], [358, 173, 55], [712, 240, 88]]) {
      const line = { half, at: [2, 1, 0, -1, -2].map((slot) => slot * step) };
      for (const figure of [FOOT, MOUNTS.steed]) {
        for (const pets of threes) {
          const what = `${pets.map(({ id }) => id).join(', ')}, ${width} px`;
          const spots = petSpots(own(pets), { width, figure, line });
          const boxes = spots.map((spot, index) => (spot.motion === 'fly' ? null : box(pets[index], spot, figure)));
          boxes.forEach((each, index) => {
            if (!each) return;
            assert.ok(each.left >= -width / 2 && each.right <= width / 2, `${what}: out of the scene, ${each.left} to ${each.right}`);
            assert.ok(each.low >= 0 && each.high <= 192, what);
            if (spots[index].rise < 100 && spots[index].motion !== 'hop') assert.ok(each.high <= FOOT.bottom + 26, `${what}: ${each.high}`);
            assert.ok(spots[index].z > 7, `${what}: behind the party`);
            boxes.slice(index + 1).forEach((other) => {
              if (!other) return;
              const { x, y } = over(each, other);
              assert.ok(x <= 0 || y <= 0, `${what}: ${x} × ${y} over each other`);
            });
          });
        }
      }
      // A full row of a computer.
      const row = petSpots(['fox', 'cat', 'dog', 'dormouse', 'fox'].map((id, member) => ({ pet: PETS.find((one) => one.id === id).pet, member })), { width: 712, figure: FOOT, line: { half: 240, at: [176, 88, 0, -88, -176] } });
      row.slice(1).forEach((spot, index) => assert.ok(row[index].x - spot.x >= 64, `${row[index].x}, ${spot.x}`));
    }
  });

  test('with others on the way there is room for three on a phone and five on a computer, the own ones first', () => {
    const pet = (id) => PETS.find((one) => one.id === id).pet;
    const mine = ['fox', 'cat', 'raven'].map((id) => ({ pet: pet(id), member: 0 }));
    const others = ['dog', 'dormouse', 'fox', 'raven'].map((id, index) => ({ pet: pet(id), member: index + 1 }));
    assert.deepEqual(ROOM, { phone: 3, wide: 5 });
    assert.deepEqual(petsShown(mine, { width: 288, company: false }), [0, 1, 2]);
    assert.deepEqual(petsShown([...mine, ...others], { width: 288, company: true }), [0, 1, 2]);
    assert.deepEqual(petsShown([mine[0], ...others], { width: 358, company: true }), [0, 1, 2]);
    assert.deepEqual(petsShown([...mine, ...others], { width: 712, company: true }), [0, 1, 2, 3, 4]);
    assert.deepEqual(petsShown(others, { width: 358, company: true }), [0, 1, 2]);
    // Two that fly about at the most: a third gives its place to the next.
    const flies = ['wisp', 'ember-wisp', 'wisp', 'dog'].map((id, member) => ({ pet: pet(id), member }));
    assert.deepEqual(petsShown(flies, { width: 712, company: true }), [0, 1, 3]);
  });
});
