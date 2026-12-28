// What a board of notes is made of, in the looks the Osada's Tablica zleceń gave
// them (order-notes.js; styles.css, `.order-*`): a note of parchment nailed to the
// planks, a picture in its frame, the bar under it, a place without a note and a
// note's window. For the boards of the guild's Tablica (guild-trial-notes.js,
// guild-request-notes.js) and its Plac Wymiany (guild-exchange.js), so that all the
// boards look like one family.

import { amountSteps } from './amount-pick.js';
import { h, icon } from './dom.js';
import { openSheet } from './ui.js';

// The signs of the marks named otherwise than their icons.
const MARKS = { whole: 'check', chest: 'coffer' };

/** A picture in its frame; `mark`: a tick, a small chest or a lock in its corner. */
export const framed = (art, { mark = null, rarity = null } = {}) =>
  h('span', { class: 'order-pic', vars: rarity ? { '--rarity': rarity } : {} }, art, mark && h('span', { class: `order-mark order-mark--${mark}` }, icon(MARKS[mark] ?? mark, { size: 14 })));

/** The bar of `value` out of `of`, green once it is whole. */
export function fillBar(value, of) {
  const share = of > 0 ? Math.min(1, Math.max(0, value / of)) : 0;
  return h('span', { class: `order-fill${share >= 1 ? ' is-whole' : ''}` }, share > 0 && h('i', { class: 'order-fill-own', style: { width: `${Math.round(share * 1000) / 10}%` } }));
}

/** The words under a bar, green when `whole`. */
export const countLine = (text, whole = false) => h('span', { class: `order-count${whole ? ' is-whole' : ''}`, text });

/**
 * A note. All of it but its buttons opens its window (`open`), and says the
 * whole note to a screen reader (`label`), so the note's own words are left out
 * there. `id` and `key`: which note it is and what it asks for, for the board's
 * motion (board-fx.js). `foot`: its buttons.
 */
export const noteCard = ({ id, key = id, look = '', label, open }, face, foot = null) =>
  h(
    'article',
    { class: `order-note${look && ` ${look}`}`, 'data-order': id, 'data-key': key },
    h('button', { type: 'button', class: 'order-open', 'aria-haspopup': 'dialog', 'aria-label': label, onClick: open }),
    h('span', { class: 'order-nail', 'aria-hidden': 'true' }),
    h('div', { class: 'order-face', 'aria-hidden': 'true' }, face),
    foot && h('div', { class: 'order-foot' }, foot),
  );

/** A place on the planks without a note: what comes there, or what may hang there. */
export const emptyPlace = (look, ...content) => h('div', { class: `order-place${look && ` ${look}`}` }, content);

/** How many pieces, 1 to `most`, in a note's window: the row, and the pieces chosen. */
export function stepper({ most, start, label }) {
  const { parts, count } = amountSteps(most, { start, look: 'notice-steps-count', buttons: 'order-button order-button--quiet' });
  return { row: h('div', { class: 'notice-steps', role: 'group', 'aria-label': label }, parts), count };
}

/** A line of a window under its goods. */
export const fact = (text) => h('p', { class: 'order-fact', text });

/**
 * A note's window: what stands on the planks (`stage`), the small `label` over
 * its `title` (words or an element), then the rest.
 */
export function noteWindow({ look, stage = null, label = null, title }, ...content) {
  const head = h('div', { class: 'order-window-head' }, label && h('p', { class: 'order-label', text: label }), h('h2', { class: 'sheet-title order-title' }, title));
  return openSheet(h('div', { class: `order-window order-window--${look}` }, stage && h('div', { class: 'order-stage', 'aria-hidden': 'true' }, stage), head, content));
}

/** A row under a board whose tap opens a window: its name and a line of what is there. */
export const wayButton = (sign, name, line, open) =>
  h('button', { type: 'button', class: 'way-row notice-way', 'aria-haspopup': 'dialog', onClick: open }, icon(sign, { size: 20 }), h('span', {}, h('b', { text: name }), line && h('small', { text: line })), icon('chevron', { size: 18 }));
