// The opening of a chest of the Gildia (guild-chest-open.js): made for the
// Brama Wypraw's (guild-gate.js), the prize of a whole Gildia's day (the
// author, 22.12.2026: „Otwarcie skrzyni w Bramie Wypraw też powinno być
// ładnie zanimowane”), and then for the Próby's and the Skrzynia Sławy too
// („Te otwarcie skrzyni co w Bramie Wypraw to możesz też zrobić w innych
// miejscach w Gildii”). Once the server has said what the chest held, the
// sheet with it stands ready, unseen, and over it, on a layer of its own:
// the Brama darkens, the chest comes from its niche to where the sheet
// shows it, large, each of its pixels a whole number of the screen's; it
// trembles, light breaking through its seams, and springs open with a flash
// and rays; gold spurts out and falls, and the sheet rises round the chest;
// its gold is counted up, its goods fly out one after another, each into
// its place, and the item comes last and alone, hanging in a beam of its
// rarity's colour, the longer and the brighter the rarer it is. Then the
// layer goes and the sheet stands as it stood under it, the open chest in
// it (gate-chest-plan.js says when each part plays).
//
// The Nemezis's chest is bigger and darker, its light violet; an empty one
// is quieter; from the second in a row on all of it is short. A tap, Escape
// or the phone's "back" ends it at once, and so does the page out of sight.
// With "Oszczędne animacje" or none, on a page out of sight, or before the
// chest's pictures have come, the sheet simply stands with the open chest.
//
// It is made for phones: everything that moves is a picture moved by the
// browser itself (transform and opacity), set once at the start; the light
// is drawn once; the coins fly on one canvas of the chest's own pixels, a
// small one that the browser enlarges. Only the count of the gold writes
// into the page, and its place keeps its size.

import { GATE_CHESTS, gateArt } from './art.js';
import { createRun } from './cards-fx.js';
import { h, sparkColors } from './dom.js';
import { EASE_IN, EASE_OUT, after } from './fx-kit.js';
import { gameFxOn } from './game-fx.js';
import { LEGENDARY, chestScale, gateChestPlan } from './gate-chest-plan.js';
import { fullMotion } from './motion.js';
import { playSound } from './sound.js';

const GOLD = { light: '255, 214, 110', specks: ['#fffdf0', '#ffe08a', '#f2b93b'] };
const VIOLET = { light: '176, 104, 255', specks: ['#fdf0ff', '#d9a6ff', '#a45cff'] };
const px = (value) => `${Math.round(value * 1000) / 1000}px`;
// A place on the nearest whole pixel of the screen.
const snapped = (value) => {
  const ratio = window.devicePixelRatio || 1;
  return Math.round(value * ratio) / ratio;
};

// --- The chest's pictures ----------------------------------------------------

/** @typedef {keyof typeof GATE_CHESTS} ChestKind `day` the ordinary one, `week` the Nemezis's, `fame` the golden one */
const STATES = ['closed', 'crack', 'open'];
// The pictures drawn and ready, by their chest.
const ready = new Map();
const asked = new Set();

// The three pictures of a chest that waits, fetched ahead so that its
// opening starts with them on hand.
/** @param {ChestKind} [chest] */
export function preloadGateChest(chest = 'day') {
  const { id } = GATE_CHESTS[chest];
  if (asked.has(id) || !fullMotion()) return;
  asked.add(id);
  const images = STATES.map((state) => Object.assign(new Image(), { src: gateArt(`${id}-${state}`), alt: '', draggable: false, decoding: 'sync' }));
  Promise.all(images.map((image) => image.decode())).then(
    () => ready.set(id, Object.fromEntries(STATES.map((state, index) => [state, images[index]]))),
    () => asked.delete(id),
  );
}

// The open chest as the sheet shows it, its size set once the sheet stands
// (fitGateChest).
/** @param {ChestKind} chest */
export function gateChestPicture(chest) {
  const { id, width, height } = GATE_CHESTS[chest];
  return h('img', { class: 'gate-opened', src: gateArt(`${id}-open`), alt: '', width, height, decoding: 'sync', draggable: 'false' });
}

// The chest as large as the sheet has room for over the rest of it.
/** @param {HTMLElement} sheet @param {HTMLElement} picture @param {ChestKind} chest */
export function fitGateChest(sheet, picture, chest) {
  const art = GATE_CHESTS[chest];
  const desktop = document.documentElement.dataset.layout === 'desktop';
  picture.style.height = '0px';
  const room = { width: sheet.clientWidth - 24, height: (parseFloat(getComputedStyle(sheet).maxHeight) || window.innerHeight * 0.85) - sheet.scrollHeight };
  const scale = chestScale(art, room, { ratio: window.devicePixelRatio || 1, most: desktop ? 3 : 2 });
  picture.style.width = px(art.width * scale);
  picture.style.height = px(art.height * scale);
  // On whole pixels of the screen, so all of its own are of one size, and
  // nothing moves when the layer of the opening goes from over it.
  const { left, top } = picture.getBoundingClientRect();
  picture.style.translate = `${px(snapped(left) - left)} ${px(snapped(top) - top)}`;
  return scale;
}

// --- The light ---------------------------------------------------------------

function canvasOf(width, height, className, how) {
  const canvas = h('canvas', { class: className, 'aria-hidden': 'true' });
  canvas.width = width;
  canvas.height = height;
  return { canvas, context: canvas.getContext('2d', how) };
}

