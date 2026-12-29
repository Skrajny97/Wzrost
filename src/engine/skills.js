// @ts-check
// Skills (data/skills.json). At a class level milestone (classLevel, today
// only 10) the character learns one of the skills of its class there for a
// Skill Point, for good: its main development path (each skill's `path`),
// which will decide the class's evolutions. From
// balance.skills.secondClassLevel it may learn one more of them for a point,
// and the path left closes: of the three it knows at most
// balance.skills.paths. The first learned stays first in `character.skills`
// (keys keep the order they were added in). Every class level from
// unlockClassLevel to lastPointClassLevel brings Skill Points, and each point
// learns a skill or raises a learned one by a level, up to maxLevel. A skill's
// numbers grow evenly from level 1 to the top level ([from, to] in its
// params). The fight (combat.js) uses learned skills by their kind.
//
// After the class's evolution (evolutions.js) its skills are the
// evolution's two: they start at level 0, take the points back, grow to the
// evolutions' own top level (a skill's maxLevel) and the class levels after
// the evolution bring more points for them. The second form (class level
// 100) does the same once more, with a higher top level, and so does the
// third (class level 200).

import { WISE, isPowered, poweredParams, summonedParams, wiseParams } from './combatant.js';
import { gearKey, magicArmed } from './gear.js';
import { counted, decimalText, word } from './text.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {Record<string, any>} Character A character, as its row keeps it. */
/**
 * @typedef {{
 *   id: string, name: string, classId: string, classLevel: number, kind: string, mana: number, manaShare?: number,
 *   params: Record<string, any>, effect: string, cooldown?: number, maxLevel?: number,
 *   evolution?: string, from?: string, path?: string, style?: string, rarity?: string, description?: string,
 *   brief?: string, strong?: string, weak?: string,
 * }} Skill A skill of data/skills.json, or an evolution's (content.js).
 */
/** @typedef {{ code: string, message: string }} Block Why a skill cannot be learned or raised. */

// Kinds used instead of a plain blow on the character's move, at the start of
// a fight, and the moment its HP falls below the skill's mark; a stance
// (evolutions) wakes at the start of the character's move, besides its blow,
// and lasts a few of its moves. Harmonia żywiołów (harmony) works from the
// start of a fight. All but those from the start of a fight come back after
// their cooldown (29.12.2026, the author: „inne umiejętności jednorazowe też
// trzeba zaadresować”); Cud (miracle) raises the fallen once a fight.
export const ACTIVE_KINDS = new Set(['strike', 'sweep', 'heal', 'summon', 'mark', 'whirl']);
export const START_KINDS = new Set(['buff', 'coat', 'riposte', 'harmony']);
export const WOUND_KINDS = new Set(['guard', 'shield', 'evade']);
export const STANCE_KINDS = new Set(['stance']);
/** @param {{ kind: string }} skill */
export const comesBack = (skill) => !START_KINDS.has(skill.kind) && skill.kind !== 'miracle';

/**
 * @param {string} classId
 * @param {Content} content
 * @returns {Skill[]}
 */
export const skillsOfClass = (classId, content) => content.skills.filter((/** @type {Skill} */ skill) => skill.classId === classId);

// The top level of a skill: an evolution's own, else that of the classes'.
/**
 * @param {Skill} skill
 * @param {Content} content
 * @returns {number}
 */
export const topLevel = (skill, content) => skill.maxLevel ?? content.balance.skills.maxLevel;

// The stage of the character's evolution: 0 without one, 1 after the first,
// 2 after its second form, 3 after its third. An evolution the deployment
// has off counts as a first one.
/**
 * @param {Character} character
 * @param {Content} content
 * @returns {number}
 */
export const evolutionStage = (character, content) => (character.evolution ? (content.evolutionsById[character.evolution]?.stage ?? 1) : 0);

// The rules of each evolution stage's skills and points, the first one's
// first (content.js).
/**
 * @param {Content} content
 * @returns {Record<string, any>[]}
 */
