// @ts-check
// The Salon Gier in the Osada (data/settlement.json, `casino`; the author on
// 3.11.2026: "W Osadzie dodamy nowy budynek Salon Gier w średniowiecznym
// klimacie", answers 523–526): Szczęsny's two games, each for the day of
// the narrator's daily quests (Polish midnight).
//
// The Loteria (524 A): a ticket for `ticket` gold, one a character a day;
// the pot is `base` gold from the System and `ticket` gold for every ticket;
// at midnight the System draws one of the day's tickets, each as likely, and
// its character takes the whole pot. With no ticket there is no draw, and
// nothing carries over. A higher ticket (1453 A; the author, 3.12.2026:
// "opcja wejścia wyższym losem, ale za to za zwielokrotnioną sumę jeśli się
// wygra"): the ticket comes ×1, ×10 or ×100 (`multipliers`), for its price
// that many times, and takes the pot that many times when it wins; the pot
// grows by `ticket` gold for each ticket whatever its multiplier, so on
// average every ticket gives back the same share of its price.
//
// The Koło Fortuny (525 A, 542 C; changed by the author on 4.11.2026: "Ma
// jedną pulę codziennie losowaną niezależnie od stawki, stawka zwiększa
// prawdopodobieństwo trafienia lepszych przedmiotów"): a stake of `step`
// gold or more, always in steps of it, from one step and one more every
// levelsPerStep levels, up to the last below what an item of topRarity
// fetches at the scrapper at the character's level. Each character has one
// pool a day, the same at every stake: the tiers' prizes,
// mostly weak (camp resources, common materials and items), a few fair, one
// good and one great (a legendary item, now and then a mythic one). Since
// 0.8.130 (the author, 1.01.2027, answers 1, 2, 4 and 5) its items are for
// the places where the character wears its weakest, always of the best Ranga
// it may wear and bound to the account for good; from `goods.from` on
// Punkty Czasu, Odłamki Rdzenia, potions and dishes lie there in place of
// the junk, and later materials from legendary up among the good ones
// („Zamiast tego materiały od legendarnego w górę można wrzucić (większa
// ilość nagród)”). An empty free spin gives a horseshoe, and `shoes.need` of
// them take any prize of the pool but a mythic item. At the
// lowest stake 70% of the spins give nothing, at the highest 60% (the
// author's 586: "nie 50/50 tylko 70/30 gdzie 70% to nic nietrafione na
// najniższej stawce i rośnie wraz ze stawką do 60/40 i szansą na lepsze
// przedmioty"), and the stake moves the rest from the weak prizes at the
// lowest stake towards the great one at the highest. A prize won leaves the
// pool for the day, and a tier with none left gives nothing. On average a
// spin gives back less than its stake ("nigdy nie zarobisz więcej, chyba że
// masz farta dużo"), and since 0.8.130 nobody earns by spinning even where
// every prize is sold at the Targowisko's prices (test/casino-earns.test.js).
//
// Stored state: the character's Wheel of the day in its Osada (`casino`:
// { day, basis, won, free, shoes }, see wheelDay), from which the day's pool
// is drawn again when asked; the tickets and the draws are the server's
// tables. The server gives the time and the seeds.

import { potionPrice } from './brewing.js';
import { builderSpirit } from './builder-spirit.js';
import { materialPrice, parseStack, stackKey } from './crafting.js';
import { budget } from './formulas.js';
import { baseClassLevel, baseFamily, bestBases, generateItem, sellPrice } from './items.js';
import { questPeriod } from './quests.js';
import { createRng } from './rng.js';
import { areaUnlocked } from './unlocks.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ level: number, classId: string, classLevel?: number, sellBonus?: number, tanneryPremium?: number, places?: string[], core?: boolean }} Basis The character as the day's Wheel keeps it: `places` from the one where it wears its weakest item (weakestPlaces), `core` whether its Rdzeń is open. */
/** @typedef {{ kind: 'item', tier: string, item: Record<string, any> } | { kind: 'material' | 'resource' | 'potion' | 'dish' | 'time' | 'shards', tier: string, key: string, count: number }} Prize A prize of the Wheel's pool: an item, or `count` of a good. */
/** @typedef {{ day: string, basis: Basis, won: number[], free?: true, shoes?: number }} Wheel The character's Wheel of the day; `free` once its free spin is used, `shoes` the horseshoes it has. */
/** @typedef {{ prizes: Prize[], won: number[] }} Pool The day's pool and the places won in it. */
/** @typedef {{ none: number, tiers: { id: string, chance: number }[] }} Odds A spin's chances at a stake. */
/** @typedef {{ key: string, startsAt: number, endsAt: number }} Period A period of the quests' clock (quests.js). */
/** @typedef {import('./rng.js').Rng} Rng */

