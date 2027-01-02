// @ts-check
// The narrator's daily, weekly and monthly quests (data/quests.json). Days,
// weeks and months follow the clock of quests.timeZone (Polish time): a day
// starts at midnight, a week at the midnight between Sunday and Monday, a
// month at the midnight before its first day. A period's
// quests are drawn when it comes, from a seed of the character and the
// period, so a period always gets the same ones: creatures of the newest
// inner region open to the character's class (and of the one before it for
// the day's), never of a place too easy for the character, and, once the Stół rozbiórki stands, its work, and
// once the professions are there, the work of each of them, and the
// activities the character has: the Szybkie and Błyskawiczne polowania,
// the wanted posters, the Arena's duels and the matches of cards (since
// 10.12.2026, the author: „Na pewno wszystkie profesje powinny wchodzić w
// grę, można dodać na przykład pokonanie Poszukiwanego z Listu gończego
// […], zagranie partii w karty, walka na Arenie”), and the Labirynt
// Systemu's fights and levels once it is open (since 18.12.2026, the
// author: „Niech od odblokowania Labiryntu pojawiaja sie tez zadania
// dzienne i tygodniowe z nim związane (raczej łatwe)”), each with a reward of
// gold, a resource or parts. Claimed explorations, the professions' work,
// the table's orders and the activities move them on; a quest
// done gives its reward when claimed, and all of a period's quests done open
// its chest. A week's quests ask for a share of the usual numbers by the
// character's level, much less up to level 50 and more as it grows
// (weekly.curve; the author: "do 50 lvla o wiele lżejsze i z czasem
// trudniej troche"), and those drawn while the week is under way (a new
// character, or the first visit of the week on a later day) only as many
// sevenths of that as days are left, today among them (the author:
// "ustaw na robienie do końca czasu pozostałego").

import { knownPotions } from './brewing.js';
import { goldInChest } from './chest-gold.js';
import { parseStack } from './crafting.js';
import { easyPlace, encountersFor } from './hunt.js';
import { randomItem } from './items.js';
import { landPiece } from './land.js';
import { knownMinerals, mineralsPerHour } from './mining.js';
import { herbsPerHour, knownHerbs, professionOpen, professionState, professionUnlockLevel } from './professions.js';
import { lateRewards } from './progression.js';
import { createRng } from './rng.js';
import { countedForm } from './text.js';
import { areasOpened, areaUnlocked, isUnlocked } from './unlocks.js';

export const QUEST_PERIODS = ['daily', 'weekly', 'monthly'];

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {Record<string, any>} Character A character, as the engine takes it. */
/** @typedef {{ minLevel: number } & Record<string, any>} Area An inner region (content.areas). */
/** @typedef {Record<string, any>} Quest One quest: { kind, target?, count, progress, reward, claimed, over? }. */
/** @typedef {Record<string, any>} Kept A period's quests as kept: { period, quests, chest, share?, scaled?, days?, total?, rerolled? }. */
/** @typedef {Record<string, Kept>} Quests The quests of each period, by its id. */
/** @typedef {{ key: string, startsAt: number, endsAt: number }} Period A period: the date it starts on, its start and its end. */
/** @typedef {{ kind: Record<string, any>, weight: number, target?: string, perFight?: number, most?: number }} Option What can be drawn. */
/** @typedef {{ character: Character, hasTable?: boolean, hasProfessions?: boolean, hasCrafting?: boolean, hasSettlement?: boolean, openProfessions?: string[], ordersLeft?: Record<string, number>, ordersReady?: number, activities?: string[], left?: Record<string, Record<string, number>>, seed?: string }} Draw What the drawing of quests knows of the character; `ordersLeft`: how many orders the Osada's board can still give before each period ends (ordersBefore in settlement.js); `ordersReady`: how many wait on it now (ordersReady); `activities`: the activities of the kinds' `activity` the character has now (the server's questContext); `left`: how many times it can still do each of them before each period ends, by the activity (or the kind's `limit`, for an activity of more kinds counted in other things, as the Labirynt's fights and levels) and the period. */
/** @typedef {import('./rng.js').Rng} Rng */

// The zone's wall clock. Intl knows the zone's rules (summer time), so the
// days turn at the zone's midnight all year. The weeks of the year count
// their weeks by it too (weeks.js).
/** @type {Map<string, Intl.DateTimeFormat>} */
const clocks = new Map();

/**
 * @param {number} ms
 * @param {string} timeZone
 * @returns {Record<string, number>}
 */
export function zoneClock(ms, timeZone) {
  let clock = clocks.get(timeZone);
  if (!clock) {
    clock = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    clocks.set(timeZone, clock);
  }
  /** @type {Record<string, number>} */
  const parts = {};
  for (const { type, value } of clock.formatToParts(ms)) if (type !== 'literal') parts[type] = Number(value);
  return parts;
}

// How far the zone's clock is ahead of UTC at `ms`.
/**
 * @param {number} ms
 * @param {string} timeZone
 */
function zoneOffset(ms, timeZone) {
  const { year, month, day, hour, minute, second } = zoneClock(ms, timeZone);
  return Date.UTC(year, month - 1, day, hour, minute, second) - Math.floor(ms / 1000) * 1000;
}

// The moment the zone's clock shows midnight `days` after the day it shows
// at `ms`. The offset is taken near that moment, and again at it, so a
// change of time on that day is on the right side.
/**
 * @param {number} ms
 * @param {string} timeZone
 * @param {number} days
 * @returns {number}
 */
export const zoneMidnight = (ms, timeZone, days) => zoneTime(ms, timeZone, days, 0);

// The moment the zone's clock shows `hour`:00 `days` after the day it shows
// at `ms` (the guild wars' battles at 20:00 Polish time, also on the day
// the clocks change), as zoneMidnight finds its midnight.
/**
 * @param {number} ms
 * @param {string} timeZone
 * @param {number} days
 * @param {number} hour
 * @returns {number}
 */
export function zoneTime(ms, timeZone, days, hour) {
  const { year, month, day } = zoneClock(ms, timeZone);
  const wall = Date.UTC(year, month - 1, day + days, hour);
  return wall - zoneOffset(wall - zoneOffset(wall, timeZone), timeZone);
}

// Days since Monday on the zone's clock at `ms`.
/**
 * @param {number} ms
 * @param {string} timeZone
 * @returns {number}
 */
