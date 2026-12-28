// @ts-check
// The Kuźnia's smith, Żelisław of the Bractwo Kowali (question 326 A; the
// author: "Kowal i to i rzadkość, niech to Bractwo ma zastosowanie
// jakieś"): he sells the Zwój ochronny for the Kowadło, a few a day, and
// raises an item's rarity by one step, once per item, for gold and pieces
// of materials of the item's rarity (339 A: of the new one, legendary and
// rarer raises were out of reach), any of them added up (481 B:
// piecesOfRarity in crafting.js). How far he goes follows the relation
// with him, and the Bractwo Kowali's reputation lowers his gold prices.
// The numbers are in data/settlement.json (`forge`).

import { budget, weaponDamage } from './formulas.js';
import { affixShare, affixValue } from './items.js';
import { standingOf } from './settlement.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {Record<string, any>} Item An item as the character keeps it. */
/** @typedef {{ id: string, sell: number }} Rarity A rarity of data/rarities.json. */
/** @typedef {{ id: string, kind: string, stat: string, value: number }} Affix */
/** @typedef {import('./rng.js').Rng} Rng */

// The rarity after an item's own, or null at the top.
/**
 * @param {Item} item
 * @param {Content} content
 * @returns {Rarity | null}
 */
export function nextRarity(item, content) {
  const index = content.rarities.findIndex((/** @type {Rarity} */ rarity) => rarity.id === item.rarity);
  return index < 0 ? null : (content.rarities[index + 1] ?? null);
}

// The highest rarity the smith raises to at `points` of the relation with
// him: Obcy to unikalny, up to Przyjaciel to boski.
/**
 * @param {number} points
 * @param {Content} content
 * @returns {string}
 */
export function forgeTopRarity(points, content) {
  const tops = content.settlement.forge.topRarity;
  return tops[Math.min(standingOf(points, content).index, tops.length - 1)];
}

// The part of his gold prices the Bractwo Kowali's reputation takes off.
/**
 * @param {number} reputation
 * @param {Content} content
 * @returns {number}
 */
export function forgeDiscount(reputation, content) {
  const discounts = content.settlement.forge.discount;
  return discounts[Math.min(standingOf(reputation, content).index, discounts.length - 1)];
}

// A scroll's price at the Bractwo's reputation: the Zwój ochronny's, or with
// `kind` "steadyScroll" the Zwój utrwalenia's.
/**
 * @param {number} reputation
 * @param {Content} content
 * @param {string} [kind]
 */
export const scrollPrice = (reputation, content, kind = 'scroll') => Math.round(content.settlement.forge[kind].gold * (1 - forgeDiscount(reputation, content)));

// What raising `item` takes, or why it cannot be raised: `reason` is
// "raised" (once per item), "top" (no rarity above) or "relation" (above
// what the relation lets the smith do; `top` names that rarity). It takes
// gold and `materials` pieces of materials of the item's own rarity
// (`material`), any of them added up, as the Kowadło does.
/**
 * @param {Item} item
 * @param {number} relation
 * @param {number} reputation
 * @param {Content} content
 */
export function raiseOffer(item, relation, reputation, content) {
  const next = nextRarity(item, content);
  if (item.raised) return { reason: 'raised' };
  if (!next) return { reason: 'top' };
  const top = forgeTopRarity(relation, content);
  /** @param {string} id */
  const index = (id) => content.rarities.findIndex((/** @type {Rarity} */ rarity) => rarity.id === id);
  if (index(next.id) > index(top)) return { reason: 'relation', next: next.id, top };
  const { goldPerLevel, materials } = content.settlement.forge.raise;
  return { next: next.id, gold: Math.round(goldPerLevel * item.level * next.sell * (1 - forgeDiscount(reputation, content))), materials, material: item.rarity };
}

// The item one rarity up: its affixes grow to what the new rarity gives at
// its level (an affix already above that keeps its number), and one more
// affix comes, of the kind it has fewer of, not one it has.
/**
 * @param {Item} item
 * @param {Rng} rng
 * @param {Content} content
 * @returns {Item}
 */