/**
 * @param {Content} content
 * @returns {Record<string, any>}
 */
const tuning = (content) => content.settlement.casino;
/**
 * @param {string} rarityId
 * @param {Content} content
 */
const rarityIndex = (rarityId, content) => content.rarities.findIndex((/** @type {{ id: string }} */ rarity) => rarity.id === rarityId);

// The day of both games: the narrator's day, from Polish midnight to the
// next ({ key, startsAt, endsAt }).
/**
 * @param {number} now
 * @param {Content} content
 * @returns {Period}
 */
export const casinoDay = (now, content) => /** @type {Period} */ (questPeriod('daily', now, content));

// The Loteria's pot with `tickets` tickets of the day: the System's base and
// a ticket's price for each of them (the author: "baza 100 sztuk złota"),
// whatever their multipliers. It is paid only when the day has a ticket.
/**
 * @param {number} tickets
 * @param {Content} content
 * @returns {number}
 */
export const lotteryPot = (tickets, content) => tuning(content).lottery.base + tuning(content).lottery.ticket * tickets;

// The multipliers a ticket comes with, ×1 first (1453 A).
/**
 * @param {Content} content
 * @returns {number[]}
 */
export const lotteryMultipliers = (content) => tuning(content).lottery.multipliers;

// What a ticket of `multiplier` costs: the ticket's price that many times.
/**
 * @param {number} multiplier
 * @param {Content} content
 * @returns {number}
 */
export const lotteryPrice = (multiplier, content) => tuning(content).lottery.ticket * multiplier;

// What a ticket of `multiplier` takes when it wins with `pot` in the pot:
// the pot that many times.
/**
 * @param {number} pot
 * @param {number} multiplier
 * @returns {number}
 */
export const lotteryPrize = (pot, multiplier) => pot * multiplier;

// The ticket that wins a day's draw among `count` (as the server lists them,
// by character), from the draw's own seed; null with none.
/**
 * @param {number} count
 * @param {string | number} seed
 * @returns {number | null}
 */
export const lotteryWinner = (count, seed) => (count > 0 ? createRng(seed).int(0, count - 1) : null);

// Why the character cannot buy today's ticket of `multiplier`, or null: one
// of the data's multipliers (×1 when none is asked for), one ticket a day,
// for its price.
/**
 * @param {{ gold: number, has: boolean, multiplier?: unknown }} state
 * @param {Content} content
 * @returns {{ code: string, message: string } | null}
 */
export function ticketBlock({ gold, has, multiplier = 1 }, content) {
  if (!Number.isInteger(multiplier) || !lotteryMultipliers(content).includes(/** @type {number} */ (multiplier))) return { code: 'invalid_multiplier', message: 'Nie ma takiego losu.' };
  if (has) return { code: 'has_ticket', message: 'Masz już los na dziś. Następny kupisz jutro.' };
  if (gold < lotteryPrice(/** @type {number} */ (multiplier), content)) return { code: 'not_enough_gold', message: 'Brakuje złota na los.' };
  return null;
}

// The ordinary creatures' materials of the lands the character knows: the
// lands (krainy) with an inner region open to its class, each with the
// creatures of all its inner regions, elites and champions left out, as the
// orders leave them out. One for each creature, in the order the lands
// meet them: since #295 each is the universal material at the creature's
// species rarity (content.js, materialsByMonster), so a prize drawn from
// them is a piece of the universal material, and the species rarities
// tell which rarities the lands have.
/**
 * @param {{ classLevel?: number }} character
 * @param {Content} content
 * @returns {({ id: string, rarity: string } & Record<string, any>)[]}
 */
