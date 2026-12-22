// The trails of #432 that lie along the ground (the author, 18.12.2026, of
// the first take: „to mają być poziome ślady raczej ładne a nie takie
// pionowe nie wiadomo co” and „ładniej to trzeba zrobić efekt musi być
// naprawdę dobrze zrobiony”). Each print is a band of pixels as long as a
// stride, its left end under the heel, shown as it drifts past the heel
// (styles.css), so the prints join into one ribbon from the heel back; the
// band (2 px a pixel) lives through its frames as it drifts away with the
// path (scenes.js footprints): by the heel the newest burn, freeze or sprout,
// down the ribbon the older cool, melt or wilt.
//
// fire (the Ogniste ślady): tongues of flame leaning back over a bed of
// embers, flickering, sparks rising, dying down to glowing embers and grey
// ash. frost (the Szronowe ślady): a crust of frost spreading back from the
// foot, ice crystals growing from it, glints running over them, then
// melting into drops. forest (the Ślady Puszczy): tufts of grass and
// flowers sprouting from the moss, swaying, a firefly or two over them,
// then wilting as the petals fall. Three variants of each, so the ribbon
// does not repeat; the frames are drawn once per variant, in a row
// (baked.js), and played by the scene's clock (scene-clock.js). A still
// print (the animations off, the shop's preview) is the box-shadows of one
// small square, a pixel each.

import { baked, drawing, lightOf, reachOf } from './baked.js';

const P = 2;
const W = 24;
const H = 12;
// A band's length on the screen (styles.css .scene-step--band).
export const BAND_WIDTH = W * P;
export const BAND_STYLES = ['fire', 'frost', 'forest', 'fern'];
export const BAND_VARIANTS = 3;
export const isBand = (style) => BAND_STYLES.includes(style);

// A seeded generator (mulberry32), so that a variant is the same on every
// screen and every visit.
function seeded(seed) {
  let state = seed >>> 0;
  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    random,
    choice: (list) => list[Math.floor(random() * list.length)],
    // A whole number from `from` up to `to`, `to` left out.
    range: (from, to) => from + Math.floor(random() * (to - from)),
  };
}

// The pixels, { "x,y": colour } with y = 0 on the ground, as box-shadows of
// the band's square, the ground's row first.
function shadows(pixels) {
  const cells = [...pixels]
    .map(([key, color]) => [...key.split(',').map(Number), color])
    .filter(([x, y]) => x >= 0 && x < W && y >= 0 && y < H)
    .sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  return cells.length ? cells.map(([x, y, color]) => `${x * P}px ${-y * P}px 0 0 ${color}`).join(', ') : 'none';
}

const put = (px, x, y, color) => px.set(`${x},${y}`, color);

// ---- fire ----

const FIRE = { white: '#fff8d6', yellow: '#ffd23f', amber: '#ffaa2b', orange: '#ff7a1c', red: '#e2441b', deep: '#a82a18' };
const ASH = ['#5b5450', '#6f6762', '#4a4340'];

function fireLayout(seed) {
  const rnd = seeded(seed);
  const tongues = [];
  for (let x = rnd.range(1, 3); x < W - 1; x += rnd.range(3, 5)) tongues.push({ x, height: rnd.choice([3, 4, 4, 5, 5, 6]), phase: rnd.range(0, 4) });
  const bed = [];
  for (let x = 0; x < W; x += 1) bed.push(rnd.random());
  const ash = [];
  for (let x = 0; x < W; x += 1) ash.push(rnd.random());
  return { tongues, bed, ash };
}

// A tongue of `height` at `x`: three pixels wide at its foot, one at its
// tip, leaning back further up; white and yellow in its heart, orange in
// its body, red at its edges and tip.
function tongue(px, x, height, lean) {
  for (let y = 0; y < height; y += 1) {
    const cx = x - Math.floor((y * lean) / 4);
    const up = y / height;
    const wide = up < 0.5 ? 1 : 0;
    for (let dx = -wide; dx <= wide; dx += 1) {
      const edge = dx !== 0;
      let color;
      if (y === height - 1) color = height >= 4 ? FIRE.red : FIRE.orange;
      else if (edge) color = up < 0.25 ? FIRE.amber : FIRE.orange;
      else if (up < 0.3) color = height >= 4 ? FIRE.white : FIRE.yellow;
      else if (up < 0.6) color = FIRE.yellow;
      else color = FIRE.amber;
      put(px, cx + dx, y, color);
    }
  }
}

