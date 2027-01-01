// @ts-check
// The Nocna straż of the Opiekun Grodu (data/keeper.json `night`; src/server/
// guild-keeper-night.js; DECISIONS.md, „Opiekun Grodu”, 17; the author accepted it on
// 31.12.2026): every evening but Sunday's, creatures come out of the forest wave after
// wave and the guild's Opiekun drives them back for as long as it has strength. How long
// follows from its form, from how well its guild has cared for it that day (nightFit) and
// from what it has learnt and wears (keeperForce in keeper.js). Each who helped that day has
// loot by the waves driven back. Pure: the evening and the seeds are the server's.

import { landMaterial } from './hunt.js';
import { keeperBeast, keeperNeeds, keeperRules } from './keeper.js';
import { rewardGoods } from './reward-goods.js';
import { createRng } from './rng.js';

/** @typedef {import('./keeper.js').Content} Content */
/** @typedef {import('./keeper.js').Keeper} NightGuard */
/** @typedef {import('./keeper.js').KeeperBeast} NightBeast */
/** @typedef {{ act: 'hit' | 'strike' | 'burn' | 'stun' | 'shield' | 'heal', amount: number, stands: number, taken: number, left: number }} NightBlow A blow of the Opiekun: what it did, how much, what HP the wave has after it, what the wave took from the Opiekun then and what HP that left. */
/** @typedef {{ area: string, foes: string[], hp: number, blows: NightBlow[], by?: number }} NightWave A wave: the land it comes from, its creatures, its HP and the fight with it; `by`: which of those raised before drove it back in the end. */

// How strong the Opiekun is tonight by its needs, a part of its full strength: from
// `fit` with nothing in its bowls to the whole of it with all of them full.
/**
 * @param {Pick<NightGuard, 'stage' | 'needs'>} keeper
 * @param {Content} content
 * @returns {number}
 */
export function nightFit(keeper, content) {
  const { fit } = keeperRules(content).night;
  const needs = keeperNeeds(keeper.stage, content);
  const mean = needs.reduce((sum, need) => sum + keeper.needs[need.id], 0) / needs.length / 100;
  return Math.round((fit + (1 - fit) * mean) * 1000) / 1000;
}

/**
 * The Opiekun as it stands on guard tonight: the old one while the guild's young one
 * (`keeper`) is still growing, with the strength the care for the young one leaves it.
 * @param {NightGuard & { name: string }} keeper
 * @param {Content} content
 * @param {(import('./keeper.js').OldKeeper & { name: string }) | null} [old]
 * @returns {NightBeast}
 */
export const nightBeast = (keeper, content, old = null) => keeperBeast({ ...(old ?? keeper), fit: nightFit(keeper, content) }, 0, content);

// A wave's creatures: more of them the later it comes, all of one land, each wave's from
// further on, and every so many waves an elite of the land at their head.
/**
 * @param {number} number
 * @param {{ next: () => number, int: (from: number, to: number) => number, pick: (list: any[]) => any }} rng
 * @param {Content} content
 * @returns {{ area: string, foes: string[] }}
 */
function waveFoes(number, rng, content) {
  const { areas, size, leader } = keeperRules(content).night.waves;
  const area = content.areas[Math.min(content.areas.length - 1, (number - 1) * areas + rng.int(0, areas - 1))];
  const kinds = [...new Set(area.encounters.flatMap((/** @type {{ monsters: string[] }} */ one) => one.monsters))];
  const count = Math.min(size[1], size[0] + Math.floor((number - 1) / 3));
  const foes = Array.from({ length: count }, () => rng.pick(kinds));
  if (number % leader === 0 && area.elite) foes[0] = area.elite;
  return { area: area.id, foes };
}

// The night of an Opiekun ready for it (nightBeast): it strikes first and the wave strikes
// back while any of it stands, the weaker the fewer are left, until it has no strength.
// Its own move does here what it does in the Sunday's fight, by the night's numbers. Then
// those raised before it (`raised` of them) come back, each for one wave: the first for
// the one it could not drive back.
/**
 * @param {NightBeast} beast
 * @param {string} seed
 * @param {Content} content
 * @param {number} [raised]
 * @returns {{ waves: number, fights: NightWave[] }} `waves`: how many were driven back; with nobody raised the last of `fights` is the one it could not
 */
