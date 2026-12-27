// The interface in motion (UI_FX; DECISIONS.md, „Animacje interfejsu i
// Osady”; the author, 26.12.2026: „Trzeba też porobić animacje do Tablicy
// Zleceń i innych miejsc w Osadzie […], a także do Dębu Bractw i do ogólnego
// używania podstawowego interfejsu, otwierania skrzyń itp. bo mało tego tak
// naprawdę”). One rule holds everywhere: what changes moves to its new value
// instead of jumping to it.
// - The gold and the Punkty Systemu of the top bar are counted up or down
//   (showPurse). What a button brought flies from it into them, and a price
//   flies the other way. More of either that came by itself, a sale or a
//   defence while the player did something else, is only written (earnings.js).
// - A bar with its number, drawn anew, slides from where the page showed it
//   last (slide): the relation with a resident, the oak's next acorn.
// - What is bought flies into the menu's „Postać”, where the bag is, and a gift
//   to the resident (flyAway).
// - The windows, the messages, the buttons and the screens move by styles.css
//   alone, where the root has `ui-fx`.
// Nothing here holds the player up or takes a tap, and with „Animacje” off
// (motion.js) nothing moves.

import { h, say } from './dom.js';
import { earnedNow } from './earnings.js';
import { motionOn } from './motion.js';
import { state } from './state.js';

const uiFxOn = () => Boolean(state.content?.uiFx);
/** Whether the interface moves now: switched on, with „Animacje” on and the page in sight. */
export const uiMoving = () => uiFxOn() && motionOn() && !document.hidden;

/** Marks the page for the motion in styles.css, once the game's content is here. */
export const markUiFx = () => document.documentElement.classList.toggle('ui-fx', uiFxOn());

const middle = (box) => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
const inSight = (box) => box.width > 0 && box.bottom > 0 && box.top < window.innerHeight;

// The button of the action under way (withButton in ui.js) and where it stood,
// until a moment after its answer: what the answer changes comes from there.
const ANSWER = 900;
// A chest shakes before it bursts (chestOpened in game-fx.js): what was in it
// leaves only then.
const SHAKES = 420;
let source = null;

/** Runs a button's action as the source of what flies because of it. */
export async function fromButton(button, action) {
  const box = button.getBoundingClientRect();
  const mine = inSight(box) ? { at: middle(box), after: button.matches('.quest-chest') ? SHAKES : 0, until: Infinity } : null;
  source = mine;
  try {
    return await action();
  } finally {
    if (mine) mine.until = performance.now() + ANSWER;
  }
}
const sourceNow = () => (source && performance.now() < source.until ? source : null);

// The layer things fly in, over the whole page. As the toast (ui.js), it is a
// popover, so the flight shows over an open window too.
let air = null;
let flights = 0;
function openAir() {
  air ??= h('div', { class: 'ui-air', popover: 'manual', 'aria-hidden': 'true' });
  if (!air.isConnected) document.body.append(air);
  if (air.showPopover && flights === 0) {
    if (air.matches(':popover-open')) air.hidePopover();
    air.showPopover();
  }
  flights += 1;
  return air;
}
function closeAir() {
  flights -= 1;
  if (flights > 0) return;
  if (air.hidePopover && air.matches(':popover-open')) air.hidePopover();
  air.replaceChildren();
}

const FLIGHT = 640;
const APART = 34;
/**
 * `count` copies of a picture burst round the point `from` of the screen and
 * fly one after another to the point `to`; a single one, larger, is lifted
 * first. They wait `after` milliseconds. Resolves when the first lands.
 */
export async function fly(picture, { from, to, count, after = 0 }) {
  const layer = openAir();
  const at = ({ x, y }, scale) => `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${scale})`;
  const flying = Array.from({ length: count }, (_, index) => {
    const bit = h('span', { class: `ui-bit${count === 1 ? ' ui-bit--one' : ''}` }, picture());
    layer.append(bit);
    const turn = (index / count) * Math.PI * 2 + 0.7;
    const reach = 12 + (index % 3) * 9;
    const out = count === 1 ? { x: from.x, y: from.y - 26 } : { x: from.x + Math.cos(turn) * reach, y: from.y + Math.sin(turn) * reach };
    const half = { x: (out.x + to.x) / 2 + (index % 2 ? 1 : -1) * (12 + (index % 3) * 12), y: (out.y + to.y) / 2 };
    return bit.animate(
      [
        { transform: at(from, 0.4), opacity: 0 },
        { transform: at(out, 1), opacity: 1, offset: 0.24, easing: 'ease-in' },
        { transform: at(half, 1), opacity: 1, offset: 0.62, easing: 'ease-out' },
        { transform: at(to, 0.85), opacity: 1, offset: 0.96 },
        { transform: at(to, 0.4), opacity: 0 },
      ],
      { duration: FLIGHT, delay: after + index * APART, fill: 'both' },
    ).finished;
  });
  Promise.allSettled(flying).then(closeAir);
  await flying[0].catch(() => {});
}

/**
 * The picture of a thing bought or given flies from the button of the action
 * under way to `target`, which swells as it lands.
 */
export async function flyAway(picture, target) {
  const box = target?.getBoundingClientRect();
  const from = sourceNow();
  if (!uiMoving() || !from || !box || !inSight(box)) return;
  await fly(() => picture.cloneNode(true), { from: from.at, to: middle(box), count: 1 });
  if (target.isConnected) swell(target);
}
/** One copy of a picture from one thing on the page to another. */
export const flyBetween = (picture, from, to) => fly(picture, { from: middle(from.getBoundingClientRect()), to: middle(to.getBoundingClientRect()), count: 1 });
/** Into the bag: the menu's „Postać”. */
export const flyToBag = (picture) => flyAway(picture, document.querySelector('.nav [href="#/postac"] .nav-icon'));