export function sinceMonday(ms, timeZone) {
  const { year, month, day } = zoneClock(ms, timeZone);
  return (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
}

// The days left of the week at `now`, today among them: 7 on a Monday, 1 on
// a Sunday.
/**
 * @param {number} now
 * @param {Content} content
 * @returns {number}
 */
export const weekDaysLeft = (now, content) => 7 - sinceMonday(now, content.quests.timeZone);

// The day of the month on the zone's clock at `ms`, and how many days the
// month has.
/**
 * @param {number} ms
 * @param {string} timeZone
 */
function monthDay(ms, timeZone) {
  const { year, month, day } = zoneClock(ms, timeZone);
  return { day, length: new Date(Date.UTC(year, month, 0)).getUTCDate() };
}

// The days left of the month at `now`, today among them (all of them on its
// first day, 1 on its last), and how many it has (`total`).
/**
 * @param {number} now
 * @param {Content} content
 * @returns {{ days: number, total: number }}
 */
export function monthDaysLeft(now, content) {
  const { day, length } = monthDay(now, content.quests.timeZone);
  return { days: length - day + 1, total: length };
}

// How much of the usual numbers a week's quests ask for: the share at the
// character's level on the curve (quests.json, weekly.curve: points of a
// level and a share, straight between them, the last one's beyond it),
// times the `days` of the week left in sevenths.
/**
 * @param {number} level
 * @param {number} days
 * @param {Content} content
 * @returns {number}
 */
export function weekShare(level, days, content) {
  /** @type {[number, number][]} */
  const curve = content.quests.periods.weekly.curve ?? [[1, 1]];
  const next = curve.findIndex(([fromLevel]) => fromLevel > level);
  let share = /** @type {[number, number]} */ (curve.at(-1))[1];
  if (next === 0) share = curve[0][1];
  else if (next > 0) {
    const [fromLevel, fromShare] = curve[next - 1];
    const [toLevel, toShare] = curve[next];
    share = fromShare + ((toShare - fromShare) * (level - fromLevel)) / (toLevel - fromLevel);
  }
  return (share * Math.min(7, Math.max(1, days))) / 7;
}

// How much of the usual numbers a period's quests drawn at `now` ask for:
// a week's by weekShare and the days left of it, a month's (its own numbers
// are four weeks') by the week's share at the character's level and the
// share of the month's days left (the author: „Zrobmy jeszcze zadania
// miesięczne od narratora”), a day's all.
/**
 * @param {string} periodId
 * @param {number} level
 * @param {number} now
 * @param {Content} content
 * @returns {number}
 */
export function periodShare(periodId, level, now, content) {
  if (periodId === 'weekly') return weekShare(level, weekDaysLeft(now, content), content);
  if (periodId === 'monthly') {
    const { days, total } = monthDaysLeft(now, content);
    return (weekShare(level, 7, content) * days) / total;
  }
  return 1;
}

// The last period of each kind worked out: every moment inside it has the
// same one, so it is kept (the code review: a character view asked for the
// period dozens of times, each with some time-zone arithmetic).
/** @type {Map<string, Period>} */
const lastPeriods = new Map();

// Whether a record kept with a period's key (the date the day, the week or
// the month starts on) is of a later period than `key`: written by a
// request of the next period that ended first, while a request still of
// this one runs. Such a record counts as the period's limit used, and an
// earlier key is never written over it (the code review: 0.2.71 for the
// quests, the Pustelnik and the Koło Fortuny, 12.11.2026 for the rest). The
// keys sort as their periods do.
/**
 * @param {unknown} stored
 * @param {string} key
 * @returns {boolean}
 */
export const laterPeriod = (stored, key) => typeof stored === 'string' && stored > key;

// Whether a record's key is now's period or a later one (laterPeriod): the
// period's limit is counted from it.
/**
 * @param {unknown} stored
 * @param {string} key
 * @returns {boolean}
 */
export const samePeriod = (stored, key) => stored === key || laterPeriod(stored, key);

// The period around `now`: its key (the date it starts on, on the zone's
// clock), its start and its end.
/**
 * @param {string} periodId
 * @param {number} now
 * @param {Content} content
 * @returns {Period}
 */
export function questPeriod(periodId, now, content) {
  const { timeZone } = content.quests;
  const id = `${timeZone}:${periodId}`;
  const last = lastPeriods.get(id);
  if (last && last.startsAt <= now && now < last.endsAt) return { ...last };
  const weekly = periodId === 'weekly';
  const calendar = periodId === 'monthly' ? monthDay(now, timeZone) : null;
  const back = weekly ? sinceMonday(now, timeZone) : calendar ? calendar.day - 1 : 0;
  const startsAt = zoneMidnight(now, timeZone, -back);
  const endsAt = zoneMidnight(now, timeZone, (weekly ? 7 : calendar ? calendar.length : 1) - back);
  const { year, month, day } = zoneClock(startsAt, timeZone);
  const key = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  lastPeriods.set(id, { key, startsAt, endsAt });
  return { key, startsAt, endsAt };
}

// The newest inner region open to the character's class: its creatures are
// the ones to beat.
/**
 * @param {Character} character
 * @param {Content} content
 * @returns {Area}
 */
export function questArea(character, content) {
  return content.areas
    .filter((/** @type {Area} */ area) => areaUnlocked(area, character.classLevel, content))
    .reduce((/** @type {Area} */ newest, /** @type {Area} */ area) => (area.minLevel > newest.minLevel ? area : newest));
}

// The inner regions whose creatures a period's quests ask for: the newest
// one open to the character's class and, for the daily quests, also the one
// before it (the author: "do zadań dziennych losuj z ostatniej otwartej
// lokacji i jednej przed nią (bo nie muszą być bardzo trudne)"), newest
// first, without those too easy for the character.
/**
 * @param {string} periodId
 * @param {Character} character
 * @param {Content} content
 * @returns {Area[]}
 */
function questAreas(periodId, character, content) {
  return content.areas
    .filter((/** @type {Area} */ area) => areaUnlocked(area, character.classLevel, content))
    .sort((/** @type {Area} */ a, /** @type {Area} */ b) => b.minLevel - a.minLevel)
    .slice(0, periodId === 'daily' ? 2 : 1)
    .filter((/** @type {Area} */ area) => !easyPlace(character.level, area, content));
}

// How many of each creature a fight there brings on average, among the
// regular encounters at the character's level (also the Próby Gildii's,
// guild-trials.js).
/**
 * @param {Area} area
 * @param {number} level
 * @returns {Map<string, number>}
 */
export function creaturesPerFight(area, level) {
  const encounters = encountersFor(area, level);
  const total = encounters.reduce((/** @type {number} */ sum, /** @type {Record<string, any>} */ encounter) => sum + encounter.weight, 0);
  /** @type {Map<string, number>} */
  const shares = new Map();
  for (const encounter of encounters) {
    for (const monsterId of encounter.monsters) shares.set(monsterId, (shares.get(monsterId) ?? 0) + encounter.weight / total);
  }
  return shares;
}

// The herbs the character's gathering profession knows: those a gathering
// quest can name. The same for the recipes of brewing.
/**
 * @param {Character} character
 * @param {Content} content
 */
const questHerbs = (character, content) =>
  content.gathering ? knownHerbs(professionState(character.professions, content.gathering.profession).level, content) : [];
/**
 * @param {Character} character
 * @param {Content} content
 */
const questPotions = (character, content) =>
  content.brewing
    ? knownPotions(professionState(character.professions, content.brewing.profession).level, content).filter((/** @type {Record<string, any>} */ potion) =>
        Object.keys(potion.ingredients ?? {}).every((id) => ingredientOpen(id, character, content)),
      )
    : [];

// Whether the character can already get a potion's ingredient (1.12.2026,
// in place of the catalysts): a fish once Rybołówstwo opens, a crop once
// Rolnictwo opens, a part once the Warsztat (and its Stół rozbiórki)
// opens, at their professions' character levels. A quest names no recipe
// the character could not brew for want of it.
/**
 * @param {string} id
 * @param {Character} character
 * @param {Content} content
 */
function ingredientOpen(id, character, content) {
  const source = content.fishById[id] ? content.fishing : content.cropsById[id] ? content.farming : content.partsById[id] ? content.workshop : null;
  const profession = source ? content.professionsById[source.profession] : null;
  return !profession || (character.level ?? 1) >= professionUnlockLevel(profession, content);
}

// What can be drawn: each kind once for each of its variants (kill: each
// creature that the period's most fights bring at least once on average;
// gather: each herb known; brew: each recipe known), the kind's weight
// shared among them. killAny asks for creatures of any kind, so a place
// of few creatures still fills the period (the author: "Może być potworów
// mniej w lokacji, ale niech się różnią"). A kind
// without this period, or of a module the character does not have yet, is
// left out. No creatures of a place too easy for the character (the
// author: "by ktoś z wyższym levelem nie był wysyłany na niskolevelowe
// potwory"): when its class opens nothing harder, or it has outgrown every
// place, the other kinds remain.
/**
 * @param {string} periodId
 * @param {Draw} draw
 * @param {Content} content
 * @returns {Option[]}
 */
function questOptions(periodId, { character, hasTable, hasProfessions = false, hasCrafting = false, hasSettlement = false, openProfessions = [], ordersLeft, ordersReady, activities = [], left }, content, share = 1) {
  const areas = questAreas(periodId, character, content);
  // Each creature of those places, as often as a fight of its place brings it.
  /** @type {Map<string, number>} */
  const perFight = new Map();
  for (const area of areas) for (const [target, share] of creaturesPerFight(area, character.level)) perFight.set(target, Math.max(perFight.get(target) ?? 0, share));
  return content.quests.kinds.flatMap((/** @type {Record<string, any>} */ kind) => {
    if (!kind[periodId] || (kind.table && !hasTable) || (kind.professions && !hasProfessions) || (kind.crafting && !hasCrafting) || (kind.settlement && !hasSettlement)) return [];
    // A kind from a level of its own: elites and champions are rare, and a
    // new character meets hardly any.
    if (kind.fromLevel > (character.level ?? 1)) return [];
    // A kind of one profession only once it is open (Górnictwo,
    // Jubilerstwo, Rybołówstwo, Rolnictwo and Gotowanie from character level
    // 25).
    if (kind.profession && !openProfessions.includes(kind.profession)) return [];
    // A kind of an activity (the Szybkie and Błyskawiczne polowania, the
    // wanted posters, the Arena, the cards, the Labirynt) only while the
    // character has it (`activities`), never below the level of the unlock
    // of its name (unlocks.json: the Szybkie Polowanie from level 2, the
    // Arena from 25, the Labirynt from 30), and, as the Osada's orders
    // below, only as much as the day's limits still let it do before the
    // period ends (`left`, by the kind's `limit` where the activity has
    // kinds of different things: the Labirynt's fights and its levels),
    // drawn or drawn anew.
    if (kind.activity) {
      if (!activities.includes(kind.activity)) return [];
      if (content.unlocksById[kind.activity] && !isUnlocked(kind.activity, character.level ?? 1, content, character.classLevel ?? 0, character.kept)) return [];
      const most = left?.[kind.limit ?? kind.activity]?.[periodId];
      if (most !== undefined && most < leastCount(kind, periodId, share, content)) return [];
    }
    if ((kind.id === 'kill' || kind.id === 'killAny') && areas.length === 0) return [];
    // Orders in the Osada only as many as its board can still give before
    // the period ends: it holds a few, and a new one comes hours after one
    // is handed in (a player, poz. 48, 16.11.2026: „czasami dzienne jak sie
    // przelosuje to dostaje się wykonanie zadań w osadzie gdzie już na dany
    // dzień były wykonane i nie ma możliwości tego zrobić”).
    if (kind.id === 'orders' && ordersLeft?.[periodId] !== undefined && ordersLeft[periodId] < leastCount(kind, periodId, share, content)) return [];
    // A day's orders only once they wait on the board (the author,
    // 17.11.2026: „Dalej po przelosowaniu zadań potrafi dać "Wykonaj 2
    // zlecenia w Osadzie"”): orders that come only later in the day and the
    // week's big order make no day's quest, drawn or drawn anew. One drawn
    // already stays while the board can still give its orders (lostQuest).
    if (kind.id === 'orders' && periodId === 'daily' && ordersReady !== undefined && ordersReady < leastCount(kind, periodId, share, content)) return [];
    // Regions to open: only for a new character, no more than open within
    // reach of its class level, and fewer as the class grows (`most`).
    const ahead = kind.id === 'unlock' ? areasOpened(character.classLevel, character.classLevel + kind[periodId].reach, content) : 0;
    if (kind.id === 'unlock' && (character.classLevel >= kind.untilClassLevel || ahead === 0)) return [];
    const variants =
      kind.id === 'kill'
        ? [...perFight]
            .filter(([, share]) => share * kind[periodId].fights[1] >= 1)
            .map(([target, share]) => ({ target, perFight: share }))
        : kind.id === 'killAny'
          ? [{ perFight: [...creaturesPerFight(areas[0], character.level).values()].reduce((sum, share) => sum + share, 0) }]
          : kind.id === 'gather'
            ? questHerbs(character, content).map((/** @type {Record<string, any>} */ herb) => ({ target: herb.id }))
            : kind.id === 'brew'
              ? questPotions(character, content).map((/** @type {Record<string, any>} */ potion) => ({ target: potion.id }))
              : kind.id === 'unlock'
                ? [{ most: Math.min(ahead, unlockMost(kind[periodId], character.classLevel)) }]
                : [{}];
    return variants.map((variant) => ({ kind, weight: kind.weight / variants.length, ...variant }));
  });
}

// The kinds a period's quests can be drawn from for the character as it is
// (questOptions), each once, in the order of the data: whether every
// profession and activity can come, and none too soon (the tests).
/**
 * @param {string} periodId
 * @param {Draw} draw
 * @param {Content} content
 * @param {number} [share]
 * @returns {string[]}
 */
export const questKinds = (periodId, draw, content, share = 1) => [...new Set(questOptions(periodId, draw, content, share).map((option) => option.kind.id))];

// Of `options`, those a varied period may draw next, with `kept` (the kinds it
// has already): the ones of the families of kinds that have given the fewest so
// far. So the month's quests come from every part of the game the character
// has open before any gives a second one (the author, 31.12.2026, of the
// monthly quests: „by bylo ich wiecej i bardziej zrożnicowane”). Another
// period draws from all of them.
/**
 * @param {Option[]} options
 * @param {string[]} kept
 * @param {string} periodId
 * @param {Content} content
 * @returns {Option[]}
 */
function evenly(options, kept, periodId, content) {
  if (!content.quests.periods[periodId].varied) return options;
  const families = kept.map((id) => content.quests.kinds.find((/** @type {Record<string, any>} */ kind) => kind.id === id)?.family);
  const given = (/** @type {Option} */ option) => families.filter((family) => family === option.kind.family).length;
  const least = Math.min(...options.map(given));
  return options.filter((option) => given(option) === least);
}

// The most inner regions a period asks to open at a class level: the count
// of the last `most` band the class has reached (quests.json), else no limit.
/**
 * @param {Record<string, any>} tuning
 * @param {number} classLevel
 * @returns {number}
 */
const unlockMost = (tuning, classLevel) => tuning.most?.findLast((/** @type {Record<string, any>} */ band) => band.fromClassLevel <= classLevel)?.count ?? Infinity;

// How much a quest asks for: for creatures, as many as `fights` fights
// bring on average, and never more than `most`; for a week, its `share`
// (weekShare); then `factor` times that (the period's targetFactor), to the
// kind's step and never past `most` (the author, 10.11.2026, after a
// player's note that a week's and a month's quests take two days: „761 C
// tygodniowe cele x2 nagrody x1,5, miesięczne cele x4 nagrody x2”).
/**
 * @param {Option} option
 * @param {string} periodId
 * @param {Rng} rng
 * @param {number} [share]
 * @param {number} [factor]
 * @returns {number}
 */
function questCount({ kind, perFight, most = Infinity }, periodId, rng, share = 1, factor = 1) {
  const tuning = kind[periodId];
  if (tuning.fights) return Math.max(1, Math.round(shareCount(Math.max(1, Math.round(rng.int(.../** @type {[number, number]} */ (tuning.fights)) * /** @type {number} */ (perFight))), tuning, share) * factor));
  const [min, max] = tuning.count;
  const step = tuning.step ?? 1;
  const count = shareCount(Math.min(most, min + step * rng.int(0, Math.floor((max - min) / step))), tuning, share);
  return factor === 1 ? count : Math.min(most, Math.max(step, Math.round((count * factor) / step) * step));
}

// The least count a kind's quest of a period asks for at `share` (questCount
// with every draw at its lowest).
/**
 * @param {Record<string, any>} kind
 * @param {string} periodId
 * @param {number} share
 * @param {Content} content
 * @returns {number}
 */
const leastCount = (kind, periodId, share, content) =>
  questCount({ kind, weight: 0, perFight: 1 }, periodId, /** @type {Rng} */ (/** @type {unknown} */ ({ int: (/** @type {number} */ low) => low })), share, content.quests.periods[periodId].targetFactor ?? 1);

// A count cut to its `share`: to the kind's step, at least one step.
/**
 * @param {number} count
 * @param {Record<string, any>} tuning
 * @param {number} share
 * @returns {number}
 */
function shareCount(count, tuning, share) {
  if (share >= 1) return count;
  const step = tuning.fights ? 1 : (tuning.step ?? 1);
  return Math.min(count, Math.max(step, Math.round((count * share) / step) * step));
}

// The band of levels the character is in (levels in quests.json).
/**
 * @param {number} level
 * @param {Content} content
 * @returns {Record<string, any>}
 */
export const questLevel = (level, content) => content.quests.levels.findLast((/** @type {Record<string, any>} */ band) => band.fromLevel <= level);

// The odds of the rarities of a quest's parts at `level`, by rarity id
// (tools/loot-flow.mjs counts with them): the band's part, or its `parts`
// by their weights (questPart).
/**
 * @param {number} level
 * @param {Content} content
 * @returns {Record<string, number>}
 */
export function questPartOdds(level, content) {
  const band = questLevel(level, content);
  const weights = /** @type {Record<string, number>} */ (band.parts ?? { [band.part]: 1 });
  const total = Object.values(weights).reduce((sum, weight) => sum + weight, 0);
  /** @type {Record<string, number>} */
  const odds = {};
  for (const [id, weight] of Object.entries(weights)) {
    const { rarity } = content.partsById[id];
    odds[rarity] = (odds[rarity] ?? 0) + weight / total;
  }
  return odds;
}

// The part a quest's reward of parts gives at `level`: the band's `part`,
// or one of its `parts` drawn by their weights (since 1.12.2026 for the
// highest bands, which until then gave only their rarest part, a
// legendary from level 200, a mythic from 300 and a divine from 400: the
// author, „Za dużo też zewsząd leci mitycznych, boskich a nawet
// legendarnych materiałów i przedmiotów”). The draw comes only where the
// band has `parts`, so the quests of the other bands come as before.
/**
 * @param {number} level
 * @param {Rng} rng
 * @param {Content} content
 * @returns {string}
 */
export function questPart(level, rng, content) {
  const band = questLevel(level, content);
  if (!band.parts) return band.part;
  return rng.weighted(/** @type {[string, number][]} */ (Object.entries(band.parts)), ([, weight]) => weight)[0];
}

// The kinds of reward a quest of `periodId` can bring the character, with
// their weights: those the period has numbers for (the Zwój utrwalenia only
// in the weekly and monthly quests), the Odłamki Rdzenia only with the
// character's Rdzeń open (`coreOpen`, #458), and the goods of a profession
// only once it is open, where the pace says so (`onlyOpen`, pace.js).
/**
 * @param {string} periodId
 * @param {Character} character
 * @param {Content} content
 * @returns {[string, number][]}
 */
export function questRewardKinds(periodId, character, content) {
  const { rewards } = content.quests;
  const closed = (/** @type {string} */ kind) => rewards.onlyOpen && Boolean(REWARD_WORKS[kind]) && !professionOpen(content.professionsById[REWARD_WORKS[kind]], character.level, content);
  return /** @type {[string, number][]} */ (Object.entries(rewards.weights)).filter(([kind]) => rewards[periodId]?.[kind] && (kind !== 'shards' || character.coreOpen === true) && !closed(kind));
}

// The professions whose goods a quest's reward may be.
/** @type {Record<string, string>} */
const REWARD_WORKS = { herb: 'herbalism', mineral: 'mining' };

// The level a gathering profession counts at for a quest's reward of its
// goods: the character's own, at most the profession's last (as Podbój's,
// conquest.js), and the goods it knows from it: those up to the
// character's level of the profession (1 for one never practised, #463).
/**
 * @param {string} professionId
 * @param {Character} character
 * @param {Content} content
 */
const gathering = (professionId, character, content) => ({
  craft: Math.min(character.level, content.professionsById[professionId]?.maxLevel ?? character.level),
  known: professionState(character.professions, professionId).level,
});

// A quest's reward: gold, a resource, parts, herbs, minerals, materials of
// the land, Odłamki Rdzenia or a Zwój utrwalenia (#458; the author,
// 18.12.2026: „Niech zadania dzienne/tygodniowe/miesięczne dają więcej
// roznych nagród może nawet odłamki do rdzenia (szczególnie te z
// Labiryntu) ogólnie dużo różnych opcji”), more at a higher level, and
// `factor` times as much for a rarer kind (rewardFactor in quests.json);
// from the late class levels a part of it (lateRewards). Herbs and
// minerals are `minutes` of the profession at the character's level, of one
// good it knows from it; materials pieces of one creature of its land, as
// the Ołtarz's.
/**
 * @param {string} periodId
 * @param {Character} character
 * @param {Rng} rng
 * @param {Content} content
 * @param {number} [factor]
 * @returns {{ kind: string, id?: string, amount: number }}
 */
function questReward(periodId, character, rng, content, factor = 1) {
  const { rewards } = content.quests;
  const { level } = character;
  const [kind] = rng.weighted(questRewardKinds(periodId, character, content), ([, weight]) => weight);
  const numbers = rewards[periodId][kind];
  const spread = rng.float(1 - rewards.spread, 1 + rewards.spread);
  const scale = spread * factor * lateRewards(character.classLevel ?? 0, content);
  const amount = (share = 1) => Math.max(1, Math.round((numbers.base + numbers.perLevel * level) * share * scale));
  // Gold as in a chest: so many minutes of exploring at the level (chest-gold.js).
  const gold = () => ({ kind: 'gold', amount: Math.max(1, Math.round(goldInChest(rewards[periodId].gold, level, content) * scale)) });
  if (kind === 'gold') return gold();
  if (kind === 'shards') return { kind, amount: amount() };
  if (kind === 'resource') {
    const [id, share] = rng.pick(/** @type {[string, number][]} */ (Object.entries(rewards.resources)));
    return { kind, id, amount: amount(share) };
  }
  if (kind === 'herb') {
    const { craft, known } = gathering(REWARD_WORKS.herb, character, content);
    const herb = rng.pick(knownHerbs(known, content));
    return { kind, id: herb.id, amount: Math.max(1, Math.round(((herbsPerHour(herb, craft, content) * numbers.minutes) / 60) * scale)) };
  }
  if (kind === 'mineral') {
    const { craft, known } = gathering(REWARD_WORKS.mineral, character, content);
    const top = content.rarities.findIndex((/** @type {{ id: string }} */ rarity) => rarity.id === rewards.mineralTop);
    const minerals = knownMinerals(known, content).filter((/** @type {Record<string, any>} */ mineral) => mineral.kind !== 'gem' || content.rarities.findIndex((/** @type {{ id: string }} */ rarity) => rarity.id === mineral.rarity) <= top);
    const mineral = rng.pick(minerals);
    return { kind, id: mineral.id, amount: Math.max(1, Math.round(((mineralsPerHour(mineral, craft, content) * numbers.minutes) / 60) * scale)) };
  }
  if (kind === 'material') {
    const id = landPiece(level, rng, content);
    if (id) return { kind, id, amount: amount() };
    return gold();
  }
  if (kind === 'scroll') return { kind, id: rewards.scroll, amount: amount() };
  return { kind, id: questPart(level, rng, content), amount: amount() };
}

// A quest of a drawn option, with its count (`share` of it, for a week,
// times the period's targetFactor) and its reward (times the kind's and the
// period's rewardFactor), always whole.
/**
 * @param {Option} option
 * @param {string} periodId
 * @param {Character} character
 * @param {Rng} rng
 * @param {Content} content
 * @param {number} [share]
 * @returns {Quest}
 */
const newQuest = (option, periodId, character, rng, content, share = 1) => {
  const period = content.quests.periods[periodId];
  return {
    kind: option.kind.id,
    ...(option.target && { target: option.target }),
    count: questCount(option, periodId, rng, share, period.targetFactor ?? 1),
    progress: 0,
    reward: questReward(periodId, character, rng, content, (option.kind.rewardFactor ?? 1) * (period.rewardFactor ?? 1)),
    claimed: false,
  };
};

// A period's quests, drawn from `seed` for the character as it is: no
// option twice, in the order of the kinds; a week's by the character's
// level and the `days` of it left, or `share` given (periodShare).
/**
 * @param {string} periodId
 * @param {Draw & { days?: number, share?: number }} draw
 * @param {Content} content
 * @returns {Quest[]}
 */
export function drawQuests(periodId, { character, hasTable, hasProfessions, hasCrafting, hasSettlement, openProfessions, ordersLeft, ordersReady, activities, left, seed, days = 7, share: given }, content) {
  const rng = createRng(seed);
  const share = given ?? (periodId === 'weekly' ? weekShare(character.level, days, content) : 1);
  let options = questOptions(periodId, { character, hasTable, hasProfessions, hasCrafting, hasSettlement, openProfessions, ordersLeft, ordersReady, activities, left }, content, share);
  /** @type {Option[]} */
  const drawn = [];
  while (drawn.length < content.quests.periods[periodId].count && options.length > 0) {
    const option = rng.weighted(evenly(options, drawn.map(({ kind }) => kind.id), periodId, content));
    options = options.filter((other) => other !== option);
    drawn.push(option);
  }
  const { kinds } = content.quests;
  return drawn.sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind)).map((option) => newQuest(option, periodId, character, rng, content, share));
}

