// A long flight in the Walka scene, put together from its layers
// (src/client/flight.js; the Smok, data/animations.json walk.mounts.dragon),
// and the long walks of the Turoń and the Bies, put together likewise
// (tools/walk-rig.py); and the walks of the Stajnia's horses in armour and
// under packs, a row of pictures each as the Rumak's (tools/gait-rig.py).
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawsAsSafari, lightAround, putLayer, readNumbers, sizesOf } from '../src/client/flight.js';
import { coloursOf } from './helpers/png.js';

const { mounts, pathSpeed } = JSON.parse(readFileSync(new URL('../data/animations.json', import.meta.url), 'utf8')).walk;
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

// The horses in harness (the author, 29.12.2026): the pictures of each, the box
// of its head, of what is tied to its saddle and of the plate on its breast,
// where nothing else goes over them.
const HARNESSED = {
  war: { pictures: '7d1dafb9d64aaf84a75783fe2ddbb6fcbe7d1f57063bb00b3265c749105ffa4f', head: [121, 14, 143, 45], saddle: [59, 37, 80, 50], plate: [94, 60, 112, 72] },
  pack: { pictures: '14b11b6c9284e66af9494af57d723abeacf58884fbfab1a060f089fb8af05c59', head: [132, 16, 153, 46], saddle: [39, 27, 76, 44] },
  all: { pictures: '757e09c7b4b69088e78ea91b4275c3ce51c8ed0b3023e59aea7ec0796bf24a44', head: [122, 12, 141, 44], saddle: [39, 32, 80, 44], plate: [104, 62, 112, 70] },
};

for (const [id, { pictures, head, saddle, plate }] of Object.entries(HARNESSED)) {
  test(`the ${id} walks evenly: its hooves keep to the road, its head and its packs are the same in every picture`, () => {
    const { file, width, height, frames, fps, seats, hooves } = mounts[id];
    const rows = coloursOf(file);
    // A number for each colour, 0 where it is clear.
    const drawn = Array.from({ length: frames }, (_, index) => rows.map((row) => row.slice(index * width, (index + 1) * width).map(([r, g, b, a]) => (a === 0 ? 0 : a === 255 ? 1 + r * 65536 + g * 256 + b : NaN))));
    assert.ok(drawn.every((picture) => picture.every((row) => !row.includes(NaN))), 'a half-clear pixel');
    assert.equal(new Set(drawn.map((picture) => JSON.stringify(picture))).size, frames, 'two pictures alike');
    const plates = [];
    drawn.forEach((picture, index) => {
      const next = drawn[(index + 1) % frames];
      const moved = picture.reduce((sum, row, y) => sum + row.filter((colour, x) => colour !== next[y][x]).length, 0);
      assert.ok(moved > 1000 && moved < 7000, `from picture ${index} to the next ${moved} pixels change`);
      // In one piece, within its frame, on the road as a horse.
      const left = picture.map((row) => row.map(Boolean));
      const start = left.findIndex((row) => row.includes(true));
      const todo = [[start, left[start].indexOf(true)]];
      left[start][todo[0][1]] = false;
      while (todo.length > 0) {
        const [y, x] = todo.pop();
        for (let dy = -1; dy <= 1; dy += 1)
          for (let dx = -1; dx <= 1; dx += 1)
            if (left[y + dy]?.[x + dx]) {
              left[y + dy][x + dx] = false;
              todo.push([y + dy, x + dx]);
            }
      }
      assert.ok(left.every((row) => !row.includes(true)), `loose pixels in picture ${index}`);
      assert.ok(!picture[0].some(Boolean) && picture.every((row) => !row[0] && !row[width - 1]), `picture ${index} is cut off`);
      const lowest = picture.findLastIndex((row) => row.some(Boolean));
      assert.ok(lowest >= height - 9 && lowest <= height - 4, `picture ${index} ends in row ${lowest} of ${height}`);
      // The rider neither jumps nor hops.
      const [before, after] = [seats[(index + frames - 1) % frames], seats[(index + 1) % frames]];
      assert.ok(Math.abs(after[1] - seats[index][1]) <= 1 && after[0] === seats[index][0], `the rider jumps after picture ${index}`);
      assert.ok(before[1] !== after[1] || seats[index][1] === before[1], `the rider hops in picture ${index}`);
      // The head and what is tied to the saddle go whole, each pixel of them.
      const whole = ([x0, y0, x1, y1], dx, dy) => {
        for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) if (drawn[0][y][x] && picture[y + dy]?.[x + dx] !== drawn[0][y][x]) return false;
        return true;
      };
      assert.ok(whole(saddle, 0, seats[index][1] - seats[0][1]), `the saddle of picture ${index} is another one`);
      assert.ok([-3, -2, -1, 0, 1, 2, 3].some((dx) => [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5].some((dy) => whole(head, dx, dy))), `the head of picture ${index} is another one`);
      if (plate) plates.push([-3, -2, -1, 0, 1, 2, 3].find((dy) => whole(plate, 0, dy)));
    });
    // The plate goes up and down with the breast, never for a single picture.
    assert.ok(!plates.includes(undefined), 'the plate on the breast is another one in some picture');
    assert.ok(plates.every((at, index) => at === plates.at(index - 1) || plates.at(index - 1) !== plates[(index + 1) % frames]), `the plate on the breast hops: ${plates}`);
    // Each hoof goes back with the road from the picture it comes down in, for
    // half of the stride, as wide as it came: a near one is seen whole.
    assert.equal(fps, 24);
    for (const [fall, x, y] of hooves.falls) {
      const sole = (picture, at) => {
        const row = drawn[picture][y];
        assert.ok(row[at], `no hoof at ${at}, ${y} of picture ${picture}`);
        let [from, to] = [at, at];
        while (row[from - 1]) from -= 1;
        while (row[to + 1]) to += 1;
        return [from, to];
      };
      // (The hooves of the near side come down in the first half of the stride.)
      const near = fall < frames / 2;
      const [from, to] = sole(fall, x);
      for (let after = 1; after <= frames / 2; after += 1) {
        const picture = (fall + after) % frames;
        const back = (after * pathSpeed) / fps;
        const [left, right] = sole(picture, Math.round(x - back));
        if (near) assert.ok(Math.abs(from - back - left) <= 1 && Math.abs(to - back - right) <= 1, `the hoof at ${left}-${right}, ${y} of picture ${picture} slides`);
      }
    }
    const all = createHash('sha256');
    for (const picture of drawn) all.update(JSON.stringify(picture));
    assert.equal(all.digest('hex'), pictures, 'other pictures than those shown to the author');
  });
}

test("a flight's canvases hold it with its light, to whole sixes (far-view.js)", () => {
  const rider = { src: '/rider.png', width: 96, height: 104, rises: [0, 3, 7] };
  assert.deepEqual(sizesOf({ flight: { width: 155, height: 123, layers: [] }, rider, light: null }), { pad: 0, under: { width: 156, height: 126 }, over: { width: 96, height: 114 } });
  const light = { color: '#ff0000', blurs: [2, 5], pad: 21 };
  assert.deepEqual(sizesOf({ flight: { width: 188, height: 173, room: 54, layers: [] }, rider: null, light }), { pad: 21, under: { width: 288, height: 216 }, over: null });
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