// The flames at `vigor` (a share of their height), frame `tick` of their
// flicker: each tongue a pixel taller, the same or a pixel lower in turn, a
// lick of flame above the tallest now and then, sparks rising.
function fireFrame({ tongues, bed }, vigor, tick, sparks = 2) {
  const px = new Map();
  for (let x = 0; x < W; x += 1) put(px, x, 0, bed[x] < 0.5 ? FIRE.orange : bed[x] < 0.8 ? FIRE.red : FIRE.amber);
  const flicker = [0, 1, 0, -1];
  for (const { x, height, phase } of tongues) {
    const tall = Math.round(height * vigor) + (vigor > 0.3 ? flicker[(tick + phase) % 4] : 0);
    if (tall <= 0) continue;
    tongue(px, x, tall, (tick + phase) % 2 ? 2 : 1);
    if ((tick + phase) % 4 === 1 && tall >= 4) put(px, x - 2, tall + 1, FIRE.orange);
  }
  const rnd = seeded(7000 + tick * 31 + tongues.length);
  for (let n = 0; n < sparks; n += 1) {
    const sx = rnd.range(2, W - 2);
    put(px, sx, rnd.range(6, 10), rnd.choice([FIRE.yellow, FIRE.amber, FIRE.white]));
  }
  return px;
}

// The embers at `glow` (the share still burning), a spark or none, and the
// grey ash where they went out.
function embers({ bed, ash }, glow, tick, sparks = 0) {
  const px = new Map();
  for (let x = 0; x < W; x += 1) {
    if (ash[x] < glow) {
      const hot = (ash[x] + tick * 0.37) % 1 < 0.5;
      put(px, x, 0, hot ? FIRE.orange : FIRE.red);
      if (ash[x] < glow * 0.35) put(px, x, 1, hot ? FIRE.red : FIRE.deep);
    } else if (bed[x] < 0.85) put(px, x, 0, ASH[Math.floor(bed[x] * 3) % 3]);
  }
  const rnd = seeded(9000 + tick * 17);
  for (let n = 0; n < sparks; n += 1) put(px, rnd.range(2, W - 2), rnd.range(3, 7), rnd.choice([FIRE.yellow, FIRE.amber]));
  return px;
}

function fireTrack(variant) {
  const layout = fireLayout(100 + variant);
  return [
    [0, fireFrame(layout, 0.4, 0, 0)],
    [4, fireFrame(layout, 0.75, 1, 1)],
    [8, fireFrame(layout, 1, 2)],
    [13, fireFrame(layout, 1, 3)],
    [18, fireFrame(layout, 1, 4)],
    [23, fireFrame(layout, 1, 5)],
    [28, fireFrame(layout, 0.9, 6)],
    [33, fireFrame(layout, 0.85, 7)],
    [38, fireFrame(layout, 0.75, 8)],
    [43, fireFrame(layout, 0.6, 9, 1)],
    [48, fireFrame(layout, 0.45, 10, 1)],
    [53, fireFrame(layout, 0.3, 11, 1)],
    [58, embers(layout, 0.9, 0, 1)],
    [64, embers(layout, 0.75, 1, 1)],
    [70, embers(layout, 0.6, 2)],
    [76, embers(layout, 0.45, 3)],
    [82, embers(layout, 0.3, 4)],
    [88, embers(layout, 0.15, 5)],
    [94, embers(layout, 0.05, 6)],
  ];
}

// ---- frost ----

const ICE = { white: '#ffffff', pale: '#e2f5ff', light: '#bfe6ff', blue: '#8fd0f7', deep: '#5fa8e0', water: '#4f8fc8' };

function frostLayout(seed) {
  const rnd = seeded(seed);
  const crust = [];
  for (let x = 0; x < W; x += 1) crust.push(rnd.random());
  // Crystals on the crust: a needle leaning back, or a star.
  const crystals = [];
  for (let x = rnd.range(1, 4); x < W - 1; x += rnd.range(3, 6)) crystals.push({ x, kind: rnd.random() < 0.3 ? 'star' : 'needle', height: rnd.choice([3, 4, 4, 5]) });
  return { crust, crystals };
}

