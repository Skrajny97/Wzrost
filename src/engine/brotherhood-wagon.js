// @ts-check
// What the wagon of the Teren Bractw comes back with (how it is loaded, who
// drives it and when it leaves is brotherhood-work.js; DECISIONS.md, „Bractwa:
// Teren Bractw po przejściu autora”, 3522). The author, 25.12.2026: „drewno i
// kamień są prawie niepotrzebne juz później, poza tym wypadałoby dać więcej
// możliwości, w tym jakieś materiały czy przedmioty w stosunkowo mniejszej
// ilości, wszystko skalowane z poziomem też i bractw i gracza”. So the player
// chooses gold, crafting parts, creatures' materials, a gem, an item for the
// character's own class every fourth Monday, and wood and stone while there is
// something to build with them.
//
// Whatever it is, it is worth the hours of an exploration's gold that lie on
// the wagon: a dearer thing comes in fewer pieces, and what is left over in
// gold. How rare the goods are goes by the character's level, and they are a
// rarity better from a standing with the Bractwo whose trade they are.
//
// Now and then the market is lucky („ale czasem też mityczny chociaż musi się
// trafić i materiały itp.”): parts and materials come a rarity better still,
// and the item mythic. That chance is in the price of every piece, so on
// average each choice brings as much. Nothing divine ever comes.
//
// A gem, an item and anything legendary or better come to one character of an
// account a week, as the gem always has; which of them, the server knows
// (`once` and `alone`).
//
// Pure, as the rest of the glade: numbers are data/brotherhood-place.json,
// the seed is the server's.

import { stackKey } from './crafting.js';
import { randomItem } from './items.js';
import { explorationGold } from './mining.js';
import { createRng } from './rng.js';

/** @typedef {import('./brotherhood-work.js').Content} Content */
/** @typedef {import('./brotherhood-work.js').Place} Place */
/** @typedef {import('./brotherhood-work.js').Cargo} Cargo */
/** @typedef {import('./brotherhood-work.js').Good} Good */
/** @typedef {import('./brotherhood-work.js').Levels} Levels */
/** @typedef {{ levels: Levels, standings?: Record<string, number> }} Whose The character: its level and its Professions', and how far it stands with each Bractwo (from 0). */

/** @type {Cargo[]} */
export const CARGOES = ['gold', 'part', 'material', 'gem', 'item', 'timber'];

const rules = (/** @type {Content} */ content) => content.brotherhoodPlace.wagon;
const rank = (/** @type {string} */ rarity, /** @type {Content} */ content) => content.rarities.findIndex((/** @type {{ id: string }} */ one) => one.id === rarity);
const better = (/** @type {string} */ rarity, /** @type {Content} */ content) => content.rarities[rank(rarity, content) + 1].id;
const isRare = (/** @type {string} */ rarity, /** @type {Content} */ content) => rank(rarity, content) >= rank('legendary', content);

/**
 * What there is to choose from: wood and stone only below the level from
 * which hardly anything takes them.
 * @param {Levels} levels
 * @param {Content} content
 */
export const cargoesFor = (levels, content) => CARGOES.filter((back) => back !== 'timber' || levels.character < rules(content).cargo.timber.until);

/**
 * One cargo for a character: its goods (`good`, none for gold and timber),
 * their rarity, what a piece costs in hours with its share of the chance of a
 * better one, the rarity that chance brings (null: none does), and whether it
 * comes to one character of an account a week (`once`).
 * @param {Cargo} back
 * @param {Whose} whose
 * @param {Content} content
 * @returns {{ good: { kind: string, key: string } | null, rarity: string | null, price: number, lucky: string | null, once: boolean }}
 */
export function cargoOf(back, { levels, standings = {} }, content) {
  const { cargo, better: from, luck } = rules(content);
  if (back === 'gold' || back === 'timber') return { good: null, rarity: null, price: 0, lucky: null, once: false };
  if (back === 'gem') {
    const gem = gemFor(levels, content);
    return { good: { kind: 'mineral', key: gem.id }, rarity: gem.rarity, price: cargo.gem.hours, lucky: null, once: true };
  }
  const one = cargo[back];
  const own = String(Object.entries(one.from).filter(([, level]) => levels.character >= Number(level)).at(-1)?.[0]);
  const rarity = (standings[one.of] ?? 0) >= from ? better(own, content) : own;
  const lucky = one.lucky ?? better(rarity, content);
  const worth = (/** @type {string} */ id) => (one.gold ? one.gold[id] / explorationGold(levels.character, content) : one.hours[id]);
  return { good: { kind: back, key: keyOf(back, rarity, content) }, rarity, price: worth(rarity) * (1 - luck) + worth(lucky) * luck, lucky, once: back === 'item' || isRare(rarity, content) };
}

// The gem of the highest level the character's Profession can work.
const gemFor = (/** @type {Levels} */ levels, /** @type {Content} */ content) =>
  content.minerals.filter((/** @type {any} */ mineral) => mineral.kind === 'gem' && mineral.level <= Math.max(1, levels[content.brotherhoodPlace.knows.professions.mineral] ?? 1)).at(-1);

