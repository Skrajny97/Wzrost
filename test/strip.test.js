// The mounts' walks (src/client/strip.js): each on a small canvas that shows
// one picture and never moves, all on the same mount from one sheet, loaded
// once and let go with the last of them.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
    return { width: 300, height: 150, style: {}, drawn, getContext: () => ({ clearRect: () => {}, drawImage: (...what) => drawn.push(what) }) };
  },
};
const { columnsOf, stripOf } = await import('../src/client/strip.js');
const settled = () => new Promise((resolve) => setTimeout(resolve, 5));
const horse = { src: '/horse.png', frames: 4, width: 10, height: 10 };
// From where on its sheet the picture now on the canvas was taken.
const from = ({ canvas }) => canvas.drawn.at(-1).slice(1, 5);

test('a strip shows one picture at a time on a canvas with room for one, to whole threes (far-view.js), from a sheet kept off the page', async () => {
  const strip = stripOf(horse);
  assert.equal(strip.canvas.width, 0, 'it takes no memory before it is wanted');
  strip.show(2);
  assert.equal(strip.canvas.drawn.length, 0, 'nothing to show yet');
  strip.fill();
  await settled();
  assert.deepEqual([strip.canvas.width, strip.canvas.height, loads], [12, 12, 1]);
  assert.deepEqual(from(strip), [20, 0, 10, 10], 'the picture asked for while it was loading');
  strip.show(3);
  assert.deepEqual(from(strip), [30, 0, 10, 10]);
  assert.deepEqual([strip.canvas.style.width, strip.canvas.style.transform], ['12px', undefined], 'in its size, and it is not moved');
  assert.deepEqual(strip.canvas.drawn.at(-1).slice(5), [0, 0, 10, 10], 'the picture itself no larger');
  strip.empty();
  assert.equal(strip.canvas.width, 0);
});

test("a picture drawn larger than on its sheet keeps its scale, and an aura's soft light its own size", async () => {
  const large = stripOf({ ...horse, src: '/large.png', width: 15, height: 15 });
  const soft = stripOf({ ...horse, src: '/soft.png', width: 20, height: 20, coarse: 2 });
  for (const strip of [large, soft]) strip.fill();
  await settled();
  assert.deepEqual([large.canvas.width, large.canvas.style.width], [12, '18px']);
  assert.deepEqual([soft.canvas.width, soft.canvas.style.width], [10, '20px']);
  for (const strip of [large, soft]) strip.empty();
});

test('strips of the same mount share one sheet, without a file loaded again', async () => {
  loads = 0;
  const first = stripOf(horse);
  assert.equal(first.copy(), false, 'nobody has it yet');
  first.fill();
  await settled();
  const sheet = first.canvas.drawn[0][0];
  const second = stripOf(horse);
  assert.equal(second.copy(), true);
  assert.equal(second.canvas.drawn[0][0], sheet, 'there in the same moment');
  second.fill();
  await settled();
  assert.ok(loads <= 1, 'nothing loaded for it');
  assert.equal(stripOf({ ...horse, src: '/stag.png' }).copy(), false, 'another mount is not its like');
  assert.equal(stripOf({ ...horse, coarse: 2 }).copy(), false, 'nor is a coarser one');
  first.empty();
  assert.equal(sheet.width, 40, 'one still stands on it');
  assert.equal(stripOf(horse).copy(), true);
  second.empty();
  assert.equal(sheet.width, 40);
});

test('the sheet goes with the last strip', async () => {
  const bison = { ...horse, src: '/bison-2.png' };
  const [first, second] = [stripOf(bison), stripOf(bison)];
  first.fill();
  second.fill();
  await settled();
  const sheet = first.canvas.drawn[0][0];
  assert.equal(second.canvas.drawn[0][0], sheet, 'one sheet for both, also when they load it together');
  first.empty();
  second.empty();
  assert.equal(sheet.width, 0);
  assert.equal(stripOf(bison).copy(), false, 'all let go: nothing kept');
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
  assert.equal(strip.canvas.width, 12);
});

test("a sheet lies in rows an older iPhone can draw, and no mount's canvas is long", () => {
  assert.equal(columnsOf(24, 139), 24, 'one row');
  assert.equal(columnsOf(24, 194), 12, 'two rows, as one would be longer than 4096');
  const { mounts } = JSON.parse(readFileSync(new URL('../data/animations.json', import.meta.url), 'utf8')).walk;
  // A phone keeps a layer much longer than its screen only in part: up to
  // 0.8.65 a whole stride was one, and mounts flickered or lost their heads.
  for (const [id, { file, width, height }] of Object.entries(mounts)) if (file) assert.ok(width <= 400 && height <= 400, `${id}: a picture larger than the scene`);
});
