// The epic skins alive (DECISIONS.md, „Epickie skórki”; src/client/epic-paint.js,
// epic-storm.js, epic-moth.js, epic-bird.js, epic-glass.js, epic-ground.js and
// epic-fx.js): what their water, storm and light look like at each tick, out of the pictures and
// the maps the game has, and what the scene of a trip and the page get of them.
// The rules are the author's: only the art's own pixels, nothing see-through,
// the face left alone, in step with the walk.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, test } from 'node:test';

import { TRIP } from '../src/client/epic-bird.js';
import { BEAT, RUNS } from '../src/client/epic-glass.js';
import { LIFE, REACH, lookOf, paintMark } from '../src/client/epic-ground.js';
import { JOURNEY } from '../src/client/epic-moth.js';
import { LOOP, STEPS, TICKS, figureOf, marksOf, paintFigure } from '../src/client/epic-paint.js';
import { PART, PARTS, light, mod } from '../src/client/epic-pixels.js';
import { COLLAR, OUT, STORM } from '../src/client/epic-storm.js';
import { narratorPage, settled } from './helpers/narrator-page.js';
import { alphaOf, coloursOf } from './helpers/png.js';

const data = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const { items } = data('cosmetics');
const animations = data('animations');
const { mounts, pathSpeed } = animations.walk;
const skins = items.filter((item) => item.living);
const SIZES = { portrait: ['portraits', { width: 96, height: 128, frames: 1 }], walk: ['walkers', { width: 128, height: 128, frames: 8 }], ride: ['riders', { width: 96, height: 104, frames: 1 }] };

/** A picture of src/client as a canvas gives it. */
const opened = (file) => Uint32Array.from(coloursOf(file).flat(), ([r, g, b, a]) => (a ? ((a << 24) | (b << 16) | (g << 8) | r) >>> 0 : 0));
const packed = new Map();
/** The same, kept. */
function pixels(file) {
  if (!packed.has(file)) packed.set(file, opened(file));
  return packed.get(file);
}
const read = ({ look, living }, appearance, place) => {
  const [kind, size] = SIZES[place];
  return figureOf(living, place, pixels(`art/${kind}/${look}-${appearance}.png`), pixels(`art/epic/${kind}/${look}-${appearance}.png`), size);
};
// (Of a skin that is `unfinished` those pictures it has already.)
const isThere = (skin, appearance, place) => !skin.unfinished?.includes(`${place}-${appearance}`);
const figures = skins.flatMap((skin) => ['female', 'male'].flatMap((appearance) => Object.keys(SIZES).filter((place) => isThere(skin, appearance, place)).map((place) => ({ name: `${skin.id} ${appearance} ${place}`, skin, appearance, place, figure: read(skin, appearance, place) }))));
const boardOf = ({ width, height }) => ({ width, height, px: new Uint32Array(width * height) });
/** The figure at a tick, on a board that had something else on it. */
function at(figure, tick, how) {
  const board = boardOf(figure);
  board.px.fill(0xff0000ff);
  paintFigure(figure, tick, board, how);
  return board.px;
}
/** Where the pixels of a part are on the board. */
const placesOf = ({ cells: { at: places, from } }, frame, part) => [...places.subarray(from[frame * PARTS + part], from[frame * PARTS + part + 1])];
const differing = (one, other) => one.reduce((count, colour, n) => count + (colour === other[n] ? 0 : 1), 0);