export function raiseRarity(item, rng, content) {
  const next = /** @type {Rarity} */ (nextRarity(item, content));
  const share = affixShare(item.level, next.id, content);
  const tuning = content.balance.items;
  /** @type {Affix[]} */
  const affixes = item.affixes.map((/** @type {Affix} */ affix) => ({ ...affix, value: Math.max(affix.value, affixValue(affix.stat, share, tuning)) }));
  const prefixes = affixes.filter((affix) => affix.kind === 'prefix').length;
  const suffixes = affixes.length - prefixes;
  const kind = prefixes === suffixes ? (rng.chance(0.5) ? 'prefix' : 'suffix') : prefixes < suffixes ? 'prefix' : 'suffix';
  const used = new Set(affixes.map((affix) => affix.id));
  /** @type {{ id: string, stat: string, weight: number }[]} */
  const pool = (kind === 'prefix' ? content.prefixes : content.suffixes).filter((/** @type {{ id: string }} */ affix) => !used.has(affix.id));
  const affix = rng.weighted(pool);
  affixes.push({ id: affix.id, kind, stat: affix.stat, value: affixValue(affix.stat, share, tuning) });
  return { ...item, rarity: next.id, affixes, raised: true };
}

// --- The level of an item ----------------------------------------------------

// Raising an item's level to its owner's (players' proposal the author passed on,
// 28.12.2026: „mądra propozycja mechaniki pewnej”): once per item, as with the
// rarity, for gold and materials of its rarity by how many levels it goes up.

// What raising `item` to `level` takes, or why it cannot be raised: `reason` is
// "leveled" (once per item) or "level" (it is there already). Gold by the levels it
// goes up, the level it comes to and its rarity, and a piece of materials of its own
// rarity for every few of them.
/**
 * @param {Item} item
 * @param {number} level
 * @param {number} reputation
 * @param {Content} content
 */
export function levelOffer(item, level, reputation, content) {
  if (item.leveled) return { reason: 'leveled' };
  const up = level - item.level;
  if (up <= 0) return { reason: 'level' };
  const { goldPerLevel, levelsPerPiece } = content.settlement.forge.level;
  return { to: level, gold: Math.round(goldPerLevel * level * up * content.raritiesById[item.rarity].sell * (1 - forgeDiscount(reputation, content))), materials: Math.ceil(up / levelsPerPiece), material: item.rarity };
}

// An item as it would be at `level`: what follows the level grows as it does for a new
// find, the bonus its base drew stays the same number, and its rarity, affixes,
// upgrade, stars, gems and element stay. No number of it ever falls. `leveled`: that it
// was raised, with the level it had and the upgrades and stars paid at that level, whose
// gold a sale gives back as it was paid (sellPrice).
/**
 * @param {Item} item
 * @param {number} level
 * @param {Content} content
 * @returns {Item}
 */
export function raiseLevel(item, level, content) {
  const base = content.basesById[item.base];
  const tuning = content.balance.items;
  const plain = content.rarities[0].budget;
  /** @param {number} at The numbers of the base alone at a level. */
  const numbers = (at) => {
    const share = budget(at, plain, content.balance);
    if (base.kind === 'weapon') {
      const average = weaponDamage(share, base.damageFactor, content.balance);
      return { min: Math.max(1, Math.round(average * (1 - base.variance))), max: Math.round(average * (1 + base.variance)) };
    }
    const value = Math.max(1, Math.round(base.kind === 'armor' ? share * tuning.armorPerBudget * base.armorFactor : share * tuning.statPerBudget * base.statFactor));
    return { min: value, max: value };
  };
  const [before, after] = [numbers(item.level), numbers(level)];
  const [old, next] = [affixShare(item.level, item.rarity, content), affixShare(level, item.rarity, content)];
  return {
    ...item,
    level,
    ...(item.damage && { damage: { min: item.damage.min + after.min - before.min, max: item.damage.max + after.max - before.max } }),
    ...(item.armor !== undefined && { armor: item.armor + after.min - before.min }),
    ...(item.implicit && { implicit: { ...item.implicit, value: item.implicit.value + after.min - before.min } }),
    affixes: item.affixes.map((/** @type {Affix} */ affix) => ({ ...affix, value: Math.max(affix.value, affix.value + affixValue(affix.stat, next, tuning) - affixValue(affix.stat, old, tuning)) })),
    leveled: { level: item.level, upgrade: item.upgrade ?? 0, stars: item.stars ?? 0 },
  };
}
