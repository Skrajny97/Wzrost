// @ts-check
// Combatants: the player character and monsters reduced to the same shape, so
// the combat code treats both alike (and later companions or other players).

import { coreEffects } from './core.js';
import { evolutionOf, perClassLevelOf } from './evolutions.js';
import { armorPierce, budget, cappedChance, creatureMagicResist, damageScale, hpGrowth, levelHp, levelShare, maxHp, maxMana, potionBonus, reduction, speed, statBlend, statDamageShare, weaponDamage, weaponSpell } from './formulas.js';
import { gearElementOf, gearKey, statAsOf, statDamageOf, weaponScalingOf, weaponShareOf } from './gear.js';
import { imbueShare, upgradedItem, wornNow } from './items.js';
import { gearLevel, midGameShare } from './progression.js';
import { learnedSkills, manaCostRule, skillMana } from './skills.js';
import { weaponStatsOf } from './side-stats.js';
import { evolvedLevelHp, formHpOf, given, givenShare, recoveryShare, statGivesOf, summonForceOf } from './stat-gives.js';
import { computeStats, ownStatsOf } from './stats.js';
import { reached } from './unlocks.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {Record<string, any>} Character A character, as its row keeps it. */
/** @typedef {Record<string, any>} Item An item as the character's gear keeps it. */
/** @typedef {Record<string, any>} Area An inner region (content.areas). */
/** @typedef {Record<string, any>} Combatant A fighter as combat.js takes it: a character, a creature or a companion. */

// From the 10th level of the character the explorations are harder (the
// author, 5.11.2026: 628 B, 629 A, "wszystkim zwiększamy stwory
// 1,5-krotnie" and "od 10-ego poziomu postaci wchodzą te duże zmiany
// trudności"): balance.challenge from its level on, null before it.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {Record<string, any> | null}
 */
export const challengeAt = (level, content) => (level >= content.balance.challenge.fromLevel ? content.balance.challenge : null);

// An exploration's challenge (`hard`): false for a plain one, true for a
// Trudna wyprawa (629 A), 'hell' for a Piekielna (the author, 19.11.2026:
// „2 razy trudniejsza niz Trudna wyprawa 1,5x lepszy drop”). Its numbers
// (challenge.hard or challenge.hell) from the challenge's level, null for a
// plain one or before that level. Who may choose it is challengeOpen's.
/**
 * @param {boolean | 'hell'} hard
 * @param {number} level
 * @param {Content} content
 * @returns {Record<string, any> | null}
 */
export const challengeMode = (hard, level, content) => (hard ? (challengeAt(level, content)?.[hard === 'hell' ? 'hell' : 'hard'] ?? null) : null);

// The character level a Trudna (true) or a Piekielna ('hell') opens at: its
// own (`fromLevel`, pace.js), or the challenge's where the data has no pace
// laid over it; the plain explorations get harder from the challenge's.
/**
 * @param {boolean | 'hell'} hard
 * @param {Content} content
 * @returns {number}
 */
export function challengeFrom(hard, content) {
  const { challenge } = content.balance;
  return Math.max(challenge.fromLevel, challenge[hard === 'hell' ? 'hell' : 'hard']?.fromLevel ?? 0);
}

// Whether a character may set out on one: from that level, or as long as it
// has been open to it (reached in unlocks.js).
/**
 * @param {boolean | 'hell'} hard
 * @param {import('./unlocks.js').CharacterLevels} who
 * @param {Content} content
 */
export const challengeOpen = (hard, who, content) =>
  Boolean(hard) && reached({ level: challengeFrom(hard, content), before: content.balance.challenge[hard === 'hell' ? 'hell' : 'hard']?.before }, who);

// `statBoost`: shares some stats are raised by for a while, by stat (a
// potion of focus, potions.js). A character in a fight of a week that
// raises or lowers a stat (`weekStats`, weekFighter in weeks.js) has those
// shares too. `statBase`: whether a share of its blow base comes from its main stat
// (balance.combat.statDamage), as for every character and, since 1287 B,
// every companion (companionCombatant); false gives a blow all from the
// weapon. `summonTimes`: how many times harder its summons strike beside what
// its mana or its Percepcja gives them (a companion's, companionCombatant).
// A character on an exploration may ride a mount trained for a fight
// (`riding`, { damage, taken }, stable.js: mountRiding): its share more
// damage goes into the damage scale, as the guild's strikes do
// (guild-beast.js), so every blow, effect and summon of any class is that
// many times as strong, and into what a healer's own healing strikes a foe
// for (`smite`), which goes by no scale; its share less of what the character
// takes is `takes` in combat.js. Nothing but an exploration gives a character
// a `riding`, so it counts nowhere else.
/**
 * @param {{ character: Character, equipped: Item[], hp?: number | null, name: string, area?: Area | null, id?: string, side?: string, statBoost?: Record<string, number> | null, statBase?: boolean, summonTimes?: number }} fighter
 * @param {Content} content
 */