// Rays from the middle of a square, wide and narrow in turn, fading out.
function rays(rgb, count) {
  const size = 256;
  const { canvas, context } = canvasOf(size, size, 'gate-stage-rays');
  const middle = size / 2;
  context.translate(middle, middle);
  for (let index = 0; index < count; index += 1) {
    const half = (Math.PI / count) * (index % 2 ? 0.24 : 0.46);
    context.fillStyle = `rgba(${index % 2 ? '255, 250, 235' : rgb}, ${index % 2 ? 0.5 : 0.62})`;
    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(middle, -Math.tan(half) * middle);
    context.lineTo(middle, Math.tan(half) * middle);
    context.fill();
    context.rotate((Math.PI * 2) / count);
  }
  context.globalCompositeOperation = 'destination-in';
  const fade = context.createRadialGradient(0, 0, 0, 0, 0, middle);
  fade.addColorStop(0, 'rgba(0, 0, 0, 0.9)');
  fade.addColorStop(0.35, 'rgba(0, 0, 0, 0.55)');
  fade.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = fade;
  context.fillRect(-middle, -middle, size, size);
  return canvas;
}

// A beam standing on its foot, bright in its middle and fading upwards.
function beam(rgb) {
  const { canvas, context } = canvasOf(64, 128, 'gate-stage-beam');
  const across = context.createLinearGradient(0, 0, 64, 0);
  across.addColorStop(0, `rgba(${rgb}, 0)`);
  across.addColorStop(0.3, `rgba(${rgb}, 0.55)`);
  across.addColorStop(0.5, 'rgba(255, 252, 240, 0.95)');
  across.addColorStop(0.7, `rgba(${rgb}, 0.55)`);
  across.addColorStop(1, `rgba(${rgb}, 0)`);
  context.fillStyle = across;
  context.fillRect(0, 0, 64, 128);
  context.globalCompositeOperation = 'destination-in';
  const up = context.createLinearGradient(0, 128, 0, 0);
  up.addColorStop(0, 'rgba(0, 0, 0, 0)');
  up.addColorStop(0.08, 'rgba(0, 0, 0, 1)');
  up.addColorStop(0.45, 'rgba(0, 0, 0, 0.75)');
  up.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = up;
  context.fillRect(0, 0, 64, 128);
  return canvas;
}

const rgbOf = (color) => (color.match(/[\da-f]{2}/gi) ?? ['f2', 'c1', '4e']).slice(0, 3).map((part) => parseInt(part, 16)).join(', ');

// --- The coins and the sparks ----------------------------------------------

// A coin turning over: its face, from the side and on its edge.
const COIN = [
  ['.ooo.', 'oyywo', 'oywyo', 'oyyyo', '.ooo.'],
  ['.oo.', 'oywo', 'oyyo', 'oyyo', '.oo.'],
  ['oo', 'yw', 'yy', 'yy', 'oo'],
  ['.oo.', 'oywo', 'oyyo', 'oyyo', '.oo.'],
];
const COIN_COLORS = { o: '#8a4f14', y: '#f2b030', w: '#fff3bd' };

let coins = null;
function coinFaces() {
  coins ??= COIN.map((rows) => {
    const { canvas, context } = canvasOf(rows[0].length, rows.length, '');
    rows.forEach((row, y) =>
      [...row].forEach((mark, x) => {
        if (mark === '.') return;
        context.fillStyle = COIN_COLORS[mark];
        context.fillRect(x, y, 1, 1);
      }),
    );
    return canvas;
  });
  return coins;
}

// The spray's own random numbers (mulberry32), so the opening takes none of
// the page's Math.random.
let seed = 0x51ed270b;
function random() {
  seed = (seed + 0x6d2b79f5) | 0;
  let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
  return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
}
const between = (low, high) => low + random() * (high - low);

