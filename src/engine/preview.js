// @ts-check
// Numbers for the stats screen: the character's combat values and what each
// stat gives in them now. Chances and reductions are measured against an
// opponent of the character's own level.

import { challengeAt, isPowered, isWise, playerCombatant } from './combatant.js';
import { coreEffects } from './core.js';
import { evolutionOf } from './evolutions.js';
import { gearKey } from './gear.js';
import { armorPierce, armorPierceShare, cappedChance, critChance, hpGrowth, reduction, weaponSpell } from './formulas.js';
import { itemLines, upgradedItem } from './items.js';
import { regenPerMinute } from './progression.js';
import { sideStats } from './side-stats.js';
import { learnedSkills } from './skills.js';
import { givenParts, statGivesOf } from './stat-gives.js';
import { computeStats } from './stats.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {Record<string, any>} Character A character, as its row keeps it. */
/** @typedef {Record<string, any>} Item An item, as items.js makes it. */
/**
 * @typedef {{ damageMin: number, damageMax: number, damage: number, reduction: number, dodge: number, crit: number, effectResist: number,
 *   speed: number, maxHp: number, hpGrowth: number, mana: number, regen: number, recovery: number, ownRecovery: number, plain: number, skillPower: number, potions: number, magicResist: number, armorPierce: number,
 *   spell: number, critPower: number, wisdomForce: number, summonForce: number, calls: number, healing: number, shield: number, guard: number, coreAttack: number, coreToughness: number, form: number }} CombatValues
 */
/** @typedef {'damage' | 'plain' | 'skillPower' | 'wisdomForce' | 'summonForce' | 'reduction' | 'dodge' | 'armorPierce' | 'crit' | 'critPower' | 'effectResist' | 'speed' | 'maxHp' | 'mana' | 'regen' | 'recovery' | 'potions'} ValueKey */
/** @typedef {ValueKey | 'resist' | 'resources' | 'professionXp'} ShareKey */

/**
 * @param {Character} character
 * @param {Item[]} equipped
 * @param {Content} content
 * @returns {CombatValues}
 */
export function combatValues(character, equipped, content) {
  const balance = content.balance;
  const tuning = balance.combat;
  const unit = playerCombatant(/** @type {any} */ ({ character, equipped, name: '' }), content);
  const { totals } = computeStats(character, equipped, content);
  const level = character.level;
  const scale = unit.damageScale;
  // With the damage bonus the Rdzeń's Artefakty give (core.js).
  const bonus = 1 + (unit.damageBonus ?? 0);
  // A magic weapon's blows strike harder (weaponSpell): the numbers shown
  // have it in; `damage`, their middle for the Moc, does not (`spell`).
  const spell = weaponSpell(unit, balance);
  return {
    damageMin: Math.round(unit.weapon.min * scale * bonus * spell),
    damageMax: Math.round(unit.weapon.max * scale * bonus * spell),
    damage: ((unit.weapon.min + unit.weapon.max) / 2) * scale * bonus,
    reduction: reduction(unit.armor, level, balance),
    dodge: cappedChance(unit.dodgeRating, level, tuning.dodgeCap, balance),
    // Przebicie pancerza from the same rating (1588 B, formulas.js).
    armorPierce: armorPierce(unit, level, balance),
    crit: critChance(unit, level, balance),
    // How much stronger its critical blows are than a plain one, with what
    // its Percepcja adds.
    critPower: tuning.critMultiplier - 1 + (unit.critPower ?? 0),
    effectResist: cappedChance(unit.willRating, level, tuning.willCap, balance),
    speed: unit.speed,
    maxHp: unit.maxHp,
    // What its level multiplies the HP by, as the creatures' blows (formulas.js):
    // no strength of its own, so the Moc leaves it out.
    hpGrowth: hpGrowth(level, balance),
    mana: unit.maxMana,
    regen: regenPerMinute(unit.maxHp, totals.vitality, content),
    recovery: unit.recovery,
    ownRecovery: ownRecovery(unit, level, content),
    // The strength of the blows without a skill and of the skills, by what a
    // side Siła and a side Intelekt give (stat-gives.js), and the evolution
    // skills' from the evolution's stat (986 B).
    plain: unit.plainPower ?? 1,
    skillPower: unit.skillPower ?? 1,
    // The share more the healing and mana potions restore, from Mądrość.
    potions: unit.potionBonus ?? 0,
    // The Odporność na magię (#193) as the share of magic damage it takes
    // away.
    magicResist: reduction(unit.magicResist, level, balance),
    // How many times harder its weapon's blows strike in a fight: the
    // spells' power of a magic weapon (spellPower, 1689 A), 1 for another,
    // for the Moc (1712 A).
    spell,
    // The share more its Mądrość gives its skills' heals and shields.
    wisdomForce: unit.wisdomForce ?? 0,
    // How much harder its summons strike by its mana or its Percepcja.
    summonForce: unit.summonForce ?? 0,
    // What the Moc counts beside them (exactPower): that share where the
    // unit has a heal or a shield to strengthen, the damage its mana shield
    // holds and its summons out of mana take, what the Rdzeń gives that none
    // of the numbers above shows, and how much its form's skills and trait
    // add.
    healing: healingForce(unit),
    shield: manaShield(unit),
    guard: summonGuard(unit),
    calls: summonBlows(unit, content),
    coreAttack: coreAttack(unit, content),
    coreToughness: coreToughness(unit),
    form: formPower(character.evolution, character.classId, content),
  };
}