describe('the figure of an epic skin at each tick', () => {
  test('it hangs on the tick and the seed alone, comes back after its loop, and is never still', () => {
    for (const { name, figure } of figures) {
      for (const tick of [0, 7, 46, 131]) {
        const px = at(figure, tick, { seed: 1 });
        assert.deepEqual(at(figure, tick, { seed: 1 }), px, `${name}: tick ${tick} twice`);
        assert.deepEqual(at(figure, tick + LOOP, { seed: 1 }), px, `${name}: tick ${tick} a loop later`);
        const next = at(figure, tick + figure.frames, { seed: 1 });
        assert.ok(differing(px, next) > 40, `${name}: tick ${tick} moves only ${differing(px, next)} pixels`);
      }
      // The seam of the loop is no jump: as much changes over it as at the same
      // step of the walk anywhere else.
      const change = (tick) => differing(at(figure, tick), at(figure, tick + 1));
      const usual = Array.from({ length: LOOP / 8 - 1 }, (_, turn) => change(turn * 8 + 7));
      assert.ok(change(LOOP - 1) <= Math.max(...usual), `${name}: ${change(LOOP - 1)} pixels over the seam, at most ${Math.max(...usual)} elsewhere`);
    }
  });

  test('every pixel is whole or not there at all, in a few colours of the picture or between them', () => {
    for (const { name, figure } of figures) {
      const known = new Set([...figure.base.flatMap((base) => [...base]), ...Object.values(figure.ramps).flatMap((ramp) => [...ramp])]);
      assert.ok(Object.values(figure.ramps).every((ramp) => ramp.length <= 16), name);
      for (let tick = 0; tick < LOOP; tick += 7) {
        for (const colour of at(figure, tick)) if (!known.has(colour)) assert.fail(`${name}: tick ${tick}: ${colour.toString(16)} is no colour of it`);
      }
    }
  });

  test('the face stays as it is drawn, but for a glint of the eyes and the vein in it', () => {
    for (const { name, skin, appearance, place, figure } of figures) {
      const [kind, size] = SIZES[place];
      const map = pixels(`art/epic/${kind}/${skin.look}-${appearance}.png`);
      const across = size.width * size.frames;
      const part = (frame, x, y) => {
        const one = map[(y - figure.room.top) * across + frame * size.width + x - figure.room.left] ?? 0;
        return one >>> 24 ? one & 255 : 0;
      };
      for (let tick = 0; tick < LOOP; tick += 1) {
        const frame = tick % figure.frames;
        const px = at(figure, tick);
        // The eyes, their brows and the nose under them.
        const eyes = placesOf(figure, frame, PART.eyes);
        assert.ok(eyes.length > 0, `${name}: no eyes in picture ${frame}`);
        const [xs, ys] = [eyes.map((n) => n % figure.width), eyes.map((n) => Math.floor(n / figure.width))];
        for (let y = Math.min(...ys) - 2; y <= Math.max(...ys) + 5; y += 1) {
          for (let x = Math.min(...xs) - 1; x <= Math.max(...xs) + 2; x += 1) {
            if (part(frame, x, y) === 0 && px[y * figure.width + x] !== figure.base[frame][y * figure.width + x]) assert.fail(`${name}: tick ${tick} paints on the face at ${x}, ${y}`);
          }
        }
      }
    }
  });

  // The map is drawn over the one picture and serves all nine: a finger or a
  // lip in it would flash gold on a dark hand.
  test('in every skin tone the same lives as in the one drawn, and none of it is skin', () => {
    const tones = data('skins').skins.filter((tone) => tone.ramp).map((tone) => tone.id);
    for (const { name, skin, appearance, place, figure } of figures.filter(({ skin }) => !skin.unfinished?.includes('tones'))) {
      const [kind, size] = SIZES[place];
      const file = `${kind}/${skin.look}-${appearance}`;
      const [drawn, map] = [pixels(`art/${file}.png`), pixels(`art/epic/${file}.png`)];
      for (const tone of tones) {
        const picture = opened(`art/${file}-${tone}.png`);
        assert.ok(differing(picture, drawn) > 0, `${name}: ${tone} is as drawn`);
        assert.equal(picture.findIndex((colour, n) => colour !== drawn[n] && map[n]), -1, `${name}: ${tone} recolours what lives`);
        const toned = figureOf(skin.living, place, picture, map, size);
        for (const tick of [3, 45]) {
          const [frame, one, other] = [tick % figure.frames, at(figure, tick, { seed: 1 }), at(toned, tick, { seed: 1 })];
          // Another colour only where the skin itself shows.
          assert.ok(other.every((colour, n) => colour === one[n] || (colour === toned.base[frame][n] && one[n] === figure.base[frame][n])), `${name}: ${tone}, tick ${tick}`);
        }
      }
    }
  });

  // The author, 25.12.2026, on the snow that the wind blew off the peak behind
  // the head: „to z czubka góry można wywalić”. The portrait he took as it is.
  test('on the way nothing leaves the mountain but what drips from its hem', () => {
    /** How many rows under the top of the hem the highest pixel outside the drawing lies. */
    const outside = (figure, seed) => {
      let highest = Infinity;
      for (let tick = 0; tick < LOOP; tick += 1) {
        const base = figure.base[tick % figure.frames];
        // (A waterfall's hem is all the foam it breaks into, out of which the spray leaps.)
        const hem = figure.anew && figure.place === 'walk' ? Math.min(...placesOf(figure, tick % figure.frames, PART.foam).filter((_, n) => !figure.cells.a[figure.cells.from[(tick % figure.frames) * PARTS + PART.foam] + n]).map((n) => Math.floor(n / figure.width))) : Math.min(...figure.spots[tick % figure.frames].hem.filter((_, n) => n % 2));
        const n = at(figure, tick, { seed }).findIndex((colour, one) => colour && !base[one]);
        if (n >= 0) highest = Math.min(highest, Math.floor(n / figure.width) - hem);
      }
      return highest;
    };
    for (const { name, figure } of figures.filter(({ skin, place }) => skin.living === 'mountain' && place !== 'portrait')) {
      for (const seed of [0, 3]) {
        const highest = outside(figure, seed);
        assert.ok(highest >= 0, `${name}: something ${-highest} rows over its hem`);
      }
    }
  });

  // The light of the later ones is all on the figure: whatever flew off the
  // first two or round them the author took away.
  test('nothing at all leaves the moth, the bird or the window, not a pixel', () => {
    for (const { name, figure } of figures.filter(({ skin }) => ['moth', 'bird', 'glass'].includes(skin.living))) {
      for (let tick = 0; tick < LOOP; tick += 1) {
        const base = figure.base[tick % figure.frames];
        assert.ok(at(figure, tick).every((colour, n) => Boolean(colour) === Boolean(base[n])), `${name}: tick ${tick}`);
      }
    }
  });

  test('its light goes from the skull on the wing to the eyes and the next time back, in a portrait from one skull through the eyes to the other', () => {
    for (const { name, place, figure } of figures.filter(({ skin }) => skin.living === 'moth')) {
      const journey = JOURNEY[place];
      assert.equal(LOOP % (2 * journey), 0, name);
      /** The tick of a journey at which these pixels of every picture are the lightest. */
      const brightest = (turn, pixels) => {
        const glow = Array.from({ length: journey }, (_, age) => {
          const tick = turn * journey + age;
          const px = at(figure, tick);
          const places = pixels(tick % figure.frames);
          return places.reduce((sum, n) => sum + light(px[n]), 0) / places.length;
        });
        return glow.indexOf(Math.max(...glow));
      };
      const eyes = (frame) => placesOf(figure, frame, PART.eyes);
      const skull = (side) => (frame) => {
        const { from, a } = figure.cells;
        return placesOf(figure, frame, PART.skull).filter((_, n) => a[from[frame * PARTS + PART.skull] + n] >> 5 === side);
      };
      // Drawn anew it is seen all the way, in the veins that go from the one to the
      // other, near the skull and near the shoulder.
      const vein = (from1, to) => (frame) => {
        const { from, a, b } = figure.cells;
        const first = from[frame * PARTS + PART.amber];
        return placesOf(figure, frame, PART.amber).filter((_, n) => a[first + n] === 2 && b[first + n] >= from1 && b[first + n] < to);
      };
      const far = Math.max(...figure.cells.b.subarray(figure.cells.from[PART.amber], figure.cells.from[PART.amber + 1]));
      const veins = (turn) => (figure.anew ? [brightest(turn, vein(far * 0.3, far * 0.45)), brightest(turn, vein(far * 0.7, far * 0.85))] : []);
      const [there, back] = [0, 1].map((turn) => [brightest(turn, skull(0)), ...veins(turn), brightest(turn, eyes), ...(place === 'portrait' ? [brightest(turn, skull(1))] : [])]);
      const rising = (ticks) => ticks.every((tick, n) => n === 0 || tick - ticks[n - 1] > (figure.anew ? 0 : 3));
      assert.ok(rising(there), `${name}: ${there}`);
      assert.ok(rising(back.toReversed()), `${name}, on its way back: ${back}`);
      // Between two journeys the wing is as it is drawn: of its ribs, which are
      // in no picture, nothing is seen.
      const { from, at: places, a } = figure.cells;
      for (const tick of [journey - 1, 2 * journey - 1]) {
        const frame = tick % figure.frames;
        const px = at(figure, tick);
        for (let n = from[frame * PARTS + PART.velvet]; n < from[frame * PARTS + PART.velvet + 1]; n += 1) if (a[n] % 32 === 0) assert.equal(px[places[n]], figure.base[frame][places[n]], `${name}: tick ${tick}`);
      }
    }
  });

  /** The tick of a round at which these pixels of a figure are the lightest. */
  const brightest = (figure, round, places) => {
    const glow = Array.from({ length: round }, (_, age) => {
      const px = at(figure, age);
      return places(age % figure.frames).reduce((sum, n) => sum + light(px[n]), 0);
    });
    return glow.indexOf(Math.max(...glow));
  };

  // The author, 24.12.2026: „trzeba zrobić dużo efektów wokół nich podczas chodu i jazdy”.
  test('what leaves a storm drawn anew keeps to the crown’s tips and to the air and the road behind it', () => {
    for (const { name, place, figure } of figures.filter(({ skin, figure }) => skin.living === 'storm' && figure.anew)) {
      const { width } = figure;
      const seen = { crown: 0, behind: 0 };
      for (let tick = 0; tick < LOOP; tick += 1) {
        const frame = tick % figure.frames;
        const [px, base] = [at(figure, tick, { seed: 1 }), figure.base[frame]];
        const band = Math.max(...placesOf(figure, frame, PART.crown).map((n) => Math.floor(n / width)));
        const cloud = placesOf(figure, frame, PART.billow).filter((_, n) => figure.cells.a[figure.cells.from[frame * PARTS + PART.billow] + n] < COLLAR);
        const [right, top] = [Math.max(...cloud.map((n) => n % width)), Math.min(...cloud.map((n) => Math.floor(n / width)))];
        px.forEach((colour, n) => {
          if (!colour || base[n]) return;
          const [x, y] = [n % width, Math.floor(n / width)];
          if (y < band) seen.crown += 1;
          else if (x < right && y > top - 8) seen.behind += 1;
          else assert.fail(`${name}: tick ${tick} has something at ${x}, ${y}`);
        });
      }
      assert.ok(seen.crown > 100 && seen.behind > 1000, `${name} ${place}: ${JSON.stringify(seen)}`);
    }
  });

  test('a storm drawn anew goes from the crown down the bolt and through the cloud, billow by billow, and out into the road; then the collar has its own', () => {
    for (const { name, place, figure } of figures.filter(({ skin, figure }) => skin.living === 'storm' && figure.anew)) {
      assert.equal(LOOP % STORM, 0, name);
      const { from, at: places, a, b } = figure.cells;
      const part = (which, wanted = () => true) => (frame) => placesOf(figure, frame, which).filter((_, n) => wanted(a[from[frame * PARTS + which] + n], b[from[frame * PARTS + which] + n]));
      /** How much lighter than drawn these pixels are at a tick, each on an average. */
      const glow = (pixels, tick, seed) => {
        const frame = mod(tick, figure.frames);
        const [px, list] = [at(figure, tick, { seed }), pixels(frame)];
        return list.reduce((sum, n) => sum + light(px[n]) - light(figure.base[frame][n]), 0) / Math.max(1, list.length);
      };
      /** The first tick of a storm at which they flare up. */
      const first = (pixels, most = 20, seed = 0) => Array.from({ length: STORM }, (_, tick) => glow(pixels, tick, seed)).findIndex((more, tick, all) => more > most && all.at(tick - 1) <= most);
      // The bolt: darker first, white from its top to its end at once, then its
      // head runs down it.
      const flash = (seed) => {
        const all = Array.from({ length: STORM }, (_, tick) => glow(part(PART.lightning), tick, seed));
        return all.indexOf(Math.max(...all));
      };
      const bolt = flash(0);
      const longest = Math.max(...a.subarray(from[PART.lightning], from[PART.lightning + 1]));
      assert.ok(glow(part(PART.lightning), bolt - 1) < -8, `${name}: the bolt at ${bolt} has no breath before it`);
      const end = part(PART.lightning, (far) => far > longest - 8);
      assert.ok(glow(end, bolt) > 15 && glow(end, bolt + 3) < 0, `${name}: the bolt at ${bolt} is not alight whole`);
      const again = Array.from({ length: 12 }, (_, later) => glow(end, bolt + 2 + later)).findIndex((more) => more > 15) + 2;
      assert.ok(again >= Math.floor((longest - 8) / 6) && again <= Math.ceil(longest / 6) + 1, `${name}: the light is at the bolt's end after ${again} ticks`);
      // The crown before it, the breast after it.
      assert.ok(first(part(PART.crown, (spike) => spike % 8 && spike < 8), 8) < bolt, name);
      const sewn = first(part(PART.stitch), 40);
      assert.ok(sewn > bolt && sewn < bolt + 7, `${name}: the breast at ${sewn}`);
      // The cloud from where the bolt goes into it to its tail, and none of it
      // darker than it is drawn.
      const billows = [...new Set(a.subarray(from[PART.billow], from[PART.billow + 1]))].sort((one, other) => one - other);
      const lit = billows.map((which) => first(part(PART.billow, (one, deep) => one === which && deep < 3), 14));
      const [hem, collar] = [lit.filter((_, n) => billows[n] < COLLAR), lit.filter((_, n) => billows[n] >= COLLAR)];
      const rising = (ticks) => ticks.every((tick, n) => tick >= 0 && (n === 0 || (tick >= ticks[n - 1] && tick < ticks[n - 1] + 5)));
      assert.ok(hem.length > 4 && rising(hem) && hem[0] > bolt && hem[hem.length - 1] <= OUT, `${name}: the cloud ${hem}`);
      assert.ok(collar.length > 3 && rising(collar.map((tick) => mod(tick - OUT, STORM))), `${name}: the collar ${collar}`);
      for (let tick = 0; tick < STORM; tick += 1) {
        const [frame, px] = [tick % figure.frames, at(figure, tick)];
        assert.ok(placesOf(figure, frame, PART.billow).every((n) => light(px[n]) >= light(figure.base[frame][n])), `${name}: tick ${tick} darkens the cloud`);
      }
      // Two side by side are never in the same storm, but in step.
      const [one, other] = [flash(0), flash(1)];
      assert.ok(one !== other && mod(one - other, 8) === 0, `${name}: ${one} and ${other}`);
      if (place !== 'walk') continue;
      // In each picture of a walk the same pixel of the bolt is as far along it:
      // where the arm hides its top it begins later, not anew.
      const lengths = Array.from({ length: figure.frames }, (_, frame) => Math.max(...a.subarray(from[frame * PARTS + PART.lightning], from[frame * PARTS + PART.lightning + 1])));
      assert.equal(new Set(lengths).size, 1, `${name}: ${lengths}`);
    }
  });

  test('the bird’s light goes from the eyes along the feathers to the spots and up the string, and the feathers are blue behind it', () => {
    for (const { name, place, figure } of figures.filter(({ skin }) => skin.living === 'bird')) {
      const round = TRIP[place];
      assert.equal(LOOP % round, 0, name);
      const { from, at: places, a } = figure.cells;
      const part = (which, wanted = () => true) => (frame) => placesOf(figure, frame, which).filter((_, n) => wanted(a[from[frame * PARTS + which] + n]));
      const farthest = Math.max(...a.subarray(from[PART.feather], from[PART.feather + 1]));
      const eyes = brightest(figure, round, part(PART.eyes));
      // (Only in the portrait has he a bow.) Where the round is as long as the
      // way, the spots open as the next one sets off.
      const string = place === 'portrait' ? [part(PART.string, (up) => up < 12), part(PART.string, (up) => up > 78)] : [];
      const way = [part(PART.feather, (when) => when < 6), part(PART.feather, (when) => when > farthest / 2 && when < farthest / 2 + 5), part(PART.spot), ...string].map((one) => brightest(figure, round, one)).map((tick, n, all) => (n > 0 && tick < all[n - 1] ? tick + round : tick));
      assert.ok(eyes <= 1 || eyes >= round - 2, `${name}: the eyes at ${eyes}`);
      assert.ok(way.every((tick, n) => n === 0 || tick > way[n - 1]) && way[way.length - 1] < round + 8, `${name}: ${way}`);
      const blue = (one) => ((one >>> 16) & 255) > ((one >>> 8) & 255);
      const feathers = (tick) => placesOf(figure, tick % figure.frames, PART.feather).filter((n) => blue(at(figure, tick)[n])).length;
      const least = place === 'portrait' ? 300 : 200;
      const most = Math.max(...Array.from({ length: round }, (_, tick) => feathers(tick)));
      assert.ok(most > least, `${name}: ${most} blue pixels`);
      // Down long hair slides a gleam: later at the tips, never darker than drawn.
      const hair = Array.from({ length: from[PART.hair + 1] - from[PART.hair] }, (_, n) => from[PART.hair] + n);
      if (hair.length > 0) {
        const [root, tip] = [Math.min(...hair.map((n) => a[n])), Math.max(...hair.map((n) => a[n]))];
        assert.ok(brightest(figure, round, part(PART.hair, (when) => when === root)) < brightest(figure, round, part(PART.hair, (when) => when === tip)), `${name}: the gleam on the hair`);
        for (let tick = 0; tick < round; tick += 1) {
          const [frame, px] = [tick % figure.frames, at(figure, tick)];
          assert.ok(placesOf(figure, frame, PART.hair).every((n) => light(px[n]) >= light(figure.base[frame][n])), `${name}: tick ${tick} darkens the hair`);
        }
      }
      // It goes on through a walk while its pictures change: the spot has it at
      // the same tick in every one.
      const spots = Array.from({ length: figure.frames }, (_, frame) => Math.max(...a.subarray(from[frame * PARTS + PART.spot], from[frame * PARTS + PART.spot + 1])));
      assert.equal(new Set(spots).size, 1, `${name}: the spot at ${spots}`);
      // And its head only ever goes on down the cloak, however that swings: how
      // far it is on the way from the shoulder to the spot, tick by tick. (In the
      // middle of all the feathers, which it enters one a little after another.)
      if (place !== 'walk') continue;
      const middle = (list) => [list.reduce((sum, n) => sum + (n % figure.width), 0) / list.length, list.reduce((sum, n) => sum + Math.floor(n / figure.width), 0) / list.length];
      const heads = [];
      for (let tick = 10; tick <= spots[0]; tick += 1) {
        const frame = tick % figure.frames;
        const [ex, ey] = middle(placesOf(figure, frame, PART.eyes));
        const [sx, sy] = middle(placesOf(figure, frame, PART.spot));
        const lit = part(PART.feather, (when) => when === tick)(frame).filter((n) => Math.floor(n / figure.width) > ey + 22);
        // (Under long hair nothing of it is seen as it sets off.)
        if (heads.length === 0 && lit.length === 0) continue;
        const [x, y] = middle(lit);
        const way = [sx - ex + 18, sy - ey - 18];
        heads.push(((x - ex + 18) * way[0] + (y - ey - 18) * way[1]) / (way[0] ** 2 + way[1] ** 2));
      }
      assert.ok(heads.length > 16 && heads.every((far, n) => n === 0 || (far > heads[n - 1] - 0.04 && far < heads[n - 1] + 0.12)), `${name}: ${heads.map((far) => far.toFixed(2))}`);
    }
  });

  test('the window’s light breaks out of the chest pane by pane, each at once as a whole, and dims it first', () => {
    for (const { name, place, figure } of figures.filter(({ skin }) => skin.living === 'glass')) {
      const beat = BEAT[place];
      assert.equal(LOOP % beat, 0, name);
      const { from, at: places, a, b } = figure.cells;
      const glass = [PART.topaz, PART.ruby, PART.amethyst, PART.sapphire, PART.violet];
      const cells = Array.from({ length: figure.frames }, (_, frame) => glass.flatMap((part) => Array.from({ length: from[frame * PARTS + part + 1] - from[frame * PARTS + part] }, (__, n) => from[frame * PARTS + part] + n)));
      /** How much light at a tick the panes have to which it comes in the three from `when` on. */
      const glow = (when, tick) => {
        const px = at(figure, tick);
        const frame = tick % figure.frames;
        const list = cells[frame].filter((n) => a[n] % RUNS >= when && a[n] % RUNS < when + 3);
        return list.reduce((sum, n) => sum + light(px[places[n]]) - light(figure.base[frame][places[n]]), 0);
      };
      for (const when of [0, 8, ...(place === 'portrait' ? [16] : [])]) assert.ok(glow(when, when + 3) > 0 && glow(when, mod(when - 2, beat)) < 0, `${name}: the panes ${when} ticks away`);
      // Every pixel of a pane has the light at the same tick, but for the long
      // ones of the cloak and the folds of a gown: it goes down those.
      const panes = Map.groupBy(cells[0].filter((n) => a[n] < RUNS && n < from[PART.sapphire]), (n) => b[n]);
      assert.ok(panes.size > (place === 'portrait' ? 60 : 20), `${name}: ${panes.size} panes`);
      for (const pane of panes.values()) assert.equal(new Set(pane.map((n) => a[n])).size, 1, name);
      if (place !== 'walk') continue;
      // Drawn anew it has a white front there: the blades of the cloak take it one
      // after another, and in each it goes from the root to the tip.
      const blades = [...Map.groupBy(cells[0].filter((n) => n >= from[PART.sapphire] && n < from[PART.sapphire + 1]), (n) => b[n]).values()];
      assert.ok(blades.length > 6 && blades.every((blade) => blade.every((n) => a[n] >= RUNS)), `${name}: ${blades.length} blades`);
      const comes = blades.map((blade) => blade.map((n) => a[n] - RUNS));
      // (What the gown and the hair leave of one may be short.)
      assert.ok(comes.filter((ticks) => new Set(ticks).size > 6).length > 3, `${name}: along the blades`);
      const last = comes.flat().reduce((most, tick) => Math.max(most, tick), 0);
      assert.ok(last > 12 && last < beat - 3, `${name}: at the tips after ${last} ticks`);
    }
  });

  test('nothing is cut off at the edge of its canvas, whose sides are whole sixes (far-view.js)', () => {
    for (const { name, place, figure } of figures) {
      if (place === 'portrait') continue;
      assert.deepEqual([figure.width % 6, figure.height % 6], [0, 0], name);
      for (let tick = 0; tick < LOOP; tick += 1) {
        const px = at(figure, tick);
        for (let y = 0; y < figure.height; y += 1) if (px[y * figure.width] || px[(y + 1) * figure.width - 1]) assert.fail(`${name}: tick ${tick} reaches the edge in row ${y}`);
        for (let x = 0; x < figure.width; x += 1) if (px[x]) assert.fail(`${name}: tick ${tick} reaches the top at ${x}`);
      }
    }
  });
});

