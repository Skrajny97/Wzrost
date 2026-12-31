// The boards of the Opiekunowie: of the Sunday's fight of two (guild-keeper-fight.js) and
// of the Nocna straż, where one drives waves of creatures back (guild-keeper-night.js;
// keeperNightStage at the end of this file). The fight's (the author,
// 30.12.2026: „Powinna byc bardziej zaawansowana z animacjami i lepszą oddaloną planszą”):
// a wide ground before a gród with both guilds on the stands, seen from afar. The two
// beasts run at each other, strike, call their own moves, flinch and fall, all painted
// in the drawing's own pixels, each of them the same whole number of the screen's.
//
// A beast's sheets are nine frames side by side: the one it stands in at home
// (art/keeper/<form>.png) and those of its fight (<form>-attack, -special, -hurt and
// -fall; tools/guardian-sheets.py --moves writes their places into keeper-moves.js). A
// form without a sheet for something moves its standing one instead.

import { screenPixels } from './crest.js';
import { h } from './dom.js';
import { keeperCrowd } from './keeper-crowd.js';
import { KEEPER_MOVES } from './keeper-moves.js';
import { pictureFrom, sized } from './pixel-scene.js';

const BOARD = { width: 688, height: 384 };
// So many of the board's pixels are in sight at the least, and so many of its height.
const LEAST = 400;
const FRAMES = 9;
const ACTS = { attack: 620, special: 980, hurt: 520, fall: 960 };
// The frame at which a blow lands and at which a beast's own move leaves it.
const LANDS = 4;
// The torches on the stands: their place, and how large each is.
const RING_TORCHES = [[18, 189, 1], [156, 192, 1], [269, 190, 0], [277, 215, 1], [37, 222, 2], [154, 216, 2], [430, 216, 0], [489, 191, 0], [497, 195, 1], [588, 223, 2], [666, 224, 2], [673, 195, 1]];
// The people on both stands: from this column to that one, the rows at the two ends.
const RING_STANDS = [
  { from: 2, to: 264, top: [198, 206], tall: [32, 14] },
  { from: 440, to: 686, top: [208, 198], tall: [14, 32] },
];
const RING = { art: 'ring', ground: 332, middle: BOARD.width / 2, torches: RING_TORCHES, stands: RING_STANDS };
// The field before the gate at night: its torches and the mist over the wood's edge.
const FIELD = { art: 'night-field', ground: 334, middle: 322, torches: [[89, 219, 2], [174, 215, 2], [278, 209, 1], [190, 154, 1]], stands: [], mist: true };
// How much room a wave of creatures takes, as a beast of its size would.
const WAVE = [112, 52];
const FIRE = ['#fff3b0', '#ffc94a', '#ff8a2a', '#d8481c'];
const DUST = ['#8a6a4c', '#6f543c', '#573f2d'];
const HEAL = ['#eaffc8', '#a9e07a', '#5fae58'];
// What the stands throw to the one that has won.
const PETALS = ['#f4e6c0', '#e0a03c', '#c8483a', '#8fb35a'];
const HIT = ['#ffffff', '#ffe9b8', '#e8a55c', '#8a5a3a'];

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const between = (low, high) => low + Math.random() * (high - low);
const easeIn = (p) => p * p;
const easeOut = (p) => 1 - (1 - p) * (1 - p);

function square(ink, x, y, size, color) {
  ink.fillStyle = color;
  ink.fillRect(Math.round(x - size / 2), Math.round(y - size / 2), size, size);
}

function disc(ink, x, y, radius, color) {
  ink.fillStyle = color;
  const [cx, cy, r] = [Math.round(x), Math.round(y), Math.round(radius)];
  for (let row = -r; row <= r; row++) {
    const half = Math.round(Math.sqrt(r * r - row * row));
    ink.fillRect(cx - half, cy + row, 2 * half + 1, 1);
  }
}

function line(ink, from, to, size, color) {
  const steps = Math.max(1, Math.round(Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1]))));
  for (let step = 0; step <= steps; step++) square(ink, from[0] + ((to[0] - from[0]) * step) / steps, from[1] + ((to[1] - from[1]) * step) / steps, size, color);
}

// A jagged way between two points, as lightning takes it.
function jagged(from, to, swing) {
  const parts = Math.max(3, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / 16));
  return Array.from({ length: parts + 1 }, (_, index) => {
    const p = index / parts;
    const off = index === 0 || index === parts ? 0 : between(-swing, swing);
    return [from[0] + (to[0] - from[0]) * p + off, from[1] + (to[1] - from[1]) * p + off / 3];
  });
}

/**
 * The stage of the fight of `sides`, the guild's own first: { art, size, play, move:
 * { fx, tones } }. `turn(turn, shown)` plays one, calling `shown` at the moment its blow
 * lands, and resolves once both stand ready again; `finish(won)` plays the end.
 *
 * In the Nocna straż (keeperNight) the other side is a crowd of creatures: `wave(pictures)`
 * brings the next one, `turn` strikes it, `standing` of its creatures staying, `bite` is
 * theirs, `leave` sends the Opiekun home, `relieve(side)` brings another in its place and
 * `daybreak` is the end.
 */
