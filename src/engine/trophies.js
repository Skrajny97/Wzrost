// @ts-check
// The trophies of the creatures (#343, DECISIONS.md „Trofea”): one for each
// creature of monsters.json (data/trophies.json), with the icon and the name
// of its own material of before the universal materials (#295), so that the
// pictures drawn for them stay in the game (the author, 15.12.2026: „można
// to zrobić w Encyklopedii i wyświetlać te wcześniejsze ikony materiałów co
// potworzyliśmy żeby się nie zmarnowały”). A trophy takes no room in the
// bag: the record of discoveries (characters.discovered) keeps it as
// "trophy:<creature id>". The Encyklopedia shows the wall of trophies land
// by land, and the Warownia's Sala trofeów gives a bonus against the
// creatures whose trophies hang there (fortress.js).

import { regionDangers } from './hunt.js';
import { say } from './text.js';

/** @typedef {Record<string, any>} TrophyContent The game's data, as content.js builds it. */
/** @typedef {{ id: string, name: string, held: number, all: number }} TrophyFamily A family of creatures on the wall: its trophies held and all. */

/**
 * @param {string} monsterId
 * @returns {string}
 */
export const trophyKey = (monsterId) => `trophy:${monsterId}`;

// The creatures whose trophies the character holds, in the order of the
// trophies' list.
/**
 * @param {Record<string, unknown>} discovered
 * @param {TrophyContent} content
 * @returns {string[]}
 */
export const heldTrophies = (discovered, content) =>
  content.trophies.filter((/** @type {Record<string, any>} */ trophy) => discovered[trophyKey(trophy.monster)]).map((/** @type {Record<string, any>} */ trophy) => trophy.monster);

// The record's keys for trophies won: those of `monsterIds` that have one.
/**
 * @param {string[]} monsterIds
 * @param {TrophyContent} content
 * @returns {Record<string, number>}
 */
export const trophyDiscoveries = (monsterIds, content) => Object.fromEntries(monsterIds.filter((id) => content.trophyByMonster[id]).map((id) => [trophyKey(id), 1]));

// The wall of trophies by family, in the order of the families' list: how
// many of each family's trophies the character holds, of all.
/**
 * @param {string[]} held
 * @param {TrophyContent} content
 * @returns {TrophyFamily[]}
 */
export function trophyFamilies(held, content) {
  const have = new Set(held);
  return content.trophyFamilies.map((/** @type {Record<string, any>} */ family) => {
    const own = content.trophies.filter((/** @type {Record<string, any>} */ trophy) => content.monstersById[trophy.monster]?.family === family.id);
    return { id: family.id, name: family.name, held: own.filter((/** @type {Record<string, any>} */ trophy) => have.has(trophy.monster)).length, all: own.length };
  });
}

/**
 * @param {TrophyContent} content
 * @param {string} key
 * @param {Record<string, unknown>} [vars]
 */
const text = (content, key, vars) => say(content.trophyTexts, key, 0, vars);

/** @typedef {{ id: string, name: string, minLevel: number, maxLevel: number, trophies: { trophy: Record<string, any>, monster: Record<string, any>, rank: string | null, levels: string }[] }} TrophyLand A land with its creatures' trophies. */

/** @type {WeakMap<TrophyContent, TrophyLand[]>} */
const walls = new WeakMap();

// The lands with their trophies in the order of their Bestiariusz (the
// ordinary creatures, the elites, the champion), built once for the
// game's data of each language.
/**
 * @param {TrophyContent} content
 * @returns {TrophyLand[]}
 */
function trophyLands(content) {
  const built = walls.get(content);
  if (built) return built;
  /** @type {TrophyLand[]} */
  const lands = content.regions.map((/** @type {Record<string, any>} */ region) => ({
      id: region.id,
      name: region.name,
      minLevel: region.minLevel,
      maxLevel: region.maxLevel,
      trophies: regionDangers(region, content)
        .filter((danger) => content.trophyByMonster[danger.monsterId])
        .map((danger) => ({
          trophy: content.trophyByMonster[danger.monsterId],
          monster: content.monstersById[danger.monsterId],
          rank: danger.champion ? 'champion' : danger.elite ? 'elite' : null,
          levels: danger.minLevel === danger.maxLevel ? `${danger.minLevel}` : `${danger.minLevel}–\u2060${danger.maxLevel}`,
        })),
  }));
  walls.set(content, lands);
  return lands;
}

