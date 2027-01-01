// @ts-check
// What a point of each statistic gives a character (DECISIONS.md, „Statystyki
// i balans raz a porządnie”; the author, 23.12.2026: „u jednej klasy
// statystyka może dawać coś innego niż u drugiej i w innym stopniu” and
// „niech te poboczne statystyki, w które gracz może rozdawać punkty też coś
// dają każdej klasie”): each class has a table of its own (`statGives` in
// data/classes.json), all eight stats with every effect of theirs and how
// much of it a point gives, and a form may change a part of it
// (evolutions.json), for itself and the forms after it. The blow of the stat
// the weapon hits with is apart (statDamage), and so is what a point of
// Siła or Intelekt gives outside the fights (side-stats.js).

import { evolutionOf } from './evolutions.js';
import { kValue, reduction } from './formulas.js';
import { gearKey, statAsOf } from './gear.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {Record<string, Record<string, number>>} Gives By the stat, then by the effect: how much a point gives. */

// The effects a table may name.
// Added up, so many a point: `hp`, `armor`, `magicResist`, `mana`; the
// ratings `dodge`, `crit` and `effectResist`, whose chance comes from them
// against K of the opponent's level; `speed`, the points the speed counts.
// By the points against K of the character's own level (kValue), so a point
// is worth as much at every level and none goes to waste, so many times
// points/K: `blows` (every blow and skill), `plain` (the blows without a
// skill), `skills`, `summons` (the blows of the summons alone, summonForceOf),
// `heals` (the heals and the shields), `critPower`. And `recovery`, up to this share of the missing HP more after
// a won fight on an exploration (recoveryShare).
export const STAT_EFFECTS = ['hp', 'armor', 'magicResist', 'mana', 'dodge', 'crit', 'effectResist', 'speed', 'blows', 'plain', 'skills', 'summons', 'heals', 'critPower', 'recovery'];

/** @type {WeakMap<Content, Map<string, Gives>>} */
const cache = new WeakMap();

// The table of a character: its class's, with the stats its line counts as
// others in their place (`as`: the Łowca's Siła gives what the Łucznik's
// Zręczność does, and its Siła of before gives no more of its own), and over
// it, effect by effect, what the forms of its line up to its own change.
/**
 * @param {Record<string, any>} character
 * @param {Content} content
 * @returns {Gives}
 */
export function statGivesOf(character, content) {
  let known = cache.get(content);
  if (!known) cache.set(content, (known = new Map()));
  const id = `${character.classId}:${character.evolution ?? ''}`;
  const kept = known.get(id);
  if (kept) return kept;
  /** @type {Gives} */
  const gives = Object.fromEntries(Object.entries(content.classesById[character.classId]?.statGives ?? {}).map(([stat, effects]) => [stat, { .../** @type {Record<string, number>} */ (effects) }]));
  const as = statAsOf(gearKey(character.classId, character.evolution, content), content);
  for (const [from, to] of Object.entries(as)) {
    gives[to] = gives[from] ?? {};
    delete gives[from];
  }
  /** @type {Record<string, any>[]} */
  const line = [];
  for (let form = character.evolution ? content.evolutionsById?.[character.evolution] : null; form; form = form.from ? content.evolutionsById[form.from] : null) line.unshift(form);
  // A form before it that hit with the stat this one counts as another (the
  // Inkwizytor's Intelekt, the Wielki Inkwizytor's Siła) leaves it what it
  // changed in that other one's place too.
  for (const form of line) for (const [stat, effects] of Object.entries(form.statGives ?? {})) gives[as[stat] ?? stat] = { ...gives[as[stat] ?? stat], .../** @type {Record<string, number>} */ (effects) };
  known.set(id, gives);
  return gives;
}

// What all the points together give of an effect, by the stats that give it.
/**
 * @param {string} effect
 * @param {Record<string, number>} totals
 * @param {Gives} gives
 * @returns {{ id: string, value: number }[]}
 */
export const givenParts = (effect, totals, gives) =>
  Object.entries(gives).flatMap(([id, effects]) => (effects[effect] ? [{ id, value: effects[effect] * Math.max(0, totals[id] ?? 0) }] : []));

/**
 * @param {string} effect
 * @param {Record<string, number>} totals
 * @param {Gives} gives
 */
