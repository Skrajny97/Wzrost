// @ts-check
// Items: a base plus affixes that share a stat budget set by the item level
// and rarity. The base always gets the budget of the lowest rarity, so a rarer
// item is never weaker at its core; the affixes share what the rarity adds.
// Names follow the Gladiatus pattern "Prefix Base Suffix", with the prefix
// agreeing with the base's grammatical gender. The names of the affixes come
// from the creatures living where the item was found, and only name them:
// what an affix gives rolls the same anywhere. The Kowadło in the camp
// upgrades an item from +1 to +10, which raises all of its numbers, and the
// Zaklinaczka in the Osada sets up to five stars in an item at +10, each
// raising them further (ascension.js).

import { rarityNeedView } from './crafting.js';
import { gearLists, gearWearers, statAsOf } from './gear.js';
import { budget, weaponDamage } from './formulas.js';
import { say, word } from './text.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {import('./rng.js').Rng} Rng */
/** @typedef {Record<string, any>} Item An item, as the bag and the gear keep it. */
/** @typedef {Record<string, any>} Affix An affix of an item: { id, kind, stat, value, monster? }. */

// `affixIds` picks the affixes instead of rolling them (tests, simulations).
// `area` is the inner region the item was found in: its creatures name the
// affixes (nameAffixes). Without one, an affix goes by its own creature.
/**
 * @param {{ baseId: string, level: number, rarityId?: string, element?: string, affixIds?: string[], area?: Record<string, any> | null }} spec
 * @param {Rng} rng
 * @param {Content} content
 * @returns {Item}
 */
export function generateItem({ baseId, level, rarityId = 'common', element, affixIds, area }, rng, content) {
  const base = content.basesById[baseId];
  const rarity = content.raritiesById[rarityId];
  const tuning = content.balance.items;
  const baseShare = budget(level, content.rarities[0].budget, content.balance);
  const share = affixShare(level, rarityId, content);

  /** @type {Item} */
  const item = { base: base.id, slot: base.slot, level, rarity: rarity.id, affixes: [] };
  // A later base of a family is stronger by a flat bonus drawn once
  // (`bonus` in data/item-bases.json), so its lead stays the same at any
  // item level instead of growing with it.
  const bonus = base.bonus ? rng.int(base.bonus.min, base.bonus.max) : 0;
  if (base.kind === 'weapon') {
    const average = weaponDamage(baseShare, base.damageFactor, content.balance);
    const min = Math.max(1, Math.round(average * (1 - base.variance))) + bonus;
    item.damage = { min, max: Math.max(min, Math.round(average * (1 + base.variance)) + bonus) };
    if (base.elements) item.element = element ?? rng.pick(base.elements);
  } else if (base.kind === 'armor') {
    item.armor = Math.max(1, Math.round(baseShare * tuning.armorPerBudget * base.armorFactor)) + bonus;
  } else {
    const value = Math.max(1, Math.round(baseShare * tuning.statPerBudget * base.statFactor)) + bonus;
    item.implicit = { stat: base.stat, value };
  }

  if (affixIds) {
    for (const id of affixIds.slice(0, rarity.affixes)) {
      const affix = content.affixesById[id];
      const kind = content.prefixes.includes(affix) ? 'prefix' : 'suffix';
      item.affixes.push({ id, kind, stat: affix.stat, value: affixValue(affix.stat, share, tuning) });
    }
    if (area) nameAffixes(item.affixes, area, rng);
    return item;
  }

  let kind = rng.chance(0.5) ? 'prefix' : 'suffix';
  const used = new Set();
  for (let i = 0; i < rarity.affixes; i++) {
    const pool = (kind === 'prefix' ? content.prefixes : content.suffixes).filter((/** @type {Affix} */ affix) => !used.has(affix.id));
    const affix = rng.weighted(pool);
    used.add(affix.id);
    item.affixes.push({ id: affix.id, kind, stat: affix.stat, value: affixValue(affix.stat, share, tuning) });
    kind = kind === 'prefix' ? 'suffix' : 'prefix';
  }
  if (area) nameAffixes(item.affixes, area, rng);
  return item;
}

// Each affix gets a creature of the place to name it (`monster`), after the
// numbers are drawn, so they stay as they would be anywhere: a prefix one
// with an adjective, a suffix any. A creature names one affix of an item
// while others are left, so there is no "Lisi Hełm Lisa". With no creature
// for its kind (only creatures without an adjective met, in the Warsztat)
// the affix keeps its own word (the code review: it threw).
/**
 * @param {Affix[]} affixes
 * @param {Record<string, any>} area
 * @param {Rng} rng
 */
function nameAffixes(affixes, area, rng) {
  const named = new Set();
  for (const affix of affixes) {
    const names = area.affixNames[affix.kind];
    if (names.length === 0) continue;
    const fresh = names.filter((/** @type {{ monster: string }} */ name) => !named.has(name.monster));
    affix.monster = rng.pick(fresh.length > 0 ? fresh : names).monster;
    named.add(affix.monster);
  }
}

// The budget each affix of an item gets: what its rarity adds to the base's,
// shared among the rarity's affixes.
/**
 * @param {number} level
 * @param {string} rarityId
 * @param {Content} content
 * @returns {number}
 */
export function affixShare(level, rarityId, content) {
  const rarity = content.raritiesById[rarityId];
  if (rarity.affixes === 0) return 0;
  return (budget(level, rarity.budget, content.balance) - budget(level, content.rarities[0].budget, content.balance)) / rarity.affixes;
}

// What an affix of a stat gives at a share of the budget.
/**
 * @param {string} stat
 * @param {number} share
 * @param {Record<string, number>} tuning
 * @returns {number}
 */
export function affixValue(stat, share, tuning) {
  const perBudget =
    stat === 'armor' ? tuning.armorPerBudget : stat.startsWith('resist.') ? tuning.resistancePerBudget : tuning.statPerBudget;
  return Math.max(1, Math.round(share * perBudget));
}

// `bonus` raises every rarity with affixes (the elite's chest), `unique`
// those from balance.hunt.uniqueLengthFrom up, unique and rarer, on a long
// exploration (482 B: "max +10%"). `points`: the share of the rarities with
// affixes together comes out that much higher, in percentage points (a
// meal's, 999.4: „większa szansa na rzadszy przedmiot: od +2 do +8 pkt
// proc.”), their weights raised alike; nothing changes without it.
/**
 * @param {Rng} rng
 * @param {Content} content
 * @param {number} [bonus]
 * @param {number} [unique]
 * @param {number} [points]
 * @returns {string}
 */
export function rollRarity(rng, content, bonus = 1, unique = 1, points = 0) {
  const weights = rarityWeights(content, bonus, unique, points);
  return rng.weighted(content.rarities, (rarity) => weights[rarity.id]).id;
}

// The weights rollRarity draws an item's rarity by, by rarity id, with the
// same `bonus`, `unique` and `points` (tools/loot-flow.mjs reads the odds
// of the explorations' chests from them).
/**
 * @param {Content} content
 * @param {number} [bonus]
 * @param {number} [unique]
 * @param {number} [points]
 * @returns {Record<string, number>}
 */
export function rarityWeights(content, bonus = 1, unique = 1, points = 0) {
  const from = content.rarities.findIndex((/** @type {{ id: string }} */ rarity) => rarity.id === content.balance.hunt.uniqueLengthFrom);
  const raised = new Set(unique !== 1 && from >= 0 ? content.rarities.slice(from).map((/** @type {{ id: string }} */ rarity) => rarity.id) : []);
  const weight = (/** @type {Record<string, any>} */ rarity) => rarity.dropWeight * (rarity.affixes > 0 ? bonus : 1) * (raised.has(rarity.id) ? unique : 1);
  let lift = 1;
  if (points > 0) {
    const all = content.rarities.reduce((/** @type {number} */ sum, /** @type {Record<string, any>} */ rarity) => sum + weight(rarity), 0);
    const affixed = content.rarities.reduce((/** @type {number} */ sum, /** @type {Record<string, any>} */ rarity) => sum + (rarity.affixes > 0 ? weight(rarity) : 0), 0);
    const share = all > 0 ? affixed / all : 0;
    if (share > 0 && share < 1) {
      const target = Math.min(0.999, share + points);
      lift = (target * (1 - share)) / (share * (1 - target));
    }
  }
  return Object.fromEntries(content.rarities.map((/** @type {Record<string, any>} */ rarity) => [rarity.id, weight(rarity) * (rarity.affixes > 0 ? lift : 1)]));
}

