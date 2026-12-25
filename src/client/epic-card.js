// @ts-check
// What the card of an epic skin (epic-fx.js) has over those of the other
// outfits in the Sklep Systemu (screens/shop.js): it costs nearly twice as much,
// and a picture among pictures does not say why. It comes first, its tag is
// plain gold among the outlined ones, and under its words the character walks
// in it, or rides its own mount, with all that lives in the skin and is left on
// the road. The portrait on the card lives by itself, as everywhere
// (cosmetics.js portraitLayers).

import { characterLook } from './cosmetics.js';
import { h, icon } from './dom.js';
import { t } from './i18n.js';
import { walkScene } from './scenes.js';

/** @typedef {Record<string, any>} Item one of data/cosmetics.json */
/** @typedef {Record<string, any>} Character the player's own */

/** The epic ones before the others, which keep their order. @param {Item} one @param {Item} other */
export const epicFirst = (one, other) => Number(Boolean(other.living)) - Number(Boolean(one.living));

export const epicTag = () => h('span', { class: 'chip shop-epic' }, icon('crown', { size: 14 }), h('span', { text: t('Epicka') }));

// The land behind the pets in the shop too (pet-picker.js).
const LAND = 'windfalls';
// How high the strip is, in the scene's own pixels: as whoever is in it stands
// over its lower edge with a bit of the land above, and no higher than the scene
// of an exploration. One on foot; and a mount's box, from its own pixels up.
const AFOOT = 158;
const UNDER_HOOVES = 18;
const HIGHEST = 192;

/**
 * The strips of the shop's page, each the same element for as long as it is on
 * the page and the character looks the same, so that a page drawn anew does not
 * start it over.
 * @returns {(item: Item, character: Character) => HTMLElement}
 */
export function epicStrips() {
  /** @type {Map<string, { key: string, box: HTMLElement, again: () => void }>} */
  const kept = new Map();
  return (item, character) => {
    const { appearance, skin } = characterLook(character);
    const key = JSON.stringify([appearance, skin, character.mount?.id, character.cosmetics.mountSkin]);
    let one = kept.get(item.id);
    // (Off the page a mount drawn by a worker is let go, flight-stage.js.)
    if (one?.key === key && one.box.isConnected) one.again();
    else kept.set(item.id, (one = { key, ...strip(item, character) }));
    return one.box;
  };
}

/** @param {Item} item @param {Character} character */
function strip(item, character) {
  // The skin itself: no light, trail or pets of the character's own over it.
  const cosmetics = { ...character.cosmetics, outfit: item.id, form: null, aura: null, trail: null, pet: null, pets: [] };
  const scene = walkScene({ regionId: LAND }, { ...character, cosmetics }, { far: true })?.element;
  const stage = /** @type {HTMLElement | null | undefined} */ (scene?.querySelector('.scene-walk'));
  const ride = /** @type {HTMLElement | null | undefined} */ (stage?.querySelector('.scene-ride'));
  const high = ride ? Math.min(HIGHEST, UNDER_HOOVES + parseFloat(ride.style.getPropertyValue('--ride-height'))) : AFOOT;
  const box = h('div', { class: 'shop-way', 'aria-hidden': 'true', vars: { '--high': `${high}px` } }, scene);
  let phase = -1000 * parseFloat(stage?.style.getPropertyValue('--scene-phase') ?? '0');
  let seen = true;
  // The loops of the land and the road go by the page's own time, as the living
  // portrait over them does: the two change their pictures in the same moment,
  // and the page is woken once for both (scene-clock.js). Off the screen they
  // stand, as the scene's clock does.
  const settle = () => {
    for (const loop of stage?.getAnimations?.({ subtree: true }) ?? []) {
      if (loop.effect?.getTiming().iterations !== Infinity) continue;
      if (seen) loop.startTime = phase;
      else loop.pause();
    }
  };
  if (typeof IntersectionObserver === 'function') {
    new IntersectionObserver((entries) => {
      seen = entries[entries.length - 1].isIntersecting;
      settle();
    }).observe(box);
  }
  return {
    box,
    // Put on the page again, its loops start again: where they would be now.
    again() {
      phase = Math.round(performance.now());
      stage?.style.setProperty('--scene-phase', `${-phase / 1000}s`);
      requestAnimationFrame(settle);
    },
  };
}
