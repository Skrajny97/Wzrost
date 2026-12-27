// @ts-check
// The Chata, a character's own house in the Obóz (the author, 26.12.2026:
// „mocno nastawiony na korzystanie z drewna i kamienia (…) bardzo drobne
// dodatkowe korzyści, ale za to duże możliwości personalizacyjne”;
// data/house.json, src/server/house.js; DECISIONS.md, „Chata: zasady, dane i
// serwer”): three rooms built level by level, the looks chosen in them, the
// guest who looks in from the road once a day, the trophies on the wall
// (trophies.js), and the Wystrój, one number for all of it. Pure: the time
// and whose house it is come from the server.

import { spiritGold } from './builder-spirit.js';
import { knownLandMaterials } from './casino.js';
import { stackKey } from './crafting.js';
import { createRng } from './rng.js';
import { goodPrice } from './settlement.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {Record<string, number>} Cost What something takes, by resource. */
/** @typedef {{ room: string, level: number, startedAt: number, endsAt: number, cost: Cost }} Build The room being built, the level it will have, and what was paid for it. */
/** @typedef {{ day: string, id: string, amount: number, kind: string, key: string, count: number, answer?: 'given' | 'refused' }} Guest The guest of a day: who (data/house.json), how much of its resource it asks for, the good it leaves, and the player's answer, once given. */
/**
 * @typedef {{
 *   rooms: Record<string, number>,
 *   build: Build | null,
 *   looks: Record<string, string>,
 *   owned: Record<string, string[]>,
 *   wall: (string | null)[],
 *   guest: Guest | null,
 * }} House A house as it is kept: the rooms' levels, the build under way, the look chosen in each slot and those bought, the creatures whose trophies hang on the wall, place by place (null for an empty one), and the guest of the last day somebody looked.
 */
/** @typedef {{ id: string, name: string, cost?: Cost }} Look A look of a slot; the plain one has no cost. */
/** @typedef {{ id: string, room?: string, name: string, looks: Look[] }} Slot What has looks to choose from. */

/** @returns {House} */
export const newHouse = () => ({ rooms: {}, build: null, looks: {}, owned: {}, wall: [], guest: null });

/**
 * The house at `now`, with the build whose time has passed counted in; the
 * same one while nothing has ended.
 * @param {House} house
 * @param {number} now
 * @returns {House}
 */
export function houseAt(house, now) {
  const { build } = house;
  if (!build || build.endsAt > now) return house;
  return { ...house, rooms: { ...house.rooms, [build.room]: build.level }, build: null };
}

/**
 * A room's level in a house as it is now (houseAt), 0 before it is built.
 * @param {House} house
 * @param {string} roomId
 */
export const levelOf = (house, roomId) => house.rooms[roomId] ?? 0;

/**
 * @param {unknown} roomId
 * @param {Content} content
 * @returns {Record<string, any> | undefined}
 */
const roomOf = (roomId, content) => content.house?.rooms.find((/** @type {{ id: string }} */ room) => room.id === roomId);

/**
 * How many levels a room has.
 * @param {Content} content
 * @returns {number}
 */
export const topLevel = (content) => content.house.minutes.length;

/**
 * What a level of a room costs, without the resources it does not take.
 * @param {string} roomId
 * @param {number} level
 * @param {Content} content
 * @returns {Cost}
 */
export function roomCost(roomId, level, content) {
  /** @type {[string, number[]][]} */
  const costs = Object.entries(roomOf(roomId, content)?.cost ?? {});
  return Object.fromEntries(costs.map(([id, amounts]) => /** @type {const} */ ([id, amounts[level - 1]])).filter(([, amount]) => amount > 0));
}

/**
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export const roomMinutes = (level, content) => content.house.minutes[level - 1];

/**
 * Why the next level of a room cannot be begun, by the name of its refusal
 * (texts.errors), or null. One room is built at a time, the main one first;
 * the others come after it in any order.
 * @param {House} house
 * @param {unknown} roomId
 * @param {Content} content
 * @returns {string | null}
 */
export function buildBlock(house, roomId, content) {
  const room = roomOf(roomId, content);
  if (!room) return 'invalid_room';
  if (house.build) return 'building';
  if (room.id !== 'main' && levelOf(house, 'main') < 1) return 'main_first';
  return levelOf(house, room.id) >= topLevel(content) ? 'max_level' : null;
}

/**
 * The house with the next level of a room begun. What it cost is kept with
 * it, so calling it off gives back exactly that.
 * @param {House} house
 * @param {string} roomId
 * @param {number} now
 * @param {Content} content
 * @returns {House & { build: Build }}
 */
