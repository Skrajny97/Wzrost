// @ts-check
// What the card of an epic skin (epic-fx.js) has over those of the other
// outfits in the Sklep Systemu (screens/shop.js): it costs nearly twice as much,
// and a picture among pictures does not say why. It comes first, its tag is
// plain gold among the outlined ones, and the character stands in it twice as
// large as on the others, on a calm dark ground with nothing of its own about it
// but what lives in the skin (the author, 25.12.2026: „nie prezentować na
// wierzchowcu a tylko portret z efektami”).

import { livingMap, portraitSprite } from './art.js';
import { characterLook } from './cosmetics.js';
import { h, icon } from './dom.js';
import { epicPortrait } from './epic-fx.js';
import { evenFigure } from './figure-size.js';
import { t } from './i18n.js';

/** @typedef {Record<string, any>} Item one of data/cosmetics.json */
/** @typedef {Record<string, any>} Character the player's own */

/** The epic ones before the others, which keep their order. @param {Item} one @param {Item} other */
export const epicFirst = (one, other) => Number(Boolean(other.living)) - Number(Boolean(one.living));

export const epicTag = () => h('span', { class: 'chip shop-epic' }, icon('crown', { size: 14 }), h('span', { text: t('Epicka') }));

// So many of the page's pixels to each of the drawing's, as near as the screen
// has them (figure-size.js).
const LARGE = 2;

/**
 * The portraits of the shop's page, each the same element for as long as it is
 * on the page and the character looks the same, so that a page drawn anew does
 * not put its light out for a moment.
 * @returns {(item: Item, character: Character) => HTMLElement}
 */
export function epicShows() {
  /** @type {Map<string, { key: string, box: HTMLElement }>} */
  const kept = new Map();
  return (item, character) => {
    const { classId, appearance, skin } = characterLook(character);
    const key = JSON.stringify([classId, appearance, skin]);
    let one = kept.get(item.id);
    if (!one || one.key !== key || !one.box.isConnected) kept.set(item.id, (one = { key, box: show(item, { classId, appearance, skin }) }));
    return one.box;
  };
}

/** @param {Item} item @param {{ classId: string, appearance: string, skin: string }} look */
function show(item, { classId, appearance, skin }) {
  const figure = /** @type {HTMLImageElement} */ (portraitSprite(classId, appearance, { skin, outfit: item.id }));
  const life = livingMap('portraits', appearance, item.id);
  const art = h('div', { class: 'portrait-art' }, figure, life && epicPortrait(figure, life));
  const box = h('div', { class: 'portrait-box shop-show', 'aria-hidden': 'true' }, art);
  evenFigure(figure, [art, box], { wanted: LARGE });
  return box;
}
