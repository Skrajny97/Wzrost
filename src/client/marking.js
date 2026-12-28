// Many things marked at once on their tiles, as "Zaznacz do sprzedaży" in the bag: a tap
// puts the mark on a tile or takes it off, and the bar at the bottom of the screen says how
// many are marked and, as a tile has no room for a name, which, with "Anuluj" and what is
// done with them. The same in the Skrzynia Konta (screens/chest.js; accepted by the author
// as 3785, 28.12.2026) and on the Stół rozbiórki (craft-table.js).

import { h } from './dom.js';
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
 * The bar: `sum` and `names` it fills by update(), `more` under them as the screen gives
 * it, and `go`, the button that does it.
 * @param {{ names: () => string[], go: HTMLElement, goText: (count: number) => string, onCancel: () => void, more?: unknown }} options
 *   `names`: of the marked things, in their order; `goText`: the button's words for as many.
 */
export function markBar({ names, go, goText, onCancel, more = null }) {
  const sum = h('p', { class: 'sale-bar-sum', role: 'status' });
  const line = h('p', { class: 'mark-names' });
  const update = () => {
    const marked = names();
    sum.textContent = marked.length > 0 ? t('Zaznaczone: {count}', { count: formatNumber(marked.length) }) : t('Nic jeszcze nie zaznaczono.');
    line.textContent = marked.join(', ');
    go.textContent = goText(marked.length);
    /** @type {HTMLButtonElement} */ (go).disabled = marked.length === 0;
  };
  update();
  return { node: barFrame(sum, onCancel, line, more, go), update };
}

/** The bar's frame alone, for "Rozbierz kilka", which fills it in its own words. */
export const barFrame = (/** @type {HTMLElement} */ sum, /** @type {() => void} */ onCancel, /** @type {unknown[]} */ ...rest) =>
  h('div', { class: 'sale-bar' }, h('div', { class: 'sale-bar-head' }, sum, h('button', { type: 'button', class: 'button button--world button--small', text: t('Anuluj'), onClick: onCancel })), rest);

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
