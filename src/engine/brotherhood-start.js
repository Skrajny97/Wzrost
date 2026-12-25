// @ts-check
// „Nowy początek” on the Teren Bractw (3523; DECISIONS.md, „Bractwa: Teren
// Bractw po przejściu autora”). The author, 25.12.2026, of the standings moved
// there as they were: „Myślę, żeby jednak tego nie przenosić, tylko jakoś
// inaczej ugryźć, wynagrodzić raz i wszyscy od nowa.” So with the glade
// everybody stands at Obcy with the four Bractwa again, and gets once for the
// standing of before: gold by the level and the standing, and what the
// standings up to it gave, Punkty Systemu and gifts, once more; and whoever
// was a Przyjaciel anywhere, the title „Stara Gwardia”. The perks of before
// go on for some days, or till the new standing gives more.
//
// Pure, as the rest: numbers are data/brotherhood-place.json (`start`).

import { standingRewardsDue } from './brotherhood-rewards.js';
import { explorationGold } from './mining.js';
import { standingOf } from './settlement.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {Record<string, number>} Reputation Points by a brotherhood's id. */
/** @typedef {{ systemPoints: number, gold: number, herbs: Record<string, number>, parts: Record<string, number>, materials: Record<string, number> }} Gifts */

/**
 * What a character of `level` gets once for the standings it had before the
 * glade: for each Bractwo past Obcy its standing then (`index`) and its gifts,
 * everything summed (`all`), and the title of a Przyjaciel (null: none). Null
 * for whoever stood at Obcy with them all.
 * @param {Reputation} before
 * @param {number} level
 * @param {Content} content
 * @param {{ hours: number[], title: string }} [start] the numbers, where the glade itself is not in the content
 * @returns {{ rows: ({ brotherhood: string, index: number } & Gifts)[], all: Gifts, title: string | null } | null}
 */
export function startGifts(before, level, content, { hours, title } = content.brotherhoodPlace.start) {
  const rows = content.settlement.brotherhoods.flatMap((/** @type {{ id: string }} */ { id }) => {
    const points = before[id] ?? 0;
    const { index } = standingOf(points, content);
    if (index < 1) return [];
    const { standings, gold = 0, ...gifts } = standingRewardsDue(id, points, 0, content) ?? { standings: [], systemPoints: 0, herbs: {}, parts: {}, materials: {} };
    // In round tens, as the amounts it is made of are only so exact.
    return [{ brotherhood: id, index, ...gifts, gold: gold + Math.round((hours[Math.min(index, hours.length - 1)] * explorationGold(level, content)) / 10) * 10 }];
  });
  if (rows.length === 0) return null;
  /** @type {Gifts} */
  const all = { systemPoints: 0, gold: 0, herbs: {}, parts: {}, materials: {} };
  for (const row of rows) {
    all.systemPoints += row.systemPoints;
    all.gold += row.gold;
    for (const kind of /** @type {const} */ (['herbs', 'parts', 'materials'])) for (const [key, count] of Object.entries(row[kind])) all[kind][key] = (all[kind][key] ?? 0) + count;
  }
  return { rows, all, title: rows.some((/** @type {{ index: number }} */ { index }) => index === content.settlement.standings.length - 1) ? title : null };
}

/**
 * The points the perks go by while those of before still count: with each
 * Bractwo the better of the two, as every perk grows with the standing.
 * @param {Reputation} now
 * @param {Reputation} before
 * @returns {Reputation}
 */
export const bestOf = (now, before) => Object.fromEntries([...new Set([...Object.keys(before), ...Object.keys(now)])].map((id) => [id, Math.max(now[id] ?? 0, before[id] ?? 0)]));
