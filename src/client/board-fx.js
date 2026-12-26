// The Tablica zleceń in motion (UI_FX, ui-fx.js; DECISIONS.md, „Animacje
// interfejsu i Osady”), over the board of the orders (order-notes.js):
// - an order handed over: its note, as it hung, is stamped „Oddane”, shakes and
//   falls off its nail, and only then do the others move to where they hang now;
// - an order drawn anew with the die: the old note turns away and the new one
//   turns in its place, face up;
// - a note the board has not shown yet is nailed on, and on entering the
//   Tablica all of them are, one after another.
// And over the posters of the Poszukiwani (wanted.js): one taken in hand or its
// bounty claimed is lit, its stamp falling on, and one drawn anew turns as a
// note does.
// And over the oak (oak.js): the acorn spent flies to its leaf, which opens in
// gold.
// The gold flies into the top bar by itself (showPurse). The board is drawn
// before any of it plays, so the player goes on without waiting.

import { h } from './dom.js';
import { SPECKS, after, glow, play, ring, shake, spot, stamp, sweep, whole } from './fx-kit.js';
import { t } from './i18n.js';
import { flyBetween, uiMoving } from './ui-fx.js';

const boardNow = () => document.querySelector('.orders-board');
const notesOn = (board) => [...(board?.querySelectorAll(':scope > .order-note') ?? [])];