export function beginBuild(house, roomId, now, content) {
  const level = levelOf(house, roomId) + 1;
  return { ...house, build: { room: roomId, level, startedAt: now, endsAt: now + roomMinutes(level, content) * 60000, cost: roomCost(roomId, level, content) } };
}

/**
 * A slot and one of its looks by their ids, or null for ones there are not.
 * @param {unknown} slotId
 * @param {unknown} lookId
 * @param {Content} content
 * @returns {{ slot: Slot, look: Look } | null}
 */
export function lookOf(slotId, lookId, content) {
  /** @type {Slot | undefined} */
  const slot = content.house.slots.find((/** @type {Slot} */ one) => one.id === slotId);
  const look = slot?.looks.find((one) => one.id === lookId);
  return slot && look ? { slot, look } : null;
}

/**
 * Whether the look is the player's: the plain one always, any other once bought.
 * @param {House} house
 * @param {Slot} slot
 * @param {Look} look
 */
export const hasLook = (house, slot, look) => !look.cost || (house.owned[slot.id] ?? []).includes(look.id);

/**
 * The look a slot shows: the one chosen, else the plain one, null while the
 * slot has no looks yet.
 * @param {House} house
 * @param {Slot} slot
 * @returns {string | null}
 */
export const lookShown = (house, slot) => (slot.looks.find((look) => look.id === house.looks[slot.id]) ?? slot.looks[0])?.id ?? null;

/**
 * Why a look cannot be bought (`buying`) or chosen, by the name of its
 * refusal, or null. A slot opens with its room, one of the whole house with
 * the main one.
 * @param {House} house
 * @param {unknown} slotId
 * @param {unknown} lookId
 * @param {boolean} buying
 * @param {Content} content
 * @returns {string | null}
 */
export function lookBlock(house, slotId, lookId, buying, content) {
  const found = lookOf(slotId, lookId, content);
  if (!found) return 'invalid_look';
  if (levelOf(house, found.slot.room ?? 'main') < 1) return 'no_room';
  const has = hasLook(house, found.slot, found.look);
  return buying ? (has ? 'owned' : null) : has ? null : 'not_owned';
}

/**
 * @param {House} house
 * @param {string} slotId
 * @param {string} lookId
 * @returns {House}
 */
export const withLook = (house, slotId, lookId) => ({ ...house, looks: { ...house.looks, [slotId]: lookId } });

/**
 * The house with a look bought, for good, and put on.
 * @param {House} house
 * @param {string} slotId
 * @param {string} lookId
 * @returns {House}
 */
export const withLookBought = (house, slotId, lookId) => withLook({ ...house, owned: { ...house.owned, [slotId]: [...(house.owned[slotId] ?? []), lookId] } }, slotId, lookId);

/**
 * The Wystrój a bought look adds, by its price; the plain one adds none.
 * @param {Look} look
 * @param {Content} content
 * @returns {number}
 */
export function lookDecor(look, content) {
  if (!look.cost) return 0;
  const { least, most, from, to } = content.house.decor.look;
  const price = Object.values(look.cost).reduce((sum, amount) => sum + amount, 0);
  return Math.round(least + (most - least) * Math.min(1, Math.max(0, (price - from) / (to - from))));
}

/**
 * The Wystrój each trophy adds at a level of the hunter's room, from 0
 * (without it) up.
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export const trophyDecor = (level, content) => content.house.decor.trophy[Math.min(level, content.house.decor.trophy.length - 1)];

/**
 * The Wystrój of a house as it is now, with so many `trophies` held: its
 * rooms' levels, the looks bought and the trophies. Nothing before the main
 * room stands. The server never lets it fall below what it has been.
 * @param {House} house
 * @param {number} trophies
 * @param {Content} content
 * @returns {number}
 */
export function houseDecor(house, trophies, content) {
  if (levelOf(house, 'main') < 1) return 0;
  const { rooms, slots, decor } = content.house;
  const levels = rooms.reduce((/** @type {number} */ sum, /** @type {{ id: string }} */ room) => sum + levelOf(house, room.id), 0);
  const looks = slots.flatMap((/** @type {Slot} */ slot) => slot.looks.filter((look) => hasLook(house, slot, look))).reduce((/** @type {number} */ sum, /** @type {Look} */ look) => sum + lookDecor(look, content), 0);
  return decor.level * levels + looks + Math.round(trophies * trophyDecor(levelOf(house, 'hunter'), content));
}

/**
 * The share less a Najeźdźca takes of a lost defence (tollShare in
 * invasions.js) with a cellar of `level`; none where the game has no houses.
 * @param {number} level
 * @param {Content} content
 * @returns {number} 0.06 for 6% less.
 */
export const cellarKeeps = (level, content) => Math.round((roomOf('cellar', content)?.toll ?? 0) * level * 10000) / 10000;