// The share of its missing HP a unit gets back after a won fight over what
// everybody of the level does. That goes from 30% down to 15% at the level
// the explorations get harder from (balance.challenge): counted whole, it
// took 3 to 5% off a character's Moc at its 10th level.
/**
 * @param {{ recovery?: number }} unit
 * @param {number} level
 * @param {Content} content
 */
export const ownRecovery = (unit, level, content) =>
  Math.max(0, (unit.recovery ?? 0) - (challengeAt(level, content)?.recoveryAfterFight ?? content.balance.hunt.recoveryAfterFight));

// The share more its Mądrość gives a unit's heals and shields, where it has
// one to strengthen.
/** @param {{ wisdomForce?: number, skills?: { params?: Record<string, any> }[] }} unit */
export const healingForce = (unit) => ((unit.skills ?? []).some(({ params }) => isWise(params)) ? (unit.wisdomForce ?? 0) : 0);

// The damage a unit's mana shields hold in a fight, each once a fight
// (Osłona many and those that grow out of it: the share of the maximum mana
// it takes times what it makes of a point); 0 without one.
/** @param {{ maxMana: number, maxHp: number, skills?: { params?: Record<string, any> }[] }} unit */
export const manaShield = (unit) =>
  (unit.skills ?? []).reduce((sum, { params }) => sum + (params?.pool && params.ratio && !params.hpFrom ? Math.min(params.pool * params.ratio * unit.maxMana, params.most ? params.most * unit.maxHp : Infinity) : 0), 0);

// The HP of a unit's summons called out of its mana (`hpFrom`: the Arkanista's
// line and the Stwórca Żywiołów), as much of it as a fight takes (the author,
// 26.12.2026, of a Druid whose Artefakt of Mana „nie zmieni Mocy”: „artefakt
// zwiekszajacy mane (od ktorej zalezy chocby HP przywolancow) nie zwiekszy
// jego Mocy co brzmi jak błąd”). A summon stands for a few moves only, so the
// foes take off about 0.7 of its summoner's HP at the most: an Arkanista's
// Żywiołak falls and each point of its HP counts, while a Druid's ent, which
// has 75% of the Druid's HP besides (`summonLife`), mostly goes away whole.
// So the more HP it has, the less every further point is worth, and none is
// worth nothing. Measured on duels, elites, groups and parties of four with
// half as much mana again: the Moc rises as the strength does, by 4% for the
// Arkanista and by 1 to 2% for the forms after it. The other summons have a
// share of their summoner's HP, which the Moc counts already.
const SUMMON_TAKES = 0.7;
/** @param {{ maxMana?: number, maxHp: number, feat?: Record<string, any> | null, skills?: { params?: Record<string, any> }[] }} unit */
export function summonGuard(unit) {
  const most = SUMMON_TAKES * unit.maxHp;
  if (!(most > 0)) return 0;
  // Their trait's share more HP and their summoner's life, as combat.js
  // gives them.
  const grove = unit.feat?.kind === 'arcana' || unit.feat?.summonPower ? unit.feat : null;
  const life = (grove?.summonLife ?? 0) * unit.maxHp;
  const each = (unit.skills ?? [])
    .flatMap(({ params }) => (params?.hpFrom === 'mana' ? (params.pack ?? [params]).map((/** @type {Record<string, any>} */ one) => one.hp ?? params.hp ?? 0) : []))
    .filter((share) => share > 0)
    .map((share) => (unit.maxMana ?? 0) * share * (1 + (grove?.summonHp ?? 0)) + life)
    // As many as may stand at once.
    .sort((a, b) => b - a)
    .slice(0, unit.feat?.summons ?? 1);
  return each.reduce((sum, hp) => sum + most * (1 - Math.exp(-hp / most)), 0);
}

// How many times harder a unit strikes for what its mana or its Percepcja
// adds to its summons' blows (summonForceOf): by the part of its strength in
// duels that hangs on them without it (`calls` in data/form-power.json,
// measured by the tool that weighs the forms), where it has a skill that
// calls them.
/**
 * @param {{ summonForce?: number, evolution?: string | null, skills?: { kind?: string }[] }} unit
 * @param {Content} content
 */
export const summonBlows = (unit, content) =>
  1 + ((unit.skills ?? []).some(({ kind }) => kind === 'summon') ? (content.formCalls?.[unit.evolution ?? ''] ?? 0) * (unit.summonForce ?? 0) : 0);

// What the Rdzeń gives in a fight that no other number shows: how many times
// more its Przebicia, its Głębokie rany and the abilities of its large
// Artefakty make of the attack, and Wysysanie, Osłona Rdzenia and Drugi
// oddech of the toughness; 1 without them. Until 26.12.2026 the Moc knew none
// of them, so the simplified mode said of each that it „nie zmieni Mocy”.
// Each by its share of the strength in duels of all the forms of the first
// three evolutions (tools/form-power.mjs' yardstick): 15% of Przebicie adds
// 3 to 4% of Moc to those who strike so, 5% of Wysysanie 1.4%, a shield or
// a second breath of 10% about 4 and 3%, the first move or a sure critical
// blow 1%. Wola alone changed none of them, so the Moc does not count it.
const CORE_ATTACK = { armorPierce: 0.42, magicPierce: 0.56, wound: 0.02, firstStrike: 0.023, openingCrit: 0.024, firstSure: 0.005 };
const CORE_TOUGHNESS = { lifesteal: 0.55, shield: 0.8, rally: 0.55 };
/**
 * @param {Record<string, any>} unit
 * @param {Content} content
 * @returns {number}
 */