export function keeperStage(sides, place = RING) {
  const { ground, middle } = place;
  const canvas = h('canvas', { class: 'keeper-ring-canvas', 'aria-hidden': 'true' });
  const world = Object.assign(document.createElement('canvas'), { width: BOARD.width, height: BOARD.height });
  const ink = world.getContext('2d');
  const cut = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
  const cutInk = cut.getContext('2d');
  const camera = { x: middle, y: BOARD.height / 2, zoom: 1, shake: 0 };
  const bits = [];
  const effects = [];
  const numbers = [];
  const waits = [];
  let [seen, tall, times] = [LEAST, BOARD.height, 1];
  let [now, last, frame] = [0, null, null];
  let dark = 0;
  let glare = null;
  let cheer = [0, 0];
  let board = null;
  let font = 'serif';
  let gone = false;
  let held = 0;
  let pace = 1;
  let dawn = 0;

  const actors = sides.map((side, index) => ({
    ...side,
    index,
    dir: index ? -1 : 1,
    home: middle,
    x: middle,
    push: 0,
    lift: 0,
    act: 'idle',
    since: 0,
    white: 0,
    burning: false,
    stunned: false,
    shield: false,
    sheets: {},
    plan: KEEPER_MOVES[side.art] ?? {},
  }));

  async function sheets(actor) {
    if (actor.crowd) return;
    const { art, size, plan } = actor;
    const places = { idle: [...size, ...(plan.idle ?? [Math.round(size[0] / 2), size[1]])], ...Object.fromEntries(Object.keys(ACTS).filter((act) => plan[act]).map((act) => [act, plan[act]])) };
    await Promise.all(
      Object.entries(places).map(async ([act, [width, height, x, y]]) => {
        const picture = await pictureFrom(`art/keeper/${act === 'idle' ? art : `${art}-${act}`}.png`);
        actor.sheets[act] = { picture, width, height, x, y };
      }),
    );
  }

  // ---- The board's room in the window ----

  function fit() {
    const room = canvas.parentElement?.clientWidth ?? 0;
    if (!room) return;
    const ratio = screenPixels();
    times = Math.max(1, Math.floor((room * ratio + 0.5) / LEAST));
    seen = Math.min(BOARD.width, Math.floor((room * ratio + 0.5) / times));
    tall = clamp(Math.floor((window.innerHeight * 0.52 * ratio) / times), 250, BOARD.height);
    sized(canvas, seen * times, tall * times);
    canvas.style.width = `${(seen * times) / ratio}px`;
    canvas.style.height = `${(tall * times) / ratio}px`;
    const widest = Math.max(...actors.map((actor) => actor.size[0]));
    const apart = Math.min(156, seen / 2 - widest / 2 - 6);
    for (const actor of actors) {
      const home = Math.round(middle - actor.dir * apart);
      if (actor.x === actor.home) actor.x = home;
      actor.home = home;
    }
  }

  // ---- Time ----

  // Resolves after so many of the fight's own milliseconds; `each` is told the part gone.
  const pass = (ms, each = null) => new Promise((resolve) => waits.push({ from: now, ms, each, resolve }));

  function run() {
    for (const wait of [...waits]) {
      const part = clamp((now - wait.from) / wait.ms, 0, 1);
      wait.each?.(part);
      if (part === 1) {
        waits.splice(waits.indexOf(wait), 1);
        wait.resolve();
      }
    }
  }

  // ---- The beasts ----

  const middleOf = (actor) => [actor.x + actor.push, ground - actor.lift - actor.size[1] * 0.48];
  const mouthOf = (actor) => {
    const [x, y] = actor.plan.mouth ?? [actor.size[0] * 0.42, actor.size[1] * 0.62];
    return [actor.x + actor.push + actor.dir * x, ground - actor.lift - y];
  };

  // The same picture all in white, for the moment of a blow.
  function whitened(picture, width, height, from = [0, 0]) {
    sized(cut, width, height);
    cutInk.globalCompositeOperation = 'source-over';
    cutInk.clearRect(0, 0, width, height);
    cutInk.drawImage(picture, ...from, width, height, 0, 0, width, height);
    cutInk.globalCompositeOperation = 'source-in';
    cutInk.fillStyle = '#fff';
    cutInk.fillRect(0, 0, width, height);
    return cut;
  }

  function play(actor, act) {
    actor.act = act;
    actor.since = now;
  }

  function cellOf(actor) {
    const passed = now - actor.since;
    const drawn = actor.sheets[actor.act];
    if (actor.act !== 'idle' && drawn) {
      const cell = Math.floor((passed / ACTS[actor.act]) * FRAMES);
      if (cell < FRAMES) return [drawn, cell];
      if (actor.act === 'fall') return [drawn, FRAMES - 1];
    }
    if (actor.act !== 'idle' && actor.act !== 'fall' && passed >= ACTS[actor.act]) play(actor, 'idle');
    if (actor.play === 'loop') return [actor.sheets.idle, Math.floor(now / 100) % 24, 8];
    if (actor.play === 'round') return [actor.sheets.idle, Math.floor(now / 150) % (FRAMES - 1)];
    const step = Math.floor(now / 167) % (2 * FRAMES - 2);
    return [actor.sheets.idle, step < FRAMES ? step : 2 * FRAMES - 2 - step];
  }

  function paintBeast(actor) {
    // (A loop stands in rows of eight, every other sheet in one row.)
    const [{ picture, width, height, x, y }, cell, row = FRAMES] = cellOf(actor);
    const [left, foot] = [Math.round(actor.x + actor.push), ground - Math.round(actor.lift)];
    const from = [(cell % row) * width, Math.floor(cell / row) * height];
    ink.save();
    ink.translate(left, foot);
    if (actor.dir < 0) ink.scale(-1, 1);
    if (actor.act === 'fall' && !actor.sheets.fall) ink.globalAlpha = 0.45;
    ink.drawImage(picture, ...from, width, height, -x, -y, width, height);
    if (actor.white > 0) {
      ink.globalAlpha = clamp(actor.white, 0, 1);
      ink.drawImage(whitened(picture, width, height, from), 0, 0, width, height, -x, -y, width, height);
    }
    ink.restore();
  }

  function paintShadow(actor) {
    if (actor.crowd) return;
    const wide = Math.round(actor.size[0] * 0.44 * (1 - clamp(actor.lift / 160, 0, 0.5)));
    ink.fillStyle = 'rgba(12, 8, 6, 0.42)';
    for (let row = -7; row <= 7; row++) {
      const half = Math.round(wide * Math.sqrt(1 - (row / 8) ** 2));
      ink.fillRect(Math.round(actor.x + actor.push) - half, ground - 2 + row, 2 * half, 1);
    }
  }

  // ---- What flies ----

  function spray(x, y, { count, colors, angle = -Math.PI / 2, spread = Math.PI, speed = [40, 140], pull = 260, life = [260, 620], sizes = [1, 3] }) {
    for (let index = 0; index < count && bits.length < 420; index++) {
      const way = angle + between(-spread, spread);
      const fast = between(...speed);
      bits.push({ x, y, vx: Math.cos(way) * fast, vy: Math.sin(way) * fast, pull, born: now, life: between(...life), size: Math.round(between(...sizes)), colors });
    }
  }
  const dust = (actor, count = 10) => spray(actor.x + actor.push - actor.dir * actor.size[0] * 0.2, ground, { count, colors: DUST, spread: 1.1, speed: [12, 56], pull: -14, life: [300, 720], sizes: [2, 5] });

  function paintBits(step) {
    for (let index = bits.length - 1; index >= 0; index--) {
      const bit = bits[index];
      const age = (now - bit.born) / bit.life;
      if (age >= 1) {
        bits.splice(index, 1);
        continue;
      }
      bit.vy += bit.pull * step;
      bit.x += bit.vx * step;
      bit.y += bit.vy * step;
      if (bit.y > ground + 8 && bit.vy > 0) [bit.vy, bit.vx] = [-bit.vy * 0.3, bit.vx * 0.5];
      square(ink, bit.x, bit.y, Math.max(1, Math.round(bit.size * (age > 0.7 ? 0.6 : 1))), bit.colors[Math.floor(age * bit.colors.length)]);
    }
  }

  // An effect of its own: painted for its time, over or under the beasts.
  const effect = (ms, paint, under = false) => effects.push({ from: now, ms, paint, under });
  function paintEffects(under) {
    for (const one of effects.filter((each) => each.under === under)) {
      const part = (now - one.from) / one.ms;
      if (part >= 1) effects.splice(effects.indexOf(one), 1);
      else one.paint(part, now - one.from);
    }
  }

  // A burst: puffs that swell one after another and go out from their middle, a ring on the
  // ground under it and sparks.
  function burst(x, y, colors, size) {
    const puffs = Array.from({ length: Math.round(5 + size / 4) }, (_, index) => {
      const way = between(0, Math.PI * 2);
      const far = index === 0 ? 0 : between(0.25, 0.95) * size;
      return { x: x + Math.cos(way) * far, y: y + Math.sin(way) * far * 0.8, wide: between(0.42, 0.8) * size * (index === 0 ? 1.25 : 1), from: index === 0 ? 0 : between(0, 0.3) };
    });
    effect(430, (part) => {
      for (const { x: px, y: py, wide, from } of puffs) {
        const age = (part - from) / 0.7;
        if (age <= 0 || age >= 1) continue;
        const reach = wide * (age < 0.3 ? 0.5 + age * 1.7 : 1.01 - (age - 0.3) * 0.75);
        disc(ink, px, py - age * 6, reach, colors[Math.min(colors.length - 1, Math.floor(age * colors.length))]);
        if (age < 0.55) disc(ink, px, py - age * 6, reach * 0.55, colors[Math.max(0, Math.floor(age * colors.length) - 1)]);
      }
    });
    effect(
      360,
      (part) => {
        const [wide, high] = [size * (1 + part * 3), size * (0.28 + part * 0.7)];
        ink.globalAlpha = 0.55 * (1 - part);
        for (let step = 0; step < 72; step++) square(ink, x + Math.cos((step / 36) * Math.PI) * wide, ground + Math.sin((step / 36) * Math.PI) * high * 0.5, 2, colors[1]);
        ink.globalAlpha = 1;
      },
      true,
    );
    spray(x, y, { count: Math.round(size * 0.9), colors, speed: [70, 240], pull: 340 });
  }

  function number(actor, text, color, large = false) {
    const [x, y] = middleOf(actor);
    numbers.push({ text, color, large, x: x + between(-10, 10), y: y - actor.size[1] * 0.5, born: now });
  }

  // ---- The board ----

  function paintBoard() {
    ink.drawImage(board, 0, 0);
    // The people rise and sit down again, more of them when their Opiekun strikes.
    place.stands.forEach(({ from, to, top, tall: rows }, index) => {
      const loud = cheer[index];
      for (let x = from; x < to; x += 9) {
        const p = (x - from) / (to - from);
        const wave = Math.sin(now / (loud > 0 ? 90 : 420) + x * 1.7) + Math.sin(now / 610 + x * 0.6);
        const up = wave > (loud > 0 ? -0.2 : 1.1) ? (loud > 0.5 && wave > 0.9 ? 2 : 1) : 0;
        if (!up) continue;
        const [y, height] = [Math.round(top[0] + (top[1] - top[0]) * p), Math.round(rows[0] + (rows[1] - rows[0]) * p)];
        ink.drawImage(board, x, y, 9, height, x, y - up, 9, height);
      }
    });
    cheer = cheer.map((loud) => Math.max(0, loud - 0.012));
    for (const [x, y, large] of place.torches) {
      const flick = Math.floor(now / 110 + x) % 3;
      const lean = [0, 1, -1][Math.floor(now / 170 + x * 3) % 3];
      ink.fillStyle = `rgba(255, 150, 60, ${0.07 + flick * 0.02})`;
      const glow = 7 + large * 4 + flick;
      for (let row = -glow; row <= glow; row += 1) {
        const half = Math.round(Math.sqrt(glow * glow - row * row));
        ink.fillRect(x - half, y + row, 2 * half + 1, 1);
      }
      if (large) {
        square(ink, x, y + 1, 3 + (flick === 1 ? 1 : 0), FIRE[2]);
        square(ink, x + lean, y - 2 - flick, 2, FIRE[1]);
        square(ink, x, y + 1, 1 + (large > 1 ? 1 : 0), FIRE[0]);
      }
    }
    if (place.mist) {
      ink.fillStyle = 'rgba(150, 172, 214, 0.055)';
      for (let cloud = 0; cloud < 7; cloud++) {
        const x = 420 + ((cloud * 97 + now * 0.006 * (1 + (cloud % 3))) % 330);
        const y = 214 + (cloud % 4) * 11 + Math.sin(now / 1400 + cloud) * 3;
        for (let row = -7; row <= 7; row++) {
          const half = Math.round((58 + cloud * 6) * Math.sqrt(1 - (row / 8) ** 2));
          ink.fillRect(Math.round(x) - half, Math.round(y) + row, 2 * half, 1);
        }
      }
    }
    // The first light of the day, from the ground up.
    if (dawn > 0.01) {
      ink.globalCompositeOperation = 'lighter';
      for (let band = 0; band < 16; band++) {
        ink.fillStyle = `rgba(${96 - band * 3}, ${58 - band}, ${34 + band}, ${0.62 * dawn * (1 - Math.abs(band - 8) / 11)})`;
        ink.fillRect(0, band * 24, BOARD.width, 24);
      }
      ink.globalCompositeOperation = 'source-over';
    }
  }

  function paintStates() {
    for (const actor of actors) {
      const [x, y] = middleOf(actor);
      const [wide, high] = [actor.size[0] * 0.36, actor.size[1] * 0.4];
      if (actor.burning && Math.random() < 0.55) spray(x + between(-wide, wide), y + between(-high, high), { count: 1, colors: actor.burning, spread: 0.5, speed: [14, 40], pull: -30, life: [320, 620], sizes: [2, 4] });
      if (actor.stunned && Math.random() < 0.4) {
        const from = [x + between(-wide, wide), y + between(-high, high)];
        const way = jagged(from, [from[0] + between(-22, 22), from[1] + between(-22, 22)], 5);
        effect(90, () => way.slice(1).forEach((point, index) => line(ink, way[index], point, 1, actor.stunned[1])));
      }
      if (actor.shield) {
        const reach = Math.max(actor.size[0], actor.size[1]) * 0.6;
        for (const [far, size, tone] of [[1.03, 5, 3], [1, 4, 2], [0.985, 2, 1]]) {
          for (let step = 0; step <= 110; step++) {
            const way = Math.PI + (step / 110) * Math.PI;
            const shine = tone === 1 && Math.sin(now / 190 - step * 0.13) > 0.75;
            square(ink, x + Math.cos(way) * reach * far, ground + 2 + Math.sin(way) * reach * far * 1.05, shine ? 4 : size, actor.shield[shine ? 0 : tone]);
          }
        }
      }
    }
  }

  function paintNumbers(screen, left, top) {
    for (let index = numbers.length - 1; index >= 0; index--) {
      const { text, color, large, x, y, born } = numbers[index];
      const age = (now - born) / 1100;
      if (age >= 1) {
        numbers.splice(index, 1);
        continue;
      }
      const grow = age < 0.12 ? 0.6 + (age / 0.12) * 0.6 : age < 0.2 ? 1.2 - ((age - 0.12) / 0.08) * 0.2 : 1;
      const ratio = screenPixels();
      const size = Math.round((large ? 30 : 23) * ratio * grow);
      screen.font = `800 ${size}px ${font}`;
      screen.textAlign = 'center';
      screen.globalAlpha = age > 0.7 ? (1 - age) / 0.3 : 1;
      const [px, py] = [clamp((x - left) * times * camera.zoom, size * 1.4, canvas.width - size * 1.4), Math.max(size * 1.1, (y - top) * times * camera.zoom - easeOut(age) * 34 * ratio)];
      screen.lineWidth = Math.max(3, Math.round(4 * ratio));
      screen.lineJoin = 'round';
      screen.strokeStyle = 'rgba(10, 8, 6, 0.9)';
      screen.strokeText(text, px, py);
      screen.fillStyle = color;
      screen.fillText(text, px, py);
      screen.globalAlpha = 1;
    }
  }

  function paint(step) {
    ink.imageSmoothingEnabled = false;
    paintBoard();
    if (dark > 0.01) {
      ink.fillStyle = `rgba(8, 10, 22, ${dark})`;
      ink.fillRect(0, 0, BOARD.width, BOARD.height);
    }
    if (glare) {
      const part = (now - glare.from) / glare.ms;
      if (part >= 1) glare = null;
      else {
        ink.globalCompositeOperation = 'lighter';
        ink.globalAlpha = glare.strong * (1 - part);
        ink.fillStyle = glare.color;
        ink.fillRect(0, 0, BOARD.width, BOARD.height);
        ink.globalAlpha = 1;
        ink.globalCompositeOperation = 'source-over';
      }
    }
    actors.forEach(paintShadow);
    paintEffects(true);
    // Whoever strikes stands before the other.
    crowd?.move(step);
    crowd?.paint(false);
    actors
      .filter((actor) => !actor.crowd)
      .sort((one, other) => Number(one.act !== 'idle' && one.act !== 'hurt') - Number(other.act !== 'idle' && other.act !== 'hurt'))
      .forEach(paintBeast);
    crowd?.paint(true);
    paintStates();
    paintEffects(false);
    paintBits(step);
    const screen = canvas.getContext('2d');
    screen.imageSmoothingEnabled = false;
    const [wide, high] = [seen / camera.zoom, tall / camera.zoom];
    const swing = camera.shake > 0.5 ? [Math.round(between(-camera.shake, camera.shake)), Math.round(between(-camera.shake, camera.shake) * 0.6)] : [0, 0];
    camera.shake *= 0.86;
    const left = Math.round(clamp(camera.x - wide / 2 + swing[0], 0, BOARD.width - wide));
    const top = Math.round(clamp((camera.zoom === 1 ? BOARD.height - high : camera.y - high / 2) + swing[1], 0, BOARD.height - high));
    screen.drawImage(world, left, top, wide, high, 0, 0, canvas.width, canvas.height);
    paintNumbers(screen, left, top);
  }

  function tick(time) {
    if (gone) return;
    frame = requestAnimationFrame(tick);
    // A page left in the background does not jump on when it comes back.
    let step = last === null ? 0 : Math.min(50, time - last) * pace;
    last = time;
    // A blow that lands stops the moment.
    if (held > 0) [held, step] = [held - step, 0];
    now += step;
    run();
    paint(step / 1000);
  }

  // ---- The moves ----

  const slide = (actor, to, ms, ease) => {
    const from = actor.x;
    return pass(ms, (part) => {
      actor.x = from + (to - from) * ease(part);
    });
  };
  const shake = (power) => {
    camera.shake = Math.max(camera.shake, power);
  };
  const flash = (color, strong, ms = 220) => {
    glare = { color, strong, ms, from: now };
  };

  // The blow lands: the beast blinks white and is thrown back; of a crowd, those it felled
  // fly off.
  function struck(actor, colors, { strong = false, amount, text, standing = 0 }) {
    const [x, y] = middleOf(actor);
    if (actor.crowd) {
      burst(x, y, colors, strong ? 27 : 17);
      shake(strong ? 8 : 4);
      held = strong ? 90 : 50;
      crowd.fall(standing, strong ? 1.15 : 1);
      if (amount > 0) number(actor, text, strong ? '#ffd76a' : '#fff1dc', strong);
      return;
    }
    // Its shield takes one blow and breaks.
    if (actor.shield) {
      for (let piece = 0; piece < 9; piece++) {
        const way = Math.PI + (piece / 8) * Math.PI;
        spray(x + Math.cos(way) * actor.size[0] * 0.6, ground + Math.sin(way) * actor.size[1] * 0.6, { count: 4, colors: actor.shield, speed: [30, 130], sizes: [2, 5] });
      }
      actor.shield = false;
    }
    burst(x + actor.dir * actor.size[0] * 0.24, y, colors, strong ? 27 : 17);
    shake(strong ? 8 : 4);
    held = strong ? 110 : 60;
    play(actor, 'hurt');
    const far = strong ? 26 : 14;
    pass(120, (part) => {
      actor.push = -actor.dir * far * easeOut(part);
    }).then(() =>
      pass(320, (part) => {
        actor.push = -actor.dir * far * (1 - easeIn(part));
      }),
    );
    pass(170, (part) => {
      actor.white = 1 - part;
    });
    dust(actor, strong ? 16 : 8);
    if (amount > 0) number(actor, text, strong ? '#ffd76a' : '#fff1dc', strong);
  }

  // A tongue of fire standing on the ground, its tip swaying.
  function flame(x, high, passed, tones) {
    for (const [share, color] of [[1, tones[3]], [0.8, tones[2]], [0.56, tones[1]], [0.3, tones[0]]]) {
      const tall = Math.round(high * share);
      ink.fillStyle = color;
      for (let row = 0; row < tall; row++) {
        const up = row / tall;
        const half = Math.max(0, Math.round(high * 0.24 * share * Math.sin(Math.PI * (0.32 + up * 0.68)) + Math.sin(passed / 55 + row * 0.6 + x) * 0.8));
        ink.fillRect(Math.round(x + Math.sin(passed / 90 + x + up * 2.4) * up * 5) - half, ground + 3 - row, 2 * half + 1, 1);
      }
    }
  }
  // A place on the body of the one that is hit.
  const aim = (foe) => {
    const [x, y] = middleOf(foe);
    return [x + between(-0.24, 0.24) * foe.size[0], y + between(-0.2, 0.26) * foe.size[1]];
  };
  // So many things thrown one after another, `late` apart, each on its own arc.
  function thrown(count, flight, late, make, paintOne) {
    for (let index = 0; index < count; index++) {
      const one = make(index);
      const { from, to, arc } = one;
      const at = (p) => [from[0] + (to[0] - from[0]) * p, from[1] + (to[1] - from[1]) * p - Math.sin(p * Math.PI) * arc];
      effect(index * late + flight, (_, passed) => {
        const p = (passed - index * late) / flight;
        if (p > 0) paintOne(at, p, one);
      });
    }
    pass(flight + count * late, () => now > 0 && Math.random() < 0.18 && bits.length < 300 && spray(...make(0).to, { count: 2, colors: HIT, speed: [40, 140] }));
  }

  // What each kind sends, from its mouth or out of the sky, at the other; resolves when it lands.
  const SENT = {
    async bolt(actor, foe, tones) {
      const [x] = middleOf(foe);
      const way = (points, size, color, alpha = 1) => {
        ink.globalAlpha = alpha;
        points.slice(1).forEach((point, index) => line(ink, points[index], point, size, color));
        ink.globalAlpha = 1;
      };
      for (const [strong, ms, rest] of [[0.5, 70, 110], [0.6, 60, 120], [1, 330, 50]]) {
        const down = jagged([x + between(-70, 70), -4], [x + between(-8, 8), ground - foe.size[1] * 0.4], 15);
        const arms = [0.3, 0.5, 0.7, 0.82].slice(0, strong === 1 ? 4 : 2).map((place) => {
          const from = down[Math.floor(down.length * place)];
          return jagged(from, [from[0] + between(28, 84) * (Math.random() < 0.5 ? -1 : 1), from[1] + between(30, 78)], 8);
        });
        effect(ms, (part) => {
          const [wide, faint] = part > 0.55 ? [0.6, 0.55] : [1, 1];
          way(down, Math.round(15 * strong * wide), tones[2], 0.28 * faint);
          for (const arm of arms) way(arm, Math.max(1, Math.round(6 * strong * wide)), tones[2], 0.35 * faint);
          way(down, Math.max(2, Math.round(8 * strong * wide)), tones[1], faint);
          for (const arm of arms) way(arm, Math.max(1, Math.round(3 * strong * wide)), tones[1], faint);
          way(down, Math.max(1, Math.round(4 * strong * wide)), tones[0]);
          for (const arm of arms) way(arm, 1, tones[0], faint);
        });
        flash(tones[2], strong * 0.5, ms);
        if (strong === 1) spray(x, ground - 6, { count: 26, colors: tones, spread: 1.3, speed: [80, 220], pull: 420 });
        await pass(rest);
      }
    },
    async breath(actor, foe, tones) {
      const flight = 330;
      const blobs = [];
      let sent = 0;
      effect(1050, (part, passed) => {
        while (sent < passed / 7 && passed < 620) {
          const [toX, toY] = middleOf(foe);
          blobs.push({ from: mouthOf(actor), to: [toX + actor.dir * between(-34, 10), toY + between(-22, 30)], born: sent * 7, size: between(4, 8.5), arc: between(-4, 24), sway: between(-1, 1) });
          sent += 1;
        }
        const shown = blobs.map((blob) => ({ ...blob, p: (passed - blob.born) / flight })).filter((blob) => blob.p < 1);
        // All of their rims first, then the hearts, so they flow into one stream.
        for (const [more, color] of [[2, tones[3]], [0, tones[2]], [-2.5, tones[1]], [-5, tones[0]]]) {
          for (const { from, to, p, size, arc, sway } of shown) {
            const wide = (size + more) * (0.55 + p * 0.95);
            if (wide >= 1) disc(ink, from[0] + (to[0] - from[0]) * p, from[1] + (to[1] - from[1]) * p - Math.sin(p * Math.PI) * arc + Math.sin(passed / 60 + p * 9) * 3 * sway, wide, color);
          }
        }
      });
      await pass(flight + 40);
      pass(560, () => Math.random() < 0.75 && spray(...middleOf(foe), { count: 3, colors: tones, spread: 2.2, speed: [50, 190], sizes: [2, 4] }));
    },
    // Crystals off its back, one after another.
    async volley(actor, foe, tones) {
      const [x, y] = middleOf(actor);
      thrown(9, 330, 45, (index) => ({ from: [x + between(-46, 26), y - actor.size[1] * 0.3], to: aim(foe), arc: between(26, 62) }), (at, p) => {
        const [tail, tip] = [at(Math.max(0, p - 0.1)), at(p)];
        for (const [size, color] of [[11, tones[3]], [9, tones[2]], [6, tones[1]], [2, tones[0]]]) {
          for (let step = 0; step <= 14; step++) {
            const u = step / 14;
            square(ink, tail[0] + (tip[0] - tail[0]) * u, tail[1] + (tip[1] - tail[1]) * u, Math.max(1, Math.round(size * Math.sin(Math.PI * (0.12 + u * 0.8)))), color);
          }
        }
      });
      await pass(340);
    },
    // Boulders in a high arc.
    async boulders(actor, foe, tones) {
      const [x, y] = middleOf(actor);
      thrown(4, 480, 90, () => ({ from: [x + actor.dir * 20, y - 30], to: aim(foe), arc: between(80, 128), wide: between(12, 18) }), (at, p, { wide }) => {
        // A lump of three stones grown together, turning over as it flies.
        const [cx, cy] = at(p);
        const lumps = [0, 1, 2].map((lump) => [cx + Math.cos(p * 7 + lump * 2.1) * wide * 0.42, cy + Math.sin(p * 7 + lump * 2.1) * wide * 0.42, wide * (0.72 - lump * 0.08)]);
        for (const [x0, y0, size] of lumps) disc(ink, x0, y0, size + 2, tones[3]);
        for (const [x0, y0, size] of lumps) disc(ink, x0, y0, size, tones[2]);
        for (const [x0, y0, size] of lumps) disc(ink, x0 - size * 0.25, y0 - size * 0.35, size * 0.45, tones[1]);
        square(ink, lumps[0][0], lumps[0][1], 3, tones[0]);
      });
      await pass(490);
      dust(foe, 12);
    },
    // Stars falling out of the sky.
    async stars(actor, foe, tones) {
      thrown(8, 380, 70, () => {
        const to = aim(foe);
        return { from: [to[0] - actor.dir * between(120, 200), -20], to, arc: 0, wide: between(4, 8) };
      }, (at, p, { wide }) => {
        const [cx, cy] = at(p);
        for (const [far, share, color] of [[0.42, 0.8, tones[3]], [0.3, 1, tones[2]], [0.14, 1.1, tones[1]]]) {
          const [tx, ty] = at(Math.max(0, p - far));
          for (let step = 0; step <= 26; step++) disc(ink, tx + ((cx - tx) * step) / 26, ty + ((cy - ty) * step) / 26, wide * share * (step / 26), color);
        }
        disc(ink, cx, cy, wide, tones[1]);
        disc(ink, cx, cy, wide * 0.6, tones[0]);
      });
      await pass(400);
    },
    // A wave as high as a tower, over the whole ground.
    async wave(actor, foe, tones) {
      const [from, to] = [actor.x + actor.dir * 40, foe.x + actor.dir * 70];
      effect(820, (part, passed) => {
        const front = from + (to - from) * Math.min(1, part * 1.15);
        const high = 96 * Math.min(1, part * 4) * (part > 0.8 ? (1 - part) / 0.2 : 1);
        for (let back = 0; back < 128; back++) {
          const u = back / 128;
          const x = Math.round(front - actor.dir * back);
          const crest = Math.round(high * (u < 0.12 ? easeOut(u / 0.12) : (1 - (u - 0.12) / 0.88) ** 1.25) + Math.sin(x * 0.45 + passed / 45) * 2);
          if (crest < 2) continue;
          const foot = ground + 5;
          for (const [share, color] of [[1, tones[0]], [0.93, tones[1]], [0.8, tones[2]], [0.34, tones[3]]]) {
            const tall = Math.round(crest * share);
            ink.fillStyle = color;
            ink.fillRect(x, foot - tall, 1, tall);
          }
        }
        if (part < 0.8) spray(front, ground - high * 0.85, { count: 2, colors: [tones[0], tones[1]], angle: -Math.PI / 2 + actor.dir * 0.7, spread: 0.7, speed: [40, 150], sizes: [1, 3] });
      });
      await pass(520);
    },
    // Ice bursting out of the ground, nearer and nearer.
    async frost(actor, foe, tones) {
      const start = actor.x + actor.dir * actor.size[0] * 0.45;
      const steps = Math.max(4, Math.round(Math.abs(foe.x - start) / 17));
      const spike = (x, high, wide, lean, late, stays) =>
        effect(late + stays, (part, passed) => {
          const age = passed - late;
          if (age < 0) return;
          const tall = Math.round(high * (age < 90 ? easeOut(age / 90) : age > stays - 160 ? (stays - age) / 160 : 1));
          for (let row = 0; row < tall; row++) {
            const half = Math.max(1, Math.round(wide * (1 - row / tall)));
            const cx = Math.round(x + (lean * row) / high);
            ink.fillStyle = tones[3];
            ink.fillRect(cx - half - 1, ground + 3 - row, 2 * half + 2, 1);
            ink.fillStyle = tones[2];
            ink.fillRect(cx - half, ground + 3 - row, 2 * half, 1);
            ink.fillStyle = tones[1];
            ink.fillRect(cx - half, ground + 3 - row, half, 1);
            ink.fillStyle = tones[0];
            ink.fillRect(cx - half, ground + 3 - row, 1, 1);
          }
        });
      for (let step = 0; step < steps; step++) {
        const x = start + ((foe.x - start) * step) / steps;
        spike(x, 16 + (step / steps) * 22 + between(-3, 6), 5 + (step / steps) * 3, between(-5, 9) * actor.dir, step * 24, 620);
        pass(Math.max(1, step * 24)).then(() => spray(x, ground, { count: 3, colors: tones, spread: 0.9, speed: [40, 130] }));
      }
      for (let one = 0; one < 7; one++) spike(foe.x + (one - 3) * foe.size[0] * 0.13, between(34, 62), between(7, 10), (one - 3) * 5, steps * 24 + Math.abs(one - 3) * 22, 1250);
      await pass(steps * 24 + 60);
    },
    // Ribbons that fly out and wind round the other.
    async wrap(actor, foe, tones) {
      const [toX, toY] = middleOf(foe);
      // A woven band: its dark hem, the red of it, and the white pattern down the middle.
      const band = (points) => {
        for (const [x, y] of points) square(ink, x, y, 10, tones[3]);
        for (const [x, y] of points) square(ink, x, y, 8, tones[2]);
        points.forEach(([x, y], index) => index % 9 < 4 && square(ink, x, y, 4, index % 18 < 9 ? tones[0] : tones[1]));
      };
      effect(300, (part, passed) => {
        const from = mouthOf(actor);
        band(
          Array.from({ length: Math.round(90 * Math.min(1, part * 1.6)) }, (_, step) => {
            const p = step / 90;
            return [from[0] + (toX - from[0]) * p, from[1] + (toY - from[1]) * p + Math.sin(p * 11 - passed / 60) * 14 * (1 - p * 0.6)];
          }),
        );
      });
      await pass(260);
      for (const under of [true, false]) {
        effect(
          1150,
          (part, passed) => {
            const tight = 1 - 0.28 * easeOut(Math.min(1, part * 2));
            const points = [];
            for (let step = 0; step < 330 * Math.min(1, part * 3); step++) {
              const p = step / 330;
              const turned = p * Math.PI * 7 + passed / 260;
              if (Math.sin(turned) > 0 !== under) points.push([foe.x + foe.push + Math.cos(turned) * foe.size[0] * 0.56 * tight, ground - 8 - p * foe.size[1] * 0.78 + Math.sin(turned) * 9]);
            }
            band(points);
          },
          under,
        );
      }
      await pass(260);
    },
    // A charge with the ground on fire behind it.
    async charge(actor, foe, tones) {
      const near = foe.x - actor.dir * (foe.size[0] * 0.38 + actor.size[0] * 0.56);
      const from = actor.x;
      dust(actor, 14);
      let burnt = 0;
      const run = pass(330, (part) => {
        actor.lift = Math.abs(Math.sin(part * Math.PI * 2)) * 7;
        while (burnt < part * 12) {
          const x = from + ((near - from) * burnt) / 12;
          const high = between(20, 40);
          effect(980 - burnt * 24, (age, passed) => {
            const tall = high * (age > 0.7 ? (1 - age) / 0.3 : Math.min(1, age * 8));
            flame(x, tall, passed, tones);
          });
          burnt += 1;
        }
      });
      await slide(actor, near, 330, easeIn);
      await run;
      pass(260).then(async () => {
        const back = slide(actor, actor.home, 340, easeOut);
        await pass(340, (part) => (actor.lift = Math.sin(part * Math.PI) * 26));
        await back;
      });
    },
    // It shuts itself in, and the blow of it goes out along the ground.
    async dome(actor, foe, tones) {
      actor.shield = tones;
      flash(tones[2], 0.3);
      shake(5);
      const [from, to] = [actor.x + actor.dir * actor.size[0] * 0.5, foe.x];
      effect(330, (part) => {
        const front = from + (to - from) * part;
        for (let ring = 0; ring < 4; ring++) {
          const x = front - actor.dir * ring * 13;
          const high = (34 - ring * 7) * Math.min(1, part * 5);
          for (let row = 0; row < high; row++) square(ink, x + actor.dir * (Math.sqrt(1 - (row / high) ** 2) * 12 - 12), ground + 2 - row, 3, tones[Math.min(3, ring)]);
        }
        dust(foe, 1);
      });
      await pass(330);
    },
    // Petals and light rising round it.
    async bloom(actor, foe, tones) {
      const [x] = middleOf(actor);
      const wide = actor.size[0] * 0.46;
      effect(
        900,
        (part) => {
          ink.globalCompositeOperation = 'lighter';
          ink.globalAlpha = 0.09 * Math.sin(part * Math.PI);
          ink.fillStyle = tones[2];
          for (let ring = 0; ring < 4; ring++) ink.fillRect(Math.round(x - wide + ring * 9), 0, Math.round(2 * (wide - ring * 9)), ground + 4 - ring);
          ink.globalAlpha = 1;
          ink.globalCompositeOperation = 'source-over';
        },
        true,
      );
      for (const under of [true, false]) {
        effect(
          1000,
          (part, passed) => {
            for (let petal = 0; petal < 26; petal++) {
              const p = part * 1.25 - (petal % 13) * 0.02;
              if (p <= 0 || p >= 1) continue;
              const turned = petal * 2.4 + passed / 190;
              if (Math.sin(turned) > 0 === under) continue;
              disc(ink, x + Math.cos(turned) * wide * (1.05 - p * 0.35), ground - p * actor.size[1] * 1.15 + Math.sin(turned) * 8, 2.4 * (1 - p * 0.5), tones[petal % 3]);
            }
          },
          under,
        );
      }
      await pass(420);
    },
  };

  /**
   * One turn: { side, act, amount, text }, `shown` called as it lands. In the Nocna straż
   * also how many of the crowd it leaves `standing`, `quick`: without a breath after it, and
   * `close`: whether the camera comes near for its own move.
   */
  async function turn({ side, act, amount, text, standing, final = false, quick = false, close = true }, shown) {
    const [actor, foe] = [actors[side], actors[1 - side]];
    const { fx, tones } = actor.move;
    foe.stunned = false;
    if (act === 'hit') {
      // A leap over the ground, its blow already swinging as it comes down.
      const near = foe.x - actor.dir * (foe.size[0] * 0.38 + actor.size[0] * 0.62);
      const landing = (ACTS.attack / FRAMES) * LANDS;
      cheer[side] = 1;
      dust(actor, 12);
      play(actor, 'attack');
      const leap = pass(landing + 20, (part) => (actor.lift = Math.sin(part * Math.PI) * 30));
      await slide(actor, near, landing + 20, easeIn);
      await leap;
      dust(actor, 8);
      shown();
      struck(foe, HIT, { amount, text, standing });
      if (final) return slowly();
      await pass(ACTS.attack * (quick ? 0.4 : 0.55));
      dust(actor, 6);
      const back = slide(actor, actor.home, 330, easeOut);
      await pass(330, (part) => (actor.lift = Math.sin(part * Math.PI) * 26));
      await back;
      dust(actor, 6);
      return quick ? null : pass(260);
    }
    // Its own move: the evening darkens, the camera comes close, and off it goes.
    cheer[side] = 1;
    pass(260, (part) => (dark = 0.5 * part));
    if (close) [camera.x, camera.y, camera.zoom] = [actor.x + actor.dir * 20, ground - actor.size[1] + 19, 2];
    play(actor, 'special');
    spray(...middleOf(actor), { count: 16, colors: tones, speed: [20, 90], pull: -60, life: [400, 800] });
    await pass(460);
    [camera.x, camera.zoom] = [middle, 1];
    const send = SENT[fx];
    if (send) await send(actor, foe, tones);
    shown();
    if (act === 'heal') {
      number(actor, text, '#b8f08a', true);
      spray(...middleOf(actor), { count: 40, colors: HEAL, speed: [10, 60], pull: -70, life: [500, 1100] });
    } else {
      struck(foe, tones, { strong: true, amount, text, standing });
      if (act === 'burn') foe.burning = tones;
      if (act === 'stun') foe.stunned = tones;
      if (act === 'shield') actor.shield = tones;
    }
    pass(420, (part) => (dark = 0.5 * (1 - part)));
    return final ? slowly() : pass(quick ? 520 : 1050);
  }

  // After the blow that decides, the moment runs at a third of its pace.
  async function slowly() {
    pace = 0.35;
    await pass(260);
    pace = 1;
  }

  // The burn of the turn before, as the beast begins its own.
  function smoulder(side, text) {
    const actor = actors[side];
    if (!actor.burning) return;
    number(actor, text, '#ffb35c');
    actor.white = 0.5;
    pass(160, (part) => (actor.white = 0.5 * (1 - part)));
    actor.burning = false;
  }

  async function finish(won) {
    const [winner, loser] = won ? actors : [actors[1], actors[0]];
    for (const actor of actors) [actor.burning, actor.stunned, actor.shield] = [false, false, false];
    play(loser, 'fall');
    await pass(ACTS.fall * 0.62);
    shake(9);
    dust(loser, 34);
    await pass(620);
    cheer[winner.index] = 6;
    [camera.x, camera.y, camera.zoom] = [winner.x + winner.dir * 16, ground - winner.size[1] * 0.5, 2];
    play(winner, 'special');
    spray(...middleOf(winner), { count: 26, colors: winner.move.tones, speed: [30, 120], pull: -40, life: [600, 1200] });
    await pass(ACTS.special);
    [camera.x, camera.zoom] = [middle, 1];
    const { from, to } = place.stands[winner.index];
    pass(1600, () => {
      spray(between(from, to), 214, { count: 3, colors: PETALS, angle: -Math.PI / 2 + winner.dir * 0.35, spread: 0.5, speed: [90, 230], pull: 150, life: [1500, 2400], sizes: [2, 4] });
    });
    await pass(500);
  }

  // Everything as it stands at the end, without a move.
  function still(won) {
    const loser = actors[won ? 1 : 0];
    waits.length = 0;
    [bits.length, effects.length, numbers.length] = [0, 0, 0];
    [dark, glare] = [0, null];
    Object.assign(camera, { x: middle, zoom: 1, shake: 0 });
    [held, pace] = [0, 1];
    for (const actor of actors) Object.assign(actor, { x: actor.home, dir: actor.index ? -1 : 1, push: 0, lift: 0, white: 0, act: 'idle', burning: false, stunned: false, shield: false });
    if (crowd) {
      crowd.clear();
      dawn = 1;
      return;
    }
    loser.act = 'fall';
    loser.since = now - ACTS.fall;
  }

  // ---- The night ----

  // Out of the forest into sight, and what the wave does back: its creatures jump at the
  // Opiekun, who staggers under the last of them.
  const crowd = sides[1].crowd ? keeperCrowd({ ink, ground, clock: () => now, pass, spray, whitened, home: () => actors[1].home, edge: () => camera.x + seen / 2 }) : null;
  async function bite({ text, last: beaten = false }, shown) {
    const [guard] = actors;
    await crowd.bite();
    shown();
    if (beaten) return struck(guard, HIT, { strong: true, amount: 1, text });
    const [x, y] = [guard.x + guard.size[0] * 0.34, ground - guard.size[1] * 0.3];
    spray(x, y, { count: 12, colors: HIT, speed: [50, 160] });
    number(guard, text, '#ffb0a0');
    guard.shield = false;
    pass(150, (part) => (guard.white = 0.6 * (1 - part)));
    return pass(230, (part) => (guard.push = -8 * Math.sin(part * Math.PI)));
  }
  const swift = (value) => {
    pace = value;
  };

  // It goes home through the gate, and out of sight.
  async function leave(ms = 900) {
    const [guard] = actors;
    [guard.burning, guard.stunned, guard.shield] = [false, false, false];
    guard.dir = -1;
    dust(guard, 14);
    const away = slide(guard, camera.x - seen / 2 - guard.size[0], ms, easeIn);
    await pass(ms, (part) => (guard.lift = Math.abs(Math.sin(part * Math.PI * 3)) * 9));
    await away;
  }

  // Another one in its place, out of the gate: `side` as the stage's own first.
  const others = new Map();
  function bring(side) {
    if (!others.has(side)) {
      const other = { ...side, plan: KEEPER_MOVES[side.art] ?? {}, sheets: {} };
      others.set(side, sheets(other).then(() => other));
    }
    return others.get(side);
  }
  async function relieve(side) {
    const [guard] = actors;
    Object.assign(guard, await bring(side), { dir: 1, act: 'idle', since: now, push: 0, lift: 0, white: 0 });
    guard.x = camera.x - seen / 2 - guard.size[0] / 2;
    dust(guard, 10);
    const here = slide(guard, guard.home, 620, easeOut);
    await pass(620, (part) => (guard.lift = Math.abs(Math.sin(part * Math.PI * 2)) * 12));
    await here;
    dust(guard, 8);
  }

  // The day breaks, and what is left of the last wave runs back into the forest.
  async function daybreak() {
    pace = 1;
    crowd.flee();
    await pass(1500, (part) => (dawn = part));
    await pass(300);
  }

  const ready = Promise.all([pictureFrom(`art/keeper/${place.art}.png`).then((picture) => (board = picture)), ...actors.map(sheets)]).then(() => {
    font = getComputedStyle(document.documentElement).getPropertyValue('--font-world') || font;
    fit();
  });

  return {
    canvas,
    ready,
    fit,
    turn,
    smoulder,
    finish,
    still,
    wave: (pictures) => crowd.come(pictures),
    bite,
    swift,
    leave,
    bring,
    relieve,
    daybreak,
    paint: () => paint(0),
    start: () => (frame = requestAnimationFrame(tick)),
    stop: () => {
      gone = true;
      cancelAnimationFrame(frame);
    },
  };
}

/** The board of the Nocna straż: the guild's Opiekun before the gate (keeperStage). */
export const keeperNight = (guard) => keeperStage([guard, { crowd: true, size: WAVE }], FIELD);