// Coins and sparks on a canvas from `high` (the layer's top or lower) down
// to the layer's foot, of the chest's pixels (`scale` CSS pixels each, in
// line with the chest at `left`, `top`). It is drawn only while something
// flies, and nothing flies past `ends` ms from now. Places are in CSS
// pixels, speeds in the chest's pixels a second.
//
// It is kept in the page's own memory, as the mounts' are (strip.js), and
// not in the graphics'. There WebKit on Linux keeps every coin drawn on it in
// a store of its library (Skia) that breaks while other layers move, and the
// page fell in the middle of the opening (24.12.2026). Safari on an iPhone
// draws with another library; a canvas this small costs no more this way.
const PLAIN = { willReadFrequently: true };
function createSpray(stage, { scale, left, top, high, ends }) {
  const x0 = (left % scale) - scale;
  const y0 = top - Math.ceil(Math.min(top + scale, top - high) / scale) * scale;
  const width = Math.ceil((stage.clientWidth - x0) / scale);
  const height = Math.ceil((stage.clientHeight - y0) / scale);
  const { canvas, context } = canvasOf(width, height, 'gate-stage-spray', PLAIN);
  Object.assign(canvas.style, { left: px(x0), top: px(y0), width: px(width * scale), height: px(height * scale) });
  stage.append(canvas);
  const faces = coinFaces();
  const bits = [];
  let frame = 0;
  let last = 0;
  const over = performance.now() + ends;
  const place = (at) => ({ x: (at.x - x0) / scale, y: (at.y - y0) / scale });
  function tick() {
    const now = performance.now();
    const step = Math.min(0.05, (now - last) / 1000);
    last = now;
    context.clearRect(0, 0, width, height);
    for (let index = bits.length - 1; index >= 0; index -= 1) {
      const bit = bits[index];
      bit.age += step;
      if (bit.age < 0) continue;
      if (bit.age >= bit.life || bit.y > height + 6) {
        bits.splice(index, 1);
        continue;
      }
      const share = bit.age / bit.life;
      if (bit.to) {
        // On its way into a place: along an arc.
        bit.x = bit.from.x + (bit.to.x - bit.from.x) * share;
        bit.y = bit.from.y + (bit.to.y - bit.from.y) * share * share - bit.lift * 4 * share * (1 - share);
      } else {
        bit.vx *= 1 - bit.drag * step;
        bit.vy = bit.vy * (1 - bit.drag * step) + bit.gravity * step;
        bit.x += bit.vx * step;
        bit.y += bit.vy * step;
      }
      if (bit.coin) {
        const face = faces[Math.floor(bit.turn + bit.age * bit.spin) % faces.length];
        context.globalAlpha = bit.to ? 1 : Math.min(1, (1 - share) * 5);
        context.drawImage(face, Math.round(bit.x - face.width / 2), Math.round(bit.y - 2.5));
      } else {
        context.globalAlpha = Math.min(1, (1 - share) * 1.8);
        context.fillStyle = bit.color;
        context.fillRect(Math.round(bit.x), Math.round(bit.y), bit.size, bit.size);
      }
    }
    context.globalAlpha = 1;
    frame = bits.length > 0 ? requestAnimationFrame(tick) : 0;
    if (!frame) context.clearRect(0, 0, width, height);
  }
  function add(bit) {
    const now = performance.now();
    bit.life = Math.min(bit.life, (over - now) / 1000 + bit.age);
    if (bit.life <= 0) return;
    bits.push(bit);
    if (frame) return;
    last = now;
    frame = requestAnimationFrame(tick);
  }
  return {
    // Coins thrown up from `at` (its `wide` part), falling past the screen's
    // foot, the last of them `over` seconds after the first.
    coins(at, { count, wide, speed, over = 0 }) {
      const from = place(at);
      for (let index = 0; index < count; index += 1) {
        const side = between(-1, 1);
        add({
          coin: true, x: from.x + (side * wide) / scale / 2, y: from.y, vx: side * between(18, 78), vy: -between(speed[0], speed[1]),
          gravity: 470, drag: 0.35, age: -((index / count) * over + between(0, 0.07)), life: between(1, 1.35), turn: between(0, 4), spin: between(9, 16),
        });
      }
    },
    // Coins flying from `at` into the gold's count.
    home(at, to, { count, over, flight }) {
      const from = place(at);
      const end = place(to);
      for (let index = 0; index < count; index += 1) {
        add({ coin: true, from: { x: from.x + between(-14, 14), y: from.y }, to: { x: end.x + between(-2, 2), y: end.y }, x: from.x, y: from.y, lift: between(14, 30), age: -((index / count) * over), life: flight, turn: between(0, 4), spin: between(10, 14) });
      }
    },
    // Sparks from `at`, all round it or upwards (`rise`).
    sparks(at, { count, colors, speed, life = [0.3, 0.6], rise = false, wide = 0, over = 0, gravity = 120 }) {
      const from = place(at);
      for (let index = 0; index < count; index += 1) {
        const angle = rise ? -Math.PI / 2 + between(-0.12, 0.12) : between(0, Math.PI * 2);
        const velocity = between(speed[0], speed[1]);
        add({
          x: from.x + between(-wide, wide) / scale / 2, y: from.y, vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity,
          gravity: rise ? 0 : gravity, drag: rise ? 0.6 : 2.6, age: -between(0, over), life: between(life[0], life[1]), size: random() < 0.3 ? 2 : 1, color: colors[Math.floor(random() * colors.length)],
        });
      }
    },
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
      bits.length = 0;
    },
  };
}

// --- The motion --------------------------------------------------------------

// The chest trembling from its arrival to its burst: jolts, each stronger,
// a crouch before it springs open, and the recoil after it. `span`: how long
// the tremble takes of it all.
function trembling(jolts, span, heavy) {
  const frames = [{ offset: 0, transform: 'translateY(0) rotate(0deg) scale(1, 1)' }];
  for (let jolt = 0; jolt < jolts; jolt += 1) {
    const at = (share) => ((jolt + 0.12 + share * 0.76) / jolts) * span * 0.94;
    const power = (jolt + 1) / jolts;
    const turn = (heavy ? 2.4 : 3.4) * power;
    const hop = Math.round((heavy ? 5 : 7) * power);
    frames.push(
      { offset: at(0), transform: 'translateY(0) rotate(0deg) scale(1, 1)' },
      { offset: at(0.18), transform: `translateY(${-hop}px) rotate(${-turn}deg) scale(1, 1)` },
      { offset: at(0.42), transform: `translateY(0) rotate(${turn}deg) scale(1, 1)` },
      { offset: at(0.64), transform: `translateY(${-Math.round(hop / 2)}px) rotate(${-turn * 0.6}deg) scale(1, 1)` },
      { offset: at(0.84), transform: `translateY(0) rotate(${turn * 0.3}deg) scale(1, 1)` },
      { offset: at(1), transform: 'translateY(0) rotate(0deg) scale(1, 1)' },
    );
  }
  frames.push(
    { offset: span, transform: 'translateY(0) rotate(0deg) scale(1.05, 0.93)', easing: EASE_OUT },
    { offset: span + (1 - span) * 0.35, transform: 'translateY(0) rotate(0deg) scale(0.97, 1.06)' },
    { offset: 1, transform: 'translateY(0) rotate(0deg) scale(1, 1)' },
  );
  return frames;
}