// Whether a creature lives in an inner region open to the character's class.
/**
 * @param {string} monsterId
 * @param {Character} character
 * @param {Content} content
 * @returns {boolean}
 */
const reachable = (monsterId, character, content) =>
  content.areas.some((/** @type {Area} */ area) => areaUnlocked(area, character.classLevel, content) && area.encounters.some((/** @type {Record<string, any>} */ encounter) => encounter.monsters.includes(monsterId)));

// A kept quest that cannot be done any more, neither done nor claimed: a
// creature's whose creature lives nowhere the character can go (quests
// drawn before the creatures moved to inner regions of their own, 0.0.27;
// the author: "kuzynka nawet nie ma dostępu do tych potworów za niski
// poziom klasy"), or one of a kind the period no longer has, as opening the
// daily quests' chest (the author: "nie rób otwierania skrzynek zadań jako
// zadania / graczom przelosuj takie zadania na adekwatne").
/**
 * @param {Quest} quest
 * @param {string} periodId
 * @param {Character} character
 * @param {Content} content
 * @param {Record<string, number>} [ordersLeft]
 * @returns {boolean}
 */
const lostQuest = (quest, periodId, character, content, ordersLeft = undefined) =>
  !quest.claimed &&
  !questDone(quest) &&
  (!content.quests.kinds.some((/** @type {Record<string, any>} */ kind) => kind.id === quest.kind && kind[periodId]) ||
    (quest.kind === 'kill' && !reachable(quest.target, character, content)) ||
    // A day's orders more than the Osada's board can still give before
    // midnight (questOptions): drawn before 0.3.90, or by orders handed in
    // or turned down since. A week's and a month's stay, for their numbers
    // run short only of orders left undone for days.
    (periodId === 'daily' && quest.kind === 'orders' && ordersLeft?.daily !== undefined && ordersLeft.daily < quest.count - quest.progress));

