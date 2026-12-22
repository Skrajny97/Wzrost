// A long flight in the Walka scene, put together from its layers
// (src/client/flight.js; the Smok, data/animations.json walk.mounts.dragon).
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { lightAround, putLayer, readNumbers } from '../src/client/flight.js';

const dragon = JSON.parse(readFileSync(new URL('../data/animations.json', import.meta.url), 'utf8')).walk.mounts.dragon;
const sheet = async (file) => {
  const bytes = readFileSync(new URL(`../src/client/${file}`, import.meta.url));
  return readNumbers(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
};

test('the Smok flies in the very pictures the author accepted (3145)', async () => {
  const sheets = await Promise.all(dragon.layers.map(({ file }) => sheet(file)));
  assert.ok(sheets.every(Boolean), 'its sheets are palette numbers without filters');
  const wide = dragon.width + 60;
  const drawn = (index, wanted, width) => {
    const picture = new Uint32Array(width * dragon.height);
    dragon.layers.forEach((layer, which) => wanted(layer) && putLayer(layer, sheets[which], index, picture, width));
    return picture;
  };
  const all = createHash('sha256');
  for (let index = 0; index < dragon.frames; index += 1) {
    all.update(new Uint8Array(drawn(index, (layer) => !layer.unlit, dragon.width).buffer));
    // Its shadow and its fire touch nothing of it.
    const alone = drawn(index, (layer) => !layer.unlit, wide);
    const others = drawn(index, (layer) => layer.unlit, wide);
    assert.ok(alone.every((colour, at) => colour === 0 || others[at] === 0), `frame ${index}: the shadow or the fire lies on the Smok`);
    assert.ok(others.some((colour) => colour >>> 24 > 0 && colour >>> 24 < 255), `frame ${index} has no shadow`);
  }
  assert.equal(all.digest('hex'), '02457dc5299a990a097e9ac0b564ef550549634261b1f506e0350d529e5a06e5');
});

test('a picture that is not of palette numbers is left to the browser', async () => {
  assert.ok((await sheet('art/mounts/dragon.png')) === null, 'the picture on its card has colours of its own');
});

test('the light of an aura is full about the picture and fades to nothing at its reach', () => {
  const [size, pad] = [30, 21];
  const picture = new Uint32Array(size * size).fill(0xffffffff);
  const light = lightAround(picture, size, size, [2, 5], pad);
  const wide = size + 2 * pad;
  const row = Array.from({ length: wide }, (_, x) => light[(wide / 2) * wide + x]);
  assert.equal(light.length, wide * wide);
  assert.equal(row[wide / 2], 255);
  assert.ok(row[0] <= 1 && row[wide - 1] <= 1, 'nothing at the edge');
  for (let x = 1; x <= pad; x += 1) assert.ok(row[x] >= row[x - 1], 'it only grows towards the picture');
  assert.deepEqual(row, [...row].reverse(), 'the same on both sides');
  assert.ok(row[pad - 1] > 120 && row[pad - 4] < row[pad - 1], 'bright at the edge of the picture');
});
