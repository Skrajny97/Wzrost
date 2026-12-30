// The board of the Sunday's fight of two Opiekunowie (guild-keeper-fight.js; the author,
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
import { KEEPER_MOVES } from './keeper-moves.js';
import { pictureFrom, sized } from './pixel-scene.js';

const BOARD = { width: 688, height: 384, ground: 332 };
// So many of the board's pixels are in sight at the least, and so many of its height.
const LEAST = 400;
const FRAMES = 9;
const ACTS = { attack: 620, special: 980, hurt: 520, fall: 960 };
// The frame at which a blow lands and at which a beast's own move leaves it.
const LANDS = 4;
// The torches on the stands: their place, and how large each is.
const TORCHES = [[18, 189, 1], [156, 192, 1], [269, 190, 0], [277, 215, 1], [37, 222, 2], [154, 216, 2], [430, 216, 0], [489, 191, 0], [497, 195, 1], [588, 223, 2], [666, 224, 2], [673, 195, 1]];
// The people on both stands: from this column to that one, the rows at the two ends.
const CROWD = [
  { from: 2, to: 264, top: [198, 206], tall: [32, 14] },
  { from: 440, to: 686, top: [208, 198], tall: [14, 32] },
];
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
 * The stage of the fight of `sides`, the guild's own first: { art, size, round, move:
 * { fx, tones } }. `turn(turn, shown)` plays one, calling `shown` at the moment its blow
 * lands, and resolves once both stand ready again; `finish(won)` plays the end.
 */
