// The effects of the Oblężenia's and the Podbój's actions, where GUILD_FX
// is on (features.js: a mock-up for the author; DECISIONS.md, "Efekty
// Oblężeń i Podboju: makieta"; the author, 2.12.2026: „Trzeba też później
// jakoś urozmaicić i zanimować Oblężenia i Podboje, żeby było trochę
// efektów dodanych przy różnych działaniach”). Each plays once over the
// part of the page its action changed, after the page has drawn the
// answer, so it never holds the player up, and stays inside its card or
// board:
// - an order given (guild-siege.js): its way's sign stamps onto the order
//   card like a seal, with a ring and dust, and its section's tag on the
//   field lights up;
// - a donation to a machine: specks of the resource fly into it and its
//   bars fill up from where they stood; a machine it finished lights up in
//   gold, its "Gotowa" stamped on;
// - what came on a siege since this device's last look at it, each part
//   once it comes in sight: the last turn's sections hit (shaking, embers,
//   the bar draining), taken (rubble and the word stamped on) or repaired
//   (green specks, the bar growing back), the rings fallen crossed out and
//   the next one lit, the siege's end and the Sala Narad's duels, gold for
//   a win and dust for a loss;
// - a Cios or a Podcięcie in the Podbój (guild-conquest.js), once its
//   territory shows again after the fight: the guardian cut and shaken,
//   the damage over it and its bar draining; a territory taken: its banner
//   dropping onto it in gold and its place on the map lit; an echo broken
//   in a duel: cut and greyed, or lit in blue where it stood; a chest of a
//   hold opened: the chest bursting with what it held.
// Everything is drawn in code (CSS, the Web Animations API and the card
// game's specks, cards-fx.js) with the game's own pictures. With the game's
// animations off ("Animacje", motion.js) none plays: the page shows at once
// how things stand.

import { goldArt, herbSprite, landBannerArt, materialSprite, mineralSprite, pantrySprite, resourceArt, scrollArt } from './art.js';
import { createRun, createSparks } from './cards-fx.js';
import { h, icon } from './dom.js';
import { formatNumber } from './format.js';
import { SIEGE_SECTIONS } from './guild-board-art.js';
import { chestPieces, sameMark, siegeMark, siegeNews } from './guild-fx-plan.js';
import { motionOn } from './motion.js';
import { state } from './state.js';

const EASE_OUT = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
const EASE_IN = 'cubic-bezier(0.5, 0, 0.75, 0)';
// The specks' colours, the game's own (styles.css: --gold, --system,
// --danger, --leaf, the card game's dust).
const SPECKS = {
  gold: ['#fff6d8', '#f7d36a', '#d9b45a'],
  system: ['#d6f6fa', '#8fe3ef', '#4fa7b5'],
  hit: ['#fff6d8', '#ffd27a', '#ef9a85', '#c8553d'],
  leaf: ['#e4f2c9', '#a7c47f', '#6f8f4b'],
  dust: ['#c9c1b0', '#9b9384', '#6f685b'],
};
// The glows round a thing lit, in the same colours.
const GLOWS = { gold: '247, 211, 106', system: '143, 227, 239', danger: '239, 154, 133', leaf: '167, 196, 127' };
// The specks of a resource given to a machine, in its colour.
const RESOURCE_SPECKS = { wood: ['#f0c58a', '#d9a86a', '#a0703c'], stone: ['#ece6d8', '#c9c1b0', '#9b9384'], 'iron-ore': ['#f3b48a', '#e0a37a', '#b5653a'] };
// How long a donation's resources fly before they land in their bars.
const FLIGHT = 420;
const SECTION_IDS = Object.keys(SIEGE_SECTIONS);
const NEWS_KEY = 'insight-guild-fx-siege-';

export const guildFxOn = () => Boolean(state.content?.guildFx);
const moving = () => guildFxOn() && motionOn();

// --- The tools ---------------------------------------------------------------

// The hosts of the effects under way: a card that stands in the page's flow
// is placed relative for their layer while one plays, and only then.
const hosts = new WeakMap();
function hold(host) {
  const held = hosts.get(host) ?? { count: 0, placed: false };
  if (held.count === 0) held.placed = getComputedStyle(host).position === 'static';
  if (held.placed) host.classList.add('gfx-host');
  held.count += 1;
  hosts.set(host, held);
  return () => {
    held.count -= 1;
    if (held.count === 0 && held.placed) host.classList.remove('gfx-host');
  };
}