/**
 * How many trophies the wall of the hunter's room takes.
 * @param {Content} content
 * @returns {number}
 */
export const wallPlaces = (content) => roomOf('hunter', content)?.wall ?? 0;

/**
 * Why these trophies cannot hang on the wall, by the name of the refusal, or
 * null: a trophy for a place at most (null leaves it empty), each once, of
 * those the character holds (`held`, heldTrophies in trophies.js), once the
 * hunter's room stands.
 * @param {House} house
 * @param {unknown} trophies The creatures they are of, place by place.
 * @param {string[]} held
 * @param {Content} content
 * @returns {string | null}
 */
export function wallBlock(house, trophies, held, content) {
  if (levelOf(house, 'hunter') < 1) return 'no_room';
  if (!Array.isArray(trophies) || trophies.length > wallPlaces(content)) return 'invalid_wall';
  const hung = trophies.filter((id) => id !== null);
  return new Set(hung).size === hung.length && hung.every((id) => held.includes(id)) ? null : 'invalid_wall';
}

/**
 * How much wood, and as much stone, a character of `level` gathers in a day,
 * along the points of the data (guest.gathered) and level past their ends.
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export function gatheredInDay(level, content) {
  /** @type {{ level: number, amount: number }[]} */
  const points = content.house.guest.gathered;
  const next = points.findIndex((point) => point.level >= level);
  if (next === 0) return points[0].amount;
  if (next < 0) return points[points.length - 1].amount;
  const [from, to] = [points[next - 1], points[next]];
  return from.amount + ((to.amount - from.amount) * (level - from.level)) / (to.level - from.level);
}

// The goods of a kind a character may be left, each with as many pieces as
// come nearest to `usual` gold, those that come to `least` at least and
// `most` at most, the cheapest first: the herbs, potions and dishes of its
// level, and the material at the rarities the creatures of its lands leave.
/**
 * @param {string} kind
 * @param {{ level: number, classLevel: number }} who
 * @param {{ usual: number, least: number, most: number }} gold
 * @param {Content} content
 * @returns {{ key: string, price: number, count: number }[]}
 */
function goodsFor(kind, { level, classLevel }, { usual, least, most }, content) {
  /** @type {Record<string, () => string[]>} */
  const known = {
    material: () => [...new Set(knownLandMaterials({ classLevel }, content).map((material) => stackKey(content.materials[0].id, material.rarity)))],
    herb: () => ofLevel(content.herbs, level),
    potion: () => ofLevel(content.potions, level),
    dish: () => ofLevel(content.dishes, level),
  };
  return known[kind]()
    .map((key) => ({ key, price: goodPrice({ kind, key }, content) }))
    .map((good) => ({ ...good, count: Math.max(1, Math.round(usual / good.price)) }))
    .filter(({ price, count }) => price * count >= least && price * count <= most)
    .sort((a, b) => a.price - b.price);
}
/**
 * @param {{ id: string, level: number }[]} goods
 * @param {number} level
 */
const ofLevel = (goods, level) => goods.filter((good) => good.level <= level).map((good) => good.id);

/**
 * The guest of a day, drawn from whose house it is and the day alone: one of
 * those the Wystrój has opened (`from`), who asks for a share of a day's
 * gathering, more in a higher main room, and leaves one good. What it leaves
 * is worth so many times what the builder's spirit pays for as much
 * (spiritGold, by the prices of goodPrice), a guest's own `worth` as near as
 * whole pieces come. Null before the main room stands.
 * @param {{ id: number | string, day: string, level: number, classLevel: number, room: number, decor: number }} house `room`: the main room's level.
 * @param {Content} content
 * @returns {Guest | null}
 */
export function guestOf({ id, day, level, classLevel, room, decor }, content) {
  if (room < 1) return null;
  const { guest: rules, guests } = content.house;
  const rng = createRng(`${id}:${day}:guest`);
  const who = rng.pick(/** @type {Record<string, any>[]} */ (guests).filter((one) => one.from <= decor));
  const [from, to] = rules.share[Math.min(room, rules.share.length) - 1];
  const amount = Math.max(1, Math.round((gatheredInDay(level, content) * rng.float(from, to)) / rules.step)) * rules.step;
  const pay = spiritGold(who.resource, amount, content);
  const gold = { usual: pay * who.worth, least: pay * rules.worth.least, most: pay * rules.worth.most };
  const kinds = /** @type {string[]} */ (who.kinds).map((kind) => ({ kind, goods: goodsFor(kind, { level, classLevel }, gold, content) })).filter(({ goods }) => goods.length > 0);
  if (kinds.length === 0) return null;
  const { kind, goods } = rng.pick(kinds);
  const { key, count } = rng.pick(goods.slice(-rules.newest));
  return { day, id: who.id, amount, kind, key, count };
}
