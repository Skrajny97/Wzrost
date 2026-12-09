// @ts-check
// „Co przyniesie wyprawa” (1578, 8.12.2026, accepted by the author on the
// review page): what an exploration brings on average, from sample
// explorations of the character as it would set out, each run as
// simulateHunt runs the real one, with its own seed. The threat beside it
// (faintChances) tells the risk; this tells the reward of an exploration
// that goes well: the averages are of the samples that end as planned.

import { simulateHunt } from './hunt.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/**
 * @typedef {{ trips: number, xp: number, classXp: number, gold: number, resources: Record<string, number>, materials: Record<string, number> }} HuntYield
 *   Of `trips` samples that ended as planned: the average character XP and
 *   class XP (with their shares, as applyHunt adds them), gold and
 *   resources by id, and the stack key of each material met with the share
 *   of those samples it came in.
 */

// `input`: simulateHunt's, without the seed; `seed`: the samples' own, the
// i-th sample's `${seed}:${i}`; `samples`: how many; `xpShare`: the
// Kultywacja's share more character XP; `classXpShare`: the guild's and the
// Plac treningowy's share more class XP (applyHunt). Null where none of the
// samples ended as planned (each fainted or fled).
/**
 * @param {Record<string, any>} input
 * @param {{ seed: string, samples: number, xpShare?: number, classXpShare?: number }} how
 * @param {Content} content
 * @returns {HuntYield | null}
 */
export function huntYield(input, { seed, samples, xpShare = 0, classXpShare = 0 }, content) {
  /** @type {Record<string, any>[]} */
  const done = [];
  for (let i = 0; i < samples; i++) {
    const hunt = simulateHunt({ ...input, seed: `${seed}:${i}` }, content);
    if (hunt.result === 'success') done.push(hunt);
  }
  if (done.length === 0) return null;
  const share = 1 / done.length;
  let xp = 0;
  let gold = 0;
  /** @type {Record<string, number>} */
  const resources = {};
  /** @type {Record<string, number>} */
  const materials = {};
  for (const hunt of done) {
    xp += hunt.xp * share;
    gold += (hunt.gold ?? 0) * share;
    for (const [id, count] of Object.entries(hunt.resources ?? {})) resources[id] = (resources[id] ?? 0) + count * share;
    for (const key of Object.keys(hunt.materials ?? {})) materials[key] = (materials[key] ?? 0) + share;
  }
  return {
    trips: done.length,
    xp: Math.round(xp * (1 + Math.max(0, xpShare))),
    classXp: Math.round(xp * (1 + Math.max(0, classXpShare))),
    gold: Math.round(gold),
    resources: Object.fromEntries(
      Object.entries(resources)
        .map(([id, count]) => [id, Math.round(count)])
        .filter(([, count]) => Number(count) > 0),
    ),
    materials,
  };
}
