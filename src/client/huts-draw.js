// The Teren Bractw drawn on a canvas from its plan (huts-plan.js): the
// ground, the terrace of earth a dug cellar opens, the oak, the huts cut
// open with their rooms, the people alive in them and the goods waiting to
// be gathered. Everything is drawn at the drawings' own pixel and brought to
// the screen as sharp.js brings a figure: enlarged threefold without
// smoothing, then down smoothly, so every pixel has one size.
//
// The still picture is painted once for a plan and kept; a frame lays the
// light, the people and the goods over the part on the screen. A person is
// one drawing: they breathe, bend over their work, turn round and go a few
// steps in small hops (`living`), by the clock alone, so nothing is kept
// between two frames.

import { hutsArt } from './art.js';
import { groundOf } from './huts-ground.js';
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
const GRASS = ['#2c4a26', '#36592b', '#23401f', '#3f6531'];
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

function board(width, height, reads = false) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', reads ? { willReadFrequently: true } : undefined);
  context.imageSmoothingEnabled = false;
  return [canvas, context];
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
function turf(context, width, y, skip) {
  for (let x = 0; x < width; x += 1) {
    if (skip(x)) continue;
    const deep = 2 + Math.floor(hash(Math.floor(x / 2) + 5) * 4) + (hash(x * 3) > 0.7 ? 1 : 0);
    for (let j = -3; j < deep; j += 1) {
      context.fillStyle = j === deep - 1 ? '#152613' : GRASS[Math.floor(hash(x * 7 + j * 13) * 4)];
      context.fillRect(x, y + j, 1, 1);
    }
  }
}

// The terrace: earth with its roots and stones, the turf over it and, on a
// phone, the steps that take the path down.
function terrace(context, plan, { y, h, stairs }, earth, roots) {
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
  turf(context, width, y, steps);
  if (y + h < plan.height - 2) {
    const foot = context.createLinearGradient(0, y + h, 0, y + h + 9);
    foot.addColorStop(0, 'rgba(4,7,4,.6)');
    foot.addColorStop(1, 'rgba(4,7,4,0)');
    context.fillStyle = foot;
    context.fillRect(0, y + h, width, 9);
    for (let x = 0; x < width; x += 1) {
      if (steps(x)) continue;
      const tall = Math.floor(hash(x * 11 + 3) * 4);
      context.fillStyle = GRASS[tall % 3];
      context.fillRect(x, y + h - tall, 1, tall + 1);
    }
  }
}

// Where the people of a room stand: beside one another in the free middle
// of the floor, a master first.
const PLACES = { 1: [66], 2: [54, 98], 3: [40, 72, 104], 4: [30, 58, 84, 110] };