describe('what the steps leave on the road', () => {
  const walks = figures.filter(({ place }) => place === 'walk');

  test('a print or an eye comes under the foot in front the very tick it is set down, a bolt from the cloak ends where it scorches the road', () => {
    for (const { name, skin, figure } of walks) {
      const marks = marksOf(figure);
      assert.deepEqual(marks.map((mark) => mark.tick), Array.from({ length: skin.living === 'storm' ? STEPS / 2 : STEPS }, (_, step) => step * (skin.living === 'storm' ? 8 : 4) + (skin.living === 'storm' && figure.anew ? OUT % 8 : 0)), name);
      // Drawn anew the cloud leaves them itself, faint ones under its tail; and
      // once in a storm, as the light is at its last billow, a bolt comes down
      // behind it, on the scorch as it is in the middle of its tick.
      if (skin.living === 'storm' && figure.anew) {
        for (const seed of [0, 1, 2]) {
          const own = marksOf(figure, undefined, seed);
          for (const { x, y } of own.filter((mark) => mark.faint)) {
            const rows = figure.base.map((base) => (up) => base.subarray((y - up) * figure.width + x - 1, (y - up) * figure.width + x + 2));
            assert.ok(rows.every((row) => row(0).every((colour) => colour === 0)) && rows.some((row) => row(5).every(Boolean)), `${name}: no cloud over the mark at ${x}`);
          }
          const struck = own.filter((mark) => !mark.faint);
          assert.equal(struck.length, 1, `${name}: ${struck.length} strikes`);
          const [{ tick, x, y }] = struck;
          const board = at(figure, tick, { seed });
          const foot = [...board.subarray(y * figure.width, (y + 1) * figure.width)].findIndex(Boolean);
          assert.ok(foot >= x - 8 && foot <= x, `${name}: the bolt comes down at ${foot}, the scorch is at ${x}`);
          assert.ok(at(figure, tick + 2, { seed }).subarray(y * figure.width, (y + 1) * figure.width).every((colour) => !colour), `${name}: the bolt of tick ${tick} stays`);
          const { from, at: places, a } = figure.cells;
          const frame = tick % figure.frames;
          const last = Math.max(...a.subarray(from[frame * PARTS + PART.billow], from[frame * PARTS + PART.billow + 1]).filter((one) => one < COLLAR));
          let more = 0;
          for (let n = from[frame * PARTS + PART.billow]; n < from[frame * PARTS + PART.billow + 1]; n += 1) if (a[n] === last) more = Math.max(more, light(board[places[n]]) - light(figure.base[frame][places[n]]));
          assert.ok(more > 40, `${name}: the tail of the cloud is dark at tick ${tick}`);
        }
      }
      for (const { tick, x, y, long } of marks) {
        const base = figure.base[tick % figure.frames];
        const row = (up) => [...base.subarray((y - up) * figure.width + x, (y - up) * figure.width + x + Math.max(1, long))];
        if (skin.living === 'mountain') {
          // The heel stands at its back, and it is as long as the foot.
          assert.ok(row(2).slice(1, 11).every(Boolean), `${name}: no heel over the print at tick ${tick}`);
          assert.ok(long > 13 && long < 22, `${name}: a sole ${long} long`);
          assert.ok(row(0).every((colour) => colour === 0), `${name}: the print at tick ${tick} is not under the foot`);
        } else if (skin.living !== 'storm') {
          // An eye, a feather or a rose: in the middle of the sole, right under it.
          const across = (up) => [...base.subarray((y - up) * figure.width + x - 6, (y - up) * figure.width + x + 7)];
          assert.ok(across(2).filter(Boolean).length > 8, `${name}: no foot over the mark at tick ${tick}`);
          assert.ok(across(0).every((colour) => colour === 0), `${name}: the mark at tick ${tick} is not under the foot`);
        } else if (!figure.anew) {
          const px = at(figure, tick);
          assert.ok([-1, 0, 1].some((side) => px[y * figure.width + x + side]), `${name}: no bolt over the scorch at tick ${tick}`);
          assert.ok([1, 2, 3, 6].every((later) => !at(figure, tick + later + 1)[y * figure.width + x]), `${name}: the bolt of tick ${tick} stays`);
        }
      }
      // Without marks (a trail from the shop lies there) nothing falls on the road.
      const bare = Array.from({ length: LOOP }, (_, tick) => at(figure, tick, { marks: false }));
      const under = (figure.room.top + 124) * figure.width;
      assert.ok(bare.every((px, tick) => px.subarray(under).every((colour, n) => colour === figure.base[tick % figure.frames][under + n])), name);
    }
  });

  test('a mark is over in its time and stays within its reach', () => {
    for (const living of Object.keys(LIFE)) {
      for (const [place, faint] of [['walk', false], ['ride', false], ...(living === 'storm' ? [['walk', true]] : [])]) {
        const long = place === 'walk' && living === 'mountain' ? 18 : 0;
        const spare = 12;
        const board = boardOf({ width: REACH.back + long + REACH.on + 2 * spare, height: REACH.up + REACH.down + 2 * spare });
        const mark = { x: REACH.back + spare, y: REACH.up + spare, long, drop: long ? { x: -7, lands: 1 } : null, faint };
        for (let number = 0; number < 24; number += 1) {
          for (let age = 0; age <= LIFE[living][place]; age += 1) {
            board.px.fill(0);
            paintMark(board, living, place, mark, number, age);
            const painted = [...board.px].flatMap((colour, n) => (colour ? [[n % board.width, Math.floor(n / board.width), colour]] : []));
            if (age === LIFE[living][place]) assert.equal(painted.length, 0, `${living} ${place}: still there at ${age}`);
            if (age < 4) assert.ok(painted.length > 6, `${living} ${place}: nothing at ${age}`);
            for (const [x, y, colour] of painted) {
              assert.equal(colour >>> 24, 255);
              assert.ok(x >= spare && x < board.width - spare && y >= spare && y < board.height - spare, `${living} ${place} ${number} at ${age} reaches ${x - mark.x}, ${y - mark.y}`);
            }
          }
        }
      }
    }
  });

  // In a guild's five they go clear of each other, and what lies on the road is
  // cut off where the next one begins: an eye cut in two was no eye.
  test('an eye that comes near the next one in the line closes before it gets there, a feather and a rose go out', () => {
    const board = boardOf({ width: 80, height: 40 });
    const mark = { x: 40, y: 20, long: 0 };
    for (const living of ['moth', 'bird', 'glass']) {
      for (const place of ['walk', 'ride']) {
        for (let room = 0; room < 140; room += 1) {
          let open = 0;
          for (let age = 0; age < LIFE[living][place]; age += 1) {
            const far = room - age * 11.75;
            board.px.fill(0);
            paintMark(board, living, place, mark, 0, lookOf(living, place, age, far, 11.75));
            const first = [...board.px].reduce((least, colour, n) => (colour ? Math.min(least, n % board.width) : least), Infinity);
            assert.ok(mark.x - first <= Math.max(0, far) || first === Infinity, `${living} ${place}: ${far} pixels away it reaches ${mark.x - first}`);
            open = Math.max(open, new Set([...board.px].flatMap((colour, n) => (colour ? [Math.floor(n / board.width)] : []))).size);
          }
          // Where there is room for a few steps it is there whole.
          if (room > 70) assert.ok(open >= (place === 'walk' ? 7 : 5), `${living} ${place}: ${room} pixels, open ${open}`);
        }
      }
    }
    // Dust, frost and sparks end where they are.
    for (const living of ['mountain', 'storm']) assert.equal(lookOf(living, 'walk', 9, 1, 11.75), 9);
  });

  test('every mount on the ground has its hooves’ places, each on a hoof that stands there (data/animations.json)', () => {
    for (const [id, mount] of Object.entries(mounts)) {
      if (id === 'companion-horse') continue;
      assert.equal(Boolean(mount.hooves), !mount.flies, id);
      if (!mount.hooves) continue;
      const { stride, falls } = mount.hooves;
      assert.equal(mount.frames % stride, 0, `${id}: a stride of ${stride} in ${mount.frames} pictures`);
      assert.equal(falls.length, 4, id);
      // (Of a mount in layers the pictures are flight.js's.)
      if (!mount.file) continue;
      const alpha = alphaOf(mount.file);
      for (const [picture, x, y] of falls) {
        const solid = (column, row) => alpha[row]?.[picture * mount.width + column] > 0;
        assert.ok([-2, -1, 0, 1, 2].some((side) => solid(x + side, y)), `${id}: no hoof at ${x}, ${y} of picture ${picture}`);
        assert.ok(![-1, 0, 1].some((side) => solid(x + side, y + 2)), `${id}: more of it under ${x}, ${y} of picture ${picture}`);
      }
    }
  });
});

