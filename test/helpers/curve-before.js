// @ts-check
// The level curve before the smooth one (#461, 18.12.2026), for the tests
// that measure forms at the class levels they were tuned at: the hours of
// exploring a level took by the formula of 0.0.30 (20 minutes a level up to
// 17.24, then (level / 17.24)^1.3, the mid-game up to 6 times as long at the
// 50th level, fading by the 300th), with the late levels' slowdown of
// 0.4.44–0.4.46 (`late`: 1 to 3 times from 100 to 250, up to 10 times at 300)
// and the twice as much XP from the 250th level of 0.5.52 (`checkpoint`) when
// asked, and the first levels' XP factors of then. One point a level, so the
// curve through them (monotoneCurve) gives these very hours at every level.

/**
 * @param {Record<string, any>} progression balance.progression of the data
 * @param {{ late?: boolean, checkpoint?: boolean }} [options]
 * @returns {Record<string, any>}
 */
export function progressionBefore(progression, { late = false, checkpoint = false } = {}) {
  const mid = (/** @type {number} */ level) =>
    level <= 50 ? 1 + 5 * Math.min(1, Math.max(0, (level - 10) / 40)) : 6 ** Math.max(0, 1 - Math.log(level / 50) / Math.log(300 / 50));
  const slow = (/** @type {number} */ level) => {
    if (!late || level < 100) return 1;
    if (level < 250) return 1 + (2 * (level - 100)) / 150;
    if (level < 300) return 3 + (7 * (level - 250)) / 50;
    return 10;
  };
  const hours = (/** @type {number} */ level) =>
    (20 / 60) * Math.max(1, level / 17.24) ** 1.3 * mid(level) * slow(level) * (checkpoint && level >= 250 ? 2 : 1);
  return {
    ...progression,
    levelHours: Array.from({ length: progression.maxLevel + 5 }, (_, index) => ({ level: index + 1, hours: hours(index + 1) })),
    earlyXpFactors: [1, 0.861, 0.551, 0.402, 0.314],
  };
}
