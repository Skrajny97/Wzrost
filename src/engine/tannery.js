// @ts-check
// The Garbarnia in the Osada (the author's 325 A: "Niech sprzedaje i
// skupuje skóry (drożej) na podobieństwo Jagny / To troche ułatwi dodatkowo
// sprawę tym, którym braknie pare materiałów do Zleceń w Osadzie", and then
// "Niech Garbarnia zajmuje się nie tylko skórami ale wszystkimi materiałami
// włącznie z łuskami żmii i podobnymi"): the tanner buys materials, at any
// rarity, for more than the scrapper, and sells them, rarer ones and
// cheaper with a better relation (tanneryGoods, #262), dearer with the
// character's level and less so with the relation (tanneryPrice, #261);
// at Przyjaciel, the highest standing, also the legendary one, a few
// pieces a day (tanneryLegendary, #289; from Zaufany up to 0.7.35). He
// also re-stitches pieces one rarity up, as often as the gold pays for
// it (stitchOffer). Since #295 (the author,
// 12.12.2026: „Zróbmy po prostu materiał pospolity, rzadki, unikalny itd.
// Będzie wymagac to przerobienia wielu rzeczy, wiem, w tym Wszebora i
// Garbarnię”) there is one material, the universal one, so he sells it in
// each rarity, with no kinds drawn for the day; before, he sold three kinds
// of the creatures' materials of each rarity a day and left the elites'
// and champions' trophies alone.

import { gradeSteps, knownStack, parseStack, stackKey } from './crafting.js';
import { buyCeiling } from './market.js';
import { exploringHourGold } from './pvp-arena.js';
import { questPeriod } from './quests.js';
import { relationDiscount, standingOf } from './settlement.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */

/** @param {Content} content */
const tuning = (content) => content.settlement.tannery;

// Whether a stack of materials ("material:rare") is one the tanner trades
// in: since #295 any, at any rarity.
/**
 * @param {string} key
 * @param {Content} content
 * @returns {boolean}
 */
export function tannerTakes(key, content) {
  return knownStack(key, content);
}

// What the tanner pays over the scrapper's price with the camp's Skup złomu,
// by the standing of the relation with him (as Jagna, 121 A).
/**
 * @param {number} points
 * @param {Content} content
 * @returns {number}
 */
export function tanneryPremium(points, content) {
  const { premium } = tuning(content);
  return premium[Math.min(standingOf(points, content).index, premium.length - 1)];
}

// The material he sells (#295: the universal one) in a rarity.
/**
 * @param {string} rarityId
 * @param {Content} content
 * @returns {string}
 */
const sold = (rarityId, content) => stackKey(content.materials[0].id, rarityId);

/**
 * @param {string} id
 * @param {Content} content
 */
const rarityRank = (id, content) => content.rarities.findIndex((/** @type {{ id: string }} */ rarity) => rarity.id === id);

// The rarest of his materials he sells at `points` of the relation with
// him (sell.topRarity, #262), as the smith raises items the rarer, the
// better the relation (forge.topRarity).
/**
 * @param {number} points
 * @param {Content} content
 * @returns {string}
 */
export function tanneryTopRarity(points, content) {
  const { topRarity } = tuning(content).sell;
  return topRarity[Math.min(standingOf(points, content).index, topRarity.length - 1)];
}

// The materials the tanner sells at `points` of the relation with him
// (#262, as categories by rarity, the author, 11.12.2026: „trzeba zrobić
// kategorie u niego wedle rzadkości materiałów”): since #295 the universal
// material in each rarity up to the standing's top (tanneryTopRarity), the
// commonest first. `next` names the nearest standing that sells a rarer
// rarity, with it.
/**
 * @param {number} points
 * @param {Content} content
 * @returns {{ goods: string[], next: { standing: string, rarity: string } | null }}
 */
export function tanneryGoods(points, content) {
  const top = rarityRank(tanneryTopRarity(points, content), content);
  const goods = content.rarities.slice(0, top + 1).map((/** @type {{ id: string }} */ rarity) => sold(rarity.id, content));
  const { standings } = content.settlement;
  const later = standings.slice(standingOf(points, content).index + 1);
  const rarer = later.find((/** @type {{ points: number }} */ standing) => rarityRank(tanneryTopRarity(standing.points, content), content) > top);
  return { goods, next: rarer ? { standing: rarer.name, rarity: tanneryTopRarity(rarer.points, content) } : null };
}

