// @ts-check
// The guests of the Chata (house.js; data/house.json, `guest` and `guests`):
// people from the road, one a day and more with a guest room, where they also
// stay the night, so that one waits for whoever did not look in for a day. A
// guest asks for something the character already knows how to get, in its own
// words, and leaves a good worth more (the author, 27.12.2026: „dobrze by było,
// żeby on nie chciał zawsze drewna czy kamienia, a też inne rzeczy i by ta
// wymiana coś dawała też, może na przykład 1 czy 2 procent do Dębu Bractw?”).
// Drawn from whose house it is and the day alone, so the same whenever one
// looks; pure, as the rest of the engine.

import { spiritGold } from './builder-spirit.js';
import { knownLandMaterials } from './casino.js';
import { parseStack, stackKey } from './crafting.js';
import { levelOf, roomOf } from './house.js';
import { laterPeriod } from './quests.js';
import { createRng } from './rng.js';
import { goodPrice, orderGoods } from './settlement.js';

/** @typedef {import('./house.js').Content} Content */
/** @typedef {import('./house.js').House} House */
/** @typedef {import('./rng.js').Rng} Rng */
/** @typedef {{ kind: string, key: string, count: number }} Good So many pieces of a good. */
/** @typedef {{ day: string, n: number, id: string, ask: Good, leave: Good, answer?: 'given' | 'refused' }} Guest A guest: its day and which of the day's it is, who (data/house.json), what it asks for and leaves, and the player's answer, once given. */
/** @typedef {{ id: number | string, level: number, classLevel: number, decor: number, knows: { kind: string, key: string }[] }} Host Whose house it is: `knows`, the goods the character can get (knownGoods). */

/**
 * The goods a guest may ask a character for, besides the camp's resources: of
 * what the Osada's orders may (orderGoods: the herbs, potions, fish, crops and
 * dishes its professions know, the materials of the creatures it has met), a
 * material by its own key, those it has had already, as its Encyklopedia keeps
 * them (`discovered`). So one who has never fished is not asked for fish.
 * @param {Record<string, any>} character
 * @param {Record<string, number>} discovered
 * @param {Content} content
 * @returns {{ kind: string, key: string }[]}
 */
export function knownGoods(character, discovered, content) {
  const kept = (/** @type {string} */ kind) => (['fish', 'crop', 'dish'].includes(kind) ? 'pantry' : kind);
  return orderGoods(/** @type {any} */ (character), content)
    .map(({ kind, key }) => ({ kind, key: kind === 'material' ? stackKey(content.materials[0].id, parseStack(key).rarityId) : key }))
    .filter(({ kind, key }) => discovered[`${kept(kind)}:${key}`]);
}

/**
 * How many guests come to a house in a day.
 * @param {House} house
 * @param {Content} content
 * @returns {number}
 */
export function guestsADay(house, content) {
  if (levelOf(house, 'main', content) < 1) return 0;
  return roomOf('guest', content)?.guests[levelOf(house, 'guest', content) - 1] ?? 1;
}

/**
 * The house with the guests of `today`, and with a guest room those of
 * `before`, the day before it, who stayed the night: those already kept as they
 * are, the others drawn; the ones of days gone by leave. The same house while
 * nobody came or went, and for a look from before the day of those kept.
 * @param {House} house
 * @param {Host} host
 * @param {{ today: string, before: string }} days The keys of the days (questPeriod in quests.js).
 * @param {Content} content
 * @returns {House}
 */
export function withGuests(house, host, { today, before }, content) {
  if (house.guests.some((guest) => laterPeriod(guest.day, today))) return house;
  const aDay = guestsADay(house, content);
  const days = levelOf(house, 'guest', content) > 0 ? [before, today] : [today];
  const guests = days.flatMap((day) => {
    const there = house.guests.filter((guest) => guest.day === day);
    for (let n = there.length + 1; n <= aDay; n += 1) {
      const guest = guestOf(host, { day, n, taken: there.map(({ id }) => id), room: levelOf(house, 'main', content) }, content);
      if (guest) there.push(guest);
    }
    return there;
  });
  return guests.length === house.guests.length && guests.every((guest, index) => guest === house.guests[index]) ? house : { ...house, guests };
}

/**
 * How many drops (of the thousand an acorn takes) an exchange brings the oak of
 * the Bractwa, by the main room's level.
 * @param {House} house
 * @param {Content} content
 * @returns {number}
 */
export const exchangeDrops = (house, content) => content.house.guest.acorn[levelOf(house, 'main', content) - 1] ?? 0;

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

/**
 * What so many pieces of a good are worth in gold: the builder's spirit's price
 * of a resource, the Skup's of anything else.
 * @param {Good} good
 * @param {Content} content
 */
export const goodGold = ({ kind, key, count }, content) => (kind === 'resource' ? spiritGold(key, count, content) : goodPrice({ kind, key }, content) * count);