// A kept period with each lost quest drawn anew in its place, among what the
// character may get now and the period does not ask for yet, a week's to
// be done in the days left of it at `now`; with nothing left to draw, one of
// a kind gone from the data goes too, so it does not keep the chest shut.
// The other quests stay as they are, with their progress and rewards.
/**
 * @param {Kept} period
 * @param {string} periodId
 * @param {Draw} draw
 * @param {number} now
 * @param {Content} content
 * @returns {Kept}
 */
function healedPeriod(period, periodId, { character, hasTable, hasProfessions, hasCrafting, hasSettlement, openProfessions, ordersLeft, ordersReady, activities, left, seed }, now, content) {
  const lost = (/** @type {Quest} */ quest) => lostQuest(quest, periodId, character, content, ordersLeft);
  if (!period.quests.some(lost)) return period;
  const gone = (/** @type {Quest} */ quest) => !content.quests.kinds.some((/** @type {Record<string, any>} */ kind) => kind.id === quest.kind && kind[periodId]);
  const asked = (/** @type {Option} */ option) => period.quests.some((/** @type {Quest} */ quest) => !lost(quest) && quest.kind === option.kind.id && quest.target === option.target);
  const share = periodShare(periodId, character.level, now, content);
  let options = questOptions(periodId, { character, hasTable, hasProfessions, hasCrafting, hasSettlement, openProfessions, ordersLeft, ordersReady, activities, left }, content, share).filter((option) => !asked(option));
  const kinds = period.quests.filter((/** @type {Quest} */ quest) => !lost(quest)).map((/** @type {Quest} */ quest) => quest.kind);
  return {
    ...period,
    quests: period.quests.flatMap((/** @type {Quest} */ quest, /** @type {number} */ index) => {
      if (!lost(quest)) return [quest];
      if (options.length === 0) return gone(quest) ? [] : [quest];
      const rng = createRng(`${seed}:${periodId}:${period.period}:${index}`);
      const option = rng.weighted(evenly(options, kinds, periodId, content));
      options = options.filter((other) => other !== option);
      kinds.push(option.kind.id);
      return [newQuest(option, periodId, character, rng, content, share)];
    }),
  };
}