export function knownLandMaterials(character, content) {
  const lands = new Set(content.areas.filter((/** @type {any} */ area) => areaUnlocked(area, character.classLevel ?? 1, content)).map((/** @type {{ land: string }} */ area) => area.land));
  /** @type {Map<string, { id: string, rarity: string } & Record<string, any>>} */
  const known = new Map();
  for (const area of content.areas.filter((/** @type {{ land: string }} */ one) => lands.has(one.land))) {
    for (const encounter of [...(area.encounters ?? []), ...(area.tough ?? [])]) {
      for (const monsterId of encounter.monsters) {
        const monster = content.monstersById[monsterId];
        const material = content.materialsByMonster[monsterId];
        if (monster && material && !monster.elite && !monster.champion) known.set(monsterId, material);
      }
    }
  }
  return [...known.values()];
}

// What a prize is worth to the character, the most an NPC pays it for it:
// for an item the scrapper's price with the camp's Skup złomu (as the item's
// card says), for materials the Garbarnia's at the character's relation with
// the tanner (the scrapper's price with the Skup and the tanner's premium),
// for the camp's resources the Duch budowniczego's, for a potion or a dish
// Jagna's or Zbylut's, whose premiums go by the same steps as the tanner's
// (his stands for theirs). Nobody buys Punkty Czasu nor Odłamki Rdzenia.
/**
 * @param {Prize} prize
 * @param {{ sellBonus?: number, tanneryPremium?: number }} bonuses
 * @param {Content} content
 * @returns {number}
 */
export function prizeWorth(prize, { sellBonus = 0, tanneryPremium = 0 } = {}, content) {
  // items.js is not checked yet.
  if (prize.kind === 'item') return sellPrice(/** @type {any} */ (prize.item), content, sellBonus);
  if (prize.kind === 'resource') {
    const spirit = builderSpirit(content);
    return spirit ? (prize.count * (spirit.gold[prize.key] ?? 0)) / spirit.lot : 0;
  }
  if (prize.kind === 'time' || prize.kind === 'shards') return 0;
  const price = prize.kind === 'potion' ? potionPrice(content.potionsById[prize.key], content) : prize.kind === 'dish' ? content.pantryById[prize.key].price : materialPrice(parseStack(prize.key).rarityId, content);
  return prize.count * price * (1 + sellBonus) * (1 + tanneryPremium);
}

// The Wheel's tiers of prizes, from the weakest to the best.
/** @typedef {{ id: string, count: number, low: number, high: number }} Tier */
/**
 * @param {Content} content
 * @returns {Tier[]}
 */
const tiersOf = (content) => tuning(content).wheel.tiers;

// The stakes the Wheel takes from the character, in steps of `step` gold:
// from one step, and one more for every levelsPerStep levels (the prizes
// grow with the level, and a spin at the lowest stake must still give back
// less than it takes), to the last below what the scrapper pays it for an
// item of topRarity at its level, with the Skup złomu (so the great prize is
// worth more than any stake); at least the first, never past maxSteps.
/**
 * @param {number} level
 * @param {number | undefined} sellBonus
 * @param {Content} content
 * @returns {number[]}
 */
export function wheelStakes(level, sellBonus, content) {
  const { step, maxSteps, topRarity, levelsPerStep } = tuning(content).wheel;
  const first = Math.max(1, Math.floor(level / levelsPerStep));
  const top = sellPrice(/** @type {any} */ ({ level, rarity: topRarity }), content, sellBonus);
  const last = Math.max(first, Math.min(maxSteps, Math.ceil(top / step) - 1));
  return Array.from({ length: last - first + 1 }, (_, index) => (first + index) * step);
}

// The chances of a spin at `stake` among the day's `stakes`: nothing and
// each tier from their `low` at the lowest stake to their `high` at the
// highest, evenly between; a single stake is the highest.
/**
 * @param {number} stake
 * @param {number[]} stakes
 * @param {Content} content
 * @returns {Odds}
 */
