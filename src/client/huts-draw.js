// The Teren Bractw drawn on a canvas from its plan (huts-plan.js): the
// ground, the terrace of earth a dug cellar opens, the oak, the huts cut
// open with their rooms, the people alive in them and the goods waiting to
// be gathered. Everything is drawn at the drawings' own pixel and brought to
// the screen as sharp.js brings a figure: enlarged without smoothing to a
// few whole pixels each, then down smoothly by the browser itself, so every
// pixel has one size.
//
// A phone shows the whole glade so small that a pixel of the drawings is only
// two of the screen's, or one: then the canvas has exactly those, and nothing
// is brought down.
//
// The still picture is painted once for a plan and kept; a frame lays the
// light, the people and the goods over the part on the screen. A person is
// one drawing: they breathe, bend over their work, turn round and go a few
// steps in small hops (`living`), by the clock alone, so nothing is kept
// between two frames.

import { hutsArt } from './art.js';
import { SAFARI } from './flight.js';
import { groundOf } from './huts-ground.js';
import { bubble, bubbleOf, bubblePictures, campfire, forgetMinis, ice, mini, troubleAt, troubleInRoom, troublePictures, visitor, visits } from './huts-life.js';
import { ROOM } from './huts-plan.js';

const GLOW = 32;

// The light of a room: where its fire or lamp is, how far it shines and its
// colour.
const FIRE = '255,176,86';
const LAMP = '255,214,130';
const LIGHTS = {
  kitchen: [20, 46, 50, FIRE],
  'hunters-store': [112, 62, 36, FIRE],
  smokehouse: [24, 60, 46, FIRE],
  'counting-room': [44, 46, 36, LAMP],
  granary: [40, 40, 40, LAMP],
  brewery: [104, 66, 42, FIRE],
  'herb-room': [70, 30, 38, LAMP],
  'drying-loft': [66, 40, 40, LAMP],
  'still-room': [24, 64, 42, FIRE],
  forge: [24, 46, 54, FIRE],
  workshop: [68, 20, 44, LAMP],
  gallery: [67, 20, 48, LAMP],
};
// The windows drawn in full daylight take the colour of the hour.
const WINDOWED = new Set(['granary', 'drying-loft']);
// The ground, the huts and the sky in the windows by the part of the day
// (dayPart in scenes.js): saturation and brightness of the ground, the
// brightness of the rooms, the window.
const HOURS = {
  dawn: { ground: [0.6, 0.8], room: 1.12, window: [168, 176, 186] },
  day: { ground: [0.72, 0.94], room: 1.16, window: [196, 214, 214] },
  dusk: { ground: [0.55, 0.68], room: 1.14, window: [112, 122, 150] },
  night: { ground: [0.42, 0.5], room: 1.06, window: [44, 58, 92] },
};
// The colour of the air at each of them, where a window shows the glade at
// another hour than it is (`stage`): red, green, blue and how thick.
const AIR = { dawn: [214, 120, 80, 0.2], day: [200, 170, 120, 0], dusk: [120, 44, 60, 0.3], night: [8, 14, 52, 0.52] };
const GRASS = ['#2c4a26', '#36592b', '#23401f', '#3f6531', '#152613'];
const SNOW = ['#a9c3dc', '#c3d8ea', '#93b1cf', '#d6e6f4', '#5b7796'];
// Who works bent over something, and whether sparks fly.
const WORKING = { forging: 0.9, digging: 0.75 };

// A bowl over the kitchen while the pot is empty.
const BOWL = ['....o....', '....o....', '.........', '#########', '#wwwwwww#', '.#wwwww#.', '..#####..'];
const BOWL_COLOURS = { '#': '#c98a55', w: '#6b4128', o: '#ff9a84' };

// The signs over the picture, each with a dark line round it: how somebody
// carried would do in a room, who would change places with them, what is
// being built or can be, and somebody new.
const GOLD = '#ffe08a';
const SIGNS = {
  up: { rows: ['....#....', '...###...', '..#####..', '.#######.', '#########', '...###...', '...###...', '...###...', '...###...'], colours: { '#': GOLD } },
  down: { rows: ['...###...', '...###...', '...###...', '...###...', '#########', '.#######.', '..#####..', '...###...', '....#....'], colours: { '#': '#ff8a72' } },
  swap: { rows: ['...#.........', '..##.........', '.##########..', '###########..', '.##########..', '..##.........', '...#.........', '.............', '.........#...', '.........##..', '..##########.', '..###########', '..##########.', '.........##..', '.........#...'], colours: { '#': GOLD } },
  hammer: { rows: ['..#####......', '.#######33...', '#########3...', '####11###....', '.##1221##....', '...1221......', '....1221.....', '.....1221....', '......1221...', '.......1221..', '........1221.', '.........121.', '..........1..'], colours: { '#': '#aeb6c0', 3: '#e8edf2', 1: '#7d5a3c', 2: '#c08a52' } },
  // Whom a room works for: the house, the player's backpack, the wagon.
  house: { rows: ['....#....', '...###...', '..#####..', '.#######.', '#########', '.##...##.', '.##...##.', '.##...##.'], colours: { '#': '#e6d6a8' } },
  you: { rows: ['...###...', '..#...#..', '.#######.', '#########', '#########', '.........', '####.####', '#########', '.#######.'], colours: { '#': '#e6d6a8' } },
  wagon: { rows: ['.#######.', '#########', '#########', '#########', '.#######.', '..#...#..', '.###.###.', '..#...#..'], colours: { '#': '#e6d6a8' } },
  // Somebody tired, and somebody asleep.
  tired: { rows: ['#####....', '...#.....', '..#......', '.#...####', '#####..#.', '......#..', '.....####'], colours: { '#': '#bcd6f2' } },
  asleep: { rows: ['####', '..#.', '.#..', '####'], colours: { '#': '#bcd6f2' } },
  // A room in somebody's care.
  care: { rows: ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'], colours: { '#': '#e0525c' } },
  // A song at the table.
  note: { rows: ['..##', '..#.', '..#.', '###.', '##..'], colours: { '#': '#ffe9ae' } },
  new: { rows: ['###', '###', '###', '###', '###', '###', '.#.', '...', '###', '###'], colours: { '#': GOLD } },
};
const signs = new Map();
// A sign painted once, its line and all.
function signOf(name) {
  if (!signs.has(name)) {
    const { rows, colours } = SIGNS[name];
    const [canvas, context] = board(rows[0].length + 4, rows.length + 4);
    const dots = (paint, dx, dy) => rows.forEach((row, j) => [...row].forEach((dot, i) => {
      if (dot === '.') return;
      context.fillStyle = paint ?? colours[dot];
      context.fillRect(i + 2 + dx, j + 2 + dy, 1, 1);
    }));
    for (let dx = -2; dx <= 2; dx += 1) for (let dy = -2; dy <= 2; dy += 1) if (Math.abs(dx) + Math.abs(dy) < 4) dots('#120d0b', dx, dy);
    dots(null, 0, 0);
    signs.set(name, canvas);
  }
  return signs.get(name);
}

// Where the heads lie in the bedrooms: the middle of each pillow, by the
// room's level and by the side its first bunk stands on (`left`: the
// Strażnica and the Ogród at the first level), and which way the feet are: to
// the right (1), to the left (-1), or towards the viewer (0).
const PILLOWS = {
  1: { left: [[13, 55, 1], [13, 32, 1]], right: [[123, 55, -1], [123, 32, -1]] },
  2: { left: [[120, 53, -1], [123, 29, -1], [31, 24, 0]], right: [[16, 53, 1], [12, 29, 1], [105, 24, 0]] },
  3: { left: [[12, 55, 1], [124, 55, -1], [12, 32, 1], [124, 32, -1]], right: [[12, 55, 1], [124, 55, -1], [12, 32, 1], [124, 32, -1]] },
};
const bunkSide = (room) => (room.hut === 'hunters' || room.hut === 'herbalists' ? 'left' : 'right');

// A picture lying down: turned a quarter, its top to the left or the right.
const lying = new Map();
function laid(image, id, feet) {
  const key = `${id}:${feet}`;
  if (!lying.has(key)) {
    const [canvas, context] = board(image.height, image.width);
    context.translate(feet > 0 ? 0 : image.height, feet > 0 ? image.width : 0);
    context.rotate((feet > 0 ? -1 : 1) * (Math.PI / 2));
    context.drawImage(image, 0, 0);
    lying.set(key, canvas);
  }
  return lying.get(key);
}

// Who has already come up the path since the page was opened.
const come = new Set();
// How fast somebody new walks up to the oak, pixels a second.
const PACE = 46;

const pictures = new Map();
function picture(id) {
  let loading = pictures.get(id);
  if (!loading) {
    loading = new Promise((resolve) => {
      const file = id.startsWith('/') ? id : hutsArt(id);
      if (!file) return resolve(null);
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = file;
    });
    pictures.set(id, loading);
  }
  return loading;
}

// In Safari's engine every canvas of the glade stays in the page's own memory,
// as the mounts' and the chests' do (strip.js, gate-chest-fx.js), and not in
// the graphics'. There small pictures come from canvas to canvas four times as
// fast and the scene of a window ten times (tools/iphone-glade.mjs), and what
// is painted once does not hang on the graphics' memory, which a phone may
// take from a page that is away.
const KEPT = SAFARI ? { willReadFrequently: true } : undefined;

// A canvas off the screen; `reads`: its pixels are read back.
function board(width, height, reads = false) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', reads ? { willReadFrequently: true } : KEPT);
  context.imageSmoothingEnabled = false;
  return [canvas, context];
}

