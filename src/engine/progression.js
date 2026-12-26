// @ts-check
// Experience, levels, the fainting penalty, HP regeneration between hunts and
// the Punkty Czasu that come with time.

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ level: number, hours: number }[]} LevelHours balance.progression.levelHours */

// The level length is measured in hours of exploring at that level
// (balance.progression.levelHours; #461, 18.12.2026, the author: „Musimy to
// wygładzić mniej więcej tak jak Ci narysowalem a nie z uskokami”): set at
// some levels, and between them a smooth curve through them, a monotone
// cubic of ln(hours) over ln(level) (monotoneCurve), so that no level takes
// less than the one before it and neither the hours nor the XP a level needs
// jump or bend at once anywhere. Past the last point it goes on as it ends.
// From the 250th level the points are the levels' hours before 0.8.10, so
// they need what they did then (#471, the author, 18.12.2026: „250 miał być
// tak jak jest trudny we wbijaniu i w ogole tylko krzywa gładka zeby do 250
// sie dochodzilo wolniej”), and from the 200th the hours climb smoothly to
// them instead of doubling at the 250th.
// XP per hour grows like monster XP (level^xpExponent); xpPerHourScale is set
// from the balance simulation (tools/simulate.mjs).
/**
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export function huntingHours(level, content) {
  return Math.exp(levelCurve(content)(Math.log(Math.max(1, level))));
}

/** @type {WeakMap<Content, (x: number) => number>} */
const levelCurves = new WeakMap();

// ln(hours) over ln(level), built once per content.
/**
 * @param {Content} content
 * @returns {(x: number) => number}
 */
function levelCurve(content) {
  let curve = levelCurves.get(content);
  if (!curve) {
    /** @type {LevelHours} */
    const points = content.balance.progression.levelHours;
    curve = monotoneCurve(
      points.map((point) => Math.log(point.level)),
      points.map((point) => Math.log(point.hours)),
    );
    levelCurves.set(content, curve);
  }
  return curve;
}

// A monotone cubic Hermite curve through points (xs rising): at an inner
// point the weighted harmonic mean of the slopes on both sides (flat where
// they differ in sign: Fritsch–Butland, so it never overshoots a point), at
// an end the slope of the end piece, and straight on with it outside them.
/**
 * @param {number[]} xs
 * @param {number[]} ys
 * @returns {(x: number) => number}
 */
