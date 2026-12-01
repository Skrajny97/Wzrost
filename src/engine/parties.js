// @ts-check
// The class levels of a Drużyna (src/server/parties.js). Since 1.12.2026
// every member sets out alone, with copies of the others (the author:
// „ludzie sie zbierają w drużyny i każdy może wyruszać samemu tak
// naprawdę, klonując w gruncie rzeczy resztę postaci z drużyny”), and two
// characters fit when their class levels differ by at most
// parties.classSpread, or by parties.highClassSpread.spread when the lower
// of the two is above parties.highClassSpread.above (the author: „do 100
// poziomu maksymalne widełki to +-30 lvli, a powyżej 100ego +-50 lvli”).
// Joining checks it against every member, and a departure against the one
// who sets out: a copy of a member out of range stays home, and the member
// stays in the party. Before, the class levels differed by at most 10 and
// one whose level grew out of it left the party.
//
// And the shared report of a Drużyna's trip from before 1.12.2026 (24.11.2026;
// the author: „niech lider odbiera raport za wszystkich, niech wszyscy mają
// wspólny”): each member's part, what it got (partyPartView), the same list
// in every member's report (src/server/hunts.js, claimTrip), for the trips
// under way as the new parties came.

import { materialView } from './crafting.js';
import { bagOverflow, itemView } from './items.js';

/** @typedef {Record<string, any>} Content */
/**
 * @typedef {{ id: number, name: string, result: string, forfeit?: boolean, xp: number, classXp?: number, penalty: number, gold: number, timePoints: number,
 *   levelBefore: number, levelAfter: number, classLevelBefore: number, classLevelAfter: number, items: Record<string, any>[], worn?: number[], sold?: number[],
 *   lost?: number[], materials?: Record<string, number>, resources?: Record<string, number>, potionsUsed?: Record<string, number>, cards?: string[], packs?: number }} PartyPart
 *   One member's part of a trip as its claim computes it, in no language yet:
 *   its result, XP, gold, Time Points and levels, the items found (`worn`:
 *   the indices of those worn at once into an empty slot, `sold`: bought by
 *   the scrapper, `lost`: those the full bag had no place for), the
 *   materials by stack, the camp's resources, the potions drunk, by id, and
 *   Talia Systemu's cards the creatures left (their creatures' ids) and
 *   packs of cards.
 */

// The finds a member of a Drużyna's trip loses to a full bag (the author,
// 24.11.2026: „w plecaku zostaja rzeczy do maksymalnego napełnienia a
// pozniej przepadają dopóki ktos nie posprząta”): with `room` places left
// in its bag, the finds beyond them, the weakest of them first by the
// scrapper's order (bagOverflow: upgraded ones last, then by rarity, use
// and strength), so the best of them go into the bag. Never an item
// already in the bag: only the finds are weighed. The indices of `found`
// lost; none while they fit.
/**
 * @param {Record<string, any>[]} found
 * @param {number} room
 * @param {string} classId The character's gear (gearKey).
 * @param {Content} content
 * @returns {number[]}
 */
export const partyBagLost = (found, room, classId, content) => bagOverflow(found, Math.max(0, room), classId, content);

// One member's part of a Drużyna's shared report in the words of `content`'s
// language: so each member reads every part in its own language.
/**
 * @param {PartyPart} part
 * @param {Content} content
 */