export function playerCombatant({ character, equipped: worn, hp, name, area, id = 'a0', side = 'ally', statBoost = null, statBase = true, summonTimes = 1 }, content) {
  const balance = content.balance;
  // No item worn above the level lock counts in a fight (wornNow in
  // items.js), its weapon neither: also a defender's of the Arena or a
  // guild war who has not come back since the lock came in.
  const equipped = wornNow(worn, character, content);
  const { totals: stats, bonuses } = computeStats(character, equipped, content);
  const week = character.weekStats ?? null;
  const shares = week && statBoost ? Object.fromEntries([...new Set([...Object.keys(week), ...Object.keys(statBoost)])].map((stat) => [stat, (week[stat] ?? 0) + (statBoost[stat] ?? 0)])) : (week ?? statBoost);
  const totals = shares ? Object.fromEntries(Object.entries(stats).map(([stat, value]) => [stat, shares[stat] ? Math.round(value * (1 + shares[stat])) : value])) : stats;
  const weaponItem = equipped.find((item) => item.slot === 'weapon');
  // A form whose class's weapons hit with another stat (gear.js, 988), and
  // a form that takes another class's kind, whose stat in Zręczność's place
  // gives its speed and dodge too (`as`: the Nekromanta's Intelekt).
  const key = gearKey(character.classId, character.evolution, content);
  const scalingOf = weaponScalingOf(key, content);
  const agile = statAsOf(key, content).dexterity ?? 'dexterity';
  // What a point of each stat gives this class and form (stat-gives.js):
  // `gives` all the points together, `force` those that go against K of the
  // character's level.
  const table = statGivesOf(character, content);
  const gives = (/** @type {string} */ effect) => given(effect, totals, table);
  const force = (/** @type {string} */ effect) => givenShare(effect, totals, table, character.level, content);
  // A form's own weapons may hit by a share less than in their own class's
  // hands (weaponDamage: the Nekromanta's kostury, as its class keeps a
  // Cień's HP and speed; a form with summons, whose strength comes from
  // them).
  const share = weaponShareOf(character.evolution, content);
  const element = gearElementOf(key, content);
  const held = weaponItem ? itemWeapon(weaponItem, content) : null;
  // The weapon gives less and the main stat more (balance.combat.statDamage,
  // 28.11.2026: „Chodzi o to by broń mniej dawała, czyli obniżyć jej wpływ
  // na obrażenia względem głównych statystyk”): a share of the blow base
  // comes from the stat the weapon hits with (its totals, the week's and
  // the potions' shares in them, a stat the form counts as it too), each
  // point worth the class's statDamage at the character's level, the rest
  // from the weapon, before the form's share above (a form that counts two
  // stats as one has its own part of each point, statDamageOf). Every blow
  // and skill that goes by the weapon's damage goes by this base. Fists as
  // they were, and a blow with statBase false all from its weapon.
  const blend =
    held && statBase
      ? statBlend(
          (held.min + held.max) / 2,
          totals[scalingOf ?? held.scaling] ?? 0,
          statDamagePerPoint(character.level, content.classesById[character.classId]?.statDamage) * statDamageOf(key, content),
          statDamageShare(character.level, balance),
        )
      : 1;
  const factor = share * blend;
  const weapon = held
    ? {
        ...held,
        ...(scalingOf && { scaling: scalingOf }),
        ...(element && !held.element && { element }),
        // Exact, and rounded only where a screen shows it: in whole numbers
        // some points of the main stat gave nothing and the next as much as
        // six (a player's film, 26.12.2026: the 4th, the 5th and the 6th
        // point made „+0,1%”, „+0,3%” and „+0,5%”). The armour below too.
        ...(factor !== 1 && { min: Math.max(1, held.min * factor), max: Math.max(1, held.max * factor) }),
      }
    : unarmed(character.level, content, scalingOf ?? weaponStatsOf(key, content)[0]);
  let armor = bonuses.armor + gives('armor');
  if (area?.trait.frontArmorBonus && character.position === 'front') armor *= 1 + area.trait.frontArmorBonus;
  // Szuwary: the back of the line hides in the reeds; Jodłowy cień: the
  // middle in the shade of the firs.
  const dodgeBonus = (character.position === 'back' ? area?.trait.backDodgeBonus : character.position === 'middle' ? area?.trait.middleDodgeBonus : 0) ?? 0;
  const cls = content.classesById[character.classId];
  const perClassLevel = perClassLevelOf(character, content);
  // The Rdzeń's Artefakty (core.js): the character's own, never a
  // companion's (a companion's character has no core).
  const core = character.core ? coreEffects(character.core, key, content) : null;
  // The HP of the stats and of the level alone, both as many times more as the
  // form gives (formHpOf), and the level's more after each evolution
  // (evolvedLevelHp). A companion gets a part of the level's (`levelHpShare`,
  // companionCharacter).
  const formHp = formHpOf(character, content);
  const fromLevel = formHp * evolvedLevelHp(character, content) * levelHp(character.level, balance) * (character.levelHpShare ?? 1);
  const hpBase = maxHp(formHp * gives('hp'), character.classLevel, perClassLevel, balance, fromLevel, hpGrowth(character.level, balance));
  const hpMax = core?.hp ? Math.round(hpBase * (1 + core.hp)) : hpBase;
  // The evolution's trait (evolutions.js) works in fights (combat.js); some
  // shape the character itself: Opoka's armour and magic resistance, Arkana's
  // mana, Krok cienia's speed, and the shelter of Zimowy oddech and Toksyny
  // (a share less of the damage of their element, blows and effects).
  const evolution = evolutionOf(character, content);
  const trait = evolution ? { kind: evolution.trait.kind, name: evolution.trait.name, ...evolution.trait.params } : null;
  const riding = character.riding ?? null;
  const harder = 1 + (riding?.damage ?? 0);
  const feat = trait && harder !== 1 && trait.smite ? { ...trait, smite: trait.smite * harder } : trait;
  // The mana a level gives a class that lives without Mądrość, and the speed
  // of a class that lives without Zręczność (levelShare; levelMana and
  // ownSpeed in classes.json): its skills and its moves without points in
  // stats that are not its own.
  const built = levelShare(character.level, balance);
  const ownSpeed = built * (cls.ownSpeed ?? 0);
  const manaMax = maxMana(gives('mana'), character.classLevel, perClassLevel, balance) + Math.round(built * (cls.levelMana ?? 0) * character.level);
  // How much stronger the stats make the heals and the shields, and the
  // skills (stat-gives.js).
  const healForce = force('heals');
  const skillForce = 1 + force('skills');
  // The evolution's stat counts in its skills as everywhere in the players'
  // duels too since 1495 A (before it, once there: 987 B).
  const skillStat = evolution?.skillStat ?? null;
  const skillWeight = balance.skills.skillStatWeight ?? 0;
  const formSkills =
    skillStat && skillWeight > 0 ? damageScale(totals[weapon.scaling] + skillWeight * (totals[skillStat] ?? 0), character.level, balance) / damageScale(totals[weapon.scaling], character.level, balance) : 1;
  // Odporność na magię (#193, the author 8.12.2026: „zbijamy odporności na
  // żywioły w jedną odporność na magię”): one number against the damage of
  // every element, from the items and Wola, raised by a share by
  // Opoka's line and the Rdzeń. It took the place of a resistance to each
  // element counted 8 times (1497 A): all the items' resistances together
  // guard as much as those did on average over the elements. Since 1587
  // a stat gives it too (Wola), as Wytrzymałość the armour, from the totals
  // with the week's and the potions' shares.
  let magicResist = Math.round(bonuses.magicResist + gives('magicResist'));
  if (feat?.kind === 'bulwark') {
    armor *= 1 + feat.armor;
    magicResist = Math.round(magicResist * (1 + feat.resist));
  }
  if (core) {
    armor *= 1 + core.armor;
    if (core.resist) magicResist = Math.round(magicResist * (1 + core.resist));
  }
  const mana = feat?.kind === 'arcana' ? Math.round(manaMax * (1 + feat.mana)) : manaMax;
  const manaFull = core?.mana ? Math.round(mana * (1 + core.mana)) : mana;
  // By the mana before it is rounded: a point that gives less than a whole
  // one (the Arkanista's Intelekt) strengthens the summons as much as the
  // next (test/point-steps.test.js).
  const manaExact = (balance.character.manaBase + gives('mana') + perClassLevel.mana * character.classLevel + built * (cls.levelMana ?? 0) * character.level) * (feat?.kind === 'arcana' ? 1 + feat.mana : 1) * (1 + (core?.mana ?? 0));
  const summonForce = (1 + summonForceOf(feat, manaExact, totals, table, character.level, content)) * summonTimes - 1;
  // The abilities of the Rdzeń's large Artefakty (core.js, combat.js).
  const abilities = core?.abilities ?? {};
  // (Żniwo, the Nekromanta's trait grown from Toksyny, gives none.)
  const shelter = feat?.resist ? /** @type {Record<string, string>} */ ({ winter: 'frost', toxins: 'poison' })[feat.kind] : undefined;
  // Mądrość's share more of what its healing and mana potions restore, the
  // same for every class (balance.potionWisdom: the potions belong to
  // Alchemia, not to the balance of the classes), from the totals with the
  // week's and the potions' shares, and the Zielnik Wiesny's share on top of
  // it (the Bractwa module: the character's `potionPower`, engineCharacter).
  const potions = Math.round(((1 + potionBonus(totals.wisdom, balance)) * (1 + (character.potionPower ?? 0)) - 1) * 10000) / 10000;
  // The skills' cost (skillMana): a skill priced in a share of the maximum
  // mana pays manaShareFactor times that share (balance.skills.manaCost,
  // 20.11.2026: twice).
  const costRule = manaCostRule(content);
  const shareFactor = costRule?.manaShareFactor ?? 1;
  return {
    id,
    side,
    name,
    isPlayer: true,
    classId: character.classId,
    appearance: character.appearance,
    skin: character.skin,
    // The evolution's portrait in the playback, and the skórka's over it,
    // or the look of evolution worn in its place (`form`: the class's or an
    // earlier form's id; cosmetics.js).
    ...(character.evolution && { evolution: character.evolution }),
    ...(character.outfit && { outfit: character.outfit }),
    ...(character.form && { form: character.form }),
    family: 'player',
    elite: false,
    position: character.position,
    level: character.level,
    maxHp: hpMax,
    hp: Math.min(hp ?? hpMax, hpMax),
    weapon,
    scalingValue: totals[weapon.scaling],
    damageScale: damageScale(totals[weapon.scaling], character.level, balance) * (1 + force('blows')) * harder,
    // As many times stronger its blows without a skill (a side Siła).
    ...(force('plain') > 0 && { plainPower: 1 + force('plain') }),
    armor,
    magicResist,
    // The resistances to the elements from the armour's zaklęcia żywiołu
    // (#342): against the extra damage of the elements of a character's
    // weapon (combat.js).
    ...(Object.keys(bonuses.elementResist).length > 0 && { elementResist: bonuses.elementResist }),
    ...(shelter && { shelter: { [shelter]: feat.resist } }),
    dodgeRating: gives('dodge') * (1 + dodgeBonus) * (1 + (core?.dodge ?? 0)),
    critRating: gives('crit') * (1 + (core?.crit ?? 0)),
    critCurve: balance.combat.critCurve,
    critPower: force('critPower'),
    willRating: gives('effectResist') * (1 + (core?.will ?? 0)),
    speed: (speed(gives('speed'), character.level, balance) + ownSpeed) * (feat?.kind === 'shadowStep' ? 1 + feat.speed : 1) * (1 + (core?.speed ?? 0)),
    // Skills and the mana they spend, full at the start of a fight, but on
    // an exploration each fight starts with what the last left and a share
    // of the missing (1220 B, hunt.js: restedMana).
    maxMana: manaFull,
    ...(potions > 0 && { potionBonus: potions }),
    // A skill priced in a share of the maximum mana costs that share of it
    // (the Arkanista's summons, 934 A and 935 A), times manaShareFactor.
    // The evolution's skills of an evolution whose growth gives a stat its
    // weapon does not use (986 B, evolutions.json skillStat): they scale with
    // the weapon's stat and that stat (balance.skills.skillStatWeight times
    // it) together, so the stat strengthens their blows, poisons, bleeding,
    // curses, summons and lightning; and every skill's by what a side
    // Intelekt gives (`skills`). `skillPower`: their multiplier.
    skillPower: formSkills * skillForce,
    ...(skillForce !== 1 && { skillForce }),
    // The share more Mądrość gives its heals and shields (wiseParams), for
    // the skills' cards.
    ...(healForce > 0 && { wisdomForce: healForce }),
    // How much harder its summons strike (summonForceOf), in its summoning
    // skills' numbers below, and for those that rise by its trait (combat.js).
    ...(summonForce > 0 && { summonForce }),
    skills: learnedSkills(character, content).map((skill) => {
      const priced = skill.manaShare ? { ...skill, mana: Math.max(1, Math.round(manaFull * skill.manaShare * shareFactor)) } : { ...skill, mana: skillMana(skill.mana, manaFull, content, costRule) };
      if (healForce > 0 && priced.params) priced.params = wiseParams(priced.params, 1 + healForce);
      if (summonForce > 0 && skill.kind === 'summon') priced.params = summonedParams(priced.params, 1 + summonForce);
      const times = content.skillsById[skill.id]?.evolution ? formSkills * skillForce : skillForce;
      return times !== 1 && priced.params ? { ...priced, params: poweredParams(priced.params, times) } : priced;
    }),
    ...(feat && { feat }),
    // The share of the missing HP back after a won fight on an exploration:
    // less from the challenge's level (628 B), and less on a steep place
    // (the place's trait `restMalus`: Stromizna, which takes as much off the
    // rest's mana, hunt.js: restedMana), never below none; and Mądrość a
    // share of what is left (recoveryShare).
    recovery: recoveryShare(
      (challengeAt(character.level, content)?.recoveryAfterFight ?? balance.hunt.recoveryAfterFight) +
        cls.recovery.base +
        (area?.trait.recoveryBonus ?? 0) -
        (area?.trait.restMalus ?? 0) +
        (core?.recovery ?? 0),
      totals,
      table,
      character.level,
      content,
    ),
    // What the Rdzeń adds to the fights (combat.js): more damage, a share of
    // it back as HP, and its large Artefakty's abilities: a first blow that
    // always lands, the first move, a first critical blow, a shield at the
    // start and HP back once a fight below a mark.
    ...(core?.damage && { damageBonus: core.damage }),
    ...(core?.lifesteal && { lifesteal: core.lifesteal }),
    ...(riding && riding.taken > 0 && { takes: 1 - riding.taken }),
    // The Rdzeń's pierces and wounds (#532, combat.js).
    ...(core?.armorPierce && { coreArmorPierce: core.armorPierce }),
    ...(core?.magicPierce && { coreMagicPierce: core.magicPierce }),
    ...(core?.wound && { wound: core.wound }),
    ...(abilities['sure-first'] && { firstSure: true }),
    ...(abilities['first-strike'] && { firstStrike: true }),
    ...(abilities['opening-crit'] && { openingCrit: true }),
    ...(abilities.shield && { openingShield: abilities.shield }),
    ...(abilities.rally && { rally: abilities.rally, rallyBelow: content.labyrinth.core.abilities.find((/** @type {{ id: string }} */ one) => one.id === 'rally')?.below ?? 0.3 }),
  };
}

