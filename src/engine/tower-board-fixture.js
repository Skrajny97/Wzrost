// @ts-check
// A FIXTURE for the Wieże board's mock-up only (TOWER_BOARD:
// src/server/tower-board.js, src/client/tower-board.js): the new Wieże's
// floors (DECISIONS.md, "Nowe Wieże: przebudowa", 1393–1400; data/towers.json,
// board) as the board draws them until the new climb is built in towers.js,
// which may take this generator as it is or replace it. Nothing else of the
// game reads it.
//
// Every floor has one lineup, the same for every player and every try, so a
// floor lost waits as it was (1393 A): from creatures[0] to creatures[1] of
// the whole Bestiariusz, each of another land (the lands of the ready
// regions, grouped by name as the casino groups them), at the floor's level.
// Every eliteEvery floor one of them is an elite, every championEvery floor
// a champion comes with its guard (at least one more creature beside it),
// and every championsEvery floor `champions` champions at once. The floor's
// number is its seed, so the lineup needs nothing but the floor and the
// data. The chest stays on every chestEvery floor (1395 A), and a champion's
// trophy comes with the first win of its floor (the server knows it).
// Pure: no clock, no Math.random().

import { createRng } from './rng.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {'creature' | 'elite' | 'champion'} Rank */
/** @typedef {{ monsterId: string, level: number, rank: Rank }} FloorCreature */
/** @typedef {{ floor: number, level: number, creatures: FloorCreature[], elite: boolean, champions: number, chest: boolean }} NewTowerFloor */
/** @typedef {{ land: string, creature: string[], elite: string[], champion: string[] }} LandPool */

// The level of floor `floor` of the new Wieże and of its creatures, in one
// place: as today's floors, floor 1 at firstFloorLevel (50) and each next
// one a level higher, but never above board.maxLevel (the curve 1397 C:
// from floor 451 on, level 500). There is no cap by the class level any
// more (1398 A).
/**
 * @param {number} floor
 * @param {Content} content
 * @returns {number}
 */
export const newTowerLevel = (floor, content) => Math.min(content.towers.board.maxLevel, floor + content.towers.firstFloorLevel - 1);

/** @type {WeakMap<Content, LandPool[]>} */
const POOLS = new WeakMap();

// The Bestiariusz by land, in the order of the regions: each land's ordinary
// creatures (those of its places' encounters, demanding ones too, that are
// neither an elite nor a champion), its elites and its champions, each list
// by id, so the lineups come out the same in every language.
/**
 * @param {Content} content
 * @returns {LandPool[]}
 */
export function newTowerLands(content) {
  const kept = POOLS.get(content);
  if (kept) return kept;
  /** @type {Map<string, { creature: Set<string>, elite: Set<string>, champion: Set<string> }>} */
  const lands = new Map();
  for (const area of content.areas) {
    let land = lands.get(area.land);
    if (!land) {
      land = { creature: new Set(), elite: new Set(), champion: new Set() };
      lands.set(area.land, land);
    }
    for (const encounter of [...area.encounters, ...(area.tough ?? [])]) {
      for (const monsterId of encounter.monsters) {
        const monster = content.monstersById[monsterId];
        if (monster && !monster.elite && !monster.champion) land.creature.add(monsterId);
      }
    }
    if (area.elite) land.elite.add(area.elite);
    if (area.champion) land.champion.add(area.champion);
  }
  const pools = [...lands].map(([land, sets]) => ({ land, creature: [...sets.creature].sort(), elite: [...sets.elite].sort(), champion: [...sets.champion].sort() }));
  POOLS.set(content, pools);
  return pools;
}

// What waits on floor `floor` of the new Wieże: its level, its creatures
// (the champions first, then the elite, then the rest), whether it has the
// elite, how many champions and whether it holds the Wieża's chest.
/**
 * @param {number} floor
 * @param {Content} content
 * @returns {NewTowerFloor}
 */
export function newTowerFloor(floor, content) {
  const rules = content.towers.board;
  const level = newTowerLevel(floor, content);
  const rng = createRng(`new-tower:${floor}`);
  const champions = floor % rules.championsEvery === 0 ? rules.champions : floor % rules.championEvery === 0 ? 1 : 0;
  const elite = floor % rules.eliteEvery === 0 ? 1 : 0;
  const [least, most] = rules.creatures;
  // A lone champion comes with its guard: one creature more at least.
  const fewest = Math.max(least, champions + elite + (champions === 1 ? 1 : 0));
  const count = rng.int(fewest, Math.max(fewest, most));
  // The lands in an order of the floor's own: each creature from the next
  // land that has one of its rank, and once every land has given one, from
  // any land again, never the same creature twice.
  const lands = newTowerLands(content).slice();
  for (let i = lands.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [lands[i], lands[j]] = [lands[j], lands[i]];
  }
  /** @type {Rank[]} */
  const ranks = Array.from({ length: count }, (_, index) => (index < champions ? 'champion' : index < champions + elite ? 'elite' : 'creature'));
  /** @type {Set<LandPool>} */
  const used = new Set();
  /** @type {FloorCreature[]} */
  const creatures = [];
  for (const rank of ranks) {
    const taken = new Set(creatures.map((creature) => creature.monsterId));
    const fresh = (/** @type {LandPool} */ land) => land[rank].filter((id) => !taken.has(id));
    const land = lands.find((one) => !used.has(one) && fresh(one).length > 0) ?? lands.find((one) => fresh(one).length > 0);
    if (!land) continue;
    used.add(land);
    creatures.push({ monsterId: rng.pick(fresh(land)), level, rank });
  }
  return { floor, level, creatures, elite: elite > 0, champions, chest: floor % content.towers.chestEvery === 0 };
}