export function coreAttack(unit, content) {
  let more = CORE_ATTACK.wound * (unit.wound ?? 0);
  if (unit.firstStrike) more += CORE_ATTACK.firstStrike;
  if (unit.openingCrit) more += CORE_ATTACK.openingCrit;
  if (unit.firstSure) more += CORE_ATTACK.firstSure;
  if (unit.coreArmorPierce || unit.coreMagicPierce) {
    const { physical, magical } = blowKinds(unit, content);
    more += CORE_ATTACK.armorPierce * (unit.coreArmorPierce ?? 0) * physical + CORE_ATTACK.magicPierce * (unit.coreMagicPierce ?? 0) * magical;
  }
  return 1 + more;
}
/** @param {Record<string, any>} unit */
export const coreToughness = (unit) => 1 + CORE_TOUGHNESS.lifesteal * (unit.lifesteal ?? 0) + CORE_TOUGHNESS.shield * (unit.openingShield ?? 0) + CORE_TOUGHNESS.rally * (unit.rally ?? 0);

// What part of a unit's own blows are physical and what part magical: the
// plain ones by its weapon (`plainShare`), the rest by its skills that
// strike, each as often. A summon's blows are neither, as no Przebicie of
// its summoner works in them.
/**
 * @param {Record<string, any>} unit
 * @param {Content} content
 */
function blowKinds(unit, content) {
  const own = unit.weapon.category === 'physical' ? 1 : 0;
  const skills = (unit.skills ?? []).filter((/** @type {{ kind?: string, params?: Record<string, any> }} */ one) => one.kind === 'summon' || isPowered(one.params));
  if (skills.length === 0) return { physical: own, magical: 1 - own };
  const plain = content.plainShare ?? 0.5;
  const each = (1 - plain) / skills.length;
  let [physical, magical] = [plain * own, plain * (1 - own)];
  for (const { kind, params } of skills) {
    if (kind === 'summon') continue;
    if ((params.category ?? unit.weapon.category) === 'physical') physical += each;
    else magical += each;
  }
  return { physical, magical };
}

// How many times stronger a character's skills and trait make it than its
// numbers alone say (data/form-power.json, measured by tools/form-power.mjs):
// its form's, and before the first evolution the skills of its class, both
// by one yardstick, the same character without them. Until 23.12.2026 a
// class had no number and each form's was counted over its class's: between
// two characters of other classes at level 40 the higher Moc then told the
// winner of 58 pairs in 100, with the classes' numbers of 78 to 90. The rise
// of the Moc at the first evolution is as it was, the form's number over
// the class's. A form the data does not know counts as its class.
/**
 * @param {string | null | undefined} evolutionId
 * @param {string} classId
 * @param {Content} content
 * @returns {number}
 */
export const formPower = (evolutionId, classId, content) => (evolutionId ? content.formPower?.[evolutionId] : undefined) ?? content.classPower?.[classId] ?? 1;

// The few numbers the sliders of the points show at their foot (the server's
// previewPoints): the HP, the middle of the blow, the armour and the mana.
/**
 * @param {Character} character
 * @param {Item[]} equipped
 * @param {Content} content
 * @returns {{ id: 'maxHp' | 'damage' | 'armor' | 'mana', value: number }[]}
 */
export function pointValues(character, equipped, content) {
  const { damage, spell, maxHp, mana } = combatValues(character, equipped, content);
  const { armor } = playerCombatant(/** @type {any} */ ({ character, equipped, name: '' }), content);
  return [
    { id: 'maxHp', value: Math.round(maxHp) },
    { id: 'damage', value: Math.round(damage * spell) },
    { id: 'armor', value: Math.round(armor) },
    { id: 'mana', value: Math.round(mana) },
  ];
}

// Moc, the simplified mode's one number (1690 A, 1691, 1692 B, 1698 A; the
// author, 12.12.2026: „Moze zastąpić wtedy widok statystyk widokiem "Mocy
// przedmiotu" albo czegoś takiego co będzie jakoś tam obliczane”): how
// strong the character is in a fight, from its combat values. The attack:
// the average blow with its crits, how often it moves and the strength of
// its form's skills, a magic weapon's spells as much harder as they strike
// in a fight (`spell`, 1712 A). The toughness: its HP against the share of
// damage it takes, half the blows past the armour and the dodge, half past
// the magic resistance, which no dodge escapes (1712 A: „unik zmniejsza w
// Mocy tylko ciosy bronią”). Moc is their geometric mean, so twice the
// attack adds as much as twice the toughness. The same for a companion
// (companionPower in companions.js), from its own numbers. Since 23.12.2026
// (the author: „żeby w nim wszystko działało i Moc też się dobrze liczyła”)
// a mana shield counts as the HP it is in a fight, and the skills and the
// trait of the form as much as they add (`form`): without them a Mag who
// became an Arkanista, whose summons do its work, saw its Moc fall by a
// fifth, and no evolution raised anybody's. And every point counts by what
// it gives (stat-gives.js): the plain blows by their share of a character's
// blows and the skills by the rest (`plain` in data/form-power.json, measured
// with the forms' numbers), the heals, the HP that comes back after a won
// fight and the potions a little, as they work outside a duel or in a part
// of the fights alone. Since 26.12.2026 also the HP of the summons called out
// of mana (`guard`: summonGuard) and what the Rdzeń gives beside the numbers
// (`coreAttack`, `coreToughness`).
/**
 * @param {Pick<CombatValues, 'damage' | 'crit' | 'speed' | 'skillPower' | 'reduction' | 'magicResist' | 'dodge' | 'maxHp'> & { plain?: number, hpGrowth?: number, spell?: number, critPower?: number, calls?: number, healing?: number, ownRecovery?: number, potions?: number, shield?: number, guard?: number, coreAttack?: number, coreToughness?: number, form?: number }} values
 * @param {Content} content
 * @returns {number}
 */