export function wheelOdds(stake, stakes, content) {
  const { none } = tuning(content).wheel;
  const at = stakes.length > 1 ? Math.max(0, stakes.indexOf(stake)) / (stakes.length - 1) : 1;
  /** @param {{ low: number, high: number }} range */
  const along = ({ low, high }) => low + (high - low) * at;
  return { none: along(none), tiers: tiersOf(content).map((tier) => ({ id: tier.id, chance: along(tier) })) };
}

// The character's places from the one where it wears its weakest item, an
// empty one first: weaker by rarity and level (the budget its numbers come
// from), whatever its „Jakość” and what was put into it, then by an older
// Ranga, then in the places' order. `equipped`: what it wears.
/**
 * @param {Record<string, any>[]} equipped
 * @param {{ classId: string, classLevel?: number }} wearer
 * @param {Content} content
 * @returns {string[]}
 */
export function weakestPlaces(equipped, { classId, classLevel = 1 }, content) {
  const worn = new Map(equipped.map((item) => [item.slot, item]));
  /** @param {string} slotId */
  const strength = (slotId) => {
    const item = worn.get(slotId);
    if (!item) return [0, 0];
    const family = content.basesById[item.base] && baseFamily(content.basesById[item.base]);
    const best = bestBases(slotId, classId, classLevel, content).find((base) => baseFamily(base) === family);
    return [budget(item.level, content.raritiesById[item.rarity].budget, content.balance), best ? baseClassLevel(item.base, content) / baseClassLevel(best.id, content) : 0];
  };
  return wheelPlaces(classId, classLevel, content)
    .map((slotId) => ({ slotId, strength: strength(slotId) }))
    .sort((a, b) => a.strength[0] - b.strength[0] || a.strength[1] - b.strength[1])
    .map(({ slotId }) => slotId);
}

// The places the Wheel has items for: every open one the class's gear fills.
/**
 * @param {string} classId
 * @param {number} classLevel
 * @param {Content} content
 * @returns {string[]}
 */
const wheelPlaces = (classId, classLevel, content) =>
  content.slots.filter((/** @type {{ id: string, locked?: boolean }} */ slot) => !slot.locked && bestBases(slot.id, classId, classLevel, content).length > 0).map((/** @type {{ id: string }} */ slot) => slot.id);

// An item prize at the character's level, of `rarityId`, for the next of its
// places from the weakest (`used.places` counts them), of the best Ranga it
// may wear there. Made to measure, it is bound to the account from the
// start, and for good (`wheel`; the Komora Czasu does not take it,
// time-chamber.js): unbound, a great prize would sell on the Targowisko for
// more than it takes on average to win it.
/** @typedef {{ places: number, resources: Set<string> }} Used What the day's pool has already. */
/**
 * @param {string} tier
 * @param {Basis} basis
 * @param {string} rarityId
 * @param {Rng} rng
 * @param {Used} used
 * @param {Content} content
 * @returns {Prize}
 */
function itemPrize(tier, basis, rarityId, rng, used, content) {
  const classLevel = basis.classLevel ?? 1;
  const places = basis.places ?? wheelPlaces(basis.classId, classLevel, content);
  const base = rng.pick(bestBases(places[used.places % places.length], basis.classId, classLevel, content));
  used.places += 1;
  return { kind: 'item', tier, item: { ...generateItem({ baseId: base.id, level: basis.level, rarityId }, rng, content), bound: true, wheel: true } };
}

// A material prize: `count` pieces of the universal material at `rarityId`
// when the lands have an ordinary creature of a species no rarer than that,
// null when they have none. Up to #295 it was one of the lands' materials,
// one not in the pool yet while there was one; the creature is still drawn,
// so the rest of the day's pool is drawn as before.
/**
 * @param {string} tier
 * @param {Basis} basis
 * @param {string} rarityId
 * @param {number} count
 * @param {Rng} rng
 * @param {Content} content
 * @returns {Prize | null}
 */
function materialPrize(tier, basis, rarityId, count, rng, content) {
  const at = rarityIndex(rarityId, content);
  const fitting = knownLandMaterials(basis, content).filter((material) => rarityIndex(material.rarity, content) <= at);
  if (fitting.length === 0) return null;
  const material = rng.pick(fitting);
  return { kind: 'material', tier, key: stackKey(material.id, rarityId), count };
}