// How a strike looks in the fight animation: a blow, an arrow or a spell.
/**
 * @param {string | undefined} strike
 * @param {string} category
 * @returns {string}
 */
const strikeOf = (strike, category) => strike ?? (category === 'magical' ? 'magic' : 'melee');

// What of a skill's numbers Mądrość strengthens (`heals` in stat-gives.js): its heals and
// shields, shares of the maximum HP, and what its song adds to the party's
// blows. Its blows go by the damage scale, which has it already.
export const WISE = ['heal', 'hot', 'partyHeal', 'partyShield', 'afterHeal', 'wall', 'chorus', 'afterChorus', 'reflect'];
// Every one of them alike since 23.12.2026 (until then not the Kleryk's
// heals with „oraz 1 HP za każde 10 Mądrości”, which a healer's Mądrość
// raised by a hundredth).
// They are shares of a whole (of the maximum HP, of the damage), so they grow
// `times` in their odds, share : rest: a small one by almost `times`, a
// large one by less, and none ever over the whole, so no heal gives back
// more HP than there are and every point still gives something (the author,
// 23.12.2026: „jakieś leczenie 150% HP”). A share of the whole or more stays
// as it is.
/**
 * @param {number} share
 * @param {number} times
 */
export const strongerShare = (share, times) => (share <= 0 || share >= 1 ? share : (share * times) / (1 + share * (times - 1)));
/** @param {Record<string, any> | undefined} params */
export const isWise = (params) => params !== undefined && WISE.some((key) => params[key] !== undefined);
/**
 * @param {Record<string, any>} params
 * @param {number} times
 */