function crystal(px, { x, kind, height }, grow, glint) {
  if (kind === 'star') {
    if (grow < 0.5) {
      put(px, x, 1, ICE.light);
      return;
    }
    const cy = 3;
    put(px, x, 1, ICE.blue);
    put(px, x, 2, ICE.light);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) put(px, x + dx, cy + dy, ICE.light);
    put(px, x, cy, glint ? ICE.white : ICE.pale);
    if (glint) for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2]]) put(px, x + dx, cy + dy, ICE.pale);
    return;
  }
  const tall = Math.max(1, Math.round(height * grow));
  for (let y = 1; y <= tall; y += 1) {
    const cx = x - Math.floor((y - 1) / 2);
    put(px, cx, y, y === tall ? (glint ? ICE.white : ICE.pale) : y === 1 ? ICE.blue : ICE.light);
    if (y === 1) put(px, cx + 1, y, ICE.blue);
  }
  if (glint) {
    const cx = x - Math.floor((tall - 1) / 2);
    put(px, cx - 1, tall, ICE.pale);
    put(px, cx + 1, tall, ICE.pale);
    put(px, cx, tall + 1, ICE.pale);
  }
}

// The frost over the last `reach` pixels of the band, its crystals grown to
// `grow`, a glint on crystal `glint`.
function frostFrame({ crust, crystals }, reach, grow, glint = -1) {
  const px = new Map();
  for (let x = W - reach; x < W; x += 1) {
    const v = crust[x];
    put(px, x, 0, v < 0.55 ? ICE.blue : v < 0.85 ? ICE.light : ICE.pale);
    if (v > 0.7) put(px, x, 1, ICE.pale);
  }
  crystals.forEach((one, index) => {
    if (one.x < W - reach) return;
    crystal(px, one, grow, index === glint);
  });
  return px;
}

// The frost melting: the crust thinner and darker, drops where crystals
// stood, `keep` of it left.
function melt({ crust, crystals }, keep, drops) {
  const px = new Map();
  for (let x = 0; x < W; x += 1) {
    if (crust[x] < keep) put(px, x, 0, crust[x] < keep * 0.5 ? ICE.deep : ICE.blue);
  }
  if (drops) for (const { x } of crystals) if (crust[x] < keep + 0.2) put(px, x, 1, ICE.light);
  return px;
}

function frostTrack(variant) {
  const layout = frostLayout(200 + variant);
  const n = layout.crystals.length;
  return [
    [0, frostFrame(layout, W, 0.3)],
    [5, frostFrame(layout, W, 0.6)],
    [10, frostFrame(layout, W, 0.9)],
    [15, frostFrame(layout, W, 1)],
    [22, frostFrame(layout, W, 1, (variant + 1) % n)],
    [28, frostFrame(layout, W, 1)],
    [36, frostFrame(layout, W, 1, (variant + 3) % n)],
    [42, frostFrame(layout, W, 1)],
    [50, frostFrame(layout, W, 0.8)],
    [56, frostFrame(layout, W, 0.55)],
    [62, melt(layout, 0.9, true)],
    [70, melt(layout, 0.7, true)],
    [78, melt(layout, 0.5, false)],
    [86, melt(layout, 0.3, false)],
    [94, melt(layout, 0.12, false)],
  ];
}

// ---- forest ----

const GRASS = { moss: '#2c6427', mossLight: '#3a7f2f', base: '#3f9a33', mid: '#5cc24a', tip: '#a6e86f', dry: '#a59a45', dryTip: '#c8b45a', firefly: '#f4ff9a' };
const FLOWERS = [
  ['#ffd84a', '#fff3b0'],
  ['#ff8fc8', '#ffd6ea'],
  ['#b49bff', '#e6dcff'],
  ['#ffffff', '#ffe98a'],
];

function forestLayout(seed) {
  const rnd = seeded(seed);
  const moss = [];
  for (let x = 0; x < W; x += 1) moss.push(rnd.random());
  const tufts = [];
  for (let x = rnd.range(0, 3); x < W - 1; x += rnd.range(3, 5)) {
    const blades = [[0, rnd.choice([3, 4, 4, 5])], [-1, rnd.choice([2, 3])], [1, rnd.choice([2, 3])]];
    const flower = rnd.random() < 0.35 ? rnd.choice(FLOWERS) : null;
    tufts.push({ x, blades, flower });
  }
  return { moss, tufts };
}

