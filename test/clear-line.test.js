// A guild's five beyond the Brama Wypraw (guild-map.js) in one line, in which
// nobody is over anybody on any screen (the author, 25.12.2026: „Na wszystkich
// telefonach trzeba oddalić widok żeby się nie zasłaniali”): how wide each of
// them is really drawn, how far the scene is seen from (far-view.js clearView)
// and where they stand in it (walk-line.js clearLine), checked in every picture
// of the walk of each two neighbours. How the page draws it: far-scene-page.test.js.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, test } from 'node:test';
import { SPRITES } from '../src/client/art.js';
import { clearView, farView } from '../src/client/far-view.js';
import { putLayer, readNumbers } from '../src/client/flight.js';
import { besideSpot } from '../src/client/pet-places.js';
import { clearLine, clearWidth } from '../src/client/walk-line.js';
import { drawnColumns, drawnInEach, walkersDrawn } from '../tools/walk-columns.mjs';

const data = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const { walk } = data('animations');
const pets = Object.fromEntries(data('cosmetics').items.filter(({ pet }) => pet).map(({ id, pet }) => [id, pet]));
const SCENE = { height: 192, path: 48, land: { height: 96, scale: 2 } };
const AFOOT = 0.7;

// What is drawn of a mount in each of its pictures: its first column and one
// past its last, from its place's middle (scenes.js ride).
const MOUNTS = {};
before(async () => {
  for (const [id, { file, layers, width, height, frames, reach: [left, right] = [0, 0] }] of Object.entries(walk.mounts)) {
    const middle = (width + left - right) / 2;
    let each = file && drawnInEach(file, width);
    if (layers) {
      // Put together of its layers; the Smok's fire is before it, where
      // nobody goes (`lead`).
      const own = layers.filter(({ lead }) => !lead);
      const sheets = await Promise.all(own.map(({ file: one }) => readFileSync(new URL(`../src/client/${one}`, import.meta.url))).map((bytes) => readNumbers(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))));
      each = Array.from({ length: frames }, (_, index) => {
        const picture = new Uint32Array(width * height);
        own.forEach((layer, which) => putLayer(layer, sheets[which], index, picture, width));
        const columns = new Uint8Array(width);
        picture.forEach((colour, at) => colour && (columns[at % width] = 1));
        return [columns.indexOf(1), columns.lastIndexOf(1) + 1];
      });
    }
    MOUNTS[id] = each.map(([from, to]) => [from - middle, to - middle]);
  }
});
const reachOf = (each) => ({ left: -Math.min(...each.map(([from]) => from)), right: Math.max(...each.map(([, to]) => to)) });
const walkerOf = (look) => drawnInEach(`art/${look.startsWith('companion-') ? `companion-walkers/${look.slice(10)}` : `walkers/${look}`}.png`, walk.walker.size).map(([from, to]) => [from - 64, to - 64]);

test("everybody's columns in the data are those of the pictures (node tools/walk-columns.mjs --write)", () => {
  assert.deepEqual(walk.walker.drawn, walkersDrawn(walk.walker));
  for (const [id, { walk: own }] of Object.entries(pets)) assert.deepEqual(own.drawn, drawnColumns(own.file, own.size), id);
});

test('nobody riding reaches out of the mount, so the line goes by the mounts alone', () => {
  const { rider } = walk;
  const looks = [...SPRITES.riders.ids.map((id) => [id, `art/riders/${id}.png`]), ...SPRITES['companion-riders'].ids.map((id) => [`companion-${id}`, `art/companion-riders/${id}.png`])];
  assert.ok(looks.length > 300);
  for (const [look, file] of looks) {
    const box = look.startsWith('companion-') || rider.large.ids.includes(look) ? rider.large : rider;
    const factor = rider.scales[look] ?? 1;
    const [from, to] = drawnColumns(file, box.width).map((column) => column * factor);
    for (const [id, { seats, width, reach: [left, right] = [0, 0] }] of Object.entries(walk.mounts)) {
      const middle = (width + left - right) / 2;
      const nudge = (rider.nudge?.[look]?.[id]?.[0] ?? 0) * factor;
      const at = seats.map(([x]) => x - box.seat[0] * factor + nudge - middle);
      const mount = reachOf(MOUNTS[id]);
      assert.ok(Math.min(...at) + from >= -mount.left - 1 && Math.max(...at) + to <= mount.right + 1, `${look} on ${id}`);
    }
  }
});

