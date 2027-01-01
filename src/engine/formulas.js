// @ts-check
// Shared combat and economy formulas. Every constant comes from data/balance.json.

import { curveAt } from './progression.js';

/** @typedef {typeof import('../../data/balance.json')} Balance The numbers of data/balance.json. */
/** @typedef {{ hp: number, mana: number }} PerClassLevel What a class level adds (data/classes.json). */

// K from the design document: it grows with the opponent's level, so a fixed
// amount of armor, resistance, dodge or crit is worth less against stronger foes.
/**
 * @param {number} level
 * @param {Balance} balance
 */
export function kValue(level, balance) {
  return balance.combat.kBase + balance.combat.kPerLevel * level;
}

// Diminishing returns: P / (P + K). Never reaches 1, so nobody becomes immortal.
/**
 * @param {number} value
 * @param {number} opponentLevel
 * @param {Balance} balance
 */
export function reduction(value, opponentLevel, balance) {
  return value > 0 ? value / (value + kValue(opponentLevel, balance)) : 0;
}

// How many times more HP a character of `level` has than its level, its points
// and its class levels add up to (balance.statRule.hpGrowth), and how many
// times harder a creature of that level strikes: so an exploration stays as it
// is, and two characters last a few rounds against each other, as the blows
// grow faster with the levels than the HP would.
/**
 * @param {number} level
 * @param {Balance} balance
 */
export const hpGrowth = (level, balance) => curveAt(balance.statRule.hpGrowth, level);

/**
 * @param {number} rating
 * @param {number} opponentLevel
 * @param {number} cap
 * @param {Balance} balance
 */
export function cappedChance(rating, opponentLevel, cap, balance) {
  return cap * reduction(rating, opponentLevel, balance);
}

// Zręczność pierces the armour (1588 B, the author's choice, 9.12.2026): the
// blows of a character, a companion or a pact's echo skip this share of the
// target's armour, the share of the dodge chance their dodge rating gives
// against the target's level (balance.combat.dexPierce, ¾), so at most ¾ of
// the dodge cap (22.5%). The Łucznik's whole dodge chance, so at most the
// whole cap (30%: balance.combat.dexPierceByClass, 1689 A, 12.12.2026; the
// author: „Łucznik sobie nie radzi na arenie, szczególnie jako Mistrz
// Łuku”). Creatures and the summons pierce nothing.
/**
 * @param {{ classId?: string }} unit
 * @param {Balance} balance
 */
export function armorPierceShare(unit, balance) {
  const tuning = /** @type {{ dexPierce?: number, dexPierceByClass?: Record<string, number> }} */ (balance.combat);
  const own = unit.classId ? tuning.dexPierceByClass?.[unit.classId] : undefined;
  return own ?? tuning.dexPierce ?? 0;
}

/**
 * @param {{ isPlayer?: boolean, companion?: boolean, dodgeRating?: number, classId?: string }} unit
 * @param {number} opponentLevel
 * @param {Balance} balance
 */
export function armorPierce(unit, opponentLevel, balance) {
  const share = armorPierceShare(unit, balance);
  if (share <= 0 || !(unit.isPlayer || unit.companion)) return 0;
  return share * cappedChance(unit.dodgeRating ?? 0, opponentLevel, balance.combat.dodgeCap, balance);
}

// The spells' power (1689 A, 12.12.2026): the armour's parts give about as
// much Odporność na magię as Pancerz (1686 A, balance.items.resistShare), so
// the magic strikes harder instead of skipping a share of the Odporność (the
// author: „to przebicie odporności na magię jednak artificial za bardzo”).
// The magic blows of a character, a companion or a pact's echo, their
// summons' and pets' among them, strike this many times harder
// (balance.combat.spellPower, 1 when it is absent). Creatures strike as
// they are.
/**
 * @param {{ isPlayer?: boolean, companion?: boolean }} unit
 * @param {Balance} balance
 */
export function spellPower(unit, balance) {
  const power = /** @type {{ spellPower?: number }} */ (balance.combat).spellPower ?? 1;
  return unit.isPlayer || unit.companion ? power : 1;
}