// A note's copy, for the layer over the board, where the note hangs now.
function copyOf(note, board) {
  const box = note.getBoundingClientRect();
  const frame = board.getBoundingClientRect();
  const copy = note.cloneNode(true);
  copy.inert = true;
  // Its tilt goes by its place among the notes, which the copy has not.
  copy.style.setProperty('--tilt', getComputedStyle(note).getPropertyValue('--tilt') || '0deg');
  Object.assign(copy.style, {
    position: 'absolute',
    left: `${box.left - frame.left - board.clientLeft}px`,
    top: `${box.top - frame.top - board.clientTop}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
  });
  return { copy, box, at: { x: box.left - frame.left + box.width / 2, y: box.top - frame.top + box.height / 2 } };
}

/**
 * The note of an order as it hangs, kept before the server's answer is drawn: a
 * copy with its place on the board, and the others with theirs (`others`, by
 * what they ask for). Null where nothing moves.
 */
export function noteHanging(id) {
  if (!uiMoving()) return null;
  const board = boardNow();
  const note = notesOn(board).find((one) => one.dataset.order === String(id));
  if (!note) return null;
  const others = new Map(notesOn(board).map((one) => [one.dataset.key, copyOf(one, board)]));
  return { ...others.get(note.dataset.key), others, height: board.getBoundingClientRect().height };
}

// The stamp falls, the note hangs stamped for a moment, then falls.
const STAMPED = 780;
const FALL = 600;
// The notes that hang elsewhere since the board was drawn anew go there once
// the one handed over has left; till then the board keeps its height. One that
// changes its width as well (the week's on a computer, once the day's is gone)
// does not slide: its old copy, returned here, fades and the new one comes in.
const LEFT = { delay: STAMPED + FALL * 0.45, fill: 'backwards' };
function moveOthers(board, { others, height }) {
  Object.assign(board.style, { minHeight: `${height}px`, alignContent: 'start' });
  const leaving = [];
  const moves = notesOn(board).flatMap((note) => {
    const before = others.get(note.dataset.key);
    if (!before) return [];
    const now = note.getBoundingClientRect();
    if (Math.abs(before.box.width - now.width) > 4) {
      leaving.push(before.copy);
      return [note.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, ...LEFT })];
    }
    const [x, y] = [before.box.left - now.left, before.box.top - now.top];
    return Math.abs(x) + Math.abs(y) < 1 ? [] : [note.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], { duration: 360, easing: 'cubic-bezier(0.3, 0, 0.2, 1)', ...LEFT })];
  });
  Promise.allSettled(moves.map((one) => one.finished)).then(() => Object.assign(board.style, { minHeight: '', alignContent: '' }));
  return leaving;
}

/** An order handed over (`note`, noteHanging), once the board is drawn without it. */
export function fxOrderDelivered(note) {
  if (!note || !uiMoving()) return;
  const { copy, at } = note;
  const board = boardNow();
  if (!board) return;
  const leaving = moveOthers(board, note);
  play(board, async ({ run, layer, sparks }) => {
    layer.append(...leaving, copy);
    for (const one of leaving) run.animate(one, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, delay: LEFT.delay, fill: 'both' });
    const seal = h('span', { class: 'order-stamp', text: t('Oddane') });
    copy.append(seal);
    stamp(run, seal, { from: 2.6, duration: 320 });
    after(run, 200, () => {
      shake(run, copy, 3, { duration: 280 });
      sparks.burst({ ...at, count: 16, colors: SPECKS.gold, speed: [60, 170], life: [300, 560], sizes: [1.5, 3], gravity: 220 });
    });
    await run.wait(STAMPED);
    const fall = run.animate(
      copy,
      [
        { transform: 'rotate(0deg)', transformOrigin: '50% 0', opacity: 1 },
        { transform: 'rotate(6deg)', transformOrigin: '50% 0', opacity: 1, offset: 0.3, easing: 'ease-in' },
        { transform: 'translateY(70px) rotate(11deg)', transformOrigin: '50% 0', opacity: 1, offset: 0.65 },
        { transform: 'translateY(190px) rotate(17deg)', transformOrigin: '50% 0', opacity: 0 },
      ],
      { duration: FALL, easing: 'ease-out', fill: 'forwards' },
    );
    await fall?.finished.catch(() => {});
  });
}

// The note the die is drawing anew, till the board stands with the new one.
let turned = null;
/** The die: the note of this order turns away as the next board is drawn. */
export const noteTurning = (id) => (turned = noteHanging(id));

const TURN = 190;
function turnAway(board, { copy }) {
  play(board, async ({ run, layer }) => {
    layer.append(copy);
    const away = run.animate(copy, [{ transform: 'perspective(600px) rotateY(0deg)' }, { transform: 'perspective(600px) rotateY(90deg)' }], { duration: TURN, easing: 'ease-in', fill: 'forwards' });
    await away?.finished.catch(() => {});
  });
}

const nail = (note, delay) => note.querySelector(':scope > .order-nail')?.animate([{ scale: 2.4, opacity: 0 }, { scale: 0.85, opacity: 1, offset: 0.7 }, { scale: 1, opacity: 1 }], { duration: 200, delay, easing: 'ease-in', fill: 'backwards' });
function turnIn(note) {
  note.animate([{ transform: 'perspective(600px) rotateY(-90deg)' }, { transform: 'perspective(600px) rotateY(0deg)' }], { duration: 260, delay: TURN, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1.25)', fill: 'backwards' });
}
function pinOn(note, delay) {
  note.animate([{ opacity: 0, transform: 'translateY(-16px) rotate(-3deg) scale(1.06)' }, { opacity: 1, transform: 'none' }], { duration: 240, delay, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'backwards' });
  nail(note, delay + 150);
}

// The orders the board showed last, by what each asks for: the day's and the
// week's keep their ids from one to the next.
let lastShown = null;
/** The board drawn (not on the page yet): what is new on it gets nailed on. */
export function pinNotes(board) {
  const notes = notesOn(board);
  const entering = !boardNow();
  const known = lastShown;
  lastShown = new Set(notes.map((note) => note.dataset.key));
  const old = turned;
  turned = null;
  if (!uiMoving()) return;
  const fresh = entering ? notes : notes.filter((note) => known && !known.has(note.dataset.key));
  if (fresh.length === 0) return;
  requestAnimationFrame(() => {
    if (!board.isConnected) return;
    if (old && !entering) {
      turnAway(board, old);
      for (const note of fresh) turnIn(note);
    } else fresh.forEach((note, index) => pinOn(note, index * 45));
  });
}

const postersNow = () => document.querySelector('.wanted-posters');
/** A poster as it hangs, by its id, kept before the one drawn anew takes its place. */
export function posterTurning(id) {
  const all = postersNow();
  const index = [...(all?.children ?? [])].findIndex((one) => one.dataset.poster === String(id));
  if (!uiMoving() || index < 0) return null;
  const card = all.children[index];
  const box = card.getBoundingClientRect();
  const frame = all.getBoundingClientRect();
  const copy = card.cloneNode(true);
  copy.inert = true;
  Object.assign(copy.style, { position: 'absolute', left: `${box.left - frame.left}px`, top: `${box.top - frame.top}px`, width: `${box.width}px`, height: `${box.height}px`, margin: 0 });
  return { copy, index };
}
/** The new poster once it is drawn: the old one turns away and it turns in. */
export function fxPosterTurned(old) {
  const card = old && postersNow()?.children[old.index];
  if (!card) return;
  turnAway(postersNow(), old);
  turnIn(card);
}
/** A poster just taken in hand, or its bounty just claimed (`state`, as it is drawn now). */
export function fxPoster(state) {
  const card = uiMoving() && document.querySelector(`.wanted-poster--${state}`);
  if (!card) return;
  play(card, { clip: true }, async ({ run, layer, sparks }) => {
    const seal = card.querySelector('.wanted-poster-stamp');
    glow(run, card, 'gold', 1000);
    sweep(run, layer, whole(layer), 'gold', { delay: 80 });
    if (seal) stamp(run, seal, { from: 2.4, duration: 340 });
    await run.wait(seal ? 220 : 60);
    const at = spot(seal ?? card.querySelector('.wanted-poster-art') ?? card, layer);
    ring(run, layer, at, 'gold', 60);
    sparks.burst({ ...at, count: 18, colors: SPECKS.gold, speed: [60, 180], life: [320, 620], sizes: [1.5, 3], gravity: 220 });
    await run.wait(1000);
  });
}

/** An acorn just spent on a privilege: its `picture` from the oak's heart to the leaf (`medal`), on the `tree` drawn anew. */
export async function fxLeafTaken(tree, heart, medal, picture) {
  // As it was before the acorn, until it lands.
  const tick = medal.querySelector('.oak-tick');
  medal.classList.replace('is-taken', 'is-ready');
  if (tick) tick.hidden = true;
  await flyBetween(picture, heart, medal);
  medal.classList.replace('is-ready', 'is-taken');
  if (tick) tick.hidden = false;
  if (!medal.isConnected) return;
  medal.classList.add('is-fresh');
  play(tree, async ({ run, layer, sparks }) => {
    const at = spot(medal, layer);
    ring(run, layer, at, 'gold', 54, { grow: 2.4 });
    ring(run, layer, at, 'gold', 54, { grow: 2.4, delay: 180 });
    sparks.burst({ ...at, count: 34, colors: [...SPECKS.gold, ...SPECKS.leaf], speed: [70, 210], life: [420, 820], sizes: [2, 3.5], gravity: 160 });
    await run.wait(1000);
  });
}