const stagesOf = (content) => content.evolutionStages ?? (content.evolutionRules ? [content.evolutionRules] : []);

// The numbers of a skill at a level: a pair grows evenly from level 1 to the
// top level, a single value stays.
/**
 * @param {Skill} skill
 * @param {number} level
 * @param {Content} content
 * @returns {Record<string, any>}
 */
export function skillParams(skill, level, content) {
  const top = topLevel(skill, content);
  const share = (Math.min(Math.max(level, 1), top) - 1) / (top - 1);
  /** @param {Record<string, any>} params */
  const at = (params) => Object.fromEntries(Object.entries(params).map(([key, value]) => [key, Array.isArray(value) ? value[0] + (value[1] - value[0]) * share : value]));
  // A pack's summons (Zew zwierząt, Gaj wieków) have numbers of their own.
  const { pack, ...own } = skill.params;
  return pack ? { ...at(own), pack: pack.map(at) } : at(own);
}

// Skill Points: earned from the class level of the first milestone on, that
// one included (the author: "10 poziom powinien dawać już 1 Punkt
// Umiejętności"), up to lastPointClassLevel (the author: "nie dostaje
// punktu przy awansie z 49 na 50 lvl"), and spent one per level of each
// learned skill, the first level of the main path too (the author:
// "żadnych bonusów na start"). So they fill both paths to the top level,
// with none left (tools/validate-data.mjs).
/**
 * @param {Character} character
 * @param {Content} content
 * @returns {{ earned: number, spent: number, free: number }}
 */
export function skillPoints(character, content) {
  const { unlockClassLevel, lastPointClassLevel, pointsPerClassLevel } = content.balance.skills;
  let earned = Math.max(0, Math.min(character.classLevel, lastPointClassLevel) - unlockClassLevel + 1) * pointsPerClassLevel;
  // After each evolution the class levels up to its last point bring more
  // (the author: 40 back and 50 of class levels 50–99, 45 + 45; after the
  // second form 90 back and 100 of class levels 100–199, 95 + 95; after the
  // third 190 back and 100 of class levels 200–299, 145 + 145).
  let last = lastPointClassLevel;
  for (const rules of stagesOf(content).slice(0, evolutionStage(character, content))) {
    earned += Math.max(0, Math.min(character.classLevel, rules.lastPointClassLevel) - last) * rules.pointsPerClassLevel;
    last = rules.lastPointClassLevel;
  }
  const spent = Object.values(character.skills ?? {}).reduce((sum, level) => sum + level, 0);
  return { earned, spent, free: Math.max(0, earned - spent) };
}

// Whether a Skill Point is left that a learned skill could take, counted
// with the points the character has at class level `level` (an evolution
// level ahead), so a report of several class levels cannot slip past it.
/**
 * @param {Character} character
 * @param {number} level
 * @param {Content} content
 * @returns {boolean}
 */
export function pointsLeft(character, level, content) {
  const { free } = skillPoints({ ...character, classLevel: Math.max(character.classLevel, level) }, content);
  return free > 0 && Object.entries(character.skills ?? {}).some(([id, skillLevel]) => content.skillsById[id] && skillLevel < topLevel(content.skillsById[id], content));
}

// The skills of a milestone the character knows, in the order it learned them.
/**
 * @param {Skill[]} pool
 * @param {Record<string, number>} learned
 * @returns {Skill[]}
 */
const knownOf = (pool, learned) =>
  /** @type {Skill[]} */ (
    Object.keys(learned)
      .map((id) => pool.find((skill) => skill.id === id))
      .filter(Boolean)
  );

// The skills a character learned, with their numbers at their levels; an
// evolution's skill without a point yet does nothing.
/**
 * @param {Character} character
 * @param {Content} content
 * @returns {{ id: string, name: string, kind: string, mana: number, manaShare?: number, cooldown: number, level: number, params: Record<string, any> }[]}
 */
