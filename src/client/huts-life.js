// What happens on the Teren Bractw as the picture shows it (huts-draw.js):
// the bubbles over people's heads (a wish, a request, something new to say)
// and what has gone wrong in a room or on the glade. The creatures are the
// game's own drawings; fire, water, foam, bees and drops are a few moving
// pixels, reckoned by the clock alone, as the sparks in the Kuźnia are.

import { hutsArt, monsterFile } from './art.js';
import { ROOM } from './huts-plan.js';

const hash = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

function board(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  return [canvas, context];
}

// Bubbles.

const INK = '#2a1d14';
const PAPER = '#f4e8cc';
const ASKED = '#e2ad3f';
const ALARM = '#c8402c';
const GLYPHS = {
  ask: { rows: ['###', '###', '###', '###', '###', '###', '.#.', '...', '###', '###'], colour: '#9a6410' },
  alarm: { rows: ['###', '###', '###', '###', '###', '###', '.#.', '...', '###', '###'], colour: '#fff1d0' },
  who: { rows: ['.####.', '##..##', '##..##', '...##.', '..##..', '..##..', '......', '..##..', '..##..'], colour: '#9a6410' },
  heart: { rows: ['.##...##.', '####.####', '#########', '#########', '.#######.', '..#####..', '...###...', '....#....'], colour: '#cf3b46' },
};

// A picture brought down to sixteen pixels, each of them whole: nothing in
// it is half seen.
const minis = new Map();
export function mini(image) {
  if (!minis.has(image)) {
    const [canvas, context] = board(16, 16);
    const long = Math.max(image.width, image.height);
    const wide = Math.round((image.width / long) * 16);
    const tall = Math.round((image.height / long) * 16);
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, Math.floor((16 - wide) / 2), Math.floor((16 - tall) / 2), wide, tall);
    const picture = context.getImageData(0, 0, 16, 16);
    for (let k = 3; k < picture.data.length; k += 4) picture.data[k] = picture.data[k] > 110 ? 255 : 0;
    context.putImageData(picture, 0, 0);
    minis.set(image, canvas);
  }
  return minis.get(image);
}

/** They are to be made anew (huts-draw.js `back`). */
export const forgetMinis = () => minis.clear();

// A bubble with its tail at a point: a sign of GLYPHS, „say” for three dots,
// or a good's picture; `asked` rims what somebody asks for.
export function bubble(c, x, y, { glyph = null, image = null, asked = false }, time = 0) {
  const alarm = glyph === 'alarm';
  const narrow = glyph === 'ask' || alarm || glyph === 'who';
  const wide = image ? 22 : narrow ? 15 : 19;
  const tall = image ? 20 : narrow ? 17 : 14;
  const left = Math.round(x - wide / 2);
  const top = Math.round(y - tall - 4);
  const box = (inset, colour) => {
    c.fillStyle = colour;
    c.fillRect(left + inset + 1, top + inset, wide - inset * 2 - 2, tall - inset * 2);
    c.fillRect(left + inset, top + inset + 1, wide - inset * 2, tall - inset * 2 - 2);
  };
  const paper = alarm ? ALARM : PAPER;
  box(0, INK);
  box(1, asked ? ASKED : paper);
  if (asked) box(2, paper);
  const middle = Math.round(x);
  for (const [row, half] of [[0, 2], [1, 2], [2, 1], [3, 0]]) {
    c.fillStyle = INK;
    c.fillRect(middle - half - 1, top + tall - 1 + row, half * 2 + 3, 1);
    c.fillStyle = asked ? ASKED : paper;
    if (row < 3) c.fillRect(middle - half, top + tall - 1 + row, half * 2 + 1, 1);
  }
  if (image) c.drawImage(mini(image), left + 3, top + 2);
  else if (glyph === 'say') {
    for (let k = 0; k < 3; k += 1) {
      c.fillStyle = '#5a4029';
      c.fillRect(middle - 6 + k * 5, top + 6 - (Math.floor(time * 3) % 4 === k ? 1 : 0), 3, 3);
    }
  } else {
    const { rows, colour } = GLYPHS[glyph];
    c.fillStyle = colour;
    rows.forEach((row, j) => [...row].forEach((dot, i) => dot === '#' && c.fillRect(left + Math.floor((wide - row.length) / 2) + i, top + Math.floor((tall - rows.length) / 2) + j, 1, 1)));
  }
}