// A family holds the bases of one kind of item, a category in the game, as
// in Metin2: the first for anyone, the next from a class level on
// (`classLevel`), each with its own picture and stronger numbers, all with
// the affixes of their rarity. A base names its family (`family` in
// data/item-bases.json) unless it is the family's first base, which goes by
// its own id. (`category` there is the kind of damage of a weapon.)
/**
 * @param {Record<string, any>} base
 * @returns {string}
 */
export const baseFamily = (base) => base.family ?? base.id;

// The Odporność na magię an armour item gives of its own, beside its
// Pancerz (the author, 9.12.2026: „Może niech też przedmioty dają bazową
// odporność na magię - trochę tak jak Pancerz na obrażenia fizyczne?” and
// „zaktualizować bazy aktualnych przedmiotów”): a share of its Pancerz by
// its family (balance.items.resistShare), so the base's bonus, the Kowadło,
// the Zaklinaczka's stars and a gem raise it as they raise the Pancerz, and
// the items made before it have it at once, in the bag, on the Targowisko
// and in every chest. A szata and a komża give half their Pancerz, the
// lighter pieces a quarter and a kolczuga, a hełm and a tarcza an eighth
// (with all of it, half and a quarter the Archanioł climbed the Wieża Solo
// a quarter higher than before, the other forms at most a tenth). `item` is
// the item as it works (upgradedItem).
/**
 * @param {Item} item
 * @param {Content} content
 * @returns {number}
 */
export function baseResist(item, content) {
  const base = content.basesById[item.base];
  if (base?.kind !== 'armor' || !item.armor) return 0;
  const share = /** @type {Record<string, number>} */ (content.balance.items.resistShare ?? {})[baseFamily(base)] ?? 0;
  return share > 0 ? Math.max(1, Math.round(item.armor * share)) : 0;
}

// What the Zaklinaczka's zaklęcie żywiołu takes (settlement.js): a weapon,
// and a piece of armour in one of the slots of `imbue.slots` in
// settlement.json, not an off-hand that is no shield (#342: every armour
// piece; up to it the body armour alone).
/**
 * @param {Item} item
 * @param {Content} content
 */
export function imbuable(item, content) {
  const slots = /** @type {string[] | undefined} */ (content.settlement?.imbue?.slots);
  if (!slots?.includes(item.slot)) return false;
  return item.slot === 'weapon' || content.basesById[item.base]?.kind === 'armor';
}

// The resistance to an element a piece of armour gets from a zaklęcie
// żywiołu (#342, 16.12.2026, the author: „to powinny być dodatkowe
// obrażenia (i odporności na pancerzu) liczone od danego przedmiotu”):
// resistShare of the piece's own Odporność na magię (baseResist), so it
// grows with its level, rarity and upgrades; none for a weapon.
/**
 * @param {Item} item the item, its numbers upgraded
 * @param {Content} content
 */
export function imbueResist(item, content) {
  if (item.slot === 'weapon') return 0;
  const share = /** @type {number | undefined} */ (content.settlement?.imbue?.resistShare) ?? 1;
  return Math.max(0, Math.round(baseResist(item, content) * share));
}

// The resistance to the element of its zaklęcie żywiołu an armour piece
// gives (imbueResist). One enchanted before #342 (the Odporność na magię of
// a rare affix, whatever the element) gives it the same way.
/**
 * @param {Item} item the item, its numbers upgraded
 * @param {Content} content
 */
export function elementResistOf(item, content) {
  return item.imbue?.element ? imbueResist(item, content) : 0;
}

// The share of every blow a weapon's zaklęcie żywiołu adds in its element
// (#342): the game's (`weaponShare`), also for a weapon enchanted when it
// was another, as the share is a rule of the fights and not the item's.
/**
 * @param {Item} item
 * @param {Content} content
 */
export function imbueShare(item, content) {
  return /** @type {number | undefined} */ (content.settlement?.imbue?.weaponShare) ?? item.imbue?.share ?? 0;
}

// Weapons, off-hands and the armour of the head and chest belong to classes
// (weapons, offhands and armor in classes.json, by family); what no class
// lists, such as gloves, boots and jewellery, fits anyone. Returns the
// classes that can use a base, or null for all.
const GEAR = ['weapons', 'offhands', 'armor'];

/**
 * @param {string} baseId
 * @param {Content} content
 * @returns {string[] | null}
 */
export function baseClasses(baseId, content) {
  const family = baseFamily(content.basesById[baseId]);
  /** @type {Record<string, any>[]} */
  const classes = content.classes.filter((/** @type {Record<string, any>} */ cls) => GEAR.some((key) => cls[key].includes(family)));
  return classes.length > 0 ? classes.map((cls) => cls.id) : null;
}

// The class level a base asks for (1 when it asks for none).
/**
 * @param {string} baseId
 * @param {Content} content
 * @returns {number}
 */
export const baseClassLevel = (baseId, content) => content.basesById[baseId].classLevel ?? 1;

// Whether a class (or a gear key, gearKey) can use a base: by its gear, and,
// when the class level is given, by the level the base asks for.
/**
 * @param {string} baseId
 * @param {string} classId
 * @param {Content} content
 * @param {number} [classLevel]
 * @returns {boolean}
 */
export const canUse = (baseId, classId, content, classLevel) => fitsGear(baseId, classId, content) && (classLevel === undefined || classLevel >= baseClassLevel(baseId, content));

// The level lock beside the Tier (balance.items.levelLock; the author,
// 24.11.2026: „Pomijając Tier powinna być też blokada poziomem na ~30-50 w
// górę, by nie robić potencjału na smurfkonta i postaci, założone już za
// wysokie przedmioty będą zdjęte wtedy”): an item is worn up to so many
// levels above the wearer's level (wearerLevel), so a strong character
// cannot gear up a low one through a Wymiana, the Targowisko or the
// Skrzynia Konta. The allowance at a level: the points [level, allowance]
// of `curve`, straight between two, the first's before it and the last's
// past it, down to a whole level (30 up to level 100, 40 at 200, 50 from
// 300 on).
/**
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export function levelAllowance(level, content) {
  const curve = /** @type {number[][]} */ (content.balance.items.levelLock.curve);
  const next = curve.findIndex(([at]) => at > level);
  if (next === 0) return curve[0][1];
  if (next === -1) return /** @type {number[]} */ (curve.at(-1))[1];
  const [fromLevel, from] = curve[next - 1];
  const [toLevel, to] = curve[next];
  return Math.floor(from + ((to - from) * (level - fromLevel)) / (toLevel - fromLevel));
}

// The level the lock counts for a character: the higher of its level and
// its class level. The class level runs well ahead of the level, and the
// places it opens give items of their own levels, which the character goes
// on wearing. `lockLevel`: a level it counts beyond its own, a companion's
// the class level of its character (companionCombatant), as it wears its
// character's finds.
/**
 * @param {{ level?: number, classLevel?: number, lockLevel?: number }} wearer
 * @returns {number}
 */
export const wearerLevel = (wearer) => Math.max(wearer.level ?? 0, wearer.classLevel ?? 0, wearer.lockLevel ?? 0);

// The highest item level worn at `level` (wearerLevel).
/**
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export const itemLevelCap = (level, content) => level + levelAllowance(level, content);

// Whether the lock lets a wearer of `level` (wearerLevel) wear `item`.
/**
 * @param {Item} item
 * @param {number} level
 * @param {Content} content
 * @returns {boolean}
 */
export const levelFits = (item, level, content) => (item.level ?? 0) <= itemLevelCap(level, content);