export function wiseParams(params, times) {
  if (!isWise(params)) return params;
  const out = { ...params };
  for (const key of WISE) if (typeof out[key] === 'number') out[key] = strongerShare(out[key], times);
  return out;
}

// The numbers of a skill's blows (its power, its single target's, its
// poison's or bleeding's and its chain's) times `power` (986 B).
const POWERED = ['power', 'single', 'dotPower', 'chainPower'];
/** @param {Record<string, any> | undefined} params */
export const isPowered = (params) => params !== undefined && (Array.isArray(params.pack) || POWERED.some((key) => params[key] !== undefined));
/**
 * @param {Record<string, any>} params
 * @param {number} power
 */
export function poweredParams(params, power) {
  const out = { ...params };
  for (const key of POWERED) if (typeof out[key] === 'number') out[key] *= power;
  // A pack's summons (Zew zwierząt, Gaj wieków), each with its own power.
  if (Array.isArray(out.pack)) out.pack = out.pack.map((/** @type {Record<string, any>} */ one) => poweredParams(one, power));
  return out;
}

// The blows of a skill's summons, with the charge some of them come with,
// `times` stronger (summonForceOf).
/**
 * @param {Record<string, any>} params
 * @param {number} times
 * @returns {Record<string, any>}
 */
export function summonedParams(params, times) {
  const out = { ...params };
  for (const key of ['power', 'charge']) if (typeof out[key] === 'number') out[key] *= times;
  if (Array.isArray(out.pack)) out.pack = out.pack.map((/** @type {Record<string, any>} */ one) => summonedParams(one, times));
  return out;
}

