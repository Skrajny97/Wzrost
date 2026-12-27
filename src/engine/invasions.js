// @ts-check
// Najazdy: an invasion through the Szczelina between two dimensions (the
// author, 22.12.2026: „ktoś komuś zaburza wyprawę i musi z nim stoczyć
// walkę, ale to daje super nagrody, jeśli się wygra z Najeźdźcą”;
// data/invasions.json, src/server/invasions.js, src/client/invasions.js;
// DECISIONS.md, „Najazdy”). A character that has opened its Szczelina may
// invade another open one on an exploration. The Najeźdźca is that
// exploration's last fight, which plays by itself (the author: „jako
// ostatnią, która decyduje, czy i co dostaje jeden lub drugi”): it comes
// alone, with a penalty for its strength, against the character and those
// who went along, as the exploration left them. This module has who may
// invade whom, how strong each side is, that penalty, the chance, the fight,
// and what each result brings. Pure: the seed and the time are the
// server's.

import { simulateFight } from './combat.js';
import { combatantView } from './combatant.js';
import { companionCombatant, companionPower } from './companions.js';
import { hpGrowth } from './formulas.js';
import { cellarKeeps } from './house.js';
import { faintForfeit, placeMaterial } from './hunt.js';
import { randomItem } from './items.js';
import { fightPotions } from './potions.js';
import { gearPower } from './preview.js';
import { arenaRules, duelist, exploringHourGold, judgeShare } from './pvp-arena.js';
import { createRng } from './rng.js';
import { say } from './text.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {import('./pvp-arena.js').Fighter} Fighter A side's character as it is saved. */
/** @typedef {'target' | 'invader'} Side The explorer's side, or the Najeźdźca's. */
/** @typedef {{ companion: Record<string, any>, share: number }} CompanionMate A hired companion with the share of its HP the exploration left. */
/** @typedef {Fighter & { share: number, mana?: number | null }} EchoMate An echo of the Przymierze, as the exploration left it. */
/** @typedef {CompanionMate | EchoMate} Mate */
/** @typedef {Fighter & { share: number, mana?: number | null, potions?: Record<string, number>, healBelow?: number }} Explorer The explorer as the exploration left it. */
/** @typedef {{ power: number, level: number }} Strength A side's strength (sidePower) at its character's level. */
/** @typedef {{ gold: number, materials: Record<string, number> }} Toll What a lost defence costs. */
/** @typedef {{ honor: number, shards: number, gold: number, materials: Record<string, number>, item: Record<string, any> | null }} Prize What the winner gets. */

/**
 * @param {Content} content
 * @returns {Record<string, any>}
 */
export const invasionRules = (content) => content.invasions ?? null;

// The levels a character of `level` may invade: at most target.levelShare of
// the higher of the two levels apart, and at low levels target.levelMin
// levels. ±30% at first (the author, 22.12.2026), ±60% since 0.8.75, with a
// penalty that may be greater (penalty.most): on the first evening 85 of 100
// lists were empty (the author, 24.12.2026: „Możemy zrobić większy zakres
// dostępnych lvli a za to zwiekszyc zakres mozliwych oslabien
// proporcjonalnie też”).
/**
 * @param {number} level
 * @param {number} other
 * @param {Content} content
 * @returns {boolean}
 */
export function invasionLevels(level, other, content) {
  const { levelShare, levelMin } = invasionRules(content).target;
  return Math.abs(level - other) <= Math.max(levelMin, levelShare * Math.max(level, other));
}

// The lowest and the highest level of that band, for the server's query.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {{ from: number, to: number }}
 */
export function invasionBand(level, content) {
  const { levelShare, levelMin } = invasionRules(content).target;
  return {
    from: Math.max(1, Math.min(level - levelMin, Math.ceil(level * (1 - levelShare)))),
    to: Math.max(level + levelMin, Math.floor(level / (1 - levelShare))),
  };
}

// Whether an exploration may be invaded at `now`: long enough and not over
// yet. Its last fight comes as it ends, so nobody needs time to answer.
/**
 * @param {{ minutes: number, endsAt: number }} trip
 * @param {number} now
 * @param {Content} content
 * @returns {boolean}
 */