// The grass grown to `grow`, its tips bent back by `sway`, green or wilting,
// its flowers out, and a firefly at `fly` ([x, y]).
function forestFrame({ moss, tufts }, grow, { sway = 0, wilt = 0, bloom = true, fly = null } = {}) {
  const px = new Map();
  for (let x = 0; x < W; x += 1) put(px, x, 0, moss[x] < 0.6 ? GRASS.moss : GRASS.mossLight);
  for (const { x, blades, flower } of tufts) {
    for (const [dx, height] of blades) {
      const tall = Math.max(0, Math.round(height * grow) - (wilt > 0.5 ? 1 : 0));
      for (let y = 1; y <= tall; y += 1) {
        const tip = y === tall;
        const bend = tip && y >= 3 ? sway + (dx < 0 ? -1 : 0) : 0;
        let color = tip ? GRASS.tip : y >= 3 ? GRASS.mid : GRASS.base;
        if (wilt > 0 && (tip || wilt > 0.5)) color = tip ? GRASS.dryTip : GRASS.dry;
        put(px, x + dx + bend, y, color);
      }
    }
    if (flower && bloom && wilt < 0.5 && grow >= 0.9) {
      const [center, petal] = flower;
      const top = Math.max(...blades.map(([, height]) => height)) + 1;
      for (let y = 1; y < top; y += 1) put(px, x + 1, y, GRASS.base);
      put(px, x + 1, top, center);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1]]) put(px, x + 1 + dx, top + dy, petal);
    }
  }
  if (fly) {
    const [x, y] = fly;
    put(px, x, y, GRASS.firefly);
  }
  return px;
}

function forestTrack(variant) {
  const layout = forestLayout(300 + variant);
  const fx = 6 + variant * 5;
  return [
    [0, forestFrame(layout, 0.2, { bloom: false })],
    [5, forestFrame(layout, 0.5, { bloom: false })],
    [10, forestFrame(layout, 0.8, { bloom: false })],
    [15, forestFrame(layout, 1)],
    [22, forestFrame(layout, 1, { sway: -1, fly: [fx, 8] })],
    [30, forestFrame(layout, 1, { fly: [fx - 2, 9] })],
    [38, forestFrame(layout, 1, { sway: -1, fly: [fx - 3, 8] })],
    [46, forestFrame(layout, 1)],
    [54, forestFrame(layout, 1, { sway: -1 })],
    [62, forestFrame(layout, 0.9, { wilt: 0.3 })],
    [70, forestFrame(layout, 0.8, { wilt: 0.6 })],
    [78, forestFrame(layout, 0.6, { wilt: 1 })],
    [86, forestFrame(layout, 0.4, { wilt: 1 })],
    [94, forestFrame(layout, 0.2, { wilt: 1 })],
  ];
}

// ---- fern ----

const FERN = { stem: '#1f7a63', leaf: '#35a67e', tip: '#93f0c0', dim: '#1d5148', dust: '#ffcf5a', dustDim: '#a9782c', dustBlue: '#5f93e0' };
const BLOOM = { core: '#fffdf0', light: '#ffeb9a', gold: '#ffcf3f', deep: '#ff9f2a', blue: '#6db2ff', violet: '#9a8cff' };
// The flower from its middle: the petals of gold, then their blue tips.
const PETALS = [[1, 0], [-1, 0], [0, 1], [1, 1], [-1, 1]];
const OUTER = [[2, 0], [-2, 0], [0, 2], [2, 1], [-2, 1], [1, 2], [-1, 2]];
const TIPS = [[3, 1], [-3, 1], [2, 2], [-2, 2], [0, 3]];

// One fern a step, its flower over it, and golden dust on the ground.
function fernLayout(seed) {
  const rnd = seeded(seed);
  const dust = [];
  for (let x = 0; x < W; x += 1) dust.push(rnd.random());
  const x = rnd.range(10, 14);
  const fronds = [[-1, 6, 0], [1, 6, 0], [-1, 4, 2], [1, 4, 2]];
  const motes = Array.from({ length: 7 }, (_, index) => ({ x: (index * 7 + rnd.range(0, 5)) % W, y: rnd.range(3, 9), gold: index % 2 === 0 }));
  return { dust, x, fronds, motes };
}

