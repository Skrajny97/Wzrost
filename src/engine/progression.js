// @ts-check
// Experience, levels, the fainting penalty, HP regeneration between hunts and
// the Punkty Czasu that come with time.

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ fromLevel: number, toLevel: number, fadeLevel: number, levelTimeFactor: number }} MidGame balance.progression.midGame */
/** @typedef {{ level: number, factor: number }[]} LateLevels balance.progression.lateLevels */

// The level length is measured in hours of exploring at that level. The first
// levels take firstLevelMinutes each (a 5-minute exploration is enough), then
// the time grows like (level / flatLevels)^levelTimeExponent, and through the
// mid-game (midGame) by up to levelTimeFactor more. XP per hour grows like
// monster XP (level^xpExponent); xpPerHourScale is set from the balance
// simulation (tools/simulate.mjs).
/**
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export function huntingHours(level, content) {
  const { firstLevelMinutes, flatLevels, levelTimeExponent, midGame, lateLevels } = content.balance.progression;
  const base = (firstLevelMinutes / 60) * Math.max(1, level / flatLevels) ** levelTimeExponent;
  return base * midGameSlowdown(level, midGame) * lateSlowdown(level, lateLevels);
}

// How many times longer a late level takes (the author, 19.11.2026: „Zwiększ
// dramatycznie bardzo lvl curve od 250 w górę, bo już w grze ktos ma
// praktycznie 250”, then „Lvl curve od 100 do 250 też zwiększ, gdzieś tak o
// połowę tego co zwiększysz w zakresie 250-500”): the points' factors, evenly
// between two points, none before the first and the last one's after it. The
// class's levels follow, as their XP is the character's curve's
// (classXpToNext).
/**
 * @param {number} level
 * @param {LateLevels | undefined} points
 */
export function lateSlowdown(level, points) {
  if (!points || points.length === 0 || level < points[0].level) return 1;
  const next = points.findIndex((point) => level < point.level);
  if (next === -1) return points[points.length - 1].factor;
  const from = points[next - 1];
  const to = points[next];
  return from.factor + ((to.factor - from.factor) * (level - from.level)) / (to.level - from.level);
}

// How much of what it earns a character of class level `classLevel` gets
// (the author, 19.11.2026: „Zmniejsz też zdobywane złoto i inne rzeczy od
// 250ego tak dwukrotnie gdzieś”, then „wszystkie te obwarowania trudnosci
// sa od poziomu klasy co podałem”): `factor` of it from fromClassLevel on,
// all of it before (balance.rewards.lateRewards). An exploration's gold,
// materials, resources, parts and chests with items, and the gold of the
// other pursuits. Since 0.8.7 the data has none (#456, 18.12.2026; the
// author: „Co Ty masz z tym ze postać od 250 poziomu klasy dostaje połowę
// xD wypierdol to”), so every class level gets all of it.
/**
 * @param {number} classLevel
 * @param {Content} content
 */
export function lateRewards(classLevel, content) {
  const late = content.balance.rewards.lateRewards;
  return late && classLevel >= late.fromClassLevel ? late.factor : 1;
}

// How many times longer a level takes for the mid-game: evenly more from
// fromLevel to levelTimeFactor at toLevel, then less again, geometrically,
// to none at fadeLevel, so that each level still takes longer than the one
// before it and the late game keeps its pace (about a day a level at 500).
/**
 * @param {number} level
 * @param {MidGame} midGame
 */
function midGameSlowdown(level, midGame) {
  const { toLevel, fadeLevel, levelTimeFactor } = midGame;
  if (level <= toLevel) return 1 + (levelTimeFactor - 1) * midGameShare(level, midGame);
  return levelTimeFactor ** Math.max(0, 1 - Math.log(level / toLevel) / Math.log(fadeLevel / toLevel));
}

// How far a level is into the mid-game of `range` ({ fromLevel, toLevel }):
// 0 up to fromLevel, 1 from toLevel on, evenly between. The author: "krzywą
// wzrostu wyzwania musimy bardzo delikatnie podwyższyć … I oczywiscie chodzi
// o midgame, bo early musi byc latwiejssze", so the first levels keep their
// pace and monsters, and the mid-game levels take a little longer and their
// monsters hit a little harder (balance.monsters.midGame).
/**
 * @param {number} level
 * @param {{ fromLevel: number, toLevel: number }} range
 */