// The lowest level (wearerLevel) an item of `itemLevel` is worn from, as
// its card says it; 1 for one anyone wears.
/**
 * @param {number} itemLevel
 * @param {Content} content
 * @returns {number}
 */
export function wearLevelFor(itemLevel, content) {
  const most = Math.max(...content.balance.items.levelLock.curve.map((/** @type {number[]} */ point) => point[1]));
  let level = Math.max(1, itemLevel - most);
  while (itemLevelCap(level, content) < itemLevel) level += 1;
  return level;
}

// The worn items that count for `wearer` (a character, or a companion as
// companionCombatant makes it, with `lockLevel`): those the lock lets it
// wear. So no fight, nor any number of the character, counts an item worn
// above it, also of a character who has not come back since (a defender
// of the Arena or of a guild war); the server takes such an item off at
// the character's next look (characters.js). A wearer given without its
// levels keeps all it wears.
/**
 * @param {Item[]} equipped
 * @param {{ level?: number, classLevel?: number, lockLevel?: number }} wearer
 * @param {Content} content
 * @returns {Item[]}
 */
export function wornNow(equipped, wearer, content) {
  if (wearer.level === undefined && wearer.classLevel === undefined && wearer.lockLevel === undefined) return equipped;
  const cap = itemLevelCap(wearerLevel(wearer), content);
  return equipped.every((item) => (item.level ?? 0) <= cap) ? equipped : equipped.filter((item) => (item.level ?? 0) <= cap);
}

// Whether a base is of the gear of a class or a gear key; what no class
// uses fits anyone.
/**
 * @param {string} baseId
 * @param {string} key
 * @param {Content} content
 * @returns {boolean}
 */
function fitsGear(baseId, key, content) {
  const anyone = baseClasses(baseId, content);
  if (!anyone) return true;
  if (!key.includes(':')) return anyone.includes(key);
  const lists = gearLists(key, content);
  const family = baseFamily(content.basesById[baseId]);
  return GEAR.some((list) => lists[/** @type {'weapons' | 'offhands' | 'armor'} */ (list)].includes(family));
}

// A worn weapon, off-hand or armour of a family its wearer's gear does not
// use, made into the gear's own (988: a form taking another class's gear,
// e.g. the Nekromanta's kostury; 991 A: its szaty too): a weapon into the
// gear's first weapon family, an off-hand into its first off-hand family,
// armour into the gear's armour of the same slot, at the same place in the
// family (the same class level), with its rarity, level, upgrade, gem,
// affixes and imbue kept, and its draw of the base's bonus kept as a share
// of the bonus's range. `regeared` keeps the base it was. Null when it fits,
// or when the gear has nothing of its slot.
/**
 * @param {Item} item
 * @param {string} key
 * @param {Content} content
 * @returns {Item | null}
 */
export function regearItem(item, key, content) {
  if (canUse(item.base, key, content)) return null;
  const lists = gearLists(key, content);
  // A weapon or an off-hand into the gear's first of its kind, armour into
  // the gear's armour of its slot (991 A: a Nekromanta's kaftan into a
  // szata, an Inkwizytor's komża into a kolczuga).
  const family =
    item.slot === 'weapon' ? lists.weapons[0] : item.slot === 'offhand' ? lists.offhands[0] : lists.armor.find((one) => content.basesById[one]?.slot === item.slot);
  const old = content.basesById[item.base];
  if (!family || !old) return null;
  /** @param {string} id */
  const ladder = (id) =>
    content.bases.filter((/** @type {Record<string, any>} */ base) => baseFamily(base) === id).sort((/** @type {Record<string, any>} */ a, /** @type {Record<string, any>} */ b) => (a.classLevel ?? 1) - (b.classLevel ?? 1));
  const from = ladder(baseFamily(old));
  const to = ladder(family);
  const base = to[Math.min(to.length - 1, Math.max(0, from.findIndex((/** @type {Record<string, any>} */ one) => one.id === old.id)))];
  if (!base || base.slot !== item.slot) return null;
  /** @param {Record<string, any>} one @param {number} drawn */
  const shareOf = (one, drawn) => (one.bonus && one.bonus.max > one.bonus.min ? Math.max(0, Math.min(1, (drawn - one.bonus.min) / (one.bonus.max - one.bonus.min))) : 0);
  /** @param {Record<string, any>} one @param {number} share */
  const bonusAt = (one, share) => (one.bonus ? Math.round(one.bonus.min + share * (one.bonus.max - one.bonus.min)) : 0);
  const bonus = bonusAt(base, shareOf(old, drawnBonus(item, old, content)));
  const { damage, armor, implicit, element, ...kept } = item;
  /** @type {Item} */
  const next = { ...kept, base: base.id, regeared: { from: old.id } };
  const made = baseNumbers(base, item.level, content);
  if (base.kind === 'weapon') {
    next.damage = { min: made.min + bonus, max: Math.max(made.min, made.max) + bonus };
    if (base.elements) next.element = base.elements.includes(element) ? element : base.elements[(item.level ?? 0) % base.elements.length];
  } else if (base.kind === 'armor') next.armor = made.min + bonus;
  else next.implicit = { stat: base.stat, value: made.min + bonus };
  return next;
}

// The main number of a base at an item level, before the bonus it draws: a weapon's damage
// from `min` to `max`, else the armour or its own stat, both the same.
/**
 * @param {Record<string, any>} base
 * @param {number} level
 * @param {Content} content
 */
export function baseNumbers(base, level, content) {
  const tuning = content.balance.items;
  const share = budget(level, content.rarities[0].budget, content.balance);
  if (base.kind === 'weapon') {
    const average = weaponDamage(share, base.damageFactor, content.balance);
    return { min: Math.max(1, Math.round(average * (1 - base.variance))), max: Math.round(average * (1 + base.variance)) };
  }
  const value = Math.max(1, Math.round(base.kind === 'armor' ? share * tuning.armorPerBudget * base.armorFactor : share * tuning.statPerBudget * base.statFactor));
  return { min: value, max: value };
}

// The bonus an item of `base` drew (generateItem): what its main number has over the base's.
/**
 * @param {Item} item
 * @param {Record<string, any>} base
 * @param {Content} content
 * @returns {number}
 */
const drawnBonus = (item, base, content) =>
  (base.kind === 'weapon' ? (item.damage?.min ?? 0) : base.kind === 'armor' ? (item.armor ?? 0) : (item.implicit?.value ?? 0)) - baseNumbers(base, item.level, content).min;

// How high in its base's range that bonus was drawn, from 0 to 1, for the bar on its card as
// an Artefakt has (a player, 29.12.2026: „czy przedmioty na tym samym poziomie i z tej samej
// rangi losują zakres np. obrażeń? Jeśli tak to dobrze by było, żeby była taka informacja jak
// np. obecnie przy artefaktach”). It is the one number of an item that is drawn: its affixes'
// follow its level and rarity. Null for a base of the first Ranga, which draws none, and for an
// item whose number is out of the range, made before its base's numbers were changed.
/**
 * @param {Item} item
 * @param {Content} content
 * @returns {number | null}
 */
export function itemRoll(item, content) {
  const base = content.basesById[item.base];
  if (!base?.bonus || base.bonus.max <= base.bonus.min) return null;
  const share = (drawnBonus(item, base, content) - base.bonus.min) / (base.bonus.max - base.bonus.min);
  return share >= 0 && share <= 1 ? share : null;
}

// Why a character of `classId` at `classLevel` and `level` cannot wear
// `item` now, as the Postać's "Załóż" refuses it (src/server/inventory.js):
// its slot is still locked ('slot_locked'), its class cannot use the base
// ('wrong_class'), the base's Tier asks for a higher class level
// ('class_level'), or the item's own level is above the lock of the higher
// of the two levels ('item_level', levelFits); null when it can. The
// Targowisko's "Dla mnie" and the slot's list of items to wear (the author,
// 10.11.2026) ask the same.
/**
 * @param {Item} item
 * @param {string} classId
 * @param {number} classLevel
 * @param {Content} content
 * @param {number} [level] The character's level; its class level alone when not given.
 * @returns {string | null}
 */