export function invasionTime({ minutes, endsAt }, now, content) {
  const { minutes: least, secondsLeft } = invasionRules(content).target;
  return minutes >= least && endsAt - now >= secondsLeft * 1000;
}

// How strong a character is: its Moc (gearPower), as its card shows it.
/**
 * @param {Fighter} fighter
 * @param {Content} content
 * @returns {number}
 */
export const invasionPower = ({ character, equipped }, content) => Math.max(1, gearPower(/** @type {any} */ (character), /** @type {any} */ (equipped), content));

// How many times stronger a character of `level` is than one of level `than`
// by what its Moc leaves out: the HP that grows with the level alone
// (balance.statRule.hpGrowth), the same for everyone of one level, so the
// card does not count it. By its square root, as the Moc counts HP. Until
// 27.12.2026 a Najeźdźca of a higher level brought that HP for nothing: from
// the 100th level on it won about two fights in three.
/**
 * @param {number} level
 * @param {number} than
 * @param {Content} content
 * @returns {number}
 */
export const levelStrength = (level, than, content) => Math.sqrt(hpGrowth(level, content.balance) / hpGrowth(than, content.balance));

// The strength of a side of several against one: the Moc of each, together.
// Up to 25.12.2026 two of the same Moc were worth 1.73 of one and three 2.45,
// as they fall one after another (tools/invasions-sim.mjs); in the first 373
// real fights a side of three then won 63% and one alone 27%, so they are
// worth as many as they are (DECISIONS.md, „Najazdy: tyle samo szans w
// pojedynkę i w trójkę”).
/**
 * @param {number[]} powers
 * @returns {number}
 */
export function sidePower(powers) {
  return powers.reduce((total, one) => total + one, 0);
}

// The explorer's side at the end of its exploration (`hunt`, as it was
// simulated when it set out: hunts.js, runAtStart): the character
// (`fighter`) with the hired companions (`companions`) or the echoes of its
// Przymierze (`echoes`: the others of the trip's roster) who still stand,
// each with the share of its HP left. `null` for an exploration that ends in
// a faint or a retreat, which has no last fight.
/**
 * @param {Record<string, any>} hunt
 * @param {{ fighter: Fighter, companions?: Record<string, any>[], echoes?: Record<string, any>[], potions?: Record<string, number>, healBelow?: number }} party
 * @returns {{ explorer: Explorer, mates: Mate[] } | null}
 */
export function invasionSide(hunt, { fighter, companions = [], echoes = [], potions = {}, healBelow }) {
  if (hunt.result !== 'success') return null;
  const share = (/** @type {Record<string, any> | undefined} */ one) => (one && !one.fainted && one.maxHp > 0 ? Math.max(0, Math.min(1, one.hpEnd / one.maxHp)) : 0);
  /** @type {Mate[]} */
  const mates = [
    ...companions.map((companion) => ({ companion, share: share((hunt.companions ?? []).find((/** @type {{ id: string }} */ one) => one.id === companion.id)) })),
    ...echoes.map((echo) => {
      const left = (hunt.partners ?? []).find((/** @type {{ id: unknown }} */ one) => one.id === echo.id);
      return { character: echo.character, equipped: echo.equipped, name: echo.name, share: share(left), mana: left?.manaEnd ?? null };
    }),
  ].filter((mate) => mate.share > 0);
  return {
    explorer: { ...fighter, share: share({ hpEnd: hunt.hpEnd, maxHp: hunt.maxHp }), mana: hunt.manaEnd ?? null, potions: potionsAfter(hunt, potions), healBelow },
    mates,
  };
}

// What the exploration left of the potions taken along (`potions`): those
// not drunk.
/**
 * @param {Record<string, any>} hunt
 * @param {Record<string, number>} [potions]
 * @returns {Record<string, number>}
 */
export const potionsAfter = (hunt, potions = {}) =>
  Object.fromEntries(
    Object.entries(potions)
      .map(([id, count]) => /** @type {[string, number]} */ ([id, count - (hunt.potionsUsed?.[id] ?? 0)]))
      .filter(([, count]) => count > 0),
  );

