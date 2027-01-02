// @ts-check
// The Bestia Gildii (data/guilds.json, beast; src/server/guild-beast.js;
// DECISIONS.md, "Bestia Gildii"; the author: "344 A"): a weekly hunt of a
// whole guild on one huge beast, with nobody having to play at the same
// time. The beast is the champion of one of the regions, drawn from the
// guild's and the week's seed, at the average level of the members when it
// comes, and its HP grows with their number, so a small guild has a weaker
// beast: memberAttacks typical attacks for each member (damage, measured
// with the typical characters of tools/simulate.mjs). An attack is one
// fight, as an entry of the Wieże: the character alone, at full HP, with no
// potions, its Sala trofeów's bonus against the beast and the beast's
// region's trait counting. What the beast loses stays on its HP bar for
// the whole guild. Whoever hits it in a week gets a chest: with the beast
// fallen an item of the character's class and the beast's materials, and
// with the beast alive at the week's end only materials, more the more of
// the bar the guild knocked off (chests). Its HP grows by the classes of the
// day and the podcięcia (strikeHpGrowth, guild-strike.js), and an attack may
// hit harder or softer by them and the guild's rally (`power`). Pure: the
// seeds are the server's.

import { goldInChest } from './chest-gold.js';
import { simulateFight } from './combat.js';
import { combatantView, playerCombatant, strengthAt } from './combatant.js';
import { addCounts, materialDrops, stackKey, trophiesAt } from './crafting.js';
import { strikeHpGrowth } from './guild-strike.js';
import { championItemRarity, encounterCombatants, landMaterial } from './hunt.js';
import { randomItem } from './items.js';
import { rewardGoods } from './reward-goods.js';
import { createRng } from './rng.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ id: string, champion?: string }} Lair */
/** @typedef {{ monsterId: string, areaId: string, level: number, hp: number, maxHp: number }} Beast */
/** @typedef {{ share: number, bosses?: number, item?: boolean, materials: number, ordinary?: number, goods?: number, gold?: import('./chest-gold.js').ChestGold }} ChestTier A chest of data/guilds.json `beast.chests`. */

/**
 * @param {Content} content
 * @returns {{ damage: [number, number][], memberAttacks: number, chests: ChestTier[], strengthByLevel: number[][] }}
 */
const rules = (content) => content.guilds.beast;

// The inner regions with a champion: where the beast comes from.
/**
 * @param {Content} content
 * @returns {Lair[]}
 */
export const beastLairs = (content) => content.areas.filter((/** @type {Lair} */ area) => area.champion);

// The damage a typical character of `level` deals to the beast in one
// attack, from the measured levels: between two of them on the line
// between, below the first as at the first, above the last in proportion
// to the level.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export function beastAttackDamage(level, content) {
  const points = rules(content).damage;
  const [firstLevel, firstDamage] = points[0];
  if (level <= firstLevel) return firstDamage;
  const [lastLevel, lastDamage] = points[points.length - 1];
  if (level >= lastLevel) return (lastDamage * level) / lastLevel;
  const next = points.findIndex(([at]) => at >= level);
  const [fromLevel, fromDamage] = points[next - 1];
  const [toLevel, toDamage] = points[next];
  return fromDamage + ((toDamage - fromDamage) * (level - fromLevel)) / (toLevel - fromLevel);
}

// The beast of a guild for a week (`seed`, the server's "<guild>:<week>"):
// a champion of one of the regions, at the rounded average of the members'
// character levels (`levels`, at least 1), with memberAttacks typical
// attacks of HP for each member, times strikeHpGrowth (1197, 1203).
/**
 * @param {{ seed: unknown, levels: number[] }} guild
 * @param {Content} content
 */
export function guildBeast({ seed, levels }, content) {
  const area = createRng(seed).pick(beastLairs(content));
  const members = Math.max(1, levels.length);
  const average = levels.length > 0 ? levels.reduce((sum, level) => sum + level, 0) / levels.length : 1;
  const level = Math.max(1, Math.round(average));
  const maxHp = Math.max(1, Math.round(members * rules(content).memberAttacks * beastAttackDamage(level, content) * strikeHpGrowth(content)));
  return { monsterId: /** @type {string} */ (area.champion), areaId: area.id, level, members, maxHp };
}

