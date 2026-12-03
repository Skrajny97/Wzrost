// The tools of the short effects that play after an action's answer is
// drawn: the Oblężenia's, the Podbój's and the Laboratorium's (guild-fx.js,
// GUILD_FX) and those of the game's other modules (game-fx.js, GAME_FX).
// Each effect plays once over the part of the page its action changed, in
// a layer that card or board clips, so it never leaves it, never holds the
// player up and never takes a tap. Everything is drawn in code (CSS, the
// Web Animations API and the card game's specks, cards-fx.js) with the
// game's own pictures; the modules that call these check the game's
// "Animacje" (motion.js) first, so with them off none plays.

import { materialSprite } from './art.js';
import { createRun, createSparks } from './cards-fx.js';
import { h, icon } from './dom.js';
import { formatNumber } from './format.js';

export const EASE_OUT = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
export const EASE_IN = 'cubic-bezier(0.5, 0, 0.75, 0)';
// The specks' colours, the game's own (styles.css: --gold, --system,
// --danger, --leaf, the card game's dust).
export const SPECKS = {
  gold: ['#fff6d8', '#f7d36a', '#d9b45a'],
  system: ['#d6f6fa', '#8fe3ef', '#4fa7b5'],
  hit: ['#fff6d8', '#ffd27a', '#ef9a85', '#c8553d'],
  leaf: ['#e4f2c9', '#a7c47f', '#6f8f4b'],
  dust: ['#c9c1b0', '#9b9384', '#6f685b'],
};
// The glows round a thing lit, in the same colours.
export const GLOWS = { gold: '247, 211, 106', system: '143, 227, 239', danger: '239, 154, 133', leaf: '167, 196, 127' };
// The specks of a resource given or gathered, in its colour; the Kowadło's
// ore and the gold too.
export const RESOURCE_SPECKS = {
  wood: ['#f0c58a', '#d9a86a', '#a0703c'],
  stone: ['#ece6d8', '#c9c1b0', '#9b9384'],
  'iron-ore': ['#f3b48a', '#e0a37a', '#b5653a'],
  gold: SPECKS.gold,
};
// How long a donation's bits fly before they land in their bars.
export const FLIGHT = 420;

// The hosts of the effects under way: a card that stands in the page's flow
// is placed relative for their layer while one plays, and only then; one
// whose effect swells its own words (`clip`) clips them at its sides
// meanwhile, so that no line stamped on from big reaches past its card and
// widens the page.
const hosts = new WeakMap();
function hold(host, clip) {
  const held = hosts.get(host) ?? { count: 0, placed: false, clips: 0 };
  if (held.count === 0) held.placed = getComputedStyle(host).position === 'static';
  if (held.placed) host.classList.add('gfx-host');
  if (clip) {
    held.clips += 1;
    host.classList.add('gfx-clip');
  }
  held.count += 1;
  hosts.set(host, held);
  return () => {
    held.count -= 1;
    if (clip) held.clips -= 1;
    if (clip && held.clips === 0) host.classList.remove('gfx-clip');
    if (held.count === 0 && held.placed) host.classList.remove('gfx-host');
  };
}

// An effect over `host`: a layer clipped by it for the specks and marks,
// gone with them once the effect ends; with `clip` (`options`, before the
// effect), its words swelled or stamped on clipped at its sides too.
export async function play(host, options, effect) {
  if (typeof options === 'function') return play(host, {}, options);
  if (!host?.isConnected) return;
  const run = createRun();
  const release = hold(host, Boolean(options.clip));
  const layer = h('div', { class: 'gfx-layer', 'aria-hidden': 'true' });
  host.append(layer);
  const sparks = createSparks(layer);
  try {
    await effect({ run, layer, sparks });
  } catch {
    // An effect never stops the game.
  } finally {
    sparks.stop();
    run.close();
    layer.remove();
    release();
  }
}

// The middle of `element` in `layer`'s pixels, and its size.
export function spot(element, layer) {
  const box = element.getBoundingClientRect();
  const origin = layer.getBoundingClientRect();
  return { x: box.left - origin.left + box.width / 2, y: box.top - origin.top + box.height / 2, width: box.width, height: box.height };
}

// A thing of the effect's own in the layer, its middle at `at`.
export function put(layer, element, at) {
  element.style.left = `${Math.round(at.x)}px`;
  element.style.top = `${Math.round(at.y)}px`;
  layer.append(element);
  return element;
}