// How strong the explorer's side will be in the last fight: the Moc of each
// who will stand in it, less for the HP the exploration takes (its square
// root, as the Moc counts HP), together (sidePower), an echo's as one of the
// explorer's own level would have it (levelStrength). An exploration that
// ends in a faint or a retreat counts as one that wears its side as usual
// (target.usualShare), all of them standing, so nothing on the list or in
// the penalty tells it before its time.
/**
 * @param {Record<string, any>} hunt
 * @param {{ fighter: Fighter, companions?: Record<string, any>[], echoes?: Record<string, any>[] }} party
 * @param {Content} content
 * @returns {number}
 */
export function explorerPower(hunt, party, content) {
  const { fighter, companions = [], echoes = [] } = party;
  const worn = (/** @type {number} */ power, /** @type {number} */ share) => power * Math.sqrt(share);
  const ofCompanion = (/** @type {Record<string, any>} */ companion) => companionPower(/** @type {any} */ (companion), /** @type {any} */ (fighter.character), content);
  const ofEcho = (/** @type {Fighter} */ echo) => invasionPower(echo, content) * levelStrength(echo.character.level, fighter.character.level, content);
  const side = invasionSide(hunt, party);
  if (!side) {
    const usual = invasionRules(content).target.usualShare;
    return sidePower([invasionPower(fighter, content), ...companions.map(ofCompanion), ...echoes.map((echo) => ofEcho(/** @type {any} */ (echo)))].map((power) => worn(power, usual)));
  }
  return sidePower([
    worn(invasionPower(fighter, content), side.explorer.share),
    ...side.mates.map((mate) => worn('companion' in mate ? ofCompanion(mate.companion) : ofEcho(mate), mate.share)),
  ]);
}

// How many times stronger a Najeźdźca is than the side it goes against: by
// their strengths, and by their characters' levels, as the higher one has
// more HP than its Moc says (levelStrength) and its armour and dodge count for
// more against the lower one (strength.levels; tools/invasions-sim.mjs).
/**
 * @param {Strength} invader
 * @param {Strength} target
 * @param {Content} content
 * @returns {number}
 */
export const invasionRatio = (invader, target, content) =>
  (invader.power / Math.max(1, target.power)) * levelStrength(invader.level, target.level, content) * (invader.level / Math.max(1, target.level)) ** invasionRules(content).strength.levels;

// The Kara Najeźdźcy: the share taken off a Najeźdźca's blows and HP in the
// other dimension, in whole percent. It leaves one stronger than the side it
// meets a small edge and no more (penalty.edge), so however strong it is,
// the defence wins about two fights in five, and one no stronger loses
// nothing. The author's exception from „żadnego skalowania” (22.12.2026).
/**
 * @param {number} ratio invasionRatio
 * @param {Content} content
 * @returns {number} A share: 0.18 for −18%.
 */
export function invaderPenalty(ratio, content) {
  const { edge } = invasionRules(content).penalty;
  return ratio <= edge ? 0 : Math.round(100 * (1 - edge / ratio)) / 100;
}

// Whether a side is within the reach of a Najeźdźca (`ratio`): 'strong' for
// one it has no chance with (strength.least), so nobody comes to lose on
// purpose, 'weak' for one its penalty would have to be too big for
// (penalty.most), null for one it may invade.
/**
 * @param {number} ratio
 * @param {Content} content
 * @returns {'strong' | 'weak' | null}
 */
export function invasionReach(ratio, content) {
  const { strength, penalty } = invasionRules(content);
  if (ratio < strength.least) return 'strong';
  return invaderPenalty(ratio, content) > penalty.most ? 'weak' : null;
}

// The Najeźdźca's chance to win: the strengths' ratio after its penalty
// against the one an even fight has (strength.even), as steep as the trial
// fights showed (strength.steep). No fight is fought for it.
/**
 * @param {number} ratio
 * @param {Content} content
 * @returns {number}
 */
