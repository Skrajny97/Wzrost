// Many things marked at once on their tiles: a tap puts the mark on a tile or takes it off,
// and the bar at the bottom of the screen says how many are marked and, as a tile has no
// room for a name, which, with "Anuluj" and what is done with them (accepted by the author
// on the Skrzynia Konta as 3785, 28.12.2026).
//
// The screens that use it:
// - the Skrzynia Konta (screens/chest.js): "Wyjmij zaznaczone" and "Włóż zaznaczone";
// - the Skrzynia Gildii (guild-chest.js): "Weź zaznaczone" and "Włóż zaznaczone";
// - the Stół rozbiórki (craft-table.js): "Przerób zaznaczone" of the materials, and the
//   bar's frame alone around "Rozbierz kilka" (salvagePicker, screens/character.js);
// - the Plecak (screens/character.js): "Zaznacz do sprzedaży", with the gold on the button;
// - the chat's "Do oferty" (offer-window.js), in a window: what a message in the Wymiana
//   shows, items and goods together, so many of each at the most.
//
// The words of the bar stand in its middle and its two buttons in one row under them (the
// author, 28.12.2026, on 3791: „Jakoś niewyśrodkowane wydaje się to zaznaczanie jeśli chodzi
// o tekst”); on a phone the round chat button, which would stand over its right end, waits
// out of sight till the bar goes (styles.css, .mark-bar).

import { fill, h } from './dom.js';
import { formatNumber } from './format.js';
import { screenRoom } from './fx-kit.js';
import { t } from './i18n.js';

/**
 * A tile's mark (`pick`, for goodTile and bagItemTile) and its tap.
 * @param {Set<string | number> | Map<string | number, number>} marked the marked things' keys, in a Map each with how many of it
 * @param {string | number} key
 * @param {(key: string | number) => void} onChange hears of each mark put on or taken off
 */
export const markOf = (marked, key, onChange) => ({
  pick: marked.has(key),
  onClick: (/** @type {Event & { currentTarget: HTMLElement }} */ event) => {
    if (marked.has(key)) marked.delete(key);
    else if (marked instanceof Map) marked.set(key, 1);
    else marked.add(key);
    event.currentTarget.setAttribute('aria-pressed', String(marked.has(key)));
    onChange(key);
  },
});

/**
 * The names of what is marked, in the bar: each whole on its line where the bar is wide
 * enough for it, with its comma, but for one on a plate of its own (a button, as in the
 * chat's "Do oferty", offer-window.js).
 * @param {(string | HTMLElement)[]} names
 */
export const nameList = (names) =>
  names.map((name, at) => {
    const more = at < names.length - 1;
    const plate = typeof name !== 'string' && name.matches('button');
    return [h('span', { class: 'mark-name' }, name, more && !plate && ','), more && ' '];
  });

const howMany = (/** @type {number} */ count) => (count > 0 ? t('Zaznaczone: {count}', { count: formatNumber(count) }) : t('Nic jeszcze nie zaznaczono.'));

/**
 * The bar: `sum` and `names` it fills by update(), `more` under them as the screen gives
 * it, and `go`, the button that does it.
 * @param {{ names: () => (string | HTMLElement)[], go: HTMLElement, goText: (count: number) => string, onCancel: () => void, more?: unknown, sumText?: (count: number) => string }} options
 *   `names`: of the marked things, in their order; `goText`: the button's words for as many;
 *   `sumText`: other words of how many are marked, as where only so many may be.
 */
export function markBar({ names, go, goText, onCancel, more = null, sumText = howMany }) {
  const sum = h('p', { class: 'sale-bar-sum', role: 'status' });
  const line = h('p', { class: 'mark-names' });
  const update = () => {
    const marked = names();
    sum.textContent = sumText(marked.length);
    fill(line, nameList(marked));
    go.textContent = goText(marked.length);
    /** @type {HTMLButtonElement} */ (go).disabled = marked.length === 0;
  };
  update();
  return { node: barFrame(sum, onCancel, go, line, more), update };
}

/**
 * The bar's frame alone, for "Rozbierz kilka", which fills it in its own words: how many are
 * marked, what else it says (`rest`), and in one row "Anuluj" and `go`.
 */
export const barFrame = (/** @type {HTMLElement} */ sum, /** @type {() => void} */ onCancel, /** @type {HTMLElement} */ go, /** @type {unknown[]} */ ...rest) =>
  h('div', { class: 'sale-bar mark-bar' }, sum, rest, h('div', { class: 'mark-bar-buttons' }, h('button', { type: 'button', class: 'button button--world', text: t('Anuluj'), onClick: onCancel }), go));

/**
 * The screen being marked and its bar, as high as the window, so that the bar stands at the
 * bottom also under a few tiles and what is marked can come up under the top bar.
 */
export const markRoom = (/** @type {unknown} */ shown, /** @type {HTMLElement} */ bar) => h('div', { class: 'mark-room' }, shown, bar);

/**
 * What is being marked right under the top bar, so that the bar at the bottom hides no tile
 * one is to mark (#408); or the whole card it is in, where all of it fits over that bar.
 * @param {HTMLElement | null} place
 * @param {{ whole?: HTMLElement | null, bar?: number }} [options] `bar`: how high the bar grows, in px
 */
export function showMarked(place, { whole = null, bar = 0 } = {}) {
  if (!place) return;
  const { top, bottom } = screenRoom();
  const shown = whole && top + 12 + whole.offsetHeight + bar + bottom <= window.innerHeight ? whole : place;
  shown.style.scrollMarginTop = `${top + 12}px`;
  shown.scrollIntoView?.({ block: 'start' });
}