// The HP a member who joins the guild after its beast came adds to it: its
// share of the week left (`share`, joinShare in guild-trials.js) of a
// member's typical attacks at the beast's level, as the Próby's thresholds
// and the Wyprawa's stages grow for one (the code review, 0.2.72: a beast
// made for two stayed a two-member beast for all who joined after it),
// grown as the beast's own (strikeHpGrowth).
/**
 * @param {number} level
 * @param {number} share
 * @param {Content} content
 * @returns {number}
 */
export const beastJoinHp = (level, share, content) => Math.max(0, Math.round(share * rules(content).memberAttacks * beastAttackDamage(level, content) * strikeHpGrowth(content)));

// What a creature does with a share of its own HP, as a share of the bar
// of `maxHp` it fights with: its spring's heal each move (`regen`, Serce
// Pnia) and its one rise (`rises`, Kościej, Pycha) take as much HP as the
// champion's at its level, not that share of the whole guild's bar (the
// author's screenshot, 30.11.2026: Serce Pnia healed 3% of the bar each
// move, more than a whole attack takes, so every hit counted 0 HP; Kościej
// rose with half the bar from the last blow, so it never fell). It neither
// rises with more than the bar had as the attack began (`hp`) nor heals
// higher (`healTo`): what it had above that took a part of the blows, and all
// of a weak character's, whose guild then never saw it fall (24.12.2026). So
// an attack on a bar half gone takes as much as one on a full bar, by which
// the bars are measured (gateMeasure).
/**
 * @param {{ maxHp: number, regen?: number, rises?: number }} unit
 * @param {{ hp: number, maxHp: number }} bar
 */
export const ownShares = (unit, { hp, maxHp }) => ({
  healTo: hp,
  ...(unit.regen && { regen: (unit.regen * unit.maxHp) / maxHp }),
  ...(unit.rises && { rises: Math.min(unit.rises * unit.maxHp, hp) / maxHp }),
});

// One attack on the beast (`beast`: its monster, region, level, HP left and
// most HP): the character alone at full HP with no potions, the Sala
// trofeów's bonuses (`trophies`, by creature) and the region's trait
// counting, against the beast with the HP it has left. The fight ends when
// a side is down or after the most actions a fight has (combat.js). The
// damage is the HP the beast lost, never more than it had (a draining blow
// heals it during the fight). No XP, gold or loot. Returns the damage, the
// HP left, whether the beast fell, the fight's lines and its playback.
// `power` (strikePower in guild-strike.js: the class of the day, the
// rally, a Cios strengthened by a podcięcie or a podcięcie's half) makes
// every blow of the character, its effects and its summons that many times
// as strong (its damage scale), so the playback shows the blows as they
// were. `boss`: whether it is a boss, no elite to whoever strikes elites
// harder (combat.js, bigGame), as the Bestia Gildii; a guardian of the
// Podbój, fought this way too, is none.
/**
 * @param {{ character: Record<string, any>, equipped: Record<string, any>[], name: string, beast: Beast, seed: unknown, trophies?: Record<string, any>, power?: number, boss?: boolean }} attack
 * @param {Content} content
 */
export function guildBeastFight({ character, equipped, name, beast, seed, trophies = {}, power = 1, boss = true }, content) {
  const area = content.areasById[beast.areaId];
  const player = playerCombatant(/** @type {any} */ ({ character, equipped, name, area }), content);
  const strong = power === 1 ? player : { ...player, damageScale: player.damageScale * power };
  const ally = Object.keys(trophies).length > 0 ? { ...strong, trophies } : strong;
  const [unit] = encounterCombatants({ elite: false, champion: true, members: [{ monsterId: beast.monsterId, level: beast.level }] }, content, { strength: strengthAt(beast.level, rules(content).strengthByLevel), outside: true });
  const foe = { ...unit, maxHp: beast.maxHp, hp: beast.hp, ...ownShares(unit, beast), ...(boss && { boss }) };
  const fight = simulateFight({ allies: [ally], enemies: [foe], rng: createRng(`${seed}:beast`), content, record: true, trait: area.trait, maxActions: content.balance.combat.attackMoves });
  const left = /** @type {{ hp: number }} */ (fight.units.find((/** @type {{ id: string }} */ one) => one.id === foe.id)).hp;
  const damage = Math.min(beast.hp, Math.max(0, beast.hp - left));
  return {
    damage,
    hp: beast.hp - damage,
    fallen: beast.hp - damage <= 0,
    // Whether the character stood to the end: true when the beast fell,
    // false when the character did, null when the attack's time was up.
    won: fight.won,
    actions: fight.actions,
    log: fight.events.map((event) => event.text),
    // The fight to play back in the arena, as a report's (the author: "Po
    // Atakuj w Bestii Gildii niech pokaże się ta walka symulacja").
    replay: {
      won: fight.won,
      ...(fight.won === null && { over: true }),
      allies: [combatantView(ally, beast.level, content)],
      enemies: [combatantView(foe, ally, content)],
      events: fight.events,
    },
  };
}