export function invasionChance(ratio, content) {
  const { even, steep } = invasionRules(content).strength;
  return 1 - 1 / (1 + (foughtRatio(ratio, content) / even) ** steep);
}

/**
 * @param {number} ratio
 * @param {Content} content
 */
const foughtRatio = (ratio, content) => Math.min(ratio, invasionRules(content).penalty.edge);

// That chance as the threat a list of targets shows, in the words of the
// explorations (threat.js): 'low', 'moderate', 'high' or 'very-high'.
/**
 * @param {number} chance
 * @param {Content} content
 * @returns {string}
 */
export function invasionThreat(chance, content) {
  const { low, moderate, high } = invasionRules(content).threat;
  return chance >= low ? 'low' : chance >= moderate ? 'moderate' : chance >= high ? 'high' : 'very-high';
}

// The last fight of an invaded exploration: the Najeźdźca as it was when it
// attacked, at full HP with its penalty, alone, against the side as the
// exploration left it (invasionSide): the character with the potions left,
// and those who went with it. The rules are the Arena's for teams
// (team-arena.js), everyone with the HP of its card, so nothing of the place
// or its week. When the moves run out, the
// judge looks at the HP bars; a draw is a defence, as the Najeźdźca has not
// beaten its rival. `fight` is for the playback (src/client/arena.js), the
// explorer's side at the bottom; `record: false` skips the log.
/**
 * @param {{ explorer: Explorer, mates?: Mate[], invader: Fighter, penalty: number, seed: unknown }} last
 * @param {Content} content
 * @param {{ record?: boolean }} [options]
 */
export function invasionFight({ explorer, mates = [], invader, penalty, seed }, content, { record = true } = {}) {
  const { duel, texts } = arenaRules(content);
  const left = (/** @type {Record<string, any>} */ unit, /** @type {{ share: number, mana?: number | null }} */ state) => ({
    ...unit,
    hp: Math.max(1, Math.round(unit.maxHp * state.share)),
    ...(state.mana !== null && state.mana !== undefined && { mana: Math.min(unit.maxMana ?? 0, state.mana) }),
  });
  const kit = fightPotions(explorer.potions ?? {}, explorer.healBelow ?? content.potionUse?.healBelow, content);
  /** @type {Record<string, any>} */
  const first = { ...left(duelist(explorer, 'a0', 'ally', content), explorer), ...(Object.keys(kit).length > 0 && { potions: kit }) };
  /** @type {Record<string, any>[]} */
  const allies = [
    first,
    ...mates.map((mate, index) => {
      const id = `a${index + 1}`;
      if (!('companion' in mate)) return left(duelist(mate, id, 'ally', content), mate);
      const unit = companionCombatant(/** @type {any} */ (mate.companion), { id, level: explorer.character.level, classLevel: explorer.character.classLevel }, content);
      return { ...left(unit, mate), side: 'ally' };
    }),
  ];
  const whole = duelist(invader, 'e0', 'enemy', content);
  const maxHp = Math.max(1, Math.round(whole.maxHp * (1 - penalty)));
  /** @type {Record<string, any>} */
  const foe = penalty > 0 ? { ...whole, maxHp, hp: maxHp, damageScale: whole.damageScale * (1 - penalty) } : whole;
  // combat.js is not checked yet.
  const fight = simulateFight(/** @type {any} */ ({ allies, enemies: [foe], rng: createRng(`invasion:${seed}`), content, record, even: true }));
  const shares = { target: judgeShare(fight, allies), invader: judgeShare(fight, [foe]) };
  const limit = fight.won === null;
  const won = limit ? shares.target >= shares.invader - duel.drawMargin : fight.won === true;
  /** @type {Record<string, any>[]} */
  const events = [...fight.events];
  if (limit && record) {
    const [ahead, mine, theirs] = won ? [first, shares.target, shares.invader] : [foe, shares.invader, shares.target];
    const percent = (/** @type {number} */ share) => Math.max(0, Math.round(share * 100));
    events.push({ t: (events.at(-1)?.t ?? 0) + 1, kind: 'limit', text: say(texts, 'limitWin', 0, { moves: fight.actions, name: ahead.name, mine: percent(mine), theirs: percent(theirs) }) });
  }
  return {
    winner: /** @type {Side} */ (won ? 'target' : 'invader'),
    moves: fight.actions,
    limit,
    hpBefore: first.hp,
    hpAfter: Math.max(0, /** @type {{ hp: number }} */ (fight.units.find((/** @type {{ id: string }} */ unit) => unit.id === 'a0')).hp),
    maxHp: first.maxHp,
    fight: record ? { allies: allies.map((unit) => combatantView(unit, foe, content)), enemies: [combatantView(foe, first, content)], events, won } : null,
  };
}

