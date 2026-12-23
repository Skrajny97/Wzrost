// @ts-check
// The points of the statistics given by the player (data/stat-points.json;
// DECISIONS.md, "Rozdawanie punktów od nowa"; the author, 22.12.2026: "klasa
// daje tylko swoje główne statystyki, a resztę rozdaje gracz"): what the
// screens of the points tell of each stat, and what the change of the rule
// left missing. How many points a level gives, what the class gives by itself
// and the suggested spread are stats.js's (pointSources, computeStats,
// autoPointsOf), so the numbers have one place.

import { classSpans, evolutionOf, levelsIn } from './evolutions.js';
import { autoPointsOf, gearKey, gearLists, statAsOf, summonsFromMana } from './gear.js';
import { weaponStatsOf } from './side-stats.js';
import { ownStatsOf, pointSources } from './stats.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {Record<string, any>} Character A character as the engine gets it (classId, level, classLevel, points…). */

// The main stats of the character's class, those its class levels give now
// (its form's, else its class's), the greater first.
/**
 * @param {Character} character
 * @param {Content} content
 * @returns {string[]}
 */
export function mainStatsOf(character, content) {
  const growth = /** @type {Record<string, number>} */ ((evolutionOf(character, content) ?? content.classesById[character.classId]).growth);
  return Object.keys(growth).filter((stat) => growth[stat] > 0).sort((a, b) => growth[b] - growth[a]);
}

// The points missing after the change (3335, as the author accepted it: "Kto
// miałby po zmianie mniej punktów niż dziś, dostanie różnicę"): what the
// levels of the character and of its class gave before it, points and the
// class's stats together, less what they give now. Counted once, as the
// points are given anew, and kept with them.
/**
 * @param {Character} character
 * @param {Content} content
 * @returns {number}
 */
export function pointsMissing(character, content) {
  const { before } = content.statPoints;
  const grew = before.growth[character.classId];
  const spans = classSpans(character, content).map((span) => ({ growth: span.owner.growth, levels: levelsIn(span, 2, character.classLevel) }));
  const was = spans.reduce((sum, span, stage) => sum + (grew[stage] ?? grew.at(-1)) * span.levels, 0) + before.level * (character.level - 1) + before.classLevel * (character.classLevel - 1);
  const from = pointSources(character, content);
  const now = spans.reduce((sum, span) => sum + /** @type {number[]} */ (Object.values(span.growth)).reduce((all, value) => all + value, 0) * span.levels, 0) + from.character + from.class;
  return Math.max(0, Math.round(was - now));
}

// What a stat gives this character, in one sentence for the sliders and the
// stats screen: in its class's words, or those of a small extra.
/**
 * @param {string} stat
 * @param {Character} character
 * @param {Content} content
 * @returns {string}
 */
export function statSentence(stat, character, content) {
  const words = content.statPoints.texts[stat];
  const key = gearKey(character.classId, character.evolution, content);
  if (weaponStatsOf(key, content).includes(stat)) {
    // The weapons that hit with it for everyone, or another kind that does
    // for this line (the Strzelec Burzy's bow with Intelekt).
    const { weapons } = gearLists(key, content);
    const usual = content.bases.some((/** @type {Record<string, any>} */ base) => base.scaling === stat && weapons.includes(base.family ?? base.id));
    return usual ? words.own : (words.hits ?? words.own);
  }
  if (ownStatsOf(character, content).includes(stat)) {
    const own = words.summons && summonsFromMana(evolutionOf(character, content)?.id, content) ? words.summons : (words.quick ?? words.own);
    // One the class's levels give and the suggested spread leaves out (a Mag's
    // Mądrość) has no dot by it, and says why.
    return words.grown && mainStatsOf(character, content).includes(stat) && !autoPointsOf(key, content)[stat] ? `${own} ${words.grown}` : own;
  }
  return words.side ?? words.own;
}

// Whether an affix of an item is of a stat outside the class of who wears it
// (`character`: its classId and evolution, or a companion's), and was not
// changed free yet (`freeReforged`: the places of the affixes that were):
// such a one the Zaklinaczka changes free once for two weeks after the change
// (3338). Not the armour's and the magic resistance's, which help everyone.
/**
 * @param {Record<string, any>} item
 * @param {number} index
 * @param {Character} character
 * @param {Content} content
 * @returns {boolean}
 */
export function affixOutside(item, index, character, content) {
  if (!Number.isInteger(index)) return false;
  const stat = item.affixes?.[index]?.stat;
  if (!content.statIds.includes(stat) || (item.freeReforged ?? []).includes(index)) return false;
  const as = statAsOf(gearKey(character.classId, character.evolution, content), content);
  return !ownStatsOf(character, content).includes(as[stat] ?? stat);
}