export function powerOf(values, content) {
  return Math.round(exactPower(values, content));
}

// How much of the toughness the stronger heals, the HP back after a fight and
// the stronger potions are, each by its own share: from explorations fought
// with points of Mądrość and with as many of the main stat (23.12.2026).
// The HP back after a fight wins none, so it weighs about as much as the
// others: at its full share an Artefakt of „Leczenie po walce” added almost
// as much Moc as one of „Obrażenia”, and „Wchłoń najlepsze” took it.
const MENDS = { healing: 0.15, recovery: 0.2, potions: 0.1 };

// The Moc before it is rounded, for what changes it by less than a whole
// (the Rdzeń's Artefakty and their upgrades, core-power.js).
/**
 * @param {Parameters<typeof powerOf>[0]} values
 * @param {Content} content
 * @returns {number}
 */
export function exactPower(values, content) {
  const share = content.plainShare ?? 0.5;
  const attack = values.damage * (1 + values.crit * (values.critPower ?? content.balance.combat.critMultiplier - 1)) * values.speed * (share * (values.plain ?? 1) + (1 - share) * values.skillPower) * (values.spell ?? 1);
  const taken = Math.max(0.05, 0.5 * (1 - values.reduction) * (1 - values.dodge) + 0.5 * (1 - values.magicResist));
  const mended = 1 + MENDS.healing * (values.healing ?? 0) + MENDS.recovery * (values.ownRecovery ?? 0) + MENDS.potions * (values.potions ?? 0);
  const hp = (values.maxHp * (values.coreToughness ?? 1) + (values.shield ?? 0) + (values.guard ?? 0)) / (values.hpGrowth ?? 1);
  return (values.form ?? 1) * Math.sqrt((attack * (values.coreAttack ?? 1) * (values.calls ?? 1) * hp * mended) / taken);
}

// The gear as Moc counts it: every item's numbers final (its upgrade,
// stars and gem in them) and all its attributes, each by the combat values
// it changes (1698 A). On trial fights (12.12.2026) the Moc from all the
// attributes told the winner of 92 duels in 100 and of 95 fights with an
// elite in 100; from the attributes the class develops alone (1691 A), of
// 82 and 88: every attribute does something in a fight for every class
// (the Zręczność of a Wojownik gives it speed and dodge, its Intelekt
// resistance to magic). The normal mode's verdict counts them so too
// (fightVerdict, 1713 A).
/**
 * @param {Item[]} equipped
 * @param {Content} content
 * @returns {Item[]}
 */
export function powerGear(equipped, content) {
  return equipped.map((item) => ({ ...upgradedItem(item, content), upgrade: 0, stars: 0, gem: null }));
}

// The character's Moc in `equipped`; with `bare` by its numbers alone, as
// the Wieża Przymierzy weighs the helpers (towerHelp).
/**
 * @param {Character} character
 * @param {Item[]} equipped
 * @param {Content} content
 * @param {{ bare?: boolean }} [options]
 */
export const gearPower = (character, equipped, content, { bare = false } = {}) => {
  const values = combatValues(character, powerGear(equipped, content), content);
  return powerOf(bare ? { ...values, shield: 0, guard: 0, coreAttack: 1, coreToughness: 1, form: 1 } : values, content);
};

// What a point of each attribute gives the wearer's Moc, as it stands now:
// `powerWith` counts the Moc with some gear on, and each attribute in turn
// goes on one of the worn items as one more affix (`points`, the average
// attribute affix worn). null with nothing worn. For the Zaklinaczka's hints
// (affixHints in src/server/settlement.js): a gracz, 22.12.2026, of a Kleryk
// whose Zręczność gave the most Moc of all and was marked „Warto zakląć”.
/**
 * @param {(gear: Item[]) => number} powerWith
 * @param {Item[]} worn
 * @param {Content} content
 * @returns {Record<string, number> | null}
 */
export function powerPerPoint(powerWith, worn, content) {
  if (worn.length === 0) return null;
  const values = worn.flatMap((item) => (item.affixes ?? []).filter((/** @type {any} */ affix) => content.statIds.includes(affix.stat)).map((/** @type {any} */ affix) => affix.value));
  const points = Math.max(10, Math.round(values.reduce((/** @type {number} */ sum, /** @type {number} */ value) => sum + value, 0) / Math.max(1, values.length)));
  const [first, ...rest] = worn;
  const now = powerWith(worn);
  return Object.fromEntries(
    content.statIds.map((/** @type {string} */ stat) => [stat, (powerWith([{ ...first, affixes: [...(first.affixes ?? []), { stat, value: points }] }, ...rest]) - now) / points]),
  );
}

// The simplified mode's verdict on an item: by the change of the Moc alone,
// so never "mixed" (1690 A: „zostaje wtedy tylko ▲ albo ▼ według Mocy, a znak
// „Coś za coś” (▲▼) znika”).
/** @param {number} change */
export const powerVerdict = (change) => (change > 0 ? 'better' : change < 0 ? 'worse' : 'same');

