// @ts-check
// An exploration (called a hunt in the code): fights and finds spread over the
// chosen time in one inner region (an area). Fights grow with time
// (1 minute: 1 fight, half an hour: 4, an hour: 6, 4 hours: 10), but each
// stands for its share of the time, so XP, gold and materials follow the
// time spent; a longer exploration pays a little more XP and gold
// (lengthBonusByMinutes) and rests a little longer after each fight
// (restBonusByMinutes). Beaten creatures leave
// materials, never items: items come in treasure chests, found on the way,
// left by a beaten elite, and, for a character without a weapon, right after
// its first won fight. Longer explorations meet demanding encounters more
// often, with more materials, and have more finds, some of them empty. Monsters have the levels of the place, not of the character,
// and XP from monsters far below the character's level drops as the character
// levels up during the exploration. HP carries over between fights and
// recovers only partly. A lost fight ends the exploration with fainting (or,
// against the local elite or the champion in a safe region, with a lucky
// escape), a draw does not. The champion, the strongest creature of a region, waits in one
// inner region: it almost always leaves its material, the rarest of the
// region, and sometimes a chest with an epic or rarer item. A character sent
// out to avoid them (avoidRare) meets neither the elite nor the champion, one
// seeking them (seekRare) meets both more often, and one tracking the
// creatures of its quests (tracked) meets those more often. In a place too
// easy for it, the elite and the champion it has not met yet come far more
// often, until it meets them (rareCatchUp).

import { challengeAt, challengeMode, challengeStrength, classLevelFactor, combatantView, monsterCombatant, playerCombatant } from './combatant.js';
import { simulateFight } from './combat.js';
import { areaLand, cardBonusLine, cardDrop, cardDropText, cardFrom, cardsDrop, lowerLandCards, PACK, packDropText } from './cards.js';
import { mealEffects, mealLine } from './cooking.js';
import { addCounts, materialDrops, materialPiece, materialView, materialsText, raisedOdds, rarerChances, rarityUpChances } from './crafting.js';
import { canUse, itemName, itemRank, itemView, levelFits, randomItem, wearerLevel } from './items.js';
import { TIMED_KINDS, bladeOil, fightPotions, windowBonus } from './potions.js';
import {
  classXpToNext,
  faintPenalty,
  gainXp,
  lateRewards,
  lowLevelMultiplier,
  monsterXp,
  xpToNext,
} from './progression.js';
import { countEvents, createRng } from './rng.js';
import { decimalText, nameInText, say, word } from './text.js';
import { classUnlockMessages, unlockMessages } from './unlocks.js';
import { classNameOf } from './evolutions.js';
import { evolutionBlock, skillPoints } from './skills.js';
import { companionCombatant, gendered, trackerMaterials } from './companions.js';
import { wantedEncounter, wantedLootRarity, wantedName, wantedOf } from './wanted.js';
import { omenLines, raisedOutcome, weekChance, weekFactor, weekFighter, weekLine } from './weeks.js';
import { keeperLine, laboratoryLine } from './guild-laboratory.js';
import { bannerLine } from './guild-lands.js';
import { partyTripXpShare } from './parties.js';
import { gearKey } from './gear.js';
import { blesses } from './blessings.js';
import { sideStats } from './side-stats.js';
import { computeStats, pointSources } from './stats.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {Record<string, any>} Character A character, as the engine takes it. */
/** @typedef {Record<string, any>} Item An item as the bag and the gear keep it. */
/** @typedef {Record<string, any>} Area An inner region (content.areas). */
/** @typedef {Record<string, any>} Encounter An encounter of a region: its creatures and how often it comes. */
/** @typedef {Record<string, any>} Hunt An exploration as simulateHunt gives it and the activity keeps it. */
/** @typedef {Record<string, any>} Pace How an exploration of its length goes (explorationPace). */
/** @typedef {import('./rng.js').Rng} Rng */

// Value of [minutes, value] pairs at `minutes`, rising with the logarithm of
// the time between pairs.
/**
 * @param {number[][]} pairs
 * @param {number} minutes
 */
function byMinutes(pairs, minutes) {
  if (minutes <= pairs[0][0]) return pairs[0][1];
  for (let i = 1; i < pairs.length; i++) {
    const [m0, v0] = pairs[i - 1];
    const [m1, v1] = pairs[i];
    if (minutes <= m1) return v0 + ((v1 - v0) * Math.log(minutes / m0)) / Math.log(m1 / m0);
  }
  return /** @type {number[]} */ (pairs.at(-1))[1];
}

// How an exploration of this length goes: the number of fights (the pair
// with the most minutes not above its time), the time each fight stands for
// against the reference, and the odds of a demanding encounter, the elite
// and, where it lives, the champion.
// `level`: the character's (the trip's leader's), whose challenge rests
// less after each won fight of a longer exploration (628 B).
/**
 * @param {number} minutes
 * @param {Content} content
 * @param {number} [level]
 */
export function explorationPace(minutes, content, level = 0) {
  const tuning = content.balance.hunt;
  const fights = tuning.fightsByMinutes.filter((/** @type {number[]} */ [from]) => from <= minutes).at(-1)?.[1] ?? 1;
  const timeFactor = minutes / fights / tuning.minutesPerFightReference;
  // A longer exploration pays off more (the author: "powinny mimo wszystko
  // długie w pewnym stopniu"): from half an hour on, the elite and the
  // champion come more often in an hour (the author: "szansa na spotkanie
  // elity ... powinna w dłuższej"), and so do the finds.
  const rare = byMinutes(tuning.rareLengthFactorByMinutes, minutes);
  return {
    fights,
    timeFactor,
    toughChance: byMinutes(tuning.toughChanceByMinutes, minutes),
    // The elite and the champion come by the hour, so each fight of a long
    // exploration meets them more often, and more often still for its length.
    eliteChance: Math.min(1, tuning.eliteChancePerFight * timeFactor * rare),
    championChance: Math.min(1, tuning.championChancePerFight * timeFactor * rare),
    finds: (minutes / tuning.findIntervalMinutes) * byMinutes(tuning.findLengthFactorByMinutes, minutes),
    // The author (166): "nie może być więcej walk w krótkiej wyprawie niż w
    // długiej", with a light bonus for the length.
    lengthBonus: byMinutes(tuning.lengthBonusByMinutes, minutes),
    restBonus: byMinutes((challengeAt(level, content) ?? tuning).restBonusByMinutes, minutes),
  };
}

// How many times the chests among the finds come for a character of `level`
// (rewards.youngChests; the author, 14.11.2026: „Na wyprawach do 15.
// poziomu postaci (odblokowanie Rzemieślnictwa) trzeba zwiększyć drop
// itemów. Znacznie zwiększyć” and „od 15 do 25 poziomu też niech bedzie
// zwiekszony drop ale w tych zakresach niech sie wypłaszcza osiagajac na 25
// poziomie aktualny stan”): `factor` up to `fullTo`, falling in a straight
// line to 1 at `until`, 1 from there on. A server whose levels take longer
// ends them sooner (youngChests in data/pace.json), so that by the twentieth
// level a character has found as many items as before.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export function youngChestFactor(level, content) {
  const young = content.balance.rewards.youngChests;
  if (!young || level >= young.until) return 1;
  if (level <= young.fullTo) return young.factor;
  return 1 + ((young.factor - 1) * (young.until - level)) / (young.until - young.fullTo);
}

// The finds' outcomes with `late` of the chests' chance (lateRewards); the
// rest of it goes to finding nothing.
/**
 * @param {[string, number][]} outcomes
 * @param {number} late
 * @returns {[string, number][]}
 */
function lateChests(outcomes, late) {
  if (late === 1) return outcomes;
  const chest = outcomes.find(([kind]) => kind === 'chest')?.[1] ?? 0;
  return outcomes.map(([kind, weight]) => [kind, kind === 'chest' ? weight * late : kind === 'nothing' ? weight + chest * (1 - late) : weight]);
}

// What `minutes` of an exploration in `area` at `level` bring on average,
// as an exploration pays them: the gold of the fights and of the finds, the
// camp's resources gathered and found (all kinds together), the materials
// the creatures leave, and the parts the finds' chests give when taken
// apart (salvageYield). The Portale pay a part of it (portals.js) and the
// Wieże their gold (towers.js). `classLevel`: the class level of the
// character it pays, from the late class levels on a part of it
// (lateRewards); 0 pays it whole. Without the explorations' own more gold
// of the higher levels (rewards.huntGold), which only they pay.
/**
 * @param {Area} area
 * @param {number} level
 * @param {number} minutes
 * @param {Content} content
 * @param {number} [classLevel]
 */
export function expectedExploration(area, level, minutes, content, classLevel = 0) {
  const { rewards, hunt, crafting } = content.balance;
  const pace = explorationPace(minutes, content);
  const open = encountersFor(area, level);
  const encounters = open.length > 0 ? open : area.encounters;
  const weights = encounters.reduce((/** @type {number} */ sum, /** @type {Encounter} */ encounter) => sum + (encounter.weight ?? 1), 0);
  let gold = 0;
  let materials = 0;
  for (const encounter of encounters) {
    const share = (encounter.weight ?? 1) / weights;
    const groupFactor = hunt.groupFactors[encounter.monsters.length - 1];
    for (const id of encounter.monsters) {
      gold += share * content.monstersById[id].reward.gold * groupFactor;
      const material = content.materialsByMonster[id];
      if (material) materials += share * content.raritiesById[material.rarity].materialChance * groupFactor;
    }
  }
  const fights = pace.fights * pace.timeFactor;
  const outcomes = rewards.findOutcomes;
  const all = Object.values(outcomes).reduce((sum, weight) => sum + weight, 0);
  const finds = (/** @type {string} */ kind) => (pace.finds * (outcomes[kind] ?? 0)) / all;
  // From the late class levels on, a part of it (lateRewards).
  const late = lateRewards(classLevel, content);
  return {
    gold: (rewards.goldPerLevel * level * gold * fights * (1 + pace.lengthBonus) + finds('gold') * rewards.findGoldPerLevel * level) * late,
    resources: (finds('resource') * rewards.findResourcePerLevel * level + (rewards.gatherPerLevelHour * level * minutes) / 60) * late,
    materials: materials * fights * late,
    parts: finds('chest') * (crafting.salvageBase + Math.floor(level / crafting.salvageLevelStep)) * late,
  };
}

// The XP one fight of an exploration in `area` at `level` brings on
// average, as its encounters come (their share and the group's factor),
// each creature as a regular one (no elite's or champion's multiplier),
// before the character's own shares (the low level, the party, the hour).
// The Wieże pay it for a win (towerXp in towers.js).
/**
 * @param {Area} area
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export function expectedFightXp(area, level, content) {
  const open = encountersFor(area, level);
  /** @type {Encounter[]} */
  const encounters = open.length > 0 ? open : area.encounters;
  const weights = encounters.reduce((sum, encounter) => sum + (encounter.weight ?? 1), 0);
  let xp = 0;
  for (const encounter of encounters) {
    const share = ((encounter.weight ?? 1) / weights) * content.balance.hunt.groupFactors[encounter.monsters.length - 1];
    for (const id of encounter.monsters) xp += share * monsterXp({ ...content.monstersById[id], elite: false, champion: false }, level, content);
  }
  return xp;
}

// The ordinary creatures of a place whose materials its fights leave, each
// with its weight: the pieces of its material a fight leaves on average,
// as expectedExploration counts them (its encounters' share, the group's
// factor and its rarity's materialChance), of the encounters `level` lets
// come (all of them when none). So a common pelt comes oftener than a rare
// feather, as on an exploration. The Portal Materiałów draws its pieces'
// creatures by them, and the chests of the guild and of the World Boss
// their pieces of a place's creatures (placeMaterial; the author,
// 1.12.2026: „Za dużo też zewsząd leci mitycznych, boskich a nawet
// legendarnych materiałów i przedmiotów”).
/**
 * @param {Area} area
 * @param {number} level
 * @param {Content} content
 * @returns {{ monsterId: string, weight: number }[]}
 */
export function placeMaterialWeights(area, level, content) {
  const open = encountersFor(area, level);
  /** @type {Encounter[]} */
  const encounters = open.length > 0 ? open : area.encounters;
  const total = encounters.reduce((sum, encounter) => sum + (encounter.weight ?? 1), 0);
  /** @type {Map<string, number>} */
  const weights = new Map();
  for (const encounter of encounters) {
    const groupFactor = content.balance.hunt.groupFactors[encounter.monsters.length - 1];
    for (const id of encounter.monsters) {
      const material = content.materialsByMonster[id];
      if (!material) continue;
      weights.set(id, (weights.get(id) ?? 0) + ((encounter.weight ?? 1) / total) * groupFactor * content.raritiesById[material.rarity].materialChance);
    }
  }
  return [...weights].map(([monsterId, weight]) => ({ monsterId, weight }));
}

// One piece of a place's creatures' materials as its fights leave them: a
// creature drawn by placeMaterialWeights, its material at a rarity drawn as
// a beaten creature of `level` leaves it (materialPiece). Its stack key, or
// null for a place without any. `rarer`: the share more of the chances of a
// rarer piece (rarerChances), as a portal has it.
/**
 * @param {Area} area
 * @param {number} level
 * @param {Rng} rng
 * @param {Content} content
 * @param {number} [rarer]
 * @returns {string | null}
 */