// A round light of a colour, painted once at each size and laid as strong as
// wanted: a gradient made anew for every lamp and person would cost a slow
// phone more than all the rest.
const lights = new Map();
function shineAt(c, colour, x, y, reach, strength) {
  const key = `${colour}:${reach}`;
  if (!lights.has(key)) {
    const [canvas, context] = board(reach * 2, reach * 2);
    const glow = context.createRadialGradient(reach, reach, 1, reach, reach, reach);
    glow.addColorStop(0, `rgba(${colour},1)`);
    glow.addColorStop(1, `rgba(${colour},0)`);
    context.fillStyle = glow;
    context.fillRect(0, 0, reach * 2, reach * 2);
    lights.set(key, canvas);
  }
  c.globalAlpha = Math.max(0, Math.min(1, strength));
  c.drawImage(lights.get(key), Math.round(x - reach), Math.round(y - reach));
  c.globalAlpha = 1;
}

const hash = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const clamp = (x) => Math.max(0, Math.min(1, x));

function pixelsOf(image) {
  const [, context] = board(image.width, image.height, true);
  context.drawImage(image, 0, 0);
  return context.getImageData(0, 0, image.width, image.height);
}

// A picture in another light: `saturation` and `brightness` as the filters
// of the same names, reckoned pixel by pixel, as Safari's canvas has no
// filters. With `sky` a window drawn in full daylight takes that colour.
function lit(image, saturation, brightness, sky = null) {
  const [canvas, context] = board(image.width, image.height, true);
  context.drawImage(image, 0, 0);
  const picture = context.getImageData(0, 0, image.width, image.height);
  const { data } = picture;
  for (let k = 0; k < data.length; k += 4) {
    const low = Math.min(data[k], data[k + 1], data[k + 2]);
    if (sky && low > 196) {
      for (let c = 0; c < 3; c += 1) data[k + c] = (sky[c] * low) / 240;
      continue;
    }
    const grey = 0.213 * data[k] + 0.715 * data[k + 1] + 0.072 * data[k + 2];
    for (let c = 0; c < 3; c += 1) data[k + c] = (grey + (data[k + c] - grey) * saturation) * brightness;
  }
  context.putImageData(picture, 0, 0);
  return canvas;
}

// Turf hanging over an edge at `y`, `under` it a dark line.
function turf(context, width, y, skip, blades) {
  for (let x = 0; x < width; x += 1) {
    if (skip(x)) continue;
    const deep = 2 + Math.floor(hash(Math.floor(x / 2) + 5) * 4) + (hash(x * 3) > 0.7 ? 1 : 0);
    for (let j = -3; j < deep; j += 1) {
      context.fillStyle = j === deep - 1 ? blades[4] : blades[Math.floor(hash(x * 7 + j * 13) * 4)];
      context.fillRect(x, y + j, 1, 1);
    }
  }
}

// The terrace: earth with its roots and stones, the turf over it and, on a
// phone, the steps that take the path down.
function terrace(context, plan, { y, h, stairs }, earth, roots, blades) {
  const { width, middle } = plan;
  context.save();
  context.beginPath();
  context.rect(0, y, width, h);
  context.clip();
  for (let x = 0; x < width; x += earth.width) context.drawImage(earth, x, y - 40);
  context.fillStyle = 'rgba(12,8,10,.2)';
  context.fillRect(0, y, width, h);
  const shade = context.createLinearGradient(0, y, 0, y + 16);
  shade.addColorStop(0, 'rgba(0,0,0,.55)');
  shade.addColorStop(1, 'rgba(0,0,0,0)');
  context.fillStyle = shade;
  context.fillRect(0, y, width, 16);
  if (!stairs && roots) context.drawImage(roots, Math.round(middle - roots.width / 2), y - 10);
  context.restore();
  const steps = (x) => stairs && Math.abs(x - middle) < 14;
  if (stairs) {
    context.fillStyle = '#100b0a';
    context.fillRect(middle - 15, y, 30, h);
    for (let step = y; step < y + h - 2; step += 8) {
      for (const [dy, dh, colour] of [[0, 3, '#8b6a48'], [0, 1, '#a9835a'], [3, 3, '#4a3423'], [6, 2, '#2a1c15']]) {
        context.fillStyle = colour;
        context.fillRect(middle - 12, step + dy, 24, dh);
      }
    }
    for (const x of [middle - 14, middle + 12]) {
      context.fillStyle = '#5a4029';
      context.fillRect(x, y - 2, 2, h + 2);
      context.fillStyle = '#7d5a3c';
      context.fillRect(x, y - 2, 1, h + 2);
    }
  }
  turf(context, width, y, steps, blades);
  if (y + h < plan.height - 2) {
    const foot = context.createLinearGradient(0, y + h, 0, y + h + 9);
    foot.addColorStop(0, 'rgba(4,7,4,.6)');
    foot.addColorStop(1, 'rgba(4,7,4,0)');
    context.fillStyle = foot;
    context.fillRect(0, y + h, width, 9);
    for (let x = 0; x < width; x += 1) {
      if (steps(x)) continue;
      const tall = Math.floor(hash(x * 11 + 3) * 4);
      context.fillStyle = blades[tall % 3];
      context.fillRect(x, y + h - tall, 1, tall + 1);
    }
  }
}