/**
 * @param {Item} worn
 * @param {Content} content
 */
function itemWeapon(worn, content) {
  const item = upgradedItem(worn, content);
  const base = content.basesById[item.base];
  return {
    // The item's base and its family: the weapon the playback shows in a
    // blade's blow and how it swings (arena-fx.js).
    base: item.base,
    family: base.family ?? base.id,
    attackName: base.attackName,
    category: base.category,
    strike: strikeOf(base.strike, base.category),
    sound: base.sound,
    element: item.element,
    scaling: base.scaling,
    min: item.damage.min,
    max: item.damage.max,
    // The Zaklinaczka's zaklęcie żywiołu: extra damage of its element on top
    // of every blow, the game's share of it (#342, settlement.js, combat.js).
    ...(item.imbue?.element && { imbue: { element: item.imbue.element, share: imbueShare(item, content) } }),
  };
}

// Without a weapon the character fights with its fists, which hit like a weak
// common weapon of its level, with the stat its own weapons hit with (Siła
// for everybody until 23.12.2026, when a stat outside the class counted in
// full at the start of the game).
/**
 * @param {number} level
 * @param {Content} content
 * @param {string} scaling
 */
function unarmed(level, content, scaling) {
  const balance = content.balance;
  const { attackName, damageFactor, variance } = balance.combat.unarmed;
  const average = weaponDamage(budget(level, content.rarities[0].budget, balance), damageFactor, balance);
  const min = Math.max(1, Math.round(average * (1 - variance)));
  return { attackName, category: 'physical', strike: 'melee', sound: 'fist', scaling, min, max: Math.max(min, Math.round(average * (1 + variance))) };
}

// How many times harder and tougher a trip's creatures are, as [damage, HP]
// multipliers, by the difficulty the player chose: those of a Trudna
// wyprawa (`hard` true, 629 A) or of a Piekielna ('hell'), [1, 1] on a plain
// one. Nothing else changes a creature: the same one at the same level has
// the same HP and the same blow whoever fights it (the author, 27.12.2026:
// „Nie można zwiększać trudności jakimiś współczynnikami, musiałbyś działać
// na bazie stworów samych w sobie” and „Nie chcemy takich sztucznych
// mnożników, serio. I to jest ważna zasada do wszystkiego na przyszłość”).
// How hard a place is stands in its creatures' own numbers
// (data/monsters.json: `hpFactor` and the attack's `damageFactor`).
/**
 * @param {boolean | 'hell'} hard
 * @param {number} level The character's (on a Drużyna's trip the leader's).
 * @param {Content} content
 * @returns {[number, number]}
 */
export function challengeStrength(hard, level, content) {
  const mode = challengeMode(hard, level, content);
  return mode ? [mode.damage, mode.hp] : [1, 1];
}

// A curve by level (the companions' own by class level,
// balance.companions.classLevelCurve; the rewards' by the character's):
// points [level, multiplier], ×1 below the first, straight between two
// points and as the last past it; ×1 for an empty curve.
/**
 * @param {number} classLevel
 * @param {number[][]} [curve]
 * @returns {number}
 */
export function classLevelFactor(classLevel, curve = []) {
  if (curve.length === 0 || classLevel < curve[0][0]) return 1;
  const next = curve.findIndex(([at]) => at > classLevel);
  if (next === -1) return /** @type {number[]} */ (curve.at(-1))[1];
  const [fromLevel, from] = curve[next - 1];
  const [toLevel, to] = curve[next];
  return from + ((to - from) * (classLevel - fromLevel)) / (toLevel - fromLevel);
}

// The damage a point of a character's main stat gives to the stat's share
// of its blow base at its level (data/classes.json statDamage: points
// [character level, damage a point], straight between two, as the first
// before it and as the last past it); 0 without a curve.
/**
 * @param {number} level
 * @param {number[][]} [curve]
 * @returns {number}
 */