// What stands over somebody's head, the most pressing first: their thanks,
// what they ask for, a moment to live through, how unwell they are, something
// new to say, a master's next chapter, and what they would like today.
export function bubbleOf(person, { goodSrc, loaded }) {
  const of = (id) => ({ image: loaded[id] ?? null });
  const { ask } = person;
  if (ask?.done || person.taught) return { glyph: 'heart' };
  if (person.scene) return { glyph: 'ask', asked: true };
  if (ask && !ask.now && !ask.waits) {
    const [thing] = ask.costs;
    const image = !ask.button && thing && (thing.kind === 'store' ? of(`store-${thing.key}`).image : thing.kind === 'any' || thing.kind === 'gold' ? null : loaded[goodSrc(thing)]);
    return image ? { image, asked: true } : { glyph: 'ask', asked: true };
  }
  if (person.unwell) return of('store-medicine');
  if (person.dots) return { glyph: 'say' };
  if (person.tale?.ready) return { ...of(`seal-${person.hut}`), asked: true };
  if (person.wish) return { image: loaded[goodSrc(person.wish)] ?? null };
  return null;
}

// The pictures those bubbles need.
export const bubblePictures = (people, goodSrc) => people.flatMap((one) => [one.tale?.ready && `seal-${one.hut}`, one.wish && goodSrc(one.wish), ...(one.ask?.costs ?? []).filter((cost) => !['store', 'any', 'gold'].includes(cost.kind)).map(goodSrc)]).filter(Boolean);

// Troubles.

// Who has come, with the picture's side they look to by themselves (1 right,
// -1 left), its frames, and the spot: in a room, or on a side of the oak
// (`waits`).
const VISITORS = {
  wolf: { file: monsterFile('wolf'), looks: 1, x: 98, breath: 1.1 },
  domowik: { file: '/art/pets/domowik-portrait.png', frames: 8, looks: 1, x: 106, breath: 0 },
  raven: { file: '/art/pets/raven-portrait.png', frames: 8, looks: 1, x: 104, breath: 0 },
  goat: { file: hutsArt('guest-goat'), looks: -1, x: 102, breath: 0.8 },
  mice: { file: hutsArt('guest-mouse'), looks: -1, x: 92, herd: [0, 17, 33], breath: 2 },
  boy: { file: hutsArt('folk-boy'), looks: -1, waits: 0, breath: 0.6 },
  pedlar: { file: hutsArt('folk-pedlar'), looks: -1, waits: 1, breath: 0.6 },
};
export const troublePictures = (trouble) => [VISITORS[trouble?.id]?.file].filter(Boolean);
// Whether somebody stands in the room whom its people keep away from.
export const visits = (trouble) => Boolean(trouble?.room && VISITORS[trouble.id]?.file);

// The middle of what has gone wrong and the ground under it, in the plan's
// pixels: a room's visitor or the room itself, or a spot by the oak.
export function troubleAt(trouble, plan) {
  const visitor = VISITORS[trouble.id];
  const room = plan.rooms.find((one) => one.id === trouble.room);
  if (room) return { x: room.x + (visitor?.file ? visitor.x + (visitor.herd ? 16 : 0) : ROOM.width / 2), y: room.y + ROOM.height - 5, top: visitor?.file ? room.y + ROOM.height - (visitor.herd ? 30 : 46) : room.y + 34, room };
  // The mare on the path below the oak; the well at the glade's edge.
  if (trouble.id === 'mare') return { x: plan.path.x, y: plan.path.y, top: plan.path.y - 40 };
  if (trouble.id === 'well') return { x: plan.well.x + 16, y: plan.well.y, top: plan.well.y - 44 };
  return { x: plan.waits[visitor?.waits ?? 0], y: plan.stand - 2, top: plan.stand - 48 };
}

const FLAMES = ['#fff3b8', '#ffd35a', '#ff9a2e', '#e0531f', '#8d2a18'];