// The standing of the relation with the tanner from which he sells the
// universal material in `rarityId` (#295, for the Encyklopedia): the first
// whose top rarity reaches it (tanneryTopRarity), or for
// sell.legendary.rarity the first that sells its pieces; null when he never
// sells it.
/**
 * @param {string} rarityId
 * @param {Content} content
 * @returns {string | null}
 */
export function tannerySellsFrom(rarityId, content) {
  const { sell } = tuning(content);
  const rank = rarityRank(rarityId, content);
  const standing = content.settlement.standings.find((/** @type {{ points: number }} */ one) =>
    rarityId === sell.legendary?.rarity ? tanneryLegendaryPieces(one.points, content) > 0 : rarityRank(tanneryTopRarity(one.points, content), content) >= rank,
  );
  return standing ? standing.name : null;
}

// How many pieces of legendary materials he sells a character a day at
// `points` of the relation with him (#289, sell.legendary.pieces by
// standing): none below Zaufany.
/**
 * @param {number} points
 * @param {Content} content
 * @returns {number}
 */
export function tanneryLegendaryPieces(points, content) {
  const pieces = tuning(content).sell.legendary?.pieces ?? [0];
  return pieces[Math.min(standingOf(points, content).index, pieces.length - 1)];
}

// The legendary material he sells at `points` of the relation with him
// (#289, the author, 12.12.2026: „Niech zaufany Wszebor sprzedaje
// legendarne materiały, ale z ograniczeniem 5 sztuk dziennie”): from the
// standing that sells any (tanneryLegendaryPieces above 0), the material
// of sell.legendary.rarity (#295; before it, three kinds of the creatures'
// materials drawn for the day). `pieces`: how many a character buys a day
// (tanneryLegendaryOffer). Below that standing no goods, and `from` names
// the nearest standing that sells them, with its pieces.
/**
 * @param {number} points
 * @param {Content} content
 * @returns {{ goods: string[], pieces: number, from: { standing: string, pieces: number } | null }}
 */
export function tanneryLegendary(points, content) {
  const { sell } = tuning(content);
  const pieces = tanneryLegendaryPieces(points, content);
  if (pieces <= 0) {
    const later = content.settlement.standings
      .slice(standingOf(points, content).index + 1)
      .find((/** @type {{ points: number }} */ standing) => tanneryLegendaryPieces(standing.points, content) > 0);
    return { goods: [], pieces: 0, from: later ? { standing: later.name, pieces: tanneryLegendaryPieces(later.points, content) } : null };
  }
  return { goods: [sold(sell.legendary.rarity, content)], pieces, from: null };
}

// How many pieces of his legendary material a character buys on the day of
// `now` at `points` of the relation with him, as the Pustelnik's Punkty
// Czasu (timePointsOffer): `bought` is what the Osada keeps of the buys
// ({ day, count }: the day of the last one and how many fell on it); the
// answer has the day's pieces, what is left of them today and the record
// after `count` more. A record of a day later than `now`'s leaves nothing
// to buy, so the record never goes back a day.
/**
 * @param {{ day?: string, count?: number } | null | undefined} bought
 * @param {number} points
 * @param {number} now
 * @param {Content} content
 * @returns {{ pieces: number, left: number, after: (count: number) => { day: string, count: number } }}
 */
export function tanneryLegendaryOffer(bought, points, now, content) {
  const pieces = tanneryLegendaryPieces(points, content);
  const day = /** @type {{ key: string }} */ (questPeriod('daily', now, content)).key;
  const ahead = typeof bought?.day === 'string' && bought.day > day;
  const today = ahead ? pieces : bought?.day === day ? (bought.count ?? 0) : 0;
  return { pieces, left: Math.max(0, pieces - today), after: (count) => ({ day, count: today + count }) };
}

// The rarest material he sells at `points` of the relation with him: the
// universal material of the standing's top rarity (tanneryTopRarity). The
// Bractwo Łowców's gift for the standing (brotherhood-rewards.js).
/**
 * @param {number} points
 * @param {Content} content
 * @returns {string}
 */
export function tanneryRarest(points, content) {
  return sold(tanneryTopRarity(points, content), content);
}

// The share of the rise with the character's level that his prices take at
// `points` of the relation with him (sell.levelGrowth): all of it for a
// stranger, less the better he knows the character.
/**
 * @param {number} points
 * @param {Content} content
 * @returns {number}
 */
export function tanneryLevelGrowth(points, content) {
  const { levelGrowth } = tuning(content).sell;
  return levelGrowth[Math.min(standingOf(points, content).index, levelGrowth.length - 1)];
}