// An effect over `host`: a layer clipped by it for the specks and marks,
// gone with them once the effect ends.
async function play(host, effect) {
  if (!host?.isConnected) return;
  const run = createRun();
  const release = hold(host);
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
function spot(element, layer) {
  const box = element.getBoundingClientRect();
  const origin = layer.getBoundingClientRect();
  return { x: box.left - origin.left + box.width / 2, y: box.top - origin.top + box.height / 2, width: box.width, height: box.height };
}

// A thing of the effect's own in the layer, its middle at `at`.
function put(layer, element, at) {
  element.style.left = `${Math.round(at.x)}px`;
  element.style.top = `${Math.round(at.y)}px`;
  layer.append(element);
  return element;
}

// A ring spreading from `at` and fading.
function ring(run, layer, at, tone, size, { delay = 0, grow = 2 } = {}) {
  const element = put(layer, h('span', { class: `gfx-ring gfx-ring--${tone}` }), at);
  element.style.width = `${Math.round(size)}px`;
  element.style.height = `${Math.round(size)}px`;
  return run.animate(element, [{ opacity: 0.95, transform: 'scale(0.35)' }, { opacity: 0, transform: `scale(${grow})` }], { duration: 560, delay, easing: EASE_OUT, fill: 'both' });
}

// A thing shaken on the spot.
function shake(run, element, power, { duration = 380, delay = 0 } = {}) {
  const p = power;
  return run.animate(
    element,
    [{ translate: '0 0' }, { translate: `${-p}px 0` }, { translate: `${p}px ${-p / 3}px` }, { translate: `${-p * 0.6}px 0` }, { translate: `${p * 0.35}px 0` }, { translate: '0 0' }],
    { duration, delay, easing: 'linear' },
  );
}

// Something done `ms` from now, unless the effect was cut short meanwhile.
const after = (run, ms, then) => run.wait(ms).then(() => !run.skipped && then());

// A thing lit round its edge for a moment.
function glow(run, element, tone, duration = 700, { delay = 0 } = {}) {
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
function swell(run, element, peak, duration = 520, { origin = null } = {}) {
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
    { duration, easing: EASE_OUT },
  );
}

// A word or a sign stamped on: from big and clear down onto its place
// (about its middle, or about `origin`, as a word at its card's right
// edge, which grows from there inwards).
function stamp(run, element, { delay = 0, from = 1.8, duration = 460, origin = null } = {}) {
  const at = origin ? { transformOrigin: origin } : {};
  return run.animate(element, [{ opacity: 0, scale: from, ...at }, { opacity: 1, scale: 0.9, offset: 0.65, ...at }, { opacity: 1, scale: 1, ...at }], { duration, delay, easing: EASE_IN, fill: 'backwards' });
}

// A number of the effect's rising `rise` pixels over `at` and fading, kept
// inside the layer at its biggest; `at` may be worked out from that width.
function floatNumber(run, layer, at, text, tone, { rise = 32 } = {}) {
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
    { duration: 1150, easing: EASE_OUT, fill: 'both' },
  );
}

// A blade's cut drawn across `at` at `angle` degrees, `double` for two
// parallel cuts (never a cross: that is the mark of a fallen unit,
// arena-fx.js).
function cut(run, layer, at, { length, angle, tone, double = false }) {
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
function sweep(run, layer, box, tone, { delay = 0 } = {}) {
  const light = h('span', { class: `gfx-sweep gfx-sweep--${tone}` });
  light.style.left = `${Math.round(box.x - box.width / 2)}px`;
  light.style.top = `${Math.round(box.y - box.height / 2)}px`;
  light.style.width = `${Math.round(box.width)}px`;
  light.style.height = `${Math.round(box.height)}px`;
  layer.append(light);
  return run.animate(light, [{ backgroundPosition: '-100% 0' }, { backgroundPosition: '200% 0' }], { duration: 760, delay, easing: 'ease-in-out', fill: 'both' });
}

// Bits flying in an arc from `from` to `to` (in the layer), one after the
// other, as a donation's resources go into its machine.
function flyBits(run, layer, from, to, colors, count) {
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
      { duration: 560, delay: index * 55, easing: 'cubic-bezier(0.4, 0, 0.6, 1)', fill: 'both' },
    );
  });
}

