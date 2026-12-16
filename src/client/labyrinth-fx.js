// Mock-ups of the Labirynt's effects and looks (#390) for the author's
// review page (the author, 16.12.2026: „Daj propozycje animacji różnych w
// Labiryncie i poprawienia jego wyglądu jeszcze bardziej, by wyglądał
// jeszcze bardziej efektownie”). Each proposal is on by its number in this
// browser's 'lab390' (a list such as "1879,1883", or "all"); in the game
// none is. The effects play with the game's animations on only (motion.js)
// and never take a tap; the looks change the board's styles only.
//
//   1879 the hall alive: mist, the System's motes, the guardian breathing
//   1880 through the door: the Sala prób's picture opens into the board
//   1881 the level from above: the view from the guardian down to the party
//   1882 the way walked: a trail of light, the view after the party, dust
//   1883 a fight won (the creature cut and shattered) or lost (the System
//        takes the party out)
//   1884 a treasure: the chest bursts, its gold flies into the purse
//   1885 a spring: ripples and bubbles, the party's bars filling
//   1886 an altar: a beam of light, the blessings dealt, the one taken flying
//        to its button
//   1887 a guardian beaten: it shatters, the level's banner over the board
//   1888 stone roads; 1889 the guardian's gate; 1890 the rooms' own lights;
//   1891 a frame and torches round the board

import { labyrinthArt, monsterSprite, roomPlaceholder } from './art.js';
import { h, icon } from './dom.js';
import { formatShort } from './format.js';
import { EASE_IN, EASE_OUT, SPECKS, countTo, cut, flyBits, play, put, ring, shake, spot, stamp, swell } from './fx-kit.js';
import { t } from './i18n.js';
import { motionOn } from './motion.js';

const KEY = 'lab390';

// A proposal on in this browser (its look, or its effect with the game's
// animations off too).
export function labLook(number) {
  try {
    const list = String(localStorage.getItem(KEY) ?? '')
      .split(',')
      .map((one) => one.trim());
    return list.includes('all') || list.includes(String(number));
  } catch {
    return false;
  }
}

// An effect's proposal on, with the game's animations on.
export const labFx = (number) => labLook(number) && motionOn();

const LEAF = ['#e4f2c9', '#a7c47f', '#7fd08a'];
const WATER = ['#e6fbff', '#9fe4f5', '#5fc3e6', '#3f8fc0'];
const easeInOut = (share) => (share < 0.5 ? 2 * share * share : 1 - (-2 * share + 2) ** 2 / 2);

// A gain rising over `at` and fading (as fx-kit's floatNumber), with a
// picture before its words.
function floatGain(run, layer, at, art, text, tone, { rise = 34, delay = 0 } = {}) {
  const gain = put(layer, h('span', { class: `gfx-number gfx-number--${tone} lab-fx-gain` }, art, h('span', { text })), at);
  const half = gain.offsetWidth * 0.62 + 4;
  gain.style.left = `${Math.round(Math.min(Math.max(at.x, half), layer.clientWidth - half))}px`;
  const up = (share) => `${-Math.round(rise * share)}px`;
  return run.animate(
    gain,
    [
      { opacity: 0, transform: 'translateY(6px) scale(0.6)' },
      { opacity: 1, transform: `translateY(${up(0.31)}) scale(1.2)`, offset: 0.18 },
      { opacity: 1, transform: `translateY(${up(0.62)}) scale(1)`, offset: 0.7 },
      { opacity: 0, transform: `translateY(${up(1)}) scale(1)` },
    ],
    { duration: 1300, delay, easing: EASE_OUT, fill: 'both' },
  );
}

// --- 1879: the hall alive ----------------------------------------------------

// Mist drifting over the floor, under the rooms.
export function ambientMist(hell) {
  if (!labFx(1879)) return null;
  return h(
    'div',
    { class: `lab-ambient${hell ? ' lab-ambient--hell' : ''}`, 'aria-hidden': 'true' },
    h('span', { class: 'lab-mist lab-mist--1' }),
    h('span', { class: 'lab-mist lab-mist--2' }),
    h('span', { class: 'lab-mist lab-mist--3' }),
  );
}

// The System's motes (the Piekielny's embers) floating up over the rooms,
// spread by a fixed pattern.
export function ambientMotes(hell) {
  if (!labFx(1879)) return null;
  const count = hell ? 40 : 34;
  return h(
    'div',
    { class: `lab-motes${hell ? ' lab-motes--hell' : ''}`, 'aria-hidden': 'true' },
    Array.from({ length: count }, (unused, index) => {
      const mote = h('span', { class: 'lab-mote' });
      mote.style.setProperty('--x', `${(index * 37 + 11) % 100}%`);
      mote.style.setProperty('--y', `${(index * 53 + 7) % 100}%`);
      mote.style.setProperty('--d', `${(5 + (index % 5) * 1.3).toFixed(1)}s`);
      mote.style.setProperty('--delay', `${(-((index * 0.77) % 7)).toFixed(2)}s`);
      mote.style.setProperty('--s', `${2 + (index % 3)}px`);
      mote.style.setProperty('--sway', `${(index % 2 ? 1 : -1) * (6 + (index % 4) * 3)}px`);
      return mote;
    }),
  );
}