describe('on the page', () => {
  const page = narratorPage();
  const saved = { Image: globalThis.Image, CSS: globalThis.CSS };
  let walkScene;
  let portraitLayers;
  let setMotion;

  before(async () => {
    await page.ready;
    page.state.content = { ...page.state.content, animations: { ...animations, moments: { firstSeconds: [0, 0], seconds: [0, 0] } }, cosmetics: { items } };
    // The portrait's layers ask whether a picture is drawn (cosmetics.js).
    globalThis.SVGElement ??= class {};
    // Pictures out of the repository, and canvases that only keep what is put on them.
    globalThis.Image = class {
      async decode() {
        const rows = coloursOf(this.src.split('?')[0].slice(1));
        Object.assign(this, { naturalWidth: rows[0].length, naturalHeight: rows.length, data: Uint8ClampedArray.from(rows.flat(2)) });
      }
    };
    const { createElement } = globalThis.document;
    globalThis.document.createElement = (tag) => {
      const node = createElement(tag);
      if (tag !== 'canvas') return node;
      let drawn;
      const context = {
        drawImage: (image) => (drawn = image),
        getImageData: () => ({ data: drawn.data }),
        createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
        putImageData: (image) => (node.shows = image.data),
        clearRect() {},
      };
      for (const side of ['width', 'height']) Object.defineProperty(node, side, { get: () => Number(node.getAttribute(side)), set: (value) => node.setAttribute(side, value) });
      return Object.assign(node, { getContext: () => context });
    };
    ({ walkScene } = await import('../src/client/scenes.js'));
    ({ portraitLayers } = await import('../src/client/cosmetics.js'));
    ({ setMotion } = await import('../src/client/motion.js'));
    setMotion('on');
  });
  after(() => Object.assign(globalThis, saved));

  const someone = (more = {}, mount = null) => ({ classId: 'mage', appearance: 'male', skin: null, evolution: null, mount: mount && { id: mount }, cosmetics: { outfit: 'wrath-of-heavens', ...more } });
  const scene = async (character, others = []) => {
    const { element } = walkScene({ regionId: 'windfalls', party: { walkers: others } }, character);
    await settled();
    const count = (name) => element.find((node) => node.classList.contains(name)).length;
    return { element, count, alive: () => [count('epic-figure'), count('epic-road'), count('epic-marks')] };
  };

  test('a walker lives with its steps on the road, a rider with the hooves; over a trail from the shop neither leaves any', async () => {
    assert.deepEqual((await scene(someone())).alive(), [1, 2, 2]);
    assert.deepEqual((await scene(someone({}, 'horse'))).alive(), [1, 2, 2]);
    assert.deepEqual((await scene(someone({ trail: 'trail-fire' }))).alive(), [1, 0, 0]);
    assert.deepEqual((await scene(someone({ trail: 'trail-fire' }, 'horse'))).alive(), [1, 0, 0]);
    // Any other outfit is as it always was.
    for (const outfit of ['eclipse', null]) assert.deepEqual((await scene(someone({ outfit }))).alive(), [0, 0, 0]);
  });

  test('in a line where they go clear of each other (a guild’s five) its marks end before the next one', async () => {
    globalThis.CSS = { supports: (name) => name === 'zoom' };
    const others = [{ classId: 'warrior', appearance: 'female', skin: null, outfit: 'mountain-spirit', mount: 'horse' }, { classId: 'warrior', appearance: 'male', skin: null, outfit: 'eclipse', mount: null }];
    const drawn = (how) => walkScene({ regionId: 'windfalls', party: { walkers: others } }, someone(), how).element;
    const [apart, beside] = [drawn({ clear: true, width: 366 }), drawn()];
    globalThis.CSS = saved.CSS;
    await settled();
    const of = (element, name) => element.find((node) => node.classList.contains(name));
    assert.deepEqual(of(apart, 'epic-ground').map((ground) => of(ground, 'epic-road').length), [2, 2]);
    assert.deepEqual([of(beside, 'epic-ground').length, of(beside, 'epic-road').length], [0, 4]);
  });

  test('one drawn anew is alive at once, the picture itself put away', async () => {
    await scene(someone());
    const { element } = walkScene({ regionId: 'windfalls' }, someone());
    const [figure] = element.find((node) => node.classList.contains('epic-figure'));
    assert.ok(figure && !figure.hidden && figure.shows?.some(Boolean));
    assert.equal(figure.parentNode.style.backgroundImage, 'none');
    // (While the marks of one half are gone, there are some on the other.)
    assert.ok(element.find((node) => node.classList.contains('epic-marks')).some((marks) => marks.shows));
  });

  test('the others on the way live too, but not with the economical animations; without any everybody stands as drawn', async () => {
    const others = [{ classId: 'warrior', appearance: 'female', skin: null, outfit: 'mountain-spirit', mount: 'horse' }, { classId: 'warrior', appearance: 'male', skin: null, outfit: 'mountain-spirit' }];
    assert.deepEqual((await scene(someone(), others)).alive(), [3, 6, 6]);
    setMotion('saving');
    assert.deepEqual((await scene(someone(), others)).alive(), [1, 2, 2]);
    setMotion('off');
    const { element } = await scene(someone(), others);
    const hidden = (name) => element.find((node) => node.classList.contains(name)).map((node) => Boolean(node.hidden));
    assert.deepEqual([hidden('epic-figure'), hidden('epic-road')], [[true], [true, true]]);
    assert.notEqual(element.find((node) => node.classList.contains('scene-walker'))[0].style.backgroundImage, 'none');
    setMotion('on');
  });

  test('beside those who ride a walker is smaller, and its marks go as much farther on its road, so that they keep to everybody’s', async () => {
    const { element } = await scene(someone(), [{ classId: 'warrior', appearance: 'male', skin: null, mount: 'horse' }]);
    const away = (root) => root.find((node) => node.classList.contains('epic-road')).map((road) => Number.parseFloat(road.style.getPropertyValue('--away')));
    const seconds = (STEPS * 4) / TICKS;
    assert.deepEqual(away(element).map(Math.round), [1, 1].map(() => Math.round((-pathSpeed * seconds) / 0.7)));
    assert.deepEqual(away((await scene(someone())).element), [1, 1].map(() => -pathSpeed * seconds));
  });

  test('and its pixels, which take no whole number of the screen’s there, are enlarged to one and brought down softly, a rider’s left as they are', async () => {
    globalThis.CSS = { supports: (name) => name === 'zoom' };
    globalThis.window.devicePixelRatio = 3;
    const { element } = await scene(someone(), [{ classId: 'warrior', appearance: 'male', skin: null, outfit: 'mountain-spirit', mount: 'horse' }]);
    const drawn = element.find((node) => node.classList.contains('epic-figure')).map((canvas) => [canvas.classList.contains('epic-figure--soft'), canvas.width / Number.parseFloat(canvas.style.width)]);
    assert.deepEqual(drawn, [[true, 3], [false, 1]]);
    const [alone] = (await scene(someone())).element.find((node) => node.classList.contains('epic-figure'));
    assert.deepEqual([alone.classList.contains('epic-figure--soft'), alone.width], [false, Number.parseFloat(alone.style.width)]);
    globalThis.CSS = saved.CSS;
    delete globalThis.window.devicePixelRatio;
  });

  // The bear, the dragon and their kind are drawn in a worker (flight-stage.js),
  // the rider and the marks of the paws with them.
  test('a rider in a flight is painted by the flight’s own painter, by which picture it is since the start', async () => {
    const { figureFor, livingPicture } = await import('../src/client/epic-figure.js');
    const { sizesOf } = await import('../src/client/flight.js');
    const size = { width: 96, height: 104 };
    const lives = { living: 'storm', map: '/art/epic/riders/skin-wrath-of-heavens-male.png', seed: 1, every: 3 };
    const rider = { src: '/art/riders/skin-wrath-of-heavens-male.png', ...size, rises: [0, 3, 7], lives };
    const figure = await figureFor(rider.src, lives, 'ride', { ...size, frames: 1 });
    const { canvas, paint } = livingPicture(rider);
    const shown = () => new Uint32Array(canvas.shows.buffer);
    // A new picture every third one of the mount's, and never for nothing.
    assert.deepEqual([0, 1, 2, 3, 4, 6, 5].map(paint), [true, false, false, true, false, true, true]);
    paint(3 * 100);
    assert.deepEqual(shown(), at(figure, 100 + STEPS * 4, lives));
    // With the animations off it stands as it is drawn.
    assert.deepEqual([paint(-1), paint(-1)], [true, false]);
    assert.deepEqual(shown(), figure.base[0]);
    // Its canvas has room for the cloud that flies behind it, any other's not.
    const over = (one) => sizesOf({ flight: { width: 155, height: 123, layers: [] }, rider: one, light: null }).over;
    assert.deepEqual([over(rider), over({ ...rider, lives: undefined })], [{ width: 126, height: 120 }, { width: 96, height: 114 }]);
  });

  test('the marks are painted only at the pictures at which one looks another way, and cleared when the last is over', async () => {
    const { groundPainter } = await import('../src/client/epic-figure.js');
    const canvas = Object.assign(globalThis.document.createElement('canvas'), { width: 60, height: 24 });
    const mark = { tick: 5, x: 30, y: 19, long: 0, drop: null };
    const { draw } = groundPainter({ living: 'storm', place: 'ride', loop: 48, every: 3, halves: [{ width: 60, height: 24, marks: [{ mark, at: 5, number: 2 }] }] }, [canvas]);
    const drawn = (picture) => {
      canvas.shows = null;
      draw(picture);
      return canvas.shows && new Uint32Array(canvas.shows.buffer).some(Boolean);
    };
    assert.deepEqual([0, 4].map(drawn), [null, null]);
    assert.deepEqual([5, 6, 7, 8].map(drawn), [true, null, null, true]);
    assert.deepEqual([5 + LIFE.storm.ride * 3, 40].map(drawn), [false, null]);
  });

  test('a portrait has it over its picture, any other outfit’s has nothing', async () => {
    const over = (outfit) => portraitLayers({ classId: 'mage', appearance: 'male', skin: null, evolution: null, outfit })[0].find((node) => node.classList.contains('epic-portrait'));
    const [canvas] = over('wrath-of-heavens');
    await settled();
    assert.ok(canvas.classList.contains('sprite--portrait') && !canvas.hidden);
    // (Where the browser cannot measure its box, as large as the picture: epic-size.test.js.)
    assert.deepEqual([canvas.width, canvas.height], [96, 128]);
    assert.equal(canvas.parentNode.childNodes.indexOf(canvas), canvas.parentNode.childNodes.findIndex((node) => node.tagName === 'IMG' && node.classList.contains('sprite--portrait')) + 1);
    assert.equal(over('eclipse').length, 0);
  });
});
