// @ts-check
// Znak dnia (1583, 8.12.2026: „Codziennie w każdej krainie jedno losowe
// miejsce dostaje Znak dnia […]: do północy wyprawy tam dają o 30% więcej
// materiałów i złota”; data/day-signs.json): every day each land has one of
// its places under a sign, the same for everyone, drawn from the Polish date
// and the land, with an omen drawn alike. An exploration that sets out there
// that day gets `bonus` more gold and more materials from its creatures,
// however late its report is claimed: the sign as it set out counts (the
// server keeps it with the exploration, hunts.js; the report's line is
// signLine in hunt.js). Whoever does not come that day loses nothing.

import { questPeriod } from './quests.js';
import { createRng } from './rng.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/**
 * @typedef {{ areaId: string, omen: string }} LandSign
 *   A land's sign of the day: its place and its omen (data/day-signs.json).
 */
/**
 * @typedef {{ day: string, endsAt: number, bonus: number, lands: Record<string, LandSign> }} DaySigns
 *   The day's signs: its Polish date, its end (the next Polish midnight),
 *   the bonus and each land's sign by the land's id.
 */

// Each land's sign of the Polish day around `now`, or null where the game
// has no signs.
/**
 * @param {number} now
 * @param {Content} content
 * @returns {DaySigns | null}
 */
export function daySigns(now, content) {
  const rules = content.daySigns;
  if (!rules) return null;
  const day = questPeriod('daily', now, content);
  /** @type {Record<string, LandSign>} */
  const lands = {};
  for (const region of content.regions) {
    // One sequence a land and a day: the place first, then the omen.
    const rng = createRng(`day-sign:${day.key}:${region.id}`);
    const area = rng.pick(region.areas);
    lands[region.id] = { areaId: area.id, omen: rng.pick(rules.omens).id };
  }
  return { day: day.key, endsAt: day.endsAt, bonus: rules.bonus, lands };
}

// The share more gold and materials an exploration setting out to `areaId`
// at `now` gets: the bonus where the place is under the day's sign of its
// land, 0 elsewhere.
/**
 * @param {string} areaId
 * @param {number} now
 * @param {Content} content
 * @returns {number}
 */
export function signBonus(areaId, now, content) {
  const area = content.areasById[areaId];
  const signs = area ? daySigns(now, content) : null;
  return signs && signs.lands[area.regionId]?.areaId === areaId ? signs.bonus : 0;
}