// Both periods' quests at `now`: those kept while their period lasts (with
// the lost ones drawn anew), new ones once it has passed; a week marked
// `scaled`, with the `days` left of it when drawn under way. `seed` is the
// character's, `createdAt` the moment it came.
/**
 * @param {Quests | null | undefined} stored
 * @param {Draw & { createdAt?: number }} draw
 * @param {number} now
 * @param {Content} content
 * @returns {Quests}
 */
export function currentQuests(stored, { character, hasTable, hasProfessions, hasCrafting, hasSettlement, openProfessions, ordersLeft, ordersReady, activities, left, seed, createdAt }, now, content) {
  const context = { character, hasTable, hasProfessions, hasCrafting, hasSettlement, openProfessions, ordersLeft, ordersReady, activities, left, seed };
  return Object.fromEntries(
    QUEST_PERIODS.map((periodId) => {
      const { key, startsAt } = questPeriod(periodId, now, content);
      const kept = stored?.[periodId];
      // Quests of a later period (a request begun before midnight, done
      // after another one of the new day) stay as they are: a period never
      // goes back, which drew the day before anew over the new day's and
      // opened its rewards again (the code review, 0.2.71). Period keys are
      // dates (2026-11-12), so later is greater.
      if (typeof kept?.period === 'string' && kept.period > key) return [periodId, kept];
      if (kept?.period === key) {
        const scaled = periodId === 'weekly' ? scaledWeek(kept, character, createdAt, startsAt, content) : kept;
        return [periodId, healedPeriod(scaled, periodId, context, now, content)];
      }
      const weekly = periodId === 'weekly';
      const days = weekly ? weekDaysLeft(now, content) : 7;
      // A month drawn under way: the days left of it and how many it has.
      const month = periodId === 'monthly' ? monthDaysLeft(now, content) : null;
      const share = periodShare(periodId, character.level, now, content);
      const quests = drawQuests(periodId, { ...context, seed: `${seed}:${periodId}:${key}`, days, share }, content);
      return [
        periodId,
        {
          period: key,
          quests,
          chest: false,
          // The share a week's or a month's quests were drawn with, for
          // those drawn anew later in it (drawnShare).
          ...(periodId !== 'daily' && { share }),
          ...(weekly && { scaled: true }),
          ...(weekly && days < 7 && { days }),
          ...(month && month.days < month.total && { days: month.days, total: month.total }),
        },
      ];
    }),
  );
}

