// @ts-check
// Alchemia (data/professions.json: brewing and potions): the character brews
// potions in the Systemowa Pracownia, one recipe at a time, with no fights
// and no risk. The profession's level shows the recipes and makes each potion
// quicker (since 0.8.49 the level alone, 3043 A: until then Jagna taught six
// of them, by the relation with her). Some recipes take beside the herbs an
// ingredient (`ingredients`, 1.12.2026, in place of the creatures'
// materials, the catalysts; the author: „Trzeba usunąć katalizatory z
// mikstur w miarę sprawnie a najlepiej zastąpić je tak, by wymagać użycia
// części albo ryb albo upraw”): a fish or a crop of the Spiżarnia, or a
// part of the Warsztat. The herbs and the ingredients for all the potions
// are taken at the start, and the seed saved then decides which potions
// come out twice. Stopped early, a brewing keeps the potions done and gives
// back the herbs and the ingredients for the rest. Potions stack in the
// bag, a stack to a place (herbs take none since 29.11.2026), and the work
// gives the character the little XP gathering gives (professions.js).

import { countList, masteryChance, professionLevelLines, professionProgress } from './professions.js';
import { createRng } from './rng.js';
import { say } from './text.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ id: string, name: string, level: number, herbs: Record<string, number>, ingredients?: Record<string, number> }} Recipe A potion of data/professions.json, as a recipe. */

// The recipes the System shows at a level of the brewing profession.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {Recipe[]}
 */
export const knownPotions = (level, content) => content.potions.filter((/** @type {Recipe} */ potion) => potion.level <= level);

// The minutes of one potion at a level: each level takes speedPerLevel of
// the first level's time off, down to `fastest` of it, and the Bractwo
// Zielarzy (589 B, brewFaster) `faster` of what is left.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export function potionMinutes(level, content, faster = 0) {
  const { potionMinutes: minutes, speedPerLevel, fastest } = content.brewing;
  return minutes * Math.max(fastest, 1 - speedPerLevel * (level - 1)) * (1 - faster);
}

// A brewing of `count` potions in whole minutes, rounded up (and to a
// thousandth first, so 10 × 9.9 stays 99).
/**
 * @param {number} count
 * @param {number} level
 * @param {Content} content
 */
export const brewMinutes = (count, level, content, faster = 0) => Math.ceil(Math.round(count * potionMinutes(level, content, faster) * 1000) / 1000);

// The most potions the longest brewing holds, whatever the goods at hand.
/**
 * @param {number} level
 * @param {Content} content
 */
export function brewCap(level, content, faster = 0) {
  const { maxMinutes } = content.brewing;
  let count = Math.floor(maxMinutes / potionMinutes(level, content, faster));
  while (count > 0 && brewMinutes(count, level, content, faster) > maxMinutes) count -= 1;
  return count;
}

// The most potions of a recipe brewed at once: as many as the longest
// brewing allows and the herbs and the ingredients at hand suffice for
// (`stock`: the bag's herbs, the Spiżarnia's fish and crops and the parts,
// by id, as a dish's in cooking.js).
/**
 * @param {Recipe} potion
 * @param {number} level
 * @param {Record<string, number>} stock
 * @param {Content} content
 */
export function mostPotions(potion, level, stock, content, faster = 0) {
  let count = brewCap(level, content, faster);
  for (const [id, need] of [...Object.entries(potion.herbs), ...Object.entries(potion.ingredients ?? {})]) count = Math.min(count, Math.floor((stock[id] ?? 0) / need));
  return count;
}

// The herbs `count` potions of a recipe take, by id.
/**
 * @param {Recipe} potion
 * @param {number} count
 * @returns {Record<string, number>}
 */
export const potionHerbs = (potion, count) => Object.fromEntries(Object.entries(potion.herbs).map(([id, need]) => [id, need * count]));

// The ingredients beside the herbs `count` potions of a recipe take, by
// id: none for a recipe of herbs alone.
/**
 * @param {Recipe} potion
 * @param {number} count
 * @returns {Record<string, number>}
 */
export const potionIngredients = (potion, count) => Object.fromEntries(Object.entries(potion.ingredients ?? {}).map(([id, need]) => [id, need * count]));