// A number in a text counted from `from` to `to`, as a bar moves.
function countTo(run, element, from, to, { duration, delay = 0, format }) {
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

const percent = (value) => `${Math.round(value * 100)}%`;

// A thing brought into sight before its effect where it lies outside it
// (a territory's second copy further down its sheet): in the middle of the
// sheet, or of the screen between the top bar and the menu at the bottom.
function bringIntoSight(element) {
  const box = element.getBoundingClientRect();
  const sheet = element.closest('dialog');
  const room = sheet ? null : screenRoom();
  const top = sheet ? sheet.getBoundingClientRect().top : room.top;
  const bottom = sheet ? sheet.getBoundingClientRect().bottom : window.innerHeight - room.bottom;
  if (box.top < top || box.bottom > bottom) element.scrollIntoView({ block: 'center' });
}

// --- The Oblężenie ---------------------------------------------------------

// A section's tag on the siege's field, in the order the field draws them.
const tagOf = (root, section) => root.querySelectorAll('.siege-field-card .siege-tag')[SECTION_IDS.indexOf(section)] ?? null;

// An order given (`section`, its target): the seal on the order card and
// its section lit on the field.
export function fxSiegeOrder(root, { section }) {
  if (!moving()) return;
  const card = root.querySelector('.siege-order');
  const seal = card?.querySelector('.siege-order-icon');
  if (!seal) return;
  play(card, async ({ run, layer, sparks }) => {
    const text = card.querySelector('.siege-order-text');
    run.animate(
      seal,
      [
        { opacity: 0, scale: 1.25, rotate: '-16deg' },
        { opacity: 1, scale: 1.2, rotate: '-11deg', offset: 0.35 },
        { opacity: 1, scale: 0.86, rotate: '2deg', offset: 0.72 },
        { opacity: 1, scale: 1.04, rotate: '0deg', offset: 0.86 },
        { opacity: 1, scale: 1, rotate: '0deg' },
      ],
      { duration: 560, easing: 'ease-in' },
    );
    if (text) run.animate(text, [{ opacity: 0, translate: '14px 0' }, { opacity: 1, translate: '0 0' }], { duration: 360, delay: 400, easing: EASE_OUT, fill: 'backwards' });
    await run.wait(400);
    const at = spot(seal, layer);
    ring(run, layer, at, 'system', at.width, { grow: 2.2 });
    glow(run, seal, 'system', 620);
    sparks.burst({ x: at.x, y: at.y + at.height / 2 - 3, count: 16, colors: SPECKS.dust, angle: -Math.PI / 2, spread: Math.PI / 2.2, speed: [50, 130], life: [280, 520], sizes: [2, 3], gravity: 320 });
    sparks.burst({ x: at.x, y: at.y, count: 10, colors: SPECKS.system, spread: Math.PI, speed: [60, 150], life: [260, 460], sizes: [1.5, 2.5], gravity: 0, drag: 4 });
    const tag = tagOf(root, section);
    if (tag) fxTag(tag, 'gold');
    await run.wait(640);
  });
}

// A section's tag lit on the field: a ring from it and its edge aglow.
function fxTag(tag, tone) {
  const field = tag.closest('.siege-field');
  play(field, async ({ run, layer, sparks }) => {
    const at = spot(tag, layer);
    swell(run, tag, 1.18);
    glow(run, tag, tone, 900);
    ring(run, layer, at, tone, Math.max(at.width, at.height) * 1.1, { grow: 2.2 });
    ring(run, layer, at, tone, Math.max(at.width, at.height) * 1.1, { grow: 2.2, delay: 260 });
    sparks.burst({ x: at.x, y: at.y, count: 12, colors: SPECKS[tone] ?? SPECKS.gold, spread: Math.PI, speed: [40, 110], life: [300, 520], sizes: [1.5, 2.5], gravity: 0, drag: 3 });
    await run.wait(900);
  });
}

// A donation to the machine in place `index` on its side's list (`change`,
// donationChange): its resources flying from "Wpłać" into their bars,
// which fill from where they stood, or into the machine it finished, lit
// in gold with its "Gotowa" stamped on. Whatever comes in later is set
// hidden from the start, so nothing shows twice.
export function fxSiegeDonation(root, { index, change }) {
  if (!moving() || !change) return;
  const row = root.querySelectorAll('.siege-machine')[index];
  const card = row?.closest('.card');
  const box = row?.querySelector('.siege-machine-icon');
  if (!card || !box) return;
  play(card, async ({ run, layer, sparks }) => {
    const target = spot(box, layer);
    const button = row.querySelector('.siege-machine-donate');
    const whole = spot(row, layer);
    const source = button ? spot(button, layer) : { x: whole.x + whole.width / 2 - 32, y: target.y };
    const thunk = () => run.animate(box, [{ translate: '0 0' }, { translate: '0 3px', offset: 0.3 }, { translate: '0 -1px', offset: 0.65 }, { translate: '0 0' }], { duration: 360, easing: EASE_OUT });
    if (change.built) {
      const chip = row.querySelector('.siege-machine-state');
      if (chip) stamp(run, chip, { delay: FLIGHT + 160 });
      const colors = change.resources.flatMap((one) => RESOURCE_SPECKS[one.resource] ?? SPECKS.gold);
      flyBits(run, layer, source, target, colors.length > 0 ? colors : SPECKS.gold, 10);
      await run.wait(FLIGHT);
      thunk();
      run.animate(
        box,
        [
          { scale: 1, boxShadow: `0 0 0 0 rgba(${GLOWS.gold}, 0)` },
          { scale: 1.2, boxShadow: `0 0 0 2px rgba(${GLOWS.gold}, 0.95), 0 0 18px rgba(${GLOWS.gold}, 0.7)`, offset: 0.35 },
          { scale: 1, boxShadow: `0 0 0 0 rgba(${GLOWS.gold}, 0)` },
        ],
        { duration: 900, easing: EASE_OUT },
      );
      ring(run, layer, target, 'gold', target.width, { grow: 2.4 });
      ring(run, layer, target, 'gold', target.width, { grow: 2.4, delay: 220 });
      sparks.burst({ x: target.x, y: target.y, count: 26, colors: SPECKS.gold, angle: -Math.PI / 2, spread: Math.PI / 1.4, speed: [80, 210], life: [420, 760], sizes: [2, 3.5], gravity: 260 });
      sweep(run, layer, spot(row, layer), 'gold', { delay: 120 });
      await run.wait(1000);
      return;
    }
    const meters = [...row.querySelectorAll('.siege-machine-meter')];
    const ends = [];
    for (const one of change.resources) {
      const meter = meters[one.index];
      const bar = meter?.querySelector('.meter-fill');
      const track = meter?.querySelector('.meter-track');
      if (!bar || !track) continue;
      const line = spot(track, layer);
      const colors = RESOURCE_SPECKS[one.resource] ?? SPECKS.gold;
      flyBits(run, layer, source, { x: line.x - line.width / 2 + line.width * one.from, y: line.y }, colors, 6);
      run.animate(bar, [{ width: percent(one.from), filter: 'brightness(1)' }, { width: percent(one.to), filter: 'brightness(1.9)', offset: 0.75 }, { width: percent(one.to), filter: 'brightness(1)' }], { duration: 780, delay: FLIGHT, easing: EASE_OUT, fill: 'backwards' });
      countTo(run, meter.querySelector('.meter-value'), one.have.from, one.have.to, { duration: 700, delay: FLIGHT, format: (value) => `${formatNumber(Math.round(value))} / ${formatNumber(one.need)}` });
      ends.push({ x: line.x - line.width / 2 + line.width * one.to, y: line.y, colors });
    }
    const chip = row.querySelector('.siege-machine-state');
    if (chip) run.animate(chip, [{ scale: 1 }, { scale: 1.16, offset: 0.4 }, { scale: 1 }], { duration: 420, delay: FLIGHT + 300, easing: EASE_OUT });
    await run.wait(FLIGHT);
    thunk();
    await run.wait(380);
    for (const end of ends) sparks.burst({ x: end.x, y: end.y, count: 12, colors: end.colors, angle: -Math.PI / 2, spread: Math.PI / 2.4, speed: [40, 120], life: [300, 560], sizes: [1.5, 3], gravity: 220 });
    await run.wait(700);
  });
}

// What came on the siege shown since this device's last look at it, each
// part played as it comes in sight: drawn as it stood before (a bar's
// durability, a cross not drawn yet) from the page's first paint, it plays
// once it is in sight between the top bar and the menu at the screen's foot
// (or as much of it as the screen holds), or a moment after it first shows
// where the player stops short of that. The device's mark of the siege is
// written as the first part plays (with the animations off, at once).
// Gives the stop of the parts still waiting, or null.
export function watchSiegeNews(root, { siege, side, rings }) {
  if (!guildFxOn() || !siege) return null;
  const key = `${NEWS_KEY}${side}`;
  const seen = readMark(key);
  const mark = siegeMark(siege);
  const news = siegeNews(siege, seen, side, rings);
  if (!news || !motionOn()) {
    if (!sameMark(seen, mark)) writeMark(key, mark);
    return null;
  }
  const stops = [];
  let marked = false;
  const { top, bottom } = screenRoom();
  const whenSeen = (element, { share, prepare = null, restore = null, then }) => {
    if (!element) return;
    let timer = 0;
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      observer.disconnect();
      if (!marked) writeMark(key, mark);
      marked = true;
      // The part as it stands now, at once drawn back by its effect.
      restore?.();
      then();
    };
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || done) continue;
          if (!timer) timer = setTimeout(go, 700);
          const room = entry.rootBounds?.height ?? window.innerHeight - top - bottom;
          if (entry.intersectionRect.height >= Math.min(entry.boundingClientRect.height, room) * share - 1) go();
        }
      },
      { rootMargin: `-${top}px 0px -${bottom}px 0px`, threshold: Array.from({ length: 21 }, (unused, index) => index / 20) },
    );
    // Set back before the page is first painted, so its state now never
    // shows before its effect.
    prepare?.();
    observer.observe(element);
    stops.push(() => {
      clearTimeout(timer);
      observer.disconnect();
    });
  };
  if (news.rings.length > 0) {
    whenSeen(root.querySelector('.siege-rings'), {
      share: 1,
      prepare: () => crosses(root, news.rings).forEach(hide),
      restore: () => crosses(root, news.rings).forEach(unhide),
      then: () => fxRings(root, news.rings),
    });
  }
  if (news.rows.length > 0) {
    whenSeen(root.querySelector('.siege-field-card .siege-field'), {
      share: 0.85,
      prepare: () => sectionsAt(root, news.rows, 'from'),
      restore: () => sectionsAt(root, news.rows, 'to'),
      then: () => fxSections(root, news.rows),
    });
    whenSeen(root.querySelector('.siege-result-list'), { share: 0.6, then: () => fxResultRows(root) });
  }
  if (news.end) whenSeen(root.querySelector('.siege-end'), { share: 0.8, then: () => fxEnd(root, news.end) });
  if (news.hall) whenSeen(root.querySelector('.siege-hall-outcome'), { share: 1, then: () => fxHall(root, news.hall) });
  return () => stops.forEach((stop) => stop());
}

