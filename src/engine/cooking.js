// @ts-check
// Gotowanie (data/professions.json: cooking and dishes; 999.3-999.5 v2,
// accepted by the author on 16.11.2026, the dishes of 1003): the character
// cooks dishes in the Systemowa Kuchnia as it brews potions in the Pracownia
// (brewing.js): a recipe and how many, its fish and crops taken from the
// Spiżarnia and its herbs from the bag at the start, one dish after
// another, each level faster, and past the mastery a chance of a dish
// twice. The dishes go to the Spiżarnia, and the innkeeper buys them.
//
// A dish chosen as the character sets out on an exploration is eaten (the
// meal, 999.5 v2: „Potrawa działa przez 4 godziny wypraw: wyprawa
// 4-godzinna zużywa ją całą, a krótsze wyprawy zużywają jej czas po kolei,
// aż minie 4 godziny”): its bonuses (999.4) work through meal.minutes of
// explorations, each using up its own length of them; an exploration longer
// than what is left gets them for that share of its time. The better dishes
// join two or three bonuses, the finest four, of seven kinds (the author,
// 16.11.2026: „Trzeba troche lepsze te bonusy dać i niech się łączą w
// lepszych potrawach większą roznorodnosc tez trzeba”).
//
// Up to meal.portions portions of one dish work at once (the author,
// 20.11.2026: „Dajemy możliwość stackowania bonusów z potraw, bo Gotowanie
// dużej ilości potraw jest bezsensowne maksymalnie do 3 potraw jednego
// rodzaju na raz (i analogicznie dodane 3x procenty danej potrawy)”): their
// bonuses add up, all of them, and every portion eaten gives the meal its
// full time again, one timer for them all. Up to meal.most portions can be
// eaten (#335, the author, 15.12.2026, with explorations of up to 8 hours:
// „Posiłki pozwól zużywać w ilości większej w związku z 8-godzinnymi
// wyprawami - czyli nawet 6 na raz, by obejmował posiłek x3 całą
// wyprawę”): those past meal.portions lengthen the meal instead, each by
// its share of meal.minutes, so 6 of them give ×3 for 8 hours.

import { countList, masteryChance, professionLevelLines, professionProgress } from './professions.js';
import { createRng } from './rng.js';
import { say } from './text.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ kind: string, value: number }} Bonus A meal's bonus: its kind and how much (a share in percent, or percentage points for `rare`). */
/** @typedef {{ id: string, name: string, level: number, ingredients: Record<string, number>, bonuses: Bonus[], description: string }} Dish A dish of data/professions.json. */
/** @typedef {{ dish: string, left: number, portions: number }} Meal The meal a character has eaten: its dish, the minutes of explorations it still works for, and how many portions of it were eaten together (their bonuses work mealStrength times). */

// The recipes the System shows at a level of Gotowanie.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {Dish[]}
 */
export const knownDishes = (level, content) => content.dishes.filter((/** @type {Dish} */ dish) => dish.level <= level);

// The minutes of one dish at a level: each level takes speedPerLevel of the
// first level's time off, down to `fastest` of it, as a potion's, and the
// Bractwo Łowców (3045 A, cookFaster) `faster` of what is left.
/**
 * @param {number} level
 * @param {Content} content
 * @param {number} [faster]
 * @returns {number}
 */
export function dishMinutes(level, content, faster = 0) {
  const { dishMinutes: minutes, speedPerLevel, fastest } = content.cooking;
  return minutes * Math.max(fastest, 1 - speedPerLevel * (level - 1)) * (1 - faster);
}

// A cooking of `count` dishes in whole minutes, rounded up (and to a
// thousandth first, so 10 × 9.9 stays 99).
/**
 * @param {number} count
 * @param {number} level
 * @param {Content} content
 * @param {number} [faster]
 */
export const cookMinutes = (count, level, content, faster = 0) => Math.ceil(Math.round(count * dishMinutes(level, content, faster) * 1000) / 1000);

// The most dishes the longest cooking holds, whatever the goods at hand.
/**
 * @param {number} level
 * @param {Content} content
 * @param {number} [faster]
 */
export function cookCap(level, content, faster = 0) {
  const { maxMinutes } = content.cooking;
  let count = Math.floor(maxMinutes / dishMinutes(level, content, faster));
  while (count > 0 && cookMinutes(count, level, content, faster) > maxMinutes) count -= 1;
  return count;
}