export function statDamagePerPoint(level, curve = []) {
  return curve.length === 0 ? 0 : classLevelFactor(Math.max(level, curve[0][0]), curve);
}

// How many times weaker a creature of `level` is (balance.monsters.weaker;
// the author, 24.11.2026: „Trzeba trochę zmniejszyc poziom trudności
// jednak, bo jest za silne wszystko. Tak z 2,5 raza łatwiej powinno być do
// 150 poziomu, 150-250 z 2 razy słabsze i od 250 1,5 razy słabsze”, and
// then „wygładź ten poziom trudności oczywiście”; on 25.11.2026, when a
// player found it too easy, „Daj coś pomiędzy ostatnimi dwoma poziomami
// trudności”: since then halfway, 1.75 up to 150 and 1.25 from 250): points
// [creature level, times weaker], straight between two, as the first
// before it and as the last past it; 1 for an empty curve.
/**
 * @param {number} level
 * @param {number[][]} [curve]
 * @returns {number}
 */
export const weakerBy = (level, curve = []) => (curve.length === 0 ? 1 : classLevelFactor(Math.max(level, curve[0][0]), curve));

// A creature's own numbers outside the trips (data/monsters.json,
// `outsideTrips`): the blow and the HP it had before 27.12.2026, when the
// strength of its place went into its numbers on a trip. What takes a
// creature away from its place, to a level or a fight of its own, measures it
// by these, with a table of its own by level (strengthAt); a creature
// without them has the same numbers everywhere.
/**
 * @param {Record<string, any>} monster
 * @returns {{ damageFactor: number, hpFactor: number, shapes?: Record<string, number> }}
 */
export const outsideTrips = (monster) => monster.outsideTrips ?? { damageFactor: monster.attack.damageFactor, hpFactor: monster.hpFactor };

// How many times harder and tougher the creatures of a module are at a
// level, [damage, HP], from the table in the module's data: points [level,
// damage, HP], or [level, both], straight between two, as the first before
// it and as the last past it. By the creature's level alone (the floor's,
// the stage's), so the same for everyone.
/**
 * @param {number} level
 * @param {number[][]} points
 * @returns {[number, number]}
 */
export function strengthAt(level, points) {
  const next = points.findIndex(([at]) => at > level);
  const [from, to] = next === 0 ? [points[0], points[0]] : next === -1 ? [points[points.length - 1], points[points.length - 1]] : [points[next - 1], points[next]];
  const share = from === to ? 0 : (level - from[0]) / (to[0] - from[0]);
  /** @param {number} index */
  const at = (index) => (from[index] ?? from[1]) + ((to[index] ?? to[1]) - (from[index] ?? from[1])) * share;
  return [at(1), at(2)];
}

// `groupFactor` weakens each member of a group, so two or three monsters are
// harder than one, but not two or three times harder.
// `strength`: [damage, HP] multipliers, the chosen difficulty's on a trip
// (challengeStrength) and the danger estimate's sample fights there, and
// the measure of its own of another place where creatures fight, by the
// creature's level (strengthAt), never by who fights it.
// `outside`: with its numbers from outside the trips (outsideTrips): the
// Labirynt, the Wieże, the Portale, the Sala prób, the events' fights, the
// Leże, the Podbój, the Wyprawa Gildii, the cards and the skill preview.
// `weaken`: false where the creature is no foe of the game's fights, so it
// keeps its strength without balance.monsters.weaker: the cards of Talia
// Systemu (the measure of their Atak and Życie) and the skill preview of
// the author's panel.
// `monster`: the creature itself, for one that lives in no data of the
// creatures (a World Boss, world-boss.js); else monstersById's.
/**
 * @param {{ monsterId: string, monster?: Record<string, any>, level: number, id: string, name?: string, position?: string, side?: string, groupFactor?: number, strength?: number[], weaken?: boolean, outside?: boolean }} fighter
 * @param {Content} content
 */
