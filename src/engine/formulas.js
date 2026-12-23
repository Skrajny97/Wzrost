// @ts-check
// Shared combat and economy formulas. Every constant comes from data/balance.json.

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

// What the statistics give a character (balance.statRule, 22.12.2026; the
// author: „weź to wszystko ustaw dobrze, bo klasy dostają bazowe statystyki,
// które im nic nie dają”, and of the stats outside a class: „lekkie bonusy,
// ale też pomijalne”). The start of the game stays as it was: nothing of the
// rule up to `fromLevel`, straight to all of it at `fullLevel`, as the
// damage of the main stat (statDamageShare). At the character's level:
// `share`, how much of the rule acts already; `others`, what a point of a
// stat the character does not live by counts for (ownStatsOf in stats.js);
// `hp`, `armor` and `magicResist`, what a point of each stat gives. Without
// the rule in the data, as before it.
//
// A character's numbers ask for the rule a few thousand times in one request
// (every item of the bag is tried on, statParts and statForce each time), so
// each asks only for its part: ruleShare for `share` and `others`, statWorth
// for one of the three tables. statRule gives all of it at once, built of
// the same two.
/**
 * @typedef {'hp' | 'armor' | 'magicResist'} StatKind
 * @typedef {{ share: number, others: number, hp: Record<string, number>, armor: Record<string, number>, magicResist: Record<string, number> }} StatRule
 */

/** @param {Balance} balance */
const ruleOf = (balance) => /** @type {Record<string, any> | undefined} */ (/** @type {any} */ (balance).statRule);

// How much of the rule acts at the level, and what a point of a stat the
// character does not live by counts for there.
/**
 * @param {number} level
 * @param {Balance} balance
 * @returns {{ share: number, others: number }}
 */
export function ruleShare(level, balance) {
  const rule = ruleOf(balance);
  if (!rule) return { share: 0, others: 1 };
  const share = clamp((level - rule.fromLevel) / Math.max(1, rule.fullLevel - rule.fromLevel), 0, 1);
  return { share, others: share === 1 ? rule.others : 1 - share * (1 - rule.others) };
}

// `share` of the way from what the points gave before the rule (`from`) to
// what they give by it (`to`), stat by stat, `from`'s stats first.
/**
 * @param {Record<string, number>} from
 * @param {Record<string, number>} to
 * @param {number} share
 */
function mixed(from, to, share) {
  /** @type {Record<string, number>} */
  const out = {};
  for (const stat of Object.keys(from)) out[stat] = (from[stat] ?? 0) + share * ((to[stat] ?? 0) - (from[stat] ?? 0));
  for (const stat of Object.keys(to)) if (!Object.hasOwn(out, stat)) out[stat] = (from[stat] ?? 0) + share * ((to[stat] ?? 0) - (from[stat] ?? 0));
  return out;
}

// What a point of each stat gave of one kind before the rule, and gives up to
// its first level.
/**
 * @param {StatKind} kind
 * @param {Balance} balance
 * @returns {Record<string, number>}
 */
function startWorth(kind, balance) {
  // The points put more into Witalność than before the rule, so each gives
  // less from the first level on, and the start is as hard as it was.
  if (kind === 'hp') return { vitality: ruleOf(balance)?.hp.vitality ?? balance.character.hpPerVitality };
  if (kind === 'armor') return { endurance: balance.combat.armorPerEndurance };
  return /** @type {Record<string, number>} */ (balance.combat.magicResistPerStat ?? {});
}

// What a point of each stat gives of one kind (the HP, the Pancerz or the
// Odporność na magię) at the level.
/**
 * @param {StatKind} kind
 * @param {number} level
 * @param {Balance} balance
 * @returns {Record<string, number>}
 */
export function statWorth(kind, level, balance) {
  const rule = ruleOf(balance);
  const start = startWorth(kind, balance);
  return rule ? mixed(start, rule[kind], ruleShare(level, balance).share) : start;
}

/**
 * @param {number} level
 * @param {Balance} balance
 * @returns {StatRule}
 */
export function statRule(level, balance) {
  return { ...ruleShare(level, balance), hp: statWorth('hp', level, balance), armor: statWorth('armor', level, balance), magicResist: statWorth('magicResist', level, balance) };
}

// Mądrość strengthens the blows, the heals and the shields, and Percepcja
// the critical blows: by 1% for every hundredth of K of the character's own
// level, each point as much as the one before it, so a point never takes
// anything away. The share more, 0 up to the rule's first level.
/**
 * @param {number} points
 * @param {number} level
 * @param {Balance} balance
 */
export function statForce(points, level, balance) {
  return (ruleShare(level, balance).share * Math.max(0, points)) / kValue(level, balance);
}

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
// statystyk”): none up to fromLevel, so the start of the game stays as it
// was, growing straight to `share` at fullLevel and `share` past it; none
// without the rule.
/**
 * @param {number} level
 * @param {Balance} balance
 */
export function statDamageShare(level, balance) {
  const rule = /** @type {{ share: number, fromLevel: number, fullLevel: number } | undefined} */ (balance.combat.statDamage);
  if (!rule || rule.share <= 0) return 0;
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

// HP grows with the statistics, by what a point of each gives at the
// character's level (statRule), with each class level, by as much as the
// class gives (perClassLevel in data/classes.json), and by the level's own
// part (`fromLevel`, levelHp).
/**
 * @param {number} fromStats
 * @param {number} classLevel
 * @param {PerClassLevel} perClassLevel
 * @param {Balance} balance
 * @param {number} [fromLevel]
 */
export function maxHp(fromStats, classLevel, perClassLevel, balance, fromLevel = 0) {
  return Math.round(balance.character.hpBase + fromStats + perClassLevel.hp * classLevel + fromLevel);
}

// The HP a character has from its level alone: its class's number
// (`levelHp` in data/classes.json) a level, a level worth the more the
// higher it is (twice as much at statRule.levelHpDouble), so that they keep
// up with the gear's.
/**
 * @param {number} level
 * @param {{ levelHp?: number }} cls
 * @param {Balance} balance
 */
export function levelHp(level, cls, balance) {
  const rule = ruleOf(balance);
  return rule ? ruleShare(level, balance).share * (cls.levelHp ?? 0) * level * (1 + level / rule.levelHpDouble) : 0;
}

// Mana grows with Wisdom and, so that every class can use its skills, with
// each class level, by as much as the class gives.
/**
 * @param {number} wisdom
 * @param {number} classLevel
 * @param {PerClassLevel} perClassLevel
 * @param {Balance} balance
 */
export function maxMana(wisdom, classLevel, perClassLevel, balance) {
  const { manaBase, manaPerWisdom } = balance.character;
  return Math.round(manaBase + manaPerWisdom * wisdom + perClassLevel.mana * classLevel);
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
