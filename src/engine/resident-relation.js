// @ts-check
// The relation with a resident of the Osada as their card shows it. A player
// asked where to see when Szczęsny's card packs get cheaper, and the author
// (19.11.2026): "Stopień relacji jest widoczny, a konkretna punktacja nie...
// w sumie racja może dodam i ją albo jakiś pasek progressu". The card shows
// the points against the next standing's ("180 / 250") over a bar, and one
// line with the two best things of the nearest higher standing that changes
// anything with that resident ("Stały klient: pakiety kart 20% taniej"); at
// the top, that it is the highest. The window behind it has everything the
// standing gives now and everything that one adds.
//
// Four residents speak for a Bractwo (`resident` of the brotherhoods in
// data/settlement.json), and its perks go by the relation with them (the
// author, 25.12.2026: „wszystkie relacje będą opierały się na relacjach z
// mieszkańcami”), so they stand among the resident's own.
//
// The numbers come from the data of the residents' services, read through the
// functions that apply them in the game, so the words say what the standing
// really gives; the words are residentRelation in the same data.

import { starStanding } from './ascension.js';
import { forgeDiscount, forgeTopRarity } from './forge.js';
import { herbalistLevelGrowth, herbalistStock, merchantLevelGrowth, offerLimit } from './market.js';
import { brotherhoodPerk, herbalistPremium, reforgeChoices, relationDiscount, standingOf } from './settlement.js';
import { relationShare } from './stable.js';
import { tanneryLegendaryPieces, tanneryLevelGrowth, tanneryPremium, tanneryTopRarity } from './tannery.js';
import { foodPremium } from './tavern-food.js';
import { counted, decimalText } from './text.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/**
 * @typedef {object} RelationOptions
 * @property {boolean} [cards] Whether the game has Talia Systemu (the server's CARDS), so Szczęsny's packs; true by default.
 * @property {Record<string, number>} [reputation] Only where the Bractwa have standings of their own (the Bractwa module): the character's points with them. The Bractwo Łowców's adds to what Wszebor pays, and the rest of what they give is said on the Teren Bractw.
 */

// How many of a standing's perks the card's line says.
const BEST = 2;

// Each perk of a relation that may change with its standing: its value at
// `points` of the relation with `residentId`, or nothing where the resident
// has no such perk. A value is a number, a rarity's id or a yes and no, so
// two standings compare by it; perkWords says it.
/**
 * @param {string} residentId
 * @param {Content} content
 * @param {RelationOptions} options
 * @returns {Record<string, (points: number) => number | boolean | string>}
 */
function perksOf(residentId, content, { cards = true, reputation }) {
  const { settlement } = content;
  const { standings } = settlement;
  // The Bractwo the resident speaks for, and the points its perks go by.
  const guild = settlement.brotherhoods.find((/** @type {{ resident?: string }} */ one) => one.resident === residentId);
  const guildPoints = (/** @type {number} */ points) => reputation ?? (guild ? { [guild.id]: points } : {});
  const index = (/** @type {number} */ points) => standingOf(points, content).index;
  const from = (/** @type {string} */ id) => standings.findIndex((/** @type {{ id: string }} */ standing) => standing.id === id);
  /** @type {Record<string, (points: number) => number | boolean | string>} */
  const perks = {};
  // Szczęsny's pack of cards (cards.json pack.relationDiscount, 15.11.2026).
  const pack = cards ? content.cards?.pack : null;
  if (pack && content.cards?.host?.resident === residentId) {
    perks.packDiscount = (points) => pack.relationDiscount[Math.min(index(points), pack.relationDiscount.length - 1)];
  }
  // The Zaklinaczka: new affixes to choose from (reforge.choices), and her
  // stars from Zaufany (ascension.from, 1183 A).
  if (settlement.reforge?.resident === residentId) perks.choices = (points) => reforgeChoices(points, content);
  if (settlement.ascension?.resident === residentId) perks.ascension = (points) => starStanding(points, content).open;
  // The smith raises to rarer items with the relation (forge.topRarity).
  if (settlement.forge?.resident === residentId) perks.forge = (points) => forgeTopRarity(points, content);
  // Jagna and Wszebor pay more than the scrapper (premium; Wszebor with
  // the Bractwo Łowców's perk, as his trade adds it), sell more goods
  // (Jagna's sell.stock; Wszebor's rarer ones, sell.topRarity, #262).
  if (settlement.herbalist?.resident === residentId) {
    perks.premium = (points) => herbalistPremium(points, content);
    if (settlement.herbalist.sell) {
      // How many herbs she sells does not hang on the character's level.
      perks.herbs = (points) => herbalistStock(points, 1, content).herbs.length;
      // Her prices rise with the character's level the slower, the better
      // the relation (#428), as Wszebor's.
      perks.slower = (points) => 1 - herbalistLevelGrowth(points, content);
    }
  }
  if (settlement.tannery?.resident === residentId) {
    perks.premium = (points) => tanneryPremium(points, content) + brotherhoodPerk('tanneryPremium', guildPoints(points), content);
    if (settlement.tannery.sell) {
      perks.materials = (points) => tanneryTopRarity(points, content);
      // His legendary materials at Przyjaciel, so many pieces a day (#289).
      if (settlement.tannery.sell.legendary) perks.legendary = (points) => tanneryLegendaryPieces(points, content);
      // His prices rise with the character's level the slower, the better
      // the relation (#261).
      perks.slower = (points) => 1 - tanneryLevelGrowth(points, content);
    }
  }
  // Gościwit's material and herb prices rise with the character's level the
  // slower, the better the relation (1658, #428), as Wszebor's.
  if (settlement.market?.resident === residentId && settlement.market.merchant?.levelGrowth) {
    perks.slowerMaterials = (points) => 1 - merchantLevelGrowth(points, content);
  }
  // Those who sell take the relation's discount off (287 A): Gościwit on
  // the Targowisko, Jagna and Wszebor.
  const sellers = [settlement.market?.resident, settlement.herbalist?.sell && settlement.herbalist.resident, settlement.tannery?.sell && settlement.tannery.resident];
  if (sellers.includes(residentId)) perks.discount = (points) => relationDiscount(points, content);
  // Zbylut's werbunek: the price of a standing against the stranger's
  // (companions.priceByStanding).
  const prices = settlement.companions?.priceByStanding;
  if (prices && settlement.tavern?.resident === residentId) {
    perks.hire = (points) => 1 - (prices[standings[index(points)].id] ?? 1) / (prices[standings[0].id] ?? 1);
  }
  // What he pays more for food at the Karczma than out of the bag (tavern-food.js).
  if (settlement.tavern?.premium && settlement.tavern.resident === residentId) perks.foodPremium = (points) => foodPremium(points, content);
  // Mirosław's relation strengthens the mount (#394, stable.relationShorter):
  // the share it adds to the mount's at the standing.
  if (settlement.stable?.relationShorter && settlement.stable.resident === residentId) perks.mount = (points) => relationShare(points, content);
  // The potions given once at a standing (gifts.standing, 3043 A: Jagna's
  // own at Zaufany and at Przyjaciel), all up to it.
  const once = settlement.gifts?.standing?.[residentId];
  if (once) {
    perks.potions = (points) =>
      Object.entries(once).reduce((sum, [id, potions]) => sum + (index(points) >= from(id) ? Object.values(potions).reduce((many, count) => many + count, 0) : 0), 0);
  }
  // A friend's present of the week (gifts.from, 818.2), from those who
  // leave one.
  const weekly = settlement.gifts?.residents?.find((/** @type {{ resident: string }} */ one) => one.resident === residentId)?.weekly;
  if (weekly) perks.present = (points) => index(points) >= from(settlement.gifts.from);
  // What the Bractwo gives: the smith's prices in gold, the offers kept on the
  // Targowisko, the perks of brotherhoodPerks (the Garbarnia's is in
  // `premium`), and from their standings quality orders for materials and
  // special orders.
  if (guild && !reputation) {
    if (settlement.forge?.brotherhood === guild.id) perks.forgeDiscount = (points) => forgeDiscount(points, content);
    if (settlement.market?.brotherhood === guild.id) perks.offers = (points) => offerLimit(guildPoints(points), content);
    for (const [id, perk] of Object.entries(settlement.brotherhoodPerks ?? {})) {
      if (perk.brotherhood === guild.id && id !== 'tanneryPremium') perks[id] = (points) => brotherhoodPerk(id, guildPoints(points), content);
    }
    const { quality, special } = settlement.orders;
    if (guild.goods.includes('material')) perks.quality = (points) => index(points) >= from(quality.from);
    if (guild.goods.length > 0) perks.special = (points) => index(points) >= from(special.from);
  }
  return perks;
}

// The perks counted in pieces, not shares.
const COUNTS = new Set(['choices', 'herbs', 'legendary', 'offers', 'wandererItems', 'auctionHours', 'potionFights']);

// A perk as its line says it (residentRelation.perks): shares in percents
// (to a tenth, "2,5" in Polish, "2.5" in English), counts with their nouns,
// a rarity by its name, a yes by the words alone; the potions, given once at
// the standing, by how many come there.
/**
 * @param {string} kind
 * @param {number | boolean | string} value
 * @param {number | boolean | string} before
 * @param {Content} content
 */
function perkWords(kind, value, before, content) {
  const words = content.settlement.residentRelation.perks;
  const fill = (/** @type {Record<string, unknown>} */ vars) => counted(words[kind], vars).replace(/\{(\w+)\}/g, (/** @type {string} */ whole, /** @type {string} */ name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));
  if (typeof value === 'boolean') return words[kind];
  if (kind === 'forge' || kind === 'materials') return fill({ rarity: content.raritiesById[String(value)]?.name ?? value });
  if (kind === 'potions') return fill({ count: Number(value) - Number(before) });
  if (COUNTS.has(kind)) return fill({ count: Number(value) });
  return fill({ percent: decimalText(Math.round(Number(value) * 1000) / 10, content) });
}

// The perks of the standing of `index` that are not as at the one of `before`,
// each in its words, in the order of residentRelation.perks, the best first.
/**
 * @param {ReturnType<typeof perksOf>} perks
 * @param {number} index
 * @param {number} before
 * @param {Content} content
 * @returns {string[]}
 */
function phrases(perks, index, before, content) {
  const { standings, residentRelation } = content.settlement;
  return Object.keys(residentRelation.perks)
    .filter((kind) => perks[kind])
    .map((kind) => ({ kind, value: perks[kind](standings[index].points), old: perks[kind](standings[before].points) }))
    .filter(({ value, old }) => value !== old && value !== false)
    .map(({ kind, value, old }) => perkWords(kind, value, old, content));
}

// What the relation with `residentId` gives at the standing of `index`,
// against the standing below it: one phrase for each perk that changes
// there. The first standing gives nothing.
/**
 * @param {string} residentId
 * @param {number} index
 * @param {Content} content
 * @param {RelationOptions} [options]
 * @returns {string[]}
 */
export function relationPerks(residentId, index, content, options = {}) {
  if (index < 1 || index >= content.settlement.standings.length) return [];
  return phrases(perksOf(residentId, content, options), index, index - 1, content);
}

// What the standing of `index` with `residentId` gives all along: one phrase
// for each perk that is not as with a stranger. The potions, given once, are
// no part of it.
/**
 * @param {string} residentId
 * @param {number} index
 * @param {Content} content
 * @param {RelationOptions} [options]
 * @returns {string[]}
 */
export function relationGives(residentId, index, content, options = {}) {
  const { potions, ...lasting } = perksOf(residentId, content, options);
  return phrases(lasting, index, 0, content);
}

// "A i B", with the content's word for "and" (residentRelation.and).
/**
 * @param {string[]} parts
 * @param {Content} content
 */
const both = (parts, content) => parts.join(` ${content.settlement.residentRelation.and} `);

// The relation with a resident for their card and its window: the points, the
// next standing's points (null at the top); `now`: everything the standing
// gives; `then`: the nearest higher standing that changes anything with them,
// its name, points and what it adds, or null where there is none; `grows`:
// what the relation with them grows with; and the card's line: the two best of
// what comes ("Stały klient: pakiety kart 20% taniej"), or at the top that it
// is the highest ("Przyjaciel: najwyższy stopień"), null where no higher
// standing changes anything, as the bar and the points say enough then.
/**
 * @param {string} residentId
 * @param {number} points
 * @param {Content} content
 * @param {RelationOptions} [options]
 * @returns {{ points: number, next: number | null, line: string | null, now: string[], then: { standing: string, points: number, perks: string[] } | null, grows: string | null }}
 */
export function residentRelation(residentId, points, content, options = {}) {
  const { standings, residentRelation: words } = content.settlement;
  const standing = standingOf(points, content);
  const fill = (/** @type {string} */ text, /** @type {Record<string, string>} */ vars) => text.replace(/\{(\w+)\}/g, (/** @type {string} */ whole, /** @type {string} */ name) => vars[name] ?? whole);
  const own = { points, next: standing.next?.points ?? null, now: relationGives(residentId, standing.index, content, options), grows: words.grows[residentId] ?? null };
  if (!standing.next) return { ...own, line: fill(words.top, { standing: standing.name }), then: null };
  for (let index = standing.index + 1; index < standings.length; index += 1) {
    const perks = relationPerks(residentId, index, content, options);
    if (perks.length === 0) continue;
    const { name, points: from } = standings[index];
    return { ...own, line: fill(words.next, { standing: name, perks: both(perks.slice(0, BEST), content) }), then: { standing: name, points: from, perks } };
  }
  return { ...own, line: null, then: null };
}