// How many times harder a unit's weapon blows strike than its item and its
// stats say: a magic weapon's are spells (spellPower), the others strike as
// they are. Every number of damage the player sees has it in (the author,
// 25.12.2026: „zeby sie wszystko zgadzalo liczbowo”): the card, the fighters
// under a fight, the companions, and the skills' percents (skills.js,
// skillText), so a blow is that damage less the other's armour or Odporność
// na magię, and nothing more is told apart as „Moc czarów”.
/**
 * @param {{ weapon?: { category?: string }, isPlayer?: boolean, companion?: boolean }} unit
 * @param {Balance} balance
 */
export const weaponSpell = (unit, balance) => (unit.weapon?.category === 'magical' ? spellPower(unit, balance) : 1);

// A creature's Odporność na magię at a level (#193): its own, base and
// perLevel a level more than the first (monsters.json magicResist), and as
// much more as takes the characters' stronger spells (spellPower) back from
// a foe of its level (1689 A): power × (R + K) − K, K = kValue of its level.
// A spell of a character of the creature's level hurts it as before; one of
// a character above it hits it harder and one below it softer, as the blows
// against its armour.
/**
 * @param {{ magicResist?: { base: number, perLevel: number } }} monster
 * @param {number} level
 * @param {Balance} balance
 */
export function creatureMagicResist(monster, level, balance) {
  const own = monster.magicResist ? monster.magicResist.base + monster.magicResist.perLevel * (level - 1) : 0;
  const power = /** @type {{ spellPower?: number }} */ (balance.combat).spellPower ?? 1;
  return Math.round(power * own + (power - 1) * kValue(level, balance));
}

// How much there is already, at a level, of what the first levels build up:
// the speed a class without Zręczność has of its own and the mana of the
// classes that live without Mądrość (`ownSpeed` and `levelMana` in
// classes.json). Nothing at the 1st level, straight to all of it at
// statRule.fullLevel.
/**
 * @param {number} level
 * @param {Balance} balance
 */
export const levelShare = (level, balance) => clamp((level - 1) / Math.max(1, balance.statRule.fullLevel - 1), 0, 1);

// A character's chance of a critical hit (and a companion's and an echo's)
// goes by a curve of its own (balance.combat.critCurve, which playerCombatant
// puts on it): up to `cap`, each next point losing its worth `slow` times
// slower, so its Percepcja is felt to the end. A creature's goes by critCap.
/**
 * @param {{ critRating: number, critCurve?: { cap: number, slow: number } }} unit
 * @param {number} opponentLevel
 * @param {Balance} balance
 */
export function critChance({ critRating, critCurve }, opponentLevel, balance) {
  if (!critCurve) return cappedChance(critRating, opponentLevel, balance.combat.critCap, balance);
  return critRating > 0 ? (critCurve.cap * critRating) / (critRating + critCurve.slow * kValue(opponentLevel, balance)) : 0;
}

// Damage multiplier from the stat a weapon or attack uses. The bonus has the
// same diminishing return against the attacker's own level, so damage grows
// like HP with the level and fights last about as long at level 5 as at 500.
/**
 * @param {number} stat
 * @param {number} level
 * @param {Balance} balance
 */
export function damageScale(stat, level, balance) {
  return 1 + balance.combat.scalingMax * reduction(stat, level, balance);
}

// The share of a character's blow base its main stat gives in place of its
// weapon (balance.combat.statDamage; the author, 28.11.2026: „Chodzi o to by
// broń mniej dawała, czyli obniżyć jej wpływ na obrażenia względem głównych
// statystyk”): growing straight from `fromLevel`, the first level of the game
// (the 25th until 23.12.2026), to `share` at fullLevel, and past it along
// `later`, straight between its points ([level, share]), as the upgraded
// weapons had outgrown the statistic there (the author, 1.01.2027:
// „Przecież główna statystyka klasy powinna dawać najwięcej”); none without
// the rule.
/**
 * @param {number} level
 * @param {Balance} balance
 */
export function statDamageShare(level, balance) {
  const rule = /** @type {{ share: number, fromLevel: number, fullLevel: number, later?: number[][] } | undefined} */ (balance.combat.statDamage);
  if (!rule || rule.share <= 0) return 0;
  if (rule.later && level > rule.fullLevel) return curveAt([[rule.fullLevel, rule.share], ...rule.later], level);
  return rule.share * clamp((level - rule.fromLevel) / Math.max(1, rule.fullLevel - rule.fromLevel), 0, 1);
}