export function monsterCombatant({ monsterId, monster: own, level, id, name, position, side = 'enemy', groupFactor = 1, strength = [1, 1], weaken = true, outside = false }, content) {
  const balance = content.balance;
  const monster = own ?? content.monstersById[monsterId];
  // How hard its own blow and how much HP it has, on a trip or outside them.
  const { damageFactor, hpFactor, shapes: shapesFactors } = outside ? outsideTrips(monster) : { damageFactor: monster.attack.damageFactor, hpFactor: monster.hpFactor, shapes: undefined };
  /** @param {string} key */
  const stat = (key) => (monster.stats.base[key] ?? 0) + (monster.stats.growth[key] ?? 0) * (level - 1);
  // A monster's natural weapon and hide match the items a character usually
  // wears at its level (gearLevel), so at the fast first levels they lag
  // behind like the character's.
  const hide = balance.monsters.budgetBase + balance.items.budgetPerLevel * gearLevel(level, content);
  // Through the mid-game monsters hit harder and last longer, a little more
  // with each level (midGameShare in progression.js).
  const mid = balance.monsters.midGame;
  const stronger = midGameShare(level, mid);
  // From Omszałe Głazy on (coop.fromLevel), a little harder for the parties
  // that may go there (parties.js; the author: "zwiększ poziom trudności o
  // trochę od 25 lvla Postaci, czyli od Omszałych Głazów w górę").
  const coop = level >= balance.monsters.coop.fromLevel ? balance.monsters.coop : { damage: 0, hp: 0 };
  // From level 50 on, where companions and evolutions are in full play, they
  // grow stronger again, the same way (the author: "Od 50 lvla zwiększamy
  // curve trudności, bo wchodza na pełnej i towarzysze i ewolucje").
  const late = balance.monsters.lateGame;
  const later = midGameShare(level, late);
  // Past the second evolution (endGame), as the characters' skills and gear
  // keep growing, they grow on once more, the same way.
  const end = balance.monsters.endGame;
  const latest = midGameShare(level, end);
  const [strongerBlow, strongerHp] = strength;
  // And every creature weaker again by its own level (weakerBy), on top of
  // all of it, wherever it is fought: its blows and its HP each by the
  // square root, so the creature as a whole that many times weaker.
  const weakened = weaken ? 1 / Math.sqrt(weakerBy(level, balance.monsters.weaker?.curve)) : 1;
  // A creature's natural weapon from one of its attacks: its own, or one of
  // its shapes' (Weles, `shapes`).
  /**
   * @param {Record<string, any>} attack
   * @param {number} factor
   */
  const weaponOf = (attack, factor) => {
    const average =
      weaponDamage(hide, factor, balance) *
      balance.monsters.damageMultiplier *
      hpGrowth(level, balance) *
      groupFactor *
      (1 + mid.damage * stronger) *
      (1 + coop.damage) *
      (1 + late.damage * later) *
      (1 + end.damage * latest) *
      strongerBlow *
      weakened;
    return {
      attackName: attack.name,
      category: attack.category,
      strike: strikeOf(attack.strike, attack.category),
      sound: attack.sound,
      element: attack.element,
      scaling: attack.scaling,
      min: average * (1 - attack.variance),
      max: average * (1 + attack.variance),
      dot: attack.dot,
      // Ugrzęźnięcie and Wysysanie (combat.js).
      slow: attack.slow,
      drain: attack.drain,
      // Atak na tył szyku (463): its blows go to the one standing furthest
      // back (combat.js).
      ...(attack.target && { target: attack.target }),
      // Cios w cały szyk (666): the rest of the party takes this share of
      // each blow (combat.js).
      ...(attack.cleave && { cleave: attack.cleave }),
      // Cios w cel i tych obok (Prawia): the share only for those next to
      // the target (combat.js).
      ...(attack.near && { near: true }),
      // Nawia's blows (combat.js): Ogłuszenie, Cisza, two blows in a move,
      // the whole foremost row trampled, a second effect at once.
      ...(attack.stun && { stun: attack.stun }),
      ...(attack.silence && { silence: attack.silence }),
      ...(attack.hits && { hits: attack.hits }),
      ...(attack.trample && { trample: true }),
      ...(attack.dot2 && { dot2: attack.dot2 }),
      // The kind of the creature's blow in the playback, and its tone where
      // the attack names one (creature-fx.js).
      ...(attack.fx && { fx: attack.fx }),
      ...(attack.fxTone && { fxTone: attack.fxTone }),
    };
  };
  // Weles changes its shape with each move, and its blow with it; its first
  // shape is the one it starts with (combat.js).
  const shapes = monster.shapes?.map((/** @type {Record<string, any>} */ shape) => {
    const attack = shape.attack ?? monster.attack;
    return { name: shape.name, weapon: weaponOf(attack, shape.attack ? (shapesFactors?.[shape.id] ?? attack.damageFactor) : damageFactor), damageScale: damageScale(stat(attack.scaling), level, balance) };
  });
  // Its Odporność na magię (#193, 1689 A; formulas.js).
  const magicResist = creatureMagicResist(monster, level, balance);
  const rawHp = balance.monsters.hpBase + balance.character.hpPerVitality * stat('vitality') + balance.monsters.hpPerLevel * level;
  const hpMax = Math.max(
    1,
    Math.round(rawHp * hpFactor * groupFactor * (1 + mid.hp * stronger) * (1 + coop.hp) * (1 + late.hp * later) * (1 + end.hp * latest) * strongerHp * weakened),
  );
  return {
    id,
    side,
    name: name ?? monster.name,
    isPlayer: false,
    monsterId,
    family: monster.family,
    elite: Boolean(monster.elite),
    champion: Boolean(monster.champion),
    // Zasadzka (464): a fight with this creature starts with the creatures'
    // moves (combat.js).
    ...(monster.ambush && { ambush: true }),
    // Ukryty w mroku (666): the party does not choose it while a creature
    // without it still fights (combat.js).
    ...(monster.hidden && { hidden: true }),
    // Nawia (combat.js): Wróżda strikes back whoever strikes it, Wężowa
    // Panna's spring heals her each move, Kościej rises once, Weles changes
    // its shape.
    ...(monster.vengeance && { vengeance: monster.vengeance }),
    ...(monster.regen && { regen: monster.regen }),
    ...(monster.rises && { rises: monster.rises }),
    ...(shapes && { shapes }),
    groupFactor,
    position: position ?? monster.position,
    level,
    maxHp: hpMax,
    hp: hpMax,
    weapon: shapes ? shapes[0].weapon : weaponOf(monster.attack, damageFactor),
    scalingValue: stat(monster.attack.scaling),
    damageScale: shapes ? shapes[0].damageScale : damageScale(stat(monster.attack.scaling), level, balance),
    armor: creatureArmor(monster, level, content),
    magicResist,
    // More damage from these elements, e.g. { fire: 0.5 }: half as much again.
    weak: monster.weaknesses,
    // The creatures' own number (2), not the characters' (3 since
    // 20.11.2026), so they are no harder for it.
    dodgeRating: stat('dexterity') * (balance.monsters.dodgePerDexterity ?? balance.combat.dodgePerDexterity),
    critRating: stat('perception') * balance.combat.critPerPerception,
    willRating: stat('will') * balance.combat.willPerPoint,
    speed: speed(stat('dexterity'), level, balance),
    recovery: 0,
  };
}