// The Moc of the character in `worn` (`now`); with an item in place of what
// its slot holds (`power`); what an item gives (`of`): its own Moc, the
// character's with it against its slot empty (1690 A: „Duża liczba mówi, o
// ile silniejsza jest postać z tym przedmiotem niż z pustym miejscem”), and
// the change of the character's Moc in place of what its slot holds; the
// own Moc of what it wears in a slot (`worn`); and the verdict on an item
// by that change (`verdict`). The worn gear and each slot left empty are
// counted once for a whole bag.
/**
 * @param {Character} character
 * @param {Item[]} worn
 * @param {Content} content
 */
export function powerJudge(character, worn, content) {
  const gear = powerGear(worn, content);
  /** @param {Item[]} items */
  const count = (items) => powerOf(combatValues(character, items, content), content);
  const now = count(gear);
  /** @param {string} slot */
  const without = (slot) => gear.filter((one) => one.slot !== slot);
  /** @type {Map<string, number>} */
  const empty = new Map();
  /** @param {string} slot */
  const emptied = (slot) => {
    if (!empty.has(slot)) empty.set(slot, count(without(slot)));
    return /** @type {number} */ (empty.get(slot));
  };
  /** @param {Item} item */
  const power = (item) => count([...without(item.slot), ...powerGear([item], content)]);
  return {
    now,
    power,
    /** @param {Item} item */
    of: (item) => {
      const after = power(item);
      return { item: after - emptied(item.slot), change: after - now };
    },
    /** @param {string} slot */
    worn: (slot) => now - emptied(slot),
    /** @param {Item} item */
    verdict: (item) => powerVerdict(power(item) - now),
  };
}

// „Załóż najlepsze” of the simplified mode (#287; the author, 12.12.2026:
// „I pewnie wiele innych spraw, poszukaj ich”): of the items the wearer may
// put on (`candidates`, from its bag), in each slot the one that raises its
// Moc most in place of what the slot holds, slot by slot in the order of
// `slots`, each counted with what the slots before it took; then round the
// slots again, for an item that pays only after another's change (a weapon
// that uses another attribute). Only a rise counts (powerVerdict's
// 'better'), so the Moc grows with every pick and the rounds end.
// `judgeOf(gear)` gives the wearer's Moc in `gear` (`now`) and with an item
// in place of what its slot holds (`power`): powerJudge for the character,
// companionPower for a companion. The picks in the order of `slots`, each
// with its slot's share of the rise (`change`; together they make
// `after - before`).
/**
 * @param {(gear: Item[]) => { now: number, power: (item: Item) => number }} judgeOf
 * @param {Item[]} worn
 * @param {Item[]} candidates
 * @param {string[]} slots
 * @returns {{ picks: { item: Item, change: number }[], before: number, after: number }}
 */
export function bestGear(judgeOf, worn, candidates, slots) {
  let gear = [...worn];
  let judge = judgeOf(gear);
  const before = judge.now;
  /** @type {Map<string, { item: Item, change: number }>} */
  const picks = new Map();
  for (let round = 0; round < 3; round += 1) {
    let moved = false;
    for (const slot of slots) {
      const taken = picks.get(slot)?.item;
      /** @type {Item | null} */
      let best = null;
      let rise = 0;
      for (const item of candidates) {
        if (item.slot !== slot || item === taken) continue;
        const change = judge.power(item) - judge.now;
        if (powerVerdict(change) === 'better' && change > rise) {
          best = item;
          rise = change;
        }
      }
      if (!best) continue;
      const chosen = best;
      gear = [...gear.filter((one) => one.slot !== slot), chosen];
      picks.set(slot, { item: chosen, change: (picks.get(slot)?.change ?? 0) + rise });
      judge = judgeOf(gear);
      moved = true;
    }
    if (!moved) break;
  }
  return {
    picks: slots.flatMap((slot) => {
      const pick = picks.get(slot);
      return pick ? [pick] : [];
    }),
    before,
    after: judge.now,
  };
}

// The stats screen's Parametry dodatkowe (the author, after a player asked
// for the total armour: "Mozna zbudować jakies okno w statystykach
// <Parametry dodatkowe>"): the ratings behind the combat values and what
// they give against an opponent of the character's own level. The armour
// with its sources (the items, Wytrzymałość, and the evolution's trait that
// raises it by a share), the chances with their caps, the crit's multiplier,
// the speed, the HP at rest (with `rest`, the share the Ognisko adds, as the
// character rests now) and after each fight, the Odporność na magię with
// its sources as the armour's, and the share less of an element's damage a
// trait shelters from, what its side stats give (side-stats.js, 1218), with the rule's numbers, and how
// much more its healing and mana potions restore with its Mądrość
// (combatant.js).
/**
 * @param {Character} character
 * @param {Item[]} equipped
 * @param {Content} content
 * @param {{ rest?: number }} [options]
 */