// A ring spreading from `at` and fading.
export function ring(run, layer, at, tone, size, { delay = 0, grow = 2 } = {}) {
  const element = put(layer, h('span', { class: `gfx-ring gfx-ring--${tone}` }), at);
  element.style.width = `${Math.round(size)}px`;
  element.style.height = `${Math.round(size)}px`;
  return run.animate(element, [{ opacity: 0.95, transform: 'scale(0.35)' }, { opacity: 0, transform: `scale(${grow})` }], { duration: 560, delay, easing: EASE_OUT, fill: 'both' });
}

// A thing shaken on the spot.
export function shake(run, element, power, { duration = 380, delay = 0 } = {}) {
  const p = power;
  return run.animate(
    element,
    [{ translate: '0 0' }, { translate: `${-p}px 0` }, { translate: `${p}px ${-p / 3}px` }, { translate: `${-p * 0.6}px 0` }, { translate: `${p * 0.35}px 0` }, { translate: '0 0' }],
    { duration, delay, easing: 'linear' },
  );
}

// Something done `ms` from now, unless the effect was cut short meanwhile.
export const after = (run, ms, then) => run.wait(ms).then(() => !run.skipped && then());

// A thing lit round its edge for a moment.
export function glow(run, element, tone, duration = 700, { delay = 0 } = {}) {
  const rgb = GLOWS[tone];
  return run.animate(
    element,
    [{ boxShadow: `0 0 0 0 rgba(${rgb}, 0)` }, { boxShadow: `0 0 0 2px rgba(${rgb}, 0.95), 0 0 14px rgba(${rgb}, 0.65)`, offset: 0.25 }, { boxShadow: `0 0 0 0 rgba(${rgb}, 0)` }],
    { duration, delay, easing: EASE_OUT },
  );
}

// A thing swelling for a moment about its middle (or about `origin`, as a
// title along its card's left edge), over the transform it already has (a
// field's tag stands centred on its point by one).
export function swell(run, element, peak, duration = 520, { origin = null, delay = 0 } = {}) {
  const base = getComputedStyle(element).transform;
  const own = base && base !== 'none' ? `${base} ` : '';
  const at = origin ? { transformOrigin: origin } : {};
  return run.animate(
    element,
    [
      { transform: `${own}scale(1)`, ...at },
      { transform: `${own}scale(${peak})`, offset: 0.3, ...at },
      { transform: `${own}scale(1)`, ...at },
    ],
    { duration, delay, easing: EASE_OUT },
  );
}

// A word or a sign stamped on: from big and clear down onto its place
// (about its middle, or about `origin`, as a word at its card's right
// edge, which grows from there inwards).
export function stamp(run, element, { delay = 0, from = 1.8, duration = 460, origin = null } = {}) {
  const at = origin ? { transformOrigin: origin } : {};
  return run.animate(element, [{ opacity: 0, scale: from, ...at }, { opacity: 1, scale: 0.9, offset: 0.65, ...at }, { opacity: 1, scale: 1, ...at }], { duration, delay, easing: EASE_IN, fill: 'backwards' });
}

// A number of the effect's rising `rise` pixels over `at` and fading, kept
// inside the layer at its biggest; `at` may be worked out from that width.
export function floatNumber(run, layer, at, text, tone, { rise = 32, delay = 0 } = {}) {
  const number = h('span', { class: `gfx-number gfx-number--${tone}`, text });
  layer.append(number);
  const width = number.offsetWidth * 1.25;
  const where = typeof at === 'function' ? at(width) : at;
  const half = width / 2 + 4;
  put(layer, number, { x: Math.min(Math.max(where.x, half), layer.clientWidth - half), y: where.y });
  const up = (share) => `${-Math.round(rise * share)}px`;
  return run.animate(
    number,
    [
      { opacity: 0, transform: 'translateY(6px) scale(0.6)' },
      { opacity: 1, transform: `translateY(${up(0.31)}) scale(1.25)`, offset: 0.18 },
      { opacity: 1, transform: `translateY(${up(0.62)}) scale(1)`, offset: 0.65 },
      { opacity: 0, transform: `translateY(${up(1)}) scale(1)` },
    ],
    { duration: 1150, delay, easing: EASE_OUT, fill: 'both' },
  );
}

// A blade's cut drawn across `at` at `angle` degrees, `double` for two
// parallel cuts (never a cross: that is the mark of a fallen unit,
// arena-fx.js).
export function cut(run, layer, at, { length, angle, tone, double = false }) {
  const lines = double ? [-4, 4] : [0];
  return lines.map((shift, index) => {
    const line = put(layer, h('span', { class: `gfx-cut gfx-cut--${tone}` }), { x: at.x, y: at.y + shift });
    line.style.width = `${Math.round(length)}px`;
    line.style.rotate = `${angle}deg`;
    return run.animate(
      line,
      [
        { clipPath: 'inset(0 100% 0 0)', opacity: 1 },
        { clipPath: 'inset(0 0 0 0)', opacity: 1, offset: 0.35 },
        { clipPath: 'inset(0 0 0 0)', opacity: 0 },
      ],
      { duration: 480, delay: index * 60, easing: EASE_OUT, fill: 'both' },
    );
  });
}