// Where the people of a room stand: beside one another in the free middle
// of the floor, a master first.
const PLACES = { 1: [66], 2: [54, 98], 3: [40, 72, 104], 4: [30, 58, 84, 110], 5: [22, 45, 68, 91, 114] };
// The same while they keep away from somebody who has come into the room.
const AWAY = { 1: [28], 2: [20, 46], 3: [16, 36, 56], 4: [14, 30, 46, 62], 5: [12, 26, 40, 54, 68] };

// Everybody at the table of a feast, from its middle: those behind it in two
// rows, and in front at its ends the one the player sits beside first.
const TABLE = 92;
const BEHIND = [0, -20, 20, -40, 40];
const FARTHER = [-10, 10, -30, 30, -50, 50];
const ENDS = [-60, 60, -76, 76, -92, 92];
const tableOf = (plan) => ({ x: plan.oak.x + 80, y: plan.table });

// What a person does at `time` (seconds): stands and works at their own
// spot, now and then goes a few steps and comes back. `seed` keeps two of
// them from moving as one.
function living({ spot, floor, trade, seed, way, still, scared, sleeps }, time) {
  if (sleeps) return { x: spot, y: floor, up: 0, flip: false };
  if (way) {
    way.from ??= time;
    let left = (time - way.from) * PACE;
    for (let k = 1; k < way.points.length; k += 1) {
      const [x0, y0] = way.points[k - 1];
      const [x1, y1] = way.points[k];
      const long = Math.hypot(x1 - x0, y1 - y0);
      if (left < long) {
        const share = left / long;
        return { x: x0 + (x1 - x0) * share, y: y0 + (y1 - y0) * share, up: Math.round(Math.abs(Math.sin(time * 7)) * 3), flip: x1 < x0, comes: true };
      }
      left -= long;
    }
  }
  if (still || scared) return { x: spot, y: floor, up: scared ? (Math.sin(time * 11 + seed) > 0.7 ? 1 : 0) : (time * 0.7 + hash(seed)) % 1 < 0.5 ? 0 : 1, flip: false };
  const round = 11 + hash(seed) * 6;
  const at = ((time + hash(seed + 1) * round) % round) / round;
  const reach = (hash(seed + 2) < 0.5 ? -1 : 1) * (12 + Math.floor(hash(seed + 3) * 8));
  const going = at > 0.62 && at < 0.7 ? (at - 0.62) / 0.08 : at >= 0.7 && at < 0.86 ? 1 : at >= 0.86 && at < 0.94 ? 1 - (at - 0.86) / 0.08 : 0;
  const walks = going > 0 && going < 1;
  const x = spot + reach * going;
  const rate = WORKING[trade];
  if (walks) return { x, y: floor, up: Math.round(Math.abs(Math.sin(going * Math.abs(reach) * 0.35)) * 3), flip: at < 0.8 ? reach < 0 : reach > 0 };
  if (rate && going === 0) {
    const swing = (time * rate + hash(seed)) % 1;
    return { x, y: floor, up: swing < 0.2 ? 2 : swing < 0.32 ? 1 : 0, flip: false, sparks: swing > 0.32 && swing < 0.55 };
  }
  return { x, y: floor, up: (time * 0.7 + hash(seed)) % 1 < 0.5 ? 0 : 1, flip: going === 1 ? reach > 0 : hash(seed + 4) < 0.4 };
}

// The Strażnica's roof is narrower than the others', and so are the rooms
// under it: by so much on each side (huts-plan.js).
const sideOf = (room) => room.side;

export class HutsPicture {
  // `canvas` shows `high` rows of the plan at `cam`; `goodSrc(good)` is the
  // picture of a good.
  constructor(canvas, { goodSrc }) {
    this.canvas = canvas;
    this.goodSrc = goodSrc;
    this.cam = 0;
    this.left = 0;
    this.taken = [];
    this.built = [];
    this.key = null;
    // Somebody carried, in the plan's pixels: { id, from, over, prospects, x, y }.
    this.held = null;
  }

  // Takes the place as the server shows it: loads what it needs and paints
  // the still picture anew where the huts have changed.
  // With `winter` the ground and the roofs lie under snow (3383).
  async show(plan, place, hour, winter = false) {
    const tone = HOURS[hour] ?? HOURS.dusk;
    Object.assign(this, { hour, winter });
    const key = JSON.stringify([plan.kind, plan.width, plan.height, hour, winter, plan.rooms.map((room) => [room.id, room.view.level, room.y])]);
    const rooms = plan.rooms.map((room) => `room-${room.id}-${room.view.level}`);
    const goods = plan.rooms.filter((room) => room.view.ready).map((room) => this.goodSrc(room.view.ready));
    const wide = plan.wide ? ['ground-wide-top', 'ground-wide-plain', 'oak-roots'] : ['ground-top', 'ground-plain', 'ground-ring', 'ground-end'];
    const ids = [...wide, 'earth', 'oak', 'store-food', 'store-tools', 'store-medicine', ...place.guests.map((one) => `folk-${one.id}`), ...troublePictures(place.trouble), ...bubblePictures(place.people, this.goodSrc), ...rooms, ...plan.huts.map((hut) => `roof-${hut.id}-${hut.roof.stage}`), ...place.people.flatMap((one) => [`folk-${one.id}`, ...(one.asleep || one.sick ? [`head-${one.id}`] : [])]), 'wagon', 'mare', 'well', 'signpost', ...(place.oak.ready.length > 0 ? ['oak-acorn'] : []), ...(place.evening ? ['feast-table'] : []), ...place.huts.filter((hut) => hut.way).map((hut) => `way-${hut.way.id}`), ...(place.roads.ready && place.roads.ready.kind !== 'store' ? [this.goodSrc(place.roads.ready)] : []), ...goods.filter(Boolean), ...(place.wagon.ready ? [this.goodSrc(place.wagon.ready[0])] : [])];
    const loaded = Object.fromEntries(await Promise.all([...new Set(ids)].map(async (id) => [id, (winter && /^(ground|roof)-/.test(id) && (await picture(`${id}-snow`))) || (await picture(id))])));
    this.pictures = loaded;
    this.plan = plan;
    this.place = place;
    this.lines ??= {};
    if (key !== this.key) {
      this.still = this.paint(plan, loaded, tone, winter);
      this.key = key;
      this.others = {};
    }
    this.people = this.placed(plan, place);
    // What has been built since the last picture shines for a moment.
    const levels = Object.fromEntries(plan.rooms.map((room) => [room.id, room.view.level]));
    if (this.levels) for (const id of Object.keys(levels)) if (levels[id] > (this.levels[id] ?? 0)) this.built.push({ roomId: id, time: null });
    this.levels = levels;
  }

