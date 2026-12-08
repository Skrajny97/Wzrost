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

/** @typedef {Record<string, any>} Content */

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