// The most dishes of a recipe cooked at once: as many as the longest
// cooking allows and the ingredients (`stock`: the Spiżarnia's and the
// bag's herbs, by id) suffice for.
/**
 * @param {Dish} dish
 * @param {number} level
 * @param {Record<string, number>} stock
 * @param {Content} content
 * @param {number} [faster]
 */
export function mostDishes(dish, level, stock, content, faster = 0) {
  let count = cookCap(level, content, faster);
  for (const [id, need] of Object.entries(dish.ingredients)) count = Math.min(count, Math.floor((stock[id] ?? 0) / need));
  return count;
}

// The ingredients `count` dishes of a recipe take, by id.
/**
 * @param {Dish} dish
 * @param {number} count
 * @returns {Record<string, number>}
 */
export const dishIngredients = (dish, count) => Object.fromEntries(Object.entries(dish.ingredients).map(([id, need]) => [id, need * count]));

// The dishes of a cooking of `count` over `minutes` done after `elapsed`
// ms: one after another, evenly, as potions (brewing.js, potionsDone; not
// imported, as brewing.js comes round to hunt.js, which needs this module).
/**
 * @param {number} count
 * @param {number} minutes
 * @param {number} elapsed
 */
export const dishesDone = (count, minutes, elapsed) => Math.min(count, Math.max(0, Math.floor((count * elapsed) / (minutes * 60000))));

// The chance of every dish cooked at a level of Gotowanie to come out
// twice: bonusChance, and past the mastery's level what the mastery adds.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export const cookChance = (level, content) => (content.cooking.bonusChance ?? 0) + masteryChance(content.cooking, level);

// The dishes of `count` cooked at a `level` of Gotowanie: each has its
// chance of one more, drawn by the seed in order, so a cooking stopped
// early keeps the draws of the dishes it made.
/**
 * @param {{ count: number, seed: unknown, level?: number }} cooking
 * @param {Content} content
 */
export function cookDishes({ count, seed, level = 1 }, content) {
  const rng = createRng(seed);
  const chance = Math.min(1, cookChance(level, content));
  let bonus = 0;
  for (let index = 0; index < count; index += 1) {
    if (chance > 0 && rng.chance(chance)) bonus += 1;
  }
  return { count: count + bonus, bonus };
}

// What the innkeeper pays for a dish: the Spiżarnia's price (content.js,
// pantryOf), priceFactor times its ingredients'.
/**
 * @param {Dish} dish
 * @param {Content} content
 * @returns {number}
 */
export const dishPrice = (dish, content) => content.pantryById[dish.id]?.price ?? 0;

// A dish's bonuses in words, of `portions` portions together, each value
// that many times: "+12% XP z wyprawy, +10% szansy na skrzynię wśród
// znalezisk" (cooking.bonuses).
/**
 * @param {{ bonuses: Bonus[] }} dish
 * @param {Content} content
 * @param {number} [portions]
 * @returns {string}
 */
export const mealBonusText = (dish, content, portions = 1) =>
  dish.bonuses.map((bonus) => content.cooking.bonuses[bonus.kind].replace('{value}', String(bonus.value * portions))).join(', ');

// A meal's name: its dish's, from two portions on with them ("Żurek ×2").
/**
 * @param {{ name: string }} dish
 * @param {number} portions
 * @param {Content} content
 * @returns {string}
 */
export const mealName = (dish, portions, content) => (portions > 1 ? say(content.cooking.texts, 'portions', 0, { dish: dish.name, count: portions }) : dish.name);

// How many times a meal of `portions` portions gives its dish's bonuses:
// once for each, up to meal.portions (#335: those past it lengthen it).
/**
 * @param {number} portions
 * @param {Content} content
 * @returns {number}
 */
export const mealStrength = (portions, content) => Math.min(portions, content.cooking.meal.portions);

// The minutes of explorations a meal of `portions` portions works for:
// meal.minutes up to meal.portions, and past them each portion its share
// of meal.minutes more (#335: 6 portions, ×3 for 8 hours).
/**
 * @param {number} portions
 * @param {Content} content
 * @param {number} [longer] How many times longer, with the oak's Syta potrawa (3369).
 * @returns {number}
 */
export const mealMinutes = (portions, content, longer = 1) => Math.round(((content.cooking.meal.minutes * portions) / mealStrength(portions, content)) * longer);

