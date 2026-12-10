// @ts-check
// The Skrzynia Sławy (the author's 1385 A; data/guilds.json, fameChest;
// src/server/guild-fame-chest.js; DECISIONS.md, "Nowa Gildia: Laboratorium,
// Skrzynia Sławy i Tablica"): every Monday each member who did something for
// its guild in the week before opens a chest whose tier the guild's Sława of
// that week decides (tiers: from `fame` on). A chest holds gold growing with
// the character's level, the tier's Punkty Systemu, its materials, each
// piece one of the materials of the ordinary creatures of the lands the
// character knows, at the tier's rarity (mythic and divine ones as
// legendary below lowLevel.below, as the trophies since 0.5.91), and from
// the fourth tier an item of the character's class: on the champion's
// item's weights (`champion`) or at least legendary (`legendary`, from those
// weights above it; lowLevel.item below lowLevel.below). The same seed, the
// same chest. Pure.

import { knownLandMaterials } from './casino.js';
import { stackKey } from './crafting.js';
import { championItemRarity } from './hunt.js';
import { randomItem } from './items.js';
import { rewardGoods } from './reward-goods.js';
import { createRng } from './rng.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ id: string, fame: number, points: number, gold: { base: number, perLevel: number }, materials: { rarity: string, count: number }[], goods?: number, item?: 'champion' | 'legendary', contents: string }} FameTier */

/**
 * @param {Content} content
 * @returns {{ tiers: FameTier[], lowLevel: { below: number, rarity: string, item: string }, parts: string[], texts: Record<string, any> }}
 */
const rules = (content) => content.guilds.fameChest;

/**
 * @param {string} id
 * @param {Content} content
 */
const rarityIndex = (id, content) => content.rarities.findIndex((/** @type {{ id: string }} */ rarity) => rarity.id === id);

// The tier a guild's Sława of a week reaches, the highest whose `fame` it
// has, or null below the first.
/**
 * @param {number} fame
 * @param {Content} content
 * @returns {FameTier | null}
 */
export const fameChestTier = (fame, content) => rules(content).tiers.filter((tier) => fame >= tier.fame).at(-1) ?? null;

// The tier after the one `fame` reaches, or null at the top.
/**
 * @param {number} fame
 * @param {Content} content
 * @returns {FameTier | null}
 */
export const fameChestNext = (fame, content) => rules(content).tiers.find((tier) => fame < tier.fame) ?? null;

// The chest's gold for a character of `level`: gold.base and gold.perLevel
// a level.
/**
 * @param {FameTier} tier
 * @param {number} level
 */
export const fameChestGold = (tier, level) => Math.round(tier.gold.base + tier.gold.perLevel * Math.max(1, level));

// The rarity a chest's material of `rarityId` comes at for a character of
// `level`: below lowLevel.below, one rarer than lowLevel.rarity comes as
// it (the mythic and the divine as legendary).
/**
 * @param {string} rarityId
 * @param {number} level
 * @param {Content} content
 */
export function fameChestRarity(rarityId, level, content) {
  const { lowLevel } = rules(content);
  return level < lowLevel.below && rarityIndex(rarityId, content) > rarityIndex(lowLevel.rarity, content) ? lowLevel.rarity : rarityId;
}

// The rarity of a chest's item, or null for a tier without one: on the
// champion's item's weights at the character's level (`champion`), or of
// those weights the rarities from the tier's on (`legendary`: at least
// legendary), and below lowLevel.below lowLevel.item.
/**
 * @param {FameTier} tier
 * @param {number} level
 * @param {import('./rng.js').Rng} rng
 * @param {Content} content
 * @returns {string | null}
 */
export function fameChestItemRarity(tier, level, rng, content) {
  if (!tier.item) return null;
  if (tier.item === 'champion') return championItemRarity(level, rng, content);
  const { lowLevel } = rules(content);
  if (level < lowLevel.below) return lowLevel.item;
  /** @type {{ fromLevel: number, rarities: Record<string, number> }[]} */
  const steps = content.balance.rewards.championItems;
  const step = steps.filter((candidate) => candidate.fromLevel <= level).at(-1) ?? steps[0];
  const from = rarityIndex(tier.item, content);
  const weights = Object.entries(step.rarities).filter(([id, weight]) => weight > 0 && rarityIndex(id, content) >= from);
  return weights.length > 0 ? rng.weighted(weights, ([, weight]) => weight)[0] : tier.item;
}

// What a tier's chest holds for a character (its level, class, class level
// and the slots it wears): its gold, its Punkty Systemu, its materials by
// stack ({ "wolf-pelt:epic": 2 }), each piece one of the materials of the
// ordinary creatures of the lands its class level opened, of a species no
// rarer than the piece (casino.js, knownLandMaterials), and its item, one
// of its class it can wear, at its level, favouring its empty slots, or
// null; and the tier's `goods` bundles of supplies at its level (since
// 0.6.93, reward-goods.js).
/**
 * @param {{ level: number, classId: string, classLevel: number, wornSlots?: string[], tier: FameTier, seed: unknown }} chest
 * @param {Content} content
 */
export function fameChest({ level, classId, classLevel, wornSlots = [], tier, seed }, content) {
  const rng = createRng(`${seed}:fame-chest`);
  const known = knownLandMaterials({ classLevel }, content);
  /** @type {Record<string, number>} */
  const materials = {};
  for (const { rarity, count } of tier.materials) {
    const at = fameChestRarity(rarity, level, content);
    const fitting = known.filter((material) => rarityIndex(material.rarity, content) <= rarityIndex(at, content));
    if (fitting.length === 0) continue;
    for (let piece = 0; piece < count; piece += 1) {
      const key = stackKey(rng.pick(fitting).id, at);
      materials[key] = (materials[key] ?? 0) + 1;
    }
  }
  const rarityId = fameChestItemRarity(tier, level, rng, content);
  const item = rarityId ? randomItem(level, rng, content, /** @type {any} */ ({ classId, maxClassLevel: classLevel, rarityId, filled: new Set(wornSlots) })) : null;
  return { gold: fameChestGold(tier, level), points: tier.points, materials, item, goods: rewardGoods({ level, pieces: tier.goods ?? 0, seed: `${seed}:fame-chest` }, content) };
}