export function learnedSkills(character, content) {
  return Object.entries(character.skills ?? {})
    .filter(([id, level]) => content.skillsById[id] && level > 0)
    .map(([id, level]) => {
      const def = content.skillsById[id];
      // A skill priced in a share of the maximum mana (manaShare: the
      // Arkanista's line, 934 A and 935 A) gets its cost with the unit
      // (combatant.js), which knows the mana.
      return {
        id,
        name: def.name,
        kind: def.kind,
        mana: def.mana,
        ...(def.manaShare ? { manaShare: def.manaShare } : {}),
        cooldown: def.cooldown ?? 1,
        level,
        params: skillParams(def, level, content),
      };
    });
}

// Why a character cannot learn a skill, or null when it can: it must be of
// its class and at the milestone's class level, and each takes a Skill
// Point. Another one than the first waits for secondClassLevel, and no more
// than `paths` of a milestone can be known.
/**
 * @param {Character} character
 * @param {string} skillId
 * @param {Content} content
 * @returns {Block | null}
 */
export function learnBlock(character, skillId, content) {
  const skill = content.skillsById[skillId];
  if (!skill || skill.classId !== character.classId) return { code: 'unknown_skill', message: 'Twoja klasa nie ma takiej umiejętności.' };
  if (character.evolution || skill.evolution) return { code: 'evolution', message: 'Umiejętności ewolucji przychodzą z ewolucją, a ścieżki klasy znikają po niej.' };
  if (character.classLevel < skill.classLevel) {
    return { code: 'class_level', message: `Tę umiejętność wybierzesz od poziomu klasy ${skill.classLevel}.` };
  }
  const learned = character.skills ?? {};
  if (learned[skill.id]) return { code: 'known', message: 'Tę umiejętność już znasz.' };
  const { paths, secondClassLevel } = content.balance.skills;
  const pool = skillsOfClass(skill.classId, content).filter((other) => other.classLevel === skill.classLevel);
  const known = knownOf(pool, learned);
  if (known.length >= paths) return { code: 'chosen', message: 'Masz już dwie ścieżki tego wyboru. Trzecia jest zamknięta.' };
  if (known.length > 0 && character.classLevel < secondClassLevel) {
    return { code: 'class_level', message: `Ścieżkę poboczną dobierzesz od poziomu klasy ${secondClassLevel}.` };
  }
  if (skillPoints(character, content).free < 1) {
    return { code: 'no_points', message: known.length > 0 ? 'Ścieżka poboczna kosztuje 1 Punkt Umiejętności.' : 'Ścieżka główna kosztuje 1 Punkt Umiejętności.' };
  }
  return null;
}

// What the skills still need before the class's first evolution (the first
// of balance.progression.classEvolutionLevels), or null when nothing: every
// milestone below it with `paths` skills known (code second_path), and no
// Skill Point left that a known skill could take (skill_points). Counted with
// the points the character has at that level, so a report of several class
// levels cannot slip past it.
/**
 * @param {Character} character
 * @param {Content} content
 * @returns {{ code: string } | null}
 */
export function skillsBlock(character, content) {
  const level = content.balance.progression.classEvolutionLevels[0];
  const { maxLevel, paths } = content.balance.skills;
  const learned = character.skills ?? {};
  const pools = [...new Set(skillsOfClass(character.classId, content).map((skill) => skill.classLevel))].filter((classLevel) => classLevel < level);
  for (const classLevel of pools) {
    const pool = skillsOfClass(character.classId, content).filter((skill) => skill.classLevel === classLevel);
    if (knownOf(pool, learned).length < Math.min(paths, pool.length)) {
      return { code: 'second_path' };
    }
  }
  const { free } = skillPoints({ ...character, classLevel: Math.max(character.classLevel, level) }, content);
  const raisable = Object.entries(learned).some(([id, skillLevel]) => content.skillsById[id] && skillLevel < maxLevel);
  if (free > 0 && raisable) return { code: 'skill_points' };
  return null;
}