// The fern grown to `grow`, its flower open to `open` (a bud, then petals,
// then their blue tips), the motes of light at step `tick`, all of it going
// out with `dim`.
function fernFrame({ dust, x, fronds, motes }, grow, { open = 0, tick = 0, dim = 0 } = {}) {
  const px = new Map();
  dust.forEach((value, at) => {
    if (value < 0.55 + dim * 0.4) return;
    const lit = (at + tick) % 3 !== 0 && dim < 0.5;
    put(px, at, 0, value > 0.9 ? FERN.dustBlue : lit ? FERN.dust : FERN.dustDim);
  });
  for (const [lean, height, out] of fronds) {
    const tall = Math.round(height * grow * (1 - dim * 0.5));
    for (let y = 1; y <= tall; y += 1) {
      const cx = x + lean * (out + Math.round((y * y) / 9 + y * 0.35));
      put(px, cx, y, dim > 0.4 ? FERN.dim : y === tall ? FERN.tip : FERN.stem);
      if (y > 1 && y < tall) {
        put(px, cx + lean, y - 1, dim > 0.4 ? FERN.dim : FERN.leaf);
        if (y % 2 === 0) put(px, cx - lean, y + 1, dim > 0.4 ? FERN.dim : FERN.leaf);
      }
      // A young frond's tip is still curled.
      if (y === tall && grow < 0.8 && y > 2) put(px, cx + lean, y - 1, FERN.tip);
    }
  }
  if (open > 0) {
    const top = Math.max(3, Math.round(7 * grow));
    for (let y = 1; y < top; y += 1) put(px, x, y, FERN.leaf);
    if (open < 0.4) {
      put(px, x, top, BLOOM.gold);
      put(px, x, top + 1, BLOOM.blue);
    } else {
      if (open >= 1) for (const [dx, dy] of TIPS) put(px, x + dx, top + dy, dy % 2 ? BLOOM.violet : BLOOM.blue);
      if (open >= 0.7) for (const [dx, dy] of OUTER) put(px, x + dx, top + dy, dy === 2 && dx === 0 ? BLOOM.gold : dy === 0 ? BLOOM.deep : BLOOM.gold);
      for (const [dx, dy] of PETALS) put(px, x + dx, top + dy, BLOOM.light);
      put(px, x, top, BLOOM.deep);
      put(px, x, top + 1, BLOOM.core);
    }
  }
  if (open > 0.4) motes.forEach(({ x: mx, y, gold }, index) => {
    if ((index + tick) % 3 === 0) return;
    const at = y + ((tick + index) % 4);
    if (at < H) put(px, mx + (((tick + index) % 2) * 2 - 1), at, gold ? BLOOM.gold : BLOOM.blue);
  });
  return px;
}

function fernTrack(variant) {
  const layout = fernLayout(400 + variant);
  return [
    [0, fernFrame(layout, 0.3)],
    [4, fernFrame(layout, 0.55, { tick: 1 })],
    [8, fernFrame(layout, 0.8, { open: 0.3, tick: 2 })],
    [12, fernFrame(layout, 1, { open: 0.5, tick: 3 })],
    [16, fernFrame(layout, 1, { open: 0.8, tick: 4 })],
    [20, fernFrame(layout, 1, { open: 1, tick: 5 })],
    [26, fernFrame(layout, 1, { open: 1, tick: 6 })],
    [32, fernFrame(layout, 1, { open: 1, tick: 7 })],
    [38, fernFrame(layout, 1, { open: 1, tick: 8 })],
    [44, fernFrame(layout, 1, { open: 1, tick: 9 })],
    [50, fernFrame(layout, 1, { open: 1, tick: 10 })],
    [56, fernFrame(layout, 1, { open: 0.8, tick: 11 })],
    [61, fernFrame(layout, 1, { open: 0.5, tick: 12 })],
    [66, fernFrame(layout, 1, { open: 0.3, tick: 13 })],
    [73, fernFrame(layout, 1, { dim: 0.3, tick: 14 })],
    [81, fernFrame(layout, 0.9, { dim: 0.6, tick: 15 })],
    [89, fernFrame(layout, 0.7, { dim: 0.8, tick: 16 })],
    [95, fernFrame(layout, 0.4, { dim: 1, tick: 17 })],
  ];
}