// The fire at a feast: logs laid crosswise, flames over them and sparks going
// up into the dark.
export function campfire(c, x, y, time) {
  for (const [dx, dy, wide, tall, colour] of [[-11, -4, 22, 5, '#1a1110'], [-10, -3, 20, 3, '#6b4527'], [-6, -5, 12, 2, '#8b5a30']]) {
    c.fillStyle = colour;
    c.fillRect(x + dx, y + dy, wide, tall);
  }
  for (let k = 0; k < 9; k += 1) {
    const px = x - 9 + k * 2;
    const tall = Math.round((8 + 9 * hash(k + Math.floor(time * 8)) + 4 * hash(k * 7 + Math.floor(time * 5))) * (1 - Math.abs(k - 4) / 6));
    for (let j = 0; j < tall; j += 1) {
      c.fillStyle = FLAMES[Math.min(4, Math.floor((j / tall) * 5))];
      c.fillRect(px + (j > tall * 0.6 ? (Math.floor(time * 11 + k) % 3) - 1 : 0), y - 5 - j, j > tall * 0.7 ? 1 : 3, 1);
    }
  }
  for (let k = 0; k < 7; k += 1) {
    const gone = (time * (0.35 + hash(k) * 0.3) + hash(k + 3)) % 1;
    c.fillStyle = FLAMES[1 + (k % 3)];
    c.fillRect(Math.round(x - 8 + hash(k + 20) * 16 + Math.sin(time * 2 + k) * 4), Math.round(y - 12 - gone * 46), 1, 1);
  }
}