// The widest and the narrowest on foot, those that reach farthest behind and
// ahead, and the mounts: the narrowest, a usual one, those with a reach of
// their own, and the widest three.
const wideness = Object.entries(walk.walker.drawn).map(([look, [from, to]]) => ({ look, from, to }));
const most = (by) => wideness.reduce((best, one) => (by(one) > by(best) ? one : best)).look;
const ON_FOOT = [...new Set([most(({ from, to }) => to - from), most(({ from, to }) => from - to), most(({ from }) => -from), most(({ to }) => to)])];
const RIDING = ['pony', 'horse', 'steed', 'sabertooth', 'dragon'];
const every = (kinds, count) => (count === 0 ? [[]] : every(kinds, count - 1).flatMap((party) => kinds.map((kind) => [...party, kind])));
// The scene's width on each screen, and how many of the screen's pixels one of
// the page's takes: phones from the narrowest (an older iPhone, a simple
// Android, the author's, iPhones, large ones), a tablet and computers.
const SCREENS = [[286, 2], [326, 2], [326, 3], [326, 4], [350.6, 2.8125], [350.6, 3.75], [356, 3], [378.7, 2.625], [378.7, 3.5], [380, 2], [396, 3], [406, 2], [694, 1], [710, 1], [710, 1.25], [710, 2]];
const pictures = new Map();
const picturesOf = (kind) => {
  if (MOUNTS[kind]) return MOUNTS[kind];
  if (!pictures.has(kind)) pictures.set(kind, walkerOf(kind));
  return pictures.get(kind);
};
// Each as scenes.js clearOf has it, with what is drawn of it in each picture.
const lineOf = (party, lit = () => false) => {
  const scale = party.some((kind) => MOUNTS[kind]) ? AFOOT : 1;
  return party.map((kind, index) => {
    const each = picturesOf(kind).map((columns) => (MOUNTS[kind] ? columns : columns.map((column) => column * scale)));
    const { left, right } = reachOf(each);
    return { left: MOUNTS[kind] ? left : Math.ceil(left), right: MOUNTS[kind] ? right : Math.ceil(right), each, glow: lit(index) ? [10, 10] : undefined };
  });
};
const seenOn = ([width, ratio], line) => clearView(ratio, SCENE, { width, need: clearWidth(line) });

function standsClear(line, at, width, what) {
  for (let index = 1; index < line.length; index += 1) {
    const [ahead, behind] = [line[index - 1], line[index]];
    // The nearest of any two of their pictures: they need not go in step.
    const gap = Math.min(...ahead.each.map(([from]) => at[index - 1] + from)) - Math.max(...behind.each.map(([, to]) => at[index] + to));
    assert.ok(gap >= (ahead.glow || behind.glow ? 10 : 6) - 1e-6, `${what}: ${gap} between ${index} and ${index + 1}`);
  }
  // (The line stands on whole pixels, so an end of it may be one nearer.)
  assert.ok(at[0] + line[0].right <= width / 2 - 5 && at.at(-1) - line.at(-1).left >= 5 - width / 2, `${what}: out of the scene`);
}

test('on every screen, in every picture of their walk, no two of a five are over each other, and all are in the scene', () => {
  const [wide, , , ahead] = ON_FOOT;
  let least = Infinity;
  for (const party of every([...RIDING, wide, ahead ?? wide], 5)) {
    const line = lineOf(party);
    for (const screen of SCREENS) {
      const { scale } = seenOn(screen, line);
      const width = screen[0] / scale;
      const { at } = clearLine(line, width);
      least = Math.min(least, scale);
      standsClear(line, at, width, `${party.join(', ')} on ${screen}`);
      // Every mount's picture on whole pixels, as far as the scene's middle is.
      line.forEach(({ left }, index) => assert.equal(Math.abs((at[index] - left) % 1), 0));
    }
  }
  // The smallest of all: one pixel to one on the finest screen.
  assert.equal(least, 0.25);
});

test('each two that can be neighbours are clear of each other, with an aura or without, on foot and riding', () => {
  const kinds = [...Object.keys(MOUNTS), ...ON_FOOT];
  for (const a of kinds) {
    for (const b of kinds) {
      for (const lit of [() => false, (index) => index === 1, () => true]) {
        const line = lineOf(['horse', a, b, 'horse', 'horse'], lit);
        for (const screen of [[286, 2], [350.6, 2.8125], [710, 1]]) {
          const width = screen[0] / seenOn(screen, line).scale;
          standsClear(line, clearLine(line, width).at, width, `${a}, ${b} on ${screen}`);
        }
      }
    }
  }
});

