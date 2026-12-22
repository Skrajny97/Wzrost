// Fireworks drawn on one small canvas (Niebo życzeń, newyear.js): pixels as
// chunky as the picture under them, a rocket climbing to its place and one
// of four bursts there, each a wish's own: a golden willow whose sparks
// hang and fall (willow), a full crimson ball (peony), a ring with a star in
// it (ring) and a snowflake (snow); and the new year written in sparks.
//
// Cheap on purpose (players write of stutter, most of all on iPhones; #556):
// a canvas has few pixels (160 × 160 in the window, fewer over the boards)
// and a layer of its own (styles.css), so a picture of it is a picture of
// it alone and the rest of the screen stays as drawn; at most LIMIT sparks
// live at once, without filters or shadows; a timer draws PICTURES of them a
// second, as the snow's does (snowfall.js), rather than waking the page at
// each of the screen's frames; and nothing runs while the sky is empty or
// the game hidden.

const LIMIT = 760;
const TAU = Math.PI * 2;
// Pictures a second: a spark, as big as a pixel of the art, seldom passes
// more than one of them between two.
const PICTURES = 30;
// The longest step of a picture, in seconds, so nothing jumps after a pause.
const LONGEST_STEP = 0.08;
const GRAVITY = 16;
// How long a burst lights the snow, in seconds.
const FLASH = 0.6;
// How long the patch of night under one over a board lasts.
const NIGHT = 2.4;

// Each burst's sparks: how many, how fast (pixels a second), how long they
// live (seconds), how quickly the air stops them and how heavy they are.
const BURSTS = {
  willow: { count: 120, speed: [12, 54], life: [2, 3.2], drag: 1.7, weight: 0.85, tail: true },
  peony: { count: 118, speed: [12, 58], life: [1.1, 1.9], drag: 2, weight: 0.45 },
  ring: { count: 84, speed: [50, 54], life: [1.2, 1.8], drag: 1.9, weight: 0.35 },
  snow: { count: 108, speed: [8, 56], life: [1.3, 2.1], drag: 2, weight: 0.3 },
};

// The digits of a year, 5 × 7.
const DIGITS = {
  0: ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  3: ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  6: ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  9: ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
};

const between = ([low, high]) => low + Math.random() * (high - low);
const channels = (hex) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
const mix = (a, b, share) => a.map((one, at) => Math.round(one + (b[at] - one) * share));
const css = ([r, g, b]) => `rgb(${r}, ${g}, ${b})`;
// A burst's colours as its sparks cool: white, light, its own, dark.
const coolingOf = (color) => {
  const own = channels(color);
  return [css([255, 252, 238]), css(mix(own, [255, 255, 255], 0.45)), color, css(mix(own, [16, 18, 40], 0.5))];
};
const coolings = new Map();
const cooling = (color) => coolings.get(color) ?? coolings.set(color, coolingOf(color)).get(color);

// A burst's glow in the sky, `side` pixels wide, drawn once for each colour.
const GLOW = 72;
const glows = new Map();
function glowOf(color, side = GLOW, strength = 0.55) {
  const key = `${color}:${side}`;
  if (glows.has(key)) return glows.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = side;
  canvas.height = side;
  const context = canvas.getContext('2d');
  const light = context.createRadialGradient(side / 2, side / 2, 0, side / 2, side / 2, side / 2);
  const [r, g, b] = channels(color);
  light.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${strength})`);
  light.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${strength * (side === GLOW ? 0.33 : 0.8)})`);
  light.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  context.fillStyle = light;
  context.fillRect(0, 0, side, side);
  glows.set(key, canvas);
  return canvas;
}

// The sparks of a burst from its middle: their directions and speeds.
function sparksOf(kind) {
  const { count, speed } = BURSTS[kind];
  if (kind === 'ring') {
    const tilt = Math.random() * TAU;
    const ring = Array.from({ length: count - 30 }, (_, at) => [(at / (count - 30)) * TAU, between(speed)]);
    // The star within: six sparks on each of its five arms.
    const star = Array.from({ length: 30 }, (_, at) => [tilt + (Math.floor(at / 6) / 5) * TAU, 4 + (at % 6) * 5]);
    return [...ring, ...star];
  }
  if (kind === 'snow') {
    // Six arms, each with its two side branches, as a flake.
    const tilt = Math.PI / 6;
    return Array.from({ length: count }, (_, at) => {
      const arm = tilt + ((at % 6) / 6) * TAU;
      const row = Math.floor(at / 6);
      const step = row / (count / 6 - 1);
      const side = row % 3 === 0 || step < 0.4 ? 0 : (row % 3 === 1 ? 1 : -1) * 0.24;
      return [arm + side, speed[0] + step * (speed[1] - speed[0])];
    });
  }
  // A ball: most of its sparks on the shell, the rest within.
  return Array.from({ length: count }, (_, at) => [(at / count) * TAU * 7 + Math.random() * 0.3, speed[0] + (at % 3 ? 0.78 + Math.random() * 0.22 : Math.random() * 0.7) * (speed[1] - speed[0])]);
}

