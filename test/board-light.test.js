// The light on the boards of the camp, the Osada and the gród (src/client/board-light.js;
// DECISIONS.md, „Klimatyczny dzień na planszach”): what shines on them is where the
// pictures have it, the day has its sun and its clouds and the night has neither, and a
// board painted again keeps the light it had.

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { after, before, describe, test } from 'node:test';

import { CAMP } from '../src/client/camp-board-plan.js';
import { COURT } from '../src/client/guild-court-plan.js';
import { OSADA } from '../src/client/osada-board-plan.js';

const art = (path) => new URL(`../src/client/art/${path}`, import.meta.url);
const sizeOf = (path) => {
  const file = readFileSync(art(path));
  return [file.readUInt32BE(16), file.readUInt32BE(20)];
};

test('what shines lies in a picture the board draws, inside of it, and each fire is one spot', () => {
  const boards = [...Object.values(CAMP.skins).map(({ shines }) => ['camp-board', shines]), ['osada-board', OSADA.shines], ['guild-court', COURT.shines]];
  for (const [folder, shines] of boards) {
    assert.ok(Object.keys(shines).length > 0, folder);
    for (const [name, spots] of Object.entries(shines)) {
      const picture = `${folder}/${name.replace(/ cold$/, '')}.png`;
      assert.ok(existsSync(art(picture)), picture);
      const [width, height] = sizeOf(picture);
      for (const [x, y, size, fire] of spots) assert.ok(x >= 0 && y >= 0 && x < width && y < height && size >= 4 && (fire === undefined || spots.length === 1), `${name}: ${[x, y, size]}`);
    }
  }
  // Winter has its own, and the look of the house from outside none of its own.
  assert.ok(CAMP.skins.own.shines['house-3-snow'] && OSADA.shines['tavern-snow']);
  assert.deepEqual(Object.keys(CAMP.skins.own.shines).filter((name) => CAMP.outside.some((look) => name.includes(look))), []);
});

describe('the light painted', () => {
  let lightOn;
  let made;
  const saved = {};
  // A canvas that remembers what is painted on it, and in which way.
  function canvas() {
    const done = [];
    const paint = {
      done,
      createImageData: (width, height) => ({ width, height, data: new Uint8ClampedArray(4 * width * height) }),
      putImageData: (image) => Object.assign(paint, { image }),
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      drawImage: (picture) => done.push([paint.globalCompositeOperation, picture.naturalWidth ? 'clouds' : 'glow']),
      fillRect: () => done.push([paint.globalCompositeOperation, 'fill']),
      save() {},
      restore() {},
      setTransform: (...how) => done.push(['at', ...how]),
      translate() {},
      scale() {},
    };
    return paint;
  }
  before(async () => {
    for (const name of ['document', 'Image', 'window', 'localStorage']) saved[name] = Object.getOwnPropertyDescriptor(globalThis, name);
    const set = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    set('document', {
      documentElement: { dataset: {} },
      createElement: () => {
        const paint = canvas();
        made.push(paint);
        return { getContext: () => paint };
      },
    });
    set('Image', class { naturalWidth = 90; naturalHeight = 212; async decode() {} });
    set('window', { matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {} });
    set('localStorage', { getItem: () => null, setItem() {} });
    made = [];
    ({ lightOn } = await import('../src/client/board-light.js'));
  });
  after(() => {
    for (const [name, was] of Object.entries(saved)) {
      if (was) Object.defineProperty(globalThis, name, was);
      else delete globalThis[name];
    }
  });
  const board = (more) => ({ width: 80, rows: 60, hour: 'day', sun: 0.5, warm: [[40, 30, 20]], ...more });
  const painted = async (of) => {
    const paint = canvas();
    (await lightOn(of))(paint, { left: 4, top: 2, times: 3 });
    return paint.done;
  };

  test('by day the glow, then the sun, the shade, the clouds and the edges; at night only the glow', async () => {
    const glow = [['overlay', 'glow'], ['screen', 'glow']];
    const day = [['soft-light', 'fill'], ['soft-light', 'fill'], ['multiply', 'clouds'], ['source-over', 'fill']];
    assert.deepEqual(await painted(board()), [['at', 3, 0, 0, 3, -12, -6], ...glow, ...day]);
    assert.deepEqual(await painted(board({ hour: 'dusk', cold: [[10, 10, 9]] })), [['at', 3, 0, 0, 3, -12, -6], ...glow, ...glow, ...day]);
    assert.deepEqual(await painted(board({ hour: 'night' })), [['at', 3, 0, 0, 3, -12, -6], ...glow]);
    assert.deepEqual(await painted(board({ hour: 'night', warm: [] })), [['at', 3, 0, 0, 3, -12, -6]]);
  });

  test('the glow is brightest where something shines, in steps, and ends before it reaches far', async () => {
    made = [];
    await lightOn(board({ rows: 61 }));
    const { data, width } = made[0].image;
    const at = (x, y) => data[4 * (y * width + x) + 3];
    const near = [at(40, 30), at(41, 30), at(40, 31), at(41, 31)];
    const far = [at(66, 30), at(67, 31), at(40, 59), at(0, 0)];
    assert.ok(Math.max(...near) > 0 && far.every((one) => one === 0), `${near} ${far}`);
    const steps = new Set(data.filter((_, index) => index % 4 === 3).map((one) => Math.round((one * 7) / 255)));
    assert.ok(steps.size <= 4 && [...steps].every((one) => one < 4), [...steps].join());
  });

  test('a board painted again keeps its light, and one that has changed gets another', () => {
    const first = lightOn(board());
    assert.equal(lightOn(board()), first);
    assert.notEqual(lightOn(board({ warm: [[41, 30, 20]] })), first);
  });
});