// A light passing over `box` (in the layer) from left to right.
export function sweep(run, layer, box, tone, { delay = 0 } = {}) {
  const light = h('span', { class: `gfx-sweep gfx-sweep--${tone}` });
  light.style.left = `${Math.round(box.x - box.width / 2)}px`;
  light.style.top = `${Math.round(box.y - box.height / 2)}px`;
  light.style.width = `${Math.round(box.width)}px`;
  light.style.height = `${Math.round(box.height)}px`;
  layer.append(light);
  return run.animate(light, [{ backgroundPosition: '-100% 0' }, { backgroundPosition: '200% 0' }], { duration: 760, delay, easing: 'ease-in-out', fill: 'both' });
}

// The whole layer as a box, for a light over a whole card.
export const whole = (layer) => ({ x: layer.clientWidth / 2, y: layer.clientHeight / 2, width: layer.clientWidth, height: layer.clientHeight });

// Bits flying in an arc from `from` to `to` (in the layer), one after the
// other, as a donation's resources go into its machine.
export function flyBits(run, layer, from, to, colors, count, { delay = 0 } = {}) {
  return Array.from({ length: count }, (unused, index) => {
    const bit = put(layer, h('span', { class: 'gfx-bit' }), from);
    bit.style.background = colors[index % colors.length];
    const dx = to.x - from.x + ((index % 3) - 1) * 4;
    const dy = to.y - from.y + ((index % 2) * 2 - 1) * 3;
    const lift = -22 - (index % 3) * 8;
    return run.animate(
      bit,
      [
        { opacity: 0, transform: 'translate(0, 0) scale(0.6)' },
        { opacity: 1, transform: `translate(${dx * 0.45}px, ${dy * 0.45 + lift}px) scale(1.1)`, offset: 0.45 },
        { opacity: 1, transform: `translate(${dx}px, ${dy}px) scale(0.8)`, offset: 0.92 },
        { opacity: 0, transform: `translate(${dx}px, ${dy}px) scale(0.4)` },
      ],
      { duration: 560, delay: delay + index * 55, easing: 'cubic-bezier(0.4, 0, 0.6, 1)', fill: 'both' },
    );
  });
}

// A number in a text counted from `from` to `to`, as a bar moves.
export function countTo(run, element, from, to, { duration, delay = 0, format }) {
  if (!element) return;
  const start = performance.now() + delay;
  const end = format(to);
  let frame = requestAnimationFrame(function step(time) {
    const progress = Math.max(0, Math.min(1, (time - start) / duration));
    element.textContent = format(from + (to - from) * (1 - (1 - progress) ** 2));
    frame = progress < 1 && !run.skipped ? requestAnimationFrame(step) : 0;
    if (!frame) element.textContent = end;
  });
  run.later(() => {
    cancelAnimationFrame(frame);
    element.textContent = end;
  });
}

export const percent = (value) => `${Math.round(value * 100)}%`;

// The bits of a donation flying from `source` into its bars (in the layer),
// each bar ({ track, fill, value, from, to, have: { from, to }, format,
// colors, bits }) growing from where it stood (`from`, a share) to its new
// end (`to`) once they land, its number counted with it; a bar fed nothing
// (`bits` false) only moves, and one to `hold` stays at its end until its
// animation is cancelled. Gives the bars' new ends, for their sparks, each
// with its bar's animation.
export function fillBars(run, layer, source, bars) {
  const ends = [];
  for (const bar of bars) {
    const line = spot(bar.track, layer);
    const duration = bar.duration ?? 780;
    if (bar.bits !== false) flyBits(run, layer, source, { x: line.x - line.width / 2 + line.width * bar.from, y: line.y }, bar.colors, 6);
    const animation = run.animate(
      bar.fill,
      [{ width: percent(bar.from), filter: 'brightness(1)' }, { width: percent(bar.to), filter: 'brightness(1.9)', offset: 0.75 }, { width: percent(bar.to), filter: 'brightness(1)' }],
      { duration, delay: FLIGHT, easing: EASE_OUT, fill: bar.hold ? 'both' : 'backwards' },
    );
    countTo(run, bar.value, bar.have.from, bar.have.to, { duration: duration - 80, delay: FLIGHT, format: bar.format });
    ends.push({ x: line.x - line.width / 2 + line.width * bar.to, y: line.y, colors: bar.colors, animation });
  }
  return ends;
}

