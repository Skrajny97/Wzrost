// @ts-check
// The points of the statistics given by the player (data/stat-points.json;
// DECISIONS.md, "Rozdawanie punktów od nowa"; the author, 22.12.2026: "klasa
// daje tylko swoje główne statystyki, a resztę rozdaje gracz"): what the
// screens of the points tell of each stat, and what the change of the rule
// left missing. How many points a level gives, what the class gives by itself
// and the suggested spread are stats.js's (pointSources, computeStats,
// autoPointsOf), so the numbers have one place.

import { classSpans, evolutionOf, levelsIn } from './evolutions.js';
import { gearKey, pointSpreadOf, statAsOf, summonsFromMana } from './gear.js';
import { weaponStatsOf } from './side-stats.js';
import { statGivesOf } from './stat-gives.js';
import { autoDistribute, ownStatsOf, pointSources, spentPoints } from './stats.js';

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
// before 23.12.2026, where what it suggests changed (`before.spread`): in the
// parts of its class's old suggestion or of a form's of its line, but for
// what rounding level after level may move. Such points go out anew by the
// suggestion of today (engineCharacter in the server), also those a player
// gave by hand before the change: who took the game's word for it takes the
// new one too. A player's own spread is never touched.
/**
 * @param {Character} character
 * @param {Content} content
 * @returns {boolean}
 */
export function spreadBefore(character, content) {
  const sum = spentPoints(character);
  const known = content.statPoints.before.spread;
  if (sum === 0) return false;
  /** @param {Record<string, number> | undefined} parts */
  const lies = (parts) => {
    if (!parts) return false;
    const all = Object.values(parts).reduce((total, value) => total + value, 0);
    return content.statIds.every((/** @type {string} */ stat) => Math.abs((character.points[stat] ?? 0) - (sum * (parts[stat] ?? 0)) / all) <= Math.max(4, 0.05 * sum));
  };
  if (lies(pointSpreadOf(/** @type {{ classId: string, evolution?: string | null }} */ (character), content))) return false;
  for (let form = evolutionOf(character, content); form; form = form.from ? content.evolutionsById[form.from] : null) if (lies(known[form.id])) return true;
  return lies(known[character.classId]);
}

// As many points as the character has given, by the suggestion of today; the
// free ones stay free.
/**
 * @param {Character} character
 * @param {Content} content
 * @returns {Record<string, number>}
 */
export const bySuggestion = (character, content) => autoDistribute({ ...character, points: {} }, content, undefined, spentPoints(character));

// What a stat gives this character, in one sentence for the sliders and the
// stats screen: the stat its weapon hits with (`main`, and `mainQuick` where
// it gives its speed and its dodge too, as the Łowca's Siła, `mainFast` the
// speed alone, as the Arcydruid's Intelekt), another its
// class or line lives by (its class's words, `summons` of the forms whose
// summons live on it: on the mana, so on Mądrość, or on Percepcja, those of a form
// whose skills it strengthens too, as the Truciciel's Percepcja, or `own`),
// and any other (`side`). A side one that adds to the blows or to the skills names
// the main one, which adds more to both (the author, 24.12.2026: „opis
// Intelektu jest mega mylący jakby tylko on zwiekszal obrażenia z
// umiejętności”).
/**
 * @param {string} stat
 * @param {Character} character
 * @param {Content} content
 * @returns {string}
 */
export function statSentence(stat, character, content) {
  const { main, mainQuick, mainFast, texts } = content.statPoints;
  const words = texts[stat];
  const key = gearKey(character.classId, character.evolution, content);
  const mains = weaponStatsOf(key, content);
  const gives = statGivesOf(character, content)[stat] ?? {};
  if (mains.includes(stat)) return !(gives.speed > 0) ? main : gives.dodge > 0 ? mainQuick : mainFast;
  if (!ownStatsOf(character, content).includes(stat)) return (words.side ?? words.own).replace('{main}', content.statsById[mains[0]].name);
  if (words.summons && (gives.summons > 0 || (gives.mana > 0 && summonsFromMana(evolutionOf(character, content)?.id, content)))) return words.summons;
  if (words.ownSkills && gives.skills > 0) return words.ownSkills;
  return words[character.classId] ?? words.own ?? words.side;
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