  paint(plan, loaded, tone, winter) {
    const [canvas, context] = board(plan.width, plan.height);
    const need = plan.wide ? { top: 'ground-wide-top', plain: 'ground-wide-plain' } : { top: 'ground-top', plain: 'ground-plain', ring: 'ground-ring', end: 'ground-end' };
    if (Object.values(need).every((id) => loaded[id])) {
      const ground = groundOf(plan, Object.fromEntries(Object.entries(need).map(([name, id]) => [name, pixelsOf(loaded[id])])));
      const [grass, over] = board(ground.width, ground.height);
      over.putImageData(new ImageData(ground.data, ground.width, ground.height), 0, 0);
      context.drawImage(lit(grass, ...tone.ground), 0, 0);
    }
    if (loaded.earth) for (const one of plan.terraces) terrace(context, plan, one, loaded.earth, loaded['oak-roots'], winter ? SNOW : GRASS);
    if (loaded.oak) {
      this.oak = lit(loaded.oak, 0.86, Math.min(1.05, tone.ground[1] + 0.24));
      context.drawImage(this.oak, plan.oak.x, plan.oak.y);
    }
    for (const hut of plan.huts) {
      if (plan.kind !== 'row') {
        context.fillStyle = 'rgba(5,8,4,.42)';
        context.beginPath();
        context.ellipse(hut.x + ROOM.width / 2, hut.base + 1, ROOM.width / 2 + 5, 6, 0, 0, 7);
        context.fill();
      }
      for (const room of hut.rooms) {
        const side = sideOf(room);
        const wide = ROOM.width - side * 2;
        context.fillStyle = '#120d0b';
        context.fillRect(room.x - 2 + side, room.y - 2, wide + 4, ROOM.height + 6);
        const image = loaded[`room-${room.id}-${room.view.level}`];
        if (image) {
          context.drawImage(lit(image, 1, tone.room, WINDOWED.has(room.id) ? tone.window : null), side, 0, wide, ROOM.height, room.x + side, room.y, wide, ROOM.height);
        }
        context.fillStyle = '#5a4029';
        context.fillRect(room.x - 1 + side, room.y + ROOM.height, wide + 2, 3);
        context.fillStyle = '#6d5036';
        context.fillRect(room.x - 1 + side, room.y + ROOM.height, wide + 2, 1);
      }
      const roof = loaded[`roof-${hut.id}-${hut.roof.stage}`];
      if (roof) context.drawImage(roof, hut.x + Math.round((ROOM.width - roof.width) / 2), hut.roof.y);
    }
    return canvas;
  }

  // The player is back at the page. While it was away a phone may have taken
  // from it what its canvases held, and the still picture is painted only
  // once: whether it is gone, and with it all that was kept, so that the next
  // `show` has to make them anew.
  back() {
    const room = this.plan?.rooms[0];
    if (!room || !this.still) return false;
    const [x, y] = [room.x + ROOM.width / 2, room.y + ROOM.height / 2];
    if (this.still.getContext('2d').getImageData(x, y, 1, 1).data[3] > 0) return false;
    for (const kept of [signs, lying, lights]) kept.clear();
    forgetMinis();
    Object.assign(this, { key: null, lines: {}, high: null, part: null, others: {} });
    return true;
  }