// A resource prize: resourcePerLevel pieces a level of the character of one
// of the camp's resources not in the pool yet; null when each of them is.
/**
 * @param {string} tier
 * @param {Basis} basis
 * @param {Rng} rng
 * @param {Used} used
 * @param {Content} content
 * @returns {Prize | null}
 */
function resourcePrize(tier, basis, rng, used, content) {
  /** @type {{ id: string }[]} */
  const fresh = content.resources.filter((/** @type {{ id: string }} */ resource) => !used.resources.has(resource.id));
  if (fresh.length === 0) return null;
  const resource = rng.pick(fresh);
  used.resources.add(resource.id);
  return { kind: 'resource', tier, key: resource.id, count: Math.max(1, Math.round(tuning(content).wheel.resourcePerLevel * basis.level)) };
}

// One prize of a tier as up to `goods.from`: a weak one: camp resources, the
// common material (when the lands the character knows have its creatures) or
// a common item, by weakKinds (with each resource in the pool, materials or
// an item instead); a fair one: a rare or unique item, or a piece or two of
// such materials; a good one: an epic item; a great one: a legendary item,
// at mythicChance a mythic one.
/**
 * @param {string} tier
 * @param {Basis} basis
 * @param {Rng} rng
 * @param {Used} used
 * @param {Content} content
 * @returns {Prize}
 */
function drawPrize(tier, basis, rng, used, content) {
  const wheel = tuning(content).wheel;
  /** @param {[number, number]} range */
  const between = ([least, most]) => rng.int(least, most);
  if (tier === 'great') return itemPrize(tier, basis, rng.chance(wheel.mythicChance) ? wheel.mythicRarity : wheel.greatRarity, rng, used, content);
  if (tier === 'good') return itemPrize(tier, basis, wheel.goodRarity, rng, used, content);
  if (tier === 'fair') {
    const rarityId = rng.pick(wheel.fairRarities);
    const material = rng.chance(0.5) ? materialPrize(tier, basis, rarityId, between(wheel.fairMaterials), rng, content) : null;
    return material ?? itemPrize(tier, basis, rarityId, rng, used, content);
  }
  const common = content.rarities[0].id;
  /** @type {Record<string, () => Prize | null>} */
  const draws = {
    item: () => itemPrize(tier, basis, common, rng, used, content),
    material: () => materialPrize(tier, basis, common, between(wheel.weakMaterials), rng, content),
    resource: () => resourcePrize(tier, basis, rng, used, content),
  };
  const kind = rng.weighted(Object.entries(/** @type {Record<string, number>} */ (wheel.weakKinds)).map(([id, weight]) => ({ id, weight }))).id;
  return draws[kind]() ?? draws.material() ?? /** @type {Prize} */ (draws.item());
}

// From `goods.from` on, the fair and the weak prizes of the goods: Punkty
// Czasu and Odłamki Rdzenia, which nobody can sell, and in the weak places
// left potions and dishes by turns, each once, among the dearest the
// character may use whose price at an NPC is at most `food.ofStake` of the
// day's lowest stake: none worth so much that a cheap spin would pay for
// itself (`food.never`: nor what the players pay much more for on the
// Targowisko). The Odłamki are for an open Rdzeń: a character whose own is
// still shut has the prize of before in their place.
/**
 * @param {'fair' | 'weak'} tier
 * @param {number} count
 * @param {Basis} basis
 * @param {Rng} rng
 * @param {Used} used
 * @param {Content} content
 * @returns {Prize[]}
 */
