// The blows of a fight's playback (arena.js), in the look the author chose of
// the three a prototype showed: 892 C „Kinowe” (13.11.2026; the author:
// „Potrzebujemy też ładniejszych animacji ciosów wszelkiego rodzaju”).
//   The blows: a blade's blow takes a short wind-up, lunges and follows
//     through, with the striker's own weapon swung big (953 C „Z rozmachem”,
//     14.11.2026, a player's wish through the author: the close-combat
//     classes „uderzają zdjęciem”): a sword cuts in an arc, an axe winds up
//     longer and stops on its target, a dagger thrusts, each with its trail
//     and the afterimages of a swing; out of the shadows a dagger thrusts
//     from its target's side. An archer or a mage draws back and lets go, and
//     the arrow or the spell flies with a glowing trail. The hit lights its target in the
//     colour of its kind (a blade, fire, frost, lightning, poison, holy
//     light, shadow) and stops the moment for a few frames; the target is
//     thrown back, sparks and dust fly off it, a blade draws its arc across
//     it (two parallel arcs for a critical blow, never a cross: that is the
//     mark of a fallen unit) and a spell bursts in its element. Critical and
//     heavy blows shake the arena; a critical one has a bigger number, a
//     white blink and "KRYTYK!" over its target. The numbers pop and drift,
//     and step aside when the next blow lands on the same card. A dodge is a
//     side-step that leaves an afterimage, with the blow's swish through it;
//     a heal rises in green sparks; a skill's light gathers on its user
//     before its blow. A creature strikes in its own kind of blow, one of
//     sixty (creature-fx.js, 7.12.2026): bites, claws, horns, wings, a
//     breath, a missile, something out of the sky or the ground.
//   The camera: a critical blow, a blow that fells its target, a skill's own
//     blow and a skill over a whole row draw it in for a moment while the
//     arena's edges darken; the fight's last blow plays in slow motion, the
//     camera staying on its target until it falls.
// Everything is drawn in code (CSS, the Web Animations API, SVG and a canvas
// for the specks), stays in the arena's box and follows the fight's tempo.
// With the game's animations off ("Animacje", motion.js) nothing shakes,
// zooms or slows down and no specks fly: the blows keep the fight's calm
// moves (a short lunge, an arrow or a spell flying, the cards lit in the
// blow's colour).

import { itemSprite, monsterSprite } from './art.js';
import { h } from './dom.js';
import { t } from './i18n.js';
import { birdFrames, boltArt, BONE_HAND, curve, FANGS, FLICKER, HARPOON, HOLY_SPEAR, ICE_LANCE, ICE_STAR, ORB_ARCS, SENTENCE_SWORD, SUN } from './skill-fx.js';
import { creatureFx, creatureKind, creatureTone, summonKind, summonSound, TONES } from './creature-fx.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
// At most so many specks at once in an arena, so a phone keeps up.
const MAX_SPECKS = 140;
// The fight's last blow plays at this share of its tempo, and its target's
// fall at the second.
const SLOW_MOTION = 0.4;
const SLOW_FALL = 0.65;
// The strongest shake of the arena (a heavy critical or felling blow): how
// many pixels it swings the stage, and how much each of them zooms it.
const QUAKE = 7;
const QUAKE_ZOOM = 0.004;
// The strongest shake a skill's look adds to it at the same moment (skill-fx.js
// shake(), the same swing and zoom per pixel).
const LOOK_SHAKE = 6.5;

// The light of a blow by its kind: `glow` for its flash and trails, the
// specks that fly off it.
const KINDS = {
  physical: { glow: '#ef9a85', specks: ['#fff6d8', '#ffd27a', '#ffb36b'] },
  fire: { glow: '#ff8a3d', specks: ['#ffe28a', '#ffa047', '#ff6a2a'] },
  frost: { glow: '#8fd3ff', specks: ['#ffffff', '#dff4ff', '#8fd3ff'] },
  lightning: { glow: '#f2e36b', specks: ['#ffffff', '#fff7c2', '#f2e36b'] },
  poison: { glow: '#9ccc65', specks: ['#d7f5a8', '#9ccc65', '#6f9a3a'] },
  nature: { glow: '#8bc34a', specks: ['#c5e38f', '#8bc34a', '#5f8f2e'] },
  earth: { glow: '#c49a6c', specks: ['#e0c49e', '#c49a6c', '#8a6a48'] },
  water: { glow: '#4fa3e0', specks: ['#ffffff', '#a8d6ff', '#4fa3e0'] },
  sacred: { glow: '#f2d675', specks: ['#fffbe0', '#f8e7a0', '#f2d675'] },
  shadow: { glow: '#a690e8', specks: ['#d9ccff', '#a690e8', '#5d4a8f'] },
  arcane: { glow: '#8fe3ef', specks: ['#ffffff', '#c8f4fa', '#8fe3ef'] },
  // 961: the violet lightning of the Strzelec Burzy's line (skill-fx.js).
  storm: { glow: '#c9b7ff', specks: ['#ffffff', '#ece6ff', '#b9a8ff'] },
};
// A creature's blow lights its target in one of these or in a tone of the
// creatures' own (creature-fx.js: blood, bone, wood, iron, gold…).
const PALETTES = { ...KINDS, ...TONES };
// 961: the shots that go on through their target into the next
// (Przebijający strzał, Strzał w serce, Mistrzowski strzał; the fifth
// forms' Kometa).
const THROUGH = new Set(['pierce', 'heart', 'master', 'comet']);
const DUST = ['#b9ab92', '#8d806b', '#6f6453'];
const HEAL = ['#e3f5a8', '#b6e388', '#7fd36b'];

// Older reports name no weapon: a warrior's sword, a Cień's dagger.
const CLASS_WEAPONS = { warrior: 'sword', shadow: 'dagger' };
// How a family swings: the blade's angle in degrees from the way to the
// target, toward the striker's right (as it shows, raised in the wind-up,
// at the impact, at the follow-through's end), and the wind-up's and the
// lunge's length in ms. A sword cuts across; an axe winds up longer, comes
// down hard and stops on its target; a dagger thrusts.
const SWINGS = {
  sword: { rest: -40, raised: -125, impact: 0, end: 60, windup: 130, lunge: 150 },
  axe: { rest: -50, raised: -150, impact: 0, end: 10, windup: 190, lunge: 120 },
  dagger: { thrust: true, windup: 110, lunge: 100 },
};
// The item icons' blades point up and to the right (−45°); the hand holds
// them here (a share of the icon from its left and from its top).
const ICON_AXIS = -45;
const GRIP = [0.25, 0.75];
const EASE_WINDUP = 'cubic-bezier(0.3, 0, 0.4, 1)';
const EASE_LUNGE = 'cubic-bezier(0.55, 0, 0.9, 0.45)';

// A CSS cubic-bézier easing as a function, for the afterimages' moments.
function bezier(x1, y1, x2, y2) {
  const at = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  return (x) => {
    let low = 0;
    let high = 1;
    for (let step = 0; step < 24; step++) {
      const middle = (low + high) / 2;
      if (at(x1, x2, middle) < x) low = middle;
      else high = middle;
    }
    return at(y1, y2, (low + high) / 2);
  };
}
const lungeCurve = bezier(0.55, 0, 0.9, 0.45);

const between = ([low, high]) => low + Math.random() * (high - low);
const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

// What kind of blow it is: a skill's own look first, then the weapon's
// element; a spell without one is the System's light, anything else a
// plain blow of a blade, a claw or an arrow.
function kindOf(actor, look) {
  // 960: a look that names its own light.
  if (look?.kind && KINDS[look.kind]) return look.kind;
  if (look?.impact === 'fire') return 'fire';
  if (look?.impact === 'shadow' || look?.teleport) return 'shadow';
  if (look?.cast === 'holy') return 'sacred';
  if (look?.cast === 'frost') return 'frost';
  if (look?.cast === 'poison') return 'poison';
  if (actor?.element && KINDS[actor.element]) return actor.element;
  return actor?.strike === 'magic' ? 'arcane' : 'physical';
}

