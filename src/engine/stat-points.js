// @ts-check
// The points of the statistics given by the player (data/stat-points.json;
// DECISIONS.md, "Rozdawanie punktów od nowa"; the author, 22.12.2026: "klasa
// daje tylko swoje główne statystyki, a resztę rozdaje gracz"): what the
// screens of the points tell of each stat, and what the change of the rule
// left missing. How many points a level gives, what the class gives by itself
// and the suggested spread are stats.js's (pointSources, computeStats,
// autoPointsOf), so the numbers have one place.

import { classSpans, evolutionOf, levelsIn } from './evolutions.js';
import { autoPointsOf, gearKey, gearLists, pointSpreadOf, statAsOf, summonsFromMana } from './gear.js';
import { weaponStatsOf } from './side-stats.js';
import { ownStatsOf, pointSources, spentPoints } from './stats.js';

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

// Whether the points of a character lie as „Rozdaj według klasy” put them
// before 23.12.2026, when what it suggests changed for some lines
// (`pointSpread`): in the parts of the stats its class or a form of its line
// lives by (autoPoints), but for what rounding level after level may move.
// Where the game gives the points out by itself, they go out anew by the
// suggestion of today (engineCharacter in the server); a player's own spread
// is never touched.
/**
 * @param {Character} character
 * @param {Content} content
 * @returns {boolean}
 */
export function spreadBefore(character, content) {
  const sum = spentPoints(character);
  if (sum === 0) return false;
  /** @param {Record<string, number>} parts */
  const lies = (parts) => {
    const all = Object.values(parts).reduce((total, value) => total + value, 0);
    return all > 0 && content.statIds.every((/** @type {string} */ stat) => Math.abs((character.points[stat] ?? 0) - (sum * (parts[stat] ?? 0)) / all) <= Math.max(4, 0.05 * sum));
  };
  if (lies(pointSpreadOf(/** @type {{ classId: string, evolution?: string | null }} */ (character), content))) return false;
  /** @type {Record<string, any> | null} */
  let form = evolutionOf(character, content);
  while (form) {
    if (lies(autoPointsOf(gearKey(character.classId, form.id, content), content))) return true;
    form = form.from ? content.evolutionsById[form.from] : null;
  }
  return lies(autoPointsOf(character.classId, content));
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
    // The summons of the Arkanista's and the Druid's lines have their HP from
    // the mana, so from Mądrość.
    if (words.summons && summonsFromMana(evolutionOf(character, content)?.id, content)) return words.summons;
    return words.quick ?? words.own;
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