// The potions of a brewing of `count` over `minutes` done after `elapsed`
// ms: they come one after another, evenly.
/**
 * @param {number} count
 * @param {number} minutes
 * @param {number} elapsed
 */
export const potionsDone = (count, minutes, elapsed) => Math.min(count, Math.max(0, Math.floor((count * elapsed) / (minutes * 60000))));

// The chance of every potion brewed at a level of Alchemia to come out
// twice: bonusChance, and past the mastery's level (952.3 A) what the
// mastery adds to it (masteryChance), 5% at the 100th level and 15% at the
// 200th.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export const brewChance = (level, content) => content.brewing.bonusChance + masteryChance(content.brewing, level);

// The potions of `count` brewed at a `level` of Alchemia: each has its
// chance of one more (brewChance, and `extraChance` more for a brewing
// begun before 1.12.2026 with a rarer catalyst, src/server/brewing.js),
// drawn by the seed in order, so a brewing stopped early keeps the draws of
// the potions it made.
/**
 * @param {{ count: number, seed: unknown, extraChance?: number, level?: number }} brewing
 * @param {Content} content
 */
export function brewPotions({ count, seed, extraChance = 0, level = 1 }, content) {
  const rng = createRng(seed);
  const chance = Math.min(1, brewChance(level, content) + extraChance);
  let bonus = 0;
  for (let index = 0; index < count; index += 1) {
    if (rng.chance(chance)) bonus += 1;
  }
  return { count: count + bonus, bonus };
}

// What the scrapper pays for a potion, before the camp's Skup złomu:
// priceFactor times the price of its herbs and of its fish or crop beside
// them, as a dish's (3051 A, 0.8.49: until then the herbs alone); a part
// counts for nothing, or a part bought in the Skup złomu would pay back in
// a potion sold.
/**
 * @param {Recipe} potion
 * @param {Content} content
 * @returns {number}
 */
export const potionPrice = (potion, content) =>
  content.brewing.priceFactor *
  [...Object.entries(potion.herbs), ...Object.entries(potion.ingredients ?? {})].reduce((sum, [id, need]) => sum + ((content.herbsById[id] ?? content.pantryById[id])?.price ?? 0) * need, 0);

// The report of a brewing: a line about the workshop from the seed, the
// potions made and the lucky ones among them (all go into the bag, as
// potions take none of its places since 15.12.2026, #337), the
// profession's new levels with their stats and the recipes the System
// revealed with them, and the character's XP.
// `stopped`: the player called the character back before the end.
/**
 * @param {Record<string, any>} brewing
 * @param {Content} content
 */
export function brewingReport({ potion, minutes, startedAt, endsAt, seed, made, stopped, before, after, character, xp, work }, content) {
  const texts = content.brewing.texts;
  const profession = content.professionsById[content.brewing.profession];
  /** @type {Recipe[]} */
  const revealed = content.potions.filter((/** @type {Recipe} */ candidate) => candidate.level > before.level && candidate.level <= after.level);
  /** @param {number} count */
  const list = (count) => countList({ [potion.id]: count }, content.potionsById);
  return {
    kind: 'potions',
    placeName: content.brewing.place.name,
    minutes,
    startedAt,
    endsAt,
    line: say(texts, 'report', createRng(`${seed}:line`).int(0, texts.report.length - 1)),
    potion: { id: potion.id, name: potion.name, count: made.count, bonus: made.bonus },
    brewed: say(texts, 'brewed', 0, { potions: list(made.count) }),
    lucky: made.bonus > 0 ? say(texts, 'lucky', 0, { potions: list(made.bonus) }) : null,
    stopped: stopped ? say(texts, 'stopped', 0) : null,
    profession: professionProgress(profession, before, after, minutes),
    revealed: revealed.map((candidate) => candidate.id),
    summary: { xp, levelBefore: character.level, levelAfter: work.level, timePoints: work.timePoints },
    system: [
      ...professionLevelLines(profession, before, after, content),
      ...revealed.map((candidate, index) => say(texts, 'revealed', index, { potion: candidate.name })),
      ...work.messages,
    ],
  };
}
