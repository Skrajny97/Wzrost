// A long flight in the Walka scene, put together from its layers
// (src/client/flight.js; the Smok, data/animations.json walk.mounts.dragon),
// and the long walks of the Turoń and the Bies, put together likewise
// (tools/walk-rig.py).
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawsAsSafari, lightAround, putLayer, readNumbers, sizesOf } from '../src/client/flight.js';

const mounts = JSON.parse(readFileSync(new URL('../data/animations.json', import.meta.url), 'utf8')).walk.mounts;
const { dragon } = mounts;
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

const WALKS = {
  turon: 'cff27dd6ecda3ea97764984b729494404fbaabd030985dc7ccf2d6bbcb8f34f5',
  bies: '740d49900dcadfb7e89b488c003cfef072f42158296571c0e1dee56c30c4d6c5',
  rift: 'fcaded2669e1b4ad2559ae110d41adf0596b67125357ad5e66748b9778ba6378',
  bear: '1ed81a634f1b8b65efc64f6aa26431f82f53e8acdd86dd88745573b242330b35',
};

test('the Turoń, the Bies, the Rumak ze Szczeliny and the bear walk without a stop: no picture twice in a row, none cut off, the feet on the road', async () => {
  for (const id of Object.keys(WALKS)) {
    const mount = mounts[id];
    const sheets = await Promise.all(mount.layers.map(({ file }) => sheet(file)));
    assert.ok(sheets.every(Boolean), `${id}: its sheets are palette numbers without filters`);
    assert.equal(mount.seats.length, mount.frames);
    const { width, height, frames, seats } = mount;
    const drawn = Array.from({ length: frames }, (_, index) => {
      const picture = new Uint32Array(width * height);
      mount.layers.forEach((layer, which) => putLayer(layer, sheets[which], index, picture, width));
      return picture;
    });
    const all = createHash('sha256');
    for (const picture of drawn) all.update(new Uint8Array(picture.buffer));
    assert.equal(all.digest('hex'), WALKS[id], `${id}: other pictures than those shown to the author`);
    // As wide as it is drawn, for the room it takes among others riding
    // (walk-line.js).
    const columns = Array.from({ length: width }, (_, x) => x).filter((x) => drawn.some((picture) => picture.some((colour, at) => colour && at % width === x)));
    assert.deepEqual(mount.drawn, [columns[0], columns.at(-1) + 1], id);
    drawn.forEach((picture, index) => {
      const next = (index + 1) % frames;
      const moved = picture.reduce((sum, colour, at) => sum + (colour === drawn[next][at] ? 0 : 1), 0);
      assert.ok(moved > 1000, `${id}: frame ${next} hardly differs from the one before it`);
      // Three empty rows under it, as under a horse.
      const lowest = Math.floor(picture.findLastIndex((colour) => colour !== 0) / width);
      assert.ok(lowest >= height - 9 && lowest <= height - 4, `${id}: frame ${index} ends in row ${lowest} of ${height}`);
      assert.ok(Math.abs(seats[next][1] - seats[index][1]) <= 1 && seats[next][0] === seats[index][0], `${id}: the rider jumps after frame ${index}`);
      const [before, after] = [seats[(index + frames - 1) % frames][1], seats[next][1]];
      assert.ok(before !== after || seats[index][1] === before, `${id}: the rider hops in frame ${index}`);
    });
  }
});

test("a flight's canvases hold it with its light, to whole threes (far-view.js)", () => {
  const rider = { src: '/rider.png', width: 96, height: 104, rises: [0, 3, 7] };
  assert.deepEqual(sizesOf({ flight: { width: 155, height: 123, layers: [] }, rider, light: null }), { pad: 0, under: { width: 156, height: 123 }, over: { width: 96, height: 111 } });
  const light = { color: '#ff0000', blurs: [2, 5], pad: 21 };
  assert.deepEqual(sizesOf({ flight: { width: 188, height: 173, room: 54, layers: [] }, rider: null, light }), { pad: 21, under: { width: 285, height: 216 }, over: null });
});

test('a picture that is not of palette numbers is left to the browser', async () => {
  assert.ok((await sheet('art/board-fortress/fortress.png')) === null, 'more colours than a palette holds');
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

test('Safari and every browser of an iPhone draw the flight from its sheets, the others from numbers in a worker', () => {
  const phone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
  for (const agent of [
    `${phone} Version/18.5 Mobile/15E148 Safari/604.1`,
    `${phone} CriOS/140.0.7339.101 Mobile/15E148 Safari/604.1`,
    `${phone} FxiOS/142.0 Mobile/15E148 Safari/605.1.15`,
    // The game's own app, and as from its icon on the phone's screen.
    `${phone} Mobile/15E148`,
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15',
  ])
    assert.ok(drawsAsSafari(agent), agent);
  for (const agent of [
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0',
    'Mozilla/5.0 (Android 15; Mobile; rv:142.0) Gecko/142.0 Firefox/142.0',
  ])
    assert.ok(!drawsAsSafari(agent), agent);
});