export function placeMaterial(area, level, rng, content, rarer = 0) {
  const weights = placeMaterialWeights(area, level, content);
  if (weights.length === 0) return null;
  const { monsterId } = rng.weighted(weights);
  return materialPiece(content.materialsByMonster[monsterId], rarerChances(level, rarer, content), rng, content);
}

// The odds of the rarities of such a piece (placeMaterial), by rarity id.
/**
 * @param {Area} area
 * @param {number} level
 * @param {Content} content
 * @param {number} [rarer]
 * @returns {Record<string, number>}
 */
export function placeMaterialOdds(area, level, content, rarer = 0) {
  const weights = placeMaterialWeights(area, level, content);
  const total = weights.reduce((sum, one) => sum + one.weight, 0);
  const chances = rarerChances(level, rarer, content);
  /** @type {Record<string, number>} */
  const odds = {};
  for (const { monsterId, weight } of weights) {
    for (const [id, share] of Object.entries(raisedOdds(content.materialsByMonster[monsterId].rarity, chances, content))) odds[id] = (odds[id] ?? 0) + (share * weight) / total;
  }
  return odds;
}

// One piece of a land's creatures' materials: one of its places drawn
// alike, then a piece as that place's fights leave it (placeMaterial). The
// chests of the guild and of the World Boss give such pieces of the land
// of their creature, as a whole land's creatures leave them, not only those
// of the champion's place, whose creatures are rarer.
/**
 * @param {string} regionId
 * @param {number} level
 * @param {Rng} rng
 * @param {Content} content
 * @returns {string | null}
 */
export function landMaterial(regionId, level, rng, content) {
  const places = content.regionsById[regionId]?.areas ?? [];
  return places.length > 0 ? placeMaterial(rng.pick(places), level, rng, content) : null;
}

// The odds of the rarities of such a piece (landMaterial), by rarity id.
/**
 * @param {string} regionId
 * @param {number} level
 * @param {Content} content
 * @returns {Record<string, number>}
 */
export function landMaterialOdds(regionId, level, content) {
  /** @type {Area[]} */
  const places = content.regionsById[regionId]?.areas ?? [];
  /** @type {Record<string, number>} */
  const odds = {};
  for (const place of places) for (const [id, share] of Object.entries(placeMaterialOdds(place, level, content))) odds[id] = (odds[id] ?? 0) + share / places.length;
  return odds;
}

// The most potions of a kind an exploration of `minutes` takes along
// (potions.js): one for each of its fights.
/**
 * @param {number} minutes
 * @param {Content} content
 */
export const potionsPerKind = (minutes, content) => explorationPace(minutes, content).fights;

// The pace with the elite and the champion avoided (none of them) or sought
// (rareSeekFactor times as often, the author: "niech zwiększa to szansę
// dwukrotnie"), `rumor` times as often again after a rumor from the
// Karczma about this place (settlement.js), and with those of `catchUp`
// (rareCatchUp) met in at least rareCatchUpChance of the fights. `more`:
// the Bractwo Łowców's share more often (591 B, rareOdds).
/**
 * @param {Pace} pace
 * @param {{ avoidRare?: any, seekRare?: any, catchUp?: any, rumor?: any, more?: any }} options1
 * @param {Content} content
 */
export function withRareOdds(pace, { avoidRare = false, seekRare = false, catchUp = null, rumor = 1, more = 0 }, content) {
  if (avoidRare) return { ...pace, eliteChance: 0, championChance: 0 };
  if (!seekRare && !catchUp && rumor === 1 && !more) return pace;
  const { rareSeekFactor, rareCatchUpChance } = content.balance.hunt;
  const factor = (seekRare ? rareSeekFactor : 1) * rumor * (1 + more);
  const odds = (/** @type {number} */ chance, /** @type {boolean} */ unmet) => Math.min(1, Math.max(chance * factor, unmet ? rareCatchUpChance : 0));
  return { ...pace, eliteChance: odds(pace.eliteChance, catchUp?.elite), championChance: odds(pace.championChance, catchUp?.champion) };
}

// A place whose strongest creatures already give the character less XP
// (lowLevelMultiplier).
/**
 * @param {number} characterLevel
 * @param {Area} area
 * @param {Content} content
 */
export const easyPlace = (characterLevel, area, content) => characterLevel - area.maxLevel > content.balance.hunt.lowLevelFreeDiff;

// The author: "Jak ktoś ma już karę za łatwe miejsce, musi mieć jednorazowy
// mocny bonus na znalezienie Elity/Czempiona, żeby uzupełnić swój
// bestiariusz. Później wraca to do normy." In a place too easy for the
// character, which of its elite and champion the character has not met yet
// (`met`: the ids of the creatures met), or null. Null too when `met` is
// not known.
/**
 * @param {number} characterLevel
 * @param {Area} area
 * @param {string[]} met
 * @param {Content} content
 */
export function rareCatchUp(characterLevel, area, met, content) {
  if (!met || !easyPlace(characterLevel, area, content)) return null;
  const elite = Boolean(area.elite) && !met.includes(area.elite);
  const champion = Boolean(area.champion) && !met.includes(area.champion);
  return elite || champion ? { elite, champion } : null;
}

// The champion is drawn only where it lives, so other places keep their draws.
/**
 * @param {Area} area
 * @param {Rng} rng
 * @param {Content} content
 * @param {number} characterLevel
 * @param {Pace} pace
 * @param {string[]} [tracked]
 * @param {string[]} [unknown]
 * @param {any} [scouted]
 */
export function rollEncounter(area, rng, content, characterLevel, pace, tracked = [], unknown = [], scouted = null) {
  if (area.champion && rng.chance(pace.championChance)) return championEncounter(area, content);
  if (rng.chance(pace.eliteChance)) return eliteEncounter(area, content);
  const weight = encounterWeight(tracked, unknown, content, scouted);
  const tough = toughEncountersFor(area, characterLevel);
  if (tough.length > 0 && rng.chance(pace.toughChance)) {
    return regularEncounter(rng.weighted(tough, weight), area, rng, content, { tough: true, characterLevel });
  }
  return regularEncounter(rng.weighted(encountersFor(area, characterLevel), weight), area, rng, content, { characterLevel });
}

// An encounter's weight: by half more (questTrackBonus) with a creature the
// character tracks for its quests ("Trop przede wszystkim stwory z zadań"),
// by a tenth more (unknownTrackBonus) with one it has not met yet, while it
// tracks those ("Trop nieznane stwory"), and by the Strażnica's share with
// the creature it tracks (`scouted`: { id, bonus }, fortress.js; `also` a
// second one, with the brotherhoods' oak).
/**
 * @param {string[]} tracked
 * @param {string[]} unknown
 * @param {Content} content
 * @param {any} [scouted]
 */
const encounterWeight = (tracked, unknown, content, scouted = null) => (/** @type {Encounter} */ encounter) =>
  encounter.weight *
  (encounter.monsters.some((/** @type {string} */ id) => tracked.includes(id)) ? 1 + content.balance.hunt.questTrackBonus : 1) *
  (encounter.monsters.some((/** @type {string} */ id) => unknown.includes(id)) ? 1 + content.balance.hunt.unknownTrackBonus : 1) *
  (scouted && encounter.monsters.some((/** @type {string} */ id) => id === scouted.id || id === scouted.also) ? 1 + scouted.bonus : 1);

// The creatures of a place's encounters, plain and demanding, that the
// character has not met (`met`: ids), for "Trop nieznane stwory".
/**
 * @param {Area} area
 * @param {string[]} met
 */
export const unknownCreatures = (area, met) => [
  ...new Set([...area.encounters, ...(area.tough ?? [])].flatMap((encounter) => encounter.monsters).filter((id) => !met.includes(id))),
];

// The inner region for an id. Activities and reports from before inner regions
// name a whole region: they get its inner region for the character's level.
/**
 * @param {string} id
 * @param {number} characterLevel
 * @param {Content} content
 */
export function areaFor(id, characterLevel, content) {
  const area = content.areasById[id];
  if (area) return area;
  const region = content.regionsById[id];
  return region && (region.areas.find((/** @type {Record<string, any>} */ candidate) => characterLevel <= candidate.maxLevel) ?? region.areas.at(-1));
}

// Some encounters (pairs at the end of the first area) appear only from a level on.
/**
 * @param {Area} area
 * @param {number} characterLevel
 */
export const encountersFor = (area, characterLevel) =>
  area.encounters.filter((/** @type {Encounter} */ encounter) => characterLevel >= (encounter.minLevel ?? 1));

/**
 * @param {Area} area
 * @param {number} characterLevel
 */
export const toughEncountersFor = (area, characterLevel) =>
  (area.tough ?? []).filter((/** @type {Encounter} */ encounter) => characterLevel >= (encounter.minLevel ?? 1));

// The local elite: above the strongest monsters of the place.
/**
 * @param {Area} area
 * @param {Content} content
 */
export function eliteEncounter(area, content) {
  return { elite: true, members: [{ monsterId: area.elite, level: area.maxLevel + content.balance.hunt.eliteLevelBonus }] };
}

// A fight of the Łowisko's hunt (#366, hunting-ground.js): one of the
// place's plain encounters of the hunted creature alone, by their weights,
// never its elite (the author: „nie ma dotyczyć elity, a wszystkich
// stworów”); the creature alone at the place's level where the place has
// none such.
/**
 * @param {Area} area
 * @param {string} monsterId
 * @param {Rng} rng
 * @param {Content} content
 * @param {number} characterLevel
 */
export function quarryEncounter(area, monsterId, rng, content, characterLevel) {
  const alone = encountersFor(area, characterLevel).filter((/** @type {Encounter} */ encounter) => encounter.monsters.every((/** @type {string} */ id) => id === monsterId));
  const encounter = alone.length > 0 ? rng.weighted(alone, (/** @type {Encounter} */ one) => one.weight) : { weight: 1, monsters: [monsterId] };
  return regularEncounter(encounter, area, rng, content, { characterLevel });
}

// The region's champion, alone and above the elite.
/**
 * @param {Area} area
 * @param {Content} content
 */
export function championEncounter(area, content) {
  return { elite: false, champion: true, members: [{ monsterId: area.champion, level: area.maxLevel + content.balance.hunt.championLevelBonus }] };
}

// The creatures that may meet a character in an inner region (its
// Bestiariusz), each with the levels it can come at: the place's range
// in the usual encounters, some levels above it in the demanding ones, the
// elite above the strongest and the champion above the elite. In the order
// of the place's encounters, then the elite and the champion.
/**
 * @param {Area} area
 * @param {Content} content
 */
export function areaDangers(area, content) {
  const { toughLevelBonus, eliteLevelBonus, championLevelBonus } = content.balance.hunt;
  const dangers = new Map();
  const add = (/** @type {string} */ monsterId, /** @type {number} */ minLevel, /** @type {number} */ maxLevel, kind = {}) => {
    const known = dangers.get(monsterId);
    if (!known) dangers.set(monsterId, { monsterId, minLevel, maxLevel, elite: false, champion: false, ...kind });
    else Object.assign(known, { minLevel: Math.min(known.minLevel, minLevel), maxLevel: Math.max(known.maxLevel, maxLevel) }, kind);
  };
  for (const encounter of area.encounters) for (const monsterId of encounter.monsters) add(monsterId, area.minLevel, area.maxLevel);
  for (const encounter of area.tough ?? []) {
    const bonus = encounter.levelBonus ?? toughLevelBonus;
    for (const monsterId of encounter.monsters) add(monsterId, area.minLevel + bonus, area.maxLevel + bonus);
  }
  if (area.elite) add(area.elite, area.maxLevel + eliteLevelBonus, area.maxLevel + eliteLevelBonus, { elite: true });
  if (area.champion) add(area.champion, area.maxLevel + championLevelBonus, area.maxLevel + championLevelBonus, { champion: true });
  return [...dangers.values()];
}

// The chance of meeting each creature of an inner region in one fight, as
// its Bestiariusz shows it, also for those not met yet (the author:
// "standardowe procentowe możliwości spotkania danego stwora ... bez
// włączenia tropień konkretnych"): a fight of an exploration
// balance.bestiary.chanceMinutes long, at the place's highest level (all
// its encounters), without tracking, seeking or avoiding anything. The
// draws go as in rollEncounter: the champion, the elite, a demanding
// encounter, then a usual one. A creature twice in a group counts once.
/**
 * @param {Area} area
 * @param {Content} content
 */
export function meetingChances(area, content) {
  const pace = explorationPace(content.balance.bestiary.chanceMinutes, content);
  const champion = area.champion ? pace.championChance : 0;
  const elite = (1 - champion) * pace.eliteChance;
  const tough = toughEncountersFor(area, area.maxLevel);
  const toughShare = tough.length > 0 ? pace.toughChance : 0;
  const rest = 1 - champion - elite;
  const chances = new Map();
  const add = (/** @type {string} */ monsterId, /** @type {number} */ chance) => chances.set(monsterId, (chances.get(monsterId) ?? 0) + chance);
  const addTable = (/** @type {Encounter[]} */ encounters, /** @type {number} */ share) => {
    const total = encounters.reduce((/** @type {number} */ sum, /** @type {Encounter} */ encounter) => sum + encounter.weight, 0);
    for (const encounter of encounters) for (const monsterId of new Set(encounter.monsters)) add(monsterId, (share * encounter.weight) / total);
  };
  addTable(encountersFor(area, area.maxLevel), rest * (1 - toughShare));
  addTable(tough, rest * toughShare);
  if (area.elite) add(area.elite, elite);
  if (area.champion) add(area.champion, champion);
  return chances;
}