  // Who stands under a point of the plan, or null: their spot now, a little
  // wider than the drawing, for a finger (`reach`). With `asking` only those
  // with something over their heads, and that with them: from afar the others
  // are too small to be meant.
  under(x, y, time, { reach = 17, asking = false } = {}) {
    const near = this.people
      .filter((one) => !asking || one.guest || this.bubbleOf(this.place.people.find((person) => person.id === one.id) ?? {}) !== null)
      .map((one) => ({ id: one.id, ...living(one, time) }))
      .filter((one) => Math.abs(one.x - x) <= reach && y <= one.y + 6 && y >= one.y - (asking ? 68 : 46))
      .sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x));
    if (near[0]) return near[0].id;
    // What has gone wrong on the glade.
    const { trouble } = this.place;
    const at = trouble && troubleAt(trouble, this.plan);
    return at && !at.room && Math.abs(at.x - x) <= 32 && y <= at.y + 4 && y >= at.top - 24 ? 'trouble' : null;
  }

  // Everybody with the spot they stand at: in their room, or under the oak
  // while they have none.
  placed(plan, place) {
    if (place.evening) return this.atTable(plan, place);
    const list = [];
    for (const room of plan.rooms) {
      const own = room.view.people;
      // Whoever puts right here what went wrong, and in a hut without a free
      // bunk whoever sleeps by the stove.
      const mends = place.people.filter((one) => one.busy && one.busyAt === room.id).map((one) => one.id);
      const first = plan.huts.find((hut) => hut.id === room.hut)?.rooms[0].id === room.id;
      const sleep = first ? place.people.filter((one) => (one.asleep || one.sick) && !one.bed && one.hut === room.hut).map((one) => one.id) : [];
      const everybody = [...own, ...mends, ...sleep];
      const scared = place.trouble?.room === room.id && (visits(place.trouble) || place.trouble.id === 'fire');
      const spots = scared ? AWAY : PLACES;
      everybody.forEach((id, index) => {
        const one = place.people.find((person) => person.id === id);
        list.push({ id, trade: mends.includes(id) ? 'forging' : one?.trades[0], spot: room.x + sideOf(room) + (spots[everybody.length] ?? spots[5])[Math.min(index, 4)], floor: room.y + ROOM.height - 5, inside: true, room: room.id, scared, sleeps: sleep.includes(id), mends: mends.includes(id), seed: [...id].reduce((sum, letter) => sum * 31 + letter.charCodeAt(0), 7) % 997 });
      });
    }
    // Whoever builds stands at the scaffolding with a hammer's beat.
    for (const site of place.sites) {
      const at = this.siteAt(site, plan);
      list.push({ id: site.by, trade: 'forging', spot: Math.round(at.x + at.wide * 0.68), floor: at.y + at.tall + 1, inside: false, builds: true, seed: 11 });
    }
    // Those at something on the glade, beside the oak or the mare.
    place.people.filter((person) => person.busy && person.busyAt === 'glade').forEach((person, index) => list.push({ id: person.id, trade: 'digging', spot: plan.waits[0] + 22 - index * 24, floor: plan.stand + 4, inside: false, mends: true, seed: 17 + index }));
    const waiting = place.guests.map((guest) => ({ id: guest.id, isNew: true, guest: true }));
    const outside = [...waiting, ...place.people.filter((person) => !person.room && !person.busy && !person.asleep && !person.sick && !person.builds)];
    outside.forEach((person, index) => {
      const spot = plan.waits[index % 2] + (index % 2 === 0 ? -1 : 1) * 24 * Math.floor(index / 2);
      const floor = plan.stand;
      const before = this.people?.find((one) => one.id === person.id);
      // Seen for the first time, they come out of the wood along the path.
      const way = before ? before.way : come.has(person.id) || !person.isNew ? undefined : { from: null, points: [[plan.middle, 6 - index * 40], ...(plan.kind === 'row' ? [] : [[plan.middle, plan.oak.y - 6]]), [spot, floor - (plan.kind === 'row' ? 26 : 76)], [spot, floor]] };
      come.add(person.id);
      list.push({ id: person.id, spot, floor, inside: false, waits: !person.guest, guest: Boolean(person.guest), still: Boolean(person.guest), seed: index + 3, way });
    });
    return list;
  }

  // Everybody at hand round the table under the oak, the farthest first.
  atTable(plan, place) {
    const { x, y } = tableOf(plan);
    const { beside } = place.evening;
    const here = place.people.filter((one) => !one.asleep && !one.sick && !one.busy && !one.builds).sort((a, b) => Number(b.id === beside) - Number(a.id === beside) || Number(b.master) - Number(a.master));
    const [first, ...rest] = here;
    if (!first) return [];
    const seats = [...BEHIND.map((dx) => [dx, -20]), [ENDS[1], 2], ...FARTHER.map((dx) => [dx, -34]), ...ENDS.slice(2).map((dx) => [dx, 2])];
    const spots = [[first, [ENDS[0], 2]], ...rest.slice(0, seats.length).map((one, index) => [one, seats[index]])];
    return spots.map(([one, [dx, dy]], index) => ({ id: one.id, spot: x + dx, floor: y + dy, inside: true, still: true, seed: index * 7 + 3, front: dy > 0, beside: one.id === beside })).sort((a, b) => a.floor - b.floor);
  }

  // The goods of a room fly up from it for a moment (`time`, seconds).
  take(roomId, src, time) {
    this.taken.push({ roomId, src, time });
  }

  // `high` rows of the plan at `cam`, and `wide` columns of them at `left`;
  // `px`: so many of the screen's pixels for one of the drawings', where that
  // is a whole number.
  frame(time, high, { wide = this.plan?.width, px = null } = {}) {
    const { plan } = this;
    if (!plan || !this.still) return;
    const { width } = plan;
    if (this.high !== high || this.width !== width) {
      [this.small, this.pen] = board(width, high);
      this.high = high;
      this.width = width;
    }
    this.compose(this.pen, Math.round(this.cam), high, time);
    // Else as many whole pixels each as the screen has, or one more, three at
    // most: the browser brings the canvas down to its place.
    const { canvas } = this;
    const times = px ?? Math.min(3, Math.max(1, Math.ceil((canvas.clientWidth * devicePixelRatio) / wide - 0.02)));
    if (canvas.width !== wide * times || canvas.height !== high * times) {
      canvas.width = wide * times;
      canvas.height = high * times;
      this.out = canvas.getContext('2d', { alpha: false, ...KEPT });
    }
    // Set each time: a canvas given back to the page forgets it.
    this.out.imageSmoothingEnabled = false;
    this.out.drawImage(this.small, Math.round(this.left), 0, wide, high, 0, 0, wide * times, high * times);
  }

  // The still picture at another part of the day, painted when first asked for.
  stillAt(hour) {
    if (hour === this.hour || !HOURS[hour]) return this.still;
    const { oak } = this;
    this.others[hour] ??= this.paint(this.plan, this.pictures, HOURS[hour], this.winter);
    this.oak = oak;
    return this.others[hour];
  }

  // A part of the picture as it is now (`box`, in the plan's pixels) on a
  // canvas of a sheet, four times its size; `cast` for a moment with
  // somebody, who then stand there alone, `dark` how dark it is, `cold` with
  // the fire gone out; `walls`: from where to where the room in it reaches,
  // with nothing of what lies beside its hut; `light`: `mix` of the way from
  // one part of the day to the next.
  stage(canvas, { x, y, wide, tall, cast = null, dark = 0, cold = false, table = false, walls = null, light = null }, time) {
    if (!this.plan || !this.still) return;
    if (this.part?.canvas.width !== this.plan.width || this.part.canvas.height !== tall) [, this.part] = board(this.plan.width, tall);
    const { held, people, still } = this;
    this.held = null;
    if (light) {
      this.still = this.stillAt(light.from);
      this.later = light.mix > 0 ? [this.stillAt(light.to), light.mix] : null;
    }
    if (cast) this.people = cast;
    this.quiet = Boolean(cast) || table;
    this.alone = Boolean(cast);
    this.cold = cold;
    this.compose(this.part, y, tall, time);
    Object.assign(this, { held, people, still, later: null, quiet: false, alone: false, cold: false });
    if (light) {
      // In the rooms their own fires and lamps burn.
      const [r, g, b, a] = AIR[light.from].map((from, at) => from + (AIR[light.to][at] - from) * light.mix);
      this.part.save();
      this.part.beginPath();
      this.part.rect(0, 0, this.plan.width, tall);
      for (const room of this.plan.rooms) this.part.rect(room.x + sideOf(room), room.y - y, ROOM.width - sideOf(room) * 2, ROOM.height);
      this.part.clip('evenodd');
      this.part.fillStyle = `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a.toFixed(3)})`;
      this.part.fillRect(0, 0, this.plan.width, tall);
      this.part.restore();
    }
    if (dark > 0) {
      this.part.fillStyle = `rgba(6,8,22,${dark})`;
      this.part.fillRect(0, 0, this.plan.width, tall);
    }
    if (walls) {
      this.part.fillStyle = '#120d0b';
      this.part.fillRect(x, 0, walls[0] - x, tall);
      this.part.fillRect(walls[1], 0, x + wide - walls[1], tall);
    }
    if (canvas.width !== wide * 4) {
      canvas.width = wide * 4;
      canvas.height = tall * 4;
    }
    const out = canvas.getContext('2d', KEPT);
    out.imageSmoothingEnabled = false;
    out.drawImage(this.part.canvas, x, 0, wide, tall, 0, 0, wide * 4, tall * 4);
  }

  // The rows from `cam` down as they are at `time`, `high` of them.
  compose(c, cam, high, time) {
    const { plan, pictures: loaded } = this;
    const { width } = plan;
    c.imageSmoothingEnabled = false;
    c.globalAlpha = 1;
    c.fillStyle = '#0c120b';
    c.fillRect(0, 0, width, high);
    c.drawImage(this.still, 0, -cam);
    if (this.later) {
      [, c.globalAlpha] = this.later;
      c.drawImage(this.later[0], 0, -cam);
      c.globalAlpha = 1;
    }
    // On the evening of a feast it is dark but for the fire and the lamps.
    const table = this.place.evening && !this.alone ? tableOf(plan) : null;
    if (table) {
      c.fillStyle = 'rgba(8,9,24,.42)';
      c.fillRect(0, 0, width, high);
      shineAt(c, FIRE, table.x, table.y - 6 - cam, 96, 0.4 + 0.05 * Math.sin(time * 6) * Math.sin(time * 2.7));
    }
    const seen = (y, tall) => y + tall > cam && y < cam + high;
    plan.rooms.forEach((room, index) => {
      const light = LIGHTS[room.id];
      if (!light || !seen(room.y, ROOM.height)) return;
      const [x, y, reach, colour] = light;
      // Nothing burns in a hearth gone cold, nor in a room shut till tomorrow.
      if (this.cold || (room.view.shut && colour === FIRE)) {
        const ash = c.createRadialGradient(room.x + x, room.y + y - cam, 4, room.x + x, room.y + y - cam, 26);
        ash.addColorStop(0, 'rgba(12,12,20,.9)');
        ash.addColorStop(0.55, 'rgba(12,12,20,.72)');
        ash.addColorStop(1, 'rgba(12,12,20,0)');
        c.fillStyle = ash;
        c.fillRect(room.x, room.y - cam, ROOM.width, ROOM.height);
        return;
      }
      const flicker = 0.75 + 0.25 * Math.sin(time * 7 + index * 2) * Math.sin(time * 3.1 + index);
      this.inRoom(c, room, cam, () => shineAt(c, colour, room.x + x, room.y + y - cam, reach, 0.34 * flicker));
    });
    const { held } = this;
    const leaves = held?.over && held.over !== held.from ? held.prospects[held.over]?.leaves : null;
    let goes = null;
    // What is said over the heads is drawn over everything else.
    const said = [];
    this.over = [];
    if (held) this.marks(c, held, cam, high);
    const trouble = this.quiet ? null : this.place.trouble;
    const at = trouble && troubleAt(trouble, plan);
    // The mare and the wagon while it stands on the glade; a stubborn mare
    // stands on the path.
    if (!this.place.wagon.away) {
      const { wagon } = plan;
      const mare = trouble?.id === 'mare' ? { x: at.x - 34, y: at.y } : plan.mare;
      if (loaded.wagon && seen(wagon.y - 70, 72)) c.drawImage(loaded.wagon, wagon.x, wagon.y - loaded.wagon.height - cam);
      if (loaded.mare && seen(mare.y - 50, 52)) {
        c.fillStyle = 'rgba(6,10,4,.35)';
        c.fillRect(mare.x + 8, mare.y - 2 - cam, 44, 3);
        // She grazes: now and then her head goes up by a row.
        const up = Math.sin(time * 1.3) > 0.55 ? 1 : 0;
        const head = 16;
        c.drawImage(loaded.mare, head, 0, loaded.mare.width - head, loaded.mare.height, mare.x + head, mare.y - loaded.mare.height - cam, loaded.mare.width - head, loaded.mare.height);
        c.drawImage(loaded.mare, 0, 0, head, loaded.mare.height, mare.x, mare.y - loaded.mare.height - cam - up, head, loaded.mare.height);
      }
    }
    if (loaded.signpost && seen(plan.signpost.y - 50, 52)) {
      const { x, y } = plan.signpost;
      c.fillStyle = 'rgba(6,10,4,.35)';
      c.fillRect(x + 4, y - 2 - cam, 18, 3);
      c.drawImage(loaded.signpost, x, y - loaded.signpost.height - cam);
    }
    if (loaded.well && seen(plan.well.y - 50, 52)) {
      const { x, y } = plan.well;
      c.fillStyle = 'rgba(6,10,4,.35)';
      c.fillRect(x + 2, y - 2 - cam, loaded.well.width - 4, 3);
      c.drawImage(loaded.well, x, y - loaded.well.height - cam);
      if (trouble?.id === 'well') ice(c, x + 5, y - cam, loaded.well.width - 10, time);
    }
    for (const room of plan.rooms) {
      if (!seen(room.y, ROOM.height)) continue;
      (room.view.asleep ?? []).forEach((id, index) => this.sleeper(c, id, room, index, time, cam));
    }
    if (at?.room && seen(at.room.y, ROOM.height)) this.inRoom(c, at.room, cam, () => troubleInRoom(c, trouble, { x: at.room.x, y: at.room.y - cam, level: at.room.view.level }, time));
    for (const site of this.place.sites) this.works(c, site, time, cam);
    if (at && !at.room) visitor(c, trouble, at, loaded, time, cam);
    let laid = !table;
    for (const one of this.people) {
      if (one.id === held?.id) continue;
      if (!laid && one.front) laid = this.laid(c, table, time, cam);
      const doing = living(one, time);
      if (!seen(doing.y - 60, 70)) continue;
      this.person(c, one, doing, time, cam);
      // Still on the way, they pass behind the oak.
      if (doing.comes && this.oak && doing.y > plan.oak.y) c.drawImage(this.oak, plan.oak.x, plan.oak.y - cam);
      if (one.id === leaves) goes = doing;
      if (held || (this.quiet && !table) || doing.comes) continue;
      const over = [doing.x, doing.y - 45 - cam - (Math.sin(time * 2.4 + one.seed) > 0 ? 0 : 1)];
      if (table) {
        if (one.beside) said.push(() => bubble(c, ...over, { glyph: 'heart' }, time));
        continue;
      }
      const person = this.place.people.find((other) => other.id === one.id);
      const says = one.guest ? { glyph: 'who', asked: true } : person && one.room !== at?.room?.id && this.bubbleOf(person);
      if (says) said.push(() => bubble(c, ...over, says, time));
      else if (one.sleeps) this.sign(c, 'asleep', doing.x + 8, doing.y - 46 - cam - (Math.sin(time * 1.4 + one.seed) > 0 ? 0 : 2));
      else if (one.waits) this.sign(c, 'new', doing.x, doing.y - 53 - cam + (Math.sin(time * 3) > 0 ? 0 : 1));
      if (says) this.over.push({ room: one.room, x: doing.x });
      if (person?.tired && !one.sleeps) this.sign(c, 'tired', doing.x + (says ? 15 : 9), doing.y - (says ? 40 : 47) - cam + (Math.sin(time * 2 + one.seed) > 0 ? 0 : 1));
    }
    if (!laid) this.laid(c, table, time, cam);
    if (table) {
      campfire(c, table.x + 2, table.y + 15 - cam, time);
      // They sing.
      for (let k = 0; k < 4; k += 1) {
        const gone = (time * 0.22 + k / 4) % 1;
        c.globalAlpha = Math.sin(gone * Math.PI);
        this.sign(c, 'note', table.x - 48 + k * 32 + Math.round(Math.sin(time * 1.6 + k * 2) * 5), table.y - 66 - Math.round(gone * 26) - cam);
      }
      c.globalAlpha = 1;
    }
    if (at?.room && seen(at.room.y, ROOM.height)) this.inRoom(c, at.room, cam, () => visitor(c, trouble, at, loaded, time, cam));
    // A room shut till tomorrow lies in the dark.
    for (const room of plan.rooms) if (room.view.shut && !held && seen(room.y, ROOM.height)) this.inRoom(c, room, cam, () => {
      c.fillStyle = 'rgba(8,6,10,.58)';
      c.fillRect(room.x, room.y - cam, ROOM.width, ROOM.height);
    });
    plan.rooms.forEach((room, index) => {
      if (room.view.ready && !held && !this.quiet && seen(room.y, ROOM.height)) this.good(c, loaded[this.goodSrc(room.view.ready)], room.x + this.goodAt(room), room.y + 20 - cam + Math.round(Math.sin(time * 2.6 + index) * 2), 1);
    });
    for (const say of said) say();
    // The red sign over what has gone wrong, or over whom.
    if (trouble && !held) {
      const whom = trouble.person && this.people.find((one) => one.id === trouble.person);
      const [x, y] = whom ? [whom.spot, whom.floor - 45] : trouble.person ? [0, -99] : [at.x, at.top];
      if (seen(y - 24, 30)) bubble(c, x, y - cam - (Math.sin(time * 5) > 0 ? 0 : 2), { glyph: 'alarm' }, time);
    }
    // Whom each room works for, in its upper corner; a new room asks.
    if (!held && !this.quiet) for (const room of plan.rooms) if (room.view.aim && seen(room.y, 20)) {
      const x = room.x + sideOf(room) + 10;
      if (room.view.care) this.sign(c, 'care', x + 13, room.y + 9 - cam);
      if (room.view.told) this.sign(c, room.view.helps || room.view.home ? 'house' : room.view.aim, x, room.y + 9 - cam);
      else this.sign(c, 'new', room.x + ROOM.width / 2, room.y + 13 - cam + (Math.sin(time * 3) > 0 ? 0 : 1));
    }
    if (this.place.wagon.ready && !held && !this.quiet && seen(plan.wagon.y - 90, 60)) this.good(c, loaded[this.goodSrc(this.place.wagon.ready[0])], plan.wagon.x + 38, plan.wagon.y - 62 - cam + Math.round(Math.sin(time * 2.6) * 2), 1);
    // What somebody has brought from the road hangs over the signpost.
    const { ready: brought } = this.place.roads;
    if (brought && !held && !this.quiet && seen(plan.signpost.y - 90, 60)) this.good(c, brought.kind === 'store' ? loaded[`store-${brought.key}`] : loaded[this.goodSrc(brought)], plan.signpost.x + 13, plan.signpost.y - 54 - cam + Math.round(Math.sin(time * 2.6 + 1) * 2), 1);
    const kitchen = plan.rooms.find((room) => room.id === 'kitchen');
    if (kitchen && !held && this.place.house.food.have === 0 && !kitchen.view.ready && seen(kitchen.y, ROOM.height)) this.bowl(c, kitchen.x + ROOM.width / 2, kitchen.y + 22 - cam + (Math.sin(time * 3) > 0 ? 0 : 1));
    this.taken = this.taken.filter((one) => time - one.time < 0.7);
    for (const one of this.taken) {
      const room = plan.rooms.find((candidate) => candidate.id === one.roomId);
      const gone = clamp((time - one.time) / 0.7);
      const [x, y] = room ? [room.x + ROOM.width / 2, room.y + 20] : one.roomId === 'roads' ? [plan.signpost.x + 13, plan.signpost.y - 54] : [plan.wagon.x + 38, plan.wagon.y - 62];
      this.good(c, loaded[one.src], x, y - cam - gone * 40, 1 - gone);
    }
    this.shine(c, time, cam);
    // An acorn on the oak waits for the player, and so does a feast whose
    // table can be laid.
    if (!held && !this.quiet && !table && seen(plan.oak.y, 90)) {
      const { oak, feast } = this.place;
      const x = plan.oak.x + 80;
      if (feast?.ready) bubble(c, x - (oak.ready.length > 0 ? 16 : 0), plan.oak.y + 44 - cam - (Math.sin(time * 2.4) > 0 ? 0 : 1), { glyph: 'ask', asked: true }, time);
      if (oak.ready.length > 0) {
        const ax = x + (feast?.ready ? 16 : 0);
        this.good(c, loaded['oak-acorn'], ax, plan.oak.y + 34 - cam + (Math.sin(time * 3) > 0 ? 0 : 1), 1);
      }
    }
    // What a hut has become hangs at its gable; one that may choose asks.
    if (!held && !this.quiet) for (const hut of plan.huts) {
      const view = this.place.huts.find((one) => one.id === hut.id);
      if (!seen(hut.roof.y - 30, 100)) continue;
      if (view.ways.length > 0) bubble(c, hut.x + ROOM.width / 2, hut.roof.y + 34 - cam - (Math.sin(time * 2.4 + hut.x) > 0 ? 0 : 1), { glyph: 'ask', asked: true }, time);
      const sign = view.way && loaded[`way-${view.way.id}`];
      if (sign) this.shopSign(c, sign, hut.x + ROOM.width / 2, hut.roof.y + 46 - cam);
    }
    // A hut that can grow with what is in store: a hammer over its roof.
    if (!held) for (const hut of plan.huts) if (this.place.builds.some((one) => one.hut === hut.id && one.level === 1 && one.enough) && seen(hut.roof.y, 70)) this.sign(c, 'hammer', hut.x + ROOM.width / 2, hut.roof.y + 58 - cam + (Math.sin(time * 2.2 + hut.x) > 0 ? 0 : 1));
    if (held) this.carried(c, held, cam);
    // Who would change places, beside whoever hangs over them.
    if (goes) this.sign(c, 'swap', goes.x + (goes.x < held.x ? -20 : 20), goes.y - 44 - cam);
  }

  // The laid table, over the knees of those behind it.
  laid(c, { x, y }, time, cam) {
    const image = this.pictures['feast-table'];
    c.fillStyle = 'rgba(6,8,4,.4)';
    c.fillRect(x - 40, y - 2 - cam, 80, 3);
    if (image) c.drawImage(image, x - Math.round(TABLE / 2), y - image.height - cam);
    return true;
  }

  // Draws something of a room, nothing of it past the room's walls.
  inRoom(c, room, cam, draws) {
    const side = sideOf(room);
    c.save();
    c.beginPath();
    c.rect(room.x + side, room.y - cam, ROOM.width - side * 2, ROOM.height);
    c.clip();
    draws();
    c.restore();
  }

  // A hut's sign: a small board on two chains with what the hut has become.
  shopSign(c, image, x, y) {
    const left = Math.round(x - 12);
    const top = Math.round(y);
    c.fillStyle = '#120d0b';
    for (const at of [4, 19]) c.fillRect(left + at, top - 5, 2, 6);
    c.fillRect(left, top, 25, 22);
    c.fillStyle = '#8b6a48';
    c.fillRect(left + 1, top + 1, 23, 20);
    c.fillStyle = '#5a4029';
    c.fillRect(left + 2, top + 2, 21, 18);
    c.drawImage(mini(image), left + 4, top + 3);
  }

  // What stands over somebody's head; nothing over whoever a trouble is
  // about, whose sign is the trouble's.
  bubbleOf(person) {
    if (this.place.trouble?.person === person.id) return null;
    return bubbleOf(person, { goodSrc: this.goodSrc, loaded: this.pictures });
  }

  // Where in a room its ready good hangs: in the middle, or aside from
  // whatever its people say.
  goodAt(room) {
    const said = this.over.filter((one) => one.room === room.id).map((one) => one.x - room.x);
    return [68, 112, 30].find((x) => said.every((other) => Math.abs(other - x) > 27)) ?? 68;
  }

  // A good over its room, with a little light behind it.
  good(c, image, x, y, alpha) {
    if (!image || !(alpha > 0)) return;
    c.globalAlpha = alpha;
    shineAt(c, '255,224,138', x, y, 22, 0.5 * alpha);
    c.globalAlpha = alpha;
    c.drawImage(image, Math.round(x - 16), Math.round(y - 16), 32, 32);
    c.globalAlpha = 1;
  }

  // A sign with its middle at a point.
  sign(c, name, x, y) {
    const image = signOf(name);
    c.drawImage(image, Math.round(x - image.width / 2), Math.round(y - image.height / 2));
  }

  // The light over a room that has just been built or built up.
  shine(c, time, cam) {
    for (const one of this.built) one.time ??= time;
    this.built = this.built.filter((one) => time - one.time < 1.6);
    for (const { roomId, time: from } of this.built) {
      const room = this.plan.rooms.find((candidate) => candidate.id === roomId);
      if (!room) continue;
      const gone = clamp((time - from) / 1.6);
      const y = room.y - cam;
      c.fillStyle = `rgba(255,232,170,${0.75 * (1 - gone) ** 2})`;
      c.fillRect(room.x + sideOf(room), y, ROOM.width - sideOf(room) * 2, ROOM.height);
      for (let k = 0; k < 26; k += 1) {
        const up = gone * (18 + hash(k + 2) * 46);
        c.fillStyle = ['#ffe08a', '#fff4cf', '#ffc65a'][k % 3];
        c.globalAlpha = 1 - gone;
        c.fillRect(Math.round(room.x + hash(k) * ROOM.width), Math.round(y + ROOM.height * (0.3 + hash(k + 9) * 0.7) - up), 2, 2);
      }
      c.globalAlpha = 1;
    }
  }

  // While somebody is carried: the rooms they can go to in a frame, gold and
  // with arrows where they do well, red where badly, the rest darkened.
  marks(c, held, cam, high) {
    const { plan, pictures } = this;
    c.fillStyle = 'rgba(8,6,7,.4)';
    c.fillRect(0, 0, plan.width, high);
    for (const room of plan.rooms) {
      const mark = held.prospects[room.id]?.mark;
      if (mark === undefined && room.id !== held.from) continue;
      const y = room.y - cam;
      const x = room.x + sideOf(room);
      const wide = ROOM.width - sideOf(room) * 2;
      c.save();
      c.beginPath();
      c.rect(x, y, wide, ROOM.height);
      c.clip();
      c.drawImage(this.still, 0, -cam);
      c.restore();
      const over = room.id === held.over;
      c.lineWidth = over ? 3 : 1;
      c.strokeStyle = mark > 0 ? '#ffe08a' : mark < 0 ? '#e0664c' : '#a3936f';
      const half = c.lineWidth / 2;
      c.strokeRect(x + half, y + half, wide - half * 2, ROOM.height - half * 2);
      for (let k = 0; k < Math.abs(mark ?? 0); k += 1) this.sign(c, mark > 0 ? 'up' : 'down', x + 12 + k * 13, y + 12);
    }
    // The signpost, where the hand can send them on the road.
    if (held.road && pictures.signpost) {
      const { x, y } = plan.signpost;
      const over = held.over === 'road';
      c.drawImage(pictures.signpost, x, y - pictures.signpost.height - cam);
      c.lineWidth = over ? 3 : 1;
      c.strokeStyle = '#ffe08a';
      const half = c.lineWidth / 2;
      c.strokeRect(x - 5 + half, y - 46 - cam + half, 38 - half * 2, 52 - half * 2);
    }
  }

  // Somebody in the player's hand, with a light line round them.
  carried(c, held, cam) {
    const image = this.pictures[`folk-${held.id}`];
    if (!image) return;
    const x = Math.round(held.x - image.width / 2);
    const y = Math.round(held.y - image.height) - cam;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, -2]]) c.drawImage(this.rim(held.id, image), x + dx, y + dy);
    c.drawImage(image, x, y);
  }

  // Somebody in a bunk: their head on the pillow, the blanket up to the chin.
  sleeper(c, id, room, index, time, cam) {
    const image = this.pictures[`head-${id}`];
    const pillow = PILLOWS[room.view.level]?.[bunkSide(room)][index];
    if (!image || !pillow) return;
    const [px, py, feet] = pillow;
    const head = feet === 0 ? image : laid(image, id, feet);
    const x = Math.round(room.x + px - head.width / 2);
    const y = Math.round(room.y + py - head.height / 2);
    const side = sideOf(room);
    c.save();
    c.beginPath();
    c.rect(room.x + side, room.y - cam, ROOM.width - side * 2, ROOM.height);
    c.clip();
    c.drawImage(head, x, y - cam);
    // The blanket of the still picture again, over the neck.
    const [bx, by, bw, bh] = feet === 0 ? [x - 2, y + head.height - 4, head.width + 4, 8] : feet > 0 ? [x + head.width - 2, y - 1, 16, head.height + 2] : [x - 14, y - 1, 16, head.height + 2];
    c.drawImage(this.still, bx, by, bw, bh, bx, by - cam, bw, bh);
    c.restore();
    if (this.place.trouble?.person === id) {
      bubble(c, room.x + px, room.y + py - 9 - cam - (Math.sin(time * 5) > 0 ? 0 : 2), { image: this.pictures['store-medicine'], asked: true }, time);
      return;
    }
    const breath = (time * 0.45 + index * 0.37) % 1;
    c.globalAlpha = Math.sin(breath * Math.PI);
    const away = px > ROOM.width / 2 ? -1 : 1;
    this.sign(c, 'asleep', room.x + px + away * (7 + Math.round(breath * 4)), room.y + py - 11 - Math.round(breath * 7) - cam);
    c.globalAlpha = 1;
  }

  // Where a work goes on: round the roof for a new floor, in the earth for
  // a cellar, before the back wall for a level.
  siteAt(site, plan) {
    const hut = plan.huts.find((one) => one.id === site.hut);
    const room = plan.rooms.find((one) => one.id === site.room);
    const [x, y, wide, tall] = room ? [room.x + 14, room.y + 14, ROOM.width - 28, ROOM.height - 19] : site.at === 'cellar' ? [hut.x + 6, hut.base + 22, ROOM.width - 12, 74] : [hut.x + 2, hut.roof.y + 6, ROOM.width - 4, 62];
    return { x, y, wide, tall };
  }

  // The scaffolding where something is being built: round the roof for a new
  // floor, in the earth for a cellar, before the back wall for a level.
  works(c, site, time, cam) {
    const { x, y, wide, tall } = this.siteAt(site, this.plan);
    const top = y - cam;
    const pole = (px, py, pw, ph) => {
      c.fillStyle = '#1a1110';
      c.fillRect(px - 1, py - 1, pw + 2, ph + 2);
      c.fillStyle = '#8b6a48';
      c.fillRect(px, py, pw, ph);
      c.fillStyle = '#a9835a';
      c.fillRect(px, py, pw > ph ? pw : 1, pw > ph ? 1 : ph);
    };
    for (const share of [0, 0.5, 1]) pole(Math.round(x + (wide - 3) * share), top, 3, tall);
    for (const share of [0.3, 0.72]) pole(x - 4, Math.round(top + tall * share), wide + 8, 3);
    this.sign(c, 'hammer', x + wide / 2, top + 12 + (Math.sin(time * 5) > 0.3 ? 2 : 0));
  }

  bowl(c, x, y) {
    c.fillStyle = 'rgba(16,12,11,.88)';
    c.fillRect(x - 8, y - 7, 17, 15);
    c.fillRect(x - 7, y - 8, 15, 17);
    BOWL.forEach((row, j) => [...row].forEach((dot, i) => {
      if (dot === '.') return;
      c.fillStyle = BOWL_COLOURS[dot];
      c.fillRect(x - 4 + i, y - 3 + j, 1, 1);
    }));
  }

  // The figure's shape in one light colour: a thin rim, so nobody is lost
  // against the dark logs.
  rim(id, image) {
    let line = this.lines[id];
    if (!line) {
      const [canvas, context] = board(image.width, image.height);
      context.drawImage(image, 0, 0);
      context.globalCompositeOperation = 'source-in';
      context.fillStyle = '#ffe9ae';
      context.fillRect(0, 0, image.width, image.height);
      line = canvas;
      this.lines[id] = line;
    }
    return line;
  }

  person(c, one, doing, time, cam) {
    const image = this.pictures[`folk-${one.id}`];
    if (!image) return;
    const x = Math.round(doing.x);
    const foot = Math.round(doing.y) - cam;
    const y = foot - doing.up;
    if (one.inside) {
      shineAt(c, '255,206,140', x, y - 22, GLOW, 0.22);
    }
    c.fillStyle = 'rgba(6,4,5,.4)';
    for (let k = -1; k < 2; k += 1) c.fillRect(x - 9 + Math.abs(k) * 2, foot - 1 + k, 18 - Math.abs(k) * 4, 1);
    c.save();
    c.translate(x, y);
    if (doing.flip) c.scale(-1, 1);
    const left = -Math.floor(image.width / 2);
    c.globalAlpha = 0.3;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, -1]]) c.drawImage(this.rim(one.id, image), left + dx, -image.height + dy);
    c.globalAlpha = 1;
    c.drawImage(image, left, -image.height);
    c.restore();
    if (doing.sparks) {
      const beat = Math.floor(time * 9);
      for (let k = 0; k < 5; k += 1) {
        c.fillStyle = ['#ffd98a', '#ffb45a', '#fff0c0'][k % 3];
        c.fillRect(x + 10 + Math.round(hash(k + beat) * 12), foot - 12 - Math.round(hash(k * 3 + beat) * 12), 1, 1);
      }
    }
  }
}