test('a line is seen from no farther than it needs: the most whole pixels at which it has room, less than one only where one is too many', () => {
  for (const party of [...every(['horse', 'dragon', ON_FOOT[0]], 5), ...every(['pony', ON_FOOT[1]], 3), ['steed'], [ON_FOOT[0]]]) {
    const line = lineOf(party);
    const need = clearWidth(line);
    for (const [width, ratio] of SCREENS) {
      const { scale, soft } = clearView(ratio, SCENE, { width, need });
      const what = `${party.join(', ')} on ${width}, ${ratio}: ${scale * ratio}`;
      const pixels = scale * ratio;
      const exploration = Math.floor((farView(ratio, SCENE)?.scale ?? 1) * ratio + 1e-9);
      assert.ok(need * scale <= width + 1e-6, `${what} is too large`);
      assert.equal(soft, pixels < 1 - 1e-9, what);
      if (soft) assert.ok(Math.abs(need * scale - width) < 1e-6, `${what} is smaller than it has to be`);
      else {
        assert.ok(Math.abs(pixels - Math.round(pixels)) < 1e-9 && pixels <= exploration + 1e-9, what);
        assert.ok(pixels > exploration - 1e-9 || need * (pixels + 1) > width * ratio, `${what}: one more would do`);
      }
    }
  }
  // The author's phone: two of its pixels to one of a picture's hold five on
  // foot or two riding, and one to one holds any five.
  const pixels = (party) => Math.round(seenOn([350.6, 2.8125], lineOf(party)).scale * 2.8125 * 1000) / 1000;
  const [, narrow] = ON_FOOT;
  assert.deepEqual([[narrow, narrow, narrow, narrow, narrow], ['horse', 'horse', narrow, narrow, narrow], ['horse', 'horse', 'horse', 'horse', 'horse'], ['dragon', 'dragon', 'dragon', 'dragon', 'dragon']].map(pixels), [2, 2, 1, 1]);
});

test("the scene is as low as those in it are small, and the land's pixels are whole", () => {
  const five = lineOf(['horse', 'bison', 'stag', 'steed', 'horse']);
  assert.deepEqual([[350.6, 2.8125], [356, 3], [380, 2], [710, 1], [710, 2]].map((screen) => seenOn(screen, five).height), [85, 80, 120, 192, 192]);
  for (const party of [['horse', 'bison', 'stag', 'steed', 'horse'], ['dragon', 'dragon', 'dragon', 'dragon', 'dragon'], [ON_FOOT[0]]]) {
    for (const screen of SCREENS) {
      const { scale, height, land } = seenOn(screen, lineOf(party));
      const what = `${party} on ${screen}: ${JSON.stringify({ scale, height, land })}`;
      const rows = land * screen[1];
      assert.ok(Math.abs(rows - Math.round(rows)) < 1e-6 || land === 2, what);
      assert.ok(Number.isInteger(height) && land * 96 + scale * 48 >= height - 1e-6, `${what}: nothing between the land and the path`);
      // The Smok, the highest of them, with its rider: 191 px over the bottom.
      assert.ok(height / scale >= 191, `${what}: heads cut off`);
    }
  }
});

test('a pet has a place of its own behind its owner, one to a person, the first who asks before the others, or none where there is no room', () => {
  const party = ['stag', 'horse', ON_FOOT[0], 'bison', 'horse'];
  const line = lineOf(party);
  for (const [id, pet] of Object.entries(pets)) {
    const spots = party.map((kind, of) => ({ ...besideSpot(pet, { riding: Boolean(MOUNTS[kind]), scale: MOUNTS[kind] ? 1 : AFOOT }), of }));
    // As wide as it is drawn and as it moves there (styles.css).
    const sway = { walk: 0, pace: 4, hop: 19 }[spots[0].motion];
    const [from, to] = pet.walk.drawn;
    assert.deepEqual([spots[0].width, spots[0].inset + from], [to - from + 2 * sway, sway], id);
    for (const room of [clearWidth(line), 700, 800, 986, 1400]) {
      const { at, pets: places } = clearLine(line, room, [spots[0], ...spots]);
      standsClear(line, at, room, `${id} in ${room}`);
      assert.equal(places[1], null, 'the second of the same owner');
      const shown = places.map((x) => x !== null);
      assert.deepEqual(shown, [...shown].sort((a, b) => b - a).map((_, index) => (index === 1 ? false : shown[index])));
      if (room === clearWidth(line)) assert.deepEqual(shown, Array(6).fill(false));
      if (room === 1400) assert.equal(shown.filter(Boolean).length, 5, id);
      places.forEach((x, index) => {
        if (x === null) return;
        const { of, width } = [spots[0], ...spots][index];
        assert.ok(x + width <= at[of] - line[of].left - 5 + 1e-6, `${id} on its owner`);
        assert.ok(x >= (of < 4 ? at[of + 1] + line[of + 1].right + 6 : 6 - room / 2) - 1e-6, `${id} on the next one`);
      });
    }
  }
});

test('a trail ends before the next one, and the Smok in the lead has room for its fire where there is any', () => {
  const line = lineOf(['dragon', 'horse', 'horse'], (index) => index === 0);
  const { at, behind } = clearLine(line, 700, [], 54);
  behind.slice(0, -1).forEach((room, index) => assert.equal(at[index] - room, at[index + 1] + line[index + 1].right + 5));
  assert.ok(behind.at(-1) >= at.at(-1) + 350, 'the last one leaves it to the edge of the scene');
  assert.ok(350 - at[0] - line[0].right >= 54);
  const tight = clearWidth(line);
  standsClear(line, clearLine(line, tight, [], 54).at, tight, 'no room for the fire');
});