// The Bestiariusz of a whole land (the author: "Bestiariusz główny dla danej
// krainy głównej ze wszystkimi stworami"): the creatures of all its inner
// regions, each with the levels it comes at anywhere in the land, in the
// order of the places, the elites and the champion last.
/**
 * @param {Record<string, any>} region
 * @param {Content} content
 */
export function regionDangers(region, content) {
  const dangers = new Map();
  for (const area of region.areas) {
    for (const danger of areaDangers(area, content)) {
      const known = dangers.get(danger.monsterId);
      if (!known) dangers.set(danger.monsterId, { ...danger });
      else Object.assign(known, { minLevel: Math.min(known.minLevel, danger.minLevel), maxLevel: Math.max(known.maxLevel, danger.maxLevel) });
    }
  }
  const rank = (/** @type {Record<string, any>} */ danger) => (danger.champion ? 2 : danger.elite ? 1 : 0);
  return [...dangers.values()].sort((a, b) => rank(a) - rank(b));
}

// The chest of an inner region's Bestiariusz, opened once every creature on
// its list is met (balance.bestiary): gold growing along a curve with the
// place's highest level, from 30 in Skraj Wiatrołomów to 600 in Serce
// Uroczyska, Punkty Czasu growing by the same step with each next inner
// region (the author: "+10 co kolejny region"), from 5 to 95, and the same
// Punkty Systemu in each (the author: "równo +20 Punktów Systemu").
/**
 * @param {Area} area
 * @param {Content} content
 */
export function bestiaryChest(area, content) {
  const { gold, timePoints, timePointsStep, systemPoints, baseLevel, growth, goldStep } = content.balance.bestiary;
  const step = area.maxLevel / baseLevel;
  return {
    gold: Math.round((gold * step ** growth) / goldStep) * goldStep,
    timePoints: Math.round(timePoints + timePointsStep * (step - 1)),
    systemPoints,
  };
}

// The chest of a land's Bestiariusz, opened once every creature of the land
// is met: its last inner region's chest, landFactor times more of each
// (the author: "troche wiecej niz z ostatniego regionu odpowiednich
// zasobów"), the gold rounded as there.
/**
 * @param {Record<string, any>} region
 * @param {Content} content
 */
export function landBestiaryChest(region, content) {
  const { landFactor, goldStep } = content.balance.bestiary;
  const last = region.areas.reduce((/** @type {Record<string, any>} */ top, /** @type {Area} */ area) => (area.maxLevel > top.maxLevel ? area : top));
  const chest = bestiaryChest(last, content);
  return {
    gold: Math.round((chest.gold * landFactor) / goldStep) * goldStep,
    timePoints: Math.round(chest.timePoints * landFactor),
    systemPoints: Math.round(chest.systemPoints * landFactor),
  };
}

/**
 * @param {Record<string, any>[]} dangers
 * @param {string[]} met
 */
const allMet = (dangers, met) => {
  const known = new Set(met);
  return dangers.every((/** @type {Record<string, any>} */ danger) => known.has(danger.monsterId));
};

// Whether the character has met every creature on the inner region's list,
// and on the whole land's.
/**
 * @param {Area} area
 * @param {string[]} met
 * @param {Content} content
 */
export const bestiaryFull = (area, met, content) => allMet(areaDangers(area, content), met);
/**
 * @param {Record<string, any>} region
 * @param {string[]} met
 * @param {Content} content
 */
export const landBestiaryFull = (region, met, content) => allMet(regionDangers(region, content), met);

// The creatures on the Bestiariusz list of an inner region or a land, by id.
/**
 * @param {string} id
 * @param {Content} content
 */
function listedDangers(id, content) {
  if (content.areasById[id]) return areaDangers(content.areasById[id], content);
  if (content.regionsById[id]) return regionDangers(content.regionsById[id], content);
  return null;
}

// How an opened chest is kept: its id and how many creatures its list had,
// "windfalls-edge:5".
/**
 * @param {string} id
 * @param {Content} content
 */
export const openedChestEntry = (id, content) => `${id}:${/** @type {unknown[]} */ (listedDangers(id, content)).length}`;

// The chests open for the lists as they are now, by id. A list that has
// grown since its chest was opened opens it again, with the same reward
// (the author: "nowe stwory dadzą kolejne nagrody, mimo że ktoś je już
// wcześniej odebrał… niech tak zostanie. Przy okazji ludzie będą mieli powód
// by zwiedzić starsze poziomy"). A chest kept by its id alone was opened
// before the creatures of balance.bestiary.laterCreatures came.
/**
 * @param {string[]} entries
 * @param {Content} content
 */
export function openedChests(entries, content) {
  const later = new Set(content.balance.bestiary.laterCreatures);
  return entries.flatMap((/** @type {any} */ entry) => {
    const [id, count] = entry.split(':');
    const dangers = listedDangers(id, content);
    if (!dangers) return [];
    const then = count === undefined ? dangers.filter((danger) => !later.has(danger.monsterId)).length : Number(count);
    return then >= dangers.length ? [id] : [];
  });
}

// A level from the place's range, whatever the character's level. Lower
// levels come more often (monsterLevelWeights), so a character at the start of
// an inner region is not outmatched in every fight.
/**
 * @param {Area} area
 * @param {Rng} rng
 * @param {Content} content
 */
export function areaLevel(area, rng, content) {
  const weights = content.balance.hunt.monsterLevelWeights;
  const offsets = Array.from({ length: area.maxLevel - area.minLevel + 1 }, (_, i) => i);
  return area.minLevel + rng.weighted(offsets, (/** @type {number} */ i) => weights[Math.min(i, weights.length - 1)]);
}

// Monsters have the levels of the place: a group shares one level. A
// demanding encounter is some levels above that. Only a new character (up to
// beginnerLevel, the first minutes of the game, still without a weapon at the
// start) meets the lowest level of the place.
/**
 * @param {Encounter} encounter
 * @param {Area} area
 * @param {Rng} rng
 * @param {Content} content
 * @param {{ tough?: boolean, characterLevel?: number }} [options4]
 */
export function regularEncounter(encounter, area, rng, content, { tough = false, characterLevel } = {}) {
  const { toughLevelBonus, beginnerLevel } = content.balance.hunt;
  const bonus = tough ? (encounter.levelBonus ?? toughLevelBonus) : 0;
  const level = /** @type {number} */ (characterLevel) <= beginnerLevel ? area.minLevel : areaLevel(area, rng, content);
  return { elite: false, tough, members: encounter.monsters.map((/** @type {string} */ monsterId) => ({ monsterId, level: level + bonus })) };
}

// The rarity of the item a beaten champion of `level` leaves: the weights
// of the highest championItems step its level has reached.
/**
 * @param {number} level
 * @param {Rng} rng
 * @param {Content} content
 */
export function championItemRarity(level, rng, content) {
  const steps = content.balance.rewards.championItems;
  const step = steps.filter((/** @type {Record<string, any>} */ candidate) => candidate.fromLevel <= level).at(-1) ?? steps[0];
  return rng.weighted(Object.entries(step.rarities), ([, weight]) => weight)[0];
}

// The rarity of an item at least as rare as `least` for a character of
// `level`: of the weights of the highest championItems step its level has
// reached, those of `least` and the rarer ones, or `least` itself where
// that step has none so rare (the Skrzynia Sławy from its fifth tier, the podium
// of the Arena's tables of the week).
/**
 * @param {string} least
 * @param {number} level
 * @param {Rng} rng
 * @param {Content} content
 * @returns {string}
 */
export function championItemRarityFrom(least, level, rng, content) {
  const steps = content.balance.rewards.championItems;
  const step = steps.filter((/** @type {Record<string, any>} */ candidate) => candidate.fromLevel <= level).at(-1) ?? steps[0];
  const rank = (/** @type {string} */ id) => content.rarities.findIndex((/** @type {{ id: string }} */ rarity) => rarity.id === id);
  const from = rank(least);
  /** @type {[string, number][]} */
  const weights = Object.entries(step.rarities).filter(([id, weight]) => weight > 0 && rank(id) >= from);
  return weights.length > 0 ? rng.weighted(weights, ([, weight]) => weight)[0] : least;
}

// The mana a fighter of an exploration takes into its next fight after a
// won one (1220 B, the author, 21.11.2026: „Po każdej wygranej walce wraca
// 30% brakującej many, tak jak HP”): what the fight left it and
// hunt.manaRecoveryAfterFight of the rest up to its most, without the extras
// of HP's rest (a longer exploration's, the class's, Mądrość's, the
// place's, the Rdzeń's). An exploration sets out with full mana, and its
// fights spend it from one to the next, as HP; the other fights (the
// Wieże, the Labirynt, the Portale, the Sala prób, the Arena, the guild
// wars, the Bestia Gildii) each start full. null (full, nothing spent yet)
// stays null. A steep place (the place's trait `restMalus`: Stromizna)
// gives back a share less of the missing mana, as of the missing HP
// (combatant.js: recovery); Wyraj's golden apples (`manaRestBonus`: Złote
// jabłka) a share more of it, the HP's rest as it was.
/**
 * @param {number | null} mana
 * @param {number} maxMana
 * @param {Content} content
 * @param {Record<string, any> | null} [trait]
 * @returns {number | null}
 */
export function restedMana(mana, maxMana, content, trait = null) {
  if (mana === null) return null;
  const share = Math.min(1, Math.max(0, content.balance.hunt.manaRecoveryAfterFight - (trait?.restMalus ?? 0) + (trait?.manaRestBonus ?? 0)));
  return mana + Math.round(Math.max(0, maxMana - mana) * share);
}

// A player as it fights now, on the way or in an event's fight (events.js):
// its strengthening potions still working (`on`, each kind's bonus), the
// potions it carries (`kit`, fightPotions) and its trophies. Focus raises
// Intelekt and Mądrość, which the character's numbers grow from; the oil
// of the poison buff (bladeOil) coats a blade that has no coat of its own
// yet. `mana`: what the exploration's last fight left it, with the rest
// after it (restedMana); null, full, as it sets out.
/**
 * @param {{ unit: Record<string, any>, character: Character, equipped: Item[], name: string, area: Area, hp: number, mana?: number | null, on?: any, kit?: any, trophies: any }} options
 * @param {Content} content
 */
export function fightingPlayer({ unit, character, equipped, name, area, hp, mana = null, on = {}, kit = {}, trophies = {} }, content) {
  const base = on.focus ? playerCombatant({ character, equipped, hp, name, area, id: unit.id, statBoost: { intellect: on.focus, wisdom: on.focus } }, content) : unit;
  const oil = on.poison ? bladeOil(on.poison, content)?.dot : null;
  return {
    ...base,
    hp,
    ...(mana !== null && { mana }),
    ...(on.speed && { speed: base.speed * (1 + on.speed) }),
    ...(on.armor && { armor: Math.round(base.armor * (1 + on.armor)) }),
    // A curse and wounds take off what a strength potion adds, both on top
    // of what the Rdzeń gives (core.js).
    ...((on.damage || on.curse || on.wounds) && { damageBonus: (base.damageBonus ?? 0) + (on.damage ?? 0) - (on.curse ?? 0) - (on.wounds ?? 0) }),
    ...(on.ward && { ward: on.ward }),
    ...(on.poison && oil && !base.weapon.dot && { weapon: { ...base.weapon, dot: { ...oil, chance: on.poison } } }),
    ...(Object.keys(kit).length > 0 && { potions: kit }),
    ...(Object.keys(trophies).length > 0 && { trophies }),
  };
}

// A creature with a blow and HP of its own (the wanted: wantedOwn), the
// difficulty's `strength` times: `blow` the middle of what it strikes with
// before the other's armour, as a fight's record shows it.
/**
 * @param {Record<string, any>} unit
 * @param {{ blow: number, hp: number }} own
 * @param {number[]} strength
 */
function ownNumbers(unit, { blow, hp }, [damage, toughness]) {
  const { min, max } = unit.weapon;
  const times = (blow * damage) / (((min + max) / 2) * unit.damageScale);
  const most = Math.max(1, Math.round(hp * toughness));
  return { ...unit, maxHp: most, hp: most, weapon: { ...unit.weapon, min: min * times, max: max * times } };
}

// The creatures of an encounter as they fight, each weakened by the group
// factor of their number (balance.hunt.groupFactors), or by `groupFactor`
// where the fight has its own measure (a floor of the Wieże:
// towerGroupFactor in towers.js). Repeated ones get numbers: "Wilk 1",
// "Wilk 2". `strength` and `outside`: monsterCombatant's.
/**
 * @param {Encounter} encounter
 * @param {Content} content
 * @param {{ strength?: any, groupFactor?: number, outside?: boolean }} [options2]
 */
export function encounterCombatants(encounter, content, { strength = [1, 1], groupFactor: own, outside = false } = {}) {
  /** @type {Record<string, number>} */
  const counts = {};
  for (const member of encounter.members) counts[member.monsterId] = (counts[member.monsterId] ?? 0) + 1;
  /** @type {Record<string, number>} */
  const seen = {};
  const groupFactor = own ?? content.balance.hunt.groupFactors[encounter.members.length - 1];
  return encounter.members.map((/** @type {any} */ member, /** @type {number} */ index) => {
    seen[member.monsterId] = (seen[member.monsterId] ?? 0) + 1;
    // A wanted creature of the Osada's posters (wanted.js) has its own name,
    // blow and HP (`own`).
    const baseName = member.name ?? content.monstersById[member.monsterId].name;
    const name = counts[member.monsterId] > 1 ? `${baseName} ${seen[member.monsterId]}` : baseName;
    const unit = monsterCombatant({ ...member, id: `e${index}`, name, groupFactor, strength, outside }, content);
    return member.wanted ? { ...(member.own ? ownNumbers(unit, member.own, strength) : unit), wanted: true } : unit;
  });
}