// A kept week drawn before 0.0.73, at the whole week's numbers for every
// level: its quests not claimed yet ask for the share at the character's
// level, and for a character that came during the week, of the days left
// on the day it came (the tester's new character on a Sunday: "Dzisiaj
// kończą się tygodniowe a ten mi karze 4 dzienne skrzynki otworzyć"),
// their progress kept. Marked `scaled`, so once.
/**
 * @param {Kept} period
 * @param {Character} character
 * @param {number | undefined} createdAt
 * @param {number} startsAt
 * @param {Content} content
 * @returns {Kept}
 */
function scaledWeek(period, character, createdAt, startsAt, content) {
  if (period.scaled) return period;
  const days = createdAt !== undefined && createdAt >= startsAt ? weekDaysLeft(createdAt, content) : 7;
  const share = weekShare(character.level, days, content);
  const tuning = (/** @type {Quest} */ quest) => content.quests.kinds.find((/** @type {Record<string, any>} */ kind) => kind.id === quest.kind)?.weekly;
  return {
    ...period,
    scaled: true,
    ...(days < 7 && { days }),
    quests: period.quests.map((/** @type {Quest} */ quest) => {
      if (quest.claimed || !tuning(quest)) return quest;
      const count = shareCount(quest.count, tuning(quest), share);
      return { ...quest, count, progress: Math.min(quest.progress, count) };
    }),
  };
}

// The share of the usual numbers a week's or a month's quests were first
// drawn with (`share`, kept with the period since 0.1.68), so quests drawn
// anew later in it ask for as much as those drawn first (the code review: a
// month drawn anew on its last day asked for a thirtieth of the work, for
// its whole chest). A period kept before has the whole of it at the
// character's level; a day's quests are always whole.
/**
 * @param {Kept} period
 * @param {string} periodId
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export function drawnShare(period, periodId, level, content) {
  if (periodId === 'daily') return 1;
  return Number.isFinite(period.share) ? period.share : weekShare(level, 7, content);
}

// A period's quests not done yet drawn anew, once a period (the author:
// "Niech będzie tez jednorazowa możliwość przelosowania zadań dziennych -
// dziennie i tygodniowych - tygodniowo"): those done or claimed stay, the
// others give way to quests the period does not ask for yet, others than
// themselves while enough are left, a week's and a month's at the share
// they were first drawn with (drawnShare), whenever in the period. Null
// when there is nothing to draw anew or it was done.
/**
 * @param {Quests} quests
 * @param {string} periodId
 * @param {Draw} draw
 * @param {number} now
 * @param {Content} content
 * @returns {Quests | null}
 */
export function rerolledQuests(quests, periodId, { character, hasTable, hasProfessions, hasCrafting, hasSettlement, openProfessions, ordersLeft, ordersReady, activities, left, seed }, now, content) {
  const period = quests[periodId];
  if (period.rerolled || period.chest) return null;
  // A page from before 0.3.91 asks for the whole period: a quest drawn anew
  // already on its own (rerolledQuest) stays as it is.
  const replaced = (/** @type {Quest} */ quest) => !quest.claimed && !questDone(quest) && !quest.rerolled;
  const count = period.quests.filter(replaced).length;
  if (count === 0) return null;
  const same = (/** @type {Option} */ option, /** @type {Quest} */ quest) => quest.kind === option.kind.id && quest.target === option.target;
  const share = drawnShare(period, periodId, character.level, content);
  const options = questOptions(periodId, { character, hasTable, hasProfessions, hasCrafting, hasSettlement, openProfessions, ordersLeft, ordersReady, activities, left }, content, share).filter(
    (option) => !period.quests.some((/** @type {Quest} */ quest) => !replaced(quest) && same(option, quest)),
  );
  const fresh = options.filter((option) => !period.quests.some((/** @type {Quest} */ quest) => replaced(quest) && same(option, quest)));
  let pool = fresh.length >= count ? fresh : options;
  const rng = createRng(`${seed}:${periodId}:${period.period}:reroll`);
  const kinds = period.quests.filter((/** @type {Quest} */ quest) => !replaced(quest)).map((/** @type {Quest} */ quest) => quest.kind);
  return {
    ...quests,
    [periodId]: {
      ...period,
      rerolled: true,
      quests: period.quests.map((/** @type {Quest} */ quest) => {
        if (!replaced(quest) || pool.length === 0) return quest;
        const option = rng.weighted(evenly(pool, kinds, periodId, content));
        pool = pool.filter((other) => other !== option);
        kinds.push(option.kind.id);
        return newQuest(option, periodId, character, rng, content, share);
      }),
    },
  };
}

// One quest not done yet drawn anew, by its index, once a quest (a player,
// poz. 48, through the author, 16.11.2026: „będzie opcja, żeby przelosować
// pojedyncze zadanie?”; mock-ups 1023, B and the question 1023.3 accepted):
// a quest of what the character may get now that the period does not ask
// for yet, at the share the period was first drawn with (drawnShare),
// marked `rerolled`, the others as they are, with their progress. Null for a
// quest done, claimed or drawn anew already, a period whose chest is open or
// whose quests were drawn anew all at once (before 0.3.91), or nothing to
// draw.
/**
 * @param {Quests} quests
 * @param {string} periodId
 * @param {number} index
 * @param {Draw} draw
 * @param {number} now
 * @param {Content} content
 * @returns {Quests | null}
 */
export function rerolledQuest(quests, periodId, index, { character, hasTable, hasProfessions, hasCrafting, hasSettlement, openProfessions, ordersLeft, ordersReady, activities, left, seed }, now, content) {
  const period = quests[periodId];
  const quest = period?.quests[index];
  if (!quest || period.rerolled || period.chest || quest.rerolled || quest.claimed || questDone(quest)) return null;
  const same = (/** @type {Option} */ option, /** @type {Quest} */ other) => other.kind === option.kind.id && other.target === option.target;
  const share = drawnShare(period, periodId, character.level, content);
  const others = period.quests.filter((/** @type {Quest} */ _, /** @type {number} */ at) => at !== index);
  const options = questOptions(periodId, { character, hasTable, hasProfessions, hasCrafting, hasSettlement, openProfessions, ordersLeft, ordersReady, activities, left }, content, share).filter(
    (option) => !others.some((/** @type {Quest} */ other) => same(option, other)),
  );
  // Another kind while there is one; for a new character with only as many
  // as its period asks for, the same quest with numbers drawn anew.
  const fresh = options.filter((option) => !same(option, quest));
  const pool = fresh.length > 0 ? fresh : options;
  if (pool.length === 0) return null;
  const rng = createRng(`${seed}:${periodId}:${period.period}:reroll:${index}`);
  const kinds = others.map((/** @type {Quest} */ other) => other.kind);
  const drawn = { ...newQuest(rng.weighted(evenly(pool, kinds, periodId, content)), periodId, character, rng, content, share), rerolled: true };
  return { ...quests, [periodId]: { ...period, quests: period.quests.map((/** @type {Quest} */ one, /** @type {number} */ at) => (at === index ? drawn : one)) } };
}