// A meal of `portions` portions as the page shows it before it is eaten: its
// name and bonus in words, how many times its bonuses work (`strength`) and
// the minutes of explorations it works for.
/**
 * @param {Dish} dish
 * @param {number} portions
 * @param {number} minutes
 * @param {Content} content
 */
function mealShown(dish, portions, minutes, content) {
  const strength = mealStrength(portions, content);
  return { name: mealName(dish, strength, content), bonus: mealBonusText(dish, content, strength), strength, minutes };
}

// The meals a dish makes, of one portion up to the most eaten at once
// (meal.most), for the page to show before it is eaten.
/**
 * @param {Dish} dish
 * @param {Content} content
 * @param {number} [longer]
 */
export const mealStacks = (dish, content, longer = 1) =>
  Array.from({ length: content.cooking.meal.most }, (_, index) => mealShown(dish, index + 1, mealMinutes(index + 1, content, longer), content));

// The meal a character has eaten, as the row keeps it, or null once it is
// used up (or its dish is gone from the data); one portion where the row
// says none (before 20.11.2026), meal.most at most.
/**
 * @param {unknown} stored
 * @param {Content} content
 * @returns {Meal | null}
 */
export function mealOf(stored, content) {
  const meal = /** @type {Record<string, any> | null} */ (typeof stored === 'string' ? JSON.parse(stored) : stored);
  if (!meal || typeof meal.dish !== 'string' || !content.dishesById[meal.dish] || !(meal.left > 0)) return null;
  const portions = Number.isInteger(meal.portions) ? Math.min(content.cooking.meal.most, Math.max(1, meal.portions)) : 1;
  return { dish: meal.dish, left: meal.left, portions };
}

// `portions` of a dish eaten now: their bonus for mealMinutes of
// explorations (meal.minutes up to meal.portions).
/**
 * @param {string} dishId
 * @param {Content} content
 * @param {number} [portions]
 * @param {number} [longer]
 * @returns {Meal}
 */
export const freshMeal = (dishId, content, portions = 1, longer = 1) => ({ dish: dishId, left: mealMinutes(portions, content, longer), portions });

// The minutes one portion of a meal with all its portions works for (80 of
// the 480 of six).
/**
 * @param {Content} content
 * @param {number} longer
 */
const portionMinutes = (content, longer) => mealMinutes(content.cooking.meal.most, content, longer) / content.cooking.meal.most;

// How many more portions of its own dish the meal at work has room for: as
// many as it lacks to the most at once (meal.most), and once it has had them
// all, as many as it has used up, the one begun not counted, so a meal can
// always last the longest exploration (ticket #0013, 30.12.2026).
/**
 * @param {Meal} meal
 * @param {Content} content
 * @param {number} [longer]
 * @returns {number}
 */
export function mealRoom(meal, content, longer = 1) {
  const { most } = content.cooking.meal;
  return most - (meal.portions < most ? meal.portions : Math.min(most, Math.floor(meal.left / portionMinutes(content, longer))));
}

// The meal `count` portions of a dish make, eaten now: on top of the meal at
// work (`before`) when that is of the same dish, and else on their own. Up
// to the most at once each portion gives the meal its full time again; one
// that has had them all works on for the time of those added.
/**
 * @param {string} dishId
 * @param {number} count
 * @param {Meal | null} before
 * @param {Content} content
 * @param {number} [longer]
 * @returns {Meal}
 */
export function mealWith(dishId, count, before, content, longer = 1) {
  const had = before?.dish === dishId ? before : null;
  if (had && had.portions >= content.cooking.meal.most) return { ...had, left: Math.round(had.left + count * portionMinutes(content, longer)) };
  return freshMeal(dishId, content, (had?.portions ?? 0) + count, longer);
}

// A meal at work, the first or the second dish, as the page shows it: its
// dish, its name and bonus in words with its portions ("Żurek ×2", the
// bonuses that many times), the minutes of explorations it still works for,
// of how many, the meals more portions of it would make (`adds`: one more,
// two more, up to its room), and `swap`: the words asking before another
// dish takes its place, with `note`, the line on another dish's card in the
// Spiżarnia saying so before "Zjedz" (24.11.2026), {dish}, {current} and
// {time} filled in by the page. Null without one.
/**
 * @param {Meal | null} meal
 * @param {Content} content
 * @param {number} [longer]
 */