/**
 * @param {number} count
 * @param {number} durationMs
 * @param {Rng} rng
 */
function spread(count, durationMs, rng) {
  return Array.from({ length: count }, (_, i) => Math.round(((i + rng.float(0.2, 0.8)) / count) * durationMs));
}

// A resource find: `total` units split by the region's weights, so every kind
// comes in small, steady amounts rather than in rare, large ones. At least
// one unit of the most common kind.
/**
 * @param {Area} area
 * @param {number} total
 * @returns {[string, number][]}
 */
export function resourceBundle(area, total) {
  const weights = Object.entries(area.resources).filter(([, weight]) => weight > 0);
  const sum = weights.reduce((acc, [, weight]) => acc + weight, 0);
  const found = weights.map(([id, weight]) => /** @type {[string, number]} */ ([id, Math.round((total * weight) / sum)])).filter(([, amount]) => amount > 0);
  if (found.length > 0) return found;
  const [top] = weights.reduce((best, entry) => (entry[1] > best[1] ? entry : best));
  return [[top, 1]];
}

// A player as it sets out (`one`: its character, gear, HP and name) in the
// week the exploration keeps (weeks.js): its character with the week's
// stats (`fighter`, weekFighter) and its combatant; in a week that changes
// its Witalność, with the same share of its HP as it had, so a player at
// full HP sets out at full HP.
/**
 * @param {Record<string, any>} one
 * @param {Record<string, any> | null} week
 * @param {Area} area
 * @param {string} id
 * @param {Content} content
 */
function settingOut(one, week, area, id, content) {
  const fighter = weekFighter(one.character, week);
  const unit = playerCombatant({ character: fighter, equipped: one.equipped, hp: one.hp, name: one.name, area, id }, content);
  if (one.hp === undefined || one.hp === null || !fighter.weekStats?.vitality) return { fighter, unit };
  const plain = playerCombatant({ character: one.character, equipped: one.equipped, name: one.name, area, id }, content).maxHp;
  return { fighter, unit: { ...unit, hp: Math.min(unit.maxHp, Math.round((Math.min(one.hp, plain) * unit.maxHp) / plain)) } };
}

// `unknown`: the creatures not met yet that the exploration tracks.
// `first`: the character's very first exploration, which goes one way:
// regular encounters only, no chests among the finds, and the one treasure
// is a plain weapon of its class after the first won fight. `potions`: the
// potions taken along, by id, the healing one drunk below `healBelow`;
// `buffs`: the strengthening potions drunk, by kind, each with its bonus for
// the exploration's first `fights` fights (or, kept in time by one started
// before 0.1.26, for its first `ms`), and `speed` the same for a speed potion
// alone, as explorations started before the other kinds kept it
// (potions.js). `wanted`: the Osada's wanted poster the character set out
// with (wanted.js), its target met in its place's explorations; on a
// Drużyna's trip the trip's target, with `own` false when the character
// holds no poster for it (tripWanted). `seat`: the
// Siedziba Gildii's bonuses for the character as it set out (guild-seat.js,
// seatHuntBonus): { xp, gold, rarity } shares, or null; or the Laboratorium
// Gildii's (guild-laboratory.js, laboratoryHuntBonus, `lab`), with the
// Tropienie's rarer materials (`materials`) and the Szkolenie's class XP
// (`classXp`, applyHunt) too. `hard`: a Trudna
// wyprawa (true, 629 A), from the challenge's level: its creatures are
// challenge.hard times stronger, and its fights and finds give that much
// more XP and gold; or a Piekielna ('hell', the author, 19.11.2026), the
// same by challenge.hell, whose `drop` raises the chance of a chest among
// the finds and the materials the creatures leave too (challengeMode in
// combatant.js); the late levels' part (lateRewards) still comes on top
// of both. On a Drużyna's trip (since 19.11.2026) the trip's, the same in
// every member's: its creatures by the leader's level, as its encounters,
// and the bonuses on each member's own XP and loot. `week`: the week of
// the year the exploration set out in (weeks.js), kept with it, or null:
// its share more (or less) of the fights' XP and gold, of the chance of a
// chest among the finds and of a champion's chest, of the materials the
// creatures leave, and of the players' stats in the fights; on a Drużyna's
// trip every member's is the same, as they set out at once. `cards`:
// Talia Systemu's cards (cards.js), where the game has
// it on (the server's CARDS): what the character has, as the sources weigh
// it (cardHave: owned, maxed, back, complete), and xp and gold, the
// collection's shares more of the XP and gold (card-collection.js,
// cardExplorationBonus; 884 A); each creature beaten
// may leave its card (874 A), and each fight won, but the wanted's, may give
// a card of a creature of a land lower than the place's (902 B), one the
// character has not got first; all drawn from a seed of their own, so the
// rest of the exploration goes as it would without them. Null: no cards.
// `meal`: the dish eaten as it set out (cooking.js, 999.4, 999.5 v2): {
// dish, kind, value, share, minutes }, its bonus for the share of the time
// it covers, on a trip each member's own; null without one. `banner`: the
// share more gold and materials from the creatures a banner of the
// character's guild over the place's land gives (1200 A, guild-lands.js),
// 0 without one; on a trip each member's own. `sign`: the share more gold
// and materials from the creatures of the Znak dnia over the place as it set
// out (1583, day-signs.js), 0 without it. `quarry`: the creature hunted on
// the Łowisko of the Teren Bractw (#366, hunting-ground.js): every fight is
// with it (quarryEncounter), none with an elite, a champion or a wanted
// target, and each one is marked `quarry`, so its trophy comes for sure
// once it is beaten (fightsBeaten in trophies.js); null on any other
// exploration. `brief`: only what the exploration brought and how it ended,
// without its fights' events, texts and cards for the playback, for the many
// samples of „Co przyniesie wyprawa” (hunt-yield.js); all else the same.
/**
 * @param {Record<string, any>} options
 * @param {Content} content
 */