// Why the class waits at an evolution level, or null: { code, level }. Up
// to the first evolution, while the skills are not ready for it
// (skillsBlock), and when they are, until the evolution is chosen (evolve).
// After it, at the next evolution level while a Skill Point is left (the
// author, E8), and then until the second form is taken (evolve); after the
// second form the same at 200 for its third form, where the deployment has
// one, and after the last form, at the level after it while a point is
// left. The class waits there (applyHunt); a class already past the level
// waits for nothing.
/**
 * @param {Character} character
 * @param {Content} content
 * @returns {{ code: string, level: number } | null}
 */
export function evolutionBlock(character, content) {
  const levels = content.balance.progression.classEvolutionLevels;
  if (character.evolution) {
    const current = content.evolutionsById[character.evolution];
    const level = levels[current?.stage ?? 1];
    if (level === undefined || character.classLevel > level) return null;
    if (pointsLeft(character, level, content)) return { code: 'skill_points', level };
    return current && content.evolutions.some((/** @type {Record<string, any>} */ evolution) => evolution.from === current.id) ? { code: 'evolve', level } : null;
  }
  const level = levels[0];
  if (character.classLevel > level) return null;
  const block = skillsBlock(character, content);
  if (block) return { ...block, level };
  return content.evolutions.some((/** @type {Record<string, any>} */ evolution) => evolution.classId === character.classId) ? { code: 'evolve', level } : null;
}

// Why a learned skill cannot take `count` points at once, or null when it
// can.
/**
 * @param {Character} character
 * @param {string} skillId
 * @param {Content} content
 * @param {number} [count]
 * @returns {Block | null}
 */
export function raiseBlock(character, skillId, content, count = 1) {
  const level = character.skills?.[skillId];
  if (level === undefined || !content.skillsById[skillId]) return { code: 'not_learned', message: 'Tej umiejętności jeszcze nie znasz.' };
  const top = topLevel(content.skillsById[skillId], content);
  if (level >= top) return { code: 'max_level', message: 'Ta umiejętność ma już najwyższy poziom.' };
  if (level + count > top) return { code: 'max_level', message: 'Ta umiejętność nie ma już tylu poziomów do zdobycia.' };
  const { free } = skillPoints(character, content);
  if (free < 1) return { code: 'no_points', message: 'Nie masz wolnych Punktów Umiejętności.' };
  if (free < count) return { code: 'no_points', message: 'Nie masz tylu wolnych Punktów Umiejętności.' };
  return null;
}

// The numbers of a pack's summons (Zew zwierząt, Gaj wieków) as a skill's
// text names them: those of the first `{hp1%}`, `{power1%}`, of the second
// `{hp2%}`, `{charge2%}` (skillText; tools/validate-data.mjs).
/**
 * @param {Record<string, any>} params
 * @returns {Record<string, number>}
 */
export const packValues = (params) =>
  Object.fromEntries(
    (Array.isArray(params.pack) ? params.pack : []).flatMap((/** @type {Record<string, any>} */ one, /** @type {number} */ index) =>
      Object.entries(one)
        .filter(([, value]) => typeof value === 'number' || Array.isArray(value))
        .map(([key, value]) => [`${key}${index + 1}`, value]),
    ),
  );

// A heal's, a shield's or a like share as the cards write it: a whole
// percent, and below 10% with one decimal, or what Mądrość adds to a small
// one (Psalm's 2% a move) would be lost in the rounding.
/** @param {number} share */
const shownShare = (share) => (share < 0.1 ? Math.round(share * 1000) / 1000 : Math.round(share * 100) / 100);

// What a healing stance (Psalm, Aura życia) gives back in all its moves:
// its share of the max HP each move, as its card writes it (shownShare),
// times its moves, so that the card's sum is its own „3 × 21%”.
// It waits for someone of the party missing that much (combat.js, by the
// exact share, at most a percent apart), and its card names the number as
// `{healTotal%}` (#508, the author, 19.12.2026: „Aura życia jest opisana w
// sposób kompletnie niezrozumiały”).
/**
 * @param {Record<string, any>} params
 * @returns {Record<string, number | number[]>}
 */