// The `newest` most precious of the goods given, each with as many pieces as
// come nearest to `usual` gold, of those that come to `least` at least and
// `most` at most, and to no more than `pieces`.
/**
 * @param {{ kind: string, key: string }[]} goods
 * @param {{ usual: number, least: number, most: number, pieces?: number }} gold
 * @param {Content} content
 * @returns {Good[]}
 */
const priced = (goods, { usual, least, most, pieces = Infinity }, content) =>
  goods
    .map((good) => ({ ...good, price: goodPrice(good, content) }))
    .map(({ price, ...good }) => ({ ...good, price, count: Math.min(pieces, Math.max(1, Math.round(usual / price))) }))
    .filter(({ price, count }) => price * count >= least && price * count <= most)
    .sort((a, b) => a.price - b.price)
    .slice(-content.house.guest.newest)
    .map(({ kind, key, count }) => ({ kind, key, count }));

// What a request of the data may be of: so many pieces of its resource, or of
// one of the goods of its kind the character knows, worth about as much as the
// wood of the same day.
/**
 * @param {{ kind: string, key?: string }} request
 * @param {number} amount The wood a guest asks for today.
 * @param {Host} host
 * @param {Content} content
 * @returns {Good[]}
 */
function askedFor({ kind, key }, amount, { knows }, content) {
  const { step, scale, most: pieces } = content.house.guest;
  if (kind === 'resource' && key) return [{ kind, key, count: Math.max(1, Math.round((amount * scale[key]) / step)) * step }];
  const usual = spiritGold('wood', amount, content);
  return priced(knows.filter((good) => good.kind === kind), { usual, least: usual / 2, most: usual * 1.5, pieces }, content);
}

// The goods of a kind a guest may leave: the herbs, potions and dishes of the
// character's level, and the material at the rarities the creatures of its lands
// leave.
/**
 * @param {string} kind
 * @param {{ level: number, classLevel: number }} who
 * @param {Content} content
 * @returns {{ kind: string, key: string }[]}
 */
function leftBehind(kind, { level, classLevel }, content) {
  if (kind === 'material') return [...new Set(knownLandMaterials({ classLevel }, content).map((material) => stackKey(content.materials[0].id, material.rarity)))].map((key) => ({ kind, key }));
  const all = /** @type {Record<string, { id: string, level: number }[]>} */ ({ herb: content.herbs, potion: content.potions, dish: content.dishes })[kind];
  return all.filter((good) => good.level <= level).map((good) => ({ kind, key: good.id }));
}

/**
 * How much larger an exchange is with the main room at a level than at its first,
 * as a share of it.
 * @param {number} room
 * @param {Content} content
 */
export function exchangeGrowth(room, content) {
  const { share } = content.house.guest;
  const middle = (/** @type {number} */ level) => share[level - 1][0] + share[level - 1][1];
  return middle(Math.min(room, share.length)) / middle(1) - 1;
}

/**
 * The `n`th guest of a day: one of those the Wystrój has opened (`from`), none
 * of those `taken` today, who asks for one thing the character can get, worth a
 * share of a day's gathering, more in a higher main room, and leaves one good
 * worth so many times as much (`worth`, as near as whole pieces come), of
 * another kind than what it takes. Null where nothing of the game would do.
 * @param {Host} host
 * @param {{ day: string, n: number, taken: string[], room: number }} which `room`: the main room's level.
 * @param {Content} content
 * @returns {Guest | null}
 */
export function guestOf(host, { day, n, taken, room }, content) {
  const { guest: rules, guests } = content.house;
  const rng = createRng(`${host.id}:${day}:guest:${n}`);
  const open = /** @type {Record<string, any>[]} */ (guests).filter((one) => one.from <= host.decor);
  const others = open.filter((one) => !taken.includes(one.id));
  const who = rng.pick(others.length > 0 ? others : open);
  const [from, to] = rules.share[Math.min(room, rules.share.length) - 1];
  const amount = gatheredInDay(host.level, content) * rng.float(from, to);
  let requests = /** @type {{ kind: string, key?: string }[]} */ (who.asks).map((request) => askedFor(request, amount, host, content)).filter((goods) => goods.length > 0);
  while (requests.length > 0) {
    const goods = rng.pick(requests);
    const ask = rng.pick(goods);
    const gold = goodGold(ask, content);
    const kinds = /** @type {string[]} */ (who.kinds)
      .filter((kind) => kind !== ask.kind)
      .map((kind) => priced(leftBehind(kind, host, content), { usual: gold * who.worth, least: gold * rules.worth.least, most: gold * rules.worth.most }, content))
      .filter((left) => left.length > 0);
    if (kinds.length > 0) return { day, n, id: who.id, ask, leave: rng.pick(rng.pick(kinds)) };
    requests = requests.filter((one) => one !== goods);
  }
  return null;
}
