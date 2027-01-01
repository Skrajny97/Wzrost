// @ts-check
// The land of a character's level: the inner region it explores and one
// piece of the materials of its creatures (a quest's reward of materials,
// quests.js, #458; the Ołtarz Pradawnych's in Podbój come by the same odds,
// conquestMaterialOdds in conquest.js).

import { stackKey } from './crafting.js';
import { placeMaterialWeights } from './hunt.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */

// The inner region a character of `level` explores, past the last its last.
/**
 * @param {number} level
 * @param {Content} content
 */
export function areaOfLevel(level, content) {
  /** @type {{ minLevel: number, maxLevel: number, regionId: string }[]} */
  const areas = content.areas;
  return areas.find((area) => area.minLevel <= level && level <= area.maxLevel) ?? areas.reduce((last, area) => (area.maxLevel > last.maxLevel ? area : last));
}

// One piece of the materials of the land of a character of `level`: a place
// of the land drawn alike, a creature as its fights leave materials, at the
// species' own rarity (common to epic), as a stack's key.
/**
 * @param {number} level
 * @param {{ next: () => number, pick: <T>(list: readonly T[]) => T, weighted: <T>(list: readonly T[], weightOf?: (item: T) => number) => T }} rng
 * @param {Content} content
 * @returns {string | null}
 */
export function landPiece(level, rng, content) {
  const region = content.regionsById[areaOfLevel(level, content).regionId];
  const places = region?.areas ?? [];
  if (places.length === 0) return null;
  const weights = placeMaterialWeights(rng.pick(places), level, content);
  if (weights.length === 0) return null;
  const { monsterId } = rng.weighted(weights);
  const material = content.materialsByMonster[monsterId];
  return material ? stackKey(material.id, material.rarity) : null;
}
