// The strips of the older mounts' walks (src/client/strip.js): a canvas is
// filled from its files once, a second one like it is its copy at once, and
// an emptied one has nothing left to copy.

import assert from 'node:assert/strict';
import { test } from 'node:test';

let loads = 0;
let broken = false;
globalThis.Image = class {
  naturalWidth = 40;
  naturalHeight = 10;
  decode() {
    loads += 1;
    return broken ? Promise.reject(new Error('no connection')) : Promise.resolve();
  }
};
globalThis.document = {
  createElement: () => {
    const drawn = [];
    return { width: 300, height: 150, style: {}, drawn, getContext: () => ({ drawImage: (what) => drawn.push(what) }) };
  },
};
const { stripOf } = await import('../src/client/strip.js');
const settled = () => new Promise((resolve) => setTimeout(resolve, 5));
const horse = { src: '/horse.png', frames: 4, width: 10, height: 10 };

test('a strip like one that stands full is its copy at once, without a file loaded', async () => {
  const first = stripOf(horse);
  assert.equal(first.canvas.width, 0, 'it takes no memory before it is wanted');
  assert.equal(first.copy(), false, 'nothing to copy yet');
  first.fill();
  await settled();
  assert.deepEqual([first.canvas.width, first.canvas.height, loads], [40, 10, 1]);
  const second = stripOf(horse);
  assert.equal(second.copy(), true);
  assert.deepEqual([second.canvas.width, second.canvas.drawn], [40, [first.canvas]], 'full in the same moment');
  second.fill();
  await settled();
  assert.equal(loads, 1, 'nothing loaded for it');
  assert.equal(stripOf({ ...horse, src: '/stag.png' }).copy(), false, 'another mount is not its like');
  assert.equal(stripOf({ ...horse, coarse: 2 }).copy(), false, 'nor is a coarser one');

  first.empty();
  assert.equal(first.canvas.width, 0);
  const third = stripOf(horse);
  assert.equal(third.copy(), true);
  assert.deepEqual(third.canvas.drawn, [second.canvas], 'of the one that is still full');
  second.empty();
  third.empty();
  assert.equal(stripOf(horse).copy(), false, 'all let go: nothing kept');
});

test('a strip whose file did not come is tried again', async () => {
  broken = true;
  const strip = stripOf({ ...horse, src: '/bison.png' });
  strip.fill();
  await settled();
  assert.equal(strip.canvas.width, 0);
  broken = false;
  await new Promise((resolve) => setTimeout(resolve, 1100));
  strip.fill();
  await settled();
  assert.equal(strip.canvas.width, 40);
});