export function equipBlock(item, classId, classLevel, content, level = classLevel) {
  if (content.slotsById[item.slot]?.locked) return 'slot_locked';
  if (!canUse(item.base, classId, content)) return 'wrong_class';
  if (!canUse(item.base, classId, content, classLevel)) return 'class_level';
  if (!levelFits(item, Math.max(level, classLevel), content)) return 'item_level';
  return null;
}

// What a game's data says of its bases, found once for it: the samples of
// „Co przyniesie wyprawa” draw hundreds of items one after another.
/** @type {WeakMap<Content, Map<string, any>>} */
const found = new WeakMap();
/**
 * @template T
 * @param {Content} content
 * @param {string} key
 * @param {() => T} find
 * @returns {T}
 */
function once(content, key, find) {
  let known = found.get(content);
  if (!known) found.set(content, (known = new Map()));
  if (!known.has(key)) known.set(key, find());
  return known.get(key);
}
// The first base of each family, those a class (or a gear key) uses, or all.
/** @type {(classId: string | undefined, content: Content) => Record<string, any>[]} */
const firstBases = (classId, content) =>
  once(content, `first:${classId ?? ''}`, () => content.bases.filter((/** @type {Record<string, any>} */ candidate) => baseFamily(candidate) === candidate.id && (!classId || canUse(candidate.id, classId, content))));
/** @type {(family: string, content: Content) => Record<string, any>[]} */
const familyBases = (family, content) => once(content, `family:${family}`, () => content.bases.filter((/** @type {Record<string, any>} */ candidate) => baseFamily(candidate) === family));

// The bases a class (or a gear key) at `classLevel` wears in a slot, the best
// Ranga open to it of each family: what the Koło Fortuny's items are made of
// (casino.js). None where its gear has nothing for the slot.
/**
 * @param {string} slotId
 * @param {string} classId
 * @param {number} classLevel
 * @param {Content} content
 * @returns {Record<string, any>[]}
 */
export const bestBases = (slotId, classId, classLevel, content) =>
  firstBases(classId, content)
    .filter((first) => first.slot === slotId)
    .flatMap((first) =>
      familyBases(first.id, content)
        .filter((base) => baseClassLevel(base.id, content) <= classLevel)
        .sort((a, b) => baseClassLevel(a.id, content) - baseClassLevel(b.id, content))
        .slice(-1),
    );

// Loot favours the slots the character has empty, only ever holds what its
// class can use, and while it has no weapon a weapon is always one of its
// class. It picks a family, as often as if each had one base, and then one
// of the family's bases that ask for a class level up to `maxClassLevel`
// (on an exploration the top level of the place, in the weekly chest the
// class level; none given: the first base only), so a family with more bases
// drops no more often. `filled` is the set of slots already covered (worn,
// or found earlier in the same hunt); found items are added. `rarityId`
// gives the rarity instead of a roll (the weekly quest chest), and `area`
// the place whose creatures name the affixes (generateItem). With
// `otherClassShare` that share of the items is for another class instead
// (otherClassFamily), once the character has a weapon.
/**
 * @param {number} level
 * @param {Rng} rng
 * @param {Content} content
 * @param {{ rarityBonus?: number, uniqueBonus?: number, rarityPoints?: number, filled?: Set<string>, classId?: string, maxClassLevel?: number, rarityId?: string, area?: Record<string, any> | null, otherClassShare?: number }} [options]
 * @returns {Item}
 */
export function randomItem(level, rng, content, { rarityBonus = 1, uniqueBonus = 1, rarityPoints = 0, filled, classId, maxClassLevel = 1, rarityId, area, otherClassShare = 0 } = {}) {
  /** @type {string} */
  let family;
  let own = true;
  if (filled && classId && !filled.has('weapon')) {
    family = rng.pick(gearLists(classId, content).weapons);
  } else if (classId && otherClassShare > 0 && rng.chance(otherClassShare)) {
    family = otherClassFamily(classId, rng, content);
    own = false;
  } else {
    const weight = content.balance.items.emptySlotWeight;
    family = rng.weighted(firstBases(classId, content), (candidate) => (filled && !filled.has(candidate.slot) ? weight : 1)).id;
  }
  const bases = familyBases(family, content).filter((candidate) => baseClassLevel(candidate.id, content) <= maxClassLevel);
  // Only a real choice draws, so loot without one stays as it was.
  const base = bases.length === 1 ? bases[0] : rng.pick(bases);
  if (own) filled?.add(base.slot);
  return generateItem({ baseId: base.id, level, rarityId: rarityId ?? rollRarity(rng, content, rarityBonus, uniqueBonus, rarityPoints), area }, rng, content);
}

// The family of an item for another class than `classId`: one of the other
// classes, as often each, and a family it uses and `classId` does not, for
// trading it or taking it apart in the Warsztat.
/**
 * @param {string} classId
 * @param {Rng} rng
 * @param {Content} content
 * @returns {string}
 */
function otherClassFamily(classId, rng, content) {
  // A form with another class's gear (gearKey) has its own class's gear for
  // another class's too.
  const other = rng.pick(content.classes.filter((/** @type {{ id: string }} */ cls) => cls.id !== classId)).id;
  const firsts = firstBases(other, content);
  const theirs = firsts.filter((base) => !canUse(base.id, classId, content));
  return rng.pick(theirs.length > 0 ? theirs : firsts).id;
}

// What the scrapper or Jagna pays for `count` pieces at `unit` gold a
// piece: rounded down, so selling one piece at a time never pays more than
// selling them all at once (the author: "Powinno się móc tez sprzedać
// pojedyncze sztuki tego co mam u Zielarki a nie tylko wszystko"); at least
// a coin (every good is worth 2 gold or more a piece, so the coin never
// pays a piece above its worth).
/**
 * @param {number} unit
 * @param {number} count
 * @returns {number}
 */
export const saleGold = (unit, count) => Math.max(1, Math.floor(unit * count + 1e-9));

// Gold from the scrapper: level × goldPerLevel × the rarity's multiplier, and
// for an upgraded item a share of the gold its upgrades cost (sellRefund).
// `bonus`: the share the camp adds to the scrapper's prices (Skup złomu). It
// raises the item's own price only, so an upgrade never pays for itself. An
// item made upgraded in the Warsztat (`crafted`) cost no gold for the
// upgrades it came with, so only those of the Kowadło above them count.
// The Zaklinaczka's stars count the same: the gold of the try that set each
// star, not the tries that failed nor the parts (as the Kowadło's failed
// tries and ore do not count).
// `terms`: the Skup złomu's bonus alone, or with the share of the upgrades'
// gold that comes back (`refund`, the oak's Zwrot za ulepszenia, 3369).
/**
 * @param {Item} item
 * @param {Content} content
 * @param {number | { bonus: number, refund: number }} [terms]
 * @returns {number}
 */
export function sellPrice(item, content, terms = 0) {
  const { bonus, refund } = typeof terms === 'number' ? { bonus: terms, refund: content.balance.upgrades.sellRefund } : terms;
  const rarity = content.raritiesById[item.rarity];
  const price = Math.max(1, Math.round(item.level * content.balance.items.sellGoldPerLevel * rarity.sell * (1 + bonus)));
  // What was paid before its level was changed, at the level it had then: once by the
  // smith, who raises it (`leveled`, forge.js), then by the Pustelnik, who brings it down
  // as often as asked (`lowered`, lowering.js) and after whom the smith raises it no more.
  /** @type {{ level: number, upgrade: number, stars: number }[]} */
  const changes = [...(item.leveled ? [item.leveled] : []), ...(item.lowered ?? [])];
  /** @param {'upgrade' | 'stars'} kind @param {number} count */
  const paidAt = (kind, count) => ({ ...item, level: changes.find((change) => count <= change[kind])?.level ?? item.level });
  let spent = 0;
  for (let target = (item.crafted?.upgrade ?? 0) + 1; target <= (item.upgrade ?? 0); target += 1) spent += itemUpgradeCost(paidAt('upgrade', target), target, content).gold;
  for (let star = 1; star <= Math.min(item.stars ?? 0, maxStars(content)); star += 1) spent += starCost(paidAt('stars', star), star, content).gold;
  return price + Math.round(spent * refund);
}