// A sky on `canvas` of `size` pixels a side, over a picture whose roofs
// begin at the row `ground`. `moving`: whether anything may move now (the
// game's switch of animations). `over`: the sky lies over a board seen from
// above, snowy and light, and is smaller than it: a burst brings a patch of
// night with it to shine on, its sparks are bigger, and its light does not
// fill the canvas, whose edge would show.
export function createSky(canvas, { size = 160, ground = 100, moving = () => true, over = false } = {}) {
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  let sparks = [];
  let rockets = [];
  let flash = null;
  let night = null;
  let timer = 0;
  let last = 0;

  const add = (spark) => {
    if (sparks.length < LIMIT) sparks.push(spark);
  };

  function burst({ x, y, kind, color, power = 1, grand = false }) {
    const { life, drag, weight, tail = false } = BURSTS[kind];
    const colors = cooling(color);
    for (const [angle, speed] of sparksOf(kind)) {
      add({ x, y, vx: Math.cos(angle) * speed * power, vy: Math.sin(angle) * speed * power, age: 0, life: between(life), drag, weight, tail, colors, size: (Math.random() < 0.42 ? 2 : 1) + (over ? 1 : 0) });
    }
    // A grand one has a white heart that crackles after the rest.
    if (grand) {
      for (let at = 0; at < 46; at += 1) {
        const angle = Math.random() * TAU;
        const speed = (6 + Math.random() * 26) * power;
        add({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, age: 0, life: 1.5 + Math.random() * 1.3, drag: 2.2, weight: 0.2, crackle: true, colors: cooling('#fff1c4'), size: 1 });
      }
    }
    flash = { age: 0, color, x, y, glow: glowOf(color) };
    if (over) night = { age: 0, x, y };
  }

  function step(seconds) {
    rockets = rockets.filter((rocket) => {
      rocket.age += seconds;
      if (rocket.age < 0) return true;
      const share = Math.min(1, rocket.age / rocket.time);
      rocket.y = rocket.from + (rocket.to - rocket.from) * (1 - (1 - share) ** 2);
      rocket.px = rocket.x + Math.sin(rocket.age * 14) * 0.7 * (1 - share);
      if (share < 1) return true;
      burst({ x: rocket.x, y: rocket.to, kind: rocket.kind, color: rocket.color, power: rocket.power, grand: rocket.grand });
      rocket.done?.();
      return false;
    });
    sparks = sparks.filter((one) => {
      one.age += seconds;
      if (one.age >= one.life) return false;
      if (one.still && one.age < one.still) {
        // A spark of the year: to its place in the digit, then it hangs.
        const pull = Math.min(1, seconds * 7);
        one.x += (one.tx - one.x) * pull;
        one.y += (one.ty - one.y) * pull;
        return true;
      }
      const slow = Math.exp(-one.drag * seconds);
      one.vx *= slow;
      one.vy = one.vy * slow + GRAVITY * one.weight * seconds;
      one.x += one.vx * seconds;
      one.y += one.vy * seconds;
      return one.y < size;
    });
    if (flash && (flash.age += seconds) > FLASH) flash = null;
    if (night && (night.age += seconds) > NIGHT) night = null;
  }

  function paint() {
    context.globalAlpha = 1;
    context.clearRect(0, 0, size, size);
    if (night) {
      context.globalAlpha = Math.min(1, night.age * 6) * Math.min(1, (NIGHT - night.age) * 0.9);
      const patch = glowOf('#0a1230', size, 0.5);
      context.drawImage(patch, Math.round(night.x - size / 2), Math.round(night.y - size / 2));
      context.globalAlpha = 1;
    }
    // The burst's light on the snow under it and its glow in the sky.
    if (flash) {
      const left = 1 - flash.age / FLASH;
      if (!over) {
        context.globalAlpha = 0.2 * left;
        context.fillStyle = flash.color;
        context.fillRect(0, 0, size, size);
      }
      context.globalAlpha = left;
      context.drawImage(flash.glow, Math.round(flash.x - GLOW / 2), Math.round(flash.y - GLOW / 2));
      context.globalAlpha = 1;
    }
    for (const rocket of rockets) {
      if (rocket.age < 0) continue;
      const x = Math.round(rocket.px ?? rocket.x);
      const y = Math.round(rocket.y);
      context.fillStyle = '#fff3cf';
      context.fillRect(x, y, 1, 2);
      context.fillStyle = '#c98a3c';
      context.fillRect(x, y + 2, 1, 3);
      context.globalAlpha = 0.45;
      context.fillRect(x, y + 5, 1, 4);
      context.globalAlpha = 1;
    }
    for (const one of sparks) {
      const share = one.age / one.life;
      // The last third of its life a spark flickers out.
      if (share > 0.66 && Math.random() < (share - 0.66) * 1.6) continue;
      if (one.crackle && Math.random() < 0.45) continue;
      context.fillStyle = one.colors[share < 0.12 ? 0 : share < 0.36 ? 1 : share < 0.76 ? 2 : 3];
      const x = Math.round(one.x);
      const y = Math.round(one.y);
      if (one.still) context.fillRect(x, y, Math.random() < 0.06 ? 3 : one.size, one.size);
      else context.fillRect(x, y, share < 0.5 ? one.size : 1, share < 0.5 ? one.size : 1);
      if (one.tail) {
        // The golden hair it draws behind it.
        for (let back = 1; back <= 4; back += 1) {
          context.globalAlpha = (0.72 - back * 0.14) * (1 - share * 0.7);
          context.fillRect(Math.round(one.x - one.vx * 0.055 * back), Math.round(one.y - (one.vy - 5 * share) * 0.055 * back), 1, 1);
        }
        context.globalAlpha = 1;
      }
    }
  }

  const alive = () => sparks.length > 0 || rockets.length > 0 || flash !== null || night !== null;

  function tick() {
    timer = 0;
    if (!canvas.isConnected || document.hidden || !moving()) return clearAll();
    const now = performance.now();
    step(Math.min(LONGEST_STEP, (now - last) / 1000));
    last = now;
    paint();
    if (alive()) timer = setTimeout(tick, 1000 / PICTURES);
  }

  function wake() {
    if (timer || document.hidden || !moving()) return;
    last = performance.now();
    timer = setTimeout(tick, 1000 / PICTURES);
  }

  function clearAll() {
    clearTimeout(timer);
    timer = 0;
    sparks = [];
    rockets = [];
    flash = null;
    night = null;
    context.clearRect(0, 0, size, size);
  }

  return {
    // A rocket to (x, y), after `delay` seconds: `done` once it bursts;
    // `grand` for today's firework and the end of the show.
    // Without the animations the burst is told at once.
    launch({ x, y, kind, color, power = 1, grand = false, delay = 0, done }) {
      if (!moving()) return done?.();
      rockets.push({ x, px: x, from: ground, y: ground, to: y, kind, color, power, grand, age: -delay, time: 0.55 + (ground - y) / 200, done });
      wake();
    },
    // The year in golden sparks about (x, y), hanging for `hold` seconds.
    write(text, { x, y, color, hold = 4, cell = 4 }) {
      if (!moving()) return;
      const wide = text.length * 6 - 1;
      const left = x - (wide * cell) / 2;
      const top = y - (7 * cell) / 2;
      const colors = cooling(color);
      [...text].forEach((digit, place) =>
        DIGITS[digit].forEach((row, down) =>
          [...row].forEach((lit, across) => {
            if (lit !== '1') return;
            const still = hold + Math.random() * 0.7;
            const angle = Math.random() * TAU;
            const speed = 4 + Math.random() * 10;
            const start = left + (place * 6 + 2.5) * cell;
            add({ x: start, y, tx: left + (place * 6 + across) * cell, ty: top + down * cell, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, age: 0, still, life: still + 1.3, drag: 1.4, weight: 0.8, colors: [colors[0], colors[1], colors[1], colors[2]], size: cell - 1 });
          }),
        ),
      );
      wake();
    },
    busy: () => alive(),
    clear: clearAll,
  };
}