function goodsPrizes(tier, count, basis, rng, used, content) {
  const { goods } = tuning(content).wheel;
  /** @type {Prize[]} */
  const sure = goods[tier].map((/** @type {{ kind: 'time' | 'shards', count: number }} */ one) =>
    one.kind === 'shards' && !basis.core ? drawPrize(tier, basis, rng, used, content) : { kind: one.kind, tier, key: one.kind, count: one.count },
  );
  const { ofStake, potions, dishes, never } = goods.food;
  const most = ofStake * wheelStakes(basis.level, basis.sellBonus, content)[0];
  /** @param {any[]} list @param {(one: any) => number} priceOf @param {number} many */
  const dearest = (list, priceOf, many) =>
    list
      .filter((one) => one.level <= basis.level && !never.includes(one.id) && priceOf(one) <= most)
      .sort((a, b) => priceOf(b) - priceOf(a))
      .slice(0, many);
  const left = {
    potion: dearest(content.potions, (potion) => potionPrice(potion, content), potions),
    dish: dearest(content.dishes, (dish) => content.pantryById[dish.id].price, dishes),
  };
  const food = Array.from({ length: Math.max(0, count - sure.length) }, (_, index) => {
    const kind = /** @type {'potion' | 'dish'} */ (index % 2 === 0 ? 'potion' : 'dish');
    const one = rng.pick(left[kind]);
    left[kind] = left[kind].filter((other) => other !== one);
    return { kind, tier, key: one.id, count: 1 };
  });
  return [...sure, ...food];
}

// The tier of what only horseshoes take (`shoes.material`): the Wheel never
// stops on it.
export const SHOES_TIER = 'shoes';

// The character's pool of the day (the author: "pula niezależna od stawki i
// dominuje gówno (powiedzmy 10 z 15 przedmiotów - nawet zasoby), ze 3 okey
// przedmioty, 1 spoko i 1 super"), the same at every stake, drawn from the
// character's seed and the day: each tier's `count` prizes, the best first,
// with the materials of its level (`materials`, a piece each) after the good
// item, from the rarest, and what only horseshoes take at the end.
// `basis` is the character as the day's Wheel keeps it (wheelDay).
/**
 * @param {Basis} basis
 * @param {string | number} seed
 * @param {string} day
 * @param {Content} content
 * @returns {Prize[]}
 */
export function wheelPrizes(basis, seed, day, content) {
  const rng = createRng(`${seed}:wheel:${day}`);
  const { goods, materials, shoes } = tuning(content).wheel;
  /** @type {Used} */
  const used = { places: 0, resources: new Set() };
  /** @param {string} tier @param {string} rarityId @returns {Prize} */
  const piece = (tier, rarityId) => ({ kind: 'material', tier, key: stackKey(content.materials[0].id, rarityId), count: 1 });
  const prizes = [...tiersOf(content)].reverse().flatMap((tier) => {
    if (basis.level >= goods.from && (tier.id === 'fair' || tier.id === 'weak')) return goodsPrizes(tier.id, tier.count, basis, rng, used, content);
    const drawn = Array.from({ length: tier.count }, () => drawPrize(tier.id, basis, rng, used, content));
    if (tier.id !== 'good') return drawn;
    return [
      ...drawn,
      ...materials.filter((/** @type {{ from: number }} */ one) => basis.level >= one.from).flatMap((/** @type {{ rarity: string, prizes: number }} */ one) => Array.from({ length: one.prizes }, () => piece(tier.id, one.rarity))),
    ];
  });
  return basis.level >= shoes.material.from ? [...prizes, piece(SHOES_TIER, shoes.material.rarity)] : prizes;
}

// The character's Wheel of the day: the day, the basis its pool is drawn
// from (the character at its first look that day: { level, classId,
// classLevel, sellBonus, tanneryPremium, places, core }) and the places won
// in the pool. Kept in the Osada for the day, so the stakes and the prizes
// stay what they were when the character levels up or puts another item on;
// a new day starts from `basis`, the character now. A Wheel kept without
// its places (up to 0.8.129, on the day of the change) has its pool drawn
// anew, whole again: what was won of the old one is the character's. A
// Wheel kept for a later day than `now`'s (a request begun before midnight,
// done after another one of the new day) stays, so the day never goes back
// (the code review, 0.2.71). The day's free spin, once used, stays used until
// midnight (`free`; a player via the author, 12.11.2026: "w kole fortuny też
// można by dodać jedno zakręcenie darmowe na dzień"). The horseshoes stay
// the character's from day to day (`shoes`, kept while there are any).
/**
 * @param {{ day?: unknown, basis?: Basis, won?: unknown, free?: unknown, shoes?: unknown } | null | undefined} stored
 * @param {Basis} basis
 * @param {number} now
 * @param {Content} content
 * @returns {Wheel}
 */