export function midGameShare(level, { fromLevel, toLevel }) {
  return Math.min(1, Math.max(0, (level - fromLevel) / (toLevel - fromLevel)));
}

// The level a character had `minutes` of exploring before reaching `level`.
/**
 * @param {number} level
 * @param {number} minutes
 * @param {Content} content
 */
export function levelBefore(level, minutes, content) {
  let left = minutes / 60;
  let before = level;
  while (before > 1 && left >= huntingHours(before - 1, content)) {
    left -= huntingHours(before - 1, content);
    before -= 1;
  }
  return before;
}

// The level of the items a character usually wears at a level: found half its
// exploring time ago, but at most gearLagMinutes ago. Monsters' natural weapons
// and hides follow it, so gear lags alike on both sides. Computed once per
// content for every level.
/** @type {WeakMap<Content, number[]>} */
const gearTables = new WeakMap();
/**
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export function gearLevel(level, content) {
  let table = gearTables.get(content);
  if (!table) {
    const { maxLevel } = content.balance.progression;
    const lag = content.balance.monsters.gearLagMinutes;
    table = [1];
    let minutes = 0;
    for (let l = 1; l <= maxLevel + 5; l++) {
      table[l] = levelBefore(l, Math.min(lag, minutes / 2), content);
      minutes += huntingHours(l, content) * 60;
    }
    gearTables.set(content, table);
  }
  return table[Math.min(level, table.length - 1)];
}

// The XP a level needs. The first levels need less (earlyXpFactors): in the
// first inner region the monsters are mostly of levels 1–2, so a level 3–5
// character earns less than the curve assumes. The late ones need
// lateXpFactor times as much. A class's level needs classXpFactor of it, by
// the class level (classXpToNext).
/**
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export function xpToNext(level, content) {
  return levelXp(level, content, lateXpFactor(level, content));
}

// The XP of a level without lateXpFactor, as the levels needed it before
// 29.11.2026: what a share of a level counts from (the fainting penalty),
// so that from the late levels on only the XP a level needs grows, and
// what a character earns or loses stays as it was.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export function baseXpToNext(level, content) {
  return levelXp(level, content, 1);
}

/**
 * @param {number} level
 * @param {Content} content
 * @param {number} factor
 * @returns {number}
 */
function levelXp(level, content, factor) {
  const early = content.balance.progression.earlyXpFactors[level - 1] ?? 1;
  return Math.max(1, Math.round(xpPerHour(level, content) * huntingHours(level, content) * early * factor));
}

// How many times more XP a level needs from the checkpoint on (the author,
// 29.11.2026: „Niech od 250ego poziomu klasy (a zatem i postaci) exp rośnie
// jej 2 razy wolniej niż obecnie. Niech to będzie taki checkpoint - bo 250
// to połowa maksymalnego.”, then „Niech nie dostaje mniej tylko 2 razy
// wiecej potrzebuje.”): `factor` from fromLevel on, 1 before
// (balance.progression.lateXpToNext). A character's level counts by its
// own level, a class's by the class level. The XP a character earns stays
// as it was, so the levels come twice as slowly.
/**
 * @param {number} level
 * @param {Content} content
 */
export function lateXpFactor(level, content) {
  const late = content.balance.progression.lateXpToNext;
  return late && level >= late.fromLevel ? late.factor : 1;
}

// XP per hour of hunting at a level, in a region that suits it: the scale the
// curve above was set with.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export function xpPerHour(level, content) {
  const { progression, rewards } = content.balance;
  return progression.xpPerHourScale * level ** rewards.xpExponent;
}

/**
 * @param {number} level
 * @param {number} xp
 * @param {Content} content
 */
export function hoursToNext(level, xp, content) {
  if (level >= content.balance.progression.maxLevel) return 0;
  return Math.max(0, xpToNext(level, content) - xp) / xpPerHour(level, content);
}

/**
 * @param {number} level
 * @param {Content} content
 */