// The part of the screen the page shows in: under the top bar and, on a
// phone, over the menu fixed at the screen's foot (CSS pixels off its top
// and bottom).
function screenRoom() {
  const bar = document.querySelector('#topbar');
  const top = bar ? Math.max(0, Math.round(bar.getBoundingClientRect().bottom)) : 0;
  const menu = [...document.querySelectorAll('.nav')].find((one) => !one.hidden && getComputedStyle(one).position === 'fixed' && one.getBoundingClientRect().top > window.innerHeight / 2);
  const bottom = menu ? Math.max(0, Math.round(window.innerHeight - menu.getBoundingClientRect().top)) : 0;
  return { top, bottom };
}

// A thing hidden till its effect draws it, and shown again.
const hide = (element) => element && (element.style.opacity = '0');
const unhide = (element) => element && (element.style.opacity = '');

// The crosses of the rings fallen since (by their numbers).
const crosses = (root, numbers) => numbers.map((number) => root.querySelectorAll('.siege-rings .siege-ring')[number - 1]?.querySelector('svg')).filter(Boolean);

// The last turn's sections on the field as they stood before it (`when`
// 'from': each bar and its number at their durability then, a section's
// word of being taken hidden) or as they stand now ('to').
function sectionsAt(root, rows, when) {
  for (const row of rows) {
    const tag = tagOf(root, row.section);
    if (!tag) continue;
    const bar = tag.querySelector('.siege-tag-fill');
    if (bar) bar.style.width = `${row[when]}%`;
    const number = tag.querySelector('.siege-tag-percent');
    if (number) number.textContent = `${Math.round(row[when])}%`;
    if (row.outcome === 'broken') (when === 'from' ? hide : unhide)(tag.querySelector('.siege-tag-state'));
  }
}