// A burst frozen as it opens, drawn once: a wish's picture on its tile.
export function burstPicture(kind, color, size = 26) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  canvas.className = 'newyear-burst';
  canvas.setAttribute('aria-hidden', 'true');
  const context = canvas.getContext('2d');
  const middle = (size - 1) / 2;
  const colors = cooling(color);
  const arms = kind === 'snow' ? 6 : 12;
  const reach = middle - 0.5;
  for (let arm = 0; arm < arms; arm += 1) {
    const angle = (arm / arms) * TAU + (kind === 'snow' ? Math.PI / 6 : 0);
    const long = kind === 'peony' || arm % 2 === 0 || kind === 'snow' ? reach : reach * 0.68;
    for (let at = kind === 'ring' ? reach * 0.62 : 2; at <= long; at += kind === 'peony' ? 2.4 : 1) {
      const share = at / reach;
      const drop = kind === 'willow' ? share * share * 5 : 0;
      context.fillStyle = colors[share < 0.35 ? 0 : share < 0.7 ? 1 : 2];
      context.fillRect(Math.round(middle + Math.cos(angle) * at), Math.round(middle + Math.sin(angle) * at * (kind === 'willow' ? 0.8 : 1) + drop - (kind === 'willow' ? 2 : 0)), 1, 1);
      if (kind === 'snow' && Math.abs(at - reach * 0.62) < 0.6) {
        for (const side of [-0.42, 0.42]) context.fillRect(Math.round(middle + Math.cos(angle + side) * (at + 1.5)), Math.round(middle + Math.sin(angle + side) * (at + 1.5)), 1, 1);
      }
    }
  }
  if (kind === 'ring') {
    context.fillStyle = colors[0];
    for (const [dx, dy] of [[0, 0], [0, -1], [0, 1], [-1, 0], [1, 0], [0, -2], [0, 2], [-2, 0], [2, 0]]) context.fillRect(Math.round(middle) + dx, Math.round(middle) + dy, 1, 1);
  }
  return canvas;
}