const TRACKS = { fire: fireTrack, frost: frostTrack, forest: forestTrack, fern: fernTrack };
// The frame a still print shows (the animations off, the shop's preview):
// the band in its prime.
const PRIME = { fire: 3, frost: 4, forest: 4, fern: 5 };
const made = new Map();

// A variant's frames as the scene's clock takes them (scene-clock.js), each
// held until the next, and the pixels of its still frame.
function bandOf(style, variant) {
  const key = `${style}:${variant}`;
  if (!made.has(key)) {
    const track = TRACKS[style](variant);
    made.set(key, { track, times: track.map(([percent]) => percent / 100), still: shadows(track[PRIME[style]][1]) });
  }
  return made.get(key);
}

// The band of a still print (the animations off, the shop's preview): the
// square whose shadows are the pixels.
export function bandPrint(style, variant) {
  const band = document.createElement('span');
  band.className = `trail-band trail-band--${style}`;
  band.style.boxShadow = bandOf(style, variant % BAND_VARIANTS).still;
  return band;
}

// The light of a style's flames and frost on the dark path (styles.css has
// the still print's), and how far it reaches.
const LIGHTS = { fire: 'rgb(255 122 26 / 85%)', frost: 'rgb(180 225 255 / 80%)', fern: 'rgb(255 206 84 / 70%)' };
const BLURS = [2];
const REACH = reachOf(BLURS);

// A variant's frames in a row, as pictures made once (baked.js): the pixels,
// one to a pixel, and their light. `null`s where they cannot be made.
function bandPictures(style, variant) {
  const { track } = bandOf(style, variant);
  const row = (scale, pad) => {
    const cell = W * scale + 2 * pad;
    const drawn = drawing(cell * track.length, H * scale + 2 * pad);
    track.forEach(([, pixels], index) => {
      for (const [key, color] of pixels) {
        const [x, y] = key.split(',').map(Number);
        if (!drawn || x < 0 || x >= W || y < 0 || y >= H) continue;
        drawn.context.fillStyle = color;
        drawn.context.fillRect(index * cell + pad + x * scale, pad + (H - 1 - y) * scale, scale, scale);
      }
    });
    return drawn?.canvas ?? null;
  };
  const light = LIGHTS[style];
  return Promise.all([
    baked(`band:${style}:${variant}`, () => row(1, 0)),
    light
      ? baked(`band-light:${style}:${variant}`, () => {
          const pixels = row(P, REACH);
          return pixels && lightOf(pixels, light, BLURS);
        })
      : null,
  ]);
}

// Makes a style's pictures ahead of its first print.
export const prepareBands = (style) => {
  for (let variant = 0; variant < BAND_VARIANTS; variant += 1) bandPictures(style, variant);
};

// The band of a print living through its frames for `life` seconds: its
// element and what the scene's clock plays.
export function livingBand(style, offset, life) {
  const variant = offset % BAND_VARIANTS;
  const { track, times } = bandOf(style, variant);
  const pixels = document.createElement('span');
  pixels.className = 'trail-band-frames';
  const light = document.createElement('span');
  light.className = 'trail-band-light';
  const band = document.createElement('span');
  band.className = 'trail-band';
  band.append(light, pixels);
  bandPictures(style, variant).then(([own, around]) => {
    // Without them the band stands still, as with the animations off.
    if (!own) {
      band.style.boxShadow = bandOf(style, variant).still;
      return;
    }
    pixels.style.backgroundImage = `url("${own}")`;
    pixels.style.backgroundSize = `${track.length * BAND_WIDTH}px 100%`;
    if (around) light.style.backgroundImage = `url("${around}")`;
  });
  return {
    element: band,
    part: {
      at: times.map((time) => time * life * 1000),
      period: life * 1000,
      draw: (index) => {
        pixels.style.backgroundPosition = `${-index * BAND_WIDTH}px 0px`;
        light.style.backgroundPosition = `${-index * (BAND_WIDTH + 2 * REACH)}px 0px`;
      },
    },
  };
}