export function mealAtWork(meal, content, longer = 1) {
  if (!meal) return null;
  const dish = content.dishesById[meal.dish];
  const portions = meal.portions ?? 1;
  const { texts } = content.cooking;
  const { name, bonus } = mealShown(dish, portions, meal.left, content);
  return {
    id: dish.id,
    name,
    bonus,
    portions,
    left: meal.left,
    minutes: Math.max(meal.left, mealMinutes(portions, content, longer)),
    adds: Array.from({ length: mealRoom({ ...meal, portions }, content, longer) }, (_, index) => {
      const made = mealWith(dish.id, index + 1, { ...meal, portions }, content, longer);
      return mealShown(dish, made.portions ?? 1, made.left, content);
    }),
    swap: { title: texts.swapTitle[0], text: texts.swapText[0], eat: texts.swapEat[0], note: texts.swapNote[0] },
  };
}

// The dishes that may go along as the second one (the oak's Druga potrawa,
// 3369 C): those with no bonus to gold or XP.
/** @param {Dish} dish */
export const sideDish = (dish) => dish.bonuses.every((bonus) => bonus.kind !== 'gold' && bonus.kind !== 'xp');

// The second dish at work, as the row keeps it beside the meal (`side`),
// or null; it goes on when the meal is used up before it.
/**
 * @param {unknown} stored
 * @param {Content} content
 * @returns {Meal | null}
 */
export const sideMealOf = (stored, content) => mealOf(/** @type {Record<string, any> | null} */ (typeof stored === 'string' ? JSON.parse(stored) : stored)?.side ?? null, content);

// The meal and the second dish as the row keeps them, or null for neither.
/**
 * @param {Meal | null} meal
 * @param {Meal | null} side
 */
export const mealWithSide = (meal, side) => (meal || side ? { ...meal, ...(side && { side }) } : null);

// An exploration of `minutes` setting out with the meal: what it gets
// (`bonus`: the dish's bonuses and how many times they work, as
// `portions`, the share of its time the meal covers, its minutes of the
// meal, and `last` when it uses the meal up), and the meal after it, with
// all its portions, or null once used up.
/**
 * @param {Meal | null} meal
 * @param {number} minutes
 * @param {Content} content
 * @returns {{ bonus: { dish: string, bonuses: Bonus[], portions: number, share: number, minutes: number, last?: boolean } | null, after: Meal | null }}
 */
export function mealUse(meal, minutes, content) {
  if (!meal || minutes <= 0) return { bonus: null, after: meal };
  const dish = content.dishesById[meal.dish];
  const portions = meal.portions ?? 1;
  const used = Math.min(meal.left, minutes);
  const left = meal.left - used;
  return {
    bonus: { dish: dish.id, bonuses: dish.bonuses, portions: mealStrength(portions, content), share: used / minutes, minutes: used, ...(left <= 0 && { last: true }) },
    after: left > 0 ? { dish: dish.id, left, portions } : null,
  };
}

// "1 h 30 min", "45 min", "4 h": a meal's time, the same in both languages.
/** @param {number} minutes */
export function mealTime(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  return [hours > 0 && `${hours} h`, rest > 0 && `${rest} min`].filter(Boolean).join(' ') || '0 min';
}

// An exploration report's line of its meal: the dish with its portions,
// the time of this exploration it worked for, of how long when not for all
// of it (a mount shortens the road, never the time counted: a player read
// 6 h 30 min as his shorter road, ticket #0013), and its bonus, and when it
// is used up, that a new one waits for the next exploration; null without a
// meal.
/**
 * @param {Record<string, any>} hunt
 * @param {Content} content
 * @returns {string | null}
 */
export function mealLine(hunt, content) {
  const meal = hunt.meal;
  const dish = meal && content.cooking ? content.dishesById[meal.dish] : null;
  if (!dish) return null;
  const portions = meal.portions ?? 1;
  const line = say(content.cooking.texts, meal.share < 1 ? 'mealPart' : 'mealLine', 0, {
    dish: mealName(dish, portions, content),
    time: mealTime(meal.minutes),
    whole: mealTime(Math.round(meal.minutes / meal.share)),
    bonus: mealBonusText(dish, content, portions),
  });
  return meal.last ? `${line} ${say(content.cooking.texts, 'mealOver', 0)}` : line;
}

