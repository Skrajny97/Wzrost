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

// Whether the points of a character lie as „Rozdaj według klasy” once put
// them, where what it suggests changed since (`before.spread`: until
// 23.12.2026, and past the first evolution until 1.01.2027): in the parts of
// an old suggestion of its class or of a form of its line, but for what
// rounding level after level may move. Such points go out anew by the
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
  /** @param {Record<string, number>} parts */
  const lies = (parts) => {
    const all = Object.values(parts).reduce((total, value) => total + value, 0);
    return content.statIds.every((/** @type {string} */ stat) => Math.abs((character.points[stat] ?? 0) - (sum * (parts[stat] ?? 0)) / all) <= Math.max(4, 0.05 * sum));
  };
  if (lies(pointSpreadOf(/** @type {{ classId: string, evolution?: string | null }} */ (character), content))) return false;
  /** @param {string} id */
  const once = (id) => (known[id] ?? []).some(lies);
  for (let form = evolutionOf(character, content); form; form = form.from ? content.evolutionsById[form.from] : null) if (once(form.id)) return true;
  return once(character.classId);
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
// it gives its speed and its dodge too, as the Łowca's Siła, `mainKeen` its
// critical hits besides, as from the second evolution on, `mainDeft` the
// speed and the critical hits, as the Czempion Areny's Siła, `mainFast` the
// speed alone, as the Arcydruid's Intelekt; and after it a second one where
// it gives the mana its summons live on, `mainMana`, or strengthens their
// blows, `mainSummons`), another its
// class or line lives by (its class's words, `summons` of the forms whose
// summons live on it: on the mana, so on Mądrość, or on Percepcja, those of a form
// whose skills it strengthens too, as the Truciciel's Percepcja, or `own`),
// and any other (`side`). A side one that adds to the blows or to the skills names
// the main one, which adds more to both (the author, 24.12.2026: „opis
// Intelektu jest mega mylący jakby tylko on zwiekszal obrażenia z
// umiejętności”).
/**
 * @param {Record<string, number>} gives What a point of it gives (statGivesOf).
 * @param {string | undefined} evolution
 * @param {Content} content
 * @returns {string}
 */
function mainSentence(gives, evolution, content) {
  const { main, mainQuick, mainFast, mainKeen, mainDeft, mainMana, mainSummons } = content.statPoints;
  const [quick, agile, keen] = [gives.speed > 0, gives.dodge > 0, gives.crit > 0];
  const first = !quick ? main : agile ? (keen ? mainKeen : mainQuick) : keen ? mainDeft : mainFast;
  const second = gives.summons > 0 ? mainSummons : gives.mana > 0 && summonsFromMana(evolution, content) ? mainMana : null;
  return second ? `${first} ${second}` : first;
}

/**
 * @param {string} stat
 * @param {Character} character
 * @param {Content} content
 * @returns {string}
 */
export function statSentence(stat, character, content) {
  const { texts } = content.statPoints;
  const words = texts[stat];
  const key = gearKey(character.classId, character.evolution, content);
  const mains = weaponStatsOf(key, content);
  const gives = statGivesOf(character, content)[stat] ?? {};
  if (mains.includes(stat)) return mainSentence(gives, evolutionOf(character, content)?.id, content);
  if (!ownStatsOf(character, content).includes(stat)) return (words.side ?? words.own).replace('{main}', content.statsById[mains[0]].name);
  if (words.summons && (gives.summons > 0 || (gives.mana > 0 && summonsFromMana(evolutionOf(character, content)?.id, content)))) return words.summons;
  if (words.ownSkills && gives.skills > 0) return words.ownSkills;
  return words[character.classId] ?? words.own ?? words.side;
}