export function extraValues(character, equipped, content, { rest = 0 } = {}) {
  const balance = content.balance;
  const tuning = balance.combat;
  const unit = playerCombatant(/** @type {any} */ ({ character, equipped, name: '' }), content);
  const { totals, bonuses } = computeStats(character, equipped, content);
  const level = character.level;
  const feat = unit.feat;
  // A feat comes with an evolution (combatant.js).
  const bulwark = feat?.kind === 'bulwark' ? /** @type {Record<string, any>} */ (evolutionOf(character, content)).trait.name : null;
  const trait = bulwark ? { name: bulwark, share: feat.armor } : null;
  const side = sideStats(character, totals, content);
  const gives = statGivesOf(character, content);
  // The Rdzeń's shares in them (core.js, as combatant.js takes them), so the
  // window's sources add up to its totals (the author, 16.11.2026:
  // „statystyki z rdzenia nie sumują się w parametrach dodatkowych postaci”).
  const core = character.core ? coreEffects(character.core, gearKey(character.classId, character.evolution, content), content) : null;
  /**
   * @param {number} rating
   * @param {number} cap
   */
  const chance = (rating, cap) => ({ rating: Math.round(rating), chance: cappedChance(rating, level, cap, balance), cap });
  // Widmowy krok raises the dodge above the cap, as in the fight (combat.js;
  // the code review, 12.11.2026: the window left it out).
  const step = feat?.kind === 'shadowStep' ? (feat.dodge ?? 0) : 0;
  /** @param {{ rating: number, chance: number, cap: number }} plain */
  const dodgeOf = (plain) => (step ? { ...plain, chance: Math.min(0.95, plain.chance + step), cap: plain.cap + step } : plain);
  return {
    level,
    armor: {
      total: Math.round(unit.armor),
      equipment: Math.round(bonuses.armor),
      // The stats that give it (Wytrzymałość), as the resistance's below.
      stats: rounded(givenParts('armor', totals, gives)),
      trait,
      core: core?.armor ?? 0,
      reduction: reduction(unit.armor, level, balance),
    },
    dodge: { ...dodgeOf(chance(unit.dodgeRating, tuning.dodgeCap)), core: core?.dodge ?? 0 },
    // Przebicie pancerza (1588 B, formulas.js): the share of the dodge
    // chance without Widmowy krok, as the blows count it; the Łucznik's whole
    // chance (1689).
    armorPierce: { chance: armorPierce(unit, level, balance), share: armorPierceShare(unit, balance), cap: armorPierceShare(unit, balance) * tuning.dodgeCap },
    // The Rdzeń's pierces and wounds (#532, core.js), each already held to
    // its trait's cap.
    corePierce: { armor: core?.armorPierce ?? 0, magic: core?.magicPierce ?? 0, wound: core?.wound ?? 0 },
    crit: {
      rating: Math.round(unit.critRating),
      chance: critChance(unit, level, balance),
      cap: unit.critCurve?.cap ?? tuning.critCap,
      multiplier: (tuning.critMultiplier + (unit.critPower ?? 0)) * (1 + (feat?.critDamage ?? 0)),
      core: core?.crit ?? 0,
    },
    effectResist: { ...chance(unit.willRating, tuning.willCap), core: core?.will ?? 0 },
    speed: unit.speed,
    speedCore: core?.speed ?? 0,
    regen: regenPerMinute(unit.maxHp, totals.vitality, content, rest),
    recovery: unit.recovery,
    recoveryCore: core?.recovery ?? 0,
    // The Odporność na magię (#193, combatant.js) with its sources: the
    // items, the stats that give it (Wola), Opoka's line and the Rdzeń by a
    // share, and the share less of an element's damage the trait shelters
    // from (Zimowy oddech's frost, Toksyny's poison).
    magicResist: {
      total: unit.magicResist,
      equipment: Math.round(bonuses.magicResist),
      stats: rounded(givenParts('magicResist', totals, gives)),
      trait: bulwark ? { name: bulwark, share: feat.resist } : null,
      core: core?.resist ?? 0,
      reduction: reduction(unit.magicResist, level, balance),
      shelter: Object.entries(unit.shelter ?? {}).map(([id, share]) => ({ id, from: content.elementsById[id].from, share })),
    },
    // The zaklęcia żywiołu (#342): the extra damage of the element of the
    // weapon's on top of every blow, and the resistances to the elements the
    // armour's give, by the order of the elements, each with what it takes
    // off the extra damage of its element of a weapon of the same level
    // (and with `creatures`, off the attacks of that element of creatures).
    elements: elementValues(unit, level, content),
    side: { ...side, rule: balance.sideStats },
    potions: { bonus: unit.potionBonus ?? 0 },
  };
}

// The zaklęcia żywiołu in the Parametry dodatkowe (#342, extraValues).
/**
 * @param {Record<string, any>} unit the character as playerCombatant makes it
 * @param {number} level
 * @param {Content} content
 */
function elementValues(unit, level, content) {
  const imbue = unit.weapon?.imbue;
  const resists = /** @type {Record<string, number>} */ (unit.elementResist ?? {});
  return {
    damage: imbue ? { id: imbue.element, name: content.elementsById[imbue.element].damage, share: imbue.share } : null,
    resist: content.elements
      .filter((/** @type {Record<string, any>} */ element) => resists[element.id] > 0)
      .map((/** @type {Record<string, any>} */ element) => ({ id: element.id, name: element.resist, value: resists[element.id], reduction: reduction(resists[element.id], level, content.balance) })),
    creatures: Boolean(content.settlement?.imbue?.creatureAttacks),
  };
}

// The combat values a stat raises by a share of what they are.
/** @type {Set<string>} */
const RELATIVE = new Set(['damage', 'plain', 'skillPower']);

/** @param {{ id: string, value: number }[]} parts */
const rounded = (parts) => parts.map(({ id, value }) => ({ id, value: Math.round(value) }));

// For each stat, what its whole total gives now: the combat values as they
// are against those with the stat at nothing (the author: „lepiej pisz ile
// daja aktualne staty a nie jeden punkt”). Damage is a relative change (0.92
// is +92%), everything else an absolute one. A side stat (side-stats.js,
// 1218) also its Odporność na magię (`resist`, Intelekt's) and
// its shares more of the explorations' resources (`resources`, Siła's) and
// of the professions' XP (`professionXp`, Intelekt's); its HP is among the
// combat values. Mądrość also the share more its healing and mana potions
// restore (`potions`). The strength of the skills and of the heals and
// shields only for who has a skill they strengthen: a Berserker's Mądrość
// told of his heals and he has none.
// With `only`, those stats alone.
/**
 * @param {Character} character
 * @param {Item[]} equipped
 * @param {Content} content
 * @param {string[]} [only]
 * @returns {Record<string, Partial<Record<ShareKey, number>>>}
 */