// A character's blow base: `share` of it from its main stat, `stat` points
// worth `perPoint` each (data/classes.json statDamage), and the rest from
// its weapon's average `weapon`; as a multiplier of the weapon's damage, so
// its smallest and largest blow keep their ratio. 1 (the weapon's damage as
// it is) with no share or nothing to count.
/**
 * @param {number} weapon
 * @param {number} stat
 * @param {number} perPoint
 * @param {number} share
 */
export function statBlend(weapon, stat, perPoint, share) {
  if (share <= 0 || perPoint <= 0 || weapon <= 0) return 1;
  return 1 - share + (share * Math.max(0, stat) * perPoint) / weapon;
}

/**
 * @param {number} dexterity
 * @param {number} level
 * @param {Balance} balance
 */
export function speed(dexterity, level, balance) {
  const { speedMax, speedKBase, speedKPerLevel } = balance.combat;
  return 1 + ((speedMax - 1) * dexterity) / (dexterity + speedKBase + speedKPerLevel * level);
}

// HP grows with the statistics, by what a point of each gives the class
// (statGives), with each class level, by as much as the class gives
// (perClassLevel in data/classes.json), and with the character's level
// (`fromLevel`, levelHp), all of it so many times more by that level
// (`growth`, hpGrowth). Rounded once, at the end: grown from whole numbers,
// one point of Witalność would add 12 HP and the next one 16.
/**
 * @param {number} fromStats
 * @param {number} classLevel
 * @param {PerClassLevel} perClassLevel
 * @param {Balance} balance
 * @param {number} [fromLevel]
 * @param {number} [growth]
 */
export function maxHp(fromStats, classLevel, perClassLevel, balance, fromLevel = 0, growth = 1) {
  return Math.round((balance.character.hpBase + fromStats + perClassLevel.hp * classLevel + fromLevel) * growth);
}

// The HP a character has from its level alone, the same for every class and
// as much for every level (balance.statRule.levelHp; built up over the first
// ones, levelShare), times as much as its form gives and as each evolution
// adds (formHpOf and evolvedLevelHp in stat-gives.js). The rest of its HP
// comes from Witalność, and that differs by the class (statGives), as do the
// HP of a class level.
/**
 * @param {number} level
 * @param {Balance} balance
 */
export const levelHp = (level, balance) => levelShare(level, balance) * balance.statRule.levelHp * level;

// Mana grows with the statistics (Mądrość) and, so that every class can use
// its skills, with each class level, by as much as the class gives.
/**
 * @param {number} fromStats
 * @param {number} classLevel
 * @param {PerClassLevel} perClassLevel
 * @param {Balance} balance
 */
export function maxMana(fromStats, classLevel, perClassLevel, balance) {
  return Math.round(balance.character.manaBase + fromStats + perClassLevel.mana * classLevel);
}

// Mądrość strengthens the healing and mana potions (the author, 20.11.2026:
// „Daj też boost jakiś dla statystyki Mądrość”): `step` more of what they
// restore, a share of the maximum HP or mana, for every whole `per` points,
// at most `cap` (balance.potionWisdom); nothing without the rule.
/**
 * @param {number} wisdom
 * @param {Balance} balance
 */
export function potionBonus(wisdom, balance) {
  const rule = balance.potionWisdom;
  if (!rule) return 0;
  return Math.min(rule.cap, Math.round(Math.floor(Math.max(0, wisdom) / rule.per) * rule.step * 10000) / 10000);
}

// Stat budget of an item (or of a monster's natural weapon and hide) at a level.
/**
 * @param {number} level
 * @param {number} rarityBudget
 * @param {Balance} balance
 */
export function budget(level, rarityBudget, balance) {
  return (balance.items.budgetBase + balance.items.budgetPerLevel * level) * rarityBudget;
}

/**
 * @param {number} baseBudget
 * @param {number} damageFactor
 * @param {Balance} balance
 */
export function weaponDamage(baseBudget, damageFactor, balance) {
  return (balance.items.damageBase + baseBudget * balance.items.damagePerBudget) * damageFactor;
}

/**
 * @param {number} value
 * @param {number} min
 * @param {number} max
 */
export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