export function keeperStage(sides) {
  const canvas = h('canvas', { class: 'keeper-ring-canvas', 'aria-hidden': 'true' });
  const world = Object.assign(document.createElement('canvas'), { width: BOARD.width, height: BOARD.height });
  const ink = world.getContext('2d');
  const cut = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
  const cutInk = cut.getContext('2d');
  const camera = { x: BOARD.width / 2, y: BOARD.height / 2, zoom: 1, shake: 0 };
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

  const actors = sides.map((side, index) => ({
    ...side,
    index,
    dir: index ? -1 : 1,
    home: BOARD.width / 2,
    x: BOARD.width / 2,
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
      const home = Math.round(BOARD.width / 2 - actor.dir * apart);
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

  const middleOf = (actor) => [actor.x + actor.push, BOARD.ground - actor.lift - actor.size[1] * 0.48];
  const mouthOf = (actor) => {
    const [x, y] = actor.plan.mouth ?? [actor.size[0] * 0.42, actor.size[1] * 0.62];
    return [actor.x + actor.push + actor.dir * x, BOARD.ground - actor.lift - y];
  };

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
    if (actor.round) return [actor.sheets.idle, Math.floor(now / 150) % (FRAMES - 1)];
    const step = Math.floor(now / 167) % (2 * FRAMES - 2);
    return [actor.sheets.idle, step < FRAMES ? step : 2 * FRAMES - 2 - step];
  }

  function paintBeast(actor) {
    const [{ picture, width, height, x, y }, cell] = cellOf(actor);
    const [left, foot] = [Math.round(actor.x + actor.push), BOARD.ground - Math.round(actor.lift)];
    const place = [cell * width, 0, width, height, -x, -y, width, height];
    ink.save();
    ink.translate(left, foot);
    if (actor.dir < 0) ink.scale(-1, 1);
    if (actor.act === 'fall' && !actor.sheets.fall) ink.globalAlpha = 0.45;
    ink.drawImage(picture, ...place);
    if (actor.white > 0) {
      sized(cut, width, height);
      cutInk.globalCompositeOperation = 'source-over';
      cutInk.clearRect(0, 0, width, height);
      cutInk.drawImage(picture, ...place.slice(0, 4), 0, 0, width, height);
      cutInk.globalCompositeOperation = 'source-in';
      cutInk.fillStyle = '#fff';
      cutInk.fillRect(0, 0, width, height);
      ink.globalAlpha = clamp(actor.white, 0, 1);
      ink.drawImage(cut, 0, 0, width, height, -x, -y, width, height);
    }
    ink.restore();
  }

  function paintShadow(actor) {
    const wide = Math.round(actor.size[0] * 0.44 * (1 - clamp(actor.lift / 160, 0, 0.5)));
    ink.fillStyle = 'rgba(12, 8, 6, 0.42)';
    for (let row = -7; row <= 7; row++) {
      const half = Math.round(wide * Math.sqrt(1 - (row / 8) ** 2));
      ink.fillRect(Math.round(actor.x + actor.push) - half, BOARD.ground - 2 + row, 2 * half, 1);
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
  const dust = (actor, count = 10) => spray(actor.x + actor.push - actor.dir * actor.size[0] * 0.2, BOARD.ground, { count, colors: DUST, spread: 1.1, speed: [12, 56], pull: -14, life: [300, 720], sizes: [2, 5] });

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
      if (bit.y > BOARD.ground + 8 && bit.vy > 0) [bit.vy, bit.vx] = [-bit.vy * 0.3, bit.vx * 0.5];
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
        for (let step = 0; step < 72; step++) square(ink, x + Math.cos((step / 36) * Math.PI) * wide, BOARD.ground + Math.sin((step / 36) * Math.PI) * high * 0.5, 2, colors[1]);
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
    CROWD.forEach(({ from, to, top, tall: rows }, index) => {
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
    for (const [x, y, large] of TORCHES) {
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
        for (let step = 0; step <= 40; step++) {
          const way = Math.PI + (step / 40) * Math.PI;
          const shine = Math.sin(now / 160 - step * 0.45);
          square(ink, x + Math.cos(way) * reach, BOARD.ground + Math.sin(way) * reach * 1.05, shine > 0.7 ? 4 : 3, actor.shield[shine > 0.7 ? 0 : 1]);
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
    [...actors].sort((one, other) => Number(one.act !== 'idle' && one.act !== 'hurt') - Number(other.act !== 'idle' && other.act !== 'hurt')).forEach(paintBeast);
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

  // The blow lands: the beast blinks white and is thrown back.
  function struck(actor, colors, { strong = false, amount, text }) {
    const [x, y] = middleOf(actor);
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
        const down = jagged([x + between(-70, 70), -4], [x + between(-8, 8), BOARD.ground - foe.size[1] * 0.4], 15);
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
        if (strong === 1) spray(x, BOARD.ground - 6, { count: 26, colors: tones, spread: 1.3, speed: [80, 220], pull: 420 });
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
  };

  /**
   * One turn: { side, act, amount, text }, `shown` called as it lands.
   */
  async function turn({ side, act, amount, text, final = false }, shown) {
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
      struck(foe, HIT, { amount, text });
      if (final) return slowly();
      await pass(ACTS.attack * 0.55);
      dust(actor, 6);
      const back = slide(actor, actor.home, 330, easeOut);
      await pass(330, (part) => (actor.lift = Math.sin(part * Math.PI) * 26));
      await back;
      dust(actor, 6);
      return pass(260);
    }
    // Its own move: the evening darkens, the camera comes close, and off it goes.
    cheer[side] = 1;
    pass(260, (part) => (dark = 0.5 * part));
    [camera.x, camera.y, camera.zoom] = [actor.x + actor.dir * 20, BOARD.ground - actor.size[1] * 0.5, 2];
    play(actor, 'special');
    spray(...middleOf(actor), { count: 16, colors: tones, speed: [20, 90], pull: -60, life: [400, 800] });
    await pass(460);
    [camera.x, camera.zoom] = [BOARD.width / 2, 1];
    const send = SENT[fx];
    if (send) await send(actor, foe, tones);
    shown();
    if (act === 'heal') {
      number(actor, text, '#b8f08a', true);
      spray(...middleOf(actor), { count: 40, colors: HEAL, speed: [10, 60], pull: -70, life: [500, 1100] });
    } else {
      struck(foe, tones, { strong: true, amount, text });
      if (act === 'burn') foe.burning = tones;
      if (act === 'stun') foe.stunned = tones;
      if (act === 'shield') actor.shield = tones;
    }
    pass(420, (part) => (dark = 0.5 * (1 - part)));
    return final ? slowly() : pass(1050);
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
    [camera.x, camera.y, camera.zoom] = [winner.x + winner.dir * 16, BOARD.ground - winner.size[1] * 0.5, 2];
    play(winner, 'special');
    spray(...middleOf(winner), { count: 26, colors: winner.move.tones, speed: [30, 120], pull: -40, life: [600, 1200] });
    await pass(ACTS.special);
    [camera.x, camera.zoom] = [BOARD.width / 2, 1];
    const { from, to } = CROWD[winner.index];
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
    Object.assign(camera, { x: BOARD.width / 2, zoom: 1, shake: 0 });
    [held, pace] = [0, 1];
    for (const actor of actors) Object.assign(actor, { x: actor.home, push: 0, lift: 0, white: 0, act: 'idle', burning: false, stunned: false, shield: false });
    loser.act = 'fall';
    loser.since = now - ACTS.fall;
  }

  const ready = Promise.all([pictureFrom('art/keeper/ring.png').then((picture) => (board = picture)), ...actors.map(sheets)]).then(() => {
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
    paint: () => paint(0),
    start: () => (frame = requestAnimationFrame(tick)),
    stop: () => {
      gone = true;
      cancelAnimationFrame(frame);
    },
  };
}