export function simulateHunt(
  { character, equipped, hp, name, areaId, minutes, seed, lootSeed = null, roster = null, self = null, first = false, quarry = null, avoidRare = false, seekRare = false, rumor = 1, rareMore = 0, materialsMore = 0, bags = 0, tracked = [], unknown = [], met = null, potions = {}, healBelow, buffs = {}, speed = null, trophies = {}, companions = [], partners = [], blessing = null, scouted = null, wanted = null, seat = null, banner = 0, sign = 0, hard = false, week = null, cards = null, meal = null, brief = false },
  content,
) {
  // A Drużyna's trip (src/server/trips.js) gives `roster`, its players in
  // the trip's order, each with what it brought (its strengthening potions and
  // trophies, the leader's potions), and `seed`, the trip's: its timeline
  // and fights come out the same in every member's report (the author:
  // "postacie z drużyny mają inne raporty odbytych walk. To nie powinno mieć
  // miejsca - powinny być wspólne jedynie łupy, XP itp. osobne"). What the
  // member (`self`, its id) finds and earns comes from its own seed
  // (`lootSeed`) and its own character. Alone, one seed gives both, as ever.
  // The Bractwo Łowców (591 A, B): the elite and the champion come `rareMore`
  // more often (the trip's leader's, as its encounters), and the member's
  // creatures leave `materialsMore` more materials. `bags`: as many more with
  // the oak's Pełne juki, on the day's first (3369).
  const rng = createRng(seed);
  const lootRng = lootSeed ? createRng(lootSeed) : rng;
  const tuning = content.balance.hunt;
  const rewards = content.balance.rewards;
  const texts = content.texts;
  const area = content.areasById[areaId];
  // The players who fight, each with its HP and mana through the
  // exploration (the mana full as it sets out: null), the potions it still
  // carries and drank, and the fights its potions for a time worked in: the
  // trip's roster, or the character alone.
  const fighters = (roster ?? [{ id: null, character, equipped, hp, name, potions, healBelow, windows: { ...(speed && { speed }), ...buffs }, trophies }]).map((/** @type {Record<string, any>} */ one, /** @type {number} */ index) => {
    const { fighter, unit } = settingOut(one, week, area, index === 0 ? 'a0' : `p${index}`, content);
    return { ...one, character: fighter, worn: one.equipped, unit, hp: unit.hp, mana: null, left: { ...(one.potions ?? {}) }, potionsUsed: {}, buffFights: {}, windows: one.windows ?? {}, trophies: one.trophies ?? {} };
  });
  const me = (roster && fighters.find((/** @type {Record<string, any>} */ one) => one.id === self)) || fighters[0];
  // The trip's encounters follow its leader (its level and the creatures it
  // has met), the same for everyone.
  const lead = fighters[0].character;
  // The creatures of a Trudna or a Piekielna wyprawa are stronger
  // (challengeStrength), for more XP and gold, and on a Piekielna for more
  // chests and materials (`drop`); otherwise a creature is the same for
  // everyone, alone, with companions or in a Drużyna.
  const harder = challengeMode(hard, lead.level, content);
  const strength = challengeStrength(hard, lead.level, content);
  const hardXp = 1 + (harder?.xp ?? 0);
  const hardGold = 1 + (harder?.gold ?? 0);
  const hardDrop = 1 + (harder?.drop ?? 0);
  const durationMs = minutes * 60000;
  // The companions hired in the Osada (companions.js) go along, up to two
  // more members of the party, each with its own HP through the exploration
  // and a rest after each won fight as the character's; once one falls, it
  // keeps to the back for the rest of the way. They carry no potions, so
  // each of their fights starts with full mana (1220 B:
  // a companion's mana going on from fight to fight made every exploration
  // with companions harder, for every class, with mana potions or without).
  // Each companion along takes xpCost of the character's XP (question 235
  // B: alone, the character gets as much as before): 0.03, none since
  // 1.12.2026 (the author: „Towarzysze z Kwater niech też przestaną zabierać
  // doświadczenie”).
  // The other players of a Drużyna (src/server/parties.js) fight beside the
  // character as they were when it set out (since 1.12.2026 copies of them,
  // at full HP, without potions), each with its own HP, first in the line
  // after the character. Each one along takes parties.xpCost of the
  // character's XP (1284 A: partyTripXpShare in parties.js), as a mercenary
  // of an exploration from before 1.12.2026 (`partners`) does too (the
  // design document: solo +10% XP, duo +5%, a full party no bonus).
  const playersXp = roster ? partyTripXpShare(fighters.length, content) : 1 - partners.length * content.balance.parties.xpCost;
  const partyXp = playersXp - companions.length * content.settlement.companions.xpCost;
  // Before the trips' roster, the other players fought beside the character
  // as mates, out once fallen; on a trip they fight as the character does.
  const friends = (roster ? [] : partners).map((/** @type {any} */ partner, /** @type {number} */ index) => {
    const { unit } = settingOut(partner, week, area, `p${index + 1}`, content);
    return { id: partner.id, unit, hp: unit.hp, out: false };
  });
  // The companions are the character's, stronger by its class level as it
  // set out (companionBoost in companions.js).
  const mates = [
    ...friends,
    ...companions.map((/** @type {any} */ companion, /** @type {number} */ index) => {
      const unit = companionCombatant(companion, { area, id: `a${index + 1}`, level: character.level, classLevel: character.classLevel }, content);
      return { id: companion.id, unit, hp: unit.maxHp, out: false };
    }),
  ];

  // Each fight pays for the time it stands for (`share`), so every length
  // gives about the same per hour. The first exploration meets no demanding
  // encounter, elite or champion; an avoiding one no elite or champion, and a
  // seeking one meets them more often. In a place too easy for the
  // character, those it has not met come far more often until the first
  // fight with them, and then as usual.
  let catchUp = first || avoidRare ? null : rareCatchUp(lead.level, area, met, content);
  const odds = () => withRareOdds(explorationPace(minutes, content, lead.level), { avoidRare: first || avoidRare, seekRare, catchUp, rumor, more: rareMore }, content);
  let pace = odds();
  if (first) pace = { ...pace, toughChance: 0 };
  const fightCount = pace.fights;
  const share = pace.timeFactor;
  const findCount = countEvents(pace.finds, rng);
  const timeline = [
    ...spread(fightCount, durationMs, rng).map((t) => ({ t, type: 'fight' })),
    ...spread(findCount, durationMs, rng).map((t) => ({ t, type: 'find' })),
  ].sort((a, b) => a.t - b.t);

  // Slots covered by worn items or earlier finds, for loot that fills the gaps.
  // A later base of a family drops where the levels of the place reach the
  // class level it asks for, whatever the character's own: the Otoczak (from
  // class level 10) not in Skraj Wiatrołomów (1–5), but from Lisie Jary
  // (6–10) on. The place's creatures name the affixes: no Puszczyka in
  // Skraj Wiatrołomów, where no tawny owl lives. From a character level on,
  // a share of the items is for other classes, to trade or take apart.
  const filled = new Set(equipped.map((/** @type {Item} */ item) => item.slot));
  const otherClass = content.balance.items.otherClass;
  const otherClassShare = character.level >= otherClass.fromLevel ? otherClass.share : 0;
  // A longer exploration finds unique and rarer items a little more often
  // (482 B, at most +10% at four hours).
  const uniqueBonus = byMinutes(tuning.uniqueLengthFactorByMinutes, minutes);
  // The Siedziba Gildii (616 A): its Sztandar's and Skarbiec's shares more
  // XP and gold, in every fight and find, and its Dom Zwiadowców's more of
  // the rarities with affixes on the items found, as the Ołtarz's blessing
  // of luck raises them (rollRarity in items.js). On a Drużyna's trip each
  // member's own, from its own loot, so the trip's shared fights stay the
  // same; without a seat nothing changes.
  const seatXp = 1 + (seat?.xp ?? 0);
  const seatGold = 1 + (seat?.gold ?? 0);
  // Talia Systemu's collection (884 A): its shares more XP and gold, as the
  // Siedziba's, in every fight and find; on a trip each member's own.
  const cardsXp = 1 + (cards?.xp ?? 0);
  const cardsGold = 1 + (cards?.gold ?? 0);
  // The Dom Zwiadowców's rarer items, times the week's share of them
  // (rarity, weeks.js: the Kącina's Swaróg since 20.11.2026), in the chests
  // among the finds and the elites'.
  const rarer = (1 + (seat?.rarity ?? 0)) * weekFactor(week, 'rarity');
  // The meal (cooking.js): its shares more of the XP, the gold, the
  // materials, the card chances, the resources and the chests among the
  // finds, and its points more of a rarer item, in every fight and find,
  // for the share of the time it covers.
  const fed = mealEffects(meal);
  const mealXp = 1 + fed.xp;
  const mealGold = 1 + fed.gold;
  // Poboczna Siła (side-stats.js, 1218 D): Siła its weapons do not hit
  // with, its share more of the resources, the finds' and those gathered
  // on the way, as the meal's; the character's own stats, without the
  // fights' shares, so on a trip each member's own.
  const spareResources = 1 + sideStats(character, computeStats(character, equipped, content).totals, content).resources;
  // A banner of the character's guild over the land (1200 A, guild-lands.js):
  // its share more gold and materials from the creatures, on top of the
  // late class levels' part; on a trip each member's own, from its own loot.
  const bannerShare = 1 + Math.max(0, banner ?? 0);
  // The Znak dnia over the place as it set out (1583, day-signs.js): its
  // share more gold, of the fights and of the finds, and more materials
  // from the creatures; on a trip each member's own, from its own loot.
  const signShare = 1 + Math.max(0, sign ?? 0);
  const loot = {
    filled,
    classId: gearKey(character.classId, character.evolution, content),
    maxClassLevel: area.maxLevel,
    area,
    otherClassShare,
    uniqueBonus,
    ...(rarer !== 1 && { rarityBonus: rarer }),
    ...(fed.rare > 0 && { rarityPoints: fed.rare }),
  };
  const hpStart = me.hp;
  let result = 'success';
  let endedAt = durationMs; // a faint or an escape ends the exploration early
  let xp = 0;
  let gold = 0;
  let timePoints = 0; // from time shards, a rare find
  // Gold from fights before rounding: a short exploration earns fractions per
  // fight, and only the running total is rounded.
  let fightGold = 0;
  // The level as it rises during the exploration, for the XP of later fights.
  const { maxLevel } = content.balance.progression;
  let reached = { level: character.level, xp: character.xp ?? 0 };
  /** @type {Item[]} */
  const items = [];
  /** @type {Record<string, number>} */
  const resources = {}; // { wood: 12, … } found for the camp
  /** @type {Record<string, number>} */
  let materials = {}; // { "material:common": 2, … } from beaten creatures
  // Tropiciel (an evolution's trait, the character's or a companion's form's),
  // the Bractwo Łowców and a Piekielna wyprawa: more materials from creatures.
  const moreMaterials = (1 + trackerMaterials(character, companions, content)) * (1 + materialsMore + bags) * weekFactor(week, 'materials') * (1 + fed.materials) * hardDrop;
  // The week's shares of the fights' XP and gold (weeks.js), and of the
  // resources the finds bring and those gathered on the way (resources: the
  // Kącina's Mokosz since 20.11.2026), as the meal's share of them.
  const weekXp = weekFactor(week, 'xp');
  const weekGold = weekFactor(week, 'gold');
  const weekResources = weekFactor(week, 'resources');
  const fights = [];
  const entries = [];
  let key = null;
  // An item from a chest. A character without a weapon holds a found one at
  // once, for the rest of the exploration, when its class level lets it wear
  // it (the code review: it fought with a weapon it could not put on after),
  // and the level lock too (levelFits).
  // Not on a trip, whose fights stay the same for every member.
  const take = (/** @type {Item} */ item) => {
    items.push(item);
    if (
      !roster &&
      item.slot === 'weapon' &&
      !me.worn.some((/** @type {Item} */ held) => held.slot === 'weapon') &&
      canUse(item.base, gearKey(character.classId, character.evolution, content), content, character.classLevel) &&
      levelFits(item, wearerLevel(character), content)
    ) {
      me.worn = [...me.worn, item];
      me.unit = playerCombatant({ character: me.character, equipped: me.worn, hp: me.hp, name, area }, content);
    }
    return items.length - 1;
  };

  // The Warownia's Ołtarz Systemu (fortress.js): a blessing of `kind` for the
  // exploration's first `blessing.fights` fights, its finds on the way among
  // them: `bonus` more XP, gold or chance of rarer items.
  const blessedWith = (/** @type {string} */ kind, /** @type {number} */ fightsDone) => Boolean(blessing) && blesses(blessing, kind) && fightsDone < blessing.fights;
  const blessedLoot = (/** @type {Record<string, any>} */ base, /** @type {number} */ fightsDone) =>
    blessedWith('luck', fightsDone) ? { ...base, rarityBonus: (base.rarityBonus ?? 1) * (1 + blessing.bonus) } : base;
  const blessedBy = (/** @type {string} */ kind, /** @type {number} */ fightsDone) => (blessedWith(kind, fightsDone) ? 1 + blessing.bonus : 1);

  // The Osada's wanted poster (wanted.js): in its place, each fight is the
  // fight with its target by the rules' chance, once, and on a long
  // exploration one of them is for sure (`sureFrom`). Its own seed draws it,
  // so an exploration that does not meet it goes as it would without it.
  // On a Drużyna's trip (since 10.11.2026) the target is the trip's
  // (tripWanted), drawn from the trip's seed, so it comes in the same fight
  // of every member's report; a member whose poster it is not (`own` false)
  // fights it as a strong foe, paid as its fight is, with no trophy, no
  // spoils and no poster fulfilled. Its name is the data's in the content's
  // language (wantedName), not the one kept as the exploration set out, so
  // a report claimed in English names it in English even when the
  // exploration began in Polish (a player's report, 27.11.2026).
  // Read only where `sought` is, which needs both.
  const rules = /** @type {Record<string, any>} */ (wantedOf(content));
  const sought = rules && wanted && wanted.areaId === area.id && !first && !quarry ? { ...wanted, name: wantedName(wanted, content) } : null;
  const own = Boolean(sought) && sought.own !== false;
  const wantedRng = /** @type {Rng} */ (sought ? createRng(`${seed}:wanted`) : null);
  const sighting = { met: false, beaten: false };
  // The cards the creatures left (cards.js): the member's own on a trip, as
  // its loot, from its own seed; none for a character below the level the
  // cards drop from (cardsDrop: the Osada's, 12.12.2026), whose collection
  // still adds its XP and gold.
  const cardRng = cards && content.cards && cardsDrop(character.level ?? 1, content, character.kept) ? createRng(`${lootSeed ?? seed}:cards`) : null;
  /** @type {string[]} */
  const cardsFound = [];
  // And the packs of cards found instead of a card (drops.packShare).
  let packsFound = 0;
  // The cards of the creatures of the lands below the place's (902 B).
  const lowerCards = cardRng ? lowerLandCards(areaLand(area.id, content), content) : [];
  const told = (/** @type {string} */ text) => (sought ? gendered(text, sought.female ? 'female' : 'male') : text);

  // The find's outcomes: the week's share more (or less) of the chance of a
  // chest (items), and a Piekielna wyprawa's; none on the first exploration.
  // From the late class levels on (lateRewards), the character's gold,
  // materials and resources are a part of what they would be, and so are
  // its chests among the finds: the rest of their chance finds nothing. On
  // a trip each member's own class level, as its own loot.
  const late = lateRewards(character.classLevel ?? 0, content);
  // On the higher levels more gold from the fights and the finds
  // (rewards.huntGold, by the character's level: the author, 10.12.2026,
  // „Ogólnie ekonomię na wyższych poziomach ogarnąć, żeby była trochę
  // lżejsza, czyli i z wypraw dać trochę więcej złota”); on a trip each
  // member's own, as its own loot.
  const huntGold = classLevelFactor(character.level, rewards.huntGold);
  const outcomes = lateChests(
    raisedOutcome(
      Object.entries(rewards.findOutcomes).filter(([kind]) => !(first && kind === 'chest')),
      'chest',
      weekFactor(week, 'items') * (1 + fed.chests) * hardDrop,
    ),
    late,
  );
  // A young character's finds hold more chests (youngChestFactor), beside
  // what they hold, so no gold, resources or shards of time go: each find
  // brings so many more of them on average that the chests come that many
  // times as often. Drawn from a seed of their own, the member's on a trip,
  // and told at the find's time, so the rest of the exploration, and a
  // trip's fights, go as they would without them.
  const outcomesTotal = outcomes.reduce((sum, [, weight]) => sum + weight, 0);
  const chestShare = outcomesTotal > 0 ? (outcomes.find(([kind]) => kind === 'chest')?.[1] ?? 0) / outcomesTotal : 0;
  const youngChests = chestShare * (youngChestFactor(character.level, content) - 1);
  const youngRng = youngChests > 0 ? createRng(`${lootSeed ?? seed}:young`) : null;

  for (const [step, event] of timeline.entries()) {
    if (event.type === 'find') {
      // A find is gold, a treasure chest with an item of the place's level,
      // resources for the camp, nothing of interest or, rarely, a shard of
      // time (Time Points).
      const findLevel = areaLevel(area, lootRng, content);
      const outcome = lootRng.weighted(outcomes, ([, weight]) => weight)[0];
      if (outcome === 'gold') {
        const amount = Math.max(1, Math.round(rewards.findGoldPerLevel * findLevel * lootRng.float(0.5, 1.5) * blessedBy('gold', fights.length) * seatGold * cardsGold * mealGold * hardGold * late * huntGold * signShare));
        gold += amount;
        entries.push({ t: event.t, type: 'find', find: 'gold', text: say(texts, 'findGold', step, { gold: amount }) });
      } else if (outcome === 'chest') {
        const item = randomItem(findLevel, lootRng, content, blessedLoot(loot, fights.length));
        entries.push({ t: event.t, type: 'find', find: 'chest', item: take(item), text: say(texts, 'findChest', step, { item: itemName(item, content) }) });
      } else if (outcome === 'resource') {
        const found = resourceBundle(area, rewards.findResourcePerLevel * findLevel * lootRng.float(0.5, 1.5) * (1 + fed.resources) * spareResources * weekResources * late);
        for (const [id, amount] of found) resources[id] = (resources[id] ?? 0) + amount;
        const list = found.map(([id, amount]) => `${nameInText(content.resourcesById[id].name, content)} +${amount}`).join(', ');
        entries.push({ t: event.t, type: 'find', find: 'resource', ...(found.length > 0 && { resource: found[0][0] }), text: say(texts, 'findResource', step, { resources: list }) });
      } else if (outcome === 'time') {
        const amount = content.balance.timePoints.find;
        timePoints += amount;
        entries.push({ t: event.t, type: 'find', find: 'time', text: say(texts, 'findTime', step, { time: amount }) });
      } else {
        entries.push({ t: event.t, type: 'find', find: 'nothing', text: say(texts, 'findNothing', step) });
      }
      if (youngRng) {
        const more = countEvents(youngChests, youngRng);
        for (let extra = 1; extra <= more; extra++) {
          const item = randomItem(areaLevel(area, youngRng, content), youngRng, content, blessedLoot(loot, fights.length));
          entries.push({ t: event.t, type: 'find', find: 'chest', item: take(item), text: say(texts, 'findChest', step + extra, { item: itemName(item, content) }) });
        }
      }
      continue;
    }

    // Met by the chance of each fight, and on a long exploration (`sureFrom`)
    // in its last fight at the latest.
    const meeting = Boolean(sought) && !sighting.met && (wantedRng.chance(rules.chance) || (minutes >= rules.sureFrom && fights.length === fightCount - 1));
    if (meeting) sighting.met = true;
    /** @type {Encounter} */
    // On the Łowisko's hunt (`quarry`) every fight is with its creature.
    const encounter = quarry
      ? quarryEncounter(area, quarry, rng, content, lead.level)
      : meeting
        ? wantedEncounter(sought, content)
        : rollEncounter(area, rng, content, lead.level, pace, tracked, unknown, scouted);
    if (catchUp && (encounter.elite || encounter.champion)) {
      catchUp = { elite: catchUp.elite && !encounter.elite, champion: catchUp.champion && !encounter.champion };
      if (!catchUp.elite && !catchUp.champion) catchUp = null;
      pace = odds();
    }
    const enemies = encounterCombatants(encounter, content, { strength });
    // Each player as it fights now: its strengthening potions still working
    // (in their number of the first fights; a window kept in time, of an
    // exploration started before 0.1.26, while its time lasts), the potions
    // it carries and its trophies.
    const players = fighters.map((/** @type {any} */ fighter) => {
      const kit = fightPotions(fighter.left, fighter.healBelow ?? content.potionUse?.healBelow, content);
      /** @type {Record<string, number>} */
      const on = {};
      for (const [kind, window] of Object.entries(fighter.windows)) {
        const bonus = windowBonus(window, fights.length, event.t);
        if (bonus > 0) on[kind] = bonus;
      }
      for (const kind of Object.keys(on)) fighter.buffFights[kind] = (fighter.buffFights[kind] ?? 0) + 1;
      return fightingPlayer({ unit: fighter.unit, character: fighter.character, equipped: fighter.worn, name: fighter.name, area, hp: fighter.hp, mana: fighter.mana, on, kit, trophies: fighter.trophies }, content);
    });
    const ally = players[fighters.indexOf(me)];
    const fighting = mates.filter((mate) => !mate.out);
    const allies = [...players, ...fighting.map((mate) => ({ ...mate.unit, hp: mate.hp }))];
    const fight = simulateFight({ allies, enemies, rng, content, record: !brief, trait: area.trait });
    const hpBefore = me.hp;
    // The character's mana as the fight began (full, or what it brought,
    // never more than its most, as combat.js starts it).
    const manaBefore = Math.min(ally.maxMana ?? 0, me.mana ?? ally.maxMana ?? 0);
    // What the fight left each one: its HP, and a player's mana, which the
    // next fight starts from (1220 B), where the fight counted it.
    /** @param {Record<string, any>} one */
    const leftOf = (one) => /** @type {Record<string, any>} */ (fight.units.find((unit) => unit.id === one.unit.id));
    const manaAfter = leftOf(me).mana;
    for (const fighter of fighters) {
      fighter.hp = leftOf(fighter).hp;
      fighter.mana = leftOf(fighter).mana ?? fighter.mana;
    }
    for (const mate of fighting) mate.hp = Math.max(0, leftOf(mate).hp);
    // A potion drunk is the one player's that drank it (combat.js:
    // `drinkers`): on a trip each takes its own along, the members too since
    // 20.11.2026 (parties.js), so two may carry the same potion. Before, only
    // the leader's went, and the first player carrying it paid for it.
    fight.drunk.forEach((/** @type {string} */ id, /** @type {number} */ index) => {
      const drinker = fighters.find((/** @type {any} */ fighter) => fighter.unit.id === fight.drinkers[index]) ?? me;
      drinker.left[id] = (drinker.left[id] ?? 0) - 1;
      drinker.potionsUsed[id] = (drinker.potionsUsed[id] ?? 0) + 1;
    });

    // Every fight keeps what its playback needs: the sides and the events.
    /** @type {Record<string, any>} */
    const summary = {
      index: fights.length,
      t: event.t,
      elite: encounter.elite,
      champion: encounter.champion ?? false,
      tough: encounter.tough ?? false,
      ...(meeting && { wanted: true }),
      ...(quarry && { quarry: true }),
      enemies: enemies.map((/** @type {Record<string, any>} */ enemy) => ({ name: enemy.name, level: enemy.level, monsterId: enemy.monsterId })),
      won: fight.won,
      hpBefore,
      hpAfter: me.hp,
      // The character's mana as the fight began and as it ended, before the
      // rest (1220 B), where the fight counted it.
      ...(manaAfter !== undefined && { manaBefore, manaAfter }),
      xp: 0,
      gold: 0,
      materials: {},
      chests: [],
      // Talia Systemu's cards the creatures left, with `cards` only.
      ...(cardRng && { cards: /** @type {string[]} */ ([]) }),
      recovered: 0,
      ...(!brief && {
        allies: allies.map((unit) => combatantView(unit, enemies[0].level, content)),
        enemiesView: enemies.map((/** @type {Record<string, any>} */ enemy) => combatantView(enemy, ally, content)),
        events: fight.events,
      }),
    };
    fights.push(summary);

    // The fight the report opens with: the one that ended the hunt, otherwise
    // the wanted's, the champion, an elite fight, then a demanding one,
    // otherwise the toughest group.
    const score =
      fight.won === false
        ? 4e9
        : (meeting ? 3.5e9 : encounter.champion ? 3e9 : encounter.elite ? 2e9 : encounter.tough ? 1e9 : 0) + enemies.reduce((/** @type {number} */ sum, /** @type {Record<string, any>} */ e) => sum + e.maxHp, 0);
    if (!key || score > key.score) key = { score, index: summary.index };

    const enemyList = enemies.map((/** @type {Record<string, any>} */ enemy) => word(content, '{name} (poz. {level})', { name: enemy.name, level: enemy.level })).join(', ');
    const start = encounter.champion ? 'championStart' : encounter.elite ? 'eliteStart' : encounter.tough ? 'toughStart' : 'fightStart';
    const lines = [meeting ? told(say(rules.texts, 'meet', step, { enemies: enemyList })) : say(texts, start, step, { enemies: enemyList })];
    for (const mate of fighting.filter((one) => one.hp <= 0)) {
      mate.out = true;
      lines.push(say(texts, 'companionDown', step, { name: mate.unit.name }));
    }

    // The rest after a fight the exploration goes on from: a share of the
    // missing HP back, and a player's of the missing mana (restedMana, up to
    // the most it fought with).
    const rest = () => {
      fighters.forEach((/** @type {Record<string, any>} */ fighter, /** @type {number} */ index) => {
        const back = Math.round((fighter.unit.maxHp - fighter.hp) * Math.min(1, fighter.unit.recovery + pace.restBonus));
        if (fighter === me) summary.recovered = back;
        fighter.hp += back;
        fighter.mana = restedMana(fighter.mana, players[index].maxMana ?? 0, content, area.trait);
      });
      for (const mate of fighting.filter((one) => !one.out)) mate.hp += Math.round((mate.unit.maxHp - mate.hp) * Math.min(1, mate.unit.recovery + pace.restBonus));
    };

    if (fight.won === true) {
      let fightXp = 0;
      const goldBefore = fightGold;
      for (const enemy of enemies) {
        // The wanted pays as an elite.
        const monster = meeting ? { ...content.monstersById[enemy.monsterId], elite: true } : content.monstersById[enemy.monsterId];
        fightXp +=
          monsterXp(monster, enemy.level, content) * enemy.groupFactor * lowLevelMultiplier(reached.level, enemy.level, content);
        const rank = monster.champion ? rewards.championGoldMultiplier : monster.elite ? rewards.eliteGoldMultiplier : 1;
        const goldFactor = rank * enemy.groupFactor * share * (1 + pace.lengthBonus) * blessedBy('gold', fights.length - 1) * seatGold * cardsGold * mealGold * hardGold * weekGold * late * huntGold * bannerShare * signShare;
        fightGold += rewards.goldPerLevel * enemy.level * monster.reward.gold * lootRng.float(0.5, 1.5) * goldFactor;
        const weight = enemy.groupFactor * share * (encounter.tough ? rewards.toughDropMultiplier : 1) * moreMaterials * late * bannerShare * signShare;
        summary.materials = addCounts(summary.materials, materialDrops(enemy.monsterId, enemy.level, weight, lootRng, content, null, seat?.materials ?? 0));
        // A card of the creature (874 A), not of the wanted's target nor
        // twice of one creature in an exploration.
        const card = cardRng && !meeting ? cardDrop(enemy.monsterId, cardRng, { maxed: cards.maxed, back: cards.back, complete: cards.complete, found: cardsFound, more: fed.cards }, content) : null;
        if (card === PACK) {
          summary.packs = (summary.packs ?? 0) + 1;
          packsFound += 1;
        } else if (card) {
          summary.cards.push(card);
          cardsFound.push(card);
        }
      }
      // And once for the fight, but the wanted's, a card of a creature of a
      // lower land (902 B): one the character has not got first, none at its
      // top level before the collection is complete (pickCard), none it found
      // on this exploration.
      const lower = cardRng && !meeting ? cardFrom(lowerCards, cardRng, { chance: content.cards.drops.lower * (1 + fed.cards), owned: cards.owned, maxed: cards.maxed, back: cards.back, complete: cards.complete, found: cardsFound }, content) : null;
      if (lower === PACK) {
        summary.packs = (summary.packs ?? 0) + 1;
        packsFound += 1;
      } else if (lower) {
        summary.cards.push(lower);
        cardsFound.push(lower);
      }
      materials = addCounts(materials, summary.materials);
      // A character without a weapon, and with none found yet, finds a chest
      // with one of its class right after its first won fight (randomItem
      // gives a weapon while none is found). A beaten elite leaves a chest,
      // often with a rarer item, and a beaten champion sometimes one with an
      // epic or rarer item.
      /** @type {[Item, string | null][]} */
      const chests = [];
      if (!filled.has('weapon')) {
        const weapon = randomItem(enemies[0].level, lootRng, content, first ? { ...loot, rarityId: content.rarities[0].id } : blessedLoot(loot, fights.length - 1));
        chests.push([weapon, 'firstChest']);
      }
      if (encounter.elite) {
        chests.push([randomItem(enemies[0].level, lootRng, content, blessedLoot({ ...loot, rarityBonus: rewards.eliteRarityBonus * rarer }, fights.length - 1)), 'eliteChest']);
      }
      if (encounter.champion && lootRng.chance(weekChance(rewards.championItemChance, week, 'items'))) {
        const rarityId = championItemRarity(enemies[0].level, lootRng, content);
        chests.push([randomItem(enemies[0].level, lootRng, content, { ...loot, rarityId }), 'championChest']);
      }
      // A beaten outlaw leaves a rarer item, and a variant its trophy.
      const spoils = meeting && own && sought.kind === 'outlaw' ? randomItem(enemies[0].level, lootRng, content, { ...loot, rarityId: wantedLootRarity(lootRng, content) }) : null;
      if (spoils) chests.push([spoils, null]);
      const trophy = meeting && own && sought.trophy ? { [sought.trophy]: 1 } : null;
      if (meeting && own) sighting.beaten = true;
      for (const [item] of chests) summary.chests.push(take(item));
      summary.xp = Math.round(fightXp * (1 + tuning.soloXpBonus) * share * (1 + pace.lengthBonus) * partyXp * blessedBy('xp', fights.length - 1) * seatXp * cardsXp * mealXp * hardXp * weekXp);
      summary.gold = Math.round(fightGold) - Math.round(goldBefore);
      xp += summary.xp;
      reached = gainXp(reached.level, reached.xp, summary.xp, (level) => xpToNext(level, content), maxLevel);
      gold += summary.gold;
      rest();

      lines.push(say(texts, 'victory', step), word(content, 'HP: {before} → {after}. +{xp} XP, +{gold} złota.', { before: hpBefore, after: summary.hpAfter, xp: summary.xp, gold: summary.gold }));
      if (Object.keys(summary.materials).length > 0) {
        lines.push(say(texts, 'materials', step, { materials: materialsText(summary.materials, content) }));
      }
      for (const card of summary.cards ?? []) lines.push(cardDropText(card, step, content, card === lower ? 'lower' : 'drop'));
      for (let pack = 0; pack < (summary.packs ?? 0); pack += 1) lines.push(packDropText(step + pack, content));
      for (const [item, text] of chests) lines.push(text ? say(texts, text, step, { item: itemName(item, content) }) : say(rules.texts, 'loot', step, { item: itemName(item, content) }));
      if (trophy) {
        summary.materials = addCounts(summary.materials, trophy);
        materials = addCounts(materials, trophy);
        lines.push(say(rules.texts, 'trophy', step, { material: materialsText(trophy, content) }));
      }
      if (meeting && own) lines.push(told(say(rules.texts, 'won', step)));
      if (summary.recovered > 0) lines.push(say(texts, 'recover', step, { hp: summary.recovered }));
      entries.push({ t: event.t, type: 'fight', fight: summary.index, text: lines.join(' ') });
      continue;
    }

    // A draw, as nobody could finish the fight (combat.js, standstill):
    // nothing for it, and after a rest the exploration goes on. Until
    // 27.12.2026 a fight ended after 300 moves and the party went home.
    if (fight.won === null) {
      rest();
      lines.push(say(texts, 'draw', step, { target: me.unit.name }));
      if (summary.recovered > 0) lines.push(say(texts, 'recover', step, { hp: summary.recovered }));
      entries.push({ t: event.t, type: 'fight', fight: summary.index, text: lines.join(' ') });
      continue;
    }

    result = (encounter.elite || encounter.champion || meeting) && area.safe ? 'escaped' : 'fainted';
    for (const fighter of fighters) fighter.hp = Math.max(1, Math.round(fighter.unit.maxHp * tuning.hpAfterFaint));
    lines.push(say(texts, result === 'fainted' ? 'defeat' : 'escape', step, { target: me.unit.name }));
    endedAt = event.t;
    summary.hpAfter = me.hp;
    entries.push({ t: event.t, type: 'fight', fight: summary.index, text: lines.join(' ') });
    break;
  }

  // On the way the character also gathers a little of the region's resources:
  // a steady amount for the time explored, at the place's middle level, so
  // the camp does not wait for lucky finds; with the meal's, the side
  // Siła's and the week's share of them, as the finds'.
  const gatheredTotal = rewards.gatherPerLevelHour * ((area.minLevel + area.maxLevel) / 2) * (endedAt / 3600000) * (1 + fed.resources) * spareResources * weekResources * late;
  if (gatheredTotal >= 0.5) {
    const gathered = resourceBundle(area, gatheredTotal);
    for (const [id, amount] of gathered) resources[id] = (resources[id] ?? 0) + amount;
    const list = gathered.map(([id, amount]) => `${nameInText(content.resourcesById[id].name, content)} +${amount}`).join(', ');
    entries.push({ t: endedAt, type: 'gather', text: say(texts, 'gathered', timeline.length, { resources: list }) });
  }

  return {
    areaId,
    minutes,
    result,
    xp,
    gold,
    resources,
    materials,
    timePoints,
    items,
    // Talia Systemu's cards the creatures left (cards.js), with `cards` only,
    // and the collection's bonus, for the report's line.
    ...(cardRng && { cards: cardsFound }),
    // And the packs of cards found instead of a card, with `cards` only.
    ...(packsFound > 0 && { packs: packsFound }),
    ...((cardsXp > 1 || cardsGold > 1) && { cardsBonus: { xp: cards?.xp ?? 0, gold: cards?.gold ?? 0 } }),
    // The meal's bonus, for the report's line.
    ...(meal && { meal }),
    // And the other bonuses it set out with, for their lines: the Siedziba
    // Gildii's, the share of its guild's banner over the land, the kind of
    // the Ołtarz's blessing (its fights in blessingFights), the mount trained
    // for a fight and the Bractwo Łowców's share more materials.
    ...(['xp', 'gold', 'rarity', 'materials', 'classXp'].some((kind) => seat?.[kind] > 0) && { seat }),
    ...(bannerShare > 1 && { banner }),
    ...(signShare > 1 && { sign }),
    ...(blessing && { blessingKind: blessing.kind }),
    ...(character.riding && { riding: character.riding }),
    ...(materialsMore > 0 && { materialsMore }),
    ...(bags > 0 && { bags }),
    hpStart,
    hpEnd: me.hp,
    maxHp: me.unit.maxHp,
    // The fights it was to have, a lost one ending it sooner, for
    // the Wieści z wyprawy (hunt-news.js): „walka 3 z 6” tells nothing of
    // how it ends.
    plannedFights: fightCount,
    // The mana the exploration ends with, for an event's fight at its end
    // (events.js, party-events.js); none while nothing spent any (full).
    ...(me.mana !== null && { manaEnd: me.mana }),
    fights,
    entries,
    keyFight: key && { index: key.index },
    potionsUsed: me.potionsUsed,
    buffFights: me.buffFights,
    // The fights the Ołtarz's blessing worked in.
    blessingFights: blessing ? Math.min(fights.length, blessing.fights) : 0,
    // The wanted poster's target: met on the way, and beaten (of a poster of
    // the character's own).
    ...(own && { wanted: { id: sought.id, ...sighting } }),
    // A Trudna wyprawa, or a Piekielna, for the report's line.
    ...(harder && (hard === 'hell' ? { hell: true } : { hard: true })),
    // The week it set out in, for its event's fight and the report's line
    // (weeks.js).
    ...(week && { week }),
    // The companions at the end: their HP and whether they fell on the way;
    // the party's players too, a player's mana as the character's (manaEnd).
    ...(companions.length > 0 && {
      companions: mates.filter((mate) => !friends.includes(mate)).map((mate) => ({ id: mate.id, name: mate.unit.name, hpEnd: mate.hp, maxHp: mate.unit.maxHp, fainted: mate.out })),
    }),
    ...(friends.length > 0 && { partners: friends.map((/** @type {any} */ mate) => ({ id: mate.id, name: mate.unit.name, hpEnd: mate.hp, maxHp: mate.unit.maxHp, fainted: mate.out })) }),
    ...(roster && { partners: fighters.filter((/** @type {any} */ fighter) => fighter !== me).map((/** @type {any} */ fighter) => ({ id: fighter.id, name: fighter.unit.name, hpEnd: fighter.hp, ...(fighter.mana !== null && { manaEnd: fighter.mana }), maxHp: fighter.unit.maxHp, fainted: false })) }),
  };
}