export function keeperNight(beast, seed, content, raised = 0) {
  const { night, week, kinds } = keeperRules(content);
  const { waves: rules, move } = night;
  const own = kinds.find((/** @type {{ id: string }} */ kind) => kind.id === beast.kind).move.kind;
  const rng = createRng(`${seed}:night`);
  const swing = () => rng.float(1 - week.spread, 1 + week.spread);
  /** @type {NightWave[]} */
  const fights = [];
  let left = beast.hp;
  let shield = false;
  while (left > 0 && fights.length < rules.most) {
    const number = fights.length + 1;
    const harder = 1 + rules.grows * (number - 1);
    const hp = Math.round(rules.hp * harder);
    /** @type {NightWave} */
    const wave = { ...waveFoes(number, rng, content), hp, blows: [] };
    let stands = hp;
    while (stands > 0 && left > 0) {
      const act = rng.chance(beast.chance) ? own : 'hit';
      let amount = Math.round((act === 'hit' ? beast.blow : beast.might * (act === 'shield' ? 1 : (move[act] ?? 1))) * swing());
      if (act === 'heal') {
        amount = Math.min(beast.hp - left, Math.round(beast.hp * move.heal * beast.force));
        left += amount;
      } else {
        // (What burns goes on burning: counted at once, as nobody comes between.)
        amount = Math.min(stands, amount);
        stands -= amount;
        if (act === 'shield') shield = true;
      }
      let taken = 0;
      if (stands > 0 && act !== 'stun') {
        taken = rules.blow * harder * (0.4 + (0.6 * stands) / hp) * swing();
        if (shield) taken *= move.shield / beast.force;
        shield = false;
        taken = Math.min(left, Math.round(taken));
        left -= taken;
      }
      wave.blows.push({ act, amount, stands, taken, left });
    }
    fights.push(wave);
  }
  for (let by = 0; left <= 0 && by < raised; by += 1) {
    if (by > 0) fights.push({ ...waveFoes(fights.length + 1, rng, content), hp: Math.round(rules.hp * (1 + rules.grows * fights.length)), blows: [] });
    fights[fights.length - 1].by = by;
  }
  return { waves: fights.filter((wave) => wave.by !== undefined || wave.blows.at(-1)?.stands === 0).length, fights };
}

// What a member who helped that day has for a night of `waves` waves: gold by its level and
// Punkty Czasu for each, and every so many waves a piece of a material from its own land
// and a bundle of supplies. The same seed, the same loot.
/**
 * @param {{ level: number, waves: number, seed: string }} member
 * @param {Content} content
 * @returns {{ gold: number, timePoints: number, materials: Record<string, number>, goods: import('./reward-goods.js').RewardGoods }}
 */
export function nightLoot({ level, waves, seed }, content) {
  const { goldPerLevel, timePoints, perMaterial, perBundle, tens } = keeperRules(content).night.loot;
  // Each ten of waves is worth more than the one before.
  let worth = 0;
  for (let wave = 0; wave < waves; wave += 1) worth += tens[Math.min(tens.length - 1, Math.floor(wave / 10))];
  const rng = createRng(`${seed}:loot`);
  const area = content.areas.findLast((/** @type {{ minLevel: number }} */ one) => one.minLevel <= level) ?? content.areas[0];
  /** @type {Record<string, number>} */
  const materials = {};
  for (let piece = 0; piece < Math.floor(worth / perMaterial); piece += 1) {
    const key = landMaterial(area.regionId, level, rng, content);
    if (key) materials[key] = (materials[key] ?? 0) + 1;
  }
  return { gold: Math.round(goldPerLevel * level * worth), timePoints: timePoints * waves, materials, goods: rewardGoods({ level, pieces: Math.floor(worth / perBundle), seed: `${seed}:loot` }, content) };
}

// The guilds' places in a week by their best night, and of two alike by all their waves
// together, then by whose came first. Those with no wave driven back have none.
/**
 * @param {{ guildId: number, best: number, sum: number, at: number }[]} guilds
 * @returns {{ guildId: number, best: number, sum: number, at: number, place: number }[]}
 */
export const nightPlaces = (guilds) =>
  guilds
    .filter((guild) => guild.best > 0)
    .sort((one, other) => other.best - one.best || other.sum - one.sum || one.at - other.at)
    .map((guild, index) => ({ ...guild, place: index + 1 }));
