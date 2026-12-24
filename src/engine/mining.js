// @ts-check
// Górnictwo (data/professions.json: mining and minerals): the character digs
// in the Systemowa Kopalnia, with no fights and no risk, as it gathers herbs
// in the Zagajnik (professions.js): the slider sets the time, the
// profession's level the minerals the System shows and how many of them an
// hour, and the seed saved at the start what is found. It digs all it knows
// at once: the gems, one for each rarity (535 A), and the ores the
// jewellery's settings take (536 A). On the way it strikes veins of gold,
// which give on average a share of the gold an hour of exploring gives at the
// character's level (532 A: half). Minerals take no room in the bag, as
// materials do, and the scrapper buys them (533 A).

import { classLevelFactor } from './combatant.js';
import { countList, luckyPieces, masteryChance, professionLevelLines, professionProgress } from './professions.js';
import { countEvents, createRng } from './rng.js';
import { say } from './text.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ id: string, name: string, level: number, formerLevel?: number, perHour: number, kind?: string }} Mineral A mineral of data/professions.json. */

// The minerals the System shows at a level of Górnictwo.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {Mineral[]}
 */
export const knownMinerals = (level, content) => content.minerals.filter((/** @type {Mineral} */ mineral) => mineral.level <= level);

// Pieces of a mineral an hour at a level: more with each level, and `week`
// the factor of the week the digging began in (minerals, weeks.js).
/**
 * @param {Mineral} mineral
 * @param {number} level
 * @param {Content} content
 * @param {number} [week]
 * @returns {number}
 */
export const mineralsPerHour = (mineral, level, content, week = 1) => mineral.perHour * (1 + content.mining.yieldPerLevel * (level - 1)) * week;

// Whether a character of a profession's `level` is between a gem's level of
// before 0.8.49 and its level now (3053 A), so the page says what moved; and
// the levels the four gems moved to.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {boolean}
 */
export const gemsMovedFor = (level, content) => content.minerals.some((/** @type {Mineral} */ mineral) => mineral.formerLevel !== undefined && mineral.formerLevel <= level && level < mineral.level);
/**
 * @param {Content} content
 * @returns {number[]}
 */
export const movedGemLevels = (content) => content.minerals.filter((/** @type {Mineral} */ mineral) => mineral.formerLevel !== undefined).map((/** @type {Mineral} */ mineral) => mineral.level);

// The slider's times: the shortest, then every step up to the longest.
/**
 * @param {Content} content
 * @returns {number[]}
 */
export function miningMinutes(content) {
  const { min, step, max } = content.mining.minutes;
  return Array.from({ length: Math.floor((max - min) / step) + 1 }, (_, index) => min + index * step);
}

// The gold an hour of exploring gives at a character level, as measured
// (veins.explorationGold): straight between two measured levels, and below
// the first or past the last in proportion to the level.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export function explorationGold(level, content) {
  /** @type {[number, number][]} */
  const table = content.mining.veins.explorationGold;
  const [firstLevel, firstGold] = table[0];
  if (level <= firstLevel) return (firstGold * level) / firstLevel;
  for (let index = 1; index < table.length; index += 1) {
    const [toLevel, toGold] = table[index];
    if (level <= toLevel) {
      const [fromLevel, fromGold] = table[index - 1];
      return fromGold + ((toGold - fromGold) * (level - fromLevel)) / (toLevel - fromLevel);
    }
  }
  const [lastLevel, lastGold] = table[table.length - 1];
  return (lastGold * level) / lastLevel;
}