export const regenValues = (params) => {
  if (!params.regen || params.heal === undefined || typeof params.turns !== 'number') return {};
  const turns = Math.round(params.turns);
  const total = (/** @type {number} */ share) => shownShare(share) * turns;
  return { healTotal: Array.isArray(params.heal) ? params.heal.map(total) : total(params.heal) };
};

// What Namaszczenie and the traits grown from it make bigger in a fight
// (combat.js): a blessing's bonuses, a choir's damage and a shield over the
// whole party, for the skills of the form that has the trait. The cards show
// it, as they show what Mądrość adds: Boska ochrona's said 39% and the
// fight gave 55% (the audit of 23.12.2026).
/**
 * @param {Skill} skill
 * @param {Record<string, any>} params
 * @param {Record<string, any> | null | undefined} trait
 * @returns {Record<string, any>}
 */
function anointedParams(skill, params, trait) {
  if (trait?.kind !== 'anointing') return params;
  const keys = skill.kind === 'buff' ? ['armor', 'resist', 'damage', 'speed'] : params.party && params.guard !== undefined ? ['guard'] : ['chorus'];
  return { ...params, ...Object.fromEntries(keys.filter((key) => typeof params[key] === 'number').map((key) => [key, params[key] * (1 + trait.params.bonus)])) };
}

// The shares of a blow among a skill's numbers, as the card tells them: of
// the damage the character's card shows, which has a magic weapon's spells in
// it (formulas.js weaponSpell). A spell or an element's effect over time of a
// class that fights with a blade or a bow strikes that much harder than its
// share of the weapon's blow, and a bear or an oak called by a mage, whose
// blows are no spells, that much softer (combat.js, spellPower).
const BLOWS = ['power', 'single', 'chainPower', 'charge', 'pierce', 'splash', 'perSoul'];
/**
 * @param {Skill} skill
 * @param {Record<string, any>} params
 * @param {Content} content
 * @returns {Record<string, any>}
 */
function shownBlows(skill, params, content) {
  const spells = content.balance.combat.spellPower ?? 1;
  const evolution = skill.evolution ? content.evolutionsById?.[skill.evolution] : null;
  const classId = skill.classId ?? evolution?.classId;
  if (spells === 1 || !classId || !content.classesById?.[classId]) return params;
  const armed = magicArmed(gearKey(classId, evolution?.id, content), content) ? spells : 1;
  // A summon strikes with an element unless it is a beast, a tree or a
  // skeleton (`physical`), or spits its poison (`dotEffect`).
  const blow = params.physical ? 1 : (params.category ?? (skill.kind === 'summon' && !params.dotEffect ? 'magical' : null)) === 'magical' ? spells : params.category === 'physical' ? 1 : armed;
  const dot = content.effectsById?.[params.dotEffect]?.element ? spells : 1;
  /** @type {(values: Record<string, any>) => Record<string, any>} */
  const shown = (values) =>
    Object.fromEntries(
      Object.entries(values).map(([key, value]) => {
        // An effect over time is told as a share of the blow that brings it.
        const times = key === 'dotPower' ? dot / blow : BLOWS.includes(key) ? blow / armed : 1;
        return [key, times === 1 ? value : typeof value === 'number' ? value * times : Array.isArray(value) && value.every((each) => typeof each === 'number') ? value.map((each) => each * times) : value];
      }),
    );
  return { ...shown(params), ...(Array.isArray(params.pack) && { pack: params.pack.map(shown) }) };
}