export function statShares(character, equipped, content, only = content.statIds) {
  const now = combatValues(character, equipped, content);
  const known = learnedSkills(character, content);
  const useless = new Set([!known.some(({ params }) => isWise(params)) && 'wisdomForce', !known.some(({ params }) => isPowered(params)) && 'skillPower']);
  const { totals, sources } = computeStats(character, equipped, content);
  const side = sideStats(character, totals, content);
  /** @type {Record<string, Partial<Record<ShareKey, number>>>} */
  const spare = {
    strength: { ...(side.resources > 0 && { resources: side.resources }) },
    intellect: { ...(side.professionXp > 0 && { professionXp: side.professionXp }) },
  };
  // The Odporność na magię a stat gives (Wola).
  for (const part of rounded(givenParts('magicResist', totals, statGivesOf(character, content)))) {
    if (part.value > 0) spare[part.id] = { ...spare[part.id], resist: part.value };
  }
  /** @type {ValueKey[]} */
  const keys = ['damage', 'plain', 'skillPower', 'wisdomForce', 'summonForce', 'reduction', 'dodge', 'armorPierce', 'crit', 'critPower', 'effectResist', 'speed', 'maxHp', 'mana', 'regen', 'recovery', 'potions'];
  return Object.fromEntries(
    only.map((/** @type {string} */ stat) => {
      // The Rdzeń's share of a stat goes with the stat's other points.
      const points = { ...character.points, [stat]: (character.points[stat] ?? 0) - (totals[stat] - sources[stat].core) };
      const without = combatValues({ ...character, points }, equipped, content);
      /** @type {Partial<Record<ShareKey, number>>} */
      const shares = {};
      for (const key of keys) {
        if (useless.has(key)) continue;
        const share = RELATIVE.has(key) ? now[key] / without[key] - 1 : now[key] - without[key];
        if (Math.abs(share) > 1e-9) shares[key] = share;
      }
      return [stat, { ...shares, ...spare[stat] }];
    }),
  );
}

// What the points chosen on the stats screen would add (#533, the author,
// 20.12.2026: „niech w trakcie rozdawania statystyk pokazuje się jakie
// wartości wzrosną dzięki danej statystyce, np. o ile urośnie HP dzięki
// dodaniu punktów w Witalność”): for each stat given points in `added`, on
// its own, how much more its share (statShares) is with them, in the same
// keys: the damage and the skills' strength as a relative change against
// now (0.05 is +5%), the rest in their own units.
/**
 * @param {Character} character
 * @param {Item[]} equipped
 * @param {Record<string, number>} added
 * @param {Content} content
 * @returns {Record<string, Partial<Record<ShareKey, number>>>}
 */
export function pointGains(character, equipped, added, content) {
  const stats = Object.keys(added).filter((stat) => added[stat] > 0);
  const before = statShares(character, equipped, content, stats);
  return Object.fromEntries(
    stats.map((stat) => {
      const more = { ...character, points: { ...character.points, [stat]: (character.points[stat] ?? 0) + added[stat] } };
      const after = statShares(more, equipped, content, [stat])[stat];
      /** @type {Partial<Record<ShareKey, number>>} */
      const gains = {};
      for (const key of /** @type {ShareKey[]} */ (Object.keys({ ...before[stat], ...after }))) {
        const was = before[stat][key] ?? 0;
        const is = after[key] ?? 0;
        // Both measured against the stat at nothing, the same for both.
        const gain = RELATIVE.has(key) ? (1 + is) / (1 + was) - 1 : is - was;
        if (Math.abs(gain) > 1e-9) gains[key] = gain;
      }
      return [stat, gains];
    }),
  );
}

// What each of the next points of the same stats adds on top of `gains`,
// what the `added` ones do (pointGains): the page counts on it while the
// player taps on. Read off twenty of them, as the HP and the mana are
// whole numbers; without what goes up by steps of several points.
/**
 * @param {Character} character
 * @param {Item[]} equipped
 * @param {Record<string, number>} added
 * @param {Content} content
 * @param {Record<string, Record<string, number>>} [gains]
 * @returns {Record<string, Record<string, number>>}
 */
export function nextPointGains(character, equipped, added, content, gains = pointGains(character, equipped, added, content)) {
  const AHEAD = 20;
  const steps = ['potions', 'resources', 'professionXp'];
  const further = pointGains(character, equipped, Object.fromEntries(Object.keys(gains).map((stat) => [stat, added[stat] + AHEAD])), content);
  return Object.fromEntries(
    Object.entries(further).map(([stat, after]) => [
      stat,
      Object.fromEntries(
        Object.entries(after)
          .filter(([key]) => !steps.includes(key))
          .map(([key, value]) => [key, (/** @type {number} */ (value) - (gains[stat][key] ?? 0)) / AHEAD]),
      ),
    ]),
  );
}