export function classXpToNext(level, content) {
  return Math.round(xpToNext(level, content) * content.balance.progression.classXpFactor);
}

// `hold`: at maxLevel the XP keeps adding up instead of ending at 0, so a
// class waiting at its evolution level loses none of it: the levels come
// with the next XP after the wait.
/**
 * @param {number} level
 * @param {number} xp
 * @param {number} gained
 * @param {(level: number) => number} toNext
 * @param {number} maxLevel
 */
export function gainXp(level, xp, gained, toNext, maxLevel, hold = false) {
  let levels = 0;
  let current = xp + gained;
  while (level < maxLevel && current >= toNext(level)) {
    current -= toNext(level);
    level += 1;
    levels += 1;
  }
  return { level, xp: level >= maxLevel && !hold ? 0 : current, levels };
}

// Half of the XP of the current level, but never below the start of it;
// `share` of it with the Warownia's Kapliczka (faintShare). The level's XP
// without lateXpFactor (baseXpToNext), so a late level that needs twice as
// much XP costs as much as before.
/**
 * @param {number} level
 * @param {number} xp
 * @param {Content} content
 */
export function faintPenalty(level, xp, content, share = 1) {
  return Math.min(xp, Math.floor(share * content.balance.hunt.faintXpPenalty * baseXpToNext(level, content)));
}

/**
 * @param {{ champion?: boolean, elite?: boolean, reward: { xp: number } } & Record<string, any>} monster
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export function monsterXp(monster, level, content) {
  const rewards = content.balance.rewards;
  const rank = monster.champion ? rewards.championXpMultiplier : monster.elite ? rewards.eliteXpMultiplier : 1;
  return rewards.xpBase * level ** rewards.xpExponent * monster.reward.xp * rank;
}

// Hunting far below your level gives clearly less XP.
/**
 * @param {number} characterLevel
 * @param {number} monsterLevel
 * @param {Content} content
 * @returns {number}
 */
export function lowLevelMultiplier(characterLevel, monsterLevel, content) {
  const hunt = content.balance.hunt;
  const levelsBelow = characterLevel - monsterLevel - hunt.lowLevelFreeDiff;
  return levelsBelow <= 0 ? 1 : Math.max(hunt.lowLevelMinMultiplier, 1 - hunt.lowLevelStepPenalty * levelsBelow);
}

// `bonus`: the share the camp adds to resting (Ognisko).
/**
 * @param {number} maxHp
 * @param {number} vitality
 * @param {Content} content
 * @returns {number}
 */
export function regenPerMinute(maxHp, vitality, content, bonus = 0) {
  const regen = content.balance.regen;
  return maxHp * (regen.perMinute + regen.perVitalityPerMinute * vitality) * (1 + bonus);
}

// HP after resting from `since` to `now` (both server times in ms). `change`
// ({ at, bonus }) is a new camp bonus from the time `at` on.
/**
 * @param {{ hp: number, since: number, now: number, maxHp: number, vitality: number, bonus?: number, change?: { at: number, bonus: number } | null }} rest
 * @param {Content} content
 */
export function restedHp({ hp, since, now, maxHp, vitality, bonus = 0, change }, content) {
  /**
   * @param {number} from
   * @param {number} to
   */
  const minutes = (from, to) => Math.max(0, to - from) / 60000;
  const switchAt = change ? Math.min(Math.max(change.at, since), now) : now;
  const gained =
    regenPerMinute(maxHp, vitality, content, bonus) * minutes(since, switchAt) +
    (change ? regenPerMinute(maxHp, vitality, content, change.bonus) * minutes(switchAt, now) : 0);
  return Math.min(maxHp, Math.floor(hp + gained));
}

// Punkty Czasu that time alone brings: one every generateMinutes since
// `since`, also while the player is away, with no limit. `since` moves on by
// whole intervals, so the time towards the next point carries on.
/**
 * @param {number} since
 * @param {number} now
 * @param {Content} content
 */
export function gainedTimePoints(since, now, content) {
  const every = content.balance.timePoints.generateMinutes * 60000;
  const points = Math.max(0, Math.floor((now - since) / every));
  return { points, since: since + points * every };
}