// The skill's effect in words at its numbers. {name} is a whole number,
// {name%} a percent (a small heal or shield with one decimal, shownShare), {name%.1} a percent with one decimal, {name pp}
// percentage points, {name.1} one decimal, {cooldown} the cooldown,
// {critPower%} the power with a critical hit and {name|one|few|many} the
// number with its words in their form (counted, text.js); the decimals and
// the points as the content's language writes them ("2,5", "2.5"; word()).
// A pack's summons' numbers by their place (packValues), a healing
// stance's whole heal (regenValues).
/**
 * @param {string} template
 * @param {Skill} skill
 * @param {Record<string, any>} params
 * @param {Content} content
 * @param {number} [critical] how many times harder the character's critical hit is, its Percepcja in it (combatant.js)
 * @returns {string}
 */
export function skillText(template, skill, params, content, critical = content.balance.combat.critMultiplier) {
  // A critical hit as the fight deals it (combat.js): with the crit damage
  // of the trait of the skill's evolution (Egzekucja: Zabójcza precyzja;
  // the code review, 12.11.2026: the card left it out).
  const evolution = skill.evolution ? content.evolutionsById?.[skill.evolution] : null;
  const critDamage = evolution?.trait?.params?.critDamage ?? 0;
  const given = shownBlows(skill, anointedParams(skill, params, evolution?.trait), content);
  /** @type {Record<string, any>} */
  const values = { ...given, ...packValues(given), ...regenValues(given), cooldown: skill.cooldown, critPower: (given.power ?? 0) * critical * (1 + critDamage) };
  return counted(template, values).replace(/\{(\w+)(%\.1|%| pp|\.1)?\}/g, (whole, name, format) => {
    const value = values[name];
    if (typeof value !== 'number') return whole;
    if (format === '%.1') return `${decimalText(value * 100, content)}%`;
    if (format === '%' && (name === 'healTotal' || WISE.includes(name))) return `${decimalText((name === 'healTotal' ? value : shownShare(value)) * 100, content)}%`;
    if (format === '%') return `${Math.round(value * 100)}%`;
    if (format === ' pp') return word(content, '{value} pkt proc.', { value: Math.round(value * 100) });
    if (format === '.1') return decimalText(value, content);
    return String(Math.round(value));
  }).replace('proc..', 'proc.');
}

// The cost of skills in mana (1045 B, the author: 17.11.2026, after „jako
// Łowca mam ponad 1200 many, a umiejętności kosztują po 1%”): `base` of the
// skill's own cost (at least 1) and `share` of the maximum mana, so a big
// pool of mana no longer makes the skills free; never less than the skill's
// own cost (the choice promised „klasy bez mądrości bez zmian”). Since
// 20.11.2026 twice as much (the author: „dwukrotne zwiększenie użycia to
// minimum, gracze mają tysiące jednostek many”): the whole own cost and 6%,
// and a skill priced in a share of the maximum mana (manaShare)
// `manaShareFactor` times that share. Without the rule in the data, the
// skill's own cost.
/**
 * @param {Content} content
 * @returns {{ base: number, share: number, manaShareFactor?: number } | null}
 */
export const manaCostRule = (content) => content.balance?.skills?.manaCost ?? null;
/**
 * @param {number} mana
 * @param {{ base: number, share: number }} rule
 */
const baseMana = (mana, rule) => Math.max(1, Math.round(mana * rule.base));
// What a skill of `mana` costs a character of `maxMana`, by the game's rule
// or by `rule`.
/**
 * @param {number} mana
 * @param {number} maxMana
 * @param {Content} content
 * @param {{ base: number, share: number } | null} [rule]
 */
export function skillMana(mana, maxMana, content, rule = manaCostRule(content)) {
  if (!rule || mana <= 0) return mana;
  return Math.max(mana, baseMana(mana, rule) + Math.round(maxMana * rule.share));
}

// The line about the cost and how often the skill works: from the start of a
// fight, once a fight (Cud alone) or at most every few moves; a mana shield
// costs its share of mana at the skill's level (`params`, skillParams).
// `maxMana`: the character's, for what the skill costs it (skillMana), with
// the parts of the cost when the share of the maximum mana counts; without
// it, the skill's own cost.
/**
 * @param {Skill} skill
 * @param {Content} content
 * @param {Record<string, any>} [params]
 * @param {number | null} [maxMana]
 * @returns {string}
 */