// The combat values an item changes, rounded as the game shows them, and a verdict on the
// whole: "better" when some go up and none goes down, "worse" when some go
// down and none up, "mixed" when some go up and some down, and "same" when
// none changes.
/** @type {Record<string, (value: number) => number>} */
export const VALUES_SHOWN = {
  damage: (value) => Math.round(value * 10) / 10,
  reduction: percent,
  magicResist: percent,
  maxHp: Math.round,
  dodge: percent,
  crit: percent,
  effectResist: percent,
  speed: (value) => Math.round(value * 100) / 100,
  // The strength of the form's skills (its evolution's stat, 986 B), in
  // per cent as the stats screen shows it.
  skillPower: percent,
  mana: Math.round,
  regen: (value) => Math.round(value * 100) / 100,
  recovery: percent,
  plain: percent,
  potions: percent,
  // The blows of its summons, by its mana or its Percepcja.
  summonForce: percent,
};

/** @param {number} value */
function percent(value) {
  return Math.round(value * 1000) / 10;
}

/**
 * @param {Record<string, any>} now The combat values before (combatValues).
 * @param {Record<string, any>} after The combat values after.
 */
export function valueChanges(now, after) {
  /** @type {Record<string, number>} */
  const changes = {};
  for (const [key, round] of Object.entries(VALUES_SHOWN)) {
    const change = Math.round((round(after[key]) - round(now[key])) * 100) / 100;
    if (change !== 0) changes[key] = change;
  }
  const up = Object.values(changes).some((change) => change > 0);
  const down = Object.values(changes).some((change) => change < 0);
  return { changes, verdict: up && down ? 'mixed' : up ? 'better' : down ? 'worse' : 'same' };
}

// The normal mode's verdict on an item (1713 A; the author accepted
// „strzałka liczy wszystkie atrybuty”, 12.12.2026): every attribute counts
// by what it gives in a fight, as the Moc counts it (1698 A), so the
// Zręczność of a Wojownik by its speed and dodge and the Intelekt of a
// Wojownik by its resistance to magic. The values it weighs are the Moc's
// (powerOf), rounded as the game shows them: "better" when some go up and
// none down, "worse" when some go down and none up, "mixed" (▲▼) for both,
// "same" for none. So the two modes never disagree: an item the normal mode
// calls better never lowers the Moc, and one it calls worse never raises it.
// On the trial fights of 1698 the attributes the class develops alone told
// the winner of 82 duels in 100, all the attributes of 92.
/** @type {(keyof CombatValues)[]} */
const FIGHT = ['damage', 'plain', 'crit', 'critPower', 'speed', 'skillPower', 'summonForce', 'spell', 'reduction', 'magicResist', 'dodge', 'maxHp', 'healing', 'recovery', 'potions', 'shield'];

/**
 * @param {CombatValues} now The combat values before (combatValues).
 * @param {CombatValues} after The combat values after.
 */
export function fightVerdict(now, after) {
  let up = false;
  let down = false;
  for (const key of FIGHT) {
    const round = VALUES_SHOWN[key] ?? ((/** @type {number} */ value) => value);
    const change = Math.round((round(after[key]) - round(now[key])) * 100) / 100;
    if (change > 0) up = true;
    if (change < 0) down = true;
  }
  return up && down ? 'mixed' : up ? 'better' : down ? 'worse' : 'same';
}

// The verdict on the gear `after` in place of `before`.
/**
 * @param {Character} character
 * @param {Item[]} before
 * @param {Item[]} after
 * @param {Content} content
 */
export const gearVerdict = (character, before, after, content) => fightVerdict(combatValues(character, before, content), combatValues(character, after, content));

// The verdict on putting `item` on in place of what its slot holds. `worn`
// and `now`: the worn gear and its values, counted once for a whole bag.
/**
 * @param {Character} character
 * @param {Item} item
 * @param {Content} content
 * @param {Item[]} worn
 * @param {CombatValues} [now]
 */
export function equipVerdict(character, item, content, worn, now = combatValues(character, worn, content)) {
  const others = worn.filter((candidate) => candidate.slot !== item.slot);
  return fightVerdict(now, combatValues(character, [...others, item], content));
}

// What putting an item on changes, in place of what its slot holds: every
// combat value as the game shows it, and the verdict on the whole
// (fightVerdict). `now`: the values as worn, when they are counted already.
/**
 * @param {Character} character
 * @param {Item[]} equipped
 * @param {Item} item
 * @param {Content} content
 * @param {CombatValues} [now]
 */
export function equipChange(character, equipped, item, content, now = combatValues(character, equipped, content)) {
  const worn = equipped.filter((candidate) => candidate.slot !== item.slot);
  const after = combatValues(character, [...worn, item], content);
  return { changes: valueChanges(now, after).changes, verdict: fightVerdict(now, after) };
}

// "Bez ulepszeń" on a bag item's card (a player, 24.11.2026: „fajne też
// jakby można było porównać przedmioty z podglądem statystyk bez
// ulepszeń”): `item` beside what its slot holds as if neither had its
// upgrade (+N), the rest of the gear as it is. Both items' lines (itemLines;
// the worn one's null for an empty slot) and what putting it on changes
// (equipChange), their numbers from upgradedItem at +0, so their stars and
// gems stay in them.
/**
 * @param {Character} character
 * @param {Item[]} equipped
 * @param {Item} item
 * @param {Content} content
 */
export function compareWithoutUpgrades(character, equipped, item, content) {
  /**
   * @param {Item} one
   * @returns {Item}
   */
  const plain = (one) => ({ ...one, upgrade: 0 });
  const worn = equipped.map((one) => (one.slot === item.slot ? plain(one) : one));
  const held = worn.find((one) => one.slot === item.slot);
  return {
    lines: { item: itemLines(plain(item), content), worn: held ? itemLines(held, content) : null },
    ...equipChange(character, worn, plain(item), content),
  };
}