// How much a win is worth against one as strong as this: 1 when the fight
// was even, more against a stronger one and less against a weaker one
// (prize.least to prize.most), so an easy win brings little and nobody gains
// by picking on the weak.
/**
 * @param {number} ratio
 * @param {Side} winner
 * @param {Content} content
 * @returns {number}
 */
export function invasionWorth(ratio, winner, content) {
  const { strength, prize } = invasionRules(content);
  const edge = foughtRatio(ratio, content) / strength.even;
  return Math.max(prize.least, Math.min(prize.most, winner === 'target' ? edge * edge : 1 / (edge * edge)));
}

// The share of what a Najeźdźca wins that its Kara leaves it: as much less as
// it is off its HP and blows, so the whole from an equal or a stronger one
// and next to nothing from one far weaker (a player's idea, the author on
// 25.12.2026: „całkiem mądry pomysł”: „% zdobytych łupów zależy od siły
// przeciwnika. Im słabszy tym mniej”).
/**
 * @param {number} ratio
 * @param {Content} content
 * @returns {number}
 */
export const invaderLoot = (ratio, content) => 1 - invaderPenalty(ratio, content);

// The share of the explorer's gold and materials it takes with it: the toll
// (10%) times that, and less by the cellar of the explorer's Chata (`cellar`,
// its level; house.js): with one of the 3rd level 9.4% where it was 10%.
/**
 * @param {number} ratio
 * @param {Content} content
 * @param {number} [cellar]
 * @returns {number}
 */
export const tollShare = (ratio, content, cellar = 0) => Math.round(invasionRules(content).toll * invaderLoot(ratio, content) * (1 - cellarKeeps(cellar, content)) * 10000) / 10000;

// The Honor and the Odłamki Szczeliny a win of that worth brings, a
// Najeźdźca's less by its Kara (invaderLoot).
/**
 * @param {number} ratio
 * @param {Side} winner
 * @param {Content} content
 * @returns {{ honor: number, shards: number }}
 */
export function invasionHonor(ratio, winner, content) {
  const { prize } = invasionRules(content);
  const worth = invasionWorth(ratio, winner, content) * (winner === 'invader' ? invaderLoot(ratio, content) : 1);
  return { honor: Math.max(1, Math.round(prize.honor * worth)), shards: Math.max(1, Math.round(prize.shards[winner] * worth)) };
}

// What a won defence brings beside them, the Skrzynia Szczeliny: the gold of
// chest.hours hours of exploring at the character's level, by the win's
// worth; chest.pieces pieces of the materials of the explored place's
// creatures, none rarer than chest.rarest; and, by the same worth, a chance
// of an item of the character's class of the rarity chest.item (the author:
// no mythic, no divine). The same seed, the same chest.
/**
 * @param {{ ratio: number, level: number, classId: string, classLevel: number, wornSlots?: string[], areaId: string, seed: unknown }} won
 * @param {Content} content
 * @returns {{ gold: number, materials: Record<string, number>, item: Record<string, any> | null }}
 */