const EFFECTS = {
  // Flames along the beam under the ceiling, and their light in the room.
  fire(c, x, y, time) {
    const glow = c.createRadialGradient(x + 76, y + 14, 4, x + 76, y + 14, 74);
    glow.addColorStop(0, `rgba(255,140,40,${0.42 + 0.1 * Math.sin(time * 9)})`);
    glow.addColorStop(1, 'rgba(255,90,20,0)');
    c.fillStyle = glow;
    c.fillRect(x, y, ROOM.width, ROOM.height);
    for (let k = 0; k < 25; k += 1) {
      const px = x + 40 + k * 3;
      const edge = Math.min(k, 24 - k) / 5;
      const tall = Math.round((5 + 7 * hash(k + Math.floor(time * 9)) + 4 * hash(k * 7 + Math.floor(time * 5))) * Math.min(1, 0.35 + edge));
      for (let j = 0; j < tall; j += 1) {
        c.fillStyle = FLAMES[Math.min(4, Math.floor((j / tall) * 5))];
        c.fillRect(px + (j > tall * 0.6 ? (Math.floor(time * 11 + k) % 3) - 1 : 0), y + 17 - j, j > tall * 0.7 ? 2 : 3, 1);
      }
    }
    for (let k = 0; k < 9; k += 1) {
      const gone = (time * (0.6 + hash(k) * 0.5) + hash(k + 3)) % 1;
      c.fillStyle = FLAMES[1 + (k % 3)];
      c.fillRect(Math.round(x + 40 + hash(k + 20) * 74 + Math.sin(time * 3 + k) * 3), Math.round(y + 18 + gone * 52), 1, 1);
    }
  },
  // Water out of the wall, and what has gathered on the floor.
  water(c, x, y, time) {
    for (let k = 0; k < 42; k += 1) {
      const gone = (time * 1.5 + k / 42) % 1;
      c.fillStyle = ['#bfe6f5', '#7fc3e0', '#4d95bd'][k % 3];
      c.fillRect(Math.round(x + 126 - gone * (24 + hash(k) * 9)), Math.round(y + 26 + gone * gone * 45 + hash(k + 5) * 3), 2, 2);
    }
    pool(c, x + 4, y + 69, 128, 6, ['#3f86ad', '#6db4d3', '#a9dbee'], time);
  },
  // The cauldron's foam: bubbles rising over its rim, down its sides and
  // along the floor.
  cauldron(c, x, y, time) {
    pool(c, x + 5, y + 70, 78, 5, ['#4f8f2c', '#79b83c', '#cdee96'], time);
    for (let k = 0; k < 34; k += 1) {
      // Each goes down from the rim and along the floor, away to the right.
      const gone = (time * 0.1 + k / 34) % 1;
      const side = k % 3 === 0 ? -1 : 1;
      const px = gone < 0.35 ? 19 + side * (6 + gone * 22) : 19 + side * 14 + (gone - 0.35) * (side > 0 ? 62 : 6);
      const py = gone < 0.35 ? 50 + (gone / 0.35) ** 1.6 * 20 : 71 - Math.abs(Math.sin(gone * 30 + k)) * 2;
      ball(c, x + px, y + py, 2 + Math.floor(hash(k) * 3 * (1 - gone * 0.5)));
    }
    for (let k = 0; k < 9; k += 1) ball(c, x + 9 + k * 2.6, y + 51 - Math.abs(Math.sin(time * 1.7 + k * 1.3)) * 4 * (1 - Math.abs(k - 4) / 6), 3);
    for (let k = 0; k < 4; k += 1) {
      const up = (time * 0.45 + hash(k + 40)) % 1;
      if (up < 0.85) ball(c, x + 12 + hash(k + 50) * 16, y + 44 - up * 24, 1);
    }
  },
  // Beer out of a barrel, which stands elsewhere at each level of the room.
  barrel(c, x, y, time, level) {
    const [px, py] = { 1: [36, 58], 2: [79, 60], 3: [100, 57] }[level] ?? [36, 58];
    pool(c, x + px - 8, y + 71, 52, 4, ['#b97a22', '#e0a53e', '#fff0c4'], time);
    for (let k = 0; k < 26; k += 1) {
      const gone = (time * 1.7 + k / 26) % 1;
      c.fillStyle = ['#ffe3a0', '#e8a93c', '#c47d1e'][k % 3];
      c.fillRect(Math.round(x + px + gone * 14), Math.round(y + py + gone * gone * 13), 2, 2);
    }
  },
  // Drops from the ceiling onto the beds, and where they strike.
  roof(c, x, y, time) {
    for (const [k, px] of [22, 31, 37, 96, 104].entries()) {
      const gone = (time * (0.75 + hash(k) * 0.3) + k * 0.29) % 1;
      const lands = k < 3 ? 45 : 47;
      c.fillStyle = '#cfeefa';
      if (gone < 0.6) {
        const py = Math.round(y + 3 + (gone / 0.6) ** 2 * (lands - 4));
        c.fillRect(x + px, py, 2, 3);
        c.fillStyle = '#6fb6d4';
        c.fillRect(x + px, py - 2, 1, 2);
      } else for (const way of [-1, 0, 1]) c.fillRect(Math.round(x + px + way * (gone - 0.55) * 16), Math.round(y + lands - Math.sin((gone - 0.6) * 7.8) * (way ? 4 : 7)), 2, 1);
    }
    for (const px of [18, 92]) pool(c, x + px, y + 46, 22, 2, ['#5b93ad', '#86bcd2', '#cfeefa'], time);
  },
  // A swarm hanging from the beam and flying round it.
  bees(c, x, y, time) {
    for (let j = 0; j < 19; j += 1) {
      const half = Math.round(Math.sin(((j + 3) / 23) * Math.PI) * 9 + Math.sin(time * 4 + j) * 0.7);
      for (let i = -half; i <= half; i += 1) {
        c.fillStyle = ['#3a2410', '#6b4413', '#c98d22', '#e6b43a', '#4d3010'][Math.floor(hash(i * 7 + j * 13 + Math.floor(time * 5 + hash(i + j * 3) * 4)) * 5)];
        c.fillRect(x + 90 + i, y + 7 + j, 1, 1);
      }
    }
    for (let k = 0; k < 16; k += 1) {
      const px = Math.round(x + 88 + Math.sin(time * (1.1 + hash(k)) + k * 2) * (14 + hash(k + 7) * 28));
      const py = Math.round(y + 24 + Math.cos(time * (1.6 + hash(k + 3)) + k) * (7 + hash(k + 11) * 20));
      c.fillStyle = '#f6c945';
      c.fillRect(px, py, 3, 2);
      c.fillStyle = '#2a1a0c';
      c.fillRect(px + 1, py, 1, 2);
      c.fillStyle = '#e9eef2';
      if (Math.floor(time * 16 + k) % 2) c.fillRect(px + 1, py - 1, 2, 1);
    }
  },
  // The zmora: a dark shape over the beds, its edge never still, with two
  // pale eyes.
  zmora(c, x, y, time) {
    const px = Math.round(x + 68 + Math.sin(time * 0.5) * 34);
    const py = Math.round(y + 47 + Math.sin(time * 0.9) * 5);
    for (let j = -9; j < 20; j += 1) {
      const body = j < 6 ? Math.sqrt(Math.max(0, 1 - (j / 10) ** 2)) * 11 : 11 - (j - 6) * 0.35;
      for (let i = -14; i < 15; i += 1) {
        const edge = body + Math.sin(time * 3 + j * 0.7 + (i > 0 ? 2 : 0)) * 1.6 - Math.abs(i);
        // The hem is torn: whole strips of it are missing.
        if (edge < 0 || (j > 10 && hash(Math.floor((i + 20) / 3) + Math.floor(time * 2 + j / 9)) < (j - 10) / 11)) continue;
        c.fillStyle = edge < 1.4 ? '#4b3a6b' : j < -3 ? '#33264c' : '#211832';
        c.fillRect(px + i, py + j, 1, 1);
      }
    }
    if ((time * 0.4) % 1 > 0.05) for (const eye of [-5, 3]) {
      c.fillStyle = '#dff5b8';
      c.fillRect(px + eye, py - 1, 3, 2);
      c.fillStyle = '#8fae5a';
      c.fillRect(px + eye + 1, py, 1, 1);
    }
  },
};