// The chest of a week by how the beast ended it: the first of the chests
// whose share of the bar the guild knocked off (1 only for a fallen beast),
// or null under the smallest one.
/**
 * @param {{ hp: number, maxHp: number }} beast
 * @param {Content} content
 * @returns {ChestTier | null}
 */
export function beastChestTier({ hp, maxHp }, content) {
  const knocked = hp <= 0 ? 1 : (maxHp - hp) / maxHp;
  return rules(content).chests.find((chest) => knocked >= chest.share) ?? null;
}

// The chest of a week in the Leże Bestii, where the bosses of the days stand
// in for the beast's bar (GUILD_DEN; `bosses` of a tier): the first of the
// chests for which enough of them fell, or null for too few.
/**
 * @param {number} beaten
 * @param {Content} content
 * @returns {ChestTier | null}
 */
export const denChestTier = (beaten, content) => rules(content).chests.find((/** @type {ChestTier} */ chest) => beaten >= /** @type {number} */ (chest.bosses)) ?? null;

// What a chest (`tier`, beastChestTier) holds for a character (its level,
// class and class level, and the slots it wears): with an item, one of its
// class it can wear, at its level, of a champion's rarity, favouring its
// empty slots, its affixes named by the creatures of the beast's region;
// `tier.materials` draws of the beast's material, each as a beaten champion
// leaves it (crafting.js), at the beast's level, at least one piece (from
// trophiesFrom on, before it as many ordinary pieces); and
// `tier.ordinary` pieces of the materials of its land's ordinary
// creatures, as their fights leave them (landMaterial in hunt.js; since
// 1.12.2026, when the beast's own draws went down: the author, „Za dużo też
// zewsząd leci mitycznych, boskich a nawet legendarnych materiałów”); and
// `tier.goods` bundles of supplies at the character's level (since 0.6.93,
// reward-goods.js); and since 2.01.2027 `tier.gold` (goldInChest; the author:
// „Złoto w Leżu Bestii […] bardzo malo leci”). The same seed, the same chest.
/**
 * @param {{ level: number, classId: string, classLevel: number, wornSlots?: string[], beast: Beast, tier: ChestTier, seed: unknown }} chest
 * @param {Content} content
 * @returns {{ gold: number, item: Record<string, any> | null, materials: Record<string, number>, goods: import('./reward-goods.js').RewardGoods }}
 */
export function beastChest({ level, classId, classLevel, wornSlots = [], beast, tier, seed }, content) {
  const rng = createRng(`${seed}:chest`);
  const area = content.areasById[beast.areaId];
  const item = tier.item
    ? randomItem(level, rng, content, /** @type {any} */ ({ classId, maxClassLevel: classLevel, rarityId: championItemRarity(level, rng, content), filled: new Set(wornSlots), area }))
    : null;
  /** @type {Record<string, number>} */
  let materials = {};
  // The beast's trophies from trophiesFrom on, before it as many
  // ordinary pieces.
  const trophies = trophiesAt(beast.level, content) ? tier.materials : 0;
  for (let draw = 0; draw < trophies; draw++) materials = addCounts(materials, materialDrops(beast.monsterId, beast.level, 1, rng, content));
  const material = content.materialsByMonster[beast.monsterId];
  if (material && trophies > 0 && Object.keys(materials).length === 0) materials = { [stackKey(material.id, material.rarity)]: 1 };
  for (let piece = 0; piece < (tier.ordinary ?? 0) + tier.materials - trophies; piece++) {
    const key = landMaterial(area.regionId, beast.level, rng, content);
    if (key) materials = addCounts(materials, { [key]: 1 });
  }
  return { gold: tier.gold ? goldInChest(tier.gold, level, content) : 0, item, materials, goods: rewardGoods({ level, pieces: tier.goods ?? 0, seed: `${seed}:chest` }, content) };
}
