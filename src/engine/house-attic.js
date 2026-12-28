// @ts-check
// The attic of the Chata (house.js; data/house.json, `attic`; the author,
// 27.12.2026, 3706): searched once a calendar week, it holds something
// forgotten: herbs, minerals, a potion, a dish or a card, worth as many hours of
// work as its level says, and at the last level now and then a legendary item.
// Drawn from whose house it is and the week alone.

import { roomOf } from './house.js';
import { randomItem } from './items.js';
import { createRng } from './rng.js';
import { goodHours } from './settlement.js';

/** @typedef {import('./house.js').Content} Content */

/**
 * The chance of an item in place of the week's find, by the attic's level.
 * @param {number} room
 * @param {Content} content
 * @returns {number}
 */
export function atticItemChance(room, content) {
  const { level, chance } = content.house.attic.legendary;
  return room >= level ? chance : 0;
}

// What an hour of work brings a character of `level`, in the hours of the first
// level of a profession (yieldPerLevel), by which goods are measured
// (goodHours): a profession grows with its character, up to its last level.
/**
 * @param {number} level
 * @param {Content} content
 */
export const workHour = (level, content) => 1 + content.gathering.yieldPerLevel * (Math.min(level, content.professionsById[content.gathering.profession].maxLevel) - 1);

/**
 * The goods of a kind an attic at level `room` may hold for a character of
 * `level`: a few of the highest of its level that fit in the hours the attic
 * gives, each with as many pieces as come nearest to them.
 * @param {string} kind
 * @param {{ level: number, room: number }} whose
 * @param {Content} content
 * @returns {{ kind: string, key: string, count: number }[]}
 */
export function atticGoods(kind, { level, room }, content) {
  const hours = (roomOf('attic', content)?.hours[room - 1] ?? 1) * workHour(level, content);
  const all = /** @type {Record<string, { id: string, level: number }[]>} */ ({ herb: content.herbs, mineral: content.minerals, potion: content.potions, dish: content.dishes })[kind];
  return all
    .filter((good) => good.level <= level)
    .sort((a, b) => a.level - b.level)
    .map((good) => ({ kind, key: good.id, times: hours / goodHours({ kind, key: good.id }, content) }))
    .filter(({ times }) => times >= 0.8)
    .slice(-content.house.attic.newest)
    .map(({ key, times }) => ({ kind, key, count: Math.round(times) }));
}

/**
 * What the attic at level `room` holds in a week for a character of `level`: one
 * of its goods (atticGoods) of a kind drawn first, all kinds alike; or a card or
 * an item to draw (without a key). `cards`: whether the character gets cards at
 * all.
 * @param {{ id: number | string, week: string, level: number, room: number, cards?: boolean }} whose
 * @param {Content} content
 * @returns {{ kind: string, key?: string, count: number }}
 */
export function atticFind({ id, week, level, room, cards = true }, content) {
  const { kinds } = content.house.attic;
  const rng = createRng(`${id}:${week}:attic`);
  if (rng.next() < atticItemChance(room, content)) return { kind: 'item', count: 1 };
  const kind = rng.pick(kinds.filter((/** @type {string} */ one) => cards || one !== 'card'));
  return kind === 'card' ? { kind, count: 1 } : rng.pick(atticGoods(kind, { level, room }, content));
}

/** @typedef {{ level: number, classId: string, classLevel: number, wornSlots?: string[] }} Wearer Whom an item is for: its level, its class with the form's gear and the slots it wears. */

/**
 * An item of a rarity from the house: of the character's class, level and a slot
 * it wears, the empty ones first, the same for the same `seed`.
 * @param {Wearer & { seed: string, rarity: string }} whose
 * @param {Content} content
 * @returns {Record<string, any>}
 */
export const houseItem = ({ seed, rarity: rarityId, level, classId, classLevel, wornSlots = [] }, content) =>
  randomItem(level, createRng(seed), content, /** @type {any} */ ({ classId, maxClassLevel: classLevel, rarityId, filled: new Set(wornSlots) }));

/**
 * The item of a week whose find is one, always of the rarity of the data.
 * @param {Wearer & { id: number | string, week: string }} whose
 * @param {Content} content
 */
export const atticItem = ({ id, week, ...wearer }, content) => houseItem({ ...wearer, seed: `${id}:${week}:attic-item`, rarity: content.house.attic.legendary.rarity }, content);