export const given = (effect, totals, gives) => givenParts(effect, totals, gives).reduce((sum, part) => sum + part.value, 0);

// The effects that go by the points against K of the character's level.
/**
 * @param {string} effect
 * @param {Record<string, number>} totals
 * @param {Gives} gives
 * @param {number} level
 * @param {Content} content
 */
export const givenShare = (effect, totals, gives, level, content) => given(effect, totals, gives) / kValue(level, content.balance);

// How much harder the second statistic of a summoner makes its summons
// strike, beside the main one, by which every blow goes (the author,
// 26.12.2026, of a Druid whose Artefakt of Mana gave nearly nothing: „Druid
// A”, for „wszystkie formy Druida i większości tych, co korzystają z
// Przywołańców”). The Arkanista's line, the Stwórca Żywiołów and the Miecz
// Niebios by their mana, so by Mądrość (their trait's `summonMana`); the
// Łowca's line and the Nekromanta's by Percepcja (`summons` in the table):
// „Łowcy można zrobić to samo co Druidowi, tylko w oparciu o Percepcję”.
// Both so many times the points/K more, as the effects above, so they are
// worth as much at every level.
/**
 * @param {Record<string, any> | null | undefined} feat The form's trait's params.
 * @param {number} mana The maximum mana.
 * @param {Record<string, number>} totals
 * @param {Gives} gives
 * @param {number} level
 * @param {Content} content
 */
export const summonForceOf = (feat, mana, totals, gives, level, content) => ((feat?.summonMana ?? 0) * mana) / kValue(level, content.balance) + givenShare('summons', totals, gives, level, content);

// The share of the missing HP that is back after a won fight on an
// exploration: `own` for everybody (balance, the class's base, the place and
// the Rdzeń), and of what is left up to `recovery` of each stat that gives
// it, by its points against K of the level, as the Pancerz takes the blows:
// it never reaches the whole, so every point gives something (until
// 23.12.2026 a point of a Kleryk's Mądrość gave 0.2% flat, over the whole
// from about the 60th level on; a player: „nie powinien on przekraczać
// 100%”).
/**
 * @param {number} own
 * @param {Record<string, number>} totals
 * @param {Gives} gives
 * @param {number} level
 * @param {Content} content
 */
export function recoveryShare(own, totals, gives, level, content) {
  const base = Math.min(1, Math.max(0, own));
  const more = Object.entries(gives).reduce((sum, [stat, effects]) => sum + (effects.recovery ?? 0) * reduction(Math.max(0, totals[stat] ?? 0), level, content.balance), 0);
  return base + (1 - base) * Math.min(1, more);
}

// How many times more HP a form gives than its class before the evolution:
// from a point of Witalność and from a level alike (`hp` in evolutions.json),
// its own or that of the form before it in its line, 1 before the evolution.
/**
 * @param {Record<string, any>} character
 * @param {Content} content
 * @returns {number}
 */
export function formHpOf(character, content) {
  for (let form = evolutionOf(character, content); form; form = form.from ? content.evolutionsById[form.from] : null) if (form.hp !== undefined) return form.hp;
  return 1;
}

// How many times more HP a level gives after so many evolutions, the same
// for every class (balance.statRule.evolutionHp, by the form's stage; 1
// before the first): a new form is felt in the HP at once, and the class
// levels up to the next evolution bring the rest, evenly from the first
// number to the second (24.12.2026: the HP of the items and of the points
// had grown faster and faster inside a stage, and nobody may see less).
/**
 * @param {Record<string, any>} character
 * @param {Content} content
 * @returns {number}
 */
export function evolvedLevelHp(character, content) {
  const form = evolutionOf(character, content);
  if (!form) return 1;
  const { evolutionHp } = content.balance.statRule;
  const { classEvolutionLevels, maxLevel } = content.balance.progression;
  const stage = Math.min(form.stage ?? 1, evolutionHp.length);
  const [first, last] = evolutionHp[stage - 1];
  const from = classEvolutionLevels[stage - 1];
  const to = classEvolutionLevels[stage] ?? maxLevel;
  const way = Math.min(1, Math.max(0, (character.classLevel - from) / (to - from)));
  return first + (last - first) * way;
}