// --- 1880: through the door ---------------------------------------------------

// The door in the Sala prób's picture of the Labirynt (labyrinth.png, 192×96:
// the lit way in between the two lamps), as parts of its width and height.
const DOOR = [0.5, 0.62];

// The board once it is on the page (the route renders it a moment after the
// hash changes), or null after `ms`. The board „Wczytywanie…” stands in for
// it until the answer comes, and then gives way to it: not that one.
function boardSoon(ms) {
  const end = performance.now() + ms;
  return new Promise((done) => {
    const look = () => {
      const board = document.querySelector('.lab-board');
      const ready = board && !board.querySelector(':scope > p.lab-board-message');
      if (ready || performance.now() > end) done(ready ? board : null);
      else requestAnimationFrame(look);
    };
    look();
  });
}

// The picture leaves its card and fills the screen's width over a darkening
// ground, the eye goes on towards its door as the door lights up, and the
// board opens out of the door in a ring of the System's light (red in the
// hell Labirynt).
export function diveIn(head, go) {
  const box = head.getBoundingClientRect();
  const [wide, high] = [window.innerWidth, window.innerHeight];
  const hell = Boolean(head.closest('.labyrinth-hero--hell'));
  const art = h('div', { class: 'lab-dive-art' });
  art.style.backgroundImage = getComputedStyle(head).getPropertyValue('--place-art').trim();
  Object.assign(art.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
  const light = h('div', { class: 'lab-dive-light' });
  const veil = h('div', { class: `lab-dive${hell ? ' lab-dive--hell' : ''}`, 'aria-hidden': 'true' }, art, light);
  document.body.append(veil);
  // The door to the middle of the screen, the picture as wide as the screen,
  // then on in, at most so far that a pixel of it stays a few screen pixels.
  const shift = `${wide / 2 - (box.left + DOOR[0] * box.width)}px ${high / 2 - (box.top + DOOR[1] * box.height)}px`;
  const fill = Math.max(1, wide / box.width);
  const timing = { duration: 1100, easing: 'cubic-bezier(0.55, 0, 0.35, 1)', fill: 'forwards' };
  veil.animate([{ backgroundColor: 'rgba(5, 8, 10, 0)' }, { backgroundColor: 'rgba(5, 8, 10, 1)', offset: 0.4 }, { backgroundColor: 'rgba(5, 8, 10, 1)' }], timing);
  const zoom = art.animate(
    [
      { opacity: 0.6, translate: '0 0', scale: '1' },
      { opacity: 1, offset: 0.12 },
      { opacity: 1, translate: shift, scale: `${fill}`, offset: 0.42 },
      { opacity: 1, translate: shift, scale: `${fill * 2.4}` },
    ],
    timing,
  );
  light.animate(
    [
      { opacity: 0, scale: '0.2' },
      { opacity: 0, scale: '0.2', offset: 0.4 },
      { opacity: 0.7, scale: '1' },
    ],
    timing,
  );
  // The board renders under the picture while the eye nears the door; while
  // its answer is on the way the eye goes on, slowly, so that nothing stops.
  setTimeout(go, 800);
  const done = () => veil.remove();
  const nearer = { duration: 2400, easing: 'linear', fill: 'forwards' };
  zoom.finished.then(() => art.animate([{ scale: `${fill * 2.4}` }, { scale: `${fill * 2.8}` }], nearer), () => {});
  Promise.all([zoom.finished.catch(() => {}), boardSoon(3000)]).then(([, board]) => {
    if (!board) {
      veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: 'forwards' }).finished.then(done, done);
      return;
    }
    // The board opens out of the door: a growing circle of it over the
    // picture, its rim a ring of light.
    const reach = 0.75 * Math.hypot(wide, high) / Math.SQRT2;
    const rim = h('div', { class: `lab-dive-ring${hell ? ' lab-dive--hell' : ''}`, 'aria-hidden': 'true' });
    Object.assign(rim.style, { width: `${reach * 2}px`, height: `${reach * 2}px`, marginLeft: `${-reach}px`, marginTop: `${-reach}px` });
    document.body.append(rim);
    const open = { duration: 700, easing: 'cubic-bezier(0.45, 0, 0.25, 1)' };
    board.animate([{ clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(75% at 50% 50%)' }], { ...open, fill: 'backwards' });
    veil.style.zIndex = '44';
    const scale = Number.parseFloat(getComputedStyle(art).scale) || fill * 2.4;
    art.animate([{ scale: `${scale}` }, { scale: `${scale * 1.3}` }], { ...open, fill: 'forwards' });
    rim.animate([{ scale: '0', opacity: 1 }, { scale: '0.8', opacity: 1, offset: 0.8 }, { scale: '1', opacity: 0 }], { ...open, fill: 'forwards' }).finished.then(
      () => {
        rim.remove();
        done();
      },
      () => {
        rim.remove();
        done();
      },
    );
  });
}

// --- 1881: the level from above ---------------------------------------------

const introKey = (key) => `lab390-intro:${key}`;

// Not yet shown for this level today (`key`: the character, the day, the
// level).
export function introDue(key) {
  if (!labFx(1881)) return false;
  try {
    return localStorage.getItem(introKey(key)) === null;
  } catch {
    return true;
  }
}

// The view from the top of the hall (its guardian) down to the party,
// `target` the board's scroll there; the rooms coming up out of the dark
// row by row as it passes over them, the roads lit after them, the party
// stepping out of the way in. `gate` holds it back (a guardian's end first).
export async function flyOver({ key, box, floor, target, gate = null }) {
  try {
    localStorage.setItem(introKey(key), '1');
  } catch {
    // Without storage it plays on every look.
  }
  const tiles = [...floor.querySelectorAll('.lab-tile')];
  const roads = floor.querySelector('.lab-roads');
  const door = floor.querySelector('.lab-entrance');
  const party = floor.querySelector('.lab-party');
  const parts = [...tiles, roads, door, party].filter(Boolean);
  for (const part of parts) part.style.opacity = '0';
  box.scrollTop = 0;
  if (gate) await gate;
  if (!box.isConnected) return;
  const tops = [...new Set(tiles.map((tile) => parseFloat(tile.style.top)))].sort((a, b) => a - b);
  const duration = Math.max(1200, Math.min(2800, tops.length * 240));
  const from = box.scrollTop;
  const travel = target - from;
  tops.forEach((top, index) => {
    const delay = (index / Math.max(1, tops.length - 1)) * duration * 0.82;
    for (const tile of tiles.filter((one) => parseFloat(one.style.top) === top)) {
      tile.style.opacity = '';
      tile.animate(
        [
          { opacity: 0, translate: '0 22px', filter: 'brightness(2.4)' },
          { opacity: 1, translate: '0 -3px', filter: 'brightness(1.4)', offset: 0.7 },
          { opacity: 1, translate: '0 0', filter: 'brightness(1)' },
        ],
        { duration: 460, delay, easing: EASE_OUT, fill: 'backwards' },
      );
    }
  });
  if (roads) {
    roads.style.opacity = '';
    roads.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 900, delay: duration * 0.3, easing: 'ease-out', fill: 'backwards' });
  }
  await new Promise((resolve) => {
    const start = performance.now();
    const step = (time) => {
      const share = Math.min(1, (time - start) / duration);
      box.scrollTop = from + travel * easeInOut(share);
      if (share < 1 && box.isConnected) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
  if (door) {
    door.style.opacity = '';
    door.animate([{ opacity: 0, scale: '0.3' }, { opacity: 1, scale: '1.35', offset: 0.6 }, { opacity: 1, scale: '1' }], { duration: 520, easing: EASE_OUT });
  }
  if (party) {
    party.style.opacity = '';
    await party.animate(
      [
        { opacity: 0, filter: 'brightness(3)', translate: '0 12px' },
        { opacity: 1, filter: 'brightness(1)', translate: '0 0' },
      ],
      { duration: 560, delay: 220, easing: EASE_OUT, fill: 'backwards' },
    ).finished.catch(() => {});
  }
}

// --- 1882: the way walked ----------------------------------------------------

// The board's scroll glided to `to` in `duration` ms (the view after the
// party as it walks).
export function glideScroll(box, to, duration) {
  const from = box.scrollTop;
  if (Math.abs(to - from) < 2) {
    box.scrollTop = to;
    return;
  }
  const start = performance.now();
  const step = (time) => {
    const share = Math.min(1, (time - start) / duration);
    box.scrollTop = from + (to - from) * easeInOut(share);
    if (share < 1 && box.isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// A trail of the System's light along the road walked, drawn as the party
// walks it (`from` and `to` as [x %, y %] of the floor) and fading after;
// on arrival a ring of light on the platform and dust at the feet.
export function walkTrail(floor, from, to, duration) {
  const width = floor.offsetWidth;
  const height = floor.offsetHeight;
  const [x1, y1, x2, y2] = [(from[0] / 100) * width, (from[1] / 100) * height, (to[0] / 100) * width, (to[1] / 100) * height];
  const trail = h('span', { class: 'lab-trail', 'aria-hidden': 'true' });
  trail.style.left = `${x1}px`;
  trail.style.top = `${y1}px`;
  trail.style.width = `${Math.hypot(x2 - x1, y2 - y1)}px`;
  trail.style.rotate = `${(Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI}deg`;
  floor.insertBefore(trail, floor.querySelector('.lab-tile'));
  const gone = () => trail.remove();
  trail
    .animate(
      [
        { scale: '0 1', opacity: 1 },
        { scale: '1 1', opacity: 1, offset: duration / (duration + 1100) },
        { scale: '1 1', opacity: 0 },
      ],
      { duration: duration + 1100, easing: 'linear', fill: 'forwards' },
    )
    .finished.then(gone, gone);
  setTimeout(() => {
    if (!floor.isConnected) return;
    const place = h('span', { class: 'lab-fx-spot', 'aria-hidden': 'true' });
    place.style.left = `${x2}px`;
    place.style.top = `${y2}px`;
    floor.append(place);
    play(place, async ({ run, layer, sparks }) => {
      const middle = { x: layer.clientWidth / 2, y: layer.clientHeight * 0.62 };
      const landing = put(layer, h('span', { class: 'lab-landing' }), middle);
      run.animate(landing, [{ opacity: 0.95, scale: '0.3' }, { opacity: 0, scale: '1.7' }], { duration: 650, easing: EASE_OUT, fill: 'both' });
      for (const angle of [Math.PI + 0.25, -0.25]) {
        sparks.burst({ x: middle.x, y: middle.y, count: 12, colors: SPECKS.dust, angle, spread: 0.45, speed: [30, 85], life: [300, 620], sizes: [2, 3.2], gravity: 50 });
      }
      await run.wait(720);
    }).finally(() => place.remove());
  }, duration - 60);
}

// --- 1883–1887: a room's end on the board ------------------------------------

// What a room ended with, on the board (`board`, the .lab-board) once the
// party stands in it, before its sheet: `room` the server's answer, `foe`
// the first creature it had, `before` and `after` the fighters before and
// after it, `levelName` the level a guardian ends. Resolves when done.
export function roomEffect(board, { room, foe = null, before = null, after = null, levelName = '', gold = 0 }) {
  if (!board?.isConnected || !room) return Promise.resolve();
  const type = room.type;
  if (type === 'guardian' && room.won === true && labFx(1887)) return play(board, (fx) => levelCleared(fx, board, foe, levelName));
  if ((type === 'fight' || type === 'elite') && room.won === true && labFx(1883)) return play(board, (fx) => fightWon(fx, board, room, foe));
  if (room.won === false && labFx(1883)) return play(board, (fx) => fightLost(fx, board));
  if (type === 'treasure' && labFx(1884)) return play(board, (fx) => treasure(fx, board, room, gold));
  if (type === 'spring' && labFx(1885)) return play(board, (fx) => spring(fx, board, before, after));
  if (type === 'altar' && labFx(1886)) return play(board, (fx) => altar(fx, board));
  return Promise.resolve();
}

const hereTile = (board) => board.querySelector('.lab-tile--here');

// The creature shown on the platform once more, its blows' cuts, and its
// shattering into sparks; the gold ring and what it gave over it.
async function fightWon({ run, layer, sparks }, board, room, foe) {
  const tile = hereTile(board);
  if (!tile) return;
  const at = spot(tile, layer);
  const size = Math.round(at.width * 0.8);
  const point = { x: at.x, y: at.y - at.height * 0.3 };
  const elite = room.type === 'elite';
  const ghost = put(layer, h('span', { class: `lab-fx-foe${elite ? ' lab-fx-foe--elite' : ''}` }, (foe && monsterSprite(foe.monsterId)) ?? roomPlaceholder(room.type)), point);
  ghost.style.width = `${size}px`;
  ghost.style.height = `${size}px`;
  run.animate(ghost, [{ opacity: 0, scale: '0.7' }, { opacity: 1, scale: '1' }], { duration: 200, easing: EASE_OUT, fill: 'both' });
  await run.wait(230);
  cut(run, layer, point, { length: size * 1.15, angle: -32, tone: 'hit', double: elite });
  shake(run, ghost, 4, { duration: 320 });
  await run.wait(280);
  run.animate(
    ghost,
    [
      { opacity: 1, filter: 'brightness(1)', scale: '1' },
      { opacity: 1, filter: 'brightness(3.2) saturate(0)', scale: '1.06', offset: 0.35 },
      { opacity: 0, filter: 'brightness(3.2) saturate(0)', scale: '1.3' },
    ],
    { duration: 440, easing: EASE_OUT, fill: 'forwards' },
  );
  sparks.burst({ x: point.x, y: point.y, count: elite ? 50 : 34, colors: SPECKS.hit, spread: Math.PI, speed: [60, 220], life: [380, 780], sizes: [2, 4], gravity: 200 });
  sparks.burst({ x: point.x, y: point.y + size * 0.25, count: 16, colors: SPECKS.dust, angle: -Math.PI / 2, spread: Math.PI / 3, speed: [20, 60], life: [600, 1000], sizes: [2, 3], gravity: -30 });
  await run.wait(280);
  ring(run, layer, at, 'gold', at.width * 0.8, { grow: 2.2 });
  const over = { x: at.x, y: at.y - at.height * 0.62 };
  if (room.gains?.xp > 0) floatGain(run, layer, over, icon('star', { size: 16 }), `+${formatShort(room.gains.xp)} XP`, 'system');
  if (room.gains?.gold > 0) floatGain(run, layer, { x: over.x, y: over.y + 26 }, h('span', { class: 'lab-fx-coin' }), `+${formatShort(room.gains.gold)}`, 'gold', { delay: 160 });
  if (room.gains?.shards > 0) floatGain(run, layer, { x: over.x, y: over.y + 52 }, labyrinthArt('shards', 16, icon('core', { size: 14 })), `+${room.gains.shards}`, 'system', { delay: 320 });
  await run.wait(1100);
}

// The board flushed red, the party shaken and taken by the System's light,
// which flies back to the way in.
async function fightLost({ run, layer, sparks }, board) {
  const party = board.querySelector('.lab-party');
  const door = board.querySelector('.lab-entrance');
  const flash = h('span', { class: 'lab-fx-flash' });
  layer.append(flash);
  run.animate(flash, [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 0.55, offset: 0.45 }, { opacity: 0 }], { duration: 1300, easing: 'ease-out', fill: 'both' });
  if (!party) {
    await run.wait(1300);
    return;
  }
  shake(run, party, 5, { duration: 440 });
  await run.wait(440);
  const at = spot(party, layer);
  const body = { x: at.x, y: at.y };
  party.animate([{ opacity: 1, filter: 'brightness(1)' }, { opacity: 0, filter: 'brightness(2.6)' }], { duration: 560, easing: EASE_IN, fill: 'forwards' });
  sparks.burst({ x: body.x, y: body.y, count: 42, colors: SPECKS.system, spread: Math.PI, speed: [30, 120], life: [500, 950], sizes: [2, 3.5], gravity: -80 });
  if (door) {
    const way = spot(door, layer);
    flyBits(run, layer, body, way, SPECKS.system, 12, { delay: 260 });
    await run.wait(900);
    ring(run, layer, way, 'system', Math.max(40, way.width), { grow: 2.4 });
    sparks.burst({ x: way.x, y: way.y, count: 20, colors: SPECKS.system, angle: -Math.PI / 2, spread: Math.PI / 2, speed: [40, 120], life: [300, 620], sizes: [2, 3], gravity: 120 });
  }
  await run.wait(700);
}

// The chest on the platform shaking and bursting open in gold and light,
// its coins flying into the purse in the bar, which counts them in.
async function treasure({ run, layer, sparks }, board, room, gold) {
  const tile = hereTile(board);
  if (!tile) return;
  const at = spot(tile, layer);
  const size = Math.round(at.width * 0.82);
  // Over the heads of the party standing on the room's platform (in front of
  // it, it hid the faces).
  const party = board.querySelector('.lab-party');
  const over = party ? spot(party, layer) : null;
  const point = over ? { x: at.x, y: over.y - over.height / 2 - size * 0.42 } : { x: at.x, y: at.y - at.height * 0.26 };
  const rays = put(layer, h('span', { class: 'lab-fx-rays' }), point);
  rays.style.width = `${size * 2.8}px`;
  rays.style.height = `${size * 2.8}px`;
  const chest = put(layer, h('span', { class: 'lab-fx-chest' }, labyrinthArt('piece-treasure', 64, roomPlaceholder('treasure'))), point);
  chest.style.width = `${size}px`;
  chest.style.height = `${size}px`;
  run.animate(
    chest,
    [
      { opacity: 0, transform: 'translateY(-12px) scale(0.8)' },
      { opacity: 1, transform: 'translateY(0) scale(1)', offset: 0.14 },
      { transform: 'rotate(-9deg)', offset: 0.28 },
      { transform: 'rotate(8deg)', offset: 0.4 },
      { transform: 'rotate(-6deg)', offset: 0.5 },
      { transform: 'rotate(0deg) scale(1)', offset: 0.58 },
      { opacity: 1, transform: 'scale(1.28)', offset: 0.66 },
      { opacity: 1, transform: 'scale(1)', offset: 0.8 },
      { opacity: 0, transform: 'scale(1)' },
    ],
    { duration: 1800, easing: 'ease-out', fill: 'both' },
  );
  await run.wait(1050);
  run.animate(rays, [{ opacity: 0, transform: 'rotate(0deg) scale(0.5)' }, { opacity: 1, transform: 'rotate(25deg) scale(1)', offset: 0.3 }, { opacity: 0, transform: 'rotate(70deg) scale(1.15)' }], { duration: 1400, easing: EASE_OUT, fill: 'both' });
  ring(run, layer, point, 'gold', size, { grow: 2.4 });
  ring(run, layer, point, 'gold', size, { grow: 2.4, delay: 200 });
  sparks.burst({ x: point.x, y: point.y, count: 46, colors: SPECKS.gold, angle: -Math.PI / 2, spread: Math.PI / 2.6, speed: [120, 290], life: [500, 900], sizes: [2, 4], gravity: 430 });
  const purse = board.querySelector('.lab-bar-gold');
  const got = room.gains?.gold ?? 0;
  if (room.gains?.shards > 0) floatGain(run, layer, { x: at.x, y: point.y - size * 0.62 }, labyrinthArt('shards', 16, icon('core', { size: 14 })), `+${room.gains.shards}`, 'system', { delay: 120 });
  if (purse && got > 0) {
    await run.wait(180);
    const to = spot(purse, layer);
    const into = { x: to.x - to.width / 2 + 10, y: to.y };
    flyBits(run, layer, point, into, SPECKS.gold, 14);
    await run.wait(600);
    swell(run, purse, 1.25, 560);
    sparks.burst({ x: into.x, y: into.y, count: 16, colors: SPECKS.gold, spread: Math.PI, speed: [40, 120], life: [260, 520], sizes: [1.5, 3], gravity: 200 });
    countTo(run, purse.querySelector('span:last-child'), Math.max(0, gold - got), gold, { duration: 800, format: (value) => formatShort(Math.round(value)) });
  }
  await run.wait(1000);
}

// Ripples on the spring's water and bubbles rising from it, its healing
// flying to each fighter's bar at the board's foot, which fills.
async function spring({ run, layer, sparks }, board, before, after) {
  const tile = hereTile(board);
  if (!tile) return;
  const at = spot(tile, layer);
  const pool = { x: at.x, y: at.y + at.height * 0.06 };
  for (let index = 0; index < 3; index += 1) {
    const ripple = put(layer, h('span', { class: 'lab-fx-ripple' }), pool);
    ripple.style.width = `${Math.round(at.width * 0.72)}px`;
    ripple.style.height = `${Math.round(at.width * 0.3)}px`;
    run.animate(ripple, [{ opacity: 0.95, scale: '0.3' }, { opacity: 0, scale: '1.9' }], { duration: 950, delay: index * 230, easing: EASE_OUT, fill: 'both' });
  }
  sparks.burst({ x: pool.x, y: pool.y - at.height * 0.15, count: 36, colors: WATER, angle: -Math.PI / 2, spread: Math.PI / 5, speed: [30, 110], life: [700, 1300], sizes: [2, 4], gravity: -30, drag: 1.5 });
  await run.wait(480);
  const share = (fighter) => (fighter?.maxHp > 0 ? Math.max(0, Math.min(1, fighter.hp / fighter.maxHp)) : 0);
  const rows = [...board.querySelectorAll('.lab-dock .labyrinth-fighter')];
  rows.forEach((row, index) => {
    const from = share(before?.[index]);
    const to = share(after?.[index]);
    if (!(to > from) || !row.offsetParent) return;
    const target = spot(row, layer);
    const delay = index * 110;
    flyBits(run, layer, { x: pool.x, y: pool.y - at.height * 0.3 }, target, LEAF, 6, { delay });
    const fill = row.querySelector('.labyrinth-fighter-fill');
    run.animate(
      fill,
      [
        { width: `${from * 100}%`, filter: 'brightness(1)' },
        { width: `${from * 100}%`, filter: 'brightness(1)', offset: 0.35 },
        { width: `${to * 100}%`, filter: 'brightness(2.2)', offset: 0.8 },
        { width: `${to * 100}%`, filter: 'brightness(1)' },
      ],
      { duration: 1300, delay, easing: EASE_OUT, fill: 'backwards' },
    );
    countTo(run, row.querySelector('.labyrinth-fighter-hp'), from * 100, to * 100, { duration: 700, delay: 460 + delay, format: (value) => `${Math.round(value)}%` });
    // Beside the fighter's face, clear of the buttons over the dock.
    floatGain(run, layer, { x: target.x + target.width / 2 + 26, y: target.y - target.height * 0.1 }, null, `+${Math.round((to - from) * 100)}%`, 'leaf', { delay: 520 + delay, rise: 18 });
  });
  await run.wait(1700);
}

// A beam of light coming down on the altar, gold rising from it.
async function altar({ run, layer, sparks }, board) {
  const tile = hereTile(board);
  if (!tile) return;
  const at = spot(tile, layer);
  const point = { x: at.x, y: at.y - at.height * 0.18 };
  const beam = h('span', { class: 'lab-fx-beam' });
  beam.style.left = `${Math.round(point.x)}px`;
  beam.style.width = `${Math.round(at.width * 0.62)}px`;
  beam.style.height = `${Math.round(point.y + at.height * 0.25)}px`;
  layer.append(beam);
  run.animate(beam, [{ opacity: 0, scale: '1 0' }, { opacity: 1, scale: '1 1', offset: 0.3 }, { opacity: 0.9, scale: '1 1', offset: 0.72 }, { opacity: 0, scale: '1.5 1' }], { duration: 1600, easing: EASE_OUT, fill: 'both' });
  await run.wait(460);
  ring(run, layer, point, 'gold', at.width * 0.7, { grow: 2.3 });
  sparks.burst({ x: point.x, y: point.y, count: 42, colors: SPECKS.gold, angle: -Math.PI / 2, spread: Math.PI / 6, speed: [40, 150], life: [800, 1300], sizes: [2, 3.5], gravity: -40, drag: 1 });
  await run.wait(1000);
}

// The three blessings dealt one after another in their sheet.
export function dealChoices(buttons) {
  if (!labFx(1886)) return;
  buttons.forEach((button, index) =>
    button.animate(
      [
        { opacity: 0, transform: 'translateY(18px) scale(0.94)', filter: 'brightness(2)' },
        { opacity: 1, transform: 'none', filter: 'brightness(1)' },
      ],
      { duration: 400, delay: 160 + index * 130, easing: EASE_OUT, fill: 'backwards' },
    ),
  );
}

// The blessing taken flying as a star from where it was chosen (`from`, its
// button's box on the screen) to the blessings' button at the board's foot.
export function blessingTaken(board, from) {
  if (!labFx(1886) || !board?.isConnected || !from) return;
  const target = [...board.querySelectorAll('.lab-dock-button')].find((button) => button.offsetParent);
  if (!target) return;
  play(board, async ({ run, layer, sparks }) => {
    const origin = layer.getBoundingClientRect();
    const start = { x: from.left + from.width / 2 - origin.left, y: from.top + from.height / 2 - origin.top };
    const end = spot(target, layer);
    const star = put(layer, h('span', { class: 'lab-fx-star' }, icon('star', { size: 30 })), start);
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    run.animate(
      star,
      [
        { opacity: 0, transform: 'translate(0, 0) scale(1.7) rotate(0deg)' },
        { opacity: 1, transform: `translate(${dx * 0.25}px, ${dy * 0.25 - 70}px) scale(1.4) rotate(100deg)`, offset: 0.35 },
        { opacity: 1, transform: `translate(${dx}px, ${dy}px) scale(0.7) rotate(240deg)`, offset: 0.9 },
        { opacity: 0, transform: `translate(${dx}px, ${dy}px) scale(0.4) rotate(260deg)` },
      ],
      { duration: 900, easing: 'cubic-bezier(0.4, 0, 0.6, 1)', fill: 'both' },
    );
    await run.wait(820);
    ring(run, layer, end, 'gold', end.width, { grow: 2.1 });
    sparks.burst({ x: end.x, y: end.y, count: 22, colors: SPECKS.gold, spread: Math.PI, speed: [50, 140], life: [300, 600], sizes: [2, 3], gravity: 160 });
    swell(run, target, 1.28, 520);
    await run.wait(700);
  });
}

// The guardian beaten: the board darkened, the guardian big in its middle,
// cut and shattering into gold, the board shaken, and the level's banner in
// a burst of light.
async function levelCleared({ run, layer, sparks }, board, foe, levelName) {
  const width = layer.clientWidth;
  const middle = { x: width / 2, y: layer.clientHeight * 0.42 };
  const veil = h('span', { class: 'lab-fx-veil' });
  layer.append(veil);
  run.animate(veil, [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.82 }, { opacity: 0 }], { duration: 3600, easing: 'ease-in-out', fill: 'both' });
  const size = Math.round(Math.min(230, width * 0.52));
  const boss = put(layer, h('span', { class: 'lab-fx-boss' }, (foe && monsterSprite(foe.monsterId)) ?? roomPlaceholder('guardian')), middle);
  boss.style.width = `${size}px`;
  boss.style.height = `${size}px`;
  run.animate(boss, [{ opacity: 0, scale: '0.6' }, { opacity: 1, scale: '1' }], { duration: 420, easing: EASE_OUT, fill: 'both' });
  await run.wait(520);
  shake(run, boss, 7, { duration: 540 });
  cut(run, layer, middle, { length: size * 1.2, angle: -30, tone: 'hit', double: true });
  await run.wait(560);
  run.animate(
    boss,
    [
      { opacity: 1, filter: 'brightness(1)', scale: '1' },
      { opacity: 1, filter: 'brightness(4) saturate(0)', scale: '1.08', offset: 0.3 },
      { opacity: 0, filter: 'brightness(4) saturate(0)', scale: '1.4' },
    ],
    { duration: 560, easing: EASE_OUT, fill: 'forwards' },
  );
  sparks.burst({ x: middle.x, y: middle.y, count: 70, colors: [...SPECKS.gold, ...SPECKS.hit], spread: Math.PI, speed: [100, 330], life: [500, 1050], sizes: [2, 5], gravity: 240 });
  ring(run, layer, middle, 'gold', size * 0.8, { grow: 2.8 });
  ring(run, layer, middle, 'gold', size * 0.8, { grow: 2.8, delay: 240 });
  const stage = board.querySelector('.lab-stage');
  if (stage) shake(run, stage, 6, { duration: 440 });
  await run.wait(320);
  const rays = put(layer, h('span', { class: 'lab-fx-rays lab-fx-rays--big' }), middle);
  rays.style.width = `${Math.round(width * 1.2)}px`;
  rays.style.height = `${Math.round(width * 1.2)}px`;
  run.animate(rays, [{ opacity: 0, transform: 'rotate(0deg) scale(0.6)' }, { opacity: 0.9, transform: 'rotate(30deg) scale(1)', offset: 0.22 }, { opacity: 0.7, transform: 'rotate(80deg) scale(1.05)', offset: 0.75 }, { opacity: 0, transform: 'rotate(110deg) scale(1.1)' }], { duration: 2400, easing: 'linear', fill: 'both' });
  const banner = put(
    layer,
    h('div', { class: 'lab-fx-banner' }, h('span', { class: 'lab-fx-banner-small', text: t('Strażnik pokonany') }), h('strong', { class: 'lab-fx-banner-big', text: t('{level} zdobyty!', { level: levelName }) })),
    middle,
  );
  stamp(run, banner, { from: 1.9, duration: 500 });
  sparks.burst({ x: middle.x, y: middle.y, count: 40, colors: SPECKS.gold, angle: -Math.PI / 2, spread: Math.PI, speed: [80, 220], life: [600, 1100], sizes: [2, 4], gravity: 120 });
  await run.wait(1800);
  run.animate(banner, [{ opacity: 1 }, { opacity: 0 }], { duration: 420, fill: 'forwards' });
  await run.wait(440);
}

// --- 1888–1891: the looks -------------------------------------------------------

// 1889: the guardian's gate behind its platform, at its place on the floor
// ([x %, y %]), its doors open once the party may walk to the guardian. With
// `opening` (the ms till the party's walk ends) they swing open before the
// eyes: the gate shudders, the shut doors fade off the open ones (the two
// pictures alike but for the doorway) and a red glow breathes out of it.
export function guardianGate([left, top], open, opening = null) {
  if (!labLook(1889)) return null;
  const swing = open && opening !== null && motionOn();
  const shut = !open || swing ? h('span', { class: 'lab-gate-shut' }) : null;
  const glow = h('span', { class: 'lab-gate-glow' });
  // The guardian stands in front of the doorway and hides it: what shows
  // that the gate is open is the red light out of it around the guardian,
  // and, as it opens, the rays out of it.
  const light = h('span', { class: 'lab-gate-light' });
  const rays = swing ? h('span', { class: 'lab-gate-rays' }) : null;
  const gate = h('span', { class: `lab-gate${open && !swing ? ' lab-gate--open' : ''}`, 'aria-hidden': 'true' }, glow, shut, light, rays);
  gate.style.left = `${left}%`;
  gate.style.top = `${top}%`;
  if (swing) {
    const at = opening + 150;
    gate.animate([{ translate: '0 0' }, { translate: '-2px 1px' }, { translate: '2px 0' }, { translate: '-1px 1px' }, { translate: '0 0' }], { duration: 260, delay: at, iterations: 2 });
    // The runes of the arch flare as the doors give way.
    gate.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.9) saturate(1.3)', offset: 0.3 }, { filter: 'brightness(1)' }], { duration: 1400, delay: at, easing: 'ease-out' });
    light.animate(
      [
        { opacity: 0, scale: '0.5' },
        { opacity: 1, scale: '1.2', offset: 0.35 },
        { opacity: 0.55, scale: '1' },
      ],
      { duration: 1900, delay: at + 250, easing: EASE_OUT, fill: 'forwards' },
    );
    rays.animate(
      [
        { opacity: 0, rotate: '0deg', scale: '0.5' },
        { opacity: 1, rotate: '18deg', scale: '1', offset: 0.3 },
        { opacity: 0, rotate: '50deg', scale: '1.15' },
      ],
      { duration: 2100, delay: at + 250, easing: EASE_OUT, fill: 'both' },
    );
    shut.animate([{ opacity: 1 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }], { duration: 1100, delay: at, easing: 'ease-in', fill: 'forwards' });
    glow.animate(
      [
        { opacity: 0, scale: '0.5' },
        { opacity: 1, scale: '1.15', offset: 0.45 },
        { opacity: 0.6, scale: '1' },
      ],
      { duration: 1500, delay: at + 400, easing: EASE_OUT, fill: 'forwards' },
    );
  }
  return gate;
}

// 1891: a torch on each side of the board.
export function torches() {
  if (!labLook(1891)) return [];
  return ['left', 'right'].map((side) => h('span', { class: `lab-torch lab-torch--${side}`, 'aria-hidden': 'true' }, h('span', { class: 'lab-torch-flame' })));
}