// The HP with which one who went stands in a fight after the exploration (an
// event's, a party event's): the share it had left then, `hpEnd` of `maxHp`,
// of the most it has now. In points, a change of everyone's HP while the
// exploration waited for its claim left them wounded (0.8.91: the companions
// of the 200th level with 45% of their HP). Points alone, kept without their
// most, stay points.
/**
 * @param {{ hpEnd: number, maxHp?: number }} end
 * @param {{ maxHp: number }} unit
 * @returns {number}
 */
export const hpKept = ({ hpEnd, maxHp }, unit) => Math.max(1, Math.min(unit.maxHp, maxHp ? Math.round((unit.maxHp * hpEnd) / maxHp) : hpEnd));

// A faint loses the whole exploration (651 C; the author: „ma być 0
// czegokolwiek + kara”): its XP, gold, resources, materials, items, herbs
// and the Time Points of its finds, and a wanted poster's target beaten on
// the way. The XP penalty comes on top of that (applyHunt). The fights stay
// in the report as they went, without their chests; the potions drunk, the
// blessing's fights and an event's price stay spent, and a companion who
// fell is wounded as before. With the oak's Ocalone łupy (3369) the share
// `keep` of the gold, the resources and the materials is left, and each
// item with that chance, drawn by `seed`.
/**
 * @param {Hunt} hunt
 * @param {{ keep?: number, seed?: string }} [saved]
 */