// The key of a cargo's goods of a rarity: a part, a stack of a creature's
// material, and for an item its rarity, as the item itself is made when it is
// taken (wagonItem).
const keyOf = (/** @type {Cargo} */ back, /** @type {string} */ rarity, /** @type {Content} */ content) =>
  back === 'part' ? content.parts.find((/** @type {any} */ part) => part.rarity === rarity).id : back === 'material' ? stackKey(content.materials[0].id, rarity) : rarity;

/**
 * What a load of so many hours comes back as. Too small a one for a single
 * piece comes back as gold, and so does a cargo of once a week that another
 * character of the account has had already (`once` false); anything legendary
 * comes a rarity lower then.
 * @param {{ back: Cargo, hours: number }} load
 * @param {Whose & { lucky?: boolean, once?: boolean }} options `lucky`: the market was.
 * @param {Content} content
 * @returns {Good[]}
 */
export function wagonBrings({ back, hours }, { lucky = false, once = true, ...whose }, content) {
  const { levels } = whose;
  const { timber } = rules(content).cargo;
  const gold = (/** @type {number} */ worth) => ({ kind: 'gold', key: 'gold', count: Math.max(1, Math.round(worth * explorationGold(levels.character, content))) });
  if (back === 'timber' && levels.character < timber.until) return Object.entries(timber.share).map(([key, share]) => ({ kind: 'resource', key, count: Math.max(1, Math.round(hours * timber.perLevelHour * levels.character * Number(share))) }));
  const cargo = cargoOf(back, whose, content);
  const lower = cargo.once && !once && (back === 'part' || back === 'material');
  if (!cargo.good || !cargo.rarity || (cargo.once && !once && !lower)) return [gold(hours)];
  // The standing no longer makes it better, so it is as it was before that.
  const { good, rarity, price, lucky: best } = lower ? cargoOf(back, { levels }, content) : cargo;
  const pieces = Math.min(back === 'gem' || back === 'item' ? 1 : Infinity, Math.floor(hours / price + 1e-9));
  if (!good || pieces < 1) return [gold(hours)];
  const left = hours - pieces * price;
  return [{ ...good, ...(lucky && best && { key: keyOf(back, best, content) }), count: pieces }, ...(left > 0.01 ? [gold(left)] : [])];
}

/**
 * Whether a wagon told to come back with `back` would bring something that
 * comes to one character of an account a week.
 * @param {Cargo} back
 * @param {Whose} whose
 * @param {Content} content
 */
export const isOnceAWeek = (back, whose, content) => cargoOf(back, whose, content).once;

/**
 * How many Mondays yet the wagon goes without an item: 0 when it can bring
 * one from the next.
 * @param {Place} place
 */
export const itemRests = (place) => Math.max(0, (place.wagon.rests ?? 0) - 1);

/**
 * What the wagon standing on the glade has brought, and the place with it
 * taken off; null while there is nothing. The market's luck hangs on the
 * trip, so it is the same whenever it is looked at.
 * @param {Place} place
 * @param {Whose & { seed: string, once?: boolean, alone?: boolean }} options `once`: no other character of the account has had its goods of once a week from the same Monday; `alone`: none of them waits for any, so luck may bring legendary goods.
 * @param {Content} content
 * @returns {{ place: Place, goods: Good[], lucky: boolean } | null}
 */
export function wagonGathered(place, { seed, once = true, alone = true, ...whose }, content) {
  const { comes, until } = place.wagon;
  if (!comes || until) return null;
  const cargo = cargoOf(comes.back, whose, content);
  const luck = Boolean(cargo.lucky) && createRng(`${seed}:wagon:${comes.nth ?? comes.week ?? 0}`).next() < rules(content).luck;
  const lucky = luck && (cargo.once ? once : alone || !isRare(String(cargo.lucky), content));
  const goods = wagonBrings(comes, { ...whose, lucky, once }, content);
  const [first] = goods;
  const has = first.kind !== 'gold' && first.kind !== 'resource';
  const only = has && ((cargo.once && once) || (lucky && isRare(String(cargo.lucky), content)));
  // No item for a load that was too small for one: the next Monday will do.
  const rests = comes.back === 'item' && !has ? 0 : place.wagon.rests;
  return { place: { ...place, wagon: { ...place.wagon, comes: null, ...(rests !== undefined && { rests }), ...(only && comes.week !== undefined && { only: comes.week }) } }, goods, lucky: lucky && has };
}

/**
 * The item the wagon has brought: one of the class's own gear (`key`) that the
 * character may wear, of its level and the rarity given, for an empty slot
 * sooner than for one that is worn; bound to the account, as what the masters
 * give. The same seed, the same item.
 * @param {{ level: number, key: string, classLevel: number, wornSlots?: string[], rarity: string, seed: string }} wish
 * @param {Content} content
 * @returns {Record<string, any>}
 */
export const wagonItem = ({ level, key, classLevel, wornSlots = [], rarity, seed }, content) => ({
  ...randomItem(level, createRng(`${seed}:wagon-item`), content, /** @type {any} */ ({ classId: key, maxClassLevel: classLevel, rarityId: rarity, filled: new Set(wornSlots) })),
  bound: true,
});
