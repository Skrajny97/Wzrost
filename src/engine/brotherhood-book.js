// @ts-check
// The Księga Bractw (#366, 1810 A; the author: „Każde wydarzenie trafia się
// postaci raz i zostaje w Księdze Bractw”) in the masters' windows on the
// glade, and what a master gives with a chapter of the tale that says so.

import { generateItem } from './items.js';
import { countList, knownHerbs } from './professions.js';
import { createRng } from './rng.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ id: string, option: string, gold?: number, herbs?: Record<string, number>, land?: string }} Meeting As the Osada keeps it. */
/** @typedef {{ id: string, title: string, text: string, choice: string, outcome: string, art: string, figure: Record<string, number>, scene: string | null, land: string | null }} Page */

/**
 * The events of a brotherhood met on explorations, in the order met: the
 * event's title, text and picture, the choice made and what came of it, with
 * the gold and the herbs it gave, or the gold instead of herbs where the
 * character knew none (herbsKnown.goldText). An event or a choice the
 * content no longer has is left out.
 * @param {Meeting[]} meetings
 * @param {string} brotherhood
 * @param {Content} content
 * @returns {Page[]}
 */
export function bookOf(meetings, brotherhood, content) {
  return meetings.flatMap((meeting) => {
    const event = content.eventsById?.[meeting.id];
    const option = event?.brotherhood === brotherhood ? event.options.find((/** @type {Record<string, any>} */ one) => one.id === meeting.option) : null;
    if (!option) return [];
    const { outcome } = option;
    const told = outcome.herbsKnown && !meeting.herbs ? outcome.herbsKnown.goldText : outcome.text;
    const herbs = Object.fromEntries(Object.entries(meeting.herbs ?? {}).filter(([id]) => content.herbsById?.[id]));
    const values = { gold: meeting.gold ?? 0, herbs: countList(herbs, content.herbsById) };
    const filled = Object.entries(values).reduce((done, [key, value]) => done.replaceAll(`{${key}}`, String(value)), told);
    const { id, title, text, art, figure } = event;
    return [{ id, title, text, choice: option.label, outcome: filled, art: art ?? id, figure, scene: event.scene === 'land' ? null : event.scene, land: event.scene === 'land' ? (meeting.land ?? content.regions[0].id) : null }];
  });
}

/**
 * How many events of a brotherhood there are to meet.
 * @param {string} brotherhood
 * @param {Content} content
 */
export const bookPages = (brotherhood, content) => content.events.list.filter((/** @type {Record<string, any>} */ event) => event.brotherhood === brotherhood).length;

/**
 * What a master gives when a chapter is told for the first time (`gifts` in
 * the data's `tales`): goods, each { kind, key, count }, and an item of the
 * character's own level, bound to the account, called as the tale calls it
 * (`tale`, itemName); null for a chapter that gives nothing.
 * @param {string} masterId
 * @param {string} chapterId
 * @param {{ level: number, herbalism: number, seed: string }} character
 * @param {Content} content
 * @returns {{ goods: { kind: string, key: string, count: number }[], item: Record<string, any> | null } | null}
 */
export function taleGift(masterId, chapterId, { level, herbalism, seed }, content) {
  const gift = content.brotherhoodPlace.tales.gifts[masterId]?.[chapterId];
  if (!gift) return null;
  const goods = (gift.goods ?? []).map((/** @type {{ kind: string, key: string, count: number }} */ good) => ({ ...good }));
  // The herbs the character knows, some of each.
  for (const herb of gift.eachHerb ? knownHerbs(herbalism, content) : []) {
    const same = goods.find((/** @type {{ kind: string, key: string }} */ good) => good.kind === 'herb' && good.key === herb.id);
    if (same) same.count += gift.eachHerb;
    else goods.push({ kind: 'herb', key: herb.id, count: gift.eachHerb });
  }
  if (!gift.item) return { goods, item: null };
  const { base, rarity } = gift.item;
  const made = generateItem({ baseId: base, level, rarityId: rarity }, createRng(`${seed}:tale:${masterId}:${chapterId}`), content);
  return { goods, item: { ...made, tale: chapterId, bound: true } };
}