export function faintForfeit(hunt, { keep = 0, seed = '' } = {}) {
  if (hunt.result !== 'fainted') return hunt;
  const rng = createRng(`${seed}:saved`);
  /** @param {Record<string, number> | undefined} counts */
  const share = (counts) => Object.fromEntries(Object.entries(counts ?? {}).map(([id, count]) => [id, Math.floor(count * keep)]).filter(([, count]) => Number(count) > 0));
  return {
    ...hunt,
    forfeit: true,
    ...(keep > 0 && { kept: true }),
    xp: 0,
    gold: Math.round(hunt.gold * keep),
    resources: share(hunt.resources),
    materials: share(hunt.materials),
    timePoints: 0,
    items: hunt.items.filter(() => keep > 0 && rng.chance(keep)),
    herbs: {},
    ...(hunt.cards && { cards: [] }),
    ...(hunt.packs && { packs: 0 }),
    fights: hunt.fights.map((/** @type {Record<string, any>} */ fight) => ({ ...fight, chests: [], ...(fight.cards && { cards: [] }), ...(fight.packs && { packs: 0 }) })),
    ...(hunt.wanted && { wanted: { ...hunt.wanted, beaten: false } }),
  };
}

// Applies the hunt's XP to the character. Solo, all of the combat contribution
// is the player's, so class XP equals the XP from fights. Fainting costs only
// character XP, never a level, and never class XP. The class waits at its
// first evolution level while the skills are not ready for it (the second
// path and the Skill Points) and then until the evolution is chosen, and
// after it at the next evolution level while a Skill Point is left
// (evolutionBlock); its XP adds up there until then. `evolutionGate: false`
// lets the progression simulator measure a skill alone, past the level where
// a player would need a second one. `heal: false`: a new level heals nothing
// now, as for a character away on an exploration, whose report settles its
// HP (the Labirynt, a party event), so the System lines say nothing of a
// heal either (the code review, 13.11.2026). `cultivation`: the level of
// the character's Kultywacja and its share more character XP
// (cultivationBonus in cultivation.js), on an exploration's XP, alone or on
// a Drużyna's trip; the class gets the XP as it is, with the share more of
// the Laboratorium Gildii's Szkolenie the exploration set out with
// (`hunt.seat.classXp`, guild-laboratory.js) and `yard`'s, the level of the
// Warownia's Plac treningowy and its share more class XP (yardClassXp in
// fortress.js, 1493), the two added. `characterXp` tells the character's,
// `classXpGain` the class's, and `cultivation` and `yard` the shares' XP,
// for the report's lines.
/**
 * @param {Character} character
 * @param {Hunt} hunt
 * @param {Content} content
 * @param {{ evolutionGate?: any, faintShare?: any, heal?: boolean, cultivation?: { level: number, share: number } | null, yard?: { level: number, share: number } | null }} [options3]
 */
export function applyHunt(character, hunt, content, { evolutionGate = true, faintShare = 1, heal = true, cultivation = null, yard = null } = {}) {
  const maxLevel = content.balance.progression.maxLevel;
  const characterXp = cultivation && cultivation.share > 0 ? Math.round(hunt.xp * (1 + cultivation.share)) : hunt.xp;
  const guildShare = hunt.seat?.classXp > 0 ? hunt.seat.classXp : 0;
  const yardShare = yard && yard.share > 0 ? yard.share : 0;
  const classXpGain = guildShare + yardShare > 0 ? Math.round(hunt.xp * (1 + guildShare + yardShare)) : hunt.xp;
  const yardXp = Math.round(hunt.xp * yardShare);
  const next = gainXp(character.level, character.xp, characterXp, (level) => xpToNext(level, content), maxLevel);
  const { next: nextClass, wait } = classGain(character, classXpGain, content, evolutionGate);
  const penalty = hunt.result === 'fainted' ? faintPenalty(next.level, next.xp, content, faintShare) : 0;

  const messages = levelUpMessages(character, { level: next.level, classLevel: nextClass.level, heal }, content);
  if (wait) messages.push(wait);
  if (penalty > 0) messages.push(say(content.texts, 'faintPenalty', 0, { xp: penalty }));
  // Every level brings Time Points, and so do the time shards found.
  const time = content.balance.timePoints;
  const levels = next.level - character.level;
  const classLevels = nextClass.level - character.classLevel;

  return {
    level: next.level,
    xp: next.xp - penalty,
    classLevel: nextClass.level,
    classXp: nextClass.xp,
    penalty,
    // A new level of either kind heals fully (hpAfterHunt).
    levelled: levels > 0 || classLevels > 0,
    timePoints: time.perLevel * levels + time.perClassLevel * classLevels + (hunt.timePoints ?? 0),
    messages,
    characterXp,
    classXpGain,
    ...(characterXp > hunt.xp && cultivation && { cultivation: { level: cultivation.level, share: cultivation.share, xp: characterXp - hunt.xp } }),
    ...(yardXp > 0 && yard && { yard: { level: yard.level, share: yardShare, xp: yardXp } }),
  };
}

// The class's part of a gain of XP: up to its evolution level while it waits
// there (evolutionBlock), its XP adding up, with the System line saying so
// when it had XP for a level past it (`wait`).
/**
 * @param {Character} character
 * @param {number} xp
 * @param {Content} content
 * @param {any} [evolutionGate]
 */
function classGain(character, xp, content, evolutionGate = true) {
  const maxLevel = content.balance.progression.maxLevel;
  const block = evolutionGate ? evolutionBlock(character, content) : null;
  const waits = Boolean(block);
  const evolution = block?.level ?? maxLevel;
  const toNextClass = (/** @type {number} */ level) => classXpToNext(level, content);
  const next = gainXp(character.classLevel, character.classXp, xp, toNextClass, waits ? evolution : maxLevel, waits);
  const held = waits && gainXp(character.classLevel, character.classXp, xp, toNextClass, maxLevel).level > next.level;
  const waitText = /** @type {Record<string, string>} */ ({ second_path: 'classWaitsPath', skill_points: 'classWaitsPoints', evolve: 'classWaitsEvolution' })[/** @type {string} */ (block?.code)];
  return { next, wait: held ? say(content.texts, waitText, 0, { className: classNameOf(character, content), level: evolution }) : null };
}

// Class XP alone, as the Warownia's Plac treningowy gives it (fortress.js):
// the class's new levels with their Time Points and System lines, as after
// an exploration, without the character's XP.
/**
 * @param {Character} character
 * @param {number} xp
 * @param {Content} content
 */
export function applyClassXp(character, xp, content) {
  const { next, wait } = classGain(character, xp, content);
  const messages = levelUpMessages(character, { level: character.level, classLevel: next.level, heal: false }, content);
  if (wait) messages.push(wait);
  const classLevels = next.level - character.classLevel;
  return { classLevel: next.level, classXp: next.xp, timePoints: content.balance.timePoints.perClassLevel * classLevels, levelled: classLevels > 0, messages };
}

// The System lines of new character and class levels, one gain to a line
// (the author: "taki format będziemy stosować. Czytelniejszy."): the levels
// reached, then the free points, Time Points and Skill Points of all of them
// together, then the heal (`heal`: not for the Plac treningowy's training,
// which does not heal), and last what the new levels open. Before the Stats
// screen opens, the line with the points says when they can be spent.
/**
 * @param {Character} character
 * @param {{ level: number, classLevel?: any, heal?: any }} options1
 * @param {Content} content
 */