export function wheelDay(stored, basis, now, content) {
  const day = casinoDay(now, content).key;
  const count = Number.isSafeInteger(stored?.shoes) ? /** @type {number} */ (stored?.shoes) : 0;
  const shoes = count > 0 ? { shoes: count } : {};
  if (!stored?.basis || typeof stored.day !== 'string' || stored.day < day) return { day, basis, won: [], ...shoes };
  const used = stored.free === true ? { free: /** @type {true} */ (true) } : {};
  if (!stored.basis.places) return { day: stored.day, basis, won: [], ...used, ...shoes };
  return { day: stored.day, basis: stored.basis, won: Array.isArray(stored.won) ? stored.won : [], ...used, ...shoes };
}

// The stakes of the character's Wheel of the day.
/**
 * @param {Wheel} wheel
 * @param {Content} content
 * @returns {number[]}
 */
export const dayStakes = (wheel, content) => wheelStakes(wheel.basis.level, wheel.basis.sellBonus, content);

// The character's pool of the day: its prizes and the places won
// ({ prizes, won }). `seed` is the character's own.
/**
 * @param {Wheel} wheel
 * @param {string | number} seed
 * @param {Content} content
 * @returns {Pool}
 */
export const wheelPool = (wheel, seed, content) => ({ prizes: wheelPrizes(wheel.basis, seed, wheel.day, content), won: wheel.won });

// The Wheel of the day with a prize of the pool won.
/**
 * @param {Wheel} wheel
 * @param {number} place
 * @returns {Wheel}
 */
export const wheelWon = (wheel, place) => ({ ...wheel, won: [...wheel.won, place] });

// The prizes a spin may still win, by their place in the pool.
/**
 * @param {Pool} pool
 * @returns {number[]}
 */
export const prizesLeft = (pool) => pool.prizes.map((_, index) => index).filter((index) => !pool.won.includes(index) && pool.prizes[index].tier !== SHOES_TIER);

// The Wheel after a spin (`spin` is spinWheel's): its prize won, the day's
// free spin used, and a horseshoe for a free one that gave nothing. A paid
// one never gives one, or the lowest stake would buy a great prize with
// them for a fraction of what it takes to win it.
/**
 * @param {Wheel} wheel
 * @param {{ win: boolean, prize: number | null }} spin
 * @param {boolean} free
 * @returns {Wheel}
 */
export function wheelSpun(wheel, { win, prize }, free) {
  const spun = win ? wheelWon(wheel, /** @type {number} */ (prize)) : wheel;
  return free ? { ...spun, free: true, ...(!win && { shoes: (wheel.shoes ?? 0) + 1 }) } : spun;
}

// How many horseshoes one prize takes.
/**
 * @param {Content} content
 * @returns {number}
 */
export const shoesNeeded = (content) => tuning(content).wheel.shoes.need;

// Whether horseshoes buy a prize: any of the pool but a mythic item, or
// everyone would keep them for a day that has one.
/**
 * @param {Prize} prize
 * @param {Content} content
 * @returns {boolean}
 */
export const forShoes = (prize, content) => prize.kind !== 'item' || prize.item.rarity !== tuning(content).wheel.mythicRarity;

// Why the character cannot take the prize at `place` of the pool for its
// horseshoes, or null.
/**
 * @param {unknown} place
 * @param {{ shoes: number, pool: Pool, bagFree: number }} state
 * @param {Content} content
 * @returns {{ code: string, message: string } | null}
 */
export function shoesBlock(place, { shoes, pool, bagFree }, content) {
  const need = shoesNeeded(content);
  const prize = Number.isInteger(place) ? pool.prizes[/** @type {number} */ (place)] : undefined;
  if (!prize) return { code: 'invalid_prize', message: 'Nie ma takiej nagrody w dzisiejszej puli.' };
  if (pool.won.includes(/** @type {number} */ (place))) return { code: 'prize_gone', message: 'Tej nagrody nie ma już w dzisiejszej puli.' };
  if (!forShoes(prize, content)) return { code: 'mythic_item', message: 'Mitycznego przedmiotu nie weźmiesz za podkowy. Trzeba go wygrać.' };
  if (shoes < need) return { code: 'not_enough_shoes', message: `Masz za mało podków. Za jedną nagrodę oddajesz ${need}.` };
  if (prize.kind === 'item' && bagFree < 1) return { code: 'bag_full', message: 'Plecak jest pełny. Zrób miejsce na przedmiot.' };
  return null;
}