// The light in the seams with it: brighter with each jolt, flickering.
function cracking(jolts, most) {
  const frames = [{ offset: 0, opacity: 0 }];
  for (let jolt = 0; jolt < jolts; jolt += 1) {
    const at = (share) => ((jolt + share) / jolts) * 0.94;
    const lit = most * (0.7 + (0.3 * (jolt + 1)) / jolts);
    frames.push({ offset: at(0.12), opacity: frames.at(-1).opacity }, { offset: at(0.2), opacity: lit }, { offset: at(0.42), opacity: lit * 0.72 }, { offset: at(0.54), opacity: lit }, { offset: at(0.98), opacity: lit * 0.78 });
  }
  frames.push({ offset: 1, opacity: most });
  return frames;
}

// A flight along an arc, by its middle: from `from`, over `peak` (how high it
// goes, `at` of the way), to `to`; each { x, y, scale }. Written out in
// steps, so that the browser moves one picture and needs nothing from the
// page on the way. It comes in out of nothing, and is gone where it lands.
const STEPS = 12;
function arc(from, peak, to, at) {
  const mix = (a, b, share) => a + (b - a) * share;
  const frames = Array.from({ length: STEPS + 1 }, (_, index) => {
    const share = index / STEPS;
    const up = share < at;
    // Slower and slower on its way up, faster and faster on its way down.
    const way = up ? 1 - (1 - share / at) ** 2.4 : ((share - at) / (1 - at)) ** 1.9;
    const [a, b] = up ? [from, peak] : [peak, to];
    return { offset: share, opacity: Math.min(1, share * 9), transform: `translate(${px(mix(from.x, to.x, share))}, ${px(mix(a.y, b.y, way))}) scale(${mix(a.scale, b.scale, way).toFixed(3)})` };
  });
  return frames;
}

// The gold's number counted up in the sheet, in steps of 40 ms.
function countGold(run, element, { start, time }, value, format) {
  if (!element) return;
  // Its place keeps the size of the whole number, so nothing round it moves.
  element.style.width = px(Math.ceil(element.getBoundingClientRect().width));
  const words = element.textContent;
  element.textContent = format(0);
  run.later(() => {
    element.textContent = words;
    element.style.width = '';
  });
  const steps = Math.max(1, Math.round(time / 40));
  after(run, start, async () => {
    for (let step = 1; step <= steps && !run.skipped; step += 1) {
      element.textContent = step === steps ? words : format(Math.round(value * (1 - (1 - step / steps) ** 2)));
      await run.wait(time / steps);
    }
  });
}

// When the last chest was opened with the whole of it, so that the next one
// in a row is short.
const IN_A_ROW = 60000;
let lastOpened = -Infinity;

/**
 * The opening of a chest over its sheet, drawn already with what it held;
 * resolves once it is over. Nothing where the animations are saved or off.
 * @param {{
 *   sheet: HTMLDialogElement, picture: HTMLImageElement, scale: number, chest: ChestKind, empty: boolean,
 *   from: { left: number, top: number, width: number, height: number } | null, dusk: boolean, gold: { element: HTMLElement | null, value: number, format: (value: number) => string },
 *   name: HTMLElement | null, item: { rarity: string, color: string } | null, slots: HTMLElement[], label: string,
 *   round?: { card: HTMLElement, item: { rarity: string, color: string } | null, slot: HTMLElement | null, name: HTMLElement | null, rows: HTMLElement[] } | null,
 * }} chest `from`: where the chest stood in its niche, `dusk`: the sheet was
 * opened now (the page darkens with it), `slots`: the item's, then the
 * goods'; `round`: what a great chest of a round number brought, on a card of
 * its own: its item with its slot and name, and the other gifts' lines
 */