// When the bag holds more than its places, the scrapper buys the weakest
// items: upgraded ones and those with a gem set in them (Jubilerstwo) last,
// the others by rarity, the lowest first, and within a rarity those the
// class cannot use first, then by level, a new find before an item already
// in the bag (it has an id). Rarity comes before use (a player's report,
// 19.11.2026: a divine armour of another class was sold before every lesser
// item, as the class could not use it; the author: „Tę kapę identyczną zwróć
// graczowi wraz z poprawkami w tej zasadzie”), so an item worth keeping or
// trading goes only when nothing lesser is left.
// An item the owner marked as a favourite (`favorites`, the ids of its
// items; the author, 10.11.2026: "Do tego opcja dodawania do ulubionych, by
// przypadkiem nie rozebrać czegoś na później") is never sold: the weakest of
// the others go in its place, and with no other left the bag stays fuller
// than its places.
// Returns the indices of the items to sell.
/**
 * @param {Item[]} items
 * @param {number} capacity
 * @param {string} classId
 * @param {Content} content
 * @param {Set<unknown>} [favorites]
 * @returns {number[]}
 */
export function bagOverflow(items, capacity, classId, content, favorites = new Set()) {
  const extra = items.length - capacity;
  if (extra <= 0) return [];
  /** @param {Item} item */
  const usable = (item) => (canUse(item.base, classId, content) ? 1 : 0);
  /** @param {Item} item */
  const upgraded = (item) => (item.upgrade > 0 || item.gem ? 1 : 0);
  /** @param {Item} item */
  const kept = (item) => (item.id === undefined ? 0 : 1);
  /** @param {Item} item */
  const rarityOf = (item) => content.rarities.findIndex((/** @type {{ id: string }} */ rarity) => rarity.id === item.rarity);
  return items
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => item.id === undefined || !favorites.has(item.id))
    .sort(
      (a, b) =>
        upgraded(a.item) - upgraded(b.item) ||
        rarityOf(a.item) - rarityOf(b.item) ||
        usable(a.item) - usable(b.item) ||
        itemRank(a.item, content) - itemRank(b.item, content) ||
        kept(a.item) - kept(b.item) ||
        a.index - b.index,
    )
    .slice(0, extra)
    .map(({ index }) => index);
}

// An affix's word in a name: from the creature that named it, and on an item
// found before creatures of the place named affixes, from the affix's own
// creature, or its text (the five resistance suffixes named after no
// creature).
/**
 * @param {Affix} affix
 * @param {string} gender
 * @param {Content} content
 * @returns {string}
 */
function affixWord(affix, gender, content) {
  const { monster = content.affixesById[affix.id].monster, kind } = affix;
  if (monster === undefined) return content.affixesById[affix.id].text;
  const name = content.affixNamesByMonster[monster];
  return kind === 'prefix' ? name.prefix[gender] : name.suffix;
}

/**
 * @param {Item} item
 * @param {Content} content
 * @returns {string}
 */
export function itemName(item, content) {
  // A brotherhood master's gift goes by its own name (brotherhood-book.js).
  const own = item.tale && content.brotherhoodWords?.gifts[item.tale];
  if (own) return own;
  const base = content.basesById[item.base];
  const prefix = item.affixes.find((/** @type {Affix} */ affix) => affix.kind === 'prefix');
  const suffix = item.affixes.find((/** @type {Affix} */ affix) => affix.kind === 'suffix');
  return [prefix && affixWord(prefix, base.gender, content), base.name, suffix && affixWord(suffix, base.gender, content)]
    .filter(Boolean)
    .join(' ');
}

// The stat a property counts as: every resistance is the Odporność na
// magię since #193, also one an item kept from before with its element
// ("resist.fire"), so the stored items need no migration.
/** @param {string} stat */
export const statKey = (stat) => (stat.startsWith('resist.') ? 'resist.magic' : stat);

/**
 * @param {string} stat
 * @param {Content} content
 * @returns {string}
 */
export function propertyName(stat, content) {
  if (stat === 'armor') return word(content, 'Pancerz');
  if (statKey(stat) === 'resist.magic') return word(content, 'Odporność na magię');
  return content.statsById[stat].name;
}

// An item without what was put into it since it was found or made: its
// upgrade on the Kowadło (+N), the Zaklinaczka's stars and her zaklęcie
// żywiołu, and the gem set in it, for "Bez ulepszeń i kamieni" over the
// comparisons. Up to 1.01.2027 the gem and the stars stayed in, so a better
// staff looked worse beside a worn one with a Szmaragd (the author: „jak to
// możliwe, że ten bez ulepszeń jest gorszy? jakość wyższa, poziom wyzszy”).
/**
 * @param {Item} item
 * @returns {Item}
 */
export const bareItem = (item) => ({ ...item, upgrade: 0, stars: 0, gem: null, imbue: null });

// Whether an item has any of that in it, so that taking it off changes its numbers.
/**
 * @param {Item} item
 */
export const isImproved = (item) => (item.upgrade ?? 0) > 0 || (item.stars ?? 0) > 0 || Boolean(item.gem) || Boolean(item.imbue?.element);

// The numbers of an item as it works: upgraded on the Kowadło, with the
// Zaklinaczka's stars, then raised by the gem set in it.
/**
 * @param {Item} item
 * @param {Content} content
 * @returns {Item}
 */
export function upgradedItem(item, content) {
  return withGemBonus(upgradeNumbers(item, content), content);
}

// The numbers of an upgraded item: each level of upgrade adds bonusPerLevel
// of every base number (damage, armor, stats), rounded, and at least
// minGainPerLevel to a weapon's damage and to anything else's armor. An item
// without armor of its own, like a talisman, gets that armor from the
// upgrade alone (the author: "może dawać chociaż +1 do pancerza przy każdym
// ulepszeniu"), so no level of upgrade leaves the numbers as they were.
// Each star of the Zaklinaczka (`stars`) adds bonusPerStar of every base
// number on top (1180 B: „każda gwiazdka +10% wartości przedmiotu”, so five
// stars make +50% beside the +60% of +10), and at least as much as a level.
/**
 * @param {Item} item
 * @param {Content} content
 * @returns {Item}
 */
function upgradeNumbers(item, content) {
  const level = item.upgrade ?? 0;
  const stars = item.stars ?? 0;
  if (!level && !stars) return item;
  const { bonusPerLevel, bonusPerStar = 0, minGainPerLevel } = content.balance.upgrades;
  const factor = 1 + bonusPerLevel * level + bonusPerStar * stars;
  /** @param {number} value */
  const scale = (value) => Math.round(value * factor);
  const least = minGainPerLevel * (level + stars);
  /** @type {Item} */
  const upgraded = { ...item, affixes: item.affixes.map((/** @type {Affix} */ affix) => ({ ...affix, value: scale(affix.value) })) };
  if (item.damage) {
    const min = Math.max(scale(item.damage.min), item.damage.min + least);
    upgraded.damage = { min, max: Math.max(min, scale(item.damage.max), item.damage.max + least) };
  } else {
    upgraded.armor = Math.max(scale(item.armor ?? 0), (item.armor ?? 0) + least);
  }
  if (item.implicit) upgraded.implicit = { ...item.implicit, value: scale(item.implicit.value) };
  return upgraded;
}

// A gem set in an item (Jubilerstwo, jewelcraft.js) raises every number of it
// by the gem's setBonus (538 A: "Kamień podnosi wszystkie statystyki
// przedmiotu o procent"), each by at least 1, as an upgrade adds at least
// something: the damage, the armor, the implicit stat and every affix. A gem
// the game no longer has adds nothing.
/**
 * @param {Item} item
 * @param {Content} content
 * @returns {Item}
 */