// The gold of the veins in an hour of digging at a character level: their
// share of what an hour of exploring gives, with the more gold an
// exploration gives from level 100 on (rewards.huntGold, 0.7.1), so they
// give the share their description promises at every level (#232).
/**
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export const veinGoldPerHour = (level, content) => content.mining.veins.share * explorationGold(level, content) * classLevelFactor(level, content.balance.rewards.huntGold);

// What a digging finds, from the seed: of each mineral known its expected
// count ± the spread, made whole, and at least one piece of the commonest,
// as a gathering always brings a herb; then the veins of gold, as many as
// come on average, each with its share of the hour's gold ± its spread.
// `week`: the factor of the week the digging began in (minerals, weeks.js),
// for the minerals, not the veins' gold. Past the mastery's level (952.4 A)
// each piece dug has the mastery's chance of one more (masteryChance),
// drawn after the rest, so the minerals and the veins come out as without
// it: `found` has them all, `lucky` those the mastery added.
// `former`: a digging begun before 0.8.49, whose gems open at the levels
// they had then (formerLevel, 3053 A).
/**
 * @param {{ minutes: number, level: number, characterLevel: number, seed: unknown, week?: number, former?: boolean }} digging
 * @param {Content} content
 * @returns {{ found: Record<string, number>, lucky: Record<string, number>, veins: number, gold: number }}
 */
export function mineMinerals({ minutes, level, characterLevel, seed, week = 1, former = false }, content) {
  const rng = createRng(seed);
  const { spread, veins } = content.mining;
  /** @type {Mineral[]} */
  const known = former ? content.minerals.filter((/** @type {Mineral} */ mineral) => (mineral.formerLevel ?? mineral.level) <= level) : knownMinerals(level, content);
  const hours = minutes / 60;
  /** @type {Record<string, number>} */
  const found = {};
  for (const mineral of known) {
    const count = countEvents(mineralsPerHour(mineral, level, content, week) * hours * rng.float(1 - spread, 1 + spread), rng);
    if (count > 0) found[mineral.id] = count;
  }
  if (Object.keys(found).length === 0 && known.length > 0) {
    found[known.reduce((best, mineral) => (mineral.perHour > best.perHour ? mineral : best)).id] = 1;
  }
  const count = countEvents(veins.perHour * hours, rng);
  const each = veinGoldPerHour(characterLevel, content) / veins.perHour;
  let gold = 0;
  for (let index = 0; index < count; index += 1) gold += Math.max(1, Math.round(each * rng.float(1 - veins.spread, 1 + veins.spread)));
  const lucky = luckyPieces(found, masteryChance(content.mining, level), rng);
  for (const [id, extra] of Object.entries(lucky)) found[id] += extra;
  return { found, lucky, veins: count, gold };
}

// The report of a digging: a line about the mine from the seed, the minerals
// found and the mastery's among them (`lucky`, mineMinerals), the veins of
// gold with their gold, the profession's new levels with their stats and the
// minerals the System revealed with them, and the character's XP.
/**
 * @param {Record<string, any>} digging
 * @param {Content} content
 */
export function miningReport({ minutes, startedAt, endsAt, seed, mined, before, after, character, xp, work }, content) {
  const { mining } = content;
  const texts = mining.texts;
  const profession = content.professionsById[mining.profession];
  /** @type {Mineral[]} */
  const revealed = content.minerals.filter((/** @type {Mineral} */ mineral) => mineral.level > before.level && mineral.level <= after.level);
  return {
    kind: 'minerals',
    placeName: mining.place.name,
    minutes,
    startedAt,
    endsAt,
    line: say(texts, 'report', createRng(`${seed}:line`).int(0, texts.report.length - 1)),
    minerals: Object.entries(/** @type {Record<string, number>} */ (mined.found)).map(([id, count]) => ({ id, name: content.mineralsById[id].name, count })),
    found: say(texts, 'found', 0, { minerals: countList(mined.found, content.mineralsById) }),
    lucky: Object.keys(mined.lucky ?? {}).length > 0 ? say(texts, 'lucky', 0, { minerals: countList(mined.lucky, content.mineralsById) }) : null,
    veins: mined.veins,
    gold: mined.gold,
    veinsText: mined.veins > 0 ? say(texts, 'veins', 0, { count: mined.veins, gold: mined.gold }) : say(texts, 'noVeins', 0),
    profession: professionProgress(profession, before, after, minutes),
    revealed: revealed.map((mineral) => mineral.id),
    summary: { xp, levelBefore: character.level, levelAfter: work.level, timePoints: work.timePoints },
    system: [
      ...professionLevelLines(profession, before, after, content),
      ...revealed.map((mineral, index) => say(texts, mineral.kind === 'ore' ? 'revealedOre' : 'revealed', index, { mineral: mineral.name })),
      ...work.messages,
    ],
  };
}