export function invasionChest({ ratio, level, classId, classLevel, wornSlots = [], areaId, seed }, content) {
  const { chest } = invasionRules(content);
  const worth = invasionWorth(ratio, 'target', content);
  const rng = createRng(`${seed}:invasion-chest`);
  const area = content.areasById[areaId];
  const top = content.rarities.findIndex((/** @type {{ id: string }} */ rarity) => rarity.id === chest.rarest);
  /** @type {Record<string, number>} */
  const materials = {};
  for (let piece = 0; piece < chest.pieces && area; piece += 1) {
    const key = placeMaterial(area, level, rng, content);
    if (!key) break;
    const [material, rarity] = key.split(':');
    const kept = content.rarities[Math.min(top, content.rarities.findIndex((/** @type {{ id: string }} */ one) => one.id === rarity))].id;
    materials[`${material}:${kept}`] = (materials[`${material}:${kept}`] ?? 0) + 1;
  }
  const item = rng.chance(Math.min(1, chest.itemChance * worth)) ? randomItem(level, rng, content, /** @type {any} */ ({ classId, maxClassLevel: classLevel, rarityId: chest.item, filled: new Set(wornSlots) })) : null;
  return { gold: Math.round(chest.hours * worth * exploringHourGold(level, content)), materials, item };
}

// What a lost defence costs, and the Najeźdźca gets: tollShare of the
// exploration's gold, rounded down, and of its creatures' materials all
// together, to the nearest whole piece, the commonest pieces first, so the
// rare ones stay with who found them (an hour's exploration leaves two
// pieces at most, eight hours' about ten). From the exploration as it was
// simulated when it set out (hunts.js, keptRun), before any event at its
// end; nothing from one that ends in a faint, which brings nothing itself,
// nor where none is kept.
/**
 * @param {Record<string, any> | null} hunt
 * @param {number} ratio
 * @param {Content} content
 * @param {number} [cellar] The level of the explorer's cellar (tollShare).
 * @returns {Toll}
 */
export function invasionToll(hunt, ratio, content, cellar = 0) {
  const share = tollShare(ratio, content, cellar);
  const brought = hunt ? faintForfeit(hunt) : null;
  const rank = (/** @type {string} */ key) => content.rarities.findIndex((/** @type {{ id: string }} */ rarity) => rarity.id === key.split(':')[1]);
  /** @type {[string, number][]} */
  const found = Object.entries(brought?.materials ?? {});
  let left = Math.round(found.reduce((sum, [, count]) => sum + count, 0) * share);
  /** @type {Record<string, number>} */
  const materials = {};
  for (const [key, count] of [...found].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]))) {
    const taken = Math.min(left, count);
    if (taken > 0) materials[key] = taken;
    left -= taken;
  }
  return { gold: Math.floor(Math.max(0, brought?.gold ?? 0) * share), materials };
}

// The exploration less the toll its lost defence cost, as its report counts
// it: never below none.
/**
 * @template {Record<string, any>} T
 * @param {T} hunt
 * @param {Toll} toll
 * @returns {T}
 */
export function withToll(hunt, toll) {
  const materials = { ...(hunt.materials ?? {}) };
  for (const [key, count] of Object.entries(toll.materials)) {
    const left = (materials[key] ?? 0) - count;
    if (left > 0) materials[key] = left;
    else delete materials[key];
  }
  return { ...hunt, gold: hunt.gold > 0 ? Math.max(0, hunt.gold - toll.gold) : hunt.gold, materials };
}

// The invasions left today of a character that made `made` of them this
// Polish day, a rewanż and one that ended without a fight not counted.
/**
 * @param {number} made
 * @param {Content} content
 * @returns {number}
 */
export const invasionsLeft = (made, content) => Math.max(0, invasionRules(content).limits.made - made);

// The rank a character's Honor gives it: the last of honor.ranks whose Honor
// it has, the next one, or null at the top, and how far it is to it.
/**
 * @param {number} honor
 * @param {Content} content
 * @returns {{ rank: Record<string, any>, next: Record<string, any> | null, share: number }}
 */
export function honorRank(honor, content) {
  /** @type {Record<string, any>[]} */
  const ranks = invasionRules(content).ranks;
  const at = Math.max(0, ranks.findLastIndex((rank) => honor >= rank.honor));
  const next = ranks[at + 1] ?? null;
  return { rank: ranks[at], next, share: next ? (honor - ranks[at].honor) / (next.honor - ranks[at].honor) : 1 };
}
