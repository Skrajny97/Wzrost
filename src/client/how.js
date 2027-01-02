// „Jak to działa?” (the author, 2.01.2027: „Przerób wszystkie "Jak to działa?" na takie ładne
// jak te w zakładce z Czartem”): a button, and behind it the rules on parchment, one under
// another, each with a picture of the game, a short name and a sentence or two in plain words
// (DECISIONS.md, „Jak to działa? na pergaminie”). The rules come from the data, in the page's
// language:
//
//   { "name": "Twoja stawka", "art": "icons/gold", "text": "Do czwartku możesz postawić…" }
//
// `art` is a picture of src/client/art by its folder and name, at most 32 px shown. Where there
// are many of them, { "part": "Liga" } between two of them heads those that follow. What a rule
// counts stands in its text as {name}, filled from `vars`. One with `when` is only for those who
// have what it speaks of (rulesNow). test/how.test.js holds every such list in data/ to this.

import { h, icon } from './dom.js';
import { held } from './format.js';
import { t } from './i18n.js';
import { noteWindow } from './note-board.js';
import { sharp } from './sharp.js';
import { afterSheet } from './ui.js';

/** @typedef {{ when?: string } & ({ name: string, art: string, text: string } | { part: string })} Rule */
/** @typedef {{ label?: string | null, rules: Rule[], vars?: Record<string, string | number>, more?: unknown, back?: (() => void) | null }} How */

const SIZE = 32;
/** @param {string} text @param {Record<string, string | number>} vars */
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));
// „150. poziomu”, „1000 zł”, „50–99” and a short word with the next one stay in one line.
/** @param {string} text */
const tidy = (text) => held(text).replace(/(\d) (?=\d{3}|zł)|(\d\.|(?:^|\D)\d{1,2}) (?=\p{Ll})/gu, '$1$2\u00a0').replace(/(\d–)(?=\d)/g, '$1\u2060');
/** @param {string} path */
const picture = (path) => sharp(h('img', { class: 'sprite how-art', src: `/art/${path}.png`, alt: '', width: SIZE, height: SIZE, decoding: 'async', draggable: 'false' }));

/**
 * The rules that hold now: one with `when` only where `on` has it.
 * @param {Rule[] | undefined} rules
 * @param {Record<string, unknown>} on
 */
export const rulesNow = (rules, on) => (rules ?? []).filter(({ when }) => !when || on[when]);

/**
 * The rules one under another, for a window of parchment.
 * @param {Rule[]} rules
 * @param {Record<string, string | number>} [vars]
 */
export const howList = (rules, vars = {}) =>
  h(
    'ul',
    { class: 'how-list' },
    rules.map((rule) =>
      'part' in rule
        ? h('li', { class: 'how-part' }, h('h3', { class: 'order-label', text: filled(rule.part, vars) }))
        : h('li', {}, h('span', { 'aria-hidden': 'true' }, picture(rule.art)), h('div', {}, h('b', { text: held(rule.name) }), h('p', { text: tidy(filled(rule.text, vars)) }))),
    ),
  );

/**
 * The window itself. `label`: whose rules they are, small over the title. `more`: what stands
 * under the rules, such as a button to a tutorial. `back`: for rules opened from another window,
 * what shows that one again once they close.
 * @param {How} how
 */
export function openHow({ label = null, rules, vars = {}, more = null, back = null }) {
  noteWindow({ look: 'list', label, title: t('Jak to działa?') }, howList(rules, vars), more);
  if (back) afterSheet(back);
}

/**
 * The button to it, as it stands on a page. `how` may be a function, asked as it is tapped, for
 * rules with numbers that change.
 * @param {How | (() => How)} how
 */
export const howButton = (how) =>
  h('button', { type: 'button', class: 'quiet-button how-button', 'aria-haspopup': 'dialog', onClick: () => openHow(typeof how === 'function' ? how() : how) }, icon('help', { size: 16 }), t('Jak to działa?'));
