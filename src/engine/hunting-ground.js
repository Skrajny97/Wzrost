// @ts-check
// The Łowisko of the Teren Bractw (#366; 2249 B with the author's change,
// 18.12.2026: „To, ale to nie ma dotyczyć elity, a wszystkich stworów”;
// DECISIONS.md, „Moduł Bractw”, 16): an hour's hunt for one creature of the
// Bestiariusz whose trophy the character does not hold yet, in a place of
// that creature the character may go to. Every fight of the hunt is with
// that creature, never with its elite (quarryEncounter in hunt.js), and its
// first won fight leaves the trophy for sure (fightsBeaten in trophies.js).
// Pure: the server gives the character's record.

import { encountersFor, toughEncountersFor } from './hunt.js';
import { areaOpenFor } from './trial-hall.js';
import { trophyKey } from './trophies.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ level: number, classLevel: number, early?: string | null }} Hunter The character's levels and the place it opened early in the Sala prób. */
/** @typedef {import('./trial-hall.js').Area} Area */

/**
 * @param {Record<string, any>[]} list The encounters.
 * @param {string} monsterId
 */
const aloneIn = (list, monsterId) => list.some((encounter) => encounter.monsters.every((/** @type {string} */ id) => id === monsterId));

/**
 * @param {Record<string, any>[]} list The encounters.
 * @param {string} monsterId
 */
const livesIn = (list, monsterId) => list.some((encounter) => encounter.monsters.includes(monsterId));

// The highest of `areas` by its first level, or null.
/** @param {Area[]} areas */
const highest = (areas) => areas.reduce((/** @type {Area | null} */ top, area) => (!top || area.minLevel > top.minLevel ? area : top), null);

// The place of the hunt for `monsterId`: of the places open to the
// character, the highest that meets the creature alone, otherwise the
// highest that meets it at all (in a group or as a demanding encounter);
// null where none of the character's places has it.
/**
 * @param {string} monsterId
 * @param {Hunter} hunter
 * @param {Content} content
 * @returns {Area | null}
 */
export function quarryArea(monsterId, { level, classLevel, early = null }, content) {
  const open = content.areas.filter((/** @type {Area} */ area) => areaOpenFor(area, classLevel, early, content));
  return (
    highest(open.filter((/** @type {Area} */ area) => aloneIn(encountersFor(area, level), monsterId))) ??
    highest(open.filter((/** @type {Area} */ area) => livesIn(encountersFor(area, level), monsterId) || livesIn(toughEncountersFor(area, level), monsterId)))
  );
}

// The creatures the Łowisko offers: those of the Bestiariusz the character
// has met (`met`), with a trophy it does not hold yet (`discovered`), not an
// elite nor a champion (they leave their trophies for sure on the way), and
// living in a place it may go to; each with that place, in the order of the
// places' levels, then of the Bestiariusz.
/**
 * @param {{ met: string[], discovered: Record<string, unknown> } & Hunter} character
 * @param {Content} content
 * @returns {{ monsterId: string, area: Area }[]}
 */
export function huntingGroundQuarries({ met, discovered, ...hunter }, content) {
  const known = new Set(met);
  /** @type {{ monsterId: string, area: Area }[]} */
  const quarries = [];
  for (const monster of Object.values(content.monstersById)) {
    if (!known.has(monster.id) || monster.elite || monster.champion || !content.trophyByMonster[monster.id] || discovered[trophyKey(monster.id)]) continue;
    const area = quarryArea(monster.id, hunter, content);
    if (area) quarries.push({ monsterId: monster.id, area });
  }
  return quarries.sort((a, b) => a.area.minLevel - b.area.minLevel);
}