// The Encyklopedia's trophies (#343): how many are won, how a trophy comes,
// and every land's trophies, each won one with its name and description,
// each other one a shadow with only where it comes from; a creature not
// met yet (`met`, characters.met) stays unnamed, as in the Bestiariusz.
/**
 * @param {Record<string, unknown>} discovered
 * @param {string[]} met
 * @param {TrophyContent} content
 */
export function trophyBook(discovered, met, content) {
  const known = new Set(met);
  const one = Math.round(1 / content.balance.rewards.trophyChance);
  const lands = trophyLands(content).map((land) => {
    const trophies = land.trophies.map(({ trophy, monster, rank, levels }) => {
      const found = Boolean(discovered[trophyKey(monster.id)]);
      const named = rank ? `${monster.name} (${text(content, rank)})` : monster.name;
      return {
        id: trophy.id,
        monster: monster.id,
        found,
        rank,
        // In the colour of its creature's rarity once won; a shadow named
        // as the Encyklopedia's other strangers before.
        rarity: monster.rarity,
        name: found ? trophy.name : say(content.encyclopedia.texts, 'unknown', 0),
        description: found ? trophy.description : null,
        sources: [
          known.has(monster.id) ? text(content, 'monster', { monster: named }) : text(content, 'unknown'),
          text(content, 'place', { land: land.name, levels }),
          rank ? text(content, 'sure') : text(content, 'chance', { one }),
          text(content, 'hall'),
        ],
      };
    });
    const found = trophies.filter((trophy) => trophy.found).length;
    return { id: land.id, name: land.name, minLevel: land.minLevel, maxLevel: land.maxLevel, count: text(content, 'landCount', { found, all: trophies.length }), trophies };
  });
  const found = lands.reduce((sum, land) => sum + land.trophies.filter((trophy) => trophy.found).length, 0);
  const all = lands.reduce((sum, land) => sum + land.trophies.length, 0);
  return { found, all, summary: text(content, 'found', { found, all }), how: [text(content, 'how'), text(content, 'drop', { one })], lands };
}

// The creatures beaten in won fights (an exploration's, a tower floor's,
// a portal's run's, the Sala prób's: each fight keeps its enemies): an
// elite and a champion (monsters.json marks them, and no land meets them
// among its ordinary creatures) and a wanted poster's target, alone in its
// fight, leave their trophies for sure; on a tower's elite floor its
// ordinary creatures do not. The people of an event's fight are no
// creatures.
/**
 * @param {Record<string, any>[]} fights
 * @param {TrophyContent} content
 * @returns {{ monsterId: string, sure: boolean }[]}
 */
export const fightsBeaten = (fights, content) =>
  fights
    .filter((fight) => fight.won === true)
    .flatMap((fight) =>
      fight.enemies
        .filter((/** @type {Record<string, any>} */ enemy) => !content.eventFoesById[enemy.monsterId])
        .map((/** @type {Record<string, any>} */ enemy) => {
          const monster = content.monstersById[enemy.monsterId];
          return { monsterId: enemy.monsterId, sure: Boolean(fight.wanted || monster?.elite || monster?.champion) };
        }),
    );

// The trophies won (#343, 1870 A): of each creature beaten, its trophy
// with the chance balance.rewards.trophyChance (1 in 20, so of n of one
// creature beaten with 1 − (1 − p)^n), and for sure of an elite, a
// champion and a wanted poster's target; only those the character does
// not hold yet (`discovered`), each once, in the order they fell. `rng`:
// the drawing's own, seeded by the server, so that the other draws stay
// as they were.
/**
 * @param {{ monsterId: string, sure?: boolean }[]} beaten
 * @param {Record<string, unknown>} discovered
 * @param {import('./rng.js').Rng} rng
 * @param {TrophyContent} content
 * @returns {string[]} The creatures whose trophies were won.
 */
export function trophyDrops(beaten, discovered, rng, content) {
  const chance = content.balance.rewards.trophyChance;
  /** @type {Set<string>} */
  const won = new Set();
  for (const { monsterId, sure } of beaten) {
    if (!content.trophyByMonster[monsterId] || discovered[trophyKey(monsterId)] || won.has(monsterId)) continue;
    if (sure || rng.chance(chance)) won.add(monsterId);
  }
  return [...won];
}

// The report's line of the trophies won, by their names; null for none.
/**
 * @param {string[]} monsterIds
 * @param {TrophyContent} content
 * @returns {string | null}
 */
export const trophiesWonLine = (monsterIds, content) =>
  monsterIds.length === 0
    ? null
    : text(content, monsterIds.length === 1 ? 'won' : 'wonMany', { trophies: monsterIds.map((id) => content.trophyByMonster[id].name).join(', ') });