export async function fxGateChest({ sheet, picture, scale, chest: kind, empty, from, dusk, gold, name, item, slots, label, round = null }) {
  const art = GATE_CHESTS[kind];
  const weekly = kind === 'week';
  const pictures = ready.get(art.id);
  if (!gameFxOn() || !fullMotion() || document.hidden || !pictures || !sheet.isConnected) return;
  const quick = performance.now() - lastOpened < IN_A_ROW;
  const goods = item ? slots.slice(1) : slots;
  const plan = gateChestPlan({ pieces: goods.length, rarity: item?.rarity, weekly, empty, quick, round: round && { rarity: round.item?.rarity, rows: round.rows.length } });
  const { arrive, burst, glare, dims, total } = plan;
  const tone = weekly ? VIOLET : GOLD;
  const strength = empty ? 0.5 : 1;

  const run = createRun();
  const stage = h('dialog', { class: 'gate-stage', 'aria-label': label });
  const layer = h('div', { class: 'gate-stage-layer', 'aria-hidden': 'true' });
  const skip = () => run.skip();
  const hidden = () => document.hidden && run.skip();
  const closed = () => !sheet.open && run.skip();
  let spray = null;
  try {
    stage.append(layer);
    document.body.append(stage);
    stage.addEventListener('click', skip);
    stage.addEventListener('cancel', (event) => {
      event.preventDefault();
      skip();
    });
    stage.addEventListener('keydown', (event) => ['Enter', ' '].includes(event.key) && skip());
    document.addEventListener('visibilitychange', hidden);
    // The page went elsewhere and closed the sheet under it.
    sheet.addEventListener('close', closed);

    // --- Where everything stands -------------------------------------------
    const stood = picture.getBoundingClientRect();
    const box = { left: snapped(stood.left), top: snapped(stood.top), width: art.width * scale, height: art.height * scale };
    const mouth = { x: box.left + box.width / 2, y: box.top + art.mouth * scale };
    const placeOf = (slot) => {
      const own = slot.querySelector('img, svg') ?? slot;
      const at = own.getBoundingClientRect();
      return { own, x: at.left + at.width / 2, y: at.top + at.height / 2, width: at.width };
    };
    const places = goods.map(placeOf);
    const itemPlace = item && slots[0] ? placeOf(slots[0]) : null;
    // The card of a round number may stand under the edge of a small screen:
    // before its moment the sheet goes up by `up` pixels, the chest with it.
    const card = round?.card.getBoundingClientRect() ?? null;
    const seen = sheet.getBoundingClientRect();
    const up = card ? Math.round(Math.max(0, Math.min(card.bottom + 14 - Math.min(seen.bottom, window.innerHeight), card.top - seen.top - 10, sheet.scrollHeight - sheet.clientHeight))) : 0;
    const raised = (at) => ({ ...at, y: at.y - up });
    const roundPlace = round?.slot ? raised(placeOf(round.slot)) : null;
    const cardPlace = card && { left: card.left, top: card.top - up, width: card.width };
    // The pictures of its other gifts. All of this is measured before
    // anything moves: the card itself starts larger than it is.
    const rowPlaces = (round?.rows ?? []).map((row) => {
      const at = (row.firstElementChild ?? row).getBoundingClientRect();
      return raised({ x: at.left + at.width / 2, y: at.top + at.height / 2 });
    });
    const goldPlace = gold.element?.getBoundingClientRect() ?? null;

    // --- What the layer is made of ------------------------------------------
    // Each part comes on the layer shortly before it plays and leaves it when
    // it is over: a phone keeps every one there as a picture of its own.
    const centred = (element, at, width, height = width) => {
      Object.assign(element.style, { left: px(at.x - width / 2), top: px(at.y - height / 2), width: px(width), height: px(height) });
      return element;
    };
    const light = (className, at, size, rgb) => centred(h('span', { class: `gate-stage-light ${className}`, vars: { '--light': rgb } }), at, size);
    // The time since the opening began, and what moves from a moment of it on:
    // both by the start of its first motion (`since`), so that what is set
    // going later keeps to what is under way, however late the page got to it.
    let began = performance.now();
    /** @type {number | null} */
    let since = null;
    const gone = () => performance.now() - (since ?? began);
    const move = (element, frames, { start = 0, ...timing }) => {
      const motion = run.animate(element, frames, { easing: 'linear', fill: 'both', ...timing, delay: since === null ? start - gone() : start });
      if (motion && since !== null) motion.startTime = since;
      return motion;
    };
    const when = (ms, then) => after(run, ms - gone(), then);
    const goes = (ms, ...elements) => when(ms, () => elements.forEach((element) => element?.remove()));
    // A copy of a slot's picture, `size` CSS pixels large.
    const flying = ({ own, x, y }, size, at = { x, y }) => {
      const copy = own.cloneNode(true);
      // A line icon is of the colour its class gives it.
      if (own.tagName !== 'IMG') copy.style.color = getComputedStyle(own).color;
      copy.removeAttribute('class');
      return centred(h('span', { class: 'gate-stage-piece' }, copy), at, size);
    };

    // --- The chest ------------------------------------------------------------
    // Shut, with the light in its seams over it; and open in two parts, its
    // lid springing up from the seam.
    const drawn = (state) => Object.assign(pictures[state].cloneNode(), { className: 'gate-stage-art' });
    const part = (state, className) => h('span', { class: `gate-stage-part gate-stage-part--${className}` }, drawn(state));
    const crack = drawn('crack');
    const shut = h('span', { class: 'gate-stage-whole' }, drawn('closed'), crack);
    const lidShut = part('crack', 'lid');
    const lidOpen = part('open', 'lid');
    const open = h('span', { class: 'gate-stage-whole' }, part('open', 'base'), lidOpen, lidShut);
    const chest = h('span', { class: 'gate-stage-chest', vars: { '--w': px(box.width), '--h': px(box.height), '--seam': px(art.seam * scale) } }, open, shut);
    Object.assign(chest.style, { left: px(box.left), top: px(box.top) });
    const glow = light('gate-stage-glow', { x: mouth.x, y: box.top + art.seam * scale }, box.width * 2, tone.light);
    layer.append(glow, chest);
    if (dusk) sheet.classList.add('sheet--dusk');
    stage.showModal();

    // The sheet unseen until the chest bursts, its own chest until the end.
    run.animate(picture, [{ opacity: 0 }, { opacity: 0 }], { duration: total });
    move(sheet, [{ opacity: 0, transform: 'translateY(26px)' }, { opacity: 1, transform: 'translateY(0)' }], { start: burst + 40, duration: quick ? 200 : 280, easing: EASE_OUT, fill: 'backwards' });

    const small = from ? (from.width * 28) / 32 / box.width : 0.9;
    // The chest turns and swells about its foot (transform-origin), so its
    // middle comes to the niche's by that much less.
    const way = from ? { x: from.left + from.width / 2 - (box.left + box.width / 2), y: from.top + from.height / 2 - (box.top + box.height * (0.96 - 0.46 * small)) } : { x: 0, y: -70 };
    const comes = move(
      chest,
      [
        { opacity: from ? 1 : 0, transform: `translate(${px(way.x)}, ${px(way.y)}) scale(${small.toFixed(3)})`, easing: 'cubic-bezier(0.3, 0, 0.3, 1)' },
        { opacity: 1, transform: `translate(0px, ${from ? -16 : 0}px) scale(1.06)`, offset: 0.76, easing: 'ease-in' },
        { opacity: 1, transform: 'translate(0px, 0px) scale(1)' },
      ],
      { duration: arrive, fill: 'backwards' },
    );
    const shaking = burst - arrive;
    const recoil = quick ? 240 : 360;
    move(chest, trembling(plan.jolts, shaking / (shaking + recoil), weekly), { start: arrive, duration: shaking + recoil, fill: 'none' });
    move(crack, cracking(plan.jolts, empty ? 0.6 : 1), { start: arrive, duration: shaking });
    move(shut, [{ opacity: 1 }, { opacity: 0 }], { start: burst, duration: 1 });
    move(open, [{ opacity: 0 }, { opacity: 1 }], { start: burst, duration: 1 });
    move(lidShut, [{ transform: 'scaleY(1)' }, { transform: 'scaleY(0)' }], { start: burst, duration: 80, easing: EASE_IN });
    move(lidOpen, [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1.09)', offset: 0.55 }, { transform: 'scaleY(0.98)', offset: 0.8 }, { transform: 'scaleY(1)' }], { start: burst + 60, duration: 260, easing: 'ease-out' });
    // Its light, growing as it trembles and dimmer once the item hangs in
    // its own.
    const share = (ms) => Math.min(1, ms / total);
    move(
      glow,
      [
        { opacity: 0, transform: 'scale(0.5)' },
        { opacity: 0, transform: 'scale(0.5)', offset: share(arrive) },
        { opacity: 0.55 * strength, transform: 'scale(0.8)', offset: share(burst) },
        { opacity: strength, transform: 'scale(1.1)', offset: share(burst + 90) },
        { opacity: 0.5 * strength, transform: 'scale(1)', offset: share(glare) },
        { opacity: 0.4 * strength, transform: 'scale(1)', offset: share(dims) },
        { opacity: 0, transform: 'scale(1)' },
      ],
      { duration: total },
    );

    // From here on by the clock of the browser's own motion: a slow phone
    // draws the first of it a moment after it was asked for.
    await comes?.ready.catch(() => {});
    if (run.skipped) return;
    began = performance.now();
    if (typeof comes?.startTime === 'number') since = comes.startTime;
    countGold(run, gold.element, plan.gold, gold.value, gold.format);

    // --- The burst: its flash and rays, gold, the goods one after another ------
    when(arrive, () => {
      const flash = light('gate-stage-flash', mouth, box.width * 2, tone.light);
      layer.append(flash);
      move(flash, [{ opacity: 0, transform: 'scale(0.4)' }, { opacity: 0.95 * strength, transform: 'scale(0.9)', offset: 0.16 }, { opacity: 0, transform: 'scale(1.35)' }], { start: burst - 20, duration: quick ? 320 : 460, easing: 'ease-out' });
      goes(burst + 460, flash, shut, lidShut);
      if (!empty) {
        const shine = centred(rays(tone.light, 18), mouth, box.width * (quick ? 2.2 : 2.6));
        chest.before(shine);
        const time = Math.max(700, dims + 160 - burst);
        const turned = Math.round(16 + time / 45);
        move(
          shine,
          [
            { opacity: 0, transform: 'rotate(0deg) scale(0.55)' },
            { opacity: 0.9, transform: 'rotate(9deg) scale(0.9)', offset: 0.1 },
            { opacity: 0.8, transform: 'rotate(16deg) scale(1)', offset: 0.2 },
            { opacity: 0.6, transform: `rotate(${Math.round(16 + (turned - 16) / 2)}deg) scale(1)`, offset: 0.6 },
            { opacity: 0, transform: `rotate(${turned}deg) scale(1)` },
          ],
          { start: burst, duration: time },
        );
        goes(burst + time, shine);
      }
      spray = createSpray(stage, { scale, left: box.left, top: box.top, high: box.top - 60 * scale, ends: total - 40 - gone() });
      places.forEach((place, index) => {
        const { start, flight } = plan.pieces[index];
        const size = 48;
        const side = places.length > 1 ? (index / (places.length - 1) - 0.5) * 0.4 : 0;
        const piece = flying(place, size);
        layer.append(piece);
        move(piece, arc({ x: mouth.x + side * box.width - place.x, y: mouth.y - place.y, scale: 0.3 }, { y: box.top - place.y - 6 - (index % 3) * 10, scale: 1.15 }, { x: 0, y: 0, scale: place.width / size }, 0.42), { start, duration: flight });
        goes(start + flight, piece);
      });
    });
    goods.forEach((slot, index) => {
      const { start, flight } = plan.pieces[index];
      move(slot, [{ opacity: 0, transform: 'scale(0.8)' }, { opacity: 1, transform: 'scale(1.14)', offset: 0.4 }, { opacity: 1, transform: 'scale(1)' }], { start: start + flight - 16, duration: 240, easing: EASE_OUT, fill: 'backwards' });
      when(start + flight, () => spray.sparks(places[index], { count: quick ? 4 : 7, colors: ['#fffdf0', ...sparkColors(slot.style.getPropertyValue('--rarity') || '#ffe08a')], speed: [30, 90], life: [0.2, 0.4] }));
    });
    const amount = (empty ? 0.4 : 1) * (quick ? 0.6 : 1) * (kind === 'day' ? 1 : 1.5);
    when(burst + 30, () => {
      const wide = box.width * 0.5;
      // Coins only where it held gold; else more of the light's sparks.
      if (gold.value > 0) {
        spray.coins(mouth, { count: Math.round(26 * amount), wide, speed: empty ? [90, 170] : [130, 270] });
        if (!empty) spray.coins(mouth, { count: Math.round(22 * amount), wide, speed: [90, 200], over: quick ? 0.2 : 0.5 });
      }
      spray.sparks(mouth, { count: Math.round((gold.value > 0 ? 40 : 80) * amount), colors: tone.specks, speed: [60, 210], wide });
      if (goldPlace) spray.home(mouth, { x: goldPlace.left - 18, y: goldPlace.top + goldPlace.height / 2 }, { count: quick ? 5 : 9, over: (plan.gold.time * 0.6) / 1000, flight: quick ? 0.32 : 0.46 });
    });

    // --- The item, last and alone ----------------------------------------------
    // (of a chest of a round number once more, on its card, the chest then
    // `higher` by so many pixels)
    const itemAct = ({ start, rise, hang, fall, lands, rank }, item, itemPlace, slot, name, higher = 0) => {
      const source = { x: mouth.x, y: mouth.y - higher };
      const rgb = rgbOf(item.color);
      const great = rank >= LEGENDARY;
      const beyond = Math.max(0, rank - LEGENDARY);
      const colors = ['#fffdf0', item.color, item.color];
      // Its picture up to three times its own pixels, whole ones of the screen.
      const ratio = window.devicePixelRatio || 1;
      const size = 32 * Math.max(1, Math.floor((great ? 3 : 2) * ratio * Math.min(1, scale / 1.5 + 0.2)) / ratio);
      const high = { x: source.x, y: Math.max(size / 2 + 16, box.top - higher + box.height * (great ? 0.1 : 0.2)) };
      const span = rise + hang + fall;
      const wide = great ? 96 + beyond * 34 : 64;
      const most = great ? 1 : 0.75;
      const at = (ms) => Math.min(1, ms / span);
      move(slot, [{ opacity: 0, transform: 'scale(0.8)' }, { opacity: 1, transform: `scale(${great ? 1.3 : 1.18})`, offset: 0.4 }, { opacity: 1, transform: 'scale(1)' }], { start: lands - 16, duration: 280, easing: EASE_OUT, fill: 'backwards' });
      if (name) move(name, [{ opacity: 0, transform: 'scale(1.3)' }, { opacity: 1, transform: 'scale(0.98)', offset: 0.7 }, { opacity: 1, transform: 'scale(1)' }], { start: lands - 40, duration: 260, easing: EASE_OUT, fill: 'backwards' });
      when(start - 70, () => {
        const pillar = beam(rgb);
        Object.assign(pillar.style, { left: px(source.x - wide / 2), top: '0px', width: px(wide), height: px(Math.max(high.y, source.y + 6 * scale)) });
        const halo = light('gate-stage-halo', high, size * (great ? 3.2 + beyond * 0.5 : 2.4), rgb);
        const crown = great ? centred(rays(rgb, 14), high, size * (3.6 + beyond * 0.7)) : null;
        const piece = flying(itemPlace, size, high);
        // The whole sky lit by a mythic or a divine one.
        const sky = beyond > 0 ? h('span', { class: 'gate-stage-sky', vars: { '--light': rgb } }) : null;
        const rings = great ? Array.from({ length: beyond + 2 }, () => centred(h('span', { class: 'gate-stage-ring', vars: { '--light': rgb } }), high, size * 1.3)) : [];
        if (sky) glow.before(sky);
        layer.append(...[pillar, halo, crown, ...rings, piece].filter(Boolean));
        const timing = { start, duration: span };
        move(pillar, [{ opacity: 0, transform: 'scale(0.2, 0.3)' }, { opacity: most, transform: 'scale(1.15, 1)', offset: at(150) }, { opacity: most * 0.85, transform: 'scale(1, 1)', offset: at(rise) }, { opacity: most * 0.85, transform: 'scale(1, 1)', offset: at(rise + hang) }, { opacity: 0, transform: 'scale(0.3, 1)' }], timing);
        move(halo, [{ opacity: 0, transform: 'scale(0.3)' }, { opacity: most, transform: 'scale(1.1)', offset: at(rise) }, { opacity: most * 0.8, transform: 'scale(1)', offset: at(rise + hang) }, { opacity: 0, transform: 'scale(0.6)' }], timing);
        const turned = Math.round(18 + hang / 22);
        if (crown) move(crown, [{ opacity: 0, transform: 'rotate(0deg) scale(0.4)' }, { opacity: 0.95, transform: 'rotate(18deg) scale(1)', offset: at(rise) }, { opacity: 0.95, transform: `rotate(${turned}deg) scale(1)`, offset: at(rise + hang) }, { opacity: 0, transform: `rotate(${turned + 12}deg) scale(0.5)` }], timing);
        if (sky) move(sky, [{ opacity: 0 }, { opacity: beyond > 1 ? 0.8 : 0.5, offset: 0.2 }, { opacity: 0.25, offset: 0.6 }, { opacity: 0 }], timing);
        rings.forEach((ring, index) => move(ring, [{ opacity: 0.95, transform: 'scale(0.4)' }, { opacity: 0, transform: `scale(${2 + beyond * 0.35})` }], { start: start + rise * 0.7 + index * 220, duration: 620, easing: EASE_OUT, fill: 'none' }));
        // It rises straight up in its light, hangs in it, and falls aside
        // into its place.
        move(
          piece,
          [
            { opacity: 0, transform: `translate(0px, ${px(source.y - high.y)}) scale(0.25)`, easing: EASE_OUT },
            { opacity: 1, transform: `translate(0px, ${px((source.y - high.y) * 0.6)}) scale(0.6)`, offset: at(rise * 0.25), easing: EASE_OUT },
            { opacity: 1, transform: 'translate(0px, 0px) scale(1)', offset: at(rise), easing: 'ease-in-out' },
            { opacity: 1, transform: `translate(0px, ${great ? -5 : -3}px) scale(1)`, offset: at(rise + hang / 2), easing: 'ease-in-out' },
            { opacity: 1, transform: 'translate(0px, 0px) scale(1)', offset: at(rise + hang) },
            // Across at one pace, down faster and faster.
            ...[0.25, 0.5, 0.75, 1].map((part) => ({
              opacity: 1,
              transform: `translate(${px((itemPlace.x - high.x) * part)}, ${px((itemPlace.y - high.y) * part ** 1.9)}) scale(${(1 + (itemPlace.width / size - 1) * part).toFixed(3)})`,
              offset: at(rise + hang + fall * part),
            })),
          ],
          timing,
        );
        goes(start + span, piece, pillar, halo, crown, sky);
      });
      when(start, () => playSound(great ? 'casino-win' : 'magic'));
      when(start + rise * 0.6, () => {
        spray.sparks(high, { count: great ? 40 + beyond * 24 : 16, colors, speed: great ? [60, 190 + beyond * 30] : [40, 120], life: [0.35, great ? 0.9 : 0.55], gravity: 60 });
        if (great) spray.sparks(source, { count: 26 + beyond * 22, colors, speed: [50, 130], life: [0.6, 1.1], rise: true, wide, over: hang / 1000 });
      });
      when(lands, () => spray.sparks(itemPlace, { count: great ? 22 : 10, colors, speed: [40, 130], life: [0.25, 0.55] }));
    };
    if (item && itemPlace && plan.item) itemAct(plan.item, item, itemPlace, slots[0], name);

    // --- A round number: its card is stamped on the sheet, then its gifts -------
    if (round && plan.round) {
      const { start, stamp, item: time, rows } = plan.round;
      if (up > 0)
        when(start - 240, () => {
          const from = performance.now();
          const raise = () => {
            if (!stage.isConnected) return;
            const part = Math.min(1, (performance.now() - from) / 220);
            const by = Math.round(up * (1 - (1 - part) ** 3));
            sheet.scrollTop = by;
            for (const one of [chest, glow]) one.style.translate = `0 ${-by}px`;
            if (part < 1) requestAnimationFrame(raise);
          };
          raise();
        });
      const middle = { x: cardPlace.left + cardPlace.width / 2, y: cardPlace.top + 22 };
      move(round.card, [{ opacity: 0, transform: 'scale(1.28)' }, { opacity: 1, transform: 'scale(0.97)', offset: 0.55 }, { opacity: 1, transform: 'scale(1.015)', offset: 0.78 }, { opacity: 1, transform: 'scale(1)' }], { start, duration: stamp, easing: EASE_IN, fill: 'backwards' });
      when(start - 60, () => {
        const flash = light('gate-stage-flash', middle, cardPlace.width * 1.3, GOLD.light);
        layer.append(flash);
        move(flash, [{ opacity: 0, transform: 'scale(0.6, 0.2)' }, { opacity: 0, transform: 'scale(0.6, 0.2)', offset: 0.3 }, { opacity: 0.9, transform: 'scale(1, 0.42)', offset: 0.42 }, { opacity: 0, transform: 'scale(1.25, 0.5)' }], { start, duration: 760, easing: 'linear' });
        goes(start + 760, flash);
      });
      when(start + stamp * 0.55, () => {
        playSound('system');
        spray.sparks(middle, { count: 44, colors: GOLD.specks, speed: [70, 230], life: [0.35, 0.8], wide: cardPlace.width * 0.8 });
      });
      if (time && roundPlace) itemAct(time, round.item, roundPlace, round.slot, round.name, up);
      rows.forEach((at, index) => {
        const row = round.rows[index];
        move(row, [{ opacity: 0, transform: 'translateY(8px) scale(0.96)' }, { opacity: 1, transform: 'translateY(0) scale(1.02)', offset: 0.6 }, { opacity: 1, transform: 'translateY(0) scale(1)' }], { start: at, duration: 320, easing: EASE_OUT, fill: 'backwards' });
        when(at + 90, () => {
          playSound('magic');
          spray.sparks(rowPlaces[index], { count: 16, colors: GOLD.specks, speed: [40, 130], life: [0.3, 0.6] });
        });
      });
    }

    // --- Its sounds --------------------------------------------------------------
    if (!quick) {
      when(arrive - 20, () => playSound('tab'));
      for (let jolt = 1; jolt < plan.jolts; jolt += 1) when(arrive + ((jolt + 0.2) / plan.jolts) * shaking, () => playSound('tick'));
    }
    when(burst, () => {
      playSound('chest');
      if (weekly) playSound('kill');
    });

    await run.wait(total - gone());
  } catch {
    // The opening never keeps what the chest held from its sheet.
  } finally {
    lastOpened = performance.now();
    run.skip();
    spray?.stop();
    run.close();
    document.removeEventListener('visibilitychange', hidden);
    sheet.removeEventListener('close', closed);
    sheet.classList.remove('sheet--dusk');
    if (stage.open) stage.close();
    stage.remove();
  }
}