// The specks: one canvas over the stage, drawn while anything flies, with
// the time of the fight (its tempo, the last blow's slow motion).
function createSpecks(canvas, host, pace) {
  const context = canvas.getContext('2d');
  const specks = [];
  const emitters = [];
  let frame = 0;
  let last = 0;
  let size = { width: 0, height: 0, ratio: 1 };

  function fit() {
    const width = host.offsetWidth;
    const height = host.offsetHeight;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    if (width === size.width && height === size.height && ratio === size.ratio) return;
    size = { width, height, ratio };
    canvas.width = Math.max(1, Math.round(width * ratio));
    canvas.height = Math.max(1, Math.round(height * ratio));
  }

  function start() {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function add(speck) {
    if (specks.length >= MAX_SPECKS) specks.shift();
    specks.push(speck);
  }

  // `count` specks from a point (spread over `area`), flying `angle` ±
  // `spread` (radians) at `speed` px/s for `life` ms; `gravity` pulls them
  // down (up when below 0), `drag` slows them, `rise` lifts them at once.
  function burst({ x, y, count, colors, angle = 0, spread = Math.PI, speed = [60, 160], life = [380, 700], size: sizes = [1.5, 3], shape = 'spark', gravity = 0, drag = 2, rise = 0, area = null }) {
    fit();
    for (let index = 0; index < count; index++) {
      const direction = angle + (Math.random() * 2 - 1) * spread;
      const velocity = between(speed);
      add({
        x: x + (area ? (Math.random() - 0.5) * area.width : (Math.random() - 0.5) * 6),
        y: y + (area ? (Math.random() - 0.5) * area.height : (Math.random() - 0.5) * 6),
        vx: Math.cos(direction) * velocity,
        vy: Math.sin(direction) * velocity - rise,
        age: 0,
        life: between(life),
        size: between(sizes),
        color: colors[index % colors.length],
        shape,
        gravity,
        drag,
        spin: (Math.random() * 2 - 1) * 7,
        turn: Math.random() * Math.PI,
        sway: Math.random() * Math.PI * 2,
      });
    }
    start();
  }

  // Specks shed along a path while a projectile flies it (ease-in, as the
  // projectile does).
  function trail({ from, to, duration, colors, rate = 50, sizes = [1.2, 2.4], life = [240, 460], shape = 'ember' }) {
    fit();
    emitters.push({ from, to, duration, colors, rate, sizes, life, shape, age: 0, owed: 0 });
    start();
  }

  function draw(speck) {
    const left = clamp(1 - speck.age / speck.life, 0, 1);
    const { x, y } = speck;
    context.globalAlpha = Math.min(1, left * 1.6);
    context.globalCompositeOperation = speck.shape === 'dust' || speck.shape === 'bubble' || speck.shape === 'drop' ? 'source-over' : 'lighter';
    context.fillStyle = speck.color;
    context.strokeStyle = speck.color;
    switch (speck.shape) {
      case 'spark': {
        const speed = Math.hypot(speck.vx, speck.vy) || 1;
        const length = Math.min(15, 2 + speed * 0.04);
        context.lineWidth = speck.size * (0.45 + left * 0.55);
        context.lineCap = 'round';
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(x - (speck.vx / speed) * length, y - (speck.vy / speed) * length);
        context.stroke();
        break;
      }
      case 'dust': {
        context.globalAlpha = 0.42 * left;
        context.beginPath();
        context.arc(x, y, speck.size * (1 + (1 - left) * 1.6), 0, Math.PI * 2);
        context.fill();
        break;
      }
      case 'shard': {
        const s = speck.size;
        context.save();
        context.translate(x, y);
        context.rotate(speck.turn);
        context.beginPath();
        context.moveTo(0, -s * 2.2);
        context.lineTo(s * 0.7, 0);
        context.lineTo(0, s * 2.2);
        context.lineTo(-s * 0.7, 0);
        context.closePath();
        context.fill();
        context.restore();
        break;
      }
      case 'bubble': {
        context.globalAlpha = 0.85 * left;
        context.lineWidth = 1.2;
        context.beginPath();
        context.arc(x, y, speck.size * (1 + (1 - left) * 0.5), 0, Math.PI * 2);
        context.stroke();
        break;
      }
      case 'plus': {
        const s = speck.size * 1.5;
        context.lineWidth = 1.6;
        context.lineCap = 'round';
        context.beginPath();
        context.moveTo(x - s, y);
        context.lineTo(x + s, y);
        context.moveTo(x, y - s);
        context.lineTo(x, y + s);
        context.stroke();
        break;
      }
      case 'drop': {
        // 961: a drop of blood, round and solid.
        context.globalAlpha = Math.min(1, left * 2.2);
        context.beginPath();
        context.arc(x, y, speck.size, 0, Math.PI * 2);
        context.fill();
        break;
      }
      case 'mote': {
        context.globalAlpha = left * (0.6 + 0.4 * Math.sin(speck.age / 55 + speck.sway));
        context.beginPath();
        context.arc(x, y, speck.size * 0.8, 0, Math.PI * 2);
        context.fill();
        context.globalAlpha *= 0.3;
        context.beginPath();
        context.arc(x, y, speck.size * 2.2, 0, Math.PI * 2);
        context.fill();
        break;
      }
      default: {
        // An ember: a glowing dot with its halo.
        const r = speck.size * (0.55 + 0.45 * left);
        context.beginPath();
        context.arc(x, y, r, 0, Math.PI * 2);
        context.fill();
        context.globalAlpha *= 0.3;
        context.beginPath();
        context.arc(x, y, r * 2.4, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  // The clock is performance.now(), not the frame's stamp, which follows
  // the document's animations rather than the page's time.
  function tick() {
    const now = performance.now();
    const dt = clamp(now - last, 0, 48) * pace();
    last = now;
    fit();
    for (let index = emitters.length - 1; index >= 0; index--) {
      const emitter = emitters[index];
      emitter.age += dt;
      const done = Math.min(1, emitter.age / emitter.duration);
      const along = done * done;
      emitter.owed += (dt / 1000) * emitter.rate;
      while (emitter.owed >= 1) {
        emitter.owed -= 1;
        add({
          x: emitter.from.x + (emitter.to.x - emitter.from.x) * along + (Math.random() - 0.5) * 4,
          y: emitter.from.y + (emitter.to.y - emitter.from.y) * along + (Math.random() - 0.5) * 4,
          vx: (Math.random() - 0.5) * 30,
          vy: (Math.random() - 0.5) * 30 - 12,
          age: 0,
          life: between(emitter.life),
          size: between(emitter.sizes),
          color: emitter.colors[Math.floor(Math.random() * emitter.colors.length)],
          shape: emitter.shape,
          gravity: 0,
          drag: 3,
          spin: 0,
          turn: 0,
          sway: Math.random() * Math.PI * 2,
        });
      }
      if (done >= 1) emitters.splice(index, 1);
    }
    const { width, height, ratio } = size;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    const step = dt / 1000;
    for (let index = specks.length - 1; index >= 0; index--) {
      const speck = specks[index];
      speck.age += dt;
      if (speck.age >= speck.life) {
        specks.splice(index, 1);
        continue;
      }
      const slow = Math.exp(-speck.drag * step);
      speck.vx *= slow;
      speck.vy = speck.vy * slow + speck.gravity * step;
      speck.x += speck.vx * step + (speck.shape === 'mote' || speck.shape === 'plus' || speck.shape === 'bubble' ? Math.sin(speck.age / 160 + speck.sway) * 9 * step : 0);
      speck.y += speck.vy * step;
      speck.turn += speck.spin * step;
      draw(speck);
    }
    context.globalAlpha = 1;
    context.globalCompositeOperation = 'source-over';
    frame = specks.length > 0 || emitters.length > 0 ? requestAnimationFrame(tick) : 0;
  }

  function clear() {
    specks.length = 0;
    emitters.length = 0;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
  }

  return { burst, trail, clear };
}

// `kit` is what the arena shares (arena.js): its stage, cards and effects
// layer, its animation helpers (every one cancelled with the rest) and the
// fight's clock.
export function createFx(kit) {
  const { arena, stage, fx, cards, animate, track, later, pace, run, reduced, playSound } = kit;
  const canvas = h('canvas', { class: 'arena-specks', 'aria-hidden': 'true' });
  stage.insertBefore(canvas, fx);
  const specks = createSpecks(canvas, stage, pace);
  // The arena's edges darken with a strong blow, over the stage, so the
  // camera's zoom does not move them.
  const vignette = h('div', { class: 'fx-vignette', 'aria-hidden': 'true' });
  arena.append(vignette);
  const motion = () => !reduced();

  // Where an element stands on the stage, by the page's layout: neither the
  // camera's zoom nor a card's own movement shifts it.
  function boxOf(element) {
    let x = 0;
    let y = 0;
    let node = element;
    while (node && node !== stage) {
      x += node.offsetLeft;
      y += node.offsetTop;
      node = node.offsetParent;
    }
    if (node !== stage) {
      const frame = stage.getBoundingClientRect();
      const box = element.getBoundingClientRect();
      return { x: box.left - frame.left, y: box.top - frame.top, width: box.width, height: box.height };
    }
    return { x, y, width: element.offsetWidth, height: element.offsetHeight };
  }
  function centerOf(element) {
    const box = boxOf(element);
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }

  function mark(className, { x, y }, vars = {}) {
    const element = h('span', { class: className, 'aria-hidden': 'true' });
    element.style.left = `${x}px`;
    element.style.top = `${y}px`;
    for (const [name, value] of Object.entries(vars)) element.style.setProperty(name, value);
    fx.append(element);
    return element;
  }

  // How big an effect over a card is: about its picture, so a computer's
  // wide card does not get a burst as wide as itself.
  const reachOf = (card) => Math.min(card.offsetWidth, card.offsetHeight * 1.15);

  // Where the words over a card (a blow's number, "KRYTYK!") may stand, for
  // ones `half` as wide at their biggest: inside the arena by its edges and,
  // with the animations on, also by the room of the strongest shakes
  // (quake() and a skill's look's own, which can come together). A heavy
  // blow shakes the stage just as its number pops, and the shakes' swing and
  // zoom (from the stage's top left corner) carried a number by the right
  // edge past it for a moment (a crit's "−3880!" lost its "!").
  function wordsRoom(half) {
    const shake = motion() ? QUAKE + LOOK_SHAKE : 0;
    const from = half + 3 + shake;
    const to = (stage.clientWidth - 3 - shake) / (1 + shake * QUAKE_ZOOM) - half;
    return [from, Math.max(from, to)];
  }

  // The numbers over a card: they pop, then drift up and aside and fade;
  // two at once on one card stand one under the other, and a number still
  // in sight when the next blow lands steps up and dims, so they do not
  // overlap.
  const lastNumber = new Map(); // card id → { at, slot }
  const showing = new Map(); // card id → its numbers in sight
  let side = 1;
  function number(id, text, kind, delay = 0, color = null) {
    const entry = cards.get(id);
    if (!entry) return;
    const box = boxOf(entry.card);
    const now = performance.now();
    const previous = lastNumber.get(id);
    const slot = previous && now - previous.at < 420 / pace() ? (previous.slot + 1) % 3 : 0;
    lastNumber.set(id, { at: now, slot });
    const shown = showing.get(id) ?? new Set();
    showing.set(id, shown);
    if (slot === 0) {
      for (const older of shown) {
        if (older.dataset.stepped) continue;
        older.dataset.stepped = '1';
        animate(older, [{ translate: '0 0', filter: 'opacity(1)' }, { translate: '0 -18px', filter: 'opacity(0.55)' }], { duration: 180, easing: 'ease-out', fill: 'forwards' });
      }
    }
    const bubble = h('span', { class: `fx-num fx-num--${kind}`, text, 'aria-hidden': 'true' });
    shown.add(bubble);
    if (color) bubble.style.color = color;
    fx.append(bubble);
    // The pop grows the bubble for a moment (×1.28, a crit ×1.5), so it is kept
    // inside the arena at that size, not only at its resting one.
    const grow = motion() ? (kind === 'crit' ? 1.5 : 1.28) : 1;
    const half = (bubble.offsetWidth / 2) * grow;
    const [from, to] = wordsRoom(half);
    const x = clamp(box.x + box.width / 2, from, to);
    const y = box.y + box.height * 0.4 + slot * 24;
    bubble.style.left = `${x}px`;
    bubble.style.top = `${y}px`;
    const big = kind === 'crit';
    side = -side;
    const drift = big ? 0 : side * 9;
    const dx = clamp(drift, from - x, to - x);
    const keyframes = motion()
      ? [
          { transform: 'translate(-50%, -50%) scale(0.25)', opacity: 0, easing: 'cubic-bezier(0.2, 0.9, 0.35, 1.3)' },
          { transform: `translate(-50%, -50%) scale(${big ? 1.5 : 1.28})`, opacity: 1, offset: big ? 0.12 : 0.1, easing: 'ease-out' },
          { transform: 'translate(-50%, -50%) scale(1)', opacity: 1, offset: big ? 0.26 : 0.22, easing: 'cubic-bezier(0.35, 0, 0.5, 1)' },
          { transform: `translate(calc(-50% + ${(dx * 0.7).toFixed(1)}px), calc(-50% - 22px)) scale(1)`, opacity: 1, offset: 0.74, easing: 'ease-in' },
          { transform: `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-50% - 32px)) scale(0.92)`, opacity: 0 },
        ]
      : [
          { transform: 'translate(-50%, -50%)', opacity: 0 },
          { transform: 'translate(-50%, -50%)', opacity: 1, offset: 0.12 },
          { transform: 'translate(-50%, -50%)', opacity: 1, offset: 0.75 },
          { transform: 'translate(-50%, -50%)', opacity: 0 },
        ];
    animate(bubble, keyframes, { duration: big ? 1350 : 1100, delay, fill: 'backwards' }).then(() => {
      bubble.remove();
      shown.delete(bubble);
    });
  }

  // A card lit for a moment in a colour, over its picture and words.
  function tint(card, color, strength, duration) {
    const glow = h('span', { class: 'fx-tint', 'aria-hidden': 'true' });
    glow.style.setProperty('--fx', color);
    card.append(glow);
    return animate(glow, [{ opacity: 0 }, { opacity: strength, offset: 0.12 }, { opacity: 0 }], { duration, easing: 'ease-out' }).then(() => glow.remove());
  }

  // The card's frame glows in a colour.
  function rim(card, color, duration = 420) {
    return animate(
      card,
      [
        { boxShadow: '0 0 0 0 transparent' },
        { boxShadow: `0 0 0 2px ${color}, 0 0 16px 2px ${color}`, offset: 0.2 },
        { boxShadow: '0 0 0 0 transparent' },
      ],
      { duration },
    );
  }

  // A critical blow: the picture goes white for a blink.
  function blink(card) {
    const art = card.querySelector('.unit-art img, .unit-art svg, .unit-icon');
    if (!art) return;
    animate(art, [{ filter: 'brightness(1)' }, { filter: 'brightness(2.6) saturate(0.4)', offset: 0.15 }, { filter: 'brightness(1)' }], { duration: 260 });
  }

  // The target is thrown back along the blow's way and springs back; up
  // and down only a little, so the card keeps to its row.
  function knock(card, angle, distance) {
    if (!motion()) return;
    const box = boxOf(card);
    const x = clamp(Math.cos(angle) * distance, 2 - box.x, stage.clientWidth - 2 - box.x - box.width);
    const y = clamp(Math.sin(angle) * distance * 0.6, 2 - box.y, stage.clientHeight - 2 - box.y - box.height);
    const turn = Math.cos(angle) >= 0 ? 2.5 : -2.5;
    animate(
      card,
      [
        { transform: 'translate(0px, 0px) rotate(0deg)', easing: 'cubic-bezier(0.15, 0.9, 0.3, 1)' },
        { transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${turn}deg)`, offset: 0.22, easing: 'cubic-bezier(0.4, 0, 0.3, 1.4)' },
        { transform: `translate(${(-x * 0.12).toFixed(1)}px, ${(-y * 0.12).toFixed(1)}px) rotate(${-turn * 0.2}deg)`, offset: 0.7, easing: 'ease-in-out' },
        { transform: 'translate(0px, 0px) rotate(0deg)' },
      ],
      { duration: 440 },
    );
  }

  // The whole arena shakes, a little zoomed so its edges stay covered.
  function quake(power) {
    if (!motion()) return;
    const steps = 7;
    const frames = Array.from({ length: steps + 1 }, (_, index) => {
      if (index === 0 || index === steps) return { transform: 'translate(0px, 0px) scale(1)' };
      const left = 1 - index / steps;
      const x = (index % 2 ? 1 : -1) * power * left;
      const y = ((index % 3) - 1) * power * 0.6 * left;
      return { transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${(1 + power * QUAKE_ZOOM).toFixed(3)})` };
    });
    animate(stage, frames, { duration: 320, composite: 'add' });
  }

  // With the animations off, a blade's blow leaves the fight's old cut over
  // its target instead of the arc, in the blow's colour (two parallel cuts
  // for a critical blow: a cross is the mark of a fallen unit).
  function cut(point, color, strong) {
    const element = mark(`slash${strong ? ' slash--strong' : ''}`, point, { '--fx': color });
    animate(
      element,
      [
        { transform: 'translate(-50%, -50%) scale(0.4) rotate(-20deg)', opacity: 0 },
        { transform: 'translate(-50%, -50%) scale(1.1) rotate(0deg)', opacity: 1, offset: 0.35 },
        { transform: 'translate(-50%, -50%) scale(1.25) rotate(8deg)', opacity: 0 },
      ],
      { duration: 360, easing: 'ease-out' },
    ).then(() => element.remove());
  }

  function svg(className, point, box) {
    const element = document.createElementNS(SVG_NS, 'svg');
    element.setAttribute('class', className);
    element.setAttribute('viewBox', '-50 -50 100 100');
    element.setAttribute('width', String(Math.round(box)));
    element.setAttribute('height', String(Math.round(box)));
    element.setAttribute('aria-hidden', 'true');
    element.style.left = `${point.x}px`;
    element.style.top = `${point.y}px`;
    return element;
  }

  function path(d, className, width) {
    const line = document.createElementNS(SVG_NS, 'path');
    line.setAttribute('d', d);
    line.setAttribute('class', className);
    line.setAttribute('stroke-width', String(width));
    line.setAttribute('pathLength', '100');
    return line;
  }

  // A blade's arc drawn across the target, across the blow's way: one for a
  // blow, two parallel ones for a critical blow.
  function slashArc(point, angle, color, strong, card, along = null) {
    const size = reachOf(card) * 1.25;
    const art = svg('fx-slash', point, size);
    art.style.setProperty('--fx', color);
    // Along a weapon's swing (953), else across the blow's way.
    const turn = along ?? (angle * 180) / Math.PI + 90 + (Math.random() < 0.5 ? -26 : 26);
    const cuts = strong ? [-8, 8] : [0];
    for (const [index, offset] of cuts.entries()) {
      const d = `M -42 ${offset - 4} Q 0 ${offset + 20} 42 ${offset - 4}`;
      for (const [className, width] of [
        ['fx-slash-glow', strong ? 10 : 8],
        ['fx-slash-core', strong ? 3.4 : 2.6],
      ]) {
        const line = path(d, className, width);
        line.setAttribute('stroke-dasharray', '100 100');
        line.setAttribute('stroke-dashoffset', '100');
        art.append(line);
        animate(line, [{ strokeDashoffset: 100 }, { strokeDashoffset: 0 }], { duration: 120, delay: index * 55, easing: 'cubic-bezier(0.3, 0, 0.2, 1)', fill: 'both' });
      }
    }
    fx.append(art);
    const at = `translate(-50%, -50%) rotate(${turn.toFixed(1)}deg)`;
    animate(
      art,
      [
        { transform: `${at} scale(0.92)`, opacity: 1 },
        { transform: `${at} scale(1.02)`, opacity: 1, offset: 0.5 },
        { transform: `${at} scale(1.1)`, opacity: 0 },
      ],
      { duration: 460, easing: 'ease-out' },
    ).then(() => art.remove());
  }

  // A dagger's thrust (953): a short bright line along it through the target
  // and a flash where it went in (two lines for a critical blow).
  function pierce(point, along, color, strong, card) {
    const size = reachOf(card) * 1.1;
    const art = svg('fx-slash', point, size);
    art.style.setProperty('--fx', color);
    for (const [index, offset] of (strong ? [-5, 5] : [0]).entries()) {
      for (const [className, width] of [
        ['fx-slash-glow', strong ? 9 : 7],
        ['fx-slash-core', strong ? 3 : 2.4],
      ]) {
        const line = path(`M -30 ${offset} L 26 ${offset}`, className, width);
        line.setAttribute('stroke-dasharray', '100 100');
        line.setAttribute('stroke-dashoffset', '100');
        art.append(line);
        animate(line, [{ strokeDashoffset: 100 }, { strokeDashoffset: 0 }], { duration: 90, delay: index * 45, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)', fill: 'both' });
      }
    }
    fx.append(art);
    const at = `translate(-50%, -50%) rotate(${along.toFixed(1)}deg)`;
    animate(
      art,
      [
        { transform: `${at} scale(0.9)`, opacity: 1 },
        { transform: `${at} scale(1)`, opacity: 1, offset: 0.45 },
        { transform: `${at} scale(1.05)`, opacity: 0 },
      ],
      { duration: 380, easing: 'ease-out' },
    ).then(() => art.remove());
    flare(point, color, reachOf(card) * 0.45, 260);
  }

  // A flash of light (a burst) and a ring of it, around a point.
  function flare(point, color, size, duration = 420) {
    const element = mark('fx-burst', point, { '--fx': color, '--size': `${Math.round(size)}px` });
    return animate(
      element,
      [
        { transform: 'translate(-50%, -50%) scale(0.3)', opacity: 0 },
        { transform: 'translate(-50%, -50%) scale(1.05)', opacity: 1, offset: 0.25 },
        { transform: 'translate(-50%, -50%) scale(1.3)', opacity: 0 },
      ],
      { duration, easing: 'ease-out' },
    ).then(() => element.remove());
  }
  function ring(point, color, size, duration = 460, inward = false) {
    const element = mark('fx-ring', point, { '--fx': color, '--size': `${Math.round(size)}px` });
    const keyframes = inward
      ? [
          { transform: 'translate(-50%, -50%) scale(1.3)', opacity: 0 },
          { transform: 'translate(-50%, -50%) scale(0.9)', opacity: 0.95, offset: 0.4 },
          { transform: 'translate(-50%, -50%) scale(0.15)', opacity: 0 },
        ]
      : [
          { transform: 'translate(-50%, -50%) scale(0.2)', opacity: 0.95 },
          { transform: 'translate(-50%, -50%) scale(1)', opacity: 0 },
        ];
    return animate(element, keyframes, { duration, easing: inward ? 'ease-in' : 'ease-out' }).then(() => element.remove());
  }

  // Lightning: jagged bolts from the impact outwards, flickering.
  function bolts(point, length, count) {
    const art = svg('fx-bolts', point, length * 2.2);
    for (let index = 0; index < count; index++) {
      const angle = (index / count) * Math.PI * 2 + Math.random() * 0.8;
      let x = 0;
      let y = 0;
      let d = 'M 0 0';
      for (let step = 1; step <= 4; step++) {
        const reach = (step / 4) * 44;
        const wobble = (Math.random() - 0.5) * 16;
        x = Math.cos(angle) * reach - Math.sin(angle) * wobble;
        y = Math.sin(angle) * reach + Math.cos(angle) * wobble;
        d += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
      }
      art.append(path(d, 'fx-bolt-glow', 6), path(d, 'fx-bolt-core', 2));
    }
    fx.append(art);
    animate(
      art,
      [
        { transform: 'translate(-50%, -50%) scale(0.6)', opacity: 0 },
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 1, offset: 0.15 },
        { opacity: 0.25, offset: 0.35 },
        { opacity: 1, offset: 0.5 },
        { transform: 'translate(-50%, -50%) scale(1.05)', opacity: 0 },
      ],
      { duration: 320 },
    ).then(() => art.remove());
  }

  // Holy light: a short column over the target.
  function pillar(point, color, card) {
    const beam = mark('fx-beam', point, { '--fx': color });
    beam.style.height = `${card.offsetHeight + 24}px`;
    animate(
      beam,
      [
        { transform: 'translate(-50%, -50%) scaleY(0)', opacity: 0 },
        { transform: 'translate(-50%, -50%) scaleY(1)', opacity: 1, offset: 0.3 },
        { transform: 'translate(-50%, -50%) scale(1.6, 1)', opacity: 0 },
      ],
      { duration: 520, easing: 'ease-out' },
    ).then(() => beam.remove());
  }

  // A spell bursts on its target in its element's own way.
  function elementBurst(blow, point, card) {
    const { kind, glow, palette, strong } = blow;
    const reach = reachOf(card);
    const quiet = !motion();
    const spray = (options) => quiet || specks.burst({ x: point.x, y: point.y, colors: palette.specks, ...options });
    switch (kind) {
      case 'fire':
        flare(point, glow, reach * 0.95);
        ring(point, glow, reach * 1.1, 420);
        spray({ count: strong ? 18 : 12, angle: -Math.PI / 2, spread: Math.PI * 0.9, speed: [40, 140], life: [500, 900], size: [1.6, 3.2], shape: 'ember', gravity: -70, drag: 1.6 });
        break;
      case 'frost':
        flare(point, glow, reach * 0.75);
        ring(point, '#dff4ff', reach, 380);
        spray({ count: strong ? 14 : 10, speed: [100, 220], life: [380, 620], size: [1.5, 2.6], shape: 'shard', drag: 4 });
        break;
      case 'lightning':
        bolts(point, reach * 0.62, strong ? 5 : 4);
        flare(point, '#fff7c2', reach * 0.8, 300);
        spray({ count: 10, speed: [150, 300], life: [200, 380], size: [1, 1.8], shape: 'spark', drag: 4 });
        break;
      case 'poison':
      case 'nature':
        ring(point, glow, reach * 0.95, 520);
        spray({ count: strong ? 14 : 10, angle: -Math.PI / 2, spread: Math.PI, speed: [15, 50], rise: 45, life: [700, 1100], size: [2, 3.5], shape: kind === 'poison' ? 'bubble' : 'mote', drag: 1 });
        break;
      case 'sacred':
        pillar(point, glow, card);
        spray({ count: strong ? 16 : 12, angle: -Math.PI / 2, spread: Math.PI, speed: [20, 70], rise: 50, life: [600, 1000], size: [1.2, 2.2], shape: 'mote', drag: 1.2 });
        break;
      case 'shadow':
        ring(point, glow, reach * 1.25, 420, true);
        flare(point, '#4b3a73', reach * 0.8);
        spray({ count: 12, speed: [50, 130], life: [400, 700], size: [1.6, 3], shape: 'ember', drag: 3 });
        break;
      case 'earth':
      case 'water':
        ring(point, glow, reach, 420);
        spray({ count: 12, angle: -Math.PI / 2, spread: 1.2, speed: [90, 190], life: [450, 700], size: [1.6, 3], shape: kind === 'earth' ? 'dust' : 'ember', gravity: 380, drag: 1 });
        break;
      default:
        flare(point, glow, reach * 0.75);
        ring(point, glow, reach, 420);
        spray({ count: 10, speed: [90, 200], life: [300, 520], size: [1.2, 2.2], shape: 'spark', drag: 3 });
    }
  }

  // Sparks (and the dust of a blade's or an arrow's blow) flying on from
  // the impact.
  function impactSpecks(blow, point, angle) {
    if (!motion()) return;
    const { kind, palette, strong } = blow;
    const count = strong ? 16 : 10;
    if (kind === 'physical') {
      specks.burst({ x: point.x, y: point.y, count, colors: palette.specks, angle, spread: 1.1, speed: [120, 270], life: [220, 440], size: [1.2, 2.2], shape: 'spark', drag: 3.5, gravity: 260 });
      specks.burst({ x: point.x, y: point.y + 8, count: strong ? 6 : 4, colors: DUST, angle, spread: 1.7, speed: [20, 60], life: [450, 760], size: [3, 5], shape: 'dust', drag: 2.5, gravity: -12 });
      return;
    }
    specks.burst({ x: point.x, y: point.y, count, colors: palette.specks, angle, spread: 1.6, speed: [80, 210], life: [260, 520], size: [1.2, 2.4], shape: 'spark', drag: 3, gravity: 90 });
  }

  // "KRYTYK!" over the card of a critical blow, stamped on and fading.
  function critStamp(card, point) {
    const label = h('span', { class: 'fx-crit', text: t('KRYTYK!'), 'aria-hidden': 'true' });
    fx.append(label);
    // It stamps in from ×2.3 and is in sight from about ×1.6 on, so it is
    // kept inside the arena at that size.
    const half = (label.offsetWidth / 2) * (motion() ? 1.6 : 1);
    const top = Math.max(label.offsetHeight / 2 + 2, point.y - card.offsetHeight / 2 + 4);
    label.style.left = `${clamp(point.x, ...wordsRoom(half))}px`;
    label.style.top = `${top}px`;
    const keyframes = motion()
      ? [
          { transform: 'translate(-50%, -50%) scale(2.3) rotate(-9deg)', opacity: 0, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' },
          { transform: 'translate(-50%, -50%) scale(0.94) rotate(-4deg)', opacity: 1, offset: 0.13 },
          { transform: 'translate(-50%, -50%) scale(1) rotate(-4deg)', opacity: 1, offset: 0.22 },
          { transform: 'translate(-50%, -50%) scale(1) rotate(-4deg)', opacity: 1, offset: 0.74, easing: 'ease-in' },
          { transform: 'translate(-50%, calc(-50% - 10px)) scale(1.04) rotate(-4deg)', opacity: 0 },
        ]
      : [
          { transform: 'translate(-50%, -50%) rotate(-4deg)', opacity: 0 },
          { transform: 'translate(-50%, -50%) rotate(-4deg)', opacity: 1, offset: 0.15 },
          { transform: 'translate(-50%, -50%) rotate(-4deg)', opacity: 1, offset: 0.75 },
          { transform: 'translate(-50%, -50%) rotate(-4deg)', opacity: 0 },
        ];
    animate(label, keyframes, { duration: 1050 }).then(() => label.remove());
  }

  // The camera: the stage zoomed toward a point and pulled a little to the
  // middle, never so far that its edges show.
  let lens = null; // a short zoom
  let held = null; // the last blow's, until let go
  const REST = 'translate(0px, 0px) scale(1)';
  function frameFor(point, scale) {
    const width = stage.offsetWidth;
    const height = stage.offsetHeight;
    const pull = 0.35;
    const x = clamp(point.x + (width / 2 - point.x) * pull - scale * point.x, width - scale * width, 0);
    const y = clamp(point.y + (height / 2 - point.y) * pull - scale * point.y, height - scale * height, 0);
    return `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${scale})`;
  }
  function zoom(point, scale, duration = 820) {
    if (!motion() || held) return;
    lens?.cancel();
    const to = frameFor(point, scale);
    lens = track(
      stage.animate(
        [
          { transform: REST, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' },
          { transform: to, offset: 0.2 },
          { transform: to, offset: 0.6, easing: 'cubic-bezier(0.5, 0, 0.3, 1)' },
          { transform: REST },
        ],
        { duration: duration / pace() },
      ),
    );
  }
  // The fight's last blow: the camera goes in and stays until let go.
  function zoomIn(point, scale) {
    if (!motion()) return;
    lens?.cancel();
    lens = null;
    held?.cancel();
    held = track(stage.animate([{ transform: REST }, { transform: frameFor(point, scale) }], { duration: 300 / pace(), easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)', fill: 'forwards' }));
  }
  function zoomOut() {
    if (!held) return;
    const now = getComputedStyle(stage).transform;
    const old = held;
    held = null;
    if (now && now !== 'none') track(stage.animate([{ transform: now }, { transform: 'none' }], { duration: 480 / pace(), easing: 'cubic-bezier(0.4, 0, 0.2, 1)' }));
    old.cancel();
  }

  // The arena's edges darken, a little in the blow's colour.
  let shade = null; // a short darkening
  let dim = null; // the last blow's, until let go
  function darken(color, strength, duration = 900) {
    if (dim) return;
    shade?.cancel();
    vignette.style.setProperty('--fx', color);
    shade = track(vignette.animate([{ opacity: 0 }, { opacity: strength, offset: 0.2 }, { opacity: 0 }], { duration: duration / pace(), easing: 'ease-out' }));
  }
  function darkenHold(color, strength) {
    shade?.cancel();
    shade = null;
    dim?.cancel();
    vignette.style.setProperty('--fx', color);
    dim = track(vignette.animate([{ opacity: 0 }, { opacity: strength }], { duration: 300 / pace(), easing: 'ease-out', fill: 'forwards' }));
  }
  function lighten() {
    if (!dim) return;
    const now = getComputedStyle(vignette).opacity;
    const old = dim;
    dim = null;
    track(vignette.animate([{ opacity: now }, { opacity: 0 }], { duration: 520 / pace(), easing: 'ease-out' }));
    old.cancel();
  }

  // The creatures' blows, each in its own kind (creature-fx.js).
  const creatures = creatureFx({ fx, stage, animate, track, later, pace, run, motion, playSound, specks, flare, ring, tint, quake, slashArc, pierce, bolts, boxOf, centerOf, pictureOf, reachOf, fireball, swing });

  // What a blow is, for the strike and its impact. A creature's blow plays
  // in its own kind (`creature`; Weles's in its shape's, `fx`) and lights
  // its target in its tone; so does a summon's whose skill draws no blow
  // of its own (#384), and its hit sounds as its creature's (`sound`).
  function blow(event, actor, target, look, { killing = false, final = false, fx: shape = null } = {}) {
    const creature = look ? summonBlow(event, actor) : creatureKind(actor, shape);
    const kind = creature ? creatureTone(actor, creature, PALETTES) : kindOf(actor, look);
    const palette = PALETTES[kind];
    const glow = look?.color && (kind === 'physical' || kind === 'arcane') ? look.color : palette.glow;
    const strong = event.kind === 'crit';
    const heavy = strong || killing || look?.impact === 'heavy' || Boolean(look?.big) || (event.damage ?? 0) >= 0.5 * (target?.maxHp ?? Infinity);
    const melee = actor?.strike === 'melee' && !event.sweep && !look?.teleport;
    const missed = event.kind === 'dodge';
    // The moment stops for a few frames as the blow lands (none for a miss,
    // a sweep's blows or with the animations off).
    const stop = motion() && !missed && !event.sweep ? (strong || killing ? 85 : heavy ? 65 : 45) : 0;
    return { event, actor, target, look, kind, palette, glow, strong, heavy, melee, missed, killing, final, stop, creature, sound: summonSound(actor, creature) };
  }
  // A summon's blows so far, for its kinds in turn (creature-fx.js
  // summonKind; a summon called again is a new unit, arena.js summonUp).
  const summonTurns = new WeakMap();
  function summonBlow(event, actor) {
    if (!actor?.summon || event.sweep) return null;
    const turn = summonTurns.get(actor) ?? 0;
    const kind = summonKind(actor, event, turn);
    if (kind) summonTurns.set(actor, turn + 1);
    return kind;
  }

  // A blow lands: everything that happens on its target.
  function hit(blow) {
    const entry = cards.get(blow.target.id);
    if (!entry) return;
    const id = run();
    const card = entry.card;
    const point = centerOf(card);
    const from = blow.actor && cards.get(blow.actor.id) ? centerOf(cards.get(blow.actor.id).card) : { x: point.x, y: point.y + 60 };
    const angle = Math.atan2(point.y - from.y, point.x - from.x);
    const { strong, heavy, glow, kind, look, event } = blow;
    tint(card, strong ? '#ffffff' : glow, strong ? 0.9 : 0.62, strong ? 380 : 300);
    rim(card, strong ? '#ffe08a' : glow);
    if (strong) blink(card);
    // A creature's blow leaves what its kind leaves (with the animations
    // off, the calm look below).
    if (blow.creature && motion()) creatures.impact(blow, card, point, angle, cards.get(blow.actor?.id)?.card);
    else {
      if (blow.melee) {
        if (!motion()) cut(point, glow, strong);
        else if (blow.swing?.thrust) pierce(point, blow.swing.along, glow, strong, card);
        else slashArc(point, angle, glow, strong, card, blow.swing?.along ?? null);
      }
      // A skill with its own impact (skill-fx.js) keeps it; any other spell
      // bursts in its element.
      // (960: a sweep whose cast has already struck each foe only lights them.)
      if (!blow.melee && kind !== 'physical' && !look?.impact && !look?.struck) elementBurst(blow, point, card);
    }
    if (strong) critStamp(card, point);
    // The camera: in and staying for the fight's last blow, a short zoom for
    // a critical blow, a felling one or a skill's own.
    const skillful = look && !event.sweep && Boolean(look.impact || look.big);
    if (blow.final) {
      zoomIn(point, 1.2);
      darkenHold(glow, 0.7);
    } else if (strong || blow.killing || skillful) {
      zoom(point, strong || blow.killing ? 1.15 : 1.08);
      darken(glow, strong || blow.killing ? 0.75 : 0.5);
    }
    const react = () => {
      if (id !== run()) return;
      if (blow.final && motion()) kit.setDilation(SLOW_FALL);
      if (!blow.creature) impactSpecks(blow, point, angle);
      if (look?.impact && motion()) {
        specks.burst({ x: point.x, y: point.y, count: 10, colors: [look.color, '#ffffff'], angle, spread: 1.4, speed: [90, 210], life: [300, 560], size: [1.2, 2.4], shape: kind === 'fire' ? 'ember' : 'spark', drag: 3, gravity: kind === 'fire' ? -60 : 120 });
      }
      // 961: a harpoon's hit yanks its target toward the archer instead.
      // (A creature's blow may throw its target harder or another way: a
      // charge, a gust, a wave; creature-fx.js `push`.)
      if (blow.yank && motion()) blow.yank(card);
      else knock(card, blow.push?.angle ?? angle, (strong ? 14 : heavy ? 10 : 6) * (blow.push?.power ?? 1));
      if (heavy) quake(strong || blow.killing ? QUAKE : 4);
    };
    if (blow.stop) later(blow.stop).then(react);
    else react();
  }

  // A dodge: a quick step aside, an afterimage left where the card stood
  // and the blow's swish through it.
  function dodge(target, actor) {
    const entry = cards.get(target.id);
    if (!entry) return;
    const card = entry.card;
    if (!motion()) {
      tint(card, '#8fe3ef', 0.4, 380);
      return;
    }
    const box = boxOf(card);
    const middle = box.x + box.width / 2;
    const from = actor && cards.get(actor.id) ? centerOf(cards.get(actor.id).card) : null;
    let away = from && Math.abs(middle - from.x) > 12 ? Math.sign(middle - from.x) : middle < stage.clientWidth / 2 ? 1 : -1;
    const step = Math.min(22, box.width * 0.22);
    if (box.x + box.width + step > stage.clientWidth - 2) away = -1;
    if (box.x - step < 2) away = 1;
    const copy = card.cloneNode(true);
    copy.classList.add('fx-afterimage');
    copy.removeAttribute('aria-label');
    copy.removeAttribute('role');
    copy.setAttribute('aria-hidden', 'true');
    for (const extra of copy.querySelectorAll('.fx-tint')) extra.remove();
    copy.style.left = `${box.x}px`;
    copy.style.top = `${box.y}px`;
    copy.style.width = `${box.width}px`;
    copy.style.height = `${box.height}px`;
    fx.append(copy);
    animate(
      copy,
      [
        { opacity: 0.75, transform: 'translateX(0px)' },
        { opacity: 0.4, transform: `translateX(${away * 4}px)`, offset: 0.35 },
        { opacity: 0, transform: `translateX(${away * 8}px)` },
      ],
      { duration: 560, easing: 'ease-out' },
    ).then(() => copy.remove());
    animate(
      card,
      [
        { transform: 'translateX(0px) skewX(0deg)', easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' },
        { transform: `translateX(${away * step}px) skewX(${-away * 5}deg)`, offset: 0.24 },
        { transform: `translateX(${away * step}px) skewX(0deg)`, offset: 0.5, easing: 'cubic-bezier(0.5, 0, 0.3, 1)' },
        { transform: 'translateX(0px) skewX(0deg)' },
      ],
      { duration: 500 },
    );
    if (from) {
      const point = { x: middle, y: box.y + box.height / 2 };
      const angle = Math.atan2(point.y - from.y, point.x - from.x);
      const swish = mark('fx-swish', point);
      swish.style.width = `${Math.round(box.width * 1.3)}px`;
      const at = `translate(-50%, -50%) rotate(${((angle * 180) / Math.PI).toFixed(1)}deg)`;
      animate(
        swish,
        [
          { transform: `${at} translateX(-30%) scaleX(0.3)`, opacity: 0 },
          { transform: `${at} translateX(0%) scaleX(1)`, opacity: 0.9, offset: 0.35 },
          { transform: `${at} translateX(35%) scaleX(0.6)`, opacity: 0 },
        ],
        { duration: 320, easing: 'ease-out' },
      ).then(() => swish.remove());
    }
  }

  // A summon turns into another of its elements just before it strikes with it
  // (arena.js turnInto, the Arkanista's Żywiołak): its picture flares up white
  // and shrinks, and out of a short burst of the new element stands the other.
  async function turn(card, now, next, element) {
    const id = run();
    const { glow, specks: colors } = KINDS[element] ?? KINDS.arcane;
    const at = pictureOf(card);
    const point = { x: at.x + at.width / 2, y: at.y + at.height / 2 };
    const size = Math.min(at.width, at.height);
    await animate(now, [{ transform: 'scale(1)', filter: 'brightness(1)' }, { transform: 'scale(0.8)', filter: 'brightness(5) saturate(0.2)' }], { duration: 130, easing: 'ease-in', fill: 'forwards' });
    if (id !== run()) return;
    now.replaceWith(next);
    flare(point, glow, size * 1.15, 360);
    ring(point, glow, size * 1.25, 380);
    const [shape, gravity] = { fire: ['ember', -70], frost: ['shard', 260] }[element] ?? ['spark', 0];
    specks.burst({ x: point.x, y: point.y, count: 16, colors, speed: [80, 200], life: [280, 560], size: [1.4, 2.8], shape, gravity, drag: 2.4 });
    await animate(next, [{ transform: 'scale(1.22)', filter: 'brightness(3.4) saturate(0.3)' }, { transform: 'scale(1)', filter: 'brightness(1) saturate(1)' }], { duration: 200, easing: 'ease-out' });
  }

  // 953: the weapon a unit strikes with, its base (the picture) and family
  // (the swing); none for a creature, a summon or bare fists.
  function weaponOf(unit) {
    if (!unit || unit.summon || unit.monsterId) return null;
    if (!unit.weapon && unit.sound === 'fist') return null;
    const base = unit.weapon ?? CLASS_WEAPONS[unit.classId];
    if (!base) return null;
    const family = unit.weaponFamily ?? CLASS_WEAPONS[unit.classId] ?? 'sword';
    return { base, family: SWINGS[family] ? family : 'sword' };
  }

  // A weapon's picture in a box: the box stands at the hand (and moves with
  // its card), the picture turns about its grip in it.
  function blade(base, size) {
    const picture = itemSprite({ base });
    if (!picture) return null;
    const box = h('div', { class: 'fx-blade', 'aria-hidden': 'true' });
    picture.className = 'fx-blade-weapon';
    picture.removeAttribute('width');
    picture.removeAttribute('height');
    picture.style.width = `${size}px`;
    picture.style.height = `${size}px`;
    picture.style.transformOrigin = `${(GRIP[0] * size).toFixed(1)}px ${(GRIP[1] * size).toFixed(1)}px`;
    box.append(picture);
    fx.append(box);
    return { box, picture };
  }

  // The picture held with its grip at the box's corner, its blade along
  // `angle` (degrees on the screen), at `scale`, pushed `push` along it;
  // `mirror` flips it about its blade (a swing the other way round keeps the
  // axe's edge in front).
  function wielded(size, angle, scale = 1, push = 0, mirror = false) {
    const along = (angle * Math.PI) / 180;
    const x = -GRIP[0] * size + Math.cos(along) * push;
    const y = -GRIP[1] * size + Math.sin(along) * push;
    const axis = mirror ? -180 - ICON_AXIS : ICON_AXIS;
    return `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(angle - axis).toFixed(1)}deg) scale(${mirror ? -scale : scale}, ${scale})`;
  }

  // The blade's trail: a crescent behind it over the last `sweep` degrees of
  // its swing (for a thrust, streaks behind its point), fading toward its
  // tail. It turns with the blade, so it shows only while the blade moves
  // fast; drawn in the box under the picture.
  let trails = 0;
  function trailOf(box, { radius, width, sweep, color, thrust }) {
    const extent = Math.ceil(radius * 1.35 + width);
    const art = document.createElementNS(SVG_NS, 'svg');
    art.setAttribute('class', 'fx-blade-trail');
    art.setAttribute('viewBox', `${-extent} ${-extent} ${2 * extent} ${2 * extent}`);
    art.setAttribute('width', String(2 * extent));
    art.setAttribute('height', String(2 * extent));
    art.setAttribute('aria-hidden', 'true');
    art.style.left = `${-extent}px`;
    art.style.top = `${-extent}px`;
    art.style.transformOrigin = `${extent}px ${extent}px`;
    art.style.setProperty('--fx', color);
    const id = `fx-trail-${++trails}`;
    const defs = document.createElementNS(SVG_NS, 'defs');
    const fade = document.createElementNS(SVG_NS, 'linearGradient');
    fade.setAttribute('id', id);
    fade.setAttribute('gradientUnits', 'userSpaceOnUse');
    const tail = thrust ? { x: radius * 0.1, y: 0 } : { x: radius * Math.cos((-sweep * Math.PI) / 180), y: radius * Math.sin((-sweep * Math.PI) / 180) };
    const head = thrust ? { x: radius * 1.05, y: 0 } : { x: radius, y: 0 };
    fade.setAttribute('x1', tail.x.toFixed(1));
    fade.setAttribute('y1', tail.y.toFixed(1));
    fade.setAttribute('x2', head.x.toFixed(1));
    fade.setAttribute('y2', head.y.toFixed(1));
    for (const [offset, opacity] of [
      [0, 0],
      [0.55, 0.28],
      [1, 0.85],
    ]) {
      const stop = document.createElementNS(SVG_NS, 'stop');
      stop.setAttribute('offset', String(offset));
      stop.setAttribute('stop-color', color);
      stop.setAttribute('stop-opacity', String(opacity));
      fade.append(stop);
    }
    defs.append(fade);
    art.append(defs);
    const shape = document.createElementNS(SVG_NS, 'path');
    if (thrust) {
      // Streaks behind the point, along the blade.
      const lines = [-0.5, 0, 0.5].map((side, index) => {
        const y = (side * width).toFixed(1);
        const from = (radius * (index === 1 ? 0.05 : 0.3)).toFixed(1);
        return `M ${from} ${y} L ${(radius * 1.02).toFixed(1)} ${y}`;
      });
      shape.setAttribute('d', lines.join(' '));
      shape.setAttribute('class', 'fx-blade-streaks');
      shape.setAttribute('stroke', `url(#${id})`);
      shape.setAttribute('stroke-width', String(Math.max(1.5, width * 0.22)));
    } else {
      // The crescent: its outer edge at the blade's point, thickest at the
      // blade, thinning to nothing at its tail.
      const steps = 14;
      const outer = [];
      const inner = [];
      for (let step = 0; step <= steps; step++) {
        const share = step / steps;
        const angle = (-sweep * (1 - share) * Math.PI) / 180;
        const thick = width * share ** 0.75;
        outer.push(`${(radius * Math.cos(angle)).toFixed(1)} ${(radius * Math.sin(angle)).toFixed(1)}`);
        inner.unshift(`${((radius - thick) * Math.cos(angle)).toFixed(1)} ${((radius - thick) * Math.sin(angle)).toFixed(1)}`);
      }
      shape.setAttribute('d', `M ${outer.join(' L ')} L ${inner.join(' L ')} Z`);
      shape.setAttribute('class', 'fx-blade-crescent');
      shape.setAttribute('fill', `url(#${id})`);
    }
    art.append(shape);
    box.prepend(art);
    return art;
  }

  // 953 C: the weapon swung big in a blade's blow, in time with its card's
  // wind-up and lunge (strike() below), with its trail and afterimages.
  // `behind`: a strike out of the shadows, a thrust by its target from its
  // side. Returns the cut's line for the impact and the follow-through.
  function swing({ weapon, from, to, a, b, ux, uy, back, hit, windup, lunge, color, behind = false }) {
    const over = behind;
    const move = SWINGS[weapon.family];
    const thrust = Boolean(move.thrust) || behind;
    // From the target's side toward the arena's middle and a little from
    // behind it (so the blade stays inside the arena): the thrust's way
    // points back at the target.
    let wx = ux;
    let wy = uy;
    if (behind) {
      const side = b.x < stage.clientWidth / 2 ? 1 : -1;
      const fromX = side + ux * 0.4;
      const fromY = uy * 0.4;
      const length = Math.hypot(fromX, fromY) || 1;
      wx = -fromX / length;
      wy = -fromY / length;
    }
    const theta = (Math.atan2(wy, wx) * 180) / Math.PI;
    const share = windup / (windup + lunge);
    const total = (windup + lunge) / pace();
    const size = Math.round(reachOf(over ? to : from) * (over ? 1.05 : 1.35));
    const made = blade(weapon.base, size);
    if (!made) return null;
    const { box, picture } = made;
    const run0 = [];
    const keep = (animation) => {
      run0.push(track(animation));
      return animation;
    };
    // The box: at the striker's hand, toward its target, moving with its
    // card; for a strike out of the shadows, by the target.
    let hand = { x: 0, y: 0 };
    let points;
    if (over) {
      const gap = size * 1.05;
      const pivot = { x: b.x - wx * gap, y: b.y - wy * gap };
      points = [pivot, pivot, pivot];
    } else {
      const rise = from.offsetHeight * 0.12;
      hand = { x: ux * rise, y: uy * rise };
      points = [
        { x: a.x + hand.x, y: a.y + hand.y },
        { x: a.x + back.x + hand.x, y: a.y + back.y + hand.y },
        { x: a.x + hit.x + hand.x, y: a.y + hit.y + hand.y },
      ];
    }
    const at = (point) => `translate(${point.x.toFixed(1)}px, ${point.y.toFixed(1)}px)`;
    box.style.transform = at(points[0]);
    keep(box.animate([{ transform: at(points[0]), easing: EASE_WINDUP }, { transform: at(points[1]), offset: share, easing: EASE_LUNGE }, { transform: at(points[2]) }], { duration: total, fill: 'forwards' }));
    const angles = thrust ? null : move;
    // The swing goes the other way round when its raised blade would point
    // to the arena's nearer edge, so it stays in sight.
    let mirror = false;
    if (!thrust) {
      const raised = ((theta + angles.raised) * Math.PI) / 180;
      mirror = Math.cos(raised) * (a.x < stage.clientWidth / 2 ? 1 : -1) < 0;
    }
    const sign = mirror ? -1 : 1;
    const pose = (part) => (thrust ? theta : theta + sign * angles[part]);
    const reachBack = thrust ? -size * (over ? 0.25 : 0.22) : 0;
    const reachIn = thrust ? size * (over ? 0.22 : 0.3) : 0;
    picture.style.transform = wielded(size, pose('rest'), 0.85, 0, mirror);
    keep(
      picture.animate(
        [
          { transform: wielded(size, pose('rest'), 0.85, 0, mirror), opacity: 0, easing: EASE_WINDUP },
          { transform: wielded(size, pose('raised'), 1, reachBack, mirror), opacity: 1, offset: share, easing: EASE_LUNGE },
          { transform: wielded(size, pose('impact'), 1.04, reachIn, mirror), opacity: 1 },
        ],
        { duration: total, fill: 'forwards' },
      ),
    );
    // The trail turns (and for a thrust moves) with the blade, showing only
    // in the lunge.
    const trail = trailOf(box, {
      radius: size * 0.97,
      width: size * (thrust ? 0.16 : 0.4),
      sweep: 105,
      color,
      thrust,
    });
    const along = (angle, push = 0) => `rotate(${angle.toFixed(1)}deg) translateX(${push.toFixed(1)}px) scaleY(${sign})`;
    trail.style.transform = along(pose('rest'));
    trail.style.opacity = '0';
    keep(
      trail.animate(
        [
          { transform: along(pose('rest')), opacity: 0, easing: EASE_WINDUP },
          { transform: along(pose('raised'), reachBack), opacity: 0, offset: share, easing: EASE_LUNGE },
          { transform: along(pose('raised') + (pose('impact') - pose('raised')) * 0.45, reachBack + (reachIn - reachBack) * 0.45), opacity: 0.9, offset: share + (1 - share) * 0.55, easing: EASE_LUNGE },
          { transform: along(pose('impact'), reachIn), opacity: 1 },
        ],
        { duration: total, fill: 'forwards' },
      ),
    );
    // Afterimages of the weapon along the swing, each fading fast.
    if (!thrust) {
      for (const part of [0.5, 0.7, 0.86]) {
        const ghost = picture.cloneNode();
        ghost.classList.add('fx-blade-ghost');
        const angle = pose('raised') + (pose('impact') - pose('raised')) * lungeCurve(part);
        ghost.style.transform = wielded(size, angle, 1, 0, mirror);
        ghost.style.opacity = '0';
        box.insertBefore(ghost, picture);
        const moment = share + part * (1 - share);
        keep(
          ghost.animate(
            [
              { opacity: 0 },
              { opacity: 0, offset: moment - 0.001 },
              { opacity: 0.42, offset: moment },
              { opacity: 0, offset: Math.min(1, moment + 0.2) },
              { opacity: 0 },
            ],
            { duration: total, fill: 'forwards' },
          ),
        );
      }
    }
    return {
      thrust,
      // The cut's line on the target: along the blade's way at the impact.
      along: thrust ? theta : pose('impact') + 90,
      async follow(through) {
        const rest = over ? points[2] : { x: a.x + hand.x, y: a.y + hand.y };
        const past = over ? points[2] : { x: a.x + through.x + hand.x, y: a.y + through.y + hand.y };
        const end = thrust ? wielded(size, pose('impact'), 1, reachIn * 0.3, mirror) : wielded(size, pose('end'), 1, 0, mirror);
        animate(
          trail,
          [
            { transform: along(pose('impact'), reachIn), opacity: 1, easing: 'ease-out' },
            { transform: thrust ? along(pose('impact'), reachIn * 0.3) : along(pose('end')), opacity: 0, offset: 0.4 },
            { transform: thrust ? along(pose('impact'), reachIn * 0.3) : along(pose('end')), opacity: 0 },
          ],
          { duration: 380, fill: 'forwards' },
        );
        await Promise.all([
          animate(box, [{ transform: at(points[2]), easing: 'ease-out' }, { transform: at(past), offset: 0.18 }, { transform: at(rest) }], { duration: 380, fill: 'forwards' }),
          animate(
            picture,
            [
              { transform: wielded(size, pose('impact'), 1.04, reachIn, mirror), opacity: 1, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' },
              { transform: end, opacity: 1, offset: 0.3 },
              { transform: end, opacity: 0, offset: 0.62 },
              { transform: end, opacity: 0 },
            ],
            { duration: 380, fill: 'forwards' },
          ),
        ]);
        for (const animation of run0) animation.cancel();
        box.remove();
      },
    };
  }

  // The attacker reaches the target: a blow with a wind-up, the lunge and
  // its follow-through; an arrow or a spell drawn back, let go and flying
  // with its trail. A strike cut short (Pomiń, Powtórz) lands nowhere.
  // 964: a dagger of the Taniec ostrzy thrown spinning at its foe: the
  // Nocny Tancerz's own weapon's picture (a dagger without one).
  async function thrownDagger(actor, a, b) {
    const picture = itemSprite({ base: weaponOf(actor)?.base ?? 'dagger' });
    const art = pictureOf(cards.get(actor.id).card);
    const size = Math.round(Math.min(art.width, art.height) * 0.55);
    const box = h('div', { class: 'fx-thrown', 'aria-hidden': 'true' });
    box.style.setProperty('--size', `${size}px`);
    if (picture) {
      picture.removeAttribute('width');
      picture.removeAttribute('height');
      picture.className = 'fx-thrown-weapon';
      box.append(picture);
    }
    fx.append(box);
    const flight = 330;
    specks.trail({ from: a, to: b, duration: flight, colors: ['#efe8ff', '#d9ccff', '#a690e8'], rate: 120, sizes: [1.2, 2.4], life: [200, 380], shape: 'spark' });
    const spin = Math.sign(b.x - a.x || 1) * 900;
    await animate(
      box,
      [
        { transform: `translate(${a.x.toFixed(1)}px, ${a.y.toFixed(1)}px) translate(-50%, -50%) rotate(0deg) scale(0.7)`, opacity: 0 },
        { opacity: 1, offset: 0.15 },
        { transform: `translate(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px) translate(-50%, -50%) rotate(${spin}deg) scale(1)`, opacity: 1 },
      ],
      { duration: flight, easing: 'cubic-bezier(0.4, 0, 0.8, 0.6)' },
    );
    box.remove();
  }
  async function thrown(actor, a, b, onImpact, settle, id) {
    playSound('swing');
    await thrownDagger(actor, a, b);
    if (id !== run()) return;
    onImpact();
    await settle();
    await later(220);
  }

  // 964: the Cień-sobowtór's blow: its Widmo's shadow steps out of its
  // side (where it stands, skill-fx.js doubleRise()), dashes at the foe
  // and strikes, then melts away; the Widmo's card stays where it is.
  async function shadowDash(from, a, b) {
    const source = from.querySelector('.unit-art');
    if (!source) return;
    const art = pictureOf(from);
    const figure = Math.min(art.width, art.height);
    const copy = source.cloneNode(true);
    copy.querySelector('.unit-level')?.remove();
    copy.classList.add('fx-shade', 'fx-shade--double');
    copy.setAttribute('aria-hidden', 'true');
    copy.style.left = `${art.x.toFixed(1)}px`;
    copy.style.top = `${art.y.toFixed(1)}px`;
    copy.style.width = `${art.width.toFixed(1)}px`;
    copy.style.height = `${art.height.toFixed(1)}px`;
    fx.append(copy);
    const middle = { x: art.x + art.width / 2, y: art.y + art.height / 2 };
    const dx = b.x - middle.x;
    const dy = b.y - middle.y;
    const length = Math.hypot(dx, dy) || 1;
    const reach = Math.max(0, length - figure * 0.55);
    const to = { x: (dx / length) * reach, y: (dy / length) * reach };
    const side = -figure * 0.18;
    await animate(
      copy,
      [
        { transform: `translate(${side.toFixed(1)}px, 0px) scale(0.92)`, opacity: 0 },
        { transform: `translate(${side.toFixed(1)}px, 0px) scale(1)`, opacity: 0.9, offset: 0.3 },
        { transform: `translate(${to.x.toFixed(1)}px, ${to.y.toFixed(1)}px) scale(1.04)`, opacity: 0.95 },
      ],
      { duration: 300, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' },
    );
    if (!copy.isConnected) return;
    animate(
      copy,
      [
        { transform: `translate(${to.x.toFixed(1)}px, ${to.y.toFixed(1)}px) scale(1.04)`, opacity: 0.95 },
        { transform: `translate(${(to.x * 0.9).toFixed(1)}px, ${(to.y * 0.9 - 6).toFixed(1)}px) scale(1.08)`, opacity: 0 },
      ],
      { duration: 380, easing: 'ease-out' },
    ).then(() => copy.remove());
  }
  async function doubled(from, a, b, onImpact, settle, id) {
    playSound('swing');
    await shadowDash(from, a, b);
    if (id !== run()) return;
    onImpact();
    await settle();
    await later(300);
  }

  // 964: the Dotyk śmierci: a hand of bone comes down over the foe, its
  // fingers spread, and closes on it; the blow lands as it grips, and it
  // lets go a moment after (skill-fx.js deathTouch() draws the rest).
  async function boneTouch(to, color) {
    const art = pictureOf(to);
    const figure = Math.min(art.width, art.height);
    const hand = h('div', { class: 'fx-bonehand', 'aria-hidden': 'true' });
    hand.style.setProperty('--size', `${Math.round(figure * 0.74)}px`);
    hand.style.setProperty('--fx', color);
    hand.style.left = `${(art.x + art.width / 2).toFixed(1)}px`;
    hand.style.top = `${(art.y + art.height * 0.3).toFixed(1)}px`;
    hand.innerHTML = BONE_HAND;
    fx.append(hand);
    const fall = Math.round(figure * 0.35);
    await animate(
      hand,
      [
        { transform: `translate(-50%, -50%) translateY(${-fall}px) scale(0.85)`, opacity: 0 },
        { transform: `translate(-50%, -50%) translateY(${Math.round(-fall * 0.4)}px) scale(1)`, opacity: 1, offset: 0.45 },
        { transform: 'translate(-50%, -50%) translateY(0px) scale(1)', opacity: 1 },
      ],
      { duration: 420, easing: 'ease-in' },
    );
    if (!hand.isConnected) return;
    animate(hand.querySelector('.fx-hand-open'), [{ opacity: 1 }, { opacity: 0 }], { duration: 90, fill: 'forwards' });
    animate(hand.querySelector('.fx-hand-closed'), [{ opacity: 0 }, { opacity: 1 }], { duration: 90, fill: 'forwards' });
    animate(
      hand,
      [
        { transform: 'translate(-50%, -50%) translateY(0px) scale(1)', opacity: 1 },
        { transform: 'translate(-50%, -50%) translateY(2px) scale(0.96)', opacity: 1, offset: 0.15 },
        { transform: 'translate(-50%, -50%) translateY(2px) scale(0.96)', opacity: 1, offset: 0.6 },
        { transform: 'translate(-50%, -50%) translateY(-6px) scale(0.92)', opacity: 0 },
      ],
      { duration: 720, easing: 'ease-in-out' },
    ).then(() => hand.remove());
    await later(90);
  }
  async function touched(to, color, onImpact, settle, id) {
    playSound('magic');
    await boneTouch(to, color);
    if (id !== run()) return;
    onImpact();
    await settle();
    await later(320);
  }

  // 964: the Ścięcie: one cut across the field. The Królobójca crouches
  // and flickers, and a thin line of light shoots from it straight through
  // its foe and a little past it; the blow lands as the line crosses the
  // foe (skill-fx.js marks where the cut falls and opens it).
  async function crossCut(from, a, b, color, onImpact, settle, id) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy) || 1;
    const ux = dx / length;
    const uy = dy / length;
    // A little past the foe, kept on the stage.
    const room = (value, way, size) => (way > 0.001 ? (size - 4 - value) / way : way < -0.001 ? (value - 4) / -way : Infinity);
    const beyond = Math.max(0, Math.min(36, room(b.x, ux, arena.clientWidth), room(b.y, uy, arena.clientHeight)));
    playSound('swing');
    await animate(from, [{ transform: 'translateY(0px) scale(1)' }, { transform: 'translateY(2px) scale(0.94)' }], { duration: 170, easing: 'ease-in' });
    if (id !== run()) return;
    const line = h('div', { class: 'fx-crosscut', 'aria-hidden': 'true' });
    line.style.setProperty('--fx', color);
    line.style.left = `${a.x.toFixed(1)}px`;
    line.style.top = `${a.y.toFixed(1)}px`;
    line.style.width = `${(length + beyond).toFixed(1)}px`;
    fx.append(line);
    const turn = `rotate(${Math.atan2(dy, dx).toFixed(4)}rad)`;
    const reached = (length / (length + beyond)).toFixed(3);
    animate(
      from,
      [
        { transform: 'translateY(2px) scale(0.94)', opacity: 1 },
        { transform: `translate(${(ux * 8).toFixed(1)}px, ${(uy * 8).toFixed(1)}px) scale(1)`, opacity: 0.25, offset: 0.25 },
        { transform: 'translateY(0px) scale(1)', opacity: 1 },
      ],
      { duration: 420, easing: 'ease-out' },
    );
    await animate(line, [{ transform: `${turn} scaleX(0)` }, { transform: `${turn} scaleX(${reached})` }], { duration: 110, easing: 'cubic-bezier(0.2, 0, 0.6, 1)' });
    if (id !== run() || !line.isConnected) {
      line.remove();
      return;
    }
    onImpact();
    animate(
      line,
      [
        { transform: `${turn} scaleX(${reached})`, opacity: 1 },
        { transform: `${turn} scaleX(1)`, opacity: 0.9, offset: 0.25 },
        { transform: `${turn} scaleX(1) scaleY(0.2)`, opacity: 0 },
      ],
      { duration: 460, easing: 'ease-out' },
    ).then(() => line.remove());
    await settle();
    await later(340);
  }

  // 964: the Cios ostateczny: while time stands still (skill-fx.js
  // stillTime()), the Bogobójca crosses the field in frozen steps: still
  // grey copies of it show one after another along its way to the foe,
  // and the blow lands at the last one (skill-fx.js finalCleave()).
  async function timeWalk(from, b, onImpact, settle, id) {
    const source = from.querySelector('.unit-art');
    const art = pictureOf(from);
    const figure = Math.min(art.width, art.height);
    const dx = b.x - (art.x + art.width / 2);
    const dy = b.y - (art.y + art.height / 2);
    const length = Math.hypot(dx, dy) || 1;
    const reach = Math.max(0, length - figure * 0.75);
    playSound('swing');
    await later(200);
    if (id !== run()) return;
    animate(from, [{ opacity: 1 }, { opacity: 0.15, offset: 0.12 }, { opacity: 0.15, offset: 0.8 }, { opacity: 1 }], { duration: 1000 });
    if (source) {
      [0.3, 0.62, 0.94].forEach((share, index) => {
        const copy = source.cloneNode(true);
        copy.querySelector('.unit-level')?.remove();
        copy.classList.add('fx-shade', 'fx-shade--frozen');
        copy.setAttribute('aria-hidden', 'true');
        copy.style.left = `${(art.x + (dx / length) * reach * share).toFixed(1)}px`;
        copy.style.top = `${(art.y + (dy / length) * reach * share).toFixed(1)}px`;
        copy.style.width = `${art.width.toFixed(1)}px`;
        copy.style.height = `${art.height.toFixed(1)}px`;
        fx.append(copy);
        animate(
          copy,
          [
            { opacity: 0 },
            { opacity: 0.9, offset: 0.06 },
            { opacity: 0.8, offset: 0.65 },
            { opacity: 0 },
          ],
          { duration: 940 - index * 140, delay: index * 140, fill: 'backwards' },
        ).then(() => copy.remove());
      });
    }
    await later(400);
    if (id !== run()) return;
    onImpact();
    await settle();
    await later(460);
  }

  async function strike(actor, target, onImpact, style = {}) {
    const id = run();
    const from = cards.get(actor.id).card;
    const to = cards.get(target.id).card;
    const a = centerOf(from);
    const b = centerOf(to);
    const stop = style.blow?.stop ?? 0;
    const settle = async () => {
      if (stop) await later(stop);
    };
    // A creature strikes in its own kind (creature-fx.js); with the
    // animations off it keeps the calm moves below.
    const creature = style.blow?.creature;
    if (creature && motion() && !style.orb && !style.teleport) return creatures.strike(creature, { actor, target, from, to, onImpact, settle, id, blow: style.blow });
    // 961: a wolf leaps at its foe and bites; a bird dives at it out of the
    // sky; the ball of lightning over the archer strikes; a shot that went
    // on through its last target flies on into this one.
    if (motion()) {
      if (style.orb === 'bite') return bite(from, to, a, b, onImpact, settle, id);
      // The fourth forms' creatures: the bear rushes at its foe and its paw
      // strikes (no jaws); the ancient oak only leans at its foe and its
      // branches lash it (skill-fx.js draws the claws and the branches).
      if (style.orb === 'maul') return bite(from, to, a, b, onImpact, settle, id, { jaws: false });
      if (style.orb === 'lash') return bite(from, to, a, b, onImpact, settle, id, { jaws: false, reach: 0.12 });
      if (style.orb === 'falcon' || style.orb === 'eagle') {
        const picture = monsterSprite(style.orb);
        if (picture) return dive(style.orb, picture, from, to, a, onImpact, settle, id);
      }
      if (style.orb === 'thunder-orb') return zap(from, b, style.color, onImpact, settle, id);
      // The Gromowładny's great ball over the battlefield strikes.
      if (style.orb === 'globe') return globeZap(b, style.color, onImpact, settle, id);
      // The fifth forms: the Narodziny słońca's sun shines its ray.
      if (style.orb === 'sun') return sunRay(b, style.color, onImpact, settle, id);
      if (THROUGH.has(style.orb) && style.blow?.event?.pierced) return onward(actor, a, b, style, onImpact, settle, id);
      // 962: the Miażdżący cios's force goes on through its target into
      // the one behind.
      if (style.orb === 'smash' && style.blow?.event?.pierced) return smashOn(actor, a, b, style, onImpact, settle, id);
      // 964: a dagger of the Taniec ostrzy thrown at its foe; the
      // Cień-sobowtór's shadow dashing out at it; the Dotyk śmierci's hand
      // of bone closing on it.
      if (style.orb === 'thrown') return thrown(actor, a, b, onImpact, settle, id);
      if (style.orb === 'double') return doubled(from, a, b, onImpact, settle, id);
      if (style.orb === 'touch') return touched(to, style.color ?? '#7fbf3f', onImpact, settle, id);
      // 964: the Ścięcie's cut across the field; the Cios ostateczny's
      // steps through stopped time.
      if (style.orb === 'crosscut') return crossCut(from, a, b, style.color ?? '#b9a3f0', onImpact, settle, id);
      if (style.orb === 'timewalk') return timeWalk(from, b, onImpact, settle, id);
    }
    if (style.teleport && motion()) {
      playSound('swing');
      // 953: out of the shadows, the weapon thrusts by the target.
      const weapon = weaponOf(actor);
      const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const way = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
      const still = { x: 0, y: 0 };
      const sneak = weapon ? swing({ weapon, from, to, a, b, ux: way.x, uy: way.y, back: still, hit: still, windup: 120, lunge: 100, color: style.color ?? '#a690e8', behind: true }) : null;
      await animate(from, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0.12, transform: 'scale(0.94)' }], { duration: 220 });
      if (id !== run()) return;
      if (sneak && style.blow) style.blow.swing = sneak;
      onImpact();
      await settle();
      sneak?.follow({ x: 0, y: 0 });
      await animate(from, [{ opacity: 0.12, transform: 'scale(0.94)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 260 });
      await later(200);
      return;
    }
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const distance = Math.hypot(dx, dy) || 1;
    const ux = dx / distance;
    const uy = dy / distance;
    // (964: the risen dead lunge at their foes like fighters.)
    if (actor.strike === 'melee' || (style.orb === 'lunge' && motion())) {
      const quiet = !motion();
      // 953: the weapon swung with the blow; the card lunges less, as the
      // weapon reaches the target.
      const weapon = quiet ? null : weaponOf(actor);
      const move = weapon ? SWINGS[weapon.family] : null;
      const reach = quiet ? 0.3 : weapon ? 0.5 : 0.62;
      const hit = { x: dx * reach, y: dy * reach };
      const back = quiet ? { x: 0, y: 0 } : { x: -ux * 9, y: -uy * 9 };
      const lean = quiet ? 0 : ux >= 0 ? 3 : -3;
      const pose = (point, scale, turn) => `translate(${point.x.toFixed(1)}px, ${point.y.toFixed(1)}px) scale(${scale}) rotate(${turn}deg)`;
      const windup = quiet ? 0 : (move?.windup ?? 130);
      const lunge = quiet ? 190 : (move?.lunge ?? 150);
      from.classList.add('unit--acting');
      playSound('swing');
      const out = track(
        from.animate(
          quiet
            ? [{ transform: pose({ x: 0, y: 0 }, 1, 0) }, { transform: pose(hit, 1.07, 0) }]
            : [
                { transform: pose({ x: 0, y: 0 }, 1, 0), easing: 'cubic-bezier(0.3, 0, 0.4, 1)' },
                { transform: pose(back, 0.95, -lean), offset: windup / (windup + lunge), easing: 'cubic-bezier(0.55, 0, 0.9, 0.45)' },
                { transform: pose(hit, 1.08, lean) },
              ],
          { duration: (windup + lunge) / pace(), easing: quiet ? 'cubic-bezier(0.5, 0, 0.75, 0.4)' : 'linear', fill: 'forwards' },
        ),
      );
      const steel = style.blow && style.blow.kind !== 'physical' ? style.blow.glow : '#f1e6cc';
      const swung = weapon ? swing({ weapon, from, to, a, b, ux, uy, back, hit, windup, lunge, color: steel }) : null;
      await out.finished.catch(() => {});
      if (id !== run()) return;
      if (swung && style.blow) style.blow.swing = swung;
      // (962: where the Miażdżący cios's force goes on from.)
      if (style.orb === 'smash') shotFrom = { actor: actor.id, point: b };
      onImpact();
      await settle();
      if (id !== run()) return;
      const through = { x: hit.x + ux * 7, y: hit.y + uy * 7 };
      await Promise.all([
        swung?.follow(through),
        animate(
          from,
          quiet
            ? [{ transform: pose(hit, 1.07, 0) }, { transform: pose({ x: 0, y: 0 }, 1, 0) }]
            : [
                { transform: pose(hit, 1.08, lean), easing: 'ease-out' },
                { transform: pose(through, 1.06, lean * 0.5), offset: 0.18, easing: 'cubic-bezier(0.3, 0, 0.4, 1.35)' },
                { transform: pose({ x: 0, y: 0 }, 1, 0) },
              ],
          { duration: quiet ? 240 : 380, easing: quiet ? 'ease-out' : 'linear' },
        ).then(() => out.cancel()),
        later(260),
      ]);
      if (id === run()) from.classList.remove('unit--acting');
      return;
    }

    const magic = actor.strike === 'magic';
    const color = style.color ?? (magic ? kit.elementColor(actor.element) : null);
    playSound(magic ? 'magic' : 'shot');
    if (motion()) {
      // Drawn back (a bow's string, a spell gathering), then let go: the
      // card's recoil plays on while the projectile flies.
      if (magic) tint(from, color, 0.45, 300);
      // (961: the Mistrzowski strzał draws its bowstring to the ear, and
      // so does the Kometa.)
      const long = style.orb === 'master' || style.orb === 'comet';
      await animate(
        from,
        [
          { transform: 'translate(0px, 0px) scale(1)', easing: 'ease-out' },
          { transform: `translate(${(-ux * (long ? 10 : 5)).toFixed(1)}px, ${(-uy * (long ? 10 : 5)).toFixed(1)}px) scale(${long ? 1.1 : 1.06})`, offset: long ? 0.85 : 0.72, easing: 'ease-in' },
          { transform: `translate(${(ux * 3).toFixed(1)}px, ${(uy * 3).toFixed(1)}px) scale(1.02)` },
        ],
        { duration: long ? 460 : 200 },
      );
      if (id !== run()) return;
      animate(
        from,
        [
          { transform: `translate(${(ux * 3).toFixed(1)}px, ${(uy * 3).toFixed(1)}px) scale(1.02)` },
          { transform: `translate(${(-ux * 1.5).toFixed(1)}px, ${(-uy * 1.5).toFixed(1)}px) scale(0.99)`, offset: 0.45 },
          { transform: 'translate(0px, 0px) scale(1)' },
        ],
        { duration: 300, easing: 'ease-out' },
      );
    } else {
      await animate(from, [{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }], { duration: 160 });
      if (id !== run()) return;
    }
    // 961: a harpoon on its rope; the Mistrzowski strzał's blazing arrow;
    // the Strzał z ukrycia's arrow out of hiding.
    if (style.orb === 'harpoon' && motion()) {
      const line = await harpoonShot(a, b, from, to, style.color ?? '#b07d4f');
      if (id !== run()) return;
      const hit = Boolean(style.blow) && !style.blow.missed;
      if (hit) style.blow.yank = line.yank;
      onImpact();
      if (!hit) line.drop();
      await settle();
      await later(300);
      if (!line.used) line.drop();
      return;
    }
    if ((style.orb === 'master' || style.orb === 'ambush') && motion()) {
      await (style.orb === 'master' ? masterArrow(a, b, color) : shadeArrow(a, b));
      if (id !== run()) return;
      if (style.orb === 'master') shotFrom = { actor: actor.id, point: b };
      onImpact();
      await settle();
      await later(300);
      return;
    }
    // The fifth forms: the Kometa's arrow loosed up into the sky comes down
    // on its foe as a comet.
    if (style.orb === 'comet' && motion()) {
      await cometFall(a, b, color);
      if (id !== run()) return;
      shotFrom = { actor: actor.id, point: b };
      onImpact();
      await settle();
      await later(300);
      return;
    }
    // 963: the Wyrok's sword comes down on its foe; the Ostateczny wyrok's
    // spear of holy fire flies at it; the Sąd ostateczny's light comes down
    // from the sky opened over it (skill-fx.js) a moment after its call.
    if ((style.orb === 'sentence' || style.orb === 'holy-spear' || style.orb === 'heavens') && motion()) {
      if (style.orb === 'sentence') await sentence(to, style.color ?? '#f2d675');
      else if (style.orb === 'holy-spear') await holySpear(a, b);
      else await later(460);
      if (id !== run()) return;
      onImpact();
      await settle();
      await later(300);
      return;
    }
    // A fireball (the Mag's Kula ognia and the skills drawn like it, 956):
    // a burning orb in an arc.
    if (style.orb === 'fire' && motion()) {
      await fireball(a, b, id);
      if (id !== run()) return;
      onImpact();
      await settle();
      await later(300);
      return;
    }
    // 960: a star of ice spinning (Lodowa gwiazda) or a lance
    // of ice flying straight (Lodowa włócznia), formed at the caster
    // (skill-fx.js forge()).
    if ((style.orb === 'ice-star' || style.orb === 'ice-lance') && motion()) {
      await (style.orb === 'ice-star' ? iceStar(a, b) : iceLance(a, b));
      if (id !== run()) return;
      onImpact();
      await settle();
      await later(300);
      return;
    }
    const tail = motion();
    const bolt = h('span', {
      // (961: a shot that goes through its target stays an arrow, big or not.)
      class: ['projectile', `projectile--${magic ? 'magic' : 'arrow'}`, style.big && !THROUGH.has(style.orb) && 'projectile--big', style.glow && 'projectile--glow', tail && 'projectile--tail'].filter(Boolean).join(' '),
    });
    if (magic || style.color) bolt.style.setProperty('--fx', color);
    fx.append(bolt);
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    const flight = magic ? 330 : 240;
    if (tail) {
      // The path lit behind the projectile, fading after it lands, and a
      // spell's embers shed along it.
      const streak = mark(`fx-trail${magic ? ' fx-trail--magic' : ''}`, a, { '--fx': color ?? '#efe3c8' });
      streak.style.width = `${Math.round(distance)}px`;
      const at = `translate(0px, -50%) rotate(${angle.toFixed(1)}deg)`;
      animate(
        streak,
        [
          { transform: `${at} scaleX(0)`, opacity: 0.85, easing: 'ease-in' },
          { transform: `${at} scaleX(1)`, opacity: 0.85, offset: flight / (flight + 300), easing: 'ease-out' },
          { transform: `${at} scaleX(1)`, opacity: 0 },
        ],
        { duration: flight + 300 },
      ).then(() => streak.remove());
      if (magic) specks.trail({ from: a, to: b, duration: flight, colors: [color, '#ffffff'], rate: 55 });
    }
    await animate(
      bolt,
      [
        { transform: `translate(${a.x}px, ${a.y}px) rotate(${angle}deg) scale(0.6)`, opacity: 0 },
        { opacity: 1, offset: 0.15 },
        { transform: `translate(${b.x}px, ${b.y}px) rotate(${angle}deg) scale(1)`, opacity: 1 },
      ],
      { duration: flight, easing: 'ease-in' },
    );
    bolt.remove();
    if (id !== run()) return;
    if (THROUGH.has(style.orb)) shotFrom = { actor: actor.id, point: b };
    onImpact();
    await settle();
    await later(300);
  }

  // A fireball flying from `a` to `b` in an arc, spinning and flickering,
  // shedding embers and wisps of smoke on its way.
  async function fireball(a, b, id) {
    const distance = Math.hypot(b.x - a.x, b.y - a.y);
    const size = Math.round(Math.min(46, Math.max(28, distance * 0.16)));
    const lift = Math.min(70, distance * 0.24);
    const control = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - lift * 2 };
    const at = (t) => ({
      x: (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * control.x + t * t * b.x,
      y: (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * control.y + t * t * b.y,
    });
    const steps = 12;
    const flight = 470;
    const points = Array.from({ length: steps + 1 }, (_, index) => at(Math.pow(index / steps, 1.25)));
    const orb = h('span', { class: 'fx-fireball' });
    orb.style.setProperty('--size', `${size}px`);
    fx.append(orb);
    const frames = points.map((point, index) => ({
      transform: `translate(${point.x.toFixed(1)}px, ${point.y.toFixed(1)}px) translate(-50%, -50%) rotate(${index * 38}deg) scale(${(0.75 + (index / steps) * 0.35).toFixed(2)})`,
      opacity: index === 0 ? 0.4 : 1,
    }));
    const FIRE = ['#fff1c1', '#ffd27a', '#ff8a3d', '#ff5a1f'];
    const sheds = points.slice(0, -1).map((point, index) =>
      later((index * flight) / steps).then(() => {
        if (id !== run()) return;
        specks.trail({ from: point, to: points[index + 1], duration: flight / steps, colors: FIRE, rate: 220, sizes: [2, 4.4], life: [200, 440], shape: 'ember' });
        if (index % 3 === 1) specks.burst({ x: point.x, y: point.y, count: 1, colors: ['#4a3d35', '#5d4c40'], speed: [8, 20], life: [520, 760], size: [5, 8], shape: 'dust', gravity: -24, drag: 1.5 });
      }),
    );
    await animate(orb, frames, { duration: flight, easing: 'linear' });
    orb.remove();
    await Promise.all(sheds);
  }

  // 960: a star of ice flying from `a` to `b`, spinning, shedding frost.
  async function iceStar(a, b) {
    const distance = Math.hypot(b.x - a.x, b.y - a.y);
    const size = Math.round(Math.min(40, Math.max(24, distance * 0.14)));
    const star = h('span', { class: 'fx-icestar' });
    star.innerHTML = ICE_STAR;
    star.style.setProperty('--size', `${size}px`);
    fx.append(star);
    // It takes the place of the one formed at the caster.
    for (const formed of fx.querySelectorAll('.fx-forged')) formed.remove();
    const flight = 380;
    const frames = [0, 0.25, 0.5, 0.75, 1].map((share) => ({
      transform: `translate(${(a.x + (b.x - a.x) * share).toFixed(1)}px, ${(a.y + (b.y - a.y) * share).toFixed(1)}px) translate(-50%, -50%) rotate(${Math.round(share * 720)}deg) scale(${(0.8 + share * 0.3).toFixed(2)})`,
    }));
    specks.trail({ from: a, to: b, duration: flight, colors: ['#ffffff', '#cfefff', '#8fd3ff'], rate: 120, sizes: [1.2, 2.6], life: [240, 460], shape: 'mote' });
    await animate(star, frames, { duration: flight, easing: 'cubic-bezier(0.45, 0, 0.8, 0.55)' });
    star.remove();
  }

  // 960: a lance of ice flying straight from `a` (its tail there) until its
  // point reaches `b`, with a frosty trail.
  async function iceLance(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const distance = Math.hypot(dx, dy) || 1;
    const angle = Math.atan2(dy, dx);
    const length = Math.round(Math.min(110, Math.max(60, distance * 0.42)));
    const lance = h('span', { class: 'fx-lance' });
    lance.innerHTML = ICE_LANCE;
    lance.style.width = `${length}px`;
    fx.append(lance);
    for (const formed of fx.querySelectorAll('.fx-forged')) formed.remove();
    const start = { x: a.x + (dx / distance) * length, y: a.y + (dy / distance) * length };
    const point = (at) => `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) rotate(${angle.toFixed(4)}rad) translate(-100%, -50%)`;
    const flight = 240;
    const streak = mark('fx-trail fx-trail--magic', start, { '--fx': '#bfe8ff' });
    streak.style.width = `${Math.round(Math.max(0, distance - length))}px`;
    const along = `translate(0px, -50%) rotate(${((angle * 180) / Math.PI).toFixed(1)}deg)`;
    animate(
      streak,
      [
        { transform: `${along} scaleX(0)`, opacity: 0.85, easing: 'ease-in' },
        { transform: `${along} scaleX(1)`, opacity: 0.85, offset: flight / (flight + 300), easing: 'ease-out' },
        { transform: `${along} scaleX(1)`, opacity: 0 },
      ],
      { duration: flight + 300 },
    ).then(() => streak.remove());
    specks.trail({ from: start, to: b, duration: flight, colors: ['#ffffff', '#dff4ff', '#8fd3ff'], rate: 90, sizes: [1.2, 2.4], life: [220, 420], shape: 'mote' });
    await animate(lance, [{ transform: point(start), opacity: 1 }, { transform: point(b), opacity: 1 }], { duration: flight, easing: 'cubic-bezier(0.5, 0, 0.9, 0.5)' });
    lance.remove();
  }

  // 963: the Wyrok's sword of the sentence: it appears over its foe's head,
  // point down, and comes down on it (skill-fx.js sentenceHit() lands it).
  async function sentence(to, color) {
    const art = pictureOf(to);
    const figure = Math.min(art.width, art.height);
    const height = Math.round(figure * 1.02);
    const sword = mark('fx-sentence', { x: art.x + art.width / 2, y: 0 }, { '--fx': color, '--size': `${height}px` });
    sword.innerHTML = SENTENCE_SWORD;
    // Its point (at 98% of its height) ends at the foe's middle.
    const end = art.y + art.height * 0.55 - height * 0.48;
    const start = Math.min(end - 6, Math.max(height * 0.5 + 2, end - figure * 0.55));
    const at = (y, scale = 1) => `translate(-50%, ${(y - height / 2).toFixed(1)}px) scale(${scale})`;
    await animate(
      sword,
      [
        { transform: at(start, 0.85), opacity: 0 },
        { transform: at(start), opacity: 1, offset: 0.4, easing: 'ease-out' },
        { transform: at(start), opacity: 1, offset: 0.58, easing: 'cubic-bezier(0.6, 0, 0.9, 0.5)' },
        { transform: at(end), opacity: 1 },
      ],
      { duration: 360 },
    );
    animate(
      sword,
      [
        { transform: at(end), opacity: 1 },
        { transform: at(end), opacity: 1, offset: 0.5 },
        { transform: at(end - 8), opacity: 0 },
      ],
      { duration: 380, easing: 'ease-out' },
    ).then(() => sword.remove());
  }

  // 963: the Ostateczny wyrok's spear of holy fire, thrown straight at its
  // foe with a trail of embers.
  async function holySpear(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const distance = Math.hypot(dx, dy) || 1;
    const angle = Math.atan2(dy, dx);
    const length = Math.round(Math.min(120, Math.max(64, distance * 0.45)));
    const spear = h('span', { class: 'fx-holyspear' });
    spear.innerHTML = HOLY_SPEAR;
    spear.style.width = `${length}px`;
    fx.append(spear);
    const start = { x: a.x + (dx / distance) * length * 0.6, y: a.y + (dy / distance) * length * 0.6 };
    const point = (at) => `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) rotate(${angle.toFixed(4)}rad) translate(-100%, -50%)`;
    const flight = 220;
    const streak = mark('fx-trail fx-trail--magic', start, { '--fx': '#ffd27a' });
    streak.style.width = `${Math.round(Math.max(0, distance - length * 0.6))}px`;
    const along = `translate(0px, -50%) rotate(${((angle * 180) / Math.PI).toFixed(1)}deg)`;
    animate(
      streak,
      [
        { transform: `${along} scaleX(0)`, opacity: 0.9, easing: 'ease-in' },
        { transform: `${along} scaleX(1)`, opacity: 0.9, offset: flight / (flight + 320), easing: 'ease-out' },
        { transform: `${along} scaleX(1)`, opacity: 0 },
      ],
      { duration: flight + 320 },
    ).then(() => streak.remove());
    specks.trail({ from: start, to: b, duration: flight, colors: ['#ffffff', '#fff1c1', '#ffd27a', '#ffb347'], rate: 110, sizes: [1.2, 2.6], life: [260, 480], shape: 'ember' });
    await animate(
      spear,
      [
        { transform: point(start), opacity: 0 },
        { transform: point(start), opacity: 1, offset: 0.12 },
        { transform: point(b), opacity: 1 },
      ],
      { duration: flight, easing: 'cubic-bezier(0.5, 0, 0.9, 0.5)' },
    );
    spear.remove();
  }

  // ——— 961: the evolved Łucznik's blows ———

  // Where the last shot that goes on through its targets went in: the next
  // blow of its pierce flies on from there.
  let shotFrom = null; // { actor, point }

  // The box of a card's picture (its upper half when it has none).
  function pictureOf(card) {
    const art = card.querySelector('.unit-art');
    if (art) return boxOf(art);
    const box = boxOf(card);
    return { x: box.x, y: box.y, width: box.width, height: box.height * 0.5 };
  }

  // A wolf (a summon's card) crouches and leaps at its foe, its jaws
  // snapping shut on it as it lands, and springs back.
  async function bite(from, to, a, b, onImpact, settle, id, { jaws: snapping = true, reach = 0.5 } = {}) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const distance = Math.hypot(dx, dy) || 1;
    const ux = dx / distance;
    const uy = dy / distance;
    const hit = { x: dx * reach, y: dy * reach };
    const crouch = { x: -ux * 7, y: -uy * 7 };
    const pose = (point, scale) => `translate(${point.x.toFixed(1)}px, ${point.y.toFixed(1)}px) scale(${scale})`;
    from.classList.add('unit--acting');
    playSound('swing');
    const leap = 240;
    const out = track(
      from.animate(
        [
          { transform: pose({ x: 0, y: 0 }, 1), easing: EASE_WINDUP },
          { transform: pose(crouch, 0.95), offset: 0.38, easing: 'cubic-bezier(0.45, 0, 0.75, 0.7)' },
          { transform: pose(hit, 1.06) },
        ],
        { duration: leap / pace(), easing: 'linear', fill: 'forwards' },
      ),
    );
    // The jaws open over the foe as the wolf flies at it, and shut as it
    // lands.
    later(leap - 105).then(() => {
      if (id !== run() || !snapping) return;
      const art = pictureOf(to);
      jaws({ x: art.x + art.width / 2, y: art.y + art.height * 0.55 }, to);
    });
    await out.finished.catch(() => {});
    if (id !== run()) {
      out.cancel();
      return;
    }
    onImpact();
    await settle();
    if (id !== run()) {
      out.cancel();
      return;
    }
    await animate(
      from,
      [
        { transform: pose(hit, 1.06), easing: 'ease-out' },
        { transform: pose({ x: hit.x + ux * 5, y: hit.y + uy * 5 }, 1.04), offset: 0.18 },
        { transform: pose({ x: 0, y: 0 }, 1) },
      ],
      { duration: 320 },
    ).then(() => out.cancel());
    if (id === run()) from.classList.remove('unit--acting');
    await later(160);
  }

  // A wolf's jaws over a point: open, then shut.
  function jaws(point, card) {
    const size = Math.round(reachOf(card) * 0.8);
    const art = mark('fx-bite', point, { '--size': `${size}px` });
    art.innerHTML = FANGS;
    const [upper, lower] = art.querySelectorAll('.fx-jaw');
    animate(upper, [{ transform: 'translate(0px, -16px)' }, { transform: 'translate(0px, -16px)', offset: 0.4 }, { transform: 'translate(0px, 0px)' }], { duration: 115, easing: 'cubic-bezier(0.5, 0, 0.9, 0.5)', fill: 'both' });
    animate(lower, [{ transform: 'translate(0px, 16px)' }, { transform: 'translate(0px, 16px)', offset: 0.4 }, { transform: 'translate(0px, 0px)' }], { duration: 115, easing: 'cubic-bezier(0.5, 0, 0.9, 0.5)', fill: 'both' });
    animate(
      art,
      [
        { transform: 'translate(-50%, -50%) scale(1.15)', opacity: 0 },
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 1, offset: 0.08 },
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 1, offset: 0.6 },
        { transform: 'translate(-50%, -50%) scale(1.06)', opacity: 0 },
      ],
      { duration: 560, easing: 'ease-out' },
    ).then(() => art.remove());
    later(115).then(() => {
      if (art.isConnected) flare(point, '#fff1dc', size * 0.45, 240);
    });
  }

  // A bird (the Sokół's falcon, the Szpon orła's eagle) dives out of the
  // sky at its target's head, talons first, and flies off after the blow.
  async function dive(kind, picture, from, to, a, onImpact, settle, id) {
    const eagle = kind === 'eagle';
    const art = pictureOf(to);
    const figure = Math.min(art.width, art.height);
    const size = Math.round(figure * (eagle ? 0.95 : 0.66));
    const head = { x: art.x + art.width / 2, y: art.y + art.height * (eagle ? 0.4 : 0.3) };
    const width = stage.clientWidth;
    // From the sky on the archer's side.
    const side = a.x >= head.x ? 1 : -1;
    const reach = Math.min(width * 0.45, figure * (eagle ? 2.3 : 1.9));
    const start = { x: head.x + side * reach, y: -size * 0.7 };
    const bend = { x: head.x + side * reach * 0.3, y: head.y - figure * 0.95 };
    const gone = { x: head.x - side * reach * 0.85, y: -size * 0.7 };
    const rise = { x: head.x - side * figure * 0.45, y: head.y - figure * 0.15 };
    const bird = mark('fx-bird', { x: 0, y: 0 }, { '--size': `${size}px` });
    bird.append(picture);
    playSound('swing');
    const steps = 12;
    const down = Array.from({ length: steps + 1 }, (_, step) => curve(start, bend, head, (step / steps) ** 1.3));
    await animate(bird, birdFrames(down, down.map((_, step) => 0.8 + (step / steps) * 0.26)), { duration: eagle ? 400 : 330, easing: 'linear' });
    if (id !== run()) return;
    onImpact();
    await settle();
    if (id !== run()) return;
    const up = Array.from({ length: steps + 1 }, (_, step) => curve(head, rise, gone, step / steps));
    await animate(bird, birdFrames(up, up.map((_, step) => 1.06 - (step / steps) * 0.24)), { duration: eagle ? 440 : 380, easing: 'cubic-bezier(0.3, 0, 0.6, 1)' });
    bird.remove();
    await later(120);
  }

  // The Kula piorunów strikes: the ball of lightning flares up over the
  // archer's head (where skill-fx.js orbAt() hangs it) and a bolt leaps
  // from it to the target.
  async function zap(from, b, color, onImpact, settle, id) {
    const box = boxOf(from);
    const art = pictureOf(from);
    const figure = Math.min(art.width, art.height);
    const inward = box.x + box.width / 2 < stage.clientWidth / 2 ? 1 : -1;
    const point = { x: art.x + art.width / 2 + inward * figure * 0.34, y: art.y + figure * 0.27 };
    const size = Math.round(Math.max(16, figure * 0.3));
    const ball = mark('fx-thunderorb', point, { '--fx': color, '--size': `${size}px` });
    ball.innerHTML = ORB_ARCS;
    playSound('magic');
    const at = (scale) => `translate(-50%, -50%) scale(${scale})`;
    animate(
      ball,
      [
        { transform: at(0.2), opacity: 0 },
        { transform: at(1.1), opacity: 1, offset: 0.24 },
        { transform: at(1), opacity: 1, offset: 0.33 },
        { transform: at(1.35), opacity: 1, offset: 0.4 },
        { transform: at(0.95), opacity: 1, offset: 0.62 },
        { transform: at(0.4), opacity: 0 },
      ],
      { duration: 720, easing: 'ease-out' },
    ).then(() => ball.remove());
    specks.burst({ x: point.x, y: point.y, count: 6, colors: KINDS.storm.specks, speed: [40, 120], life: [200, 360], size: [1, 1.8], shape: 'spark', drag: 3 });
    await later(280);
    if (id !== run()) return;
    const made = boltArt(point, b, { jag: 1, forks: 1 });
    const bolt = mark('fx-zap', { x: made.x, y: made.y }, { '--fx': color });
    bolt.innerHTML = made.html;
    animate(bolt, FLICKER, { duration: 400 }).then(() => bolt.remove());
    onImpact();
    await settle();
    await later(260);
  }

  // The Gromowładny's Serce burzy strikes: the great ball of lightning
  // high over the middle of the battlefield (where skill-fx.js globeAt()
  // hangs it) flares and a thick, forked bolt strikes from it down at the
  // target.
  async function globeZap(b, color, onImpact, settle, id) {
    const width = stage.clientWidth;
    const size = Math.round(Math.min(58, width * 0.15));
    const point = { x: width / 2, y: Math.round(Math.max(size * 1.2, stage.clientHeight * 0.11)) };
    const ball = mark('fx-thunderorb fx-thunderorb--globe', point, { '--fx': color, '--size': `${size}px` });
    ball.innerHTML = ORB_ARCS;
    playSound('magic');
    const at = (scale) => `translate(-50%, -50%) scale(${scale})`;
    animate(
      ball,
      [
        { transform: at(0.3), opacity: 0 },
        { transform: at(1.1), opacity: 1, offset: 0.25 },
        { transform: at(1), opacity: 1, offset: 0.34 },
        { transform: at(1.15), opacity: 1, offset: 0.42 },
        { transform: at(1), opacity: 1, offset: 0.66 },
        { transform: at(0.5), opacity: 0 },
      ],
      { duration: 860, easing: 'ease-out' },
    ).then(() => ball.remove());
    specks.burst({ x: point.x, y: point.y, count: 10, colors: KINDS.storm.specks, speed: [50, 140], life: [220, 400], size: [1, 2], shape: 'spark', drag: 3 });
    await later(320);
    if (id !== run()) return;
    const made = boltArt(point, b, { jag: 1.2, forks: 2, width: 1.5 });
    const bolt = mark('fx-zap', { x: made.x, y: made.y }, { '--fx': color });
    bolt.innerHTML = made.html;
    animate(bolt, FLICKER, { duration: 480 }).then(() => bolt.remove());
    onImpact();
    await settle();
    await later(300);
  }

  // The Narodziny słońca's sun over the battlefield flares and shines a ray
  // of sunlight down on its foe (skill-fx.js sunAt() kindles it in the same
  // place).
  async function sunRay(b, color, onImpact, settle, id) {
    const width = stage.clientWidth;
    const size = Math.round(Math.min(64, width * 0.16));
    const point = { x: width / 2, y: Math.round(Math.max(size * 1.15, stage.clientHeight * 0.11)) };
    // (The sun the Narodziny słońca has just kindled, if it still burns,
    // shines this ray itself: skill-fx.js sunbirth() holds it.)
    const held = fx.querySelector('.fx-newsun[data-held]');
    const sun = held ?? mark('fx-newsun', point, { '--size': `${Math.round(size * 2.1)}px` });
    if (held) delete held.dataset.held;
    else sun.innerHTML = SUN;
    playSound('magic');
    const at = (scale, turn) => `translate(-50%, -50%) scale(${scale}) rotate(${turn}deg)`;
    animate(
      sun,
      held
        ? [
            { transform: getComputedStyle(held).transform, opacity: 1 },
            { transform: at(1.15, 130), opacity: 1, offset: 0.4 },
            { transform: at(1, 145), opacity: 1, offset: 0.7 },
            { transform: at(0.7, 160), opacity: 0 },
          ]
        : [
            { transform: at(0.4, 0), opacity: 0 },
            { transform: at(1, 20), opacity: 1, offset: 0.25 },
            { transform: at(1.15, 30), opacity: 1, offset: 0.4 },
            { transform: at(1, 45), opacity: 1, offset: 0.7 },
            { transform: at(0.7, 60), opacity: 0 },
          ],
      { duration: 900, easing: 'ease-out', fill: 'forwards' },
    ).then(() => sun.remove());
    specks.burst({ x: point.x, y: point.y, count: 12, colors: ['#ffffff', '#fff6cf', '#ffd27a'], speed: [50, 140], life: [240, 420], size: [1, 2], shape: 'mote', drag: 3 });
    await later(320);
    if (id !== run()) return;
    const dx = b.x - point.x;
    const dy = b.y - point.y;
    const ray = mark('fx-sunray', point, { '--fx': color });
    ray.style.width = `${Math.round(Math.hypot(dx, dy))}px`;
    const along = `translate(0, -50%) rotate(${Math.atan2(dy, dx).toFixed(4)}rad)`;
    animate(
      ray,
      [
        { transform: `${along} scaleX(0)`, opacity: 1 },
        { transform: `${along} scaleX(1)`, opacity: 1, offset: 0.25 },
        { transform: `${along} scaleX(1) scaleY(1.4)`, opacity: 0.9, offset: 0.55 },
        { transform: `${along} scaleX(1) scaleY(0.2)`, opacity: 0 },
      ],
      { duration: 560, easing: 'ease-out' },
    ).then(() => ray.remove());
    await later(120);
    if (id !== run()) return;
    onImpact();
    await settle();
    await later(300);
  }

  // A shot that went through its last target flies on into this one, from
  // where that target stood, without the bow drawn again.
  async function onward(actor, a, b, style, onImpact, settle, id) {
    const start = shotFrom?.actor === actor.id ? shotFrom.point : a;
    const dx = b.x - start.x;
    const dy = b.y - start.y;
    const distance = Math.hypot(dx, dy) || 1;
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    const master = style.orb === 'master';
    // (The fifth forms: the Kometa ploughs on through the formation, a
    // comet of fire.)
    const comet = style.orb === 'comet';
    const arrow = h('span', { class: comet ? 'fx-comet' : master ? 'fx-masterarrow' : 'projectile projectile--arrow projectile--glow projectile--tail', 'aria-hidden': 'true' });
    arrow.style.setProperty('--fx', style.color);
    if (comet) arrow.style.setProperty('--size', `${Math.round(Math.min(90, distance * 0.7))}px`);
    fx.append(arrow);
    const flight = Math.round(Math.max(110, Math.min(200, distance * 0.6)));
    if (comet) specks.trail({ from: start, to: b, duration: flight, colors: ['#ffffff', '#fff1c9', '#ffd27a', '#ff8a3d'], rate: 140, sizes: [1.2, 2.6], life: [240, 480], shape: 'ember' });
    const streak = mark(`fx-trail${comet ? ' fx-trail--comet' : master ? ' fx-trail--master' : ''}`, start, { '--fx': style.color });
    streak.style.width = `${Math.round(distance)}px`;
    const along = `translate(0px, -50%) rotate(${angle.toFixed(1)}deg)`;
    animate(
      streak,
      [
        { transform: `${along} scaleX(0)`, opacity: 0.85 },
        { transform: `${along} scaleX(1)`, opacity: 0.85, offset: flight / (flight + 300) },
        { transform: `${along} scaleX(1)`, opacity: 0 },
      ],
      { duration: flight + 300 },
    ).then(() => streak.remove());
    await animate(
      arrow,
      [
        { transform: `translate(${start.x}px, ${start.y}px) rotate(${angle}deg)`, opacity: 1 },
        { transform: `translate(${b.x}px, ${b.y}px) rotate(${angle}deg)`, opacity: 1 },
      ],
      { duration: flight, easing: 'linear' },
    );
    arrow.remove();
    if (id !== run()) return;
    shotFrom = { actor: actor.id, point: b };
    onImpact();
    await settle();
    await later(220);
  }

  // 962: the Miażdżący cios's force carried on from its target into the
  // one behind it: a wave of dust and rubble rolling over the ground
  // between them, which strikes that one (no second swing, no blade's arc
  // on it).
  async function smashOn(actor, a, b, style, onImpact, settle, id) {
    const start = shotFrom?.actor === actor.id ? shotFrom.point : a;
    const dx = b.x - start.x;
    const dy = b.y - start.y;
    const distance = Math.hypot(dx, dy) || 1;
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    const travel = Math.round(Math.max(150, Math.min(260, distance * 0.75)));
    const size = Math.round(reachOf(cards.get(actor.id)?.card ?? stage) * 0.55);
    const streak = mark('fx-trail fx-trail--smash', start, { '--fx': '#fff1c9' });
    streak.style.width = `${Math.round(distance)}px`;
    const along = `translate(0px, -50%) rotate(${angle.toFixed(1)}deg)`;
    animate(
      streak,
      [
        { transform: `${along} scaleX(0)`, opacity: 0.9 },
        { transform: `${along} scaleX(1)`, opacity: 0.9, offset: travel / (travel + 360) },
        { transform: `${along} scaleX(1)`, opacity: 0 },
      ],
      { duration: travel + 360 },
    ).then(() => streak.remove());
    specks.trail({ from: start, to: b, duration: travel, colors: DUST, rate: 80, sizes: [3, 6], life: [420, 720], shape: 'dust' });
    specks.trail({ from: start, to: b, duration: travel, colors: ['#8a8274', '#6f675b', '#a39a89'], rate: 60, sizes: [1.4, 2.4], life: [240, 420], shape: 'shard' });
    const wave = mark('fx-burst', start, { '--fx': '#d8cbb0', '--size': `${size}px` });
    playSound('swing');
    await animate(
      wave,
      [
        { transform: `translate(-50%, -50%) translate(0px, 0px) scale(0.7)`, opacity: 0.95 },
        { transform: `translate(-50%, -50%) translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(1.1)`, opacity: 0.9 },
      ],
      { duration: travel, easing: 'cubic-bezier(0.3, 0, 0.6, 1)' },
    );
    wave.remove();
    if (id !== run()) return;
    if (style.blow) style.blow.melee = false;
    shotFrom = { actor: actor.id, point: b };
    onImpact();
    await settle();
    await later(220);
  }

  // The Mistrzowski strzał's arrow: long and blazing, fast, leaving a wide
  // trail of light and sparks.
  async function masterArrow(a, b, color) {
    const distance = Math.hypot(b.x - a.x, b.y - a.y);
    const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    const arrow = h('span', { class: 'fx-masterarrow', 'aria-hidden': 'true' });
    arrow.style.setProperty('--fx', color);
    fx.append(arrow);
    const flight = 180;
    const streak = mark('fx-trail fx-trail--master', a, { '--fx': color });
    streak.style.width = `${Math.round(distance)}px`;
    const along = `translate(0px, -50%) rotate(${angle.toFixed(1)}deg)`;
    animate(
      streak,
      [
        { transform: `${along} scaleX(0)`, opacity: 0.95, easing: 'ease-in' },
        { transform: `${along} scaleX(1)`, opacity: 0.95, offset: flight / (flight + 460), easing: 'ease-out' },
        { transform: `${along} scaleX(1)`, opacity: 0 },
      ],
      { duration: flight + 460 },
    ).then(() => streak.remove());
    specks.trail({ from: a, to: b, duration: flight, colors: [color, '#fff1c9', '#ffffff'], rate: 140, sizes: [1.2, 2.6], life: [200, 420], shape: 'spark' });
    await animate(
      arrow,
      [
        { transform: `translate(${a.x}px, ${a.y}px) rotate(${angle}deg) scale(0.7)`, opacity: 0 },
        { opacity: 1, offset: 0.12 },
        { transform: `translate(${b.x}px, ${b.y}px) rotate(${angle}deg) scale(1)`, opacity: 1 },
      ],
      { duration: flight, easing: 'ease-in' },
    );
    arrow.remove();
  }

  // The Kometa: the arrow flies up out of sight, and comes down out of the
  // sky on its foe as a comet, its blazing head and long tail of fire
  // shedding sparks; from high over the field, out to the side of its foe
  // toward the stage's middle (skill-fx.js cometFrom() aims from the same
  // place).
  async function cometFall(a, b, color) {
    const up = h('span', { class: 'fx-masterarrow', 'aria-hidden': 'true' });
    up.style.setProperty('--fx', color);
    fx.append(up);
    const rise = Math.max(60, a.y + 30);
    await animate(
      up,
      [
        { transform: `translate(${a.x}px, ${a.y}px) rotate(-90deg) scale(0.8)`, opacity: 0 },
        { opacity: 1, offset: 0.15 },
        { transform: `translate(${a.x}px, ${a.y - rise}px) rotate(-90deg) scale(0.8)`, opacity: 1 },
      ],
      { duration: 170, easing: 'ease-in' },
    );
    up.remove();
    const width = stage.clientWidth;
    const way = b.x < width / 2 ? 1 : -1;
    const from = { x: clamp(b.x + way * Math.min(150, width * 0.38), 8, Math.max(8, width - 8)), y: -30 };
    const dx = b.x - from.x;
    const dy = b.y - from.y;
    const angle = Math.atan2(dy, dx);
    const comet = mark('fx-comet', from, { '--fx': color, '--size': `${Math.round(Math.min(130, Math.hypot(dx, dy) * 0.55))}px` });
    const fall = 320;
    specks.trail({ from, to: b, duration: fall, colors: ['#ffffff', '#fff1c9', '#ffd27a', '#ff8a3d'], rate: 170, sizes: [1.2, 2.8], life: [260, 540], shape: 'ember' });
    await animate(
      comet,
      [
        { transform: `translate(0px, 0px) rotate(${angle.toFixed(4)}rad) scaleX(0.4)`, opacity: 0 },
        { opacity: 1, offset: 0.12 },
        { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) rotate(${angle.toFixed(4)}rad) scaleX(1)`, opacity: 1 },
      ],
      { duration: fall, easing: 'ease-in' },
    );
    comet.remove();
  }

  // The Strzał z ukrycia's arrow: dark, unseen along its way until it is
  // almost on its target.
  async function shadeArrow(a, b) {
    const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    const arrow = h('span', { class: 'projectile projectile--arrow projectile--shade', 'aria-hidden': 'true' });
    fx.append(arrow);
    await animate(
      arrow,
      [
        { transform: `translate(${a.x}px, ${a.y}px) rotate(${angle}deg) scale(0.9)`, opacity: 0 },
        { opacity: 0, offset: 0.5 },
        { opacity: 1, offset: 0.8 },
        { transform: `translate(${b.x}px, ${b.y}px) rotate(${angle}deg) scale(1)`, opacity: 1 },
      ],
      { duration: 260, easing: 'ease-in' },
    );
    arrow.remove();
  }

  // The Harpun: the harpoon flies on its rope, paid out behind it from the
  // edge of the archer's card (so it never crosses its picture), and lodges
  // in its target. A hit yanks the target toward the archer along the rope
  // (yank, from the blow's hit()); a miss lets it fall (drop).
  async function harpoonShot(a, b, from, to, color) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const distance = Math.hypot(dx, dy) || 1;
    const ux = dx / distance;
    const uy = dy / distance;
    const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
    const length = Math.round(Math.min(80, Math.max(50, distance * 0.32)));
    // Its point stops a little short of the target's middle, in its body.
    const sink = Math.min(12, to.offsetWidth * 0.1);
    const tip = { x: b.x - ux * sink, y: b.y - uy * sink };
    const edge = Math.min(from.offsetWidth / 2 / Math.max(Math.abs(ux), 0.001), from.offsetHeight / 2 / Math.max(Math.abs(uy), 0.001)) + 2;
    const exit = { x: a.x + ux * edge, y: a.y + uy * edge };
    // The rope's length with the harpoon in its target.
    const full = Math.max(1, distance - sink - length - edge);
    const harpoon = mark('fx-harpoon', { x: 0, y: 0 }, { '--fx': color });
    harpoon.innerHTML = HARPOON;
    harpoon.style.width = `${length}px`;
    const rope = mark('fx-harpoon-rope', exit);
    rope.style.width = `${full.toFixed(1)}px`;
    // The harpoon by its point, `back` along the rope from its stop.
    const held = (back = 0, drop = 0, turn = 0) => `translate(${(tip.x - ux * back).toFixed(1)}px, ${(tip.y - uy * back + drop).toFixed(1)}px) rotate(${(deg + turn).toFixed(2)}deg) translate(-100%, -50%)`;
    const roped = (shorter = 0, turn = 0, thick = 1) => `rotate(${(deg + turn).toFixed(2)}deg) scale(${Math.max(0, (full - shorter) / full).toFixed(4)}, ${thick})`;
    // In flight: its point from a harpoon's length ahead of the archer's
    // middle to its stop, speeding up, the rope's end at its tail.
    const travel = distance - sink - length;
    const steps = 10;
    const flight = 300;
    const frames = [];
    const ropeFrames = [];
    for (let step = 0; step <= steps; step++) {
      const along = length + travel * (step / steps) ** 1.6;
      frames.push({ transform: held(length + travel - along) });
      ropeFrames.push({ transform: roped(full - Math.max(0, along - length - edge)) });
    }
    playSound('shot');
    animate(rope, ropeFrames, { duration: flight, easing: 'linear', fill: 'forwards' });
    await animate(harpoon, frames, { duration: flight, easing: 'linear', fill: 'forwards' });
    const line = {
      used: false,
      yank(card) {
        if (line.used) return;
        line.used = true;
        const box = boxOf(card);
        // Along the rope, as far as the stage lets it.
        let pull = 20;
        if (ux > 0) pull = Math.min(pull, (box.x - 2) / ux);
        if (ux < 0) pull = Math.min(pull, (stage.clientWidth - 2 - box.x - box.width) / -ux);
        if (uy > 0) pull = Math.min(pull, (box.y - 2) / uy);
        if (uy < 0) pull = Math.min(pull, (stage.clientHeight - 2 - box.y - box.height) / -uy);
        pull = Math.max(0, pull);
        const px = -ux * pull;
        const py = -uy * pull;
        const moves = [0, 1, 0.88, 0];
        const offsets = [0, 0.14, 0.42, 1];
        animate(
          card,
          moves.map((share, index) => ({ transform: `translate(${(px * share).toFixed(1)}px, ${(py * share).toFixed(1)}px)`, offset: offsets[index] })),
          { duration: 640, easing: 'ease-in-out' },
        );
        animate(
          harpoon,
          [...moves.map((share, index) => ({ transform: held(pull * share), opacity: 1, offset: offsets[index] * 0.8 })), { transform: held(0), opacity: 0, offset: 1 }],
          { duration: 800, easing: 'ease-in-out', fill: 'forwards' },
        ).then(() => harpoon.remove());
        animate(
          rope,
          [
            { transform: roped(0), opacity: 1 },
            { transform: roped(pull, 0, 1.7), opacity: 1, offset: 0.11 },
            { transform: roped(pull, 0, 1), opacity: 1, offset: 0.2 },
            { transform: roped(pull * 0.88), opacity: 1, offset: 0.34 },
            { transform: roped(0, 6), opacity: 0 },
          ],
          { duration: 800, easing: 'ease-in-out', fill: 'forwards' },
        ).then(() => rope.remove());
        // The archer leans back as it pulls.
        animate(from, [{ transform: 'translate(0px, 0px)' }, { transform: `translate(${(-ux * 7).toFixed(1)}px, ${(-uy * 7).toFixed(1)}px) rotate(${ux > 0 ? -2 : 2}deg)`, offset: 0.18 }, { transform: 'translate(0px, 0px)' }], { duration: 520, easing: 'ease-out' });
      },
      drop() {
        if (line.used) return;
        line.used = true;
        animate(harpoon, [{ transform: held(0), opacity: 1 }, { transform: held(-16, 22, 28), opacity: 0 }], { duration: 460, easing: 'ease-in', fill: 'forwards' }).then(() => harpoon.remove());
        animate(rope, [{ transform: roped(0), opacity: 1 }, { transform: roped(full * 0.08, 7), opacity: 0 }], { duration: 420, easing: 'ease-in', fill: 'forwards' }).then(() => rope.remove());
      },
    };
    return line;
  }

  // Before a skill's own blow, its light gathers on its user.
  function charge(id, color) {
    const entry = cards.get(id);
    if (!entry || !motion()) return;
    const point = centerOf(entry.card);
    const radius = reachOf(entry.card) * 0.75;
    for (let index = 0; index < 10; index++) {
      const angle = (index / 10) * Math.PI * 2 + Math.random() * 0.4;
      const life = 260 + Math.random() * 80;
      specks.burst({
        x: point.x + Math.cos(angle) * radius,
        y: point.y + Math.sin(angle) * radius,
        count: 1,
        colors: [index % 3 ? color : '#ffffff'],
        angle: angle + Math.PI,
        spread: 0,
        speed: [(radius / life) * 1000 * 0.95, (radius / life) * 1000],
        life: [life, life],
        size: [1.3, 2.2],
        shape: 'mote',
        drag: 0,
      });
    }
    tint(entry.card, color, 0.4, 340);
  }

  // A heal: green sparks rising over the card (a potion's in its own
  // colour), with a soft light.
  function heal(id, color = null) {
    const entry = cards.get(id);
    if (!entry) return;
    tint(entry.card, color ?? '#a7c47f', 0.35, 760);
    if (!motion()) return;
    const box = boxOf(entry.card);
    const colors = color ? [color, '#ffffff'] : HEAL;
    const base = { x: box.x + box.width / 2, y: box.y + box.height * 0.7, area: { width: box.width * 0.75, height: box.height * 0.35 }, colors, angle: -Math.PI / 2, spread: 0.45, speed: [18, 45], rise: 35, gravity: -28, drag: 0.6, life: [850, 1300] };
    specks.burst({ ...base, count: 11, size: [1.3, 2.4], shape: 'mote' });
    specks.burst({ ...base, count: 5, size: [2, 2.8], shape: 'plus' });
  }

  // A guard or a blessing on a card: golden motes instead.
  function glint(id, color) {
    const entry = cards.get(id);
    if (!entry || !motion()) return;
    const box = boxOf(entry.card);
    specks.burst({ x: box.x + box.width / 2, y: box.y + box.height / 2, area: { width: box.width * 0.8, height: box.height * 0.6 }, count: 10, colors: [color, '#ffffff'], angle: -Math.PI / 2, spread: Math.PI, speed: [15, 45], rise: 20, life: [600, 1000], size: [1.2, 2.2], shape: 'mote', drag: 1 });
  }

  // An effect's tick (a burn, poison): a few specks of its colour.
  function tick(id, color) {
    const entry = cards.get(id);
    if (!entry || !motion()) return;
    const box = boxOf(entry.card);
    specks.burst({ x: box.x + box.width / 2, y: box.y + box.height * 0.5, area: { width: box.width * 0.6, height: box.height * 0.4 }, count: 7, colors: [color, '#ffffff'], angle: -Math.PI / 2, spread: 1, speed: [20, 60], rise: 20, life: [450, 750], size: [1.3, 2.4], shape: 'ember', drag: 1.5 });
  }

  // A skill over a whole row draws the camera to it.
  function cast(event, look) {
    if (!event.targets?.length || !['sweep', 'frost', 'holy', 'rain'].includes(look.cast)) return;
    const points = event.targets.map((id) => cards.get(id)).filter(Boolean).map((entry) => centerOf(entry.card));
    if (points.length === 0) return;
    const middle = { x: points.reduce((sum, point) => sum + point.x, 0) / points.length, y: points.reduce((sum, point) => sum + point.y, 0) / points.length };
    zoom(middle, 1.06, 900);
    darken(look.color, 0.45);
  }

  // A fallen unit: a last flash, it sinks and greys (dust where it stood).
  async function fall(card) {
    const box = boxOf(card);
    if (motion()) {
      specks.burst({ x: box.x + box.width / 2, y: box.y + box.height - 8, area: { width: box.width * 0.75, height: 6 }, count: 9, colors: DUST, angle: -Math.PI / 2, spread: 1.3, speed: [15, 45], life: [650, 1000], size: [3, 6], shape: 'dust', drag: 2 });
    }
    const turn = Math.random() < 0.5 ? -3 : 3;
    await animate(
      card,
      motion()
        ? [
            { opacity: 1, filter: 'grayscale(0) brightness(1)', transform: 'translateY(0px) rotate(0deg) scale(1)', easing: 'ease-out' },
            { opacity: 1, filter: 'grayscale(0) brightness(1.8)', transform: 'translateY(-3px) rotate(0deg) scale(1.03)', offset: 0.14, easing: 'cubic-bezier(0.5, 0, 0.8, 0.6)' },
            { opacity: 0.5, filter: 'grayscale(0.85) brightness(1)', transform: `translateY(4px) rotate(${turn}deg) scale(0.95)`, offset: 0.7, easing: 'ease-out' },
            { opacity: 0.4, filter: 'grayscale(1) brightness(1)', transform: 'translateY(0px) rotate(0deg) scale(0.94)' },
          ]
        : [
            { opacity: 1, filter: 'grayscale(0)' },
            { opacity: 0.4, filter: 'grayscale(1)' },
          ],
      { duration: 600 },
    );
  }

  // The fight's last blow in slow motion; let go after its fall, when its
  // number and "KRYTYK!", made slow, fade at once before the result.
  function slowMotion(on) {
    kit.setDilation(on && motion() ? SLOW_MOTION : 1);
    if (on) return;
    zoomOut();
    lighten();
    for (const element of fx.children) {
      animate(element, [{ opacity: getComputedStyle(element).opacity }, { opacity: 0 }], { duration: 220, fill: 'forwards' });
    }
  }

  function cancel() {
    shotFrom = null;
    creatures.reset();
    specks.clear();
    lastNumber.clear();
    showing.clear();
    lens = null;
    held = null;
    shade = null;
    dim = null;
    kit.setDilation(1);
  }

  return { boxOf, centerOf, number, blow, hit, dodge, strike, turn, charge, heal, glint, tick, cast, fall, slowMotion, cancel, specks, wordsRoom };
}