// The Wheel with the prize at `place` taken for horseshoes; those over what
// it takes stay.
/**
 * @param {Wheel} wheel
 * @param {number} place
 * @param {Content} content
 * @returns {Wheel}
 */
export function wheelTaken(wheel, place, content) {
  const { shoes = 0, ...rest } = wheelWon(wheel, place);
  const left = shoes - shoesNeeded(content);
  return left > 0 ? { ...rest, shoes: left } : rest;
}

// Why the Wheel cannot spin at `stake` now, or null: one of the character's
// stakes (wheelStakes), a prize left, the gold for it, and a free place in
// the bag while an item waits in the pool. The day's free spin (`free`) is at
// the lowest stake's chances and costs nothing, once a day (`used`).
/**
 * @param {unknown} stake
 * @param {{ gold: number, left: number, itemLeft: boolean, bagFree: number, stakes: number[], free?: boolean, used?: boolean }} state
 * @param {Content} content
 * @returns {{ code: string, message: string } | null}
 */
export function spinBlock(stake, { gold, left, itemLeft, bagFree, stakes, free = false, used = false }, content) {
  if (free && used) return { code: 'free_used', message: 'Darmowe zakręcenie na dziś już wykorzystane. Następne po północy.' };
  if (free && stake !== stakes[0]) return { code: 'invalid_stake', message: 'Darmowe zakręcenie jest przy najniższej stawce.' };
  if (!Number.isInteger(stake) || !stakes.includes(/** @type {number} */ (stake))) return { code: 'invalid_stake', message: `Postaw od ${stakes[0]} do ${stakes.at(-1)} zł, setkami.` };
  if (left === 0) return { code: 'empty', message: 'Koło rozdało już całą dzisiejszą pulę. Nowa przyjdzie po północy.' };
  if (!free && gold < /** @type {number} */ (stake)) return { code: 'not_enough_gold', message: 'Brakuje złota na taką stawkę.' };
  if (itemLeft && bagFree < 1) return { code: 'bag_full', message: 'Plecak jest pełny, a w puli czeka przedmiot. Zrób w plecaku miejsce.' };
  return null;
}

// A spin from its own `seed` (the server's, unknown before it) at the
// stake's chances (wheelOdds): nothing at `none`, or else a tier; a tier
// whose prizes are all won gives nothing either, otherwise one of its prizes
// left, each as likely.
/**
 * @param {Pool} pool
 * @param {Odds} odds
 * @param {string | number} seed
 * @returns {{ win: boolean, tier: string | null, prize: number | null }}
 */
export function spinWheel(pool, odds, seed) {
  const rng = createRng(seed);
  let roll = rng.next() - odds.none;
  if (roll < 0) return { win: false, tier: null, prize: null };
  const tier = odds.tiers.find((one) => (roll -= one.chance) < 0) ?? odds.tiers[odds.tiers.length - 1];
  const left = prizesLeft(pool).filter((index) => pool.prizes[index].tier === tier.id);
  return left.length > 0 ? { win: true, tier: tier.id, prize: left[rng.int(0, left.length - 1)] } : { win: false, tier: tier.id, prize: null };
}

// What a spin at the stake's chances gives back on average, at the worth of
// the prizes left (`worthOf`), less the stake: below 0, so the Wheel gives
// back less than it takes.
/**
 * @param {number} stake
 * @param {Pool} pool
 * @param {Odds} odds
 * @param {(prize: Prize) => number} worthOf
 * @returns {number}
 */
export function spinExpectation(stake, pool, odds, worthOf) {
  const left = prizesLeft(pool);
  const back = odds.tiers.reduce((sum, tier) => {
    const worths = left.filter((index) => pool.prizes[index].tier === tier.id).map((index) => worthOf(pool.prizes[index]));
    return worths.length > 0 ? sum + (tier.chance * worths.reduce((total, worth) => total + worth, 0)) / worths.length : sum;
  }, 0);
  return back - stake;
}