function withGemBonus(item, content) {
  const bonus = item.gem ? content.mineralsById[item.gem]?.setBonus : 0;
  if (!bonus) return item;
  /** @param {number} value */
  const raise = (value) => (value > 0 ? value + Math.max(1, Math.round(value * bonus)) : value);
  /** @type {Item} */
  const raised = { ...item, affixes: item.affixes.map((/** @type {Affix} */ affix) => ({ ...affix, value: raise(affix.value) })) };
  if (item.damage) {
    const min = raise(item.damage.min);
    raised.damage = { min, max: Math.max(min, raise(item.damage.max)) };
  }
  if (item.armor) raised.armor = raise(item.armor);
  if (item.implicit) raised.implicit = { ...item.implicit, value: raise(item.implicit.value) };
  return raised;
}

// A gem as an item's card shows it: its name, its bonus and the colour of
// its rarity, with its line on the card and what that line means, shown on a
// tap (the author: "jak kliknę w ten kwarc to powinno mi pokazywać co to
// znaczy", data/professions.json jewelcrafting.texts); null for none, or for
// a gem the game no longer has.
/**
 * @param {string | null | undefined} gemId
 * @param {Content} content
 */
export function gemView(gemId, content) {
  const gem = gemId ? content.mineralsById[gemId] : null;
  if (!gem) return null;
  const words = { gem: gem.name, percent: Math.round(gem.setBonus * 100) };
  const texts = content.jewelcrafting.texts;
  return {
    id: gem.id,
    name: gem.name,
    bonus: gem.setBonus,
    color: content.raritiesById[gem.rarity].color,
    line: say(texts, 'gemLine', 0, words),
    help: say(texts, 'gemHelp', 0, words),
  };
}

/**
 * @param {Content} content
 * @returns {number}
 */
export const maxUpgrade = (content) => content.balance.upgrades.chances.length;

// How many stars of the Zaklinaczka an item at the Kowadło's highest
// upgrade takes (data/settlement.json `ascension`, 1181 A: five); none
// where the game has no Osada.
/**
 * @param {Content} content
 * @returns {number}
 */
export const maxStars = (content) => content.settlement?.ascension?.chances.length ?? 0;

// The price of the try at the `star`-th star (1182 A): goldFactor times the
// gold of the item's last step on the Kowadło (+9 → +10, itemUpgradeCost,
// without the Bractwo's discount), goldGrowth times more for each star
// before it, and the parts of its place in `parts`: 3, 4 and 5 Bursztyny,
// then 2 Krwawniki, then a Gwiezdny odprysk.
/**
 * @param {Item} item
 * @param {number} star
 * @param {Content} content
 * @returns {{ gold: number, part: string, count: number }}
 */
export function starCost(item, star, content) {
  const { goldFactor, goldGrowth, parts } = content.settlement.ascension;
  const last = itemUpgradeCost(item, maxUpgrade(content), content).gold;
  const { part, count } = parts[star - 1];
  return { gold: Math.round(last * goldFactor * goldGrowth ** (star - 1)), part, count };
}

// The price of upgrading to `target`: gold and iron ore, more for a higher
// item level, a rarer item and each level further.
/**
 * @param {Item} item
 * @param {number} target
 * @param {Content} content
 * @returns {{ gold: number, 'iron-ore': number }}
 */
export function itemUpgradeCost(item, target, content) {
  const tuning = content.balance.upgrades;
  const factor = content.raritiesById[item.rarity].budget * tuning.costGrowth ** (target - 1);
  return {
    gold: Math.max(1, Math.round(item.level * tuning.goldPerItemLevel * factor)),
    'iron-ore': Math.max(1, Math.round((tuning.oreBase + item.level * tuning.orePerItemLevel) * factor)),
  };
}

// The chance of an upgrade to `target`, `factor` times as large in a week
// that raises (or lowers) it (upgrade, weeks.js; the week of the try, which
// the server gives), at most certain.
/**
 * @param {number} target
 * @param {Content} content
 * @param {number} [factor]
 * @returns {number}
 */
export const upgradeChance = (target, content, factor = 1) => {
  const chance = content.balance.upgrades.chances[target - 1];
  return factor === 1 ? chance : Math.min(1, chance * factor);
};

// A Kowadło price with `discount` of its gold off, at least one gold.
/**
 * @param {{ gold: number, 'iron-ore': number }} cost
 * @param {number} discount
 */
const discounted = (cost, discount) => (discount > 0 ? { ...cost, gold: Math.max(1, Math.round(cost.gold * (1 - discount))) } : cost);

// The materials an upgrade to `target` also takes from materialFrom on (the
// author: "Wyższe ulepszenia biorą też materiał rzadkości przedmiotu"):
// pieces of materials of the item's rarity, any of them added up (481 B:
// piecesOfRarity in crafting.js), 1 piece at materialFrom and one more at
// every level after it; null below it.
/**
 * @param {Item} item
 * @param {number} target
 * @param {Content} content
 * @returns {{ rarity: string, count: number } | null}
 */
export function upgradeMaterials(item, target, content) {
  const from = content.balance.upgrades.materialFrom;
  return target >= from ? { rarity: item.rarity, count: target - from + 1 } : null;
}

// From breakFrom on, a failed upgrade may also break the item.
/**
 * @param {number} current
 * @param {Content} content
 * @returns {number}
 */
export function breakChance(current, content) {
  const tuning = content.balance.upgrades;
  return current >= tuning.breakFrom ? tuning.breakChance : 0;
}

// One try at the next level, with the server's random numbers. A failure takes
// the payment and one level (none below +0), and from breakFrom on may break
// the item instead. `warded`: a Zwój ochronny from the Warsztat lies on the
// Kowadło, and a break is a failure (`saved`), with its lost level too.
// `steady`: a Zwój utrwalenia lies there, and a failure keeps the level
// (`kept`; the author's of 4.11.2026). The draws are the same either way.
// `week`: the factor of the week's upgrade chance (upgradeChance).
/**
 * @param {Item} item
 * @param {Rng} rng
 * @param {Content} content
 * @param {{ warded?: boolean, steady?: boolean, week?: number }} [options]
 * @returns {{ result: string, upgrade: number, kept?: boolean, saved?: boolean }}
 */
export function rollUpgrade(item, rng, content, { warded = false, steady = false, week = 1 } = {}) {
  const current = item.upgrade ?? 0;
  if (rng.chance(upgradeChance(current + 1, content, week))) return { result: 'success', upgrade: current + 1 };
  const kept = steady && current > 0;
  const failure = { result: 'failure', upgrade: kept ? current : Math.max(0, current - 1), ...(kept && { kept: true }) };
  if (rng.chance(breakChance(current, content))) return warded ? { ...failure, saved: true } : { result: 'broken', upgrade: current };
  return failure;
}

// What the item card shows about upgrading: the level, the highest one the
// Kowadło allows (`cap`, its level), and the next level with its price,
// chances and the item's numbers after it. With the character's `stock` of
// materials, the materials the next level takes come as the pages show
// them: the pieces held and those it would take (rarityNeedView).
// `discount`: the share of the gold the Bractwo Kowali takes off (590), the
// ore and the materials as they are. `week`: the factor of the week's
// upgrade chance (upgradeChance).
/**
 * @param {Item} item
 * @param {number} cap
 * @param {Content} content
 * @param {Record<string, number> | null} [stock]
 * @param {number} [discount]
 * @param {number} [week]
 */
export function upgradeView(item, cap, content, stock = null, discount = 0, week = 1) {
  const level = item.upgrade ?? 0;
  const max = maxUpgrade(content);
  const reach = Math.min(cap, max);
  const target = level + 1;
  const need = target <= reach ? upgradeMaterials(item, target, content) : null;
  return {
    level,
    cap: reach,
    max,
    next:
      target <= reach
        ? {
            level: target,
            cost: discounted(itemUpgradeCost(item, target, content), discount),
            materials: need && stock ? rarityNeedView(stock, need, content) : need,
            chance: upgradeChance(target, content, week),
            breakChance: breakChance(level, content),
            properties: itemProperties({ ...item, upgrade: target }, content),
          }
        : null,
  };
}

/**
 * @param {Item} raw
 * @param {Content} content
 * @returns {string[]}
 */