// Whether a period's quests are missing or of an earlier period than
// `now`'s; a later one is kept (currentQuests).
/**
 * @param {Quests | null | undefined} stored
 * @param {number} now
 * @param {Content} content
 * @returns {boolean}
 */
export const questsStale = (stored, now, content) =>
  QUEST_PERIODS.some((periodId) => !(stored?.[periodId]?.period >= questPeriod(periodId, now, content).key));

// The creatures beaten in an exploration's won fights, by id. People beaten
// in an event's fight (events.js) are no creatures, but a creature met in
// one, as the Błędnica, counts as on the way.
/**
 * @param {Record<string, any>} hunt
 * @param {Content} content
 * @returns {Record<string, number>}
 */
export function huntKills(hunt, content) {
  /** @type {Record<string, number>} */
  const kills = {};
  for (const fight of hunt.fights) {
    if (fight.won !== true) continue;
    for (const enemy of fight.enemies) if (!content.eventFoesById[enemy.monsterId]) kills[enemy.monsterId] = (kills[enemy.monsterId] ?? 0) + 1;
  }
  return kills;
}

// The kinds of quests the Stół rozbiórki's orders move on (orderWork in
// crafting.js names its work by them).
const TABLE_WORK = new Set(['process', 'salvage']);

// What claimed explorations, the professions' work, the table's orders and
// the activities add: creatures beaten (`kills` by id), `minutes` explored,
// materials `processed`, items `salvaged`, herbs gathered (`herbs` by id, all
// of those found, also those the bag lost), potions brewed (`potions` by id,
// the same way), items `made` in the Warsztat (only those that came out),
// `minerals` dug in the Kopalnia (all of them), `jewels` made in the
// Szlifiernia (only those that came out), inner regions `opened` by new class
// levels, `orders` delivered in the Osada, `fish` caught in the Staw, `crops`
// harvested on the Pole and `dishes` cooked in the Kuchnia (all of them, the
// Awatar's too), Szybkie and Błyskawiczne polowania gone on (`quickHunts`),
// wanted posters' targets beaten (`wanted`), the Arena's duels fought
// (`duels`, whatever their result), matches of cards played for a stake or on
// the Arena (`cardGames`, the same), and the Labirynt's fights won
// (`labyrinthWins`: its fights, elites and guardians) and levels completed
// (`labyrinthLevels`: their guardians beaten), neither before the place of
// the defeat after it started again (spentRoom in labyrinth.js), as its
// creatures, and, for the month's quests since January 2027, elites and
// champions beaten on explorations (`rare`), attacks on the Postrach
// (`bossHits`), upgrades that came off (`upgrades`), presents given to the
// Osada's residents (`gifts`) and minutes of the Kultywacja (`cultivated`). A
// quest stops at its count; one of the Stół rozbiórki's work keeps what came
// over it (`over`), so an order taken off the table's queue takes back
// exactly its own (takeQuestProgress).
/**
 * @param {Quests} quests
 * @param {{ kills?: Record<string, number>, minutes?: number, processed?: number, salvaged?: number, herbs?: Record<string, number>, potions?: Record<string, number>, made?: number, minerals?: number, jewels?: number, opened?: number, orders?: number, fish?: number, crops?: number, dishes?: number, quickHunts?: number, wanted?: number, duels?: number, cardGames?: number, labyrinthWins?: number, labyrinthLevels?: number, rare?: number, bossHits?: number, upgrades?: number, gifts?: number, cultivated?: number }} work
 * @returns {Quests}
 */
export function addQuestProgress(
  quests,
  { kills = {}, minutes = 0, processed = 0, salvaged = 0, herbs = {}, potions = {}, made = 0, minerals = 0, jewels = 0, opened = 0, orders = 0, fish = 0, crops = 0, dishes = 0, quickHunts = 0, wanted = 0, duels = 0, cardGames = 0, labyrinthWins = 0, labyrinthLevels = 0, rare = 0, bossHits = 0, upgrades = 0, gifts = 0, cultivated = 0 },
) {
  const total = (/** @type {Record<string, number>} */ counts) => Object.values(counts).reduce((sum, count) => sum + count, 0);
  const gathered = total(herbs);
  /** @type {Record<string, (quest: Quest) => number>} */
  const gain = {
    kill: (quest) => kills[quest.target] ?? 0,
    killAny: () => total(kills),
    explore: () => minutes,
    unlock: () => opened,
    process: () => processed,
    salvage: () => salvaged,
    gather: (quest) => herbs[quest.target] ?? 0,
    gatherAny: () => gathered,
    brew: (quest) => potions[quest.target] ?? 0,
    brewAny: () => total(potions),
    make: () => made,
    makeAny: () => made,
    mineAny: () => minerals,
    jewelAny: () => jewels,
    orders: () => orders,
    fishAny: () => fish,
    farmAny: () => crops,
    cookAny: () => dishes,
    quickHunts: () => quickHunts,
    wanted: () => wanted,
    arena: () => duels,
    cards: () => cardGames,
    labyrinthFights: () => labyrinthWins,
    labyrinthLevels: () => labyrinthLevels,
    rareAny: () => rare,
    worldBoss: () => bossHits,
    upgrade: () => upgrades,
    residentGifts: () => gifts,
    cultivate: () => cultivated,
  };
  return Object.fromEntries(
    Object.entries(quests).map(([periodId, period]) => [
      periodId,
      {
        ...period,
        quests: period.quests.map((/** @type {Quest} */ quest) => {
          const reached = quest.progress + (gain[quest.kind]?.(quest) ?? 0);
          const over = TABLE_WORK.has(quest.kind) ? reached - quest.count : 0;
          return { ...quest, progress: Math.min(quest.count, reached), ...(over > 0 && { over: (quest.over ?? 0) + over }) };
        }),
      },
    ]),
  );
}

// The quests after orders of the Stół rozbiórki left its queue (the author:
// „nie wiem czy jest sens karania za takie pomyłki”; takeOffQueue in
// crafting.js): `work` is what each had brought them ({ kind, pieces,
// orderedAt }, orderWork). Each period gives back what was ordered in it,
// from what its quest counted, the pieces over its count first, so the rest
// still counts in full. A period gone since keeps what it had.
/**
 * @param {Quests} quests
 * @param {{ kind: string, pieces: number, orderedAt: number }[]} work
 * @param {Content} content
 * @returns {Quests}
 */
export function takeQuestProgress(quests, work, content) {
  return Object.fromEntries(
    Object.entries(quests).map(([periodId, period]) => {
      const taken = (/** @type {string} */ kind) =>
        QUEST_PERIODS.includes(periodId)
          ? work.filter((one) => one.kind === kind && questPeriod(periodId, one.orderedAt, content).key === period.period).reduce((sum, one) => sum + one.pieces, 0)
          : 0;
      return [
        periodId,
        {
          ...period,
          quests: period.quests.map((/** @type {Quest} */ quest) => {
            const pieces = TABLE_WORK.has(quest.kind) ? taken(quest.kind) : 0;
            if (pieces === 0) return quest;
            const { over = 0, ...rest } = quest;
            const total = Math.max(0, quest.progress + over - pieces);
            return { ...rest, progress: Math.min(quest.count, total), ...(total > quest.count && { over: total - quest.count }) };
          }),
        },
      ];
    }),
  );
}

// The first quest takeQuestProgress would leave undone though it has given
// its reward already: claimed, or done when its period's chest was opened.
// Then the work stays on the table, as it was paid for. Null when none.
/**
 * @param {Quests} before
 * @param {Quests} after
 * @returns {Quest | null}
 */