// Ice over the well: its rim white, long icicles off it, a glint now and
// then.
export function ice(c, x, y, wide, time) {
  for (let i = 0; i < wide; i += 1) {
    const edge = Math.min(i, wide - 1 - i);
    if (edge < 1) continue;
    c.fillStyle = ['#e9f6ff', '#cfe8f7', '#f7fcff'][i % 3];
    c.fillRect(x + i, y - 17 + (edge < 3 ? 1 : 0), 1, 2);
    const long = Math.floor(hash(i * 5 + 2) * 7);
    c.fillStyle = '#a9d3ec';
    c.fillRect(x + i, y - 15 + (edge < 3 ? 1 : 0), 1, long);
  }
  if ((time * 0.8) % 1 < 0.25) {
    c.fillStyle = '#ffffff';
    const px = x + 6 + (Math.floor(time * 0.8) * 7) % Math.max(1, wide - 12);
    c.fillRect(px - 1, y - 16, 3, 1);
    c.fillRect(px, y - 17, 1, 3);
  }
}
// A bubble of foam: a small round thing with a light on it.
function ball(c, x, y, size) {
  const [px, py] = [Math.round(x), Math.round(y)];
  for (let j = -size; j <= size; j += 1) {
    const half = Math.floor(Math.sqrt(size * size + size * 0.6 - j * j));
    c.fillStyle = '#4f8f2c';
    c.fillRect(px - half, py + j, half * 2 + 1, 1);
    if (half > 1) {
      c.fillStyle = j < 0 ? '#a5d85a' : '#82bf41';
      c.fillRect(px - half + 1, py + j, half * 2 - 1, 1);
    }
  }
  c.fillStyle = '#e4f8bd';
  c.fillRect(px - Math.ceil(size / 2), py - Math.ceil(size / 2), 1, 1);
}

// Something wet on the floor, its light moving.
function pool(c, x, y, wide, tall, [deep, middle, light], time) {
  for (let j = 0; j < tall; j += 1) {
    const in_ = Math.round(Math.abs(j - tall / 2) * 3);
    c.fillStyle = j === 0 ? middle : deep;
    c.fillRect(x + in_, y + j, wide - in_ * 2, 1);
  }
  for (let k = 0; k < wide / 7; k += 1) {
    c.fillStyle = light;
    c.fillRect(Math.round(x + 5 + ((k * 7 + Math.sin(time * 2 + k) * 3 + wide) % (wide - 14))), y + 1 + (k % Math.max(1, tall - 2)), 3, 1);
  }
}

// What a room's trouble does to the room, before its people are drawn.
export function troubleInRoom(c, trouble, { x, y, level }, time) {
  EFFECTS[trouble.id]?.(c, x, y, time, level);
}

// The visitors themselves, in a room or on the glade.
export function visitor(c, trouble, at, loaded, time, cam) {
  const one = VISITORS[trouble.id];
  const image = one?.file && loaded[one.file];
  if (!image) return;
  const wide = image.width / (one.frames ?? 1);
  const frame = one.frames ? Math.floor(time * 5) % one.frames : 0;
  for (const [index, off] of (one.herd ?? [0]).entries()) {
    const x = at.x - (one.herd ? 16 : 0) + off;
    const y = at.y - cam;
    const up = one.breath && Math.sin(time * one.breath * 3 + index * 2) > 0.3 ? 1 : 0;
    c.fillStyle = 'rgba(6,4,5,.4)';
    c.fillRect(Math.round(x - wide * 0.28), y - 1, Math.round(wide * 0.56), 2);
    // In a room they look at its people, on the left; on the glade at the oak.
    const turned = (at.room ? -1 : 1) !== one.looks && at.room;
    c.save();
    c.translate(Math.round(x), 0);
    if (turned) c.scale(-1, 1);
    // The upper half breathes, the feet stay.
    const half = Math.round(image.height * 0.62);
    c.drawImage(image, frame * wide, half, wide, image.height - half, -Math.floor(wide / 2), y - (image.height - half), wide, image.height - half);
    c.drawImage(image, frame * wide, 0, wide, half, -Math.floor(wide / 2), y - image.height - up, wide, half);
    c.restore();
  }
}