// A bar's loss (`effect`: its shares before and after, `from` and `to`, and
// its numbers, `hp`: { from, to }) on `meter` (its .meter-track, .meter-fill
// and .meter-value): what it lost lit, fading as the bar drains to its new
// end `delay` ms on, its number counted down with it in the line as the
// page words it; the bar as it stood until then.
export function drainBar(run, layer, meter, effect, { delay = 0 } = {}) {
  const bar = meter?.querySelector('.meter-fill');
  const track = meter?.querySelector('.meter-track');
  if (!bar || !track || !(effect.from > effect.to)) return;
  const line = spot(track, layer);
  const lost = put(layer, h('span', { class: 'gfx-lost' }), { x: line.x - line.width / 2 + line.width * effect.to, y: line.y - line.height / 2 });
  lost.style.width = `${Math.max(2, Math.round(line.width * (effect.from - effect.to)))}px`;
  lost.style.height = `${Math.round(line.height)}px`;
  run.animate(lost, [{ opacity: 0 }, { opacity: 0.95, offset: 0.08 }, { opacity: 0.95, offset: 0.35 }, { opacity: 0 }], { duration: 900, delay, easing: 'ease-out', fill: 'both' });
  run.animate(bar, [{ width: percent(effect.from) }, { width: percent(effect.from), offset: 0.25 }, { width: percent(effect.to) }], { duration: 900, delay, easing: EASE_OUT, fill: 'backwards' });
  const value = meter.querySelector('.meter-value');
  const now = formatNumber(effect.hp.to);
  const words = value?.textContent ?? '';
  if (words.includes(now)) countTo(run, value, effect.hp.from, effect.hp.to, { duration: 680, delay: delay + 225, format: (hp) => words.replace(now, formatNumber(Math.round(hp))) });
}

// Specks at the new ends of a donation's bars, as it lands in them.
export function endSparks(sparks, ends) {
  for (const end of ends) sparks.burst({ x: end.x, y: end.y, count: 12, colors: end.colors, angle: -Math.PI / 2, spread: Math.PI / 2.4, speed: [40, 120], life: [300, 560], sizes: [1.5, 3], gravity: 220 });
}

// A thing a donation finished, in gold: two rings from `at`, gold thrown up
// over it and a light across `row` (both in the layer).
export function goldBurst(run, layer, sparks, at, row) {
  ring(run, layer, at, 'gold', at.width, { grow: 2.4 });
  ring(run, layer, at, 'gold', at.width, { grow: 2.4, delay: 220 });
  sparks.burst({ x: at.x, y: at.y, count: 26, colors: SPECKS.gold, angle: -Math.PI / 2, spread: Math.PI / 1.4, speed: [80, 210], life: [420, 760], sizes: [2, 3.5], gravity: 260 });
  sweep(run, layer, row, 'gold', { delay: 120 });
}

// A chest of the effect's own dropping in at `at` (in the layer), shaking
// and bursting open in gold: the chests of the Podbój's holds and of the
// Postrach Krainy and the Bestia Gildii. Resolves as it bursts, 900 ms in;
// it fades out by itself 600 ms later.
export async function dropChest(run, layer, sparks, at) {
  const chest = put(layer, h('span', { class: 'gfx-chest' }, materialSprite('chest') ?? icon('pouch', { size: 28 })), at);
  run.animate(
    chest,
    [
      { opacity: 0, transform: 'translateY(-26px) scale(0.7)' },
      { opacity: 1, transform: 'translateY(0) scale(1) rotate(0deg)', offset: 0.22 },
      { transform: 'translateY(0) scale(1) rotate(-9deg)', offset: 0.32 },
      { transform: 'translateY(0) scale(1) rotate(8deg)', offset: 0.42 },
      { transform: 'translateY(0) scale(1) rotate(-6deg)', offset: 0.5 },
      { transform: 'translateY(0) scale(1) rotate(0deg)', offset: 0.56 },
      { opacity: 1, transform: 'translateY(0) scale(1.3) rotate(0deg)', offset: 0.64 },
      { opacity: 1, transform: 'translateY(0) scale(1) rotate(0deg)', offset: 0.74 },
      { opacity: 0, transform: 'translateY(0) scale(1) rotate(0deg)' },
    ],
    { duration: 1500, easing: 'ease-out', fill: 'both' },
  );
  await run.wait(900);
  ring(run, layer, at, 'gold', 40, { grow: 2.6 });
  sparks.burst({ x: at.x, y: at.y, count: 26, colors: SPECKS.gold, angle: -Math.PI / 2, spread: Math.PI / 1.6, speed: [80, 200], life: [380, 700], sizes: [2, 3.5], gravity: 300 });
}