export function levelUpMessages(character, { level, classLevel = character.classLevel, heal = true }, content) {
  const levels = level - character.level;
  const classLevels = classLevel - character.classLevel;
  if (levels <= 0 && classLevels <= 0) return [];
  const { texts } = content;
  // The points the levels give (pointSources in stats.js).
  const earned = { before: pointSources(character, content), now: pointSources({ ...character, level, classLevel }, content) };
  const time = content.balance.timePoints;
  const unlockLevel = content.unlocksById.stats.level;
  // Skill Points come with each class level from the one the skills open at,
  // and after the evolution with those it adds; the class goes by its
  // evolution's name (the code review: both left the evolution out).
  const { evolution } = character;
  const skillGain = skillPoints({ classLevel, evolution }, content).earned - skillPoints({ classLevel: character.classLevel, evolution }, content).earned;
  const messages = [];
  if (levels > 0) messages.push(say(texts, 'levelUp', 0, { level }));
  if (classLevels > 0) messages.push(say(texts, 'classLevelUp', 0, { className: classNameOf(character, content), level: classLevel }));
  // Where the class's levels give no points, they give its main stats by
  // themselves (computeStats).
  if (classLevels > 0 && earned.now.class === 0) {
    const [before, after] = [character.classLevel, classLevel].map((at) => computeStats({ ...character, classLevel: at }, [], content).sources);
    const grown = content.statIds.filter((/** @type {string} */ stat) => after[stat].class > before[stat].class).map((/** @type {string} */ stat) => `${content.statsById[stat].name} +${after[stat].class - before[stat].class}`);
    if (grown.length > 0) messages.push(say(texts, 'classStatsGained', 0, { stats: grown.join(', ') }));
  }
  const points = earned.now.total - earned.before.total;
  if (points > 0) {
    // In the simplified mode they go out by the class at once, and with
    // „Rozdawaj punkty automatycznie” (`simple` and `autoPoints`,
    // engineCharacter on the server; 1692 B).
    messages.push(say(texts, level < unlockLevel ? 'statPointsWaiting' : character.simple || character.autoPoints ? 'statPointsAuto' : 'statPointsGained', 0, { points, unlockLevel }));
  }
  messages.push(say(texts, 'timePointsGained', 0, { time: time.perLevel * levels + time.perClassLevel * classLevels }));
  if (skillGain > 0) messages.push(say(texts, 'skillPoints', 0, { points: skillGain }));
  if (heal) messages.push(say(texts, character.appearance === 'female' ? 'levelHealFemale' : 'levelHeal', 0, {}));
  for (let at = character.level + 1; at <= level; at++) messages.push(...unlockMessages(at, content, character.kept));
  for (let at = character.classLevel + 1; at <= classLevel; at++) messages.push(...classUnlockMessages(at, content, character.kept));
  return messages;
}

// HP when the report is claimed: a new character or class level heals the
// character fully at its new level, with the gear it wears then (and will
// refill mana once something spends it); otherwise what the exploration left.
/**
 * @param {{ character: Character, applied: Record<string, any>, hunt: Hunt, equipped: Item[], name: string }} options
 * @param {Content} content
 */
export function hpAfterHunt({ character, applied, hunt, equipped, name }, content) {
  if (!applied.levelled) return hunt.hpEnd;
  const levelled = { ...character, level: applied.level, xp: applied.xp, classLevel: applied.classLevel, classXp: applied.classXp };
  return playerCombatant({ character: levelled, equipped, name }, content).maxHp;
}

// "Zużyte mikstury: 2 × Mniejsza mikstura leczenia." and the fights each
// kind of potion for a time worked in, or nothing for an exploration without
// potions.
/**
 * @param {Hunt} hunt
 * @param {Content} content
 */
function potionsLines(hunt, content) {
  const texts = content.potionUse?.texts;
  const used = Object.entries(hunt.potionsUsed ?? {}).filter(([id]) => content.potionsById[id]);
  const lines = [];
  if (used.length > 0) lines.push(say(texts, 'used', 0, { potions: used.map(([id, count]) => `${count} × ${content.potionsById[id].name}`).join(', ') }));
  for (const kind of TIMED_KINDS) {
    const fights = hunt.buffFights?.[kind] ?? 0;
    if (fights > 0) lines.push(say(texts, `${kind}Fights`, 0, { fights, all: hunt.fights.length }));
  }
  return lines;
}

// The System's line of an exploration under the Znak dnia (1583,
// day-signs.js), where it brought gold or materials; null otherwise.
/**
 * @param {Hunt} hunt
 * @param {Content} content
 */
function signLine(hunt, content) {
  if (!(hunt.sign > 0) || !content.daySigns || !(hunt.gold > 0 || Object.keys(hunt.materials ?? {}).length > 0)) return null;
  return content.daySigns.texts.report.replace('{bonus}', decimalText(Math.round(hunt.sign * 1000) / 10, content));
}

// The report's line of the Ołtarz Systemu's blessing the exploration set
// out with (fortress.js): its name, as the Ołtarz offers it, and the fights
// it worked in, as the potions' lines ("Błogosławieństwo Ołtarza Systemu
// (+10% XP) działało w walkach: 3 z 6."); null without one.
/**
 * @param {Hunt} hunt
 * @param {Content} content
 * @returns {string | null}
 */
function blessingLine(hunt, content) {
  if (!hunt.blessingKind || !(hunt.blessingFights > 0)) return null;
  const altar = content.buildings.find((/** @type {Record<string, any>} */ building) => building.effect.kind === 'blessing');
  /** @type {{ id: string, name: string }[]} */
  const blessings = altar?.blessings?.filter((/** @type {{ id: string }} */ one) => blesses({ kind: hunt.blessingKind }, one.id)) ?? [];
  return blessings.length > 0 ? say(content.texts, 'blessingFights', 0, { blessing: blessings.map((one) => one.name).join(', '), fights: hunt.blessingFights, all: hunt.fights.length }) : null;
}

// The report's line of the mount that helped the character in the fights
// (stable.js), and how much ("Wierzchowiec bojowy: +10% zadawanych i −10%
// otrzymywanych obrażeń."); null without one.
/**
 * @param {Hunt} hunt
 * @param {Content} content
 * @returns {string | null}
 */
function mountLine(hunt, content) {
  const { id, damage = 0, taken = 0 } = hunt.riding ?? {};
  const mount = content.settlement?.stable?.kinds?.find((/** @type {{ id: string }} */ one) => one.id === id);
  if (!mount) return null;
  const percent = (/** @type {number} */ share) => decimalText(Math.round(share * 1000) / 10, content);
  return say(content.texts, 'mountFights', 0, { mount: mount.name, damage: percent(damage), taken: percent(taken) });
}

// The report's line of the Bractwo Łowców's share more materials from the
// creatures (591 B, materialDrops), where they left some ("Bractwo Łowców:
// +10% materiałów ze stworów."); null otherwise.
/**
 * @param {Hunt} hunt
 * @param {Content} content
 * @returns {string | null}
 */
function huntersLine(hunt, content) {
  if (!(hunt.materialsMore > 0) || Object.keys(hunt.materials ?? {}).length === 0) return null;
  const id = content.settlement?.brotherhoodPerks?.materialDrops?.brotherhood;
  const brotherhood = content.settlement?.brotherhoods?.find((/** @type {{ id: string }} */ one) => one.id === id);
  if (!brotherhood) return null;
  return say(content.texts, 'brotherhoodMaterials', 0, { brotherhood: brotherhood.name, value: decimalText(Math.round(hunt.materialsMore * 1000) / 10, content) });
}

// `autoEquipped`: indices of the finds that went straight into empty slots.
// `overflow`: what the scrapper bought because the bag was full
// ({ capacity, count, gold, sold: indices of the finds among them }).
/**
 * @param {{ hunt: Hunt, applied: Record<string, any>, character: Character, areaId: string, startedAt: number, endsAt: number, autoEquipped?: number[], overflow?: any }} options
 * @param {Content} content
 */
export function huntReport({ hunt, applied, character, areaId, startedAt, endsAt, autoEquipped = [], overflow = null }, content) {
  const area = content.areasById[areaId];
  const best = hunt.items.reduce(
    (/** @type {Record<string, any>} */ top, /** @type {Item} */ item) => (top === null || itemRank(item, content) > itemRank(top, content) ? item : top),
    null,
  );
  return {
    kind: 'hunt',
    areaId,
    areaName: area.name,
    regionId: area.regionId,
    regionName: area.regionName,
    minutes: hunt.minutes,
    startedAt,
    endsAt,
    result: hunt.result,
    resultText: content.texts.result[hunt.result],
    ...(hunt.hard && { hard: true }),
    ...(hunt.hell && { hell: true }),
    summary: {
      // A faint loses all the exploration brought (faintForfeit), said in
      // a line.
      ...(hunt.forfeit && { forfeit: say(content.texts, hunt.kept ? 'faintKept' : 'faintForfeit', 0, {}), ...(hunt.kept && { kept: true }) }),
      // Fights give the same XP to the character and the class (solo), the
      // character's with its Kultywacja's share more and the class's with
      // the Laboratorium's Szkolenie's (applyHunt); the fainting penalty
      // takes only character XP.
      xp: applied.characterXp ?? hunt.xp,
      classXp: applied.classXpGain ?? hunt.xp,
      penalty: applied.penalty,
      gold: hunt.gold,
      resources: hunt.resources,
      timePoints: applied.timePoints,
      fights: hunt.fights.length,
      itemsFound: hunt.items.length,
      bestFind: best && itemView(best, content),
      materials: Object.entries(hunt.materials ?? {}).map(([key, count]) => materialView(key, count, content)),
      levelBefore: character.level,
      levelAfter: applied.level,
      classLevelBefore: character.classLevel,
      classLevelAfter: applied.classLevel,
      // Where the character and its class stand after it, for the bars on
      // the report's top (1582): the XP of the level reached and what the
      // next level needs, null at the highest level.
      xpAfter: applied.xp,
      xpNext: applied.level >= content.balance.progression.maxLevel ? null : xpToNext(applied.level, content),
      classXpAfter: applied.classXp,
      classXpNext: applied.classLevel >= content.balance.progression.maxLevel ? null : classXpToNext(applied.classLevel, content),
      hpStart: hunt.hpStart,
      hpEnd: hunt.hpEnd,
      maxHp: hunt.maxHp,
      // The potions drunk in the fights and the fights a speed potion sped
      // up (potions.js), each told in a line.
      potions: potionsLines(hunt, content),
    },
    system: [
      ...applied.messages,
      ...autoEquipped.map((index, i) => {
        const item = hunt.items[index];
        return say(content.texts, 'autoEquip', i, { item: itemName(item, content), slot: content.slotsById[item.slot].name });
      }),
      ...(overflow && overflow.count > 0 ? [say(content.texts, 'bagOverflow', 0, overflow)] : []),
      // The week it set out in, where its effects changed the result
      // ("Tydzień Kuny: +5% złota z walk.", weeks.js), the guild's
      // buildings, its Opiekun and its banner over the land, where theirs did
      // (guild-seat.js, guild-lands.js), Talia Systemu's collection, where
      // its bonus did (cards.js), the meal eaten before it set out
      // (cooking.js), the Ołtarz's blessing and the Bractwo Łowców (a
      // player, 24.11.2026: „nie ma ujęte za budynki gildii”).
      ...[
        weekLine(hunt, content),
        ...omenLines(hunt, content),
        laboratoryLine(hunt, content),
        keeperLine(hunt, content),
        bannerLine(hunt, content),
        signLine(hunt, content),
        cardBonusLine(hunt, content),
        // The Kultywacja's share more character XP (cultivation.js).
        applied.cultivation && say(content.texts, 'cultivationBonus', 0, { level: applied.cultivation.level, share: Math.round(applied.cultivation.share * 1000) / 10, xp: applied.cultivation.xp }),
        // The Plac treningowy's share more class XP (1493).
        applied.yard && say(content.texts, 'yardClassXp', 0, { level: applied.yard.level, share: Math.round(applied.yard.share * 1000) / 10, xp: applied.yard.xp }),
        mealLine(hunt, content),
        // The second dish of the oak's privilege (3369).
        hunt.meal?.side ? mealLine({ meal: hunt.meal.side }, content) : null,
        mountLine(hunt, content),
        blessingLine(hunt, content),
        huntersLine(hunt, content),
        // The oak's Pełne juki (3369).
        hunt.bags > 0 && Object.keys(hunt.materials ?? {}).length > 0 && say(content.texts, 'oakBags', 0, { value: Math.round(hunt.bags * 100) }),
      ].filter(Boolean),
    ],
    items: hunt.items.map((/** @type {Item} */ item, /** @type {number} */ index) => ({
      ...itemView(item, content),
      ...(overflow?.sold.includes(index) && { sold: true }),
    })),
    fights: hunt.fights.map((/** @type {Record<string, any>} */ fight) => ({
      t: fight.t,
      elite: fight.elite,
      champion: fight.champion ?? false,
      tough: fight.tough,
      // The fight of an event at the exploration's end (events.js).
      ...(fight.event && { event: true }),
      // The fight with a wanted poster's target (wanted.js).
      ...(fight.wanted && { wanted: true }),
      won: fight.won,
      hpBefore: fight.hpBefore,
      hpAfter: fight.hpAfter,
      // The character's mana as the fight began and ended (1220 B), for the
      // report's line under the fight („Mana: 1552 → 340”, 21.11.2026).
      ...(fight.manaAfter !== undefined && { manaBefore: fight.manaBefore, manaAfter: fight.manaAfter }),
      xp: fight.xp,
      gold: fight.gold,
      materials: Object.entries(fight.materials).map(([key, count]) => materialView(key, count, content)),
      chests: fight.chests.length,
      allies: fight.allies,
      enemies: fight.enemiesView,
      events: fight.events,
    })),
    keyFight: hunt.keyFight,
    entries: hunt.entries,
    // The event at the exploration's end and the option chosen (events.js).
    event: hunt.event ?? null,
    // The potions drunk, by id (potions.js).
    potionsUsed: hunt.potionsUsed ?? {},
  };
}