// A creature's armour at a level: its hide, as the items a character wears
// there, and its Wytrzymałość. In a fight and on the Bestiariusz's list.
/**
 * @param {Record<string, any>} monster
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export function creatureArmor(monster, level, content) {
  const { balance } = content;
  const hide = balance.monsters.budgetBase + balance.items.budgetPerLevel * gearLevel(level, content);
  const endurance = (monster.stats.base.endurance ?? 0) + (monster.stats.growth.endurance ?? 0) * (level - 1);
  return Math.round(hide * balance.items.armorPerBudget * monster.armorFactor + endurance * balance.combat.armorPerEndurance);
}

// The share of the other's armour the blows of a unit skip in a fight: its
// Zręczność's and its Rdzeń's (combat.js, dexPierce and corePierce).
/**
 * @param {Record<string, any>} unit
 * @param {number} level The other's.
 * @param {Content['balance']} balance
 */
const pierced = (unit, level, balance) => 1 - (1 - armorPierce(unit, level, balance)) * (1 - (unit.coreArmorPierce ?? 0));

// What the report shows when a participant's stats are expanded with "+".
// `opponent`: the one it fights, or only the level of those it fights where
// they are many.
/**
 * @param {Combatant} unit
 * @param {number | Record<string, any>} opponent
 * @param {Content} content
 */
export function combatantView(unit, opponent, content) {
  const balance = content.balance;
  /** @type {Record<string, any>} */
  const other = typeof opponent === 'number' ? { level: opponent } : opponent;
  const opponentLevel = other.level;
  // How hard its plain blow strikes in this fight: a magic weapon's spells
  // (weaponSpell) and what a side Siła adds to it (`plainPower`).
  const strikes = unit.damageScale * (1 + (unit.damageBonus ?? 0)) * weaponSpell(unit, balance) * (unit.plainPower ?? 1);
  const skips = unit.weapon.category === 'magical' ? (unit.coreMagicPierce ?? 0) : pierced(unit, opponentLevel, balance);
  /** @param {number} value */
  const percent = (value) => Math.round(value * 100);
  return {
    id: unit.id,
    side: unit.side,
    name: unit.name,
    level: unit.level,
    position: unit.position,
    family: unit.family,
    classId: unit.classId,
    // A character's look: its portrait (its evolution's, once it has one)
    // and voice in the playback.
    appearance: unit.appearance,
    skin: unit.skin,
    evolution: unit.evolution,
    ...(unit.outfit && { outfit: unit.outfit }),
    ...(unit.form && { form: unit.form }),
    monsterId: unit.monsterId,
    // A companion from the Karczma shows its own bust (question 107 B), in
    // its form's look once it has evolved (#371).
    ...(unit.companion && { companion: true }),
    ...(unit.companionForm && { companionForm: unit.companionForm }),
    elite: unit.elite,
    champion: unit.champion ?? false,
    maxHp: unit.maxHp,
    hp: unit.hp,
    // The playback's mana bar (21.11.2026): the most mana and what the fight
    // starts with (full, or what the unit brings, never above its most, as
    // combat.js starts it); the events carry each change. A creature has
    // none, and no bar.
    ...(unit.maxMana > 0 && { maxMana: unit.maxMana, mana: Math.min(unit.maxMana, unit.mana ?? unit.maxMana) }),
    attack: unit.weapon.attackName,
    strike: unit.weapon.strike,
    // The weapon's base and family, whose picture swings in a blade's blow.
    ...(unit.weapon.base && { weapon: unit.weapon.base, weaponFamily: unit.weapon.family }),
    // The kind of hit sound (data/sounds.json).
    sound: unit.weapon.sound ?? null,
    // A creature's blow's look in the playback (creature-fx.js).
    ...(unit.weapon.fx && { fx: unit.weapon.fx }),
    ...(unit.weapon.fxTone && { fxTone: unit.weapon.fxTone }),
    element: unit.weapon.element ?? null,
    // With the damage bonus of potions, companions and events, as its blows
    // have it (combat.js; the code review, 12.11.2026).
    damage: `${Math.round(unit.weapon.min * strikes)}–${Math.round(unit.weapon.max * strikes)}`,
    armor: Math.round(unit.armor),
    // What its armour takes off the opponent's blows and its Odporność na
    // magię off the spells: the blow is the damage above less that (a player,
    // 24.12.2026: „Jak działa redukcja obrażeń?”).
    // Less what the other one's blows and spells skip of them (armorPierce,
    // the Rdzeń's pierces).
    guard: percent(reduction(unit.armor * (1 - pierced(other, unit.level, balance)), opponentLevel, balance)),
    resist: percent(reduction((unit.magicResist ?? 0) * (1 - (other.coreMagicPierce ?? 0)), opponentLevel, balance)),
    // The share its own weapon's blows skip: of the armour, or a spell's of
    // the Odporność.
    ...(skips >= 0.005 && { pierce: percent(skips) }),
    dodge: percent(cappedChance(unit.dodgeRating, opponentLevel, balance.combat.dodgeCap, balance)),
    crit: percent(cappedChance(unit.critRating, opponentLevel, balance.combat.critCap, balance)),
    speed: Math.round(unit.speed * 100) / 100,
  };
}
