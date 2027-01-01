// @ts-check
// „Obniżanie poziomu” at the Pustelnik's (a player, 30.12.2026: „mam mityczny
// talizman, który mogłabym założyć na moją drugą postać już teraz z uwagi na
// rangę […], ale nie mogę tego zrobić, gdyż sam poziom przedmiotu jest bardzo
// wysoki”; accepted by the author on 1.01.2027, 4043): he takes an item back in
// time to the level of a weaker character of the account, and it becomes what
// one found at that level is.
//
// The character is chosen, not the level: the item gets its very level, or the
// class level its Ranga asks for where that is higher, so the lock of the
// items' levels (24.11.2026: no strong character equips a weak one past it)
// stays whole, as the item truly is of that level. Each level down costs gold
// by the rarity and a Punkt Czasu; down twice costs as much as down at once, so
// an item may go down as often as asked.
//
// And never up again: the smith raises no item brought down (levelOffer in
// forge.js), or its upgrades and stars would be bought where they are cheap and
// carried back up. The item keeps what it was at each change (`lowered`), so
// that a sale gives back its upgrades and stars as they were paid (sellPrice in
// items.js), and it is bound to the account. The numbers are in
// data/settlement.json (hermit.level). Pure.

import { gearKey } from './gear.js';
import { affixShare, affixValue, baseClassLevel, baseNumbers, equipBlock, itemRoll } from './items.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {Record<string, any>} Item An item, as the bag and the gear keep it. */
/** @typedef {{ id: string, kind: string, stat: string, value: number }} Affix */
/** @typedef {{ level: number, classLevel: number, classId: string, evolution?: string | null }} LowerWearer A character the item may be for. */
/** @typedef {{ to: number, why?: undefined } | { to?: undefined, why: 'chest' | 'class' | 'rank' | 'wears', from?: number }} LowerFor */

/** @type {Record<string, 'class' | 'rank'>} */
const NEVER = { slot_locked: 'class', wrong_class: 'class', class_level: 'rank' };

/**
 * The level `item` comes to for `wearer` (`to`), or why it is not for it:
 * `chest`, the Skrzynia Konta it would wait in is still shut to it; `class`,
 * its class or form wears none of the kind; `rank`, the Ranga asks for a
 * higher class level (`from`); `wears`, it can put the item on as it is.
 * @param {Item} item
 * @param {LowerWearer} wearer
 * @param {Content} content
 * @returns {LowerFor}
 */
export function lowerFor(item, { level, classLevel, classId, evolution = null }, content) {
  if (level < content.balance.account.chestLevel) return { why: 'chest' };
  const block = equipBlock(item, gearKey(classId, evolution, content), classLevel, content, level);
  if (block === null) return { why: 'wears' };
  const from = baseClassLevel(item.base, content);
  const never = NEVER[block];
  if (never) return never === 'rank' ? { why: never, from } : { why: never };
  return { to: Math.max(level, from) };
}

/**
 * What bringing `item` down to the level `to` costs.
 * @param {Item} item
 * @param {number} to
 * @param {Content} content
 * @returns {{ gold: number, timePoints: number }}
 */
export function lowerCost(item, to, content) {
  const { goldPerLevel, timePoints } = content.settlement.hermit.level;
  const down = item.level - to;
  return { gold: Math.round(down * goldPerLevel * content.raritiesById[item.rarity].sell), timePoints: down * timePoints };
}

/**
 * `item` at the level `to`, under its own: every number that follows the level
 * as an item found there has it (the smith's raiseLevel the other way), and all
 * else as it was: the bonus its base drew, so its „Jakość” too, its rarity,
 * affixes, upgrade, stars, gem and element. A number made by older rules keeps
 * its share of what an item of its level has now, so none can grow. Bound to
 * the account, with the change told in `lowered`.
 * @param {Item} item
 * @param {number} to
 * @param {Content} content
 * @returns {Item}
 */
export function lowerLevel(item, to, content) {
  const tuning = content.balance.items;
  const base = content.basesById[item.base];
  const [was, will] = [baseNumbers(base, item.level, content), baseNumbers(base, to, content)];
  const [old, next] = [affixShare(item.level, item.rarity, content), affixShare(to, item.rarity, content)];
  const drawn = itemRoll(item, content) !== null;
  /** @param {number} value @param {number} before @param {number} after */
  const main = (value, before, after) => (drawn ? value + after - before : Math.max(1, Math.round((value * after) / before)));
  return {
    ...item,
    level: to,
    ...(item.damage && { damage: { min: main(item.damage.min, was.min, will.min), max: main(item.damage.max, was.max, will.max) } }),
    ...(item.armor !== undefined && { armor: main(item.armor, was.min, will.min) }),
    ...(item.implicit && { implicit: { ...item.implicit, value: main(item.implicit.value, was.min, will.min) } }),
    affixes: item.affixes.map((/** @type {Affix} */ affix) => ({
      ...affix,
      value: Math.max(1, Math.round((affix.value * affixValue(affix.stat, next, tuning)) / affixValue(affix.stat, old, tuning))),
    })),
    bound: true,
    lowered: [...(item.lowered ?? []), { level: item.level, upgrade: item.upgrade ?? 0, stars: item.stars ?? 0 }],
  };
}