export function partyPartView(part, content) {
  const worn = new Set(part.worn ?? []);
  const sold = new Set(part.sold ?? []);
  const lost = new Set(part.lost ?? []);
  return {
    id: part.id,
    name: part.name,
    result: part.result,
    ...(part.forfeit && { forfeit: true }),
    xp: part.xp,
    classXp: part.classXp ?? part.xp,
    penalty: part.penalty,
    gold: part.gold,
    timePoints: part.timePoints,
    levelBefore: part.levelBefore,
    levelAfter: part.levelAfter,
    classLevelBefore: part.classLevelBefore,
    classLevelAfter: part.classLevelAfter,
    items: part.items.map((item, index) => ({
      ...itemView(item, content),
      ...(worn.has(index) && { worn: true }),
      ...(sold.has(index) && { sold: true }),
      ...(lost.has(index) && { lost: true }),
    })),
    materials: Object.entries(part.materials ?? {}).map(([key, count]) => materialView(key, count, content)),
    resources: part.resources ?? {},
    potions: Object.entries(part.potionsUsed ?? {})
      .filter(([id, count]) => content.potionsById[id] && count > 0)
      .map(([id, count]) => ({ name: content.potionsById[id].name, count })),
    // A card is its creature's name (cards.js: cardView), a pack its own.
    cards: [
      ...(part.cards ?? []).filter((id) => content.monstersById[id]).map((id) => content.monstersById[id].name),
      ...Array.from({ length: part.packs ?? 0 }, () => content.cards?.texts?.packName).filter(Boolean),
    ],
  };
}

// The share of its fights' XP the one who set out gets on a Drużyna's trip
// of `players` players, itself counted: each copy of another member beside
// it takes parties.xpCost, as a player beside it in the Wieża Drużyn does
// (1284 A, 1.12.2026): with 0.045 a trio 0.91, a duo 0.955; since the
// author's „usuń z gry karę doświadczenia za grę w przymierzu” (1.12.2026)
// parties.xpCost is 0, so all of it. The character's class gets the same XP. Before, from 1274 A (26.11.2026), each other player took
// parties.tripXpCost 0.18, as the party skipped its trip's time together.
/**
 * @param {number} players
 * @param {Content} content
 * @returns {number}
 */
export const partyTripXpShare = (players, content) => 1 - (players - 1) * content.balance.parties.xpCost;

// The most two class levels of a Drużyna may differ by, by the lower of
// them (`lower`): parties.classSpread, or above highClassSpread.above its
// spread.
/** @param {number} lower @param {Content} content @returns {number} */
export function partySpread(lower, content) {
  const { classSpread, highClassSpread } = content.balance.parties;
  return highClassSpread && lower > highClassSpread.above ? highClassSpread.spread : classSpread;
}

// Whether characters of class levels `a` and `b` fit in one Drużyna.
/** @param {number} a @param {number} b @param {Content} content */
export const partyFits = (a, b, content) => Math.abs(a - b) <= partySpread(Math.min(a, b), content);

// Why a character of class level `other` does not fit with one of `own`:
// null when it does, else how far apart they are (`gap`) and the most they
// may be (`most`), for the Drużyna's line of a copy that stays home.
/** @param {number} own @param {number} other @param {Content} content */
export function partyGap(own, other, content) {
  if (partyFits(own, other, content)) return null;
  return { gap: Math.abs(own - other), most: partySpread(Math.min(own, other), content) };
}

// The class levels that fit with `level`: from the lowest (the spread of a
// lower one is its own: below highClassSpread.above the smaller) to the
// highest.
/** @param {number} level @param {Content} content @returns {{ from: number, to: number }} */
function fitting(level, content) {
  const { classSpread, highClassSpread } = content.balance.parties;
  let from = level;
  const low = Math.max(1, level - classSpread);
  if (!highClassSpread || low <= highClassSpread.above) from = Math.min(from, low);
  if (highClassSpread) {
    const high = Math.max(highClassSpread.above + 1, level - highClassSpread.spread);
    if (high <= level) from = Math.min(from, high);
  }
  return { from, to: level + partySpread(level, content) };
}

// The class levels a character joining members of `levels` may have: those
// that fit with every one of them, from `from` to `to` (none when `from` is
// above `to`: members far apart leave no place between them).
/** @param {number[]} levels @param {Content} content */
export function partyRange(levels, content) {
  const each = levels.map((level) => fitting(level, content));
  return { from: Math.max(...each.map((one) => one.from)), to: Math.min(...each.map((one) => one.to)) };
}