// Where the words of `element` end (in the layer): just past the last
// letter of its first line, at that line's middle, for a number of the
// effect's own beside them.
export function wordsEnd(element, layer) {
  const words = document.createRange();
  words.selectNodeContents(element);
  const first = words.getClientRects()[0] ?? element.getBoundingClientRect();
  const origin = layer.getBoundingClientRect();
  const lines = [...words.getClientRects()].filter((rect) => Math.abs(rect.top - first.top) < 4);
  const right = Math.max(...lines.map((rect) => rect.right), first.right);
  return { x: right - origin.left, y: first.top - origin.top + first.height / 2 };
}

// A thing held as it stood before an effect while the page glides to it:
// `keyframe` kept until the effect lets it go, in the same moment as it
// starts moving it, so no frame shows it as it stands now first.
export function pin(run, element, keyframe) {
  const held = element ? run.animate(element, [keyframe, keyframe], { duration: 60000, fill: 'both' }) : null;
  return () => held?.cancel();
}

// The part of the screen the page shows in: under the top bar and, on a
// phone, over the menu fixed at the screen's foot (CSS pixels off its top
// and bottom).
export function screenRoom() {
  const bar = document.querySelector('#topbar');
  const top = bar ? Math.max(0, Math.round(bar.getBoundingClientRect().bottom)) : 0;
  const menu = [...document.querySelectorAll('.nav')].find((one) => !one.hidden && getComputedStyle(one).position === 'fixed' && one.getBoundingClientRect().top > window.innerHeight / 2);
  const bottom = menu ? Math.max(0, Math.round(window.innerHeight - menu.getBoundingClientRect().top)) : 0;
  return { top, bottom };
}

// A thing brought into sight before its effect where it lies outside it
// (a territory's second copy further down its sheet): in the middle of the
// sheet, or of the screen between the top bar and the menu at the bottom.
export function bringIntoSight(element) {
  const box = element.getBoundingClientRect();
  const sheet = element.closest('dialog');
  const room = sheet ? null : screenRoom();
  const top = sheet ? sheet.getBoundingClientRect().top : room.top;
  const bottom = sheet ? sheet.getBoundingClientRect().bottom : window.innerHeight - room.bottom;
  if (box.top < top || box.bottom > bottom) element.scrollIntoView({ block: 'center' });
}

// The page (or the open window it stands in) scrolled smoothly, where
// `element` lies outside the part of the screen it shows in, so that it
// comes into sight, with `then` (the part from `element`'s top down to
// `then`'s bottom whole where it fits); resolves once the scroll is over.
export function glideIntoSight(element, { then = null } = {}) {
  const sheet = element.closest('dialog');
  const room = sheet ? null : screenRoom();
  const top = sheet ? sheet.getBoundingClientRect().top : room.top;
  const bottom = sheet ? sheet.getBoundingClientRect().bottom : window.innerHeight - room.bottom;
  const box = element.getBoundingClientRect();
  const end = then ? Math.max(box.bottom, then.getBoundingClientRect().bottom) : box.bottom;
  if (box.top >= top + 4 && end <= bottom - 4) return Promise.resolve();
  const span = end - box.top;
  const gap = 16;
  // Its top just under the room's top, or the whole part in its middle.
  const by = span + gap * 2 <= bottom - top ? box.top - (top + (bottom - top - span) / 2) : box.top - (top + gap);
  const scroller = sheet ?? document.scrollingElement;
  const start = scroller.scrollTop;
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      (sheet ?? window).removeEventListener('scrollend', finish);
      resolve();
    };
    const timer = setTimeout(finish, 700);
    (sheet ?? window).addEventListener('scrollend', finish);
    scroller.scrollBy({ top: by, behavior: 'smooth' });
    // Nothing to scroll (the page's end): at once.
    requestAnimationFrame(() => requestAnimationFrame(() => Math.abs(scroller.scrollTop - start) < 1 && finish()));
  });
}

// A thing hidden till its effect draws it, and shown again.
export const hide = (element) => element && (element.style.opacity = '0');
export const unhide = (element) => element && (element.style.opacity = '');

// This device's mark of something last shown (localStorage), or null.
export function readMark(key) {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

export function writeMark(key, mark) {
  try {
    localStorage.setItem(key, JSON.stringify(mark));
  } catch {
    // Without storage the news play on every look.
  }
}