export function skillCost(skill, content, params = skill.params, maxMana = null) {
  // A share of the maximum mana: what a mana shield takes, or what the
  // Arkanista's line summons out of (934 A, 935 A), times the rule's
  // manaShareFactor (combatant.js).
  const share = typeof params.pool === 'number' ? params.pool : typeof skill.manaShare === 'number' ? skill.manaShare * (manaCostRule(content)?.manaShareFactor ?? 1) : null;
  if (share !== null) return content.texts.skillCostShare[0].replace('{share}', `${Math.round(share * 100)}%`).replace('{cooldown}', String(skill.cooldown ?? 1));
  // A rescue that must come whatever is left of the mana (Cud).
  if (skill.mana === 0) return content.texts.skillCostFree[0];
  // Odwrócenie losu and Przeznaczenie take none the first time in a fight.
  const key = params.firstFree ? 'skillCostFirstFree' : comesBack(skill) ? 'skillCostActive' : 'skillCostStart';
  // A skill with a cost pays a share of it and a share of the maximum mana
  // (balance.skills.manaCost, 1045 B; skillMana), never less than its own.
  const rule = manaCostRule(content);
  const mana = typeof maxMana === 'number' ? skillMana(skill.mana, maxMana, content) : skill.mana;
  const parts = rule && mana > skill.mana ? content.texts.skillCostExtra[0].replace('{base}', String(baseMana(skill.mana, rule))).replace('{share}', `${Math.round(rule.share * 100)}%`) : '';
  return content.texts[key][0]
    .replace('{mana}', String(mana))
    .replace('{extra}', parts)
    .replace('{cooldown}', String(skill.cooldown ?? 1));
}

// A skill's card: what it does at a level and, below the top, at the next;
// its cost for a character of `maxMana` (skillCost). Its heals and shields
// with the share more the character's Mądrość gives them (`force`, the
// combatant's wisdomForce; combatant.js) and its critical hit as many times
// harder as its Percepcja makes it (`critical`), and its blows as much
// stronger as its Intelekt makes them (`power`, the combatant's skillPower),
// its summons' as much more as its mana or its Percepcja does (`called`, its
// summonForce), so that the card says what the fight does.
/**
 * @param {Skill} skill
 * @param {number} level
 * @param {Content} content
 * @param {number | null} [maxMana]
 * @param {number} [force]
 * @param {number} [critical]
 * @param {number} [power]
 * @param {number} [called]
 */
export function skillView(skill, level, content, maxMana = null, force = 0, critical = undefined, power = 1, called = 0) {
  const top = topLevel(skill, content);
  /** @param {number} at */
  const effectAt = (at) => {
    const params = skillParams(skill, at, content);
    const healing = force > 0 ? wiseParams(params, 1 + force) : params;
    const wise = called > 0 && skill.kind === 'summon' ? summonedParams(healing, 1 + called) : healing;
    return skillText(skill.effect, skill, power !== 1 && isPowered(wise) ? poweredParams(wise, power) : wise, content, critical);
  };
  const shown = Math.max(1, level);
  return {
    id: skill.id,
    name: skill.name,
    // An evolution's skill grown from one of the class's (evolutions.js).
    from: skill.from ?? null,
    path: skill.path,
    style: skill.style,
    rarity: skill.rarity,
    classLevel: skill.classLevel,
    description: skill.description,
    // The simplified mode's card (#299): what it does in one short line,
    // and, for a path to pick, what it is best and weaker at.
    brief: skill.brief ?? null,
    strong: skill.strong ?? null,
    weak: skill.weak ?? null,
    // 0: not learned; the card then shows the effect at level 1.
    level,
    maxLevel: top,
    effect: effectAt(shown),
    next: level > 0 && level < top ? effectAt(level + 1) : null,
    cost: skillCost(skill, content, skillParams(skill, shown, content), maxMana),
  };
}

