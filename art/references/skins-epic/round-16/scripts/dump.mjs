// dump.mjs <living> <look> <male|female> <portrait|walk|ride> <out.raw> [seed]: a figure at each tick of the whole loop
// as the game's own painters draw it (src/client/epic-paint.js), and of a walk and a ride the marks on the road, each at
// each of its ages. stage.py puts them on the road.
import { writeFileSync } from 'node:fs';
import { LIFE, REACH, paintMark } from '../../../../../src/client/epic-ground.js';
import { LOOP, TICKS, figureOf, marksOf, paintFigure } from '../../../../../src/client/epic-paint.js';
import { coloursOf } from '../../../../../test/helpers/png.js';

const [living, look, appearance, place, out, seed = '0'] = process.argv.slice(2);
const SIZES = { portrait: ['portraits', { width: 96, height: 128, frames: 1 }], walk: ['walkers', { width: 128, height: 128, frames: 8 }], ride: ['riders', { width: 96, height: 104, frames: 1 }] };
const opened = (file) => Uint32Array.from(coloursOf(file).flat(), ([r, g, b, a]) => (a ? ((a << 24) | (b << 16) | (g << 8) | r) >>> 0 : 0));
const [kind, size] = SIZES[place];
const figure = figureOf(living, place, opened(`art/${kind}/${look}-${appearance}.png`), opened(`art/epic/${kind}/${look}-${appearance}.png`), size);
const back = 94 / TICKS;
const how = { seed: Number(seed), marks: true, back };
const board = { width: figure.width, height: figure.height, px: new Uint32Array(figure.width * figure.height) };
const all = new Uint32Array(board.px.length * LOOP);
for (let tick = 0; tick < LOOP; tick += 1) {
  paintFigure(figure, tick, board, how);
  all.set(board.px, tick * board.px.length);
}
writeFileSync(out, Buffer.from(all.buffer));
const info = { width: figure.width, height: figure.height, room: figure.room, ticks: LOOP };
if (place !== 'portrait') {
  const life = LIFE[living][place];
  const marks = place === 'walk' ? marksOf(figure, back, how.seed) : Array.from({ length: 48 }, () => ({ tick: 0, x: 0, y: 0, long: 0, drop: null }));
  const [x, y] = [REACH.back + 4, REACH.up + 4];
  const road = { width: x + 24 + REACH.on + 4, height: y + REACH.down + 4, px: new Uint32Array(0) };
  road.px = new Uint32Array(road.width * road.height);
  const shots = new Uint32Array(road.px.length * life * marks.length);
  marks.forEach((mark, n) => {
    for (let age = 0; age < life; age += 1) {
      road.px.fill(0);
      paintMark(road, living, place, { ...mark, x, y }, n, age);
      shots.set(road.px, (n * life + age) * road.px.length);
    }
  });
  writeFileSync(`${out}.marks`, Buffer.from(shots.buffer));
  Object.assign(info, { life, marks: marks.map((mark) => ({ tick: mark.tick, x: mark.x, y: mark.y })), mark: { width: road.width, height: road.height, x, y } });
}
writeFileSync(`${out}.json`, JSON.stringify(info));