// The dishes at work on an exploration under way, as its options keep them from its start (hunts.js:
// `meal`, with the second dish as its `side` or in its place where it goes alone, and `mealBack`):
// each one's name and bonus in words, for how many minutes of the exploration it works (`minutes`)
// and how long that is (`whole`). The trip takes its time off the meal as it sets out, so a meal it
// uses up is no longer the character's while it still works.
/**
 * @param {Record<string, any>} trip
 * @param {Content} content
 * @returns {{ id: string, name: string, bonus: string, minutes: number, whole: number, second?: true }[]}
 */
export function mealsOnTrip({ meal, mealBack }, content) {
  if (!meal || !content.cooking) return [];
  const alone = !meal.side && Boolean(mealBack) && meal.dish !== mealBack.eaten && meal.dish !== mealBack.before?.dish;
  return [{ ...meal, second: alone }, ...(meal.side ? [{ ...meal.side, second: true }] : [])].flatMap(({ dish: id, portions = 1, minutes, share, second }) => {
    const dish = content.dishesById[id];
    if (!dish) return [];
    return [{ id, name: mealName(dish, portions, content), bonus: mealBonusText(dish, content, portions), minutes, whole: Math.round(minutes / share), ...(second && { second: /** @type {const} */ (true) }) }];
  });
}

// What a meal's bonuses do on an exploration (simulateHunt): the shares
// more of its XP, gold, materials, card chances, resources and chance of a
// chest among the finds, and the percentage points more of a rarer item,
// each times its portions and by the share of the time it covers; all
// nothing without one. Three portions of the finest break nothing: the
// rarer item's points stop at 99.9% (items.js, rollRarity), and a card's
// chance comes to 85% at most (a champion's 25%, 3 × 80% more).
/**
 * @param {{ bonuses?: Bonus[], portions?: number, share: number, side?: { bonuses?: Bonus[], portions?: number, share: number } | null } | null | undefined} meal
 * @returns {{ xp: number, gold: number, materials: number, rare: number, cards: number, resources: number, chests: number }}
 */
export function mealEffects(meal) {
  // With a second dish (`side`), both of them together.
  /** @type {{ xp: number, gold: number, materials: number, rare: number, cards: number, resources: number, chests: number }} */
  const effects = meal?.side ? mealEffects(meal.side) : { xp: 0, gold: 0, materials: 0, rare: 0, cards: 0, resources: 0, chests: 0 };
  if (!meal) return effects;
  const share = Math.min(1, Math.max(0, meal.share));
  const portions = meal.portions ?? 1;
  for (const bonus of meal.bonuses ?? []) {
    if (bonus.kind in effects) effects[/** @type {keyof typeof effects} */ (bonus.kind)] += ((bonus.value * portions) / 100) * share;
  }
  return effects;
}

// The report of a cooking: a line about the kitchen from the seed, the
// dishes made and the lucky ones among them, whether it was stopped, the
// profession's new levels with their stats and the recipes the System
// revealed with them, and the character's XP.
/**
 * @param {Record<string, any>} cooking
 * @param {Content} content
 */
export function cookingReport({ dish, minutes, startedAt, endsAt, seed, made, stopped, before, after, character, xp, work }, content) {
  const texts = content.cooking.texts;
  const profession = content.professionsById[content.cooking.profession];
  /** @type {Dish[]} */
  const revealed = content.dishes.filter((/** @type {Dish} */ candidate) => candidate.level > before.level && candidate.level <= after.level);
  /** @param {number} count */
  const list = (count) => countList({ [dish.id]: count }, content.dishesById);
  return {
    kind: 'dishes',
    placeName: content.cooking.place.name,
    minutes,
    startedAt,
    endsAt,
    line: say(texts, 'report', createRng(`${seed}:line`).int(0, texts.report.length - 1)),
    dish: { id: dish.id, name: dish.name, count: made.count, bonus: made.bonus, meal: mealBonusText(dish, content) },
    cooked: say(texts, 'cooked', 0, { dishes: list(made.count) }),
    lucky: made.bonus > 0 ? say(texts, 'lucky', 0, { dishes: list(made.bonus) }) : null,
    stopped: stopped ? say(texts, 'stopped', 0) : null,
    profession: professionProgress(profession, before, after, minutes),
    revealed: revealed.map((candidate) => candidate.id),
    summary: { xp, levelBefore: character.level, levelAfter: work.level, timePoints: work.timePoints },
    system: [
      ...professionLevelLines(profession, before, after, content),
      ...revealed.map((candidate, index) => say(texts, 'revealed', index, { dish: candidate.name })),
      ...work.messages,
    ],
  };
}