// What a piece of `key` costs at the tanner's for a character of `level`
// (#261, the author, 11.12.2026: „Niech materiały do kupienia u Wszebora
// beda tez coraz drozsze wraz z levelem a relacja z nim niech wyhamowuje ten
// wzrost”): `margin` above the most anyone pays for it, less the standing's
// discount (287 A), as Jagna's herbs; and where `minutesPerSell` minutes of
// exploring at the character's level for each step of its rarity's `sell`
// come to more, the price rises by the standing's share of the difference
// (tanneryLevelGrowth). So it never falls below the price before #261, it
// rises with the level from about the 30th, and a better standing never
// pays more: its discount and its share are both smaller.
/**
 * @param {string} key a stack he sells, such as "material:rare"
 * @param {number} points
 * @param {number} level the character's level
 * @param {Content} content
 * @returns {number}
 */
export function tanneryPrice(key, points, level, content) {
  const { margin, minutesPerSell } = tuning(content).sell;
  const base = buyCeiling({ kind: 'material', key }, content) * margin * (1 - relationDiscount(points, content));
  const byLevel = (minutesPerSell / 60) * content.raritiesById[parseStack(key).rarityId].sell * exploringHourGold(level, content);
  return Math.ceil(base + Math.max(0, byLevel - base) * tanneryLevelGrowth(points, content));
}

// His goods (tanneryGoods) with the price of a piece for a character of
// `level` (tanneryPrice), the standing that sells a rarer rarity, and his
// legendary material (tanneryLegendary, #289), priced alike.
/**
 * @param {number} points
 * @param {number} level the character's level
 * @param {Content} content
 * @returns {{ goods: { key: string, price: number }[], next: { standing: string, rarity: string } | null, legendary: { goods: { key: string, price: number }[], pieces: number, from: { standing: string, pieces: number } | null } }}
 */
export function tanneryStock(points, level, content) {
  const { goods, next } = tanneryGoods(points, content);
  const legendary = tanneryLegendary(points, content);
  const priced = (/** @type {string} */ key) => ({ key, price: tanneryPrice(key, points, level, content) });
  return { goods: goods.map(priced), next, legendary: { ...legendary, goods: legendary.goods.map(priced) } };
}

// Wszebor's Przeszywanie materiału (#258, as materials since #259; the
// author, 11.12.2026: „Niech Wszebor w Garbarni dostanie opcję Przeszywania
// materiału - coś jak Żelisław przekuwania na wyższą rzadkość, z tym, że
// Wszebor bez ograniczeń, nie jednorazowo, ale za to drogo pod względem
// złota, szczególnie kolejne przeszycia”, and then: „Wszebor miał
// przeszywać tylko materiały”): pieces of a stack he trades in
// (tannerTakes) one rarity up, as often as the gold pays for it, up to the
// top rarity, with no limit of the relation, for gold alone. A piece costs
// `minutesPerSell` minutes of exploring at the character's level for each
// step of the new rarity's `sell` (so twice as much for each rarity up), and
// `growth` times as much again for each grade the stack already stands
// above its material's lowest rarity (gradeSteps; before #295, above its
// species' own). Since 1659 A (0.7.20) `growth`
// is 1, no surcharge for the grades: the author chose it after a player's
// complaint about the price, so a piece's next stitch costs twice the one
// before, by its rarity alone (it was 2, four times). Since 0.8.100 it takes
// 20 minutes and not 30 (the author, 28.12.2026: „powinno być około 1,5 razy
// tańsze”): a friend of his bought the rarer piece for as much. Never less than the
// most anyone in the game pays for a piece of the new stack (buyCeiling),
// so no stitch pays back in gold. `target` is the stack the pieces go to;
// `reason` "top": no rarity above.
/**
 * @param {string} key a stack he trades in, such as "material:rare"
 * @param {number} level the character's level
 * @param {Content} content
 * @returns {{ reason: 'top' } | { next: string, target: string, steps: number, gold: number }}
 */
export function stitchOffer(key, level, content) {
  const { materialId, rarityId } = parseStack(key);
  const next = content.rarities[content.rarities.findIndex((/** @type {{ id: string }} */ rarity) => rarity.id === rarityId) + 1];
  if (!next) return { reason: 'top' };
  const { minutesPerSell, growth } = tuning(content).stitch;
  const target = stackKey(materialId, next.id);
  const steps = gradeSteps(key, content);
  const gold = Math.round((minutesPerSell / 60) * next.sell * growth ** steps * exploringHourGold(level, content));
  return { next: next.id, target, steps, gold: Math.max(Math.ceil(buyCeiling({ kind: 'material', key: target }, content)), gold) };
}