// What a person does at `time` (seconds): stands and works at their own
// spot, now and then goes a few steps and comes back. `seed` keeps two of
// them from moving as one.
function living({ spot, floor, trade, seed, way }, time) {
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
// under it: by so much on each side.
const sideOf = (room) => (room.hut === 'hunters' && room.floor >= 0 ? 8 : 0);

export class HutsPicture {
  // `canvas` shows `high` rows of the plan at `cam`; `goodSrc(good)` is the
  // picture of a good.
  constructor(canvas, { goodSrc }) {
    this.canvas = canvas;
    this.goodSrc = goodSrc;
    this.cam = 0;
    this.taken = [];
    this.built = [];
    this.key = null;
    // Somebody carried, in the plan's pixels: { id, from, over, prospects, x, y }.
    this.held = null;
  }

  // Takes the place as the server shows it: loads what it needs and paints
  // the still picture anew where the huts have changed.
  async show(plan, place, hour) {
    const tone = HOURS[hour] ?? HOURS.dusk;
    const key = JSON.stringify([plan.wide, plan.height, hour, plan.rooms.map((room) => [room.id, room.view.level, room.y])]);
    const rooms = plan.rooms.map((room) => `room-${room.id}-${room.view.level}`);
    const goods = plan.rooms.filter((room) => room.view.ready).map((room) => this.goodSrc(room.view.ready));
    const wide = plan.wide ? ['ground-wide-top', 'ground-wide-plain', 'oak-roots'] : ['ground-top', 'ground-plain', 'ground-ring', 'ground-end'];
    const ids = [...wide, 'earth', 'oak', ...rooms, ...plan.huts.map((hut) => `roof-${hut.id}-${hut.roof.stage}`), ...place.people.flatMap((one) => [`folk-${one.id}`, ...(one.asleep ? [`head-${one.id}`] : [])]), 'wagon', 'mare', ...goods.filter(Boolean), ...(place.wagon.ready ? [this.goodSrc(place.wagon.ready[0])] : [])];
    const loaded = Object.fromEntries(await Promise.all([...new Set(ids)].map(async (id) => [id, await picture(id)])));
    this.pictures = loaded;
    this.plan = plan;
    this.place = place;
    this.lines ??= {};
    if (key !== this.key) {
      this.still = this.paint(plan, loaded, tone);
      this.key = key;
    }
    this.people = this.placed(plan, place);
    // What has been built since the last picture shines for a moment.
    const levels = Object.fromEntries(plan.rooms.map((room) => [room.id, room.view.level]));
    if (this.levels) for (const id of Object.keys(levels)) if (levels[id] > (this.levels[id] ?? 0)) this.built.push({ roomId: id, time: null });
    this.levels = levels;
  }

  paint(plan, loaded, tone) {
    const [canvas, context] = board(plan.width, plan.height);
    const need = plan.wide ? { top: 'ground-wide-top', plain: 'ground-wide-plain' } : { top: 'ground-top', plain: 'ground-plain', ring: 'ground-ring', end: 'ground-end' };
    if (Object.values(need).every((id) => loaded[id])) {
      const ground = groundOf(plan, Object.fromEntries(Object.entries(need).map(([name, id]) => [name, pixelsOf(loaded[id])])));
      const [grass, over] = board(ground.width, ground.height);
      over.putImageData(new ImageData(ground.data, ground.width, ground.height), 0, 0);
      context.drawImage(lit(grass, ...tone.ground), 0, 0);
    }
    if (loaded.earth) for (const one of plan.terraces) terrace(context, plan, one, loaded.earth, loaded['oak-roots']);
    if (loaded.oak) {
      this.oak = lit(loaded.oak, 0.86, Math.min(1.05, tone.ground[1] + 0.24));
      context.drawImage(this.oak, plan.oak.x, plan.oak.y);
    }
    for (const hut of plan.huts) {
      context.fillStyle = 'rgba(5,8,4,.42)';
      context.beginPath();
      context.ellipse(hut.x + ROOM.width / 2, hut.base + 1, ROOM.width / 2 + 5, 6, 0, 0, 7);
      context.fill();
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

  // Who stands under a point of the plan, or null: their spot now, a little
  // wider than the drawing, for a finger.
  under(x, y, time) {
    const near = this.people
      .map((one) => ({ id: one.id, ...living(one, time) }))
      .filter((one) => Math.abs(one.x - x) <= 17 && y <= one.y + 6 && y >= one.y - 46)
      .sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x));
    return near[0]?.id ?? null;
  }

  // Everybody with the spot they stand at: in their room, or under the oak
  // while they have none.
  placed(plan, place) {
    const list = [];
    for (const room of plan.rooms) {
      const own = room.view.people;
      own.forEach((id, index) => {
        const one = place.people.find((person) => person.id === id);
        list.push({ id, trade: one?.trade, spot: room.x + (PLACES[own.length] ?? PLACES[4])[Math.min(index, 3)], floor: room.y + ROOM.height - 5, inside: true, seed: [...id].reduce((sum, letter) => sum * 31 + letter.charCodeAt(0), 7) % 997 });
      });
    }
    // Whoever builds stands at the scaffolding with a hammer's beat.
    for (const site of place.sites) {
      const at = this.siteAt(site, plan);
      list.push({ id: site.by, trade: 'forging', spot: Math.round(at.x + at.wide * 0.68), floor: at.y + at.tall + 1, inside: false, builds: true, seed: 11 });
    }
    const outside = place.people.filter((person) => !person.room && !person.away && !person.asleep && !person.builds);
    outside.forEach((person, index) => {
      const spot = plan.oak.x + 80 + (index % 2 === 0 ? -1 : 1) * (62 + 24 * Math.floor(index / 2));
      const floor = plan.oak.y + 146;
      const before = this.people?.find((one) => one.id === person.id);
      // Seen for the first time, they come out of the wood along the path.
      const way = before ? before.way : come.has(person.id) || !person.isNew ? undefined : { from: null, points: [[plan.middle, 6 - index * 40], [plan.middle, plan.oak.y - 6], [spot, plan.oak.y + 70], [spot, floor]] };
      come.add(person.id);
      list.push({ id: person.id, spot, floor, inside: false, waits: true, seed: index + 3, way });
    });
    return list;
  }

  // The goods of a room fly up from it for a moment (`time`, seconds).
  take(roomId, src, time) {
    this.taken.push({ roomId, src, time });
  }

  frame(time, high) {
    const { plan, pictures: loaded } = this;
    if (!plan || !this.still) return;
    const { width } = plan;
    if (this.high !== high || this.width !== width) {
      [this.small, this.pen] = board(width, high);
      [this.large, this.brush] = board(width * 3, high * 3);
      this.high = high;
      this.width = width;
    }
    const c = this.pen;
    const cam = Math.round(this.cam);
    c.globalAlpha = 1;
    c.fillStyle = '#0c120b';
    c.fillRect(0, 0, width, high);
    c.drawImage(this.still, 0, -cam);
    const seen = (y, tall) => y + tall > cam && y < cam + high;
    plan.rooms.forEach((room, index) => {
      const light = LIGHTS[room.id];
      if (!light || !seen(room.y, ROOM.height)) return;
      const [x, y, reach, colour] = light;
      const flicker = 0.75 + 0.25 * Math.sin(time * 7 + index * 2) * Math.sin(time * 3.1 + index);
      const glow = c.createRadialGradient(room.x + x, room.y + y - cam, 1, room.x + x, room.y + y - cam, reach);
      glow.addColorStop(0, `rgba(${colour},${0.34 * flicker})`);
      glow.addColorStop(1, `rgba(${colour},0)`);
      c.fillStyle = glow;
      c.fillRect(room.x, room.y - cam, ROOM.width, ROOM.height);
    });
    const { held } = this;
    const leaves = held?.over && held.over !== held.from ? held.prospects[held.over]?.leaves : null;
    let goes = null;
    if (held) this.marks(c, held, cam, high);
    // The mare and the wagon while it stands on the glade.
    if (!this.place.wagon.away) {
      const { wagon, mare } = plan;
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
    for (const room of plan.rooms) {
      if (!seen(room.y, ROOM.height)) continue;
      (room.view.asleep ?? []).forEach((id, index) => this.sleeper(c, id, room, index, time, cam));
    }
    for (const site of this.place.sites) this.works(c, site, time, cam);
    for (const one of this.people) {
      if (one.id === held?.id) continue;
      const doing = living(one, time);
      if (!seen(doing.y - 60, 70)) continue;
      this.person(c, one, doing, time, cam);
      // Still on the way, they pass behind the oak.
      if (doing.comes && this.oak && doing.y > plan.oak.y) c.drawImage(this.oak, plan.oak.x, plan.oak.y - cam);
      if (one.waits && !held && !doing.comes) this.sign(c, 'new', doing.x, doing.y - 53 - cam + (Math.sin(time * 3) > 0 ? 0 : 1));
      const { tired } = this.place.people.find((person) => person.id === one.id) ?? {};
      if (tired && !held && !doing.comes) this.sign(c, 'tired', doing.x + 9, doing.y - 47 - cam + (Math.sin(time * 2 + one.seed) > 0 ? 0 : 1));
      if (one.id === leaves) goes = doing;
    }
    plan.rooms.forEach((room, index) => {
      if (room.view.ready && !held && seen(room.y, ROOM.height)) this.good(c, loaded[this.goodSrc(room.view.ready)], room.x + ROOM.width / 2, room.y + 20 - cam + Math.round(Math.sin(time * 2.6 + index) * 2), 1);
    });
    // Whom each room works for, in its upper corner; a new room asks.
    if (!held) for (const room of plan.rooms) if (room.view.aim && seen(room.y, 20)) {
      const x = room.x + sideOf(room) + 10;
      if (room.view.told) this.sign(c, room.view.helps ? 'house' : room.view.aim, x, room.y + 9 - cam);
      else this.sign(c, 'new', room.x + ROOM.width / 2, room.y + 13 - cam + (Math.sin(time * 3) > 0 ? 0 : 1));
    }
    if (this.place.wagon.ready && !held && seen(plan.wagon.y - 90, 60)) this.good(c, loaded[this.goodSrc(this.place.wagon.ready[0])], plan.wagon.x + 38, plan.wagon.y - 62 - cam + Math.round(Math.sin(time * 2.6) * 2), 1);
    const kitchen = plan.rooms.find((room) => room.id === 'kitchen');
    if (kitchen && !held && this.place.house.food.have === 0 && !kitchen.view.ready && seen(kitchen.y, ROOM.height)) this.bowl(c, kitchen.x + ROOM.width / 2, kitchen.y + 22 - cam + (Math.sin(time * 3) > 0 ? 0 : 1));
    this.taken = this.taken.filter((one) => time - one.time < 0.7);
    for (const one of this.taken) {
      const room = plan.rooms.find((candidate) => candidate.id === one.roomId);
      const gone = clamp((time - one.time) / 0.7);
      const [x, y] = room ? [room.x + ROOM.width / 2, room.y + 20] : [plan.wagon.x + 38, plan.wagon.y - 62];
      this.good(c, loaded[one.src], x, y - cam - gone * 40, 1 - gone);
    }
    this.shine(c, time, cam);
    // A hut that can grow with what is in store: a hammer over its roof.
    if (!held) for (const hut of plan.huts) if (this.place.builds.some((one) => one.hut === hut.id && one.level === 1 && one.enough) && seen(hut.roof.y, 70)) this.sign(c, 'hammer', hut.x + ROOM.width / 2, hut.roof.y + 58 - cam + (Math.sin(time * 2.2 + hut.x) > 0 ? 0 : 1));
    if (held) this.carried(c, held, cam);
    // Who would change places, beside whoever hangs over them.
    if (goes) this.sign(c, 'swap', goes.x + (goes.x < held.x ? -20 : 20), goes.y - 44 - cam);
    this.brush.drawImage(this.small, 0, 0, width * 3, high * 3);
    const { canvas } = this;
    const across = Math.round(canvas.clientWidth * devicePixelRatio);
    const down = Math.round((across * high) / width);
    if (canvas.width !== across || canvas.height !== down) {
      canvas.width = across;
      canvas.height = down;
    }
    const out = canvas.getContext('2d');
    out.imageSmoothingEnabled = true;
    out.imageSmoothingQuality = 'high';
    out.drawImage(this.large, 0, 0, across, down);
  }

  // A good over its room, with a little light behind it.
  good(c, image, x, y, alpha) {
    if (!image || !(alpha > 0)) return;
    c.globalAlpha = alpha;
    const glow = c.createRadialGradient(x, y, 2, x, y, 22);
    glow.addColorStop(0, 'rgba(255,224,138,.5)');
    glow.addColorStop(1, 'rgba(255,224,138,0)');
    c.fillStyle = glow;
    c.fillRect(x - 24, y - 24, 48, 48);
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
    const { plan } = this;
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
      const glow = c.createRadialGradient(x, y - 22, 3, x, y - 22, GLOW);
      glow.addColorStop(0, 'rgba(255,206,140,.22)');
      glow.addColorStop(1, 'rgba(255,206,140,0)');
      c.fillStyle = glow;
      c.fillRect(x - GLOW, y - 54, GLOW * 2, 62);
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