// The Umiejętności tab: the paths of each milestone of the class, each with
// its skill, the skills learned and the free points. A path's `state`: main
// or second (learned, in that order), pick (can be learned now), soon (the
// second waits for its class level), points (the second waits for a free
// Skill Point), closed (two are known, this one is shut) or locked (the
// milestone's class level is not reached). `ready` is true when there is
// something to do there: a path to pick or a point to spend. `evolution`:
// the first evolution's class level and `need`, what the skills still need
// before it (evolutionBlock's code, or null). `maxMana`: the character's,
// for the skills' costs (skillCost), and `force`, the share more its Mądrość
// gives their heals and shields, `critical`, its critical hit, `power`, how
// much stronger its Intelekt makes their blows, and `called`, how much
// stronger its mana or its Percepcja its summons' (skillView).
/**
 * @param {Character} character
 * @param {Content} content
 * @param {number | null} [maxMana]
 * @param {number} [force]
 * @param {number} [critical]
 * @param {number} [power]
 * @param {number} [called]
 */
export function skillsView(character, content, maxMana = null, force = 0, critical = undefined, power = 1, called = 0) {
  const learned = character.skills ?? {};
  const points = skillPoints(character, content);
  const { paths, secondClassLevel } = content.balance.skills;
  const evolution = character.evolution ? content.evolutionsById[character.evolution] : null;
  const levels = [...new Set(skillsOfClass(character.classId, content).map((skill) => skill.classLevel))].sort((a, b) => a - b);
  // The evolution's name over its skills, a woman's for a female character.
  const evolutionName = evolution && ((character.appearance === 'female' && evolution.nameFemale) || evolution.name);
  const pools = evolution
    ? // After the evolution: its two skills, the grown one first.
      [
        {
          classLevel: content.balance.progression.classEvolutionLevels[(evolution.stage ?? 1) - 1],
          open: true,
          evolution: evolution.id,
          chosen: evolution.skills,
          options: evolution.skills.map((/** @type {string} */ id, /** @type {number} */ index) => ({ ...skillView(content.skillsById[id], learned[id] ?? 0, content, maxMana, force, critical, power, called), path: evolutionName, state: index === 0 ? 'main' : 'second' })),
        },
      ]
    : levels.map((classLevel) => {
        const options = skillsOfClass(character.classId, content).filter((skill) => skill.classLevel === classLevel);
        const known = knownOf(options, learned).map((skill) => skill.id);
        /** @param {Skill} skill */
        const stateOf = (skill) => {
          if (known[0] === skill.id) return 'main';
          if (known.includes(skill.id)) return 'second';
          const block = learnBlock(character, skill.id, content);
          if (!block) return 'pick';
          if (block.code === 'chosen') return 'closed';
          if (block.code === 'no_points') return 'points';
          return known.length > 0 ? 'soon' : 'locked';
        };
        return {
          classLevel,
          open: character.classLevel >= classLevel,
          chosen: known,
          options: options.map((skill) => ({ ...skillView(skill, learned[skill.id] ?? 0, content, maxMana, force, critical, power, called), state: stateOf(skill) })),
        };
      });
  const raisable = Object.entries(learned).some(([id, level]) => content.skillsById[id] && level < topLevel(content.skillsById[id], content));
  const block = evolutionBlock(character, content);
  return {
    unlockLevel: content.balance.skills.unlockClassLevel,
    lastPointLevel: evolution ? (stagesOf(content)[(evolution.stage ?? 1) - 1] ?? content.evolutionRules).lastPointClassLevel : content.balance.skills.lastPointClassLevel,
    secondLevel: secondClassLevel,
    paths,
    evolution: { level: block?.level ?? content.balance.progression.classEvolutionLevels[0], need: block?.code ?? null },
    points: points.free,
    pools,
    ready: pools.some((pool) => pool.options.some((/** @type {{ state: string }} */ skill) => skill.state === 'pick')) || (points.free > 0 && raisable),
  };
}