export function monotoneCurve(xs, ys) {
  const last = xs.length - 1;
  const widths = xs.slice(1).map((x, k) => x - xs[k]);
  const slopes = widths.map((width, k) => (ys[k + 1] - ys[k]) / width);
  const tangents = xs.map((_, k) => {
    if (k === 0) return slopes[0];
    if (k === last) return slopes[last - 1];
    const [before, after] = [slopes[k - 1], slopes[k]];
    if (before * after <= 0) return 0;
    const w1 = 2 * widths[k] + widths[k - 1];
    const w2 = widths[k] + 2 * widths[k - 1];
    return (w1 + w2) / (w1 / before + w2 / after);
  });
  return (x) => {
    if (x <= xs[0]) return ys[0] + tangents[0] * (x - xs[0]);
    if (x >= xs[last]) return ys[last] + tangents[last] * (x - xs[last]);
    let k = 0;
    while (x > xs[k + 1]) k += 1;
    const width = widths[k];
    const s = (x - xs[k]) / width;
    return (
      (2 * s ** 3 - 3 * s ** 2 + 1) * ys[k] +
      (s ** 3 - 2 * s ** 2 + s) * width * tangents[k] +
      (-2 * s ** 3 + 3 * s ** 2) * ys[k + 1] +
      (s ** 3 - s ** 2) * width * tangents[k + 1]
    );
  };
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

// How far a level is into the mid-game of `range` ({ fromLevel, toLevel }):
// 0 up to fromLevel, 1 from toLevel on, evenly between. The author: "krzywą
// wzrostu wyzwania musimy bardzo delikatnie podwyższyć … I oczywiscie chodzi
// o midgame, bo early musi byc latwiejssze", so the first levels keep their
// monsters, and the mid-game monsters hit a little harder
// (balance.monsters.midGame); the levels' own length is in levelHours.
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

// The XP a level needed before the servers had paces of their own: XP an hour
// of exploring at that level gives (xpPerHour) times the hours the level takes
// (huntingHours). The first levels need less (earlyXpFactors): in the first
// inner region the monsters are mostly of levels 1–2, so a level 2–5 character
// earns less than the curve assumes, and from the 6th level the need climbs
// smoothly to the curve's by the 13th (#461: before, it jumped from 400 to
// 1555 XP at the 6th level). A class's level needs classXpFactor of it, by the
// class level (classXpToNext). What a level costs a character is xpToNext;
// this one is for what must not grow with slower levels: what a faint takes
// (faintPenalty) and what the Plac treningowy gives (trainingXp).
/**
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export function plainXpToNext(level, content) {
  const early = content.balance.progression.earlyXpFactors[level - 1] ?? 1;
  return Math.max(1, Math.round(xpPerHour(level, content) * huntingHours(level, content) * early));
}

// The XP a level needs, by the pace of the server (`need`, laid over the data
// by pace.js), past the first levels, where some cost what they did
// (`asToday`). The creatures, their gear (gearLevel), the places, the gold and
// every fight go on reading levelHours, so none of their numbers change.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export function xpToNext(level, content) {
  const { need } = content.balance.progression;
  return need && level > (need.asToday ?? 0) ? paceXp(level, content) : plainXpToNext(level, content);
}

// The XP of a level that takes the hours of the server's own pace.
/**
 * @param {number} level
 * @param {Content} content
 */
function paceXp(level, content) {
  const hours = needHours(content);
  return Math.max(1, Math.round(xpPerHour(level, content) * hours[Math.min(level, hours.length - 1)]));
}

/** @type {WeakMap<Content, number[]>} */
const needTables = new WeakMap();

// The hours each level takes on the server (`need`), by level, built once per
// content. Till `growth` begins, `times` as many as it took, or as many as the
// server's own points say (`hours`, with a curve through them as levelCurve's).
// From there on each level takes so many percent more than the one before it
// (`growth`, curveAt), so that no part of the way gets steep all of a sudden
// (the author, 26.12.2026, of the levels around the 250th: „by nie była tak
// bijąca po twarzy […], tylko była stale rosnąca po prostu”).
/**
 * @param {Content} content
 * @returns {number[]}
 */
function needHours(content) {
  let table = needTables.get(content);
  if (!table) {
    /** @type {{ need: { times?: number, hours?: LevelHours, growth: [number, number][] }, maxLevel: number }} */
    const { need: { times = 1, hours, growth }, maxLevel } = content.balance.progression;
    const own = hours && monotoneCurve(hours.map((point) => Math.log(point.level)), hours.map((point) => Math.log(point.hours)));
    table = [0];
    for (let level = 1; level <= maxLevel; level += 1) {
      if (level >= growth[0][0]) table.push(table[level - 1] * (1 + curveAt(growth, level) / 100));
      else table.push(own ? Math.exp(own(Math.log(level))) : (times * plainXpToNext(level, content)) / xpPerHour(level, content));
    }
    needTables.set(content, table);
  }
  return table;
}

// A curve's value at a level: its points [level, value], straight between
// two points, as the first point below it and as the last past it.
/**
 * @param {[number, number][]} curve
 * @param {number} level
 * @returns {number}
 */
export function curveAt(curve, level) {
  const next = curve.findIndex(([at]) => at > level);
  if (next === 0) return curve[0][1];
  if (next === -1) return curve[curve.length - 1][1];
  const [fromLevel, from] = curve[next - 1];
  const [toLevel, to] = curve[next];
  return from + ((to - from) * (level - fromLevel)) / (toLevel - fromLevel);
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
export const plainClassXpToNext = (level, content) => Math.round(plainXpToNext(level, content) * content.balance.progression.classXpFactor);

// A class's level: classXpFactor of a character's of the same number, and as
// slow from the first one on. Where a server keeps the first ones as they were
// (`classAsToday`), so that the first skill is chosen on the first day, the
// cost climbs from there by equal steps to the character's pace, which it
// meets at `classJoins`.
/**
 * @param {number} level
 * @param {Content} content
 */
export function classXpToNext(level, content) {
  const { need, classXpFactor } = content.balance.progression;
  if (!need || level <= (need.classAsToday ?? 0)) return plainClassXpToNext(level, content);
  const plain = plainXpToNext(level, content);
  const climbed = need.classJoins ? Math.min(1, (level - need.classAsToday) / (need.classJoins - need.classAsToday)) : 1;
  return Math.round(plain * (paceXp(level, content) / plain) ** climbed * classXpFactor);
}

// Whether a character still takes its stat points back free: until its class
// opens the Chata Pustelnika (`freeResetBelowClass`, pace.js), as nobody sells
// a Zwój Niepamięci before, or up to freeResetMaxLevel where the data has no
// pace laid over it.
/**
 * @param {{ level: number, classLevel: number }} character
 * @param {Content} content
 */
export function freeReset({ level, classLevel }, content) {
  const { freeResetMaxLevel, freeResetBelowClass } = content.balance.progression;
  return freeResetBelowClass === undefined ? level <= freeResetMaxLevel : classLevel < freeResetBelowClass;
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
// `share` of it with the Warownia's Kapliczka (faintShare). Of what the level
// cost before the servers' paces (plainXpToNext), whatever it costs now: half
// of a slower level would be twice the exploring, or on server 1 a day of it,
// for one lost fight. From the 250th level a quarter (balance.hunt.lateFaint,
// #471): from 0.5.52 to the smooth curve (#461, 0.8.10) the half was of the
// level's XP without its doubling there, and since #471 the levels from the
// 250th need what they did then.
// Below the 250th never more than at the 250th: the curve of #471 made the
// levels before it dearer (the 249th twice what it was before 0.8.10), and
// half of them took up to twice the 250th's quarter, a drop at the 250th
// (the code review, #370; the author of #471: „nie ze później nagle spadek
// jest”).
/**
 * @param {number} level
 * @param {number} xp
 * @param {Content} content
 */
export function faintPenalty(level, xp, content, share = 1) {
  const { faintXpPenalty, lateFaint } = content.balance.hunt;
  const late = Boolean(lateFaint) && level >= lateFaint.fromLevel;
  const most = late ? lateFaint.penalty * plainXpToNext(level, content) : faintXpPenalty * plainXpToNext(level, content);
  const capped = lateFaint && !late ? Math.min(most, lateFaint.penalty * plainXpToNext(lateFaint.fromLevel, content)) : most;
  return Math.min(xp, Math.floor(share * capped));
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