let tabNow = null;
/** The menu drawn anew with `tab` lit: one chosen just now hops. */
export function tabChosen(tab) {
  const before = tabNow;
  tabNow = tab;
  if (before === null || before === tab || !uiMoving()) return;
  document
    .querySelector('.nav:not([hidden]) .nav-item[aria-current="page"] .nav-icon')
    ?.animate([{ transform: 'none' }, { transform: 'translateY(-5px) scale(1.18)', offset: 0.4 }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
}

/** Rows drawn just now coming in one after another, lit. */
export function comeIn(rows) {
  if (!uiMoving()) return;
  [...rows].forEach((row, index) =>
    row.animate([{ opacity: 0, transform: 'translateY(10px)', filter: 'brightness(1.8)' }, { opacity: 1, transform: 'none', filter: 'brightness(1)' }], { duration: 380, delay: index * 110, easing: 'ease-out', fill: 'backwards' }),
  );
}

/** A sentence drawn just now, said word by word, all of it within 1.4 s. */
export function sayWords(element) {
  if (!uiMoving() || !element) return;
  const text = element.textContent;
  const words = text.split(' ');
  const apart = Math.min(60, 1100 / words.length);
  element.replaceChildren(...words.flatMap((word, index) => [index > 0 ? ' ' : '', h('span', { text: word })]));
  const said = [...element.children].map((word, index) => word.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: index * apart, fill: 'backwards' }).finished);
  Promise.allSettled(said).then(() => {
    if (element.isConnected) element.textContent = text;
  });
}

// What the top bar shows of the gold and of the Punkty Systemu: the element,
// the value it is on its way to, and the number written now.
const purse = new Map();
const COUNT = 620;
/** A thing swelling and lit for a moment, as something lands in it. */
export const swell = (element) => element.animate([{ scale: 1, filter: 'brightness(1)' }, { scale: 1.14, filter: 'brightness(1.5)', offset: 0.35 }, { scale: 1, filter: 'brightness(1)' }], { duration: 380, easing: 'ease-out' });

function countOn(shown, format) {
  const from = shown.number;
  const start = performance.now();
  cancelAnimationFrame(shown.frame);
  shown.frame = requestAnimationFrame(function step(time) {
    const progress = Math.max(0, Math.min(1, (time - start) / COUNT));
    shown.number = progress < 1 ? from + (shown.value - from) * (1 - (1 - progress) ** 3) : shown.value;
    say(shown.element, format(Math.round(shown.number)));
    shown.frame = progress < 1 ? requestAnimationFrame(step) : 0;
  });
}

/**
 * The gold or the Punkty Systemu (`kind`) of the top bar: `value` now, written
 * by `format` in `element`, in the `row` that `picture` begins.
 */
export function showPurse(kind, { element, row, picture, value, format }) {
  const shown = purse.get(kind);
  if (shown?.element === element && shown.value === value) {
    if (!shown.frame && !shown.waits) say(element, format(value));
    return;
  }
  const mark = row.firstElementChild?.getBoundingClientRect();
  if (shown?.element !== element || !uiMoving() || !mark || !inSight(mark) || (value > shown.value && !earnedNow())) {
    cancelAnimationFrame(shown?.frame);
    purse.set(kind, { element, value, number: value, frame: 0, waits: false });
    say(element, format(value));
    return;
  }
  const gained = value - shown.value;
  const from = sourceNow();
  shown.value = value;
  if (gained > 0 && from) {
    // Counted from the moment the first piece falls in.
    shown.waits = true;
    fly(picture, { from: from.at, to: middle(mark), count: Math.min(10, 3 + Math.ceil(Math.log10(gained + 1) * 1.4)), after: from.after }).then(() => {
      shown.waits = false;
      if (purse.get(kind) !== shown) return;
      countOn(shown, format);
      swell(row);
    });
    return;
  }
  countOn(shown, format);
  if (from) fly(picture, { from: middle(mark), to: from.at, count: 4 });
}

const lastSeen = new Map();
/**
 * Something counted (`key`, of this character) is drawn anew at `now`: where
 * the page showed it last at another number, `move` gets that number once the
 * new drawing stands on the page.
 */
export function slide(key, now, move) {
  const own = `${state.character?.id}:${key}`;
  const before = lastSeen.get(own);
  lastSeen.set(own, now);
  if (before === undefined || before === now || !uiMoving()) return;
  requestAnimationFrame(() => move(before));
}

/** A bar's fill sliding from the share `from` to its own, `to`, after `delay`. */
export function slideFill(fill, from, to, delay = 0) {
  if (!fill.isConnected) return;
  fill.animate([{ width: `${from * 100}%`, filter: 'brightness(1.6)' }, { width: `${to * 100}%`, filter: 'brightness(1)' }], { duration: 700, delay, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'backwards' });
}
/**
 * What an action brought flies from its button into `element`. Returns how long
 * until it lands: 0 where nothing flies.
 */
export function flyInto(element, picture) {
  const from = sourceNow();
  const box = element.getBoundingClientRect();
  if (!from || !inSight(box)) return 0;
  fly(picture, { from: from.at, to: middle(box), count: 1 });
  return FLIGHT;
}
/** What was just added („+3”), rising beside `element`. */
export function risen(element, text) {
  if (!element.isConnected) return;
  const number = h('span', { class: 'ui-risen', 'aria-hidden': 'true', text });
  element.append(number);
  number
    .animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'translateY(0)', offset: 0.2 }, { opacity: 1, transform: 'translateY(-4px)', offset: 0.7 }, { opacity: 0, transform: 'translateY(-14px)' }], { duration: 1300, easing: 'ease-out', fill: 'forwards' })
    .finished.catch(() => {})
    .then(() => number.remove());
}