function readMark(key) {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function writeMark(key, mark) {
  try {
    localStorage.setItem(key, JSON.stringify(mark));
  } catch {
    // Without storage the news play on every look.
  }
}

// The last turn's sections on the field: hit, taken or repaired, each bar
// moving from where it stood before the turn, one section after another.
// Every change on a tag is set from the start with its delay, so the tag
// shows how it stood until its turn comes.
function fxSections(root, rows) {
  const field = root.querySelector('.siege-field-card .siege-field');
  play(field, async ({ run, layer, sparks }) => {
    rows.forEach((row, index) => {
      const lag = index * 220;
      const tag = tagOf(root, row.section);
      if (!tag) return;
      const at = spot(tag, layer);
      const bar = tag.querySelector('.siege-tag-fill');
      if (bar) run.animate(bar, [{ width: `${row.from}%` }, { width: `${row.from}%`, offset: 0.15 }, { width: `${row.to}%` }], { duration: 820, delay: lag, easing: EASE_OUT, fill: 'backwards' });
      countTo(run, tag.querySelector('.siege-tag-percent'), row.from, row.to, { duration: 700, delay: lag + 120, format: (value) => `${Math.round(value)}%` });
      if (row.outcome === 'repair') {
        glow(run, tag, 'leaf', 900, { delay: lag });
        after(run, lag, () => sparks.burst({ x: at.x, y: at.y, count: 14, colors: SPECKS.leaf, angle: -Math.PI / 2, spread: Math.PI / 3, speed: [20, 70], life: [520, 900], sizes: [2, 3], gravity: -70, drag: 1.5 }));
        return;
      }
      const broken = row.outcome === 'broken';
      const word = broken && tag.querySelector('.siege-tag-state');
      if (word) stamp(run, word, { delay: lag + 180 });
      shake(run, tag, broken ? 5 : 3, { duration: broken ? 460 : 360, delay: lag });
      glow(run, tag, 'danger', broken ? 1000 : 700, { delay: lag });
      if (broken) ring(run, layer, at, 'danger', Math.max(at.width, at.height), { grow: 2.2, delay: lag });
      after(run, lag, () => {
        sparks.burst({ x: at.x, y: at.y, count: broken ? 12 : 16, colors: SPECKS.hit, spread: Math.PI, speed: [60, 170], life: [240, 480], sizes: [1.5, 2.5], gravity: 200, shape: 'streak' });
        if (broken) sparks.burst({ x: at.x, y: at.y + at.height / 2, count: 22, colors: SPECKS.dust, angle: -Math.PI / 2, spread: Math.PI / 1.7, speed: [60, 170], life: [420, 760], sizes: [2, 4], gravity: 420 });
      });
    });
    await run.wait((rows.length - 1) * 220 + 1100);
  });
}

// The turn's results on their list: each outcome lit one after the other,
// in red where a section was hit or taken, in green where repaired.
function fxResultRows(root) {
  const list = root.querySelector('.siege-result-list');
  play(list.closest('.card'), async ({ run }) => {
    const rows = [...list.querySelectorAll('.siege-result')];
    rows.forEach((row, index) => {
      const chip = row.querySelector('.siege-result-outcome');
      if (!chip || row.classList.contains('siege-result--held')) return;
      const tone = row.classList.contains('siege-result--repair') ? 'leaf' : 'danger';
      glow(run, chip, tone, 700, { delay: index * 140 });
      run.animate(chip, [{ scale: 1 }, { scale: 1.12, offset: 0.3 }, { scale: 1 }], { duration: 420, delay: index * 140, easing: EASE_OUT });
    });
    await run.wait(rows.length * 140 + 700);
  });
}

// The rings fallen since (by their numbers) crossed out one by one, then
// the ring under attack now lit; each cross hidden from the start until its
// ring's turn.
function fxRings(root, numbers) {
  const list = root.querySelector('.siege-rings');
  play(list.closest('.card'), async ({ run, layer, sparks }) => {
    const items = [...list.querySelectorAll('.siege-ring')];
    numbers.forEach((number, index) => {
      const item = items[number - 1];
      if (!item) return;
      const lag = index * 320;
      const at = spot(item, layer);
      shake(run, item, 3, { duration: 320, delay: lag });
      glow(run, item, 'danger', 700, { delay: lag });
      const cross = item.querySelector('svg');
      if (cross) run.animate(cross, [{ opacity: 0, scale: 0, rotate: '-90deg' }, { opacity: 1, scale: 1.5, rotate: '0deg', offset: 0.6 }, { opacity: 1, scale: 1, rotate: '0deg' }], { duration: 460, delay: lag, easing: EASE_OUT, fill: 'backwards' });
      after(run, lag, () => sparks.burst({ x: at.x, y: at.y + at.height / 2, count: 14, colors: SPECKS.dust, angle: -Math.PI / 2, spread: Math.PI / 1.8, speed: [40, 120], life: [360, 640], sizes: [2, 3], gravity: 360 }));
    });
    const next = list.querySelector('.siege-ring--now');
    const lag = numbers.length * 320;
    if (next) {
      const at = spot(next, layer);
      glow(run, next, 'gold', 1000, { delay: lag });
      run.animate(next, [{ scale: 1 }, { scale: 1.08, offset: 0.35 }, { scale: 1 }], { duration: 520, delay: lag, easing: EASE_OUT });
      after(run, lag, () => sparks.burst({ x: at.x, y: at.y, count: 12, colors: SPECKS.gold, spread: Math.PI, speed: [40, 110], life: [320, 560], sizes: [1.5, 2.5], gravity: 0, drag: 3 }));
    }
    await run.wait(lag + 1000);
  });
}

// Gold thrown up over a card's head (`at`, its title's line in the layer)
// for a win, dust falling from its top edge for a loss: in its top part,
// which shows even where the card runs on under the screen's foot.
function outcomeSpecks(layer, sparks, outcome, at) {
  const width = layer.clientWidth;
  if (outcome === 'win') {
    for (const share of [0.2, 0.5, 0.8]) {
      sparks.burst({ x: width * share, y: at.y, count: 14, colors: SPECKS.gold, angle: -Math.PI / 2, spread: Math.PI / 2.2, speed: [110, 220], life: [520, 860], sizes: [2, 3.5], gravity: 420, drag: 1 });
    }
    return;
  }
  for (const share of [0.1, 0.3, 0.5, 0.7, 0.9]) {
    sparks.burst({ x: width * share, y: 0, count: 5, colors: SPECKS.dust, angle: Math.PI / 2, spread: Math.PI / 8, speed: [20, 60], life: [700, 1100], sizes: [2, 3], gravity: 110, drag: 1 });
  }
}

// The siege's end on its card: its title swelling, gold thrown up over it
// and a light passing over the card for a win, dust falling over it for a
// loss.
function fxEnd(root, outcome) {
  const card = root.querySelector('.siege-end');
  play(card, async ({ run, layer, sparks }) => {
    const title = card.querySelector('.card-title');
    if (title) swell(run, title, outcome === 'win' ? 1.1 : 1.05, 620, { origin: 'left center' });
    if (outcome === 'win') {
      glow(run, card, 'gold', 1200);
      sweep(run, layer, { x: layer.clientWidth / 2, y: layer.clientHeight / 2, width: layer.clientWidth, height: layer.clientHeight }, 'gold', { delay: 120 });
    }
    outcomeSpecks(layer, sparks, outcome, title ? spot(title, layer) : { y: 24 });
    await run.wait(1300);
  });
}

// The Sala Narad's last duels: their outcome swelling and lit, with gold
// for a win and dust for a loss.
function fxHall(root, outcome) {
  const line = root.querySelector('.siege-hall-outcome');
  play(line.closest('.card'), async ({ run, layer, sparks }) => {
    const at = spot(line, layer);
    swell(run, line, 1.12, 620);
    if (outcome === 'win') {
      ring(run, layer, at, 'gold', at.height * 2, { grow: 2.4 });
      sparks.burst({ x: at.x, y: at.y, count: 26, colors: SPECKS.gold, angle: -Math.PI / 2, spread: Math.PI / 1.5, speed: [90, 210], life: [420, 760], sizes: [2, 3.5], gravity: 260 });
    } else sparks.burst({ x: at.x, y: at.y - at.height / 2, count: 18, colors: SPECKS.dust, angle: Math.PI / 2, spread: Math.PI / 2, speed: [20, 70], life: [500, 900], sizes: [2, 3], gravity: 160 });
    await run.wait(1000);
  });
}

// --- The Podbój ------------------------------------------------------------

// The effect of a strike or a duel (strikeEffect, duelEffect, with its
// territory's copy `copy` and, for a duel, its echo `echo`) on that copy in
// `container`, the sheet or the panel showing its territory.
export function fxConquestTerritory(container, effect) {
  if (!moving() || !effect) return;
  const copy = container?.querySelectorAll('.conquest-copy')[effect.copy];
  if (!copy) return;
  const focus =
    effect.kind === 'capture'
      ? copy.querySelector('.conquest-copy-head')
      : effect.kind === 'strike' || effect.kind === 'undercut'
        ? copy.querySelector('.conquest-guardian')
        : copy.querySelectorAll('.conquest-echo')[effect.echo ?? -1];
  if (focus) bringIntoSight(focus);
  if (effect.kind === 'strike' || effect.kind === 'undercut') fxStrike(copy, effect);
  else if (effect.kind === 'capture') fxCapture(copy);
  else fxEcho(copy, effect);
}

// A Cios (gold, one cut) or a Podcięcie (blue, two quick parallel cuts) on
// the guardian, the damage over it and its bar draining, its HP counted
// down; the bar, what it lost and the character's podcięcie set from the
// start with their delays.
function fxStrike(copy, effect) {
  const art = copy.querySelector('.conquest-guardian-art');
  if (!art) return;
  const undercut = effect.kind === 'undercut';
  const HIT = 120;
  play(copy, async ({ run, layer, sparks }) => {
    const at = spot(art, layer);
    const bar = copy.querySelector('.conquest-bar .meter-fill');
    const track = copy.querySelector('.conquest-bar .meter-track');
    if (bar && track && effect.from > effect.to) {
      // What the strike took off, lit, fading as the bar drains to it.
      const line = spot(track, layer);
      const lost = put(layer, h('span', { class: 'gfx-lost' }), { x: line.x - line.width / 2 + line.width * effect.to, y: line.y - line.height / 2 });
      lost.style.width = `${Math.max(2, Math.round(line.width * (effect.from - effect.to)))}px`;
      lost.style.height = `${Math.round(line.height)}px`;
      run.animate(lost, [{ opacity: 0 }, { opacity: 0.95, offset: 0.08 }, { opacity: 0.95, offset: 0.35 }, { opacity: 0 }], { duration: 900, delay: HIT, easing: 'ease-out', fill: 'both' });
      run.animate(bar, [{ width: percent(effect.from) }, { width: percent(effect.from), offset: 0.25 }, { width: percent(effect.to) }], { duration: 900, delay: HIT, easing: EASE_OUT, fill: 'backwards' });
      // Its HP counted down with it, in the line as the page words it.
      const value = copy.querySelector('.conquest-bar .meter-value');
      const now = formatNumber(effect.hp.to);
      const words = value?.textContent ?? '';
      if (words.includes(now)) countTo(run, value, effect.hp.from, effect.hp.to, { duration: 680, delay: HIT + 225, format: (hp) => words.replace(now, formatNumber(Math.round(hp))) });
    }
    const mark = undercut && copy.querySelector('.guild-undercut--own');
    if (mark) stamp(run, mark, { delay: HIT + 380, from: 1.4 });
    cut(run, layer, at, { length: at.width * 1.35, angle: undercut ? 14 : -40, tone: undercut ? 'system' : 'gold', double: undercut });
    await run.wait(HIT);
    shake(run, art, undercut ? 3 : 5, { duration: 400 });
    glow(run, art, undercut ? 'system' : 'danger', 620);
    const sprite = art.firstElementChild;
    if (sprite) run.animate(sprite, [{ filter: 'brightness(1)' }, { filter: 'brightness(2.6)', offset: 0.12 }, { filter: 'brightness(1)' }], { duration: 420 });
    sparks.burst({ x: at.x, y: at.y, count: 18, colors: undercut ? SPECKS.system : SPECKS.hit, angle: undercut ? 0 : -Math.PI / 4, spread: Math.PI / 1.6, speed: [80, 200], life: [240, 480], sizes: [1.5, 2.5], gravity: 120, shape: 'streak' });
    floatNumber(run, layer, damageSpot(copy, layer, at), `−${formatNumber(effect.damage)}`, undercut ? 'system' : 'danger', { rise: 16 });
    await run.wait(1050);
  });
}

// Where a strike's damage rises (for floatNumber, from its width): beside
// the guardian, in its name's line just past its words, where it covers
// nothing; at the card's right edge at most (on a narrow phone over the
// name's end).
function damageSpot(copy, layer, at) {
  return (width) => {
    const who = copy.querySelector('.conquest-guardian-who');
    const name = copy.querySelector('.conquest-guardian-name');
    if (!who || !name) return { x: at.x, y: at.y - at.height * 0.15 };
    const words = spot(who, layer);
    return { x: words.x + words.width / 2 + 12 + width / 2, y: spot(name, layer).y };
  };
}

// Where a taken territory's banner lands: in its copy's head line just past
// its words (its name and, on the same line, its new holder), where it
// covers nothing; at the card's right edge at most.
function bannerSpot(copy, layer) {
  const title = copy.querySelector('.conquest-copy-title');
  const holder = copy.querySelector('.conquest-holder');
  if (!title) return { x: layer.clientWidth - 22, y: 22 };
  const line = spot(title, layer);
  const beside = holder && Math.abs(spot(holder, layer).y - line.y) < 6 ? spot(holder, layer) : line;
  return { x: Math.min(beside.x + beside.width / 2 + 26, layer.clientWidth - 22), y: Math.max(22, line.y) };
}

// A territory taken: its banner dropping onto its copy in gold, and the
// copy lit as the guild's.
function fxCapture(copy) {
  play(copy, async ({ run, layer, sparks }) => {
    const pip = copy.querySelector('.conquest-copy-head .conquest-pip');
    const holder = copy.querySelector('.conquest-holder');
    const place = bannerSpot(copy, layer);
    if (holder) run.animate(holder, [{ opacity: 0, translate: '10px 0' }, { opacity: 1, translate: '0 0' }], { duration: 380, delay: 620, easing: EASE_OUT, fill: 'backwards' });
    if (pip) stamp(run, pip, { delay: 1240, from: 2.4, duration: 380 });
    const banner = put(layer, h('span', { class: 'gfx-banner' }, landBannerArt(40) ?? icon('banner', { size: 32 })), place);
    run.animate(
      banner,
      [
        { opacity: 0, transform: 'translateY(-70px) scale(1.1)' },
        { opacity: 1, transform: 'translateY(4px) scale(1)', offset: 0.3 },
        { opacity: 1, transform: 'translateY(-3px) scale(1)', offset: 0.4 },
        { opacity: 1, transform: 'translateY(0) scale(1)', offset: 0.5 },
        { opacity: 1, transform: 'translateY(0) scale(1)', offset: 0.78 },
        { opacity: 0, transform: 'translateY(0) scale(0.3)' },
      ],
      { duration: 1400, easing: 'ease-out', fill: 'both' },
    );
    await run.wait(420);
    ring(run, layer, place, 'gold', 44, { grow: 2.6 });
    ring(run, layer, place, 'gold', 44, { grow: 2.6, delay: 200 });
    sparks.burst({ x: place.x, y: place.y + 12, count: 24, colors: SPECKS.gold, angle: -Math.PI / 2, spread: Math.PI / 1.5, speed: [70, 190], life: [420, 760], sizes: [2, 3.5], gravity: 280 });
    glow(run, copy, 'gold', 1100);
    sweep(run, layer, { x: layer.clientWidth / 2, y: layer.clientHeight / 2, width: layer.clientWidth, height: layer.clientHeight }, 'gold', { delay: 100 });
    await run.wait(1100);
  });
}

// An echo broken in a duel: cut, shaken and greyed, its "złamane" stamped
// on (its colour and the stamp set from the start, so the echo shows as it
// stood until the cut); or an echo that stood: lit in blue.
function fxEcho(copy, effect) {
  const echo = copy.querySelectorAll('.conquest-echo')[effect.echo ?? -1];
  const face = echo?.querySelector('.conquest-echo-face');
  if (!face) return;
  const HIT = 120;
  play(copy, async ({ run, layer, sparks }) => {
    const at = spot(face, layer);
    if (effect.kind === 'broken') {
      run.animate(face, [{ filter: 'grayscale(0) brightness(1)' }, { filter: 'grayscale(0) brightness(1.9)', offset: 0.1 }, { filter: 'grayscale(0) brightness(1)', offset: 0.35 }, { filter: 'grayscale(1) brightness(0.7)' }], { duration: 800, delay: HIT, easing: 'ease-out', fill: 'backwards' });
      const badge = echo.querySelector('.conquest-echo-broken');
      if (badge) stamp(run, badge, { delay: HIT + 320, from: 1.4, origin: 'right center' });
      cut(run, layer, at, { length: at.width * 1.5, angle: -38, tone: 'gold' });
      await run.wait(HIT);
      shake(run, face, 4, { duration: 380 });
      sparks.burst({ x: at.x, y: at.y, count: 16, colors: SPECKS.hit, spread: Math.PI, speed: [60, 160], life: [240, 460], sizes: [1.5, 2.5], gravity: 120, shape: 'streak' });
      sparks.burst({ x: at.x, y: at.y + at.height / 2, count: 16, colors: SPECKS.dust, angle: -Math.PI / 2, spread: Math.PI / 1.8, speed: [40, 130], life: [400, 700], sizes: [2, 3], gravity: 380 });
    } else {
      glow(run, face, 'system', 900);
      ring(run, layer, at, 'system', at.width, { grow: 2.2 });
      run.animate(face, [{ scale: 1 }, { scale: 1.12, offset: 0.3 }, { scale: 1 }], { duration: 480, easing: EASE_OUT });
      sparks.burst({ x: at.x, y: at.y, count: 12, colors: SPECKS.system, spread: Math.PI, speed: [40, 110], life: [300, 520], sizes: [1.5, 2.5], gravity: 0, drag: 3 });
    }
    await run.wait(1000);
  });
}

// A territory's place on the Podbój's map lit (`kindId`): gold where the
// guild took it, else where its strike or duel landed, once the fight's
// playback closes away from its territory.
export function fxPlace(root, kindId, tone) {
  if (!moving()) return;
  const place = root.querySelector(`.conquest-place[data-kind="${kindId}"]`);
  const map = place?.closest('.conquest-map');
  if (!map) return;
  play(map, async ({ run, layer, sparks }) => {
    const plate = place.querySelector('.conquest-plate') ?? place;
    const at = spot(place, layer);
    const size = Math.min(at.width, at.height) * 0.8;
    const colors = tone === 'gold' ? SPECKS.gold : SPECKS.hit;
    const glowTone = tone === 'gold' ? 'gold' : 'danger';
    ring(run, layer, at, glowTone, size, { grow: 1.8 });
    ring(run, layer, at, glowTone, size, { grow: 1.8, delay: 260 });
    glow(run, plate, glowTone, 1000);
    sparks.burst({ x: at.x, y: at.y, count: 18, colors, spread: Math.PI, speed: [50, 140], life: [360, 640], sizes: [2, 3], gravity: tone === 'gold' ? 0 : 160, drag: 2.5 });
    for (const pip of plate.querySelectorAll('.conquest-pip--ours')) stamp(run, pip, { delay: 300, from: 2.2, duration: 380 });
    await run.wait(1000);
  });
}

// The picture of a piece out of a chest (chestPieces).
function pieceArt(piece) {
  const art =
    piece.kind === 'gold'
      ? goldArt(28)
      : piece.kind === 'resource'
        ? resourceArt(piece.id, 28)
        : piece.kind === 'scroll'
          ? scrollArt(piece.id, 28)
          : piece.kind === 'herb'
            ? herbSprite(piece.id)
            : piece.kind === 'mineral'
              ? mineralSprite(piece.id)
              : piece.kind === 'pantry'
                ? pantrySprite(piece.id)
                : materialSprite(piece.id);
  return art ?? icon('pouch', { size: 20 });
}

// A chest of a hold opened (`goods`, what it held): the chest dropping in
// beside the Skrzynie's title, shaking and bursting open, the pieces flying
// out of it, and the words of what it held coming in.
export function fxConquestChest(root, goods) {
  if (!moving()) return;
  const card = root.querySelector('.conquest-summary');
  const title = card?.querySelector('.conquest-chests .conquest-subtitle');
  const line = card?.querySelector('.conquest-opened');
  if (!title || !line) return;
  play(card, async ({ run, layer, sparks }) => {
    const head = spot(title, layer);
    const at = { x: Math.round(layer.clientWidth * 0.72), y: head.y - 2 };
    const chest = put(layer, h('span', { class: 'gfx-chest' }, materialSprite('chest') ?? icon('pouch', { size: 28 })), at);
    run.animate(line, [{ opacity: 0, translate: '0 6px' }, { opacity: 1, translate: '0 0' }], { duration: 420, delay: 760, easing: EASE_OUT, fill: 'backwards' });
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
    // The pieces fan out along the title's line, past its words, where they
    // cover nothing.
    const pieces = chestPieces(goods);
    const words = document.createRange();
    words.selectNodeContents(title);
    const from = words.getBoundingClientRect().right - layer.getBoundingClientRect().left + 20;
    const to = layer.clientWidth - 17;
    const step = Math.max(0, Math.min(34, (to - from) / Math.max(1, pieces.length - 1)));
    const span = step * (pieces.length - 1);
    const middle = Math.min(Math.max(at.x, from + span / 2), to - span / 2);
    pieces.forEach((piece, index) => {
      const element = put(layer, h('span', { class: 'gfx-loot' }, pieceArt(piece)), at);
      const off = index - (pieces.length - 1) / 2;
      const dx = Math.round(middle + off * step - at.x);
      const dy = Math.round(-8 + Math.abs(off) * 2);
      run.animate(
        element,
        [
          { opacity: 0, transform: 'translate(0, 0) scale(0.4)' },
          { opacity: 1, transform: `translate(${dx}px, ${dy}px) scale(1.1)`, offset: 0.4 },
          { opacity: 1, transform: `translate(${dx}px, ${dy - 3}px) scale(1)`, offset: 0.7 },
          { opacity: 0, transform: `translate(${dx}px, ${dy - 7}px) scale(0.9)` },
        ],
        { duration: 1000, delay: index * 70, easing: EASE_OUT, fill: 'both' },
      );
    });
    await run.wait(1000 + pieces.length * 70);
  });
}