export function itemProperties(raw, content) {
  return propertyParts(upgradedItem(raw, content), raw, content).map(({ text, rest }) => text + rest);
}

// The lines of an item's numbers on its card when a gem is set in it (906 B;
// the author: „Niech pokazują itemki bazowe statystyki i obok w kolorze
// oprawionego kamienia zmienione statystyki”): each line as it reads without
// the gem, cut where its number ends (`text`, then `rest`), and `gem`, what
// the gem adds to that number, which the card writes in brackets in between,
// in the gem's colour: "Obrażenia: 58–90 (+6–9) (fizyczne)", "Percepcja: +26
// (+3)" (#518; a gracz's idea the author passed on, 19.12.2026: „najlepiej
// pokazywać ile dodaje oprawianie a nie sumę”; before, the brackets held the
// sum, "+163 (+204)"). `gem` is null in a line the gem leaves as it is, like
// the Zaklinaczka's zaklęcie żywiołu. The lines are itemProperties' own, in
// its order; short lists and the comparisons keep those, with the gem
// counted.
/**
 * @param {Item} raw
 * @param {Content} content
 * @returns {{ text: string, gem: string | null, rest: string }[]}
 */
export function gemProperties(raw, content) {
  const plain = upgradeNumbers(raw, content);
  // The same lines from the same item, so one by one they match.
  const gemmed = propertyParts(withGemBonus(plain, content), raw, content);
  return propertyParts(plain, raw, content).map(({ text, number, rest }, index) => {
    const raised = gemmed[index].number;
    return { text, gem: number !== null && raised !== null && raised !== number ? gemAdds(number, raised) : null, rest };
  });
}

// What a gem adds to a line's number, from the number without it and with
// it, as the card writes it: "+3" from "+26" and "+29", "+6–9" from "58–90"
// and "64–99" (each end of a range by itself), "+1" from "9–14" and "10–15"
// (both ends by as much).
/**
 * @param {string} plain
 * @param {string} raised
 * @returns {string}
 */
function gemAdds(plain, raised) {
  const before = (plain.match(/\d+/g) ?? []).map(Number);
  const after = (raised.match(/\d+/g) ?? []).map(Number);
  if (before.length === 0 || before.length !== after.length) return raised;
  const adds = after.map((value, index) => value - before[index]);
  return `+${adds.every((value) => value === adds[0]) ? adds[0] : adds.join('–')}`;
}

// What each line of an item's numbers counts as for a gear key whose form
// counts a stat as another (`as`, 988; statAsOf in gear.js): the name of
// that other stat on a line of the stat counted so ("Siła" on the
// Intelekt of a Wielki Inkwizytor's helmet), null on any other line, one
// for one with itemProperties and gemProperties; null for an item with no
// such line. Its card says so beside the line (a gracz at level 86,
// 26.11.2026: the helmet's „Intelekt: +70 (+81)” did not tell that its
// Intelekt is the character's Siła).
/**
 * @param {Item} raw
 * @param {string} key A gear key (gearKey in gear.js).
 * @param {Content} content
 * @returns {(string | null)[] | null}
 */
export function propertiesAs(raw, key, content) {
  const counted = statAsOf(key, content);
  if (Object.keys(counted).length === 0) return null;
  const lines = propertyParts(upgradedItem(raw, content), raw, content).map(({ stat }) => {
    const to = stat ? counted[stat] : undefined;
    return to ? content.statsById[to].name : null;
  });
  return lines.some(Boolean) ? lines : null;
}

// Marks the end of a line's number while the line is written from its
// template (propertyParts), which can put words after it: a character no
// text of the game has.
const NUMBER_END = '\u0000';

// The lines of `item`'s numbers as its card writes them (its numbers already
// upgraded, and raised by its gem or not; `raw`, the item as kept, tells its
// own armor from the armor an upgrade gives), each cut where its number ends:
// `text` up to there and `rest` after it, with `number`, the number as the
// line writes it, or null in a line no gem raises, and `stat`, what the
// line gives ("intellect", "armor", "resist.magic"), or null for its damage
// and its zaklęcie żywiołu's share.
/**
 * @param {Item} item
 * @param {Item} raw
 * @param {Content} content
 * @returns {{ text: string, number: string | null, rest: string, stat: string | null }[]}
 */
function propertyParts(item, raw, content) {
  /** @type {{ text: string, number: string | null, rest: string, stat: string | null }[]} */
  const parts = [];
  /**
   * @param {string} line
   * @param {string | null} number
   * @param {string | null} [stat]
   */
  const add = (line, number, stat = null) => {
    const [text, rest = ''] = line.split(NUMBER_END);
    parts.push({ text, number, rest, stat });
  };
  if (item.damage) {
    const { min, max } = item.damage;
    const base = content.basesById[item.base];
    const kind =
      base.category === 'physical' ? word(content, 'fizyczne') : word(content, 'magiczne, {element}', { element: content.elementsById[item.element].name });
    add(word(content, 'Obrażenia: {min}–{max} ({kind})', { min, max: `${max}${NUMBER_END}`, kind }), `${min}–${max}`);
    // Its zaklęcie żywiołu right under it (#342): the element's extra
    // damage on top of every blow, which no gem raises.
    const imbued = item.imbue?.element ? content.elementsById[item.imbue.element] : null;
    if (imbued) add(`${imbued.damage}: +${Math.round(imbueShare(item, content) * 100)}%`, null);
  }
  // An item's own armor comes first; the armor an upgrade gives an item
  // without any, like a talisman, after its stats.
  const armor = item.armor ? word(content, 'Pancerz: +{armor}', { armor: `${item.armor}${NUMBER_END}` }) : null;
  if (armor && raw.armor) {
    add(armor, `+${item.armor}`, 'armor');
    // Its own Odporność na magię right under it (baseResist).
    const resist = baseResist(item, content);
    if (resist) add(word(content, 'Odporność na magię: +{resist}', { resist: `${resist}${NUMBER_END}` }), `+${resist}`, 'resist.magic');
    // Its zaklęcie żywiołu right under it (#342): the element's resistance,
    // which a gem raises with the piece's own Odporność na magię.
    const imbued = elementResistOf(item, content);
    if (imbued) add(`${content.elementsById[/** @type {string} */ (item.imbue?.element)].resist}: +${imbued}${NUMBER_END}`, `+${imbued}`);
  }
  for (const { stat, value } of [...(item.implicit ? [item.implicit] : []), ...item.affixes]) {
    add(`${propertyName(stat, content)}: +${value}`, `+${value}`, stat);
  }
  if (armor && !raw.armor) add(armor, `+${item.armor}`, 'armor');
  return parts;
}

// The item's numbers one by one, for setting it beside another: its damage
// by the average of its range, then its armor and each stat (an item's own
// armor and Odporność na magię, its implicit and its affixes added up by
// stat).
/**
 * @param {Item} raw
 * @param {Content} content
 * @returns {{ id: string, label: string, value: number, text: string }[]}
 */
export function itemLines(raw, content) {
  const item = upgradedItem(raw, content);
  /** @type {{ id: string, label: string, value: number, text: string }[]} */
  const lines = [];
  if (item.damage) {
    lines.push({ id: 'damage', label: word(content, 'Obrażenia'), value: (item.damage.min + item.damage.max) / 2, text: `${item.damage.min}–${item.damage.max}` });
  }
  /** @type {Map<string, number>} */
  const stats = new Map(item.armor ? [['armor', item.armor]] : []);
  const resist = baseResist(item, content);
  if (resist) stats.set('resist.magic', resist);
  for (const { stat, value } of [...(item.implicit ? [item.implicit] : []), ...item.affixes]) {
    const key = statKey(stat);
    stats.set(key, (stats.get(key) ?? 0) + value);
  }
  for (const [stat, value] of stats) lines.push({ id: stat, label: propertyName(stat, content), value, text: `+${value}` });
  // The zaklęcie żywiołu (#342): a weapon's extra damage of its element, an
  // armour piece's resistance to it, each a line of its own by the element.
  const element = item.imbue?.element ? content.elementsById[item.imbue.element] : null;
  if (element && item.damage) {
    const percent = Math.round(imbueShare(item, content) * 100);
    lines.push({ id: `imbue.damage.${element.id}`, label: element.damage, value: percent, text: `+${percent}%` });
  }
  const resisted = elementResistOf(item, content);
  if (element && resisted) lines.push({ id: `imbue.resist.${element.id}`, label: element.resist, value: resisted, text: `+${resisted}` });
  return lines;
}