export function rewardedQuest(before, after) {
  for (const [periodId, period] of Object.entries(after)) {
    const was = before[periodId];
    const quest = period.quests.find((/** @type {Quest} */ one, /** @type {number} */ index) => questDone(was.quests[index]) && !questDone(one) && (one.claimed || was.chest));
    if (quest) return quest;
  }
  return null;
}

/**
 * @param {Quest} quest
 * @returns {boolean}
 */
export const questDone = (quest) => quest.progress >= quest.count;

// The creatures an exploration of an area tracks for the quests ("Trop
// przede wszystkim stwory z zadań"): those the kill quests of both periods
// still ask for and that the area's encounters bring (rollEncounter weighs
// them more).
/**
 * @param {Quests} quests
 * @param {Area} area
 * @returns {string[]}
 */
export function questCreatures(quests, area) {
  const living = new Set([...area.encounters, ...area.tough].flatMap((encounter) => encounter.monsters));
  const wanted = Object.values(quests).flatMap((period) => period.quests.filter((/** @type {Quest} */ quest) => quest.kind === 'kill' && !questDone(quest)));
  return [...new Set(wanted.map((/** @type {Quest} */ quest) => quest.target))].filter((id) => living.has(id));
}

// A period's chest opens once all its quests are done, their rewards
// claimed or not.
/**
 * @param {Kept} period
 * @returns {boolean}
 */
export const chestReady = (period) => period.quests.length > 0 && period.quests.every(questDone);

/**
 * @param {Quests} quests
 * @param {string} periodId
 * @param {number} index
 * @returns {Quests}
 */
export const withClaimed = (quests, periodId, index) => ({
  ...quests,
  [periodId]: { ...quests[periodId], quests: quests[periodId].quests.map((/** @type {Quest} */ quest, /** @type {number} */ at) => (at === index ? { ...quest, claimed: true } : quest)) },
});

/**
 * @param {Quests} quests
 * @param {string} periodId
 * @returns {Quests}
 */
export const withChest = (quests, periodId) => ({ ...quests, [periodId]: { ...quests[periodId], chest: true } });

// The item in the weekly chest: of the character's level, for its class and
// class level and favouring its empty slots, of a rarity drawn by the level's
// band, its affixes named by the creatures of the place the quests are about
// (questArea). Besides explorations in places of its level, this is the one
// way to a later base of a family (the Otoczak from class level 10), whatever
// place the character explores.
/**
 * @param {{ level: number, classId: string, classLevel?: number }} character
 * @param {string[]} wornSlots
 * @param {Rng} rng
 * @param {Content} content
 */
export function chestItem({ level, classId, classLevel = 1 }, wornSlots, rng, content) {
  const [rarityId] = rng.weighted(/** @type {[string, number][]} */ (Object.entries(questLevel(level, content).chestRarities)), ([, weight]) => weight);
  const area = questArea({ classLevel }, content);
  return randomItem(level, rng, content, { rarityId, filled: new Set(wornSlots), classId, maxClassLevel: classLevel, area });
}

// A noun after a number, in Polish (text.js).
export { countedForm };

// A quest's text: its kind's, with the count and the noun to go with it. A
// creature the character has not met yet is "???", as on the list of
// dangers: `met` holds the ids of those met.
/**
 * @param {Quest} quest
 * @param {Content} content
 * @param {string[] | null} [met]
 * @returns {string}
 */
export function questText(quest, content, met = null) {
  const kind = content.quests.kinds.find((/** @type {Record<string, any>} */ candidate) => candidate.id === quest.kind);
  const unknown = quest.kind === 'kill' && met && !met.includes(quest.target);
  const forms =
    quest.kind === 'kill' ? content.monstersById[quest.target].counted : quest.kind === 'brew' ? content.potionsById[quest.target].counted : kind.counted;
  return kind.text
    .replace('{count}', String(quest.count))
    .replace('{noun}', unknown ? '???' : countedForm(quest.count, forms))
    .replace('{herb}', quest.kind === 'gather' ? content.herbsById[quest.target].genitive : '');
}

// The gold in a period's chest for a character of `level` (the month's).
/**
 * @param {Record<string, any>} chest
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export const chestGold = (chest, level, content) => (chest.gold ? goldInChest(chest.gold, level, content) : 0);

// A quest's reward as the window and the message of its claim show it: the
// herbs, minerals, materials and scrolls with their names (#458).
/**
 * @param {{ kind: string, id?: string, amount: number }} reward
 * @param {Content} content
 */
export function questRewardView(reward, content) {
  const scrolls = [content.workshop?.scroll, content.workshop?.steadyScroll, content.settlement?.hermit?.scroll];
  if (reward.kind === 'herb') return { ...reward, name: content.herbsById[reward.id ?? '']?.name ?? reward.id };
  if (reward.kind === 'mineral') return { ...reward, name: content.mineralsById[reward.id ?? '']?.name ?? reward.id };
  if (reward.kind === 'scroll') return { ...reward, name: scrolls.find((scroll) => scroll?.id === reward.id)?.name ?? reward.id };
  if (reward.kind === 'material') {
    // Named by its rarity, as the Plecak and the Garbarnia name it (materialView).
    const { materialId, rarityId } = parseStack(reward.id ?? '');
    const material = content.materialsById[materialId];
    return { ...reward, name: material ? (material.names?.[rarityId] ?? material.name) : reward.id };
  }
  return reward;
}

// The quests as the page shows them: each period with its name, its end,
// its quests (`index`: the place to claim it by) and its chest, its gold
// for a character of `level`. A quest of a kind or a creature no longer in
// the data is left out.
/**
 * @param {Quests} quests
 * @param {number} now
 * @param {Content} content
 * @param {string[] | null} [met]
 * @param {number} [level]
 */
export function questsView(quests, now, content, met = null, level = 1) {
  const known = (/** @type {Quest} */ quest) =>
    content.quests.kinds.some((/** @type {Record<string, any>} */ kind) => kind.id === quest.kind) &&
    (quest.kind !== 'kill' || Boolean(content.monstersById[quest.target])) &&
    (quest.kind !== 'gather' || Boolean(content.herbsById[quest.target])) &&
    (quest.kind !== 'brew' || Boolean(content.potionsById[quest.target]));
  return Object.fromEntries(
    QUEST_PERIODS.filter((periodId) => quests[periodId]).map((periodId) => {
      const period = quests[periodId];
      const { name, chest, rerolled, rerollWhen } = content.quests.periods[periodId];
      return [
        periodId,
        {
          name,
          endsAt: questPeriod(periodId, now, content).endsAt,
          quests: period.quests.flatMap((/** @type {Quest} */ quest, /** @type {number} */ index) =>
            known(quest)
              ? [
                  {
                    index,
                    kind: quest.kind,
                    ...(quest.target && { monsterId: quest.target }),
                    text: questText(quest, content, met),
                    progress: quest.progress,
                    count: quest.count,
                    done: questDone(quest),
                    claimed: quest.claimed,
                    reward: questRewardView(quest.reward, content),
                    // Drawn anew already, on its own (rerolledQuest).
                    rerolled: Boolean(quest.rerolled),
                  },
                ]
              : [],
          ),
          chest: { ...chest, gold: chestGold(chest, level, content), ready: chestReady(period), opened: period.chest },
          // Its quests drawn anew already this period, and the words for it.
          rerolled: Boolean(period.rerolled),
          texts: { rerolled, rerollWhen },
          // A week or a month drawn late: the days left of it then, and the
          // words under its quests.
          ...(period.days && {
            days: period.days,
            late: content.quests.periods[periodId].late?.replace('{days}', String(period.days)).replace('{total}', String(period.total ?? 7)) ?? null,
          }),
        },
      ];
    }),
  );
}