// Higher rarity first, then higher level: used to pick the best find of a hunt.
/**
 * @param {Item} item
 * @param {Content} content
 * @returns {number}
 */
export function itemRank(item, content) {
  return content.rarities.findIndex((/** @type {{ id: string }} */ rarity) => rarity.id === item.rarity) * 1000 + item.level;
}

// Finds that go straight into empty slots: for each slot nothing is worn in,
// the best item found for it that the class can use, and, with the class
// level given, that the level lock lets the character wear (levelFits, by
// the higher of `level` and the class level). Returns their indices in
// `items`, in order.
/**
 * @param {Item[]} equipped
 * @param {Item[]} items
 * @param {Content} content
 * @param {string | null} [classId]
 * @param {number} [classLevel]
 * @param {number} [level] The character's level.
 * @returns {number[]}
 */
export function autoEquip(equipped, items, content, classId, classLevel, level = classLevel) {
  const worn = new Set(equipped.map((item) => item.slot));
  /** @type {Map<string, number>} */
  const best = new Map();
  const tooHigh = (/** @type {Item} */ item) => classLevel !== undefined && !levelFits(item, Math.max(level ?? 0, classLevel), content);
  items.forEach((item, index) => {
    if (worn.has(item.slot) || (classId && !canUse(item.base, classId, content, classLevel)) || tooHigh(item)) return;
    const chosen = best.get(item.slot);
    if (chosen === undefined || itemRank(item, content) > itemRank(items[chosen], content)) best.set(item.slot, index);
  });
  return [...best.values()].sort((a, b) => a - b);
}

// `upgradeCap`: the level of the camp's Kowadło, for the upgrade part of the
// item card; left out where the card cannot upgrade (a report). `materials`:
// the character's stock, which pays for the upgrades (upgradeView);
// `anvilWeek`, the factor of the week's upgrade chance.
/**
 * @param {Item} item
 * @param {Content} content
 * @param {{ sellBonus?: number | { bonus: number, refund: number }, upgradeCap?: number, materials?: Record<string, number> | null, anvilDiscount?: number, anvilWeek?: number }} [options]
 */
export function itemView(item, content, { sellBonus = 0, upgradeCap, materials = null, anvilDiscount = 0, anvilWeek = 1 } = {}) {
  const rarity = content.raritiesById[item.rarity];
  const classIds = baseClasses(item.base, content);
  const family = baseFamily(content.basesById[item.base]);
  const wearers = classIds ? gearWearers(family, content) : null;
  const classLevel = baseClassLevel(item.base, content);
  // Its Tier, as the Encyklopedia sorts the bases (encyclopedia.json:
  // "Tier III" from class level 25), on the card (the author: "Mozesz
  // dopisywać Tiery do przedmiotów").
  const tier = content.encyclopedia.tiers.findLast((/** @type {{ classLevel: number }} */ one) => one.classLevel <= classLevel);
  const gem = gemView(item.gem, content);
  const wearFrom = wearLevelFor(item.level ?? 1, content);
  const roll = itemRoll(item, content);
  return {
    name: itemName(item, content),
    base: item.base,
    // Its kind (the base's family), which a form's gear names (gearLists,
    // 988), for what the pages say the character can wear.
    family,
    slot: item.slot,
    slotName: content.slotsById[item.slot].name,
    level: item.level,
    tier: tier?.name ?? null,
    upgrade: item.upgrade ?? 0,
    // The Zaklinaczka's stars (ascension.js), which its numbers include;
    // the page writes them after its upgrade, "+10 ★★".
    ...(item.stars > 0 && { stars: item.stars }),
    rarity: rarity.id,
    rarityName: rarity.name,
    color: rarity.color,
    properties: itemProperties(item, content),
    // How high its main number, the first of its properties, was drawn.
    ...(roll === null ? {} : { roll: Math.round(roll * 100) / 100 }),
    lines: itemLines(item, content),
    // Its numbers without what was put into it (bareItem), for the box "Bez
    // ulepszeń i kamieni" over the comparisons a page draws itself: the
    // Targowisko's cards and a companion's page (a player through the
    // author, 15.12.2026); only for an item with something in it, so the
    // pages know by them where the box stands.
    ...(isImproved(item) ? { bareLines: itemLines(bareItem(item), content) } : {}),
    // null: any class can use it.
    classIds,
    classNames: classIds && classIds.map((id) => content.classesById[id].name),
    // The forms that wear its kind beside those classes, and the forms of
    // those classes that no longer do (gearWearers, 988), for its card's
    // "Dla klas" and "Nie dla".
    ...(wearers?.forms.length ? { formNames: wearers.forms.map((id) => content.evolutionsById[id].name) } : {}),
    ...(wearers?.without.length ? { exceptNames: wearers.without.map((id) => content.evolutionsById[id].name) } : {}),
    // The class level it is worn from by its Tier, wherever it came from, or
    // null when it asks for none.
    classLevel: classLevel > 1 ? classLevel : null,
    // The level, of the character or of its class, whichever is higher, it
    // is worn from by its own level (the level lock, wearLevelFor), or null
    // when it asks for none.
    wearLevel: wearFrom > 1 ? wearFrom : null,
    price: sellPrice(item, content, sellBonus),
    // The gem set in it in Jubilerstwo, which its numbers above include, and
    // its numbers without the gem and with it, which its card writes side by
    // side (gemProperties, 906 B).
    ...(gem ? { gem, gemProperties: gemProperties(item, content) } : {}),
    // A gem that waits for the character's return from an exploration to go
    // in (src/server/jewelcraft.js), not in its numbers till then.
    ...(item.pendingGem && content.mineralsById[item.pendingGem] ? { pendingGem: gemView(item.pendingGem, content) } : {}),
    // Got in a Wymiana, or from another character through the Skrzynia
    // Konta: worn from its own level on (src/server/inventory.js).
    ...(item.traded ? { traded: true } : {}),
    ...(item.chest ? { chest: true } : {}),
    // Bound to the account (#418, since #453 not to the character): made in
    // a Profession, or worn once by a character or a companion. It stays
    // with the account for good: no Wymiana, Targowisko or Skrzynia Gildii,
    // but the Skrzynia Konta (requireUnbound in src/server/characters.js);
    // its card says so.
    ...(item.bound ? { bound: true } : {}),
    // Raised one rarity step by the Kowal in the Osada, or to its owner's
    // level, each of which he does once per item (src/server/forge.js): its
    // card says so, to a buyer on the Targowisko too (the author, 12.11.2026).
    // And brought down by the Pustelnik (lowering.js), after whom the Kowal
    // raises its level no more.
    ...(item.raised ? { raised: true } : {}),
    ...(item.leveled ? { leveled: true } : {}),
    ...(item.lowered ? { lowered: true } : {}),
    // Won at the Koło Fortuny (casino.js): bound for good, for the Komora
    // Czasu too, as its card says.
    ...(item.wheel ? { wheel: true } : {}),
    // What the Zaklinaczka in the Osada can do with it, for the card's way
    // to her (the author: „Zrób też zaklinanie w plecaku (niech przenosi do
    // Zaklinaczki)”): reforge an affix of an item that has them, enchant
    // an element into the slots her zaklęcie żywiołu takes, and set a star
    // in an item at +10 with stars still to take.
    enchant: {
      reforge: (item.affixes?.length ?? 0) > 0,
      imbue: imbuable(item, content),
      stars: (item.upgrade ?? 0) >= maxUpgrade(content) && (item.stars ?? 0) < maxStars(content),
    },
    ...(upgradeCap === undefined ? {} : { anvil: upgradeView(item, upgradeCap, content, materials, anvilDiscount, anvilWeek) }),
  };
}
