// How many creatures' materials, crafting parts, items and gems of each
// rarity flow in a day to a typical active player, source by source
// (DECISIONS.md, "Wersja 0.5.89: mniej legendarnych, mitycznych i boskich
// łupów"; the author, 1.12.2026: „Za dużo też zewsząd leci mitycznych,
// boskich a nawet legendarnych materiałów i przedmiotów”). Expected values
// worked out from the data and the engine's own rules and odds (no fights:
// the player is assumed to win what it takes on), so the numbers are the
// same on every run and quick enough for a test (test/loot-flow.test.js,
// which also checks some of them against the engine's draws).
//
// The player about character level L (ASSUMPTIONS): the days at levels L −
// 10, L − 5, L, L + 5 and L + 10 averaged (AROUND), one for each of the
// five places around L, as it levels through them; at each:
//   - its class level as the typical character's (tools/simulate.mjs), its
//     place the inner region of its level (the last one past the lands);
//   - 16 hours of explorations a day, four hours each, without seeking or
//     avoiding the elite and the champion, no meal, no week's or guild's
//     bonuses, and the day's wanted posters done on the way;
//   - every daily cap used: the Portal Materiałów and the Portal Części
//     swept 5 times at its level's stage, and a new stage won for each
//     level it gains; 15 entries a day into the Wieże, all of them won (a
//     player who climbs, as after an evolution; one at the edge of its
//     strength wins far fewer) on floors of its level; the World Boss every
//     3 days, beaten, its chest for the character's share; Kulki Systemu
//     and quests all done;
//   - an active guild: every boss of the week in the Leże falls, with the
//     Skrzynia Bestii whole (and with `--map` the Mapa za Bramą goes as for
//     the active member of tools/guild-map-sim.mjs), every threshold of the Próby Gildii reached,
//     the Kram's item bought each week, a war league won now and then; in
//     Podbój (where CONQUEST is on) the three territories with a rare
//     bonus piece, the Ołtarz Pradawnych, the Kuźnia Runiczna and the
//     Kopalnia, held every hour of the day, the bonus each day (the most
//     Podbój can bring: a hold is 24 hours, the territory then the
//     System's again till a guild beats its guardian);
//   - the Osada: two companions (one in three works in Rzemiosło), friends
//     with the residents who give materials;
//   - the Awatar Systemu digs 8 hours a day at the character's level;
//   - from the level the Chata opens at, its attic at its last level is
//     searched every week (house-attic.js);
//   - every item of the day goes to the Stół rozbiórki (its parts).
//
// The Portale beyond that day (2.12.2026; the author: „trzeba zrewidować
// Portale - czy nie dropią za dużo legendarnych, mitycznych i boskich
// materiałów i części”): the Portal Materiałów held on the stage up to the
// level whose sweeps pay the most legendary or rarer pieces (portalHeld: a
// sweep pays the highest stage won), a series from stage 1 ("Do oporu" of a
// character new to the portals, once: portalSeriesLoot), and the largest
// share of legendary or rarer pieces of a stage (portalTopStage).
//
//   node tools/loot-flow.mjs                  the four levels, every source
//   node tools/loot-flow.mjs --levels 100,300 other levels
//   node tools/loot-flow.mjs --portals        the Portale's views instead
//   node tools/loot-flow.mjs --json           the numbers as JSON
//   node tools/loot-flow.mjs --map            with the Mapa za Bramą (GUILD_MAP)
//   node tools/loot-flow.mjs --teams          with its teams instead (GUILD_TEAMS)

import { fileURLToPath } from 'node:url';
import * as engine from '../src/engine/index.js';
import { atticGoods, atticItemChance } from '../src/engine/house-attic.js';
import { loadData } from './validate-data.mjs';
import { typicalClassLevel } from './simulate.mjs';

export const LEVELS = [60, 150, 250, 400];
export const KINDS = ['materials', 'parts', 'items', 'gems'];

export const ASSUMPTIONS = {
  exploreHours: 16,
  exploreMinutes: 240,
  towerWins: 15,
  worldBossChest: 'large',
  guildMembers: 10,
  map: null,
  warItemsPerWeek: 3,
  warWeeksWon: 0.25,
  conquestHours: 24,
  companions: 2,
  miningHours: 8,
  atticLevel: 5,
  salvage: true,
};

// The Mapa za Bramą's week of an active member (tools/guild-map-sim.mjs):
// the chests of the trips it won, the second ones, and the part of the great
// chest its guild gets. Not in the day before GUILD_MAP is on in the game.
export const MAP_WEEK = { chests: 6.6, second: 2, great: 0.88 };
// And that of a member of a usual team there (GUILD_TEAMS): a trip a day, seven
// of ten won, along a road of four places; the boss in the Serce beaten six
// times of ten by those who reach it with three of their four deeds done for
// the guild (`reward`: the own rewards a week), and the part of the great
// chest the guild gets.
export const TEAMS_WEEK = { chests: 3.8, second: 1, great: 0.8, reward: 0.52 };

const empty = () => Object.fromEntries(KINDS.map((kind) => [kind, {}]));

/**
 * @param {Record<string, number>} into
 * @param {string} rarity
 * @param {number} count
 */
function add(into, rarity, count) {
  if (count > 0) into[rarity] = (into[rarity] ?? 0) + count;
}

/**
 * @param {Record<string, number>} into
 * @param {Record<string, number>} odds
 * @param {number} count
 */
function addOdds(into, odds, count) {
  for (const [rarity, share] of Object.entries(odds)) add(into, rarity, share * count);
}

// Weights { id: weight } as shares that add up to 1.
/** @param {Record<string, number>} weights */
function shares(weights) {
  const total = Object.values(weights).reduce((sum, weight) => sum + weight, 0);
  return Object.fromEntries(Object.entries(weights).map(([id, weight]) => [id, total > 0 ? weight / total : 0]));
}

// hunt.js's byMinutes: a value of [minutes, value] pairs, along the
// logarithm of the time between two pairs.
function byMinutes(pairs, minutes) {
  if (minutes <= pairs[0][0]) return pairs[0][1];
  for (let i = 1; i < pairs.length; i++) {
    const [m0, v0] = pairs[i - 1];
    const [m1, v1] = pairs[i];
    if (minutes <= m1) return v0 + ((v1 - v0) * Math.log(minutes / m0)) / Math.log(m1 / m0);
  }
  return pairs.at(-1)[1];
}

// The rarities a piece of `rarity` comes out as, as a creature of `level`
// leaves it (rarityUpChances: one draw, a step up under each chance).
const raisedOdds = (rarity, level, content) => engine.raisedOdds(rarity, engine.rarityUpChances(level, content), content);

// The rarity odds of an item of a champion's rarity at `level` (the
// championItems step its level has reached).
export function championOdds(level, content) {
  const steps = content.balance.rewards.championItems;
  const step = steps.filter((candidate) => candidate.fromLevel <= level).at(-1) ?? steps[0];
  return shares(step.rarities);
}

// The odds of an item from an exploration's chest (rollRarity).
const chestOdds = (content, bonus = 1, unique = 1) => shares(engine.rarityWeights(content, bonus, unique));

// The levels the creatures of a place come at, with their odds
// (monsterLevelWeights over its range, as areaLevel draws them).
function placeLevels(area, content) {
  const weights = content.balance.hunt.monsterLevelWeights;
  const levels = Array.from({ length: area.maxLevel - area.minLevel + 1 }, (_, i) => ({ level: area.minLevel + i, weight: weights[Math.min(i, weights.length - 1)] }));
  const total = levels.reduce((sum, one) => sum + one.weight, 0);
  return levels.map(({ level, weight }) => ({ level, share: weight / total }));
}

// The inner region a player of `level` explores: the one whose levels hold
// it, past the last land its last place.
export function placeOf(level, content) {
  return content.areas.find((area) => area.minLevel <= level && level <= area.maxLevel) ?? content.areas.reduce((last, area) => (area.maxLevel > last.maxLevel ? area : last));
}

// Levels a day of explorations brings at `level`.
const levelsPerDay = (level, assumptions, content) => assumptions.exploreHours / engine.huntingHours(level, content);

// ---------------------------------------------------------------- sources

// Explorations: the creatures' materials, the finds' chests, the elites'
// and the champions' materials and chests (simulateHunt in hunt.js).
function explorations(player, assumptions, content) {
  const { level, classLevel, area } = player;
  const { rewards, hunt } = content.balance;
  const runs = (assumptions.exploreHours * 60) / assumptions.exploreMinutes;
  const pace = engine.explorationPace(assumptions.exploreMinutes, content, level);
  const late = engine.lateRewards(classLevel, content);
  const champion = area.champion ? pace.championChance : 0;
  const elite = (1 - champion) * pace.eliteChance;
  const tough = engine.toughEncountersFor(area, level);
  const toughShare = tough.length > 0 ? (1 - champion - elite) * pace.toughChance : 0;
  const plain = 1 - champion - elite - toughShare;
  const fights = pace.fights * runs;
  const levels = placeLevels(area, content);
  const creatures = empty();
  const table = (encounters, share, toughOnes) => {
    const total = encounters.reduce((sum, encounter) => sum + (encounter.weight ?? 1), 0);
    for (const encounter of encounters) {
      const groupFactor = hunt.groupFactors[encounter.monsters.length - 1];
      const bonus = toughOnes ? (encounter.levelBonus ?? hunt.toughLevelBonus) : 0;
      for (const id of encounter.monsters) {
        const material = content.materialsByMonster[id];
        if (!material) continue;
        const weight = groupFactor * pace.timeFactor * (toughOnes ? rewards.toughDropMultiplier : 1) * late;
        const pieces = fights * share * ((encounter.weight ?? 1) / total) * content.raritiesById[material.rarity].materialChance * weight;
        for (const at of levels) addOdds(creatures.materials, raisedOdds(material.rarity, at.level + bonus, content), pieces * at.share);
      }
    }
  };
  table(engine.encountersFor(area, level), plain, false);
  if (tough.length > 0) table(tough, toughShare, true);
  const unique = byMinutes(hunt.uniqueLengthFactorByMinutes, assumptions.exploreMinutes);
  const outcomes = rewards.findOutcomes;
  const allOutcomes = Object.values(outcomes).reduce((sum, weight) => sum + weight, 0);
  addOdds(creatures.items, chestOdds(content, 1, unique), (pace.finds * runs * outcomes.chest * late) / allOutcomes);

  const elites = empty();
  const eliteFights = fights * elite;
  const eliteLevel = area.maxLevel + hunt.eliteLevelBonus;
  const eliteMaterial = content.materialsByMonster[area.elite];
  if (eliteMaterial) addOdds(elites.materials, raisedOdds(eliteMaterial.rarity, eliteLevel, content), eliteFights * content.raritiesById[eliteMaterial.rarity].materialChance * pace.timeFactor * late);
  addOdds(elites.items, chestOdds(content, rewards.eliteRarityBonus, unique), eliteFights);

  const champions = empty();
  const championFights = fights * champion;
  const championLevel = area.maxLevel + hunt.championLevelBonus;
  const championMaterial = content.materialsByMonster[area.champion];
  if (championMaterial) addOdds(champions.materials, raisedOdds(championMaterial.rarity, championLevel, content), championFights * rewards.championMaterialChance);
  addOdds(champions.items, championOdds(championLevel, content), championFights * rewards.championItemChance);
  return { explore: creatures, 'explore-elite': elites, 'explore-champion': champions };
}

// The wanted posters (wanted.js): a creature's variant leaves its trophy
// (its material, the first grade of its trophy not found yet, at last its
// species' own), an outlaw a rarer item (loot). Each poster of the day
// once, in the places of the character's class level.
function wanted(player, assumptions, content) {
  const rules = engine.wantedOf(content);
  const source = empty();
  if (!rules) return { wanted: source };
  const posters = engine.wantedPosters(player.classLevel, 'loot-flow', 'loot-flow', content);
  for (const poster of posters) {
    if (poster.kind === 'outlaw') addOdds(source.items, shares(rules.loot), 1);
    else {
      const material = content.materialsByMonster[poster.monsterId];
      if (material) add(source.materials, material.rarity, 1);
    }
  }
  return { wanted: source };
}

// Kulki Systemu (orbs.js): perDay a day, a share of them a piece of the
// place's cheapest material.
function orbs(player, assumptions, content) {
  const source = empty();
  const rules = content.orbs;
  if (!rules) return { orbs: source };
  const materials = engine.orbMaterials(player.area, content);
  if (materials.length === 0) return { orbs: source };
  const late = engine.lateRewards(player.classLevel, content);
  const total = rules.kinds.gold + rules.kinds.time + rules.kinds.material;
  add(source.materials, materials[0].rarity, (rules.perDay * rules.kinds.material * late) / total);
  return { orbs: source };
}

// The Portale (portals.js): the Portal Materiałów's and the Portal Części's
// sweeps at the stage of the character's level, and a first win of a new
// stage for each level it gains.
function portals(player, assumptions, content) {
  const source = empty();
  const stage = Math.min(player.level, content.portals.maxStage);
  const wins = content.portals.sweeps.perDay + levelsPerDay(player.level, assumptions, content);
  for (const portal of content.portals.portals) {
    if (portal.loot !== 'material' && portal.loot !== 'part') continue;
    const sweep = engine.portalAmount(portal, stage, false, content, player.classLevel);
    const odds = engine.portalPieceOdds(portal, stage, content);
    addOdds(portal.loot === 'material' ? source.materials : source.parts, odds, sweep * wins);
  }
  return { portals: source };
}

// The Wieże (towers.js): `towerWins` floors won a day at the edge of the
// climb, each on the floor of the character's level (floor 1 is of the
// towers' first level; since the endless Wieże of 2.12.2026 a climb stops
// there or below, 1397 C, so this is the most it may bring): its materials
// (towerMaterials, rarer by the floor) from the fights of the hundred
// floors from it (every kind of floor in turn, a boss's among them), the
// champions' trophies of those floors, one a floor (towerTrophyChampion),
// the chance of an item (towerItemChance), the sure items of the elites'
// and the champions' floors (towerFloorItems, 10.12.2026) and the tower's
// chest on one floor in chestEvery.
function towers(player, assumptions, content) {
  const source = empty();
  const rules = content.towers;
  if (!rules || player.level < rules.firstFloorLevel) return { towers: source };
  const wins = assumptions.towerWins;
  const at = player.level - rules.firstFloorLevel + 1;
  const table = engine.towerMaterialRarities(at, content);
  const cycle = rules.floors.bossEvery;
  const pieces = {};
  const trophies = {};
  const sure = {};
  for (let floor = at; floor < at + cycle; floor++) {
    const plan = engine.towerFloor(floor, content);
    const floorItems = engine.towerFloorItems(floor, content);
    if (floorItems) addOdds(sure, shares(engine.towerItemRaritiesFrom(floor, floorItems.atLeast, content)), floorItems.count / cycle);
    addOdds(pieces, engine.towerMaterialOdds(floor, plan.encounter.members, content, table), 1 / cycle);
    const champion = engine.towerTrophyChampion(plan.encounter);
    if (champion && engine.trophiesAt(player.level, content)) addOdds(trophies, raisedOdds(content.materialsByMonster[champion].rarity, player.level, content), 1 / cycle);
  }
  addOdds(source.materials, pieces, wins * rules.loot.materials.pieces);
  addOdds(source.materials, trophies, wins);
  addOdds(source.items, shares(engine.towerItemRarities(at, content)), wins * (engine.towerItemChance(at, content) + 1 / rules.chestEvery));
  addOdds(source.items, sure, wins);
  return { towers: source };
}

// The World Boss (world-boss.js): every cycle.days days a chest of
// `worldBossChest` for a fallen boss: the land's elite's and champion's
// pieces (from trophiesFrom on), its ordinary creatures' and its item's
// chance.
function worldBoss(player, assumptions, content) {
  const source = empty();
  const rules = content.worldBosses;
  if (!rules) return { 'world-boss': source };
  const band = engine.worldBossBand(player.level, player.classLevel, content);
  if (!band) return { 'world-boss': source };
  const level = engine.bandLevel(band, Math.max(player.level, player.classLevel));
  const tier = rules.chests.find((chest) => chest.id === assumptions.worldBossChest);
  const plan = engine.worldBossChestPlan({ level, damage: tier.share, part: 1, fallen: true }, content);
  const land = content.regionsById[band.region];
  const area = engine.worldBossArea(band.region, content);
  const perDay = 1 / rules.cycle.days;
  const piece = (monsterId, count) => {
    const material = monsterId ? content.materialsByMonster[monsterId] : null;
    if (material) addOdds(source.materials, raisedOdds(material.rarity, level, content), count * perDay);
  };
  piece(land.elite, plan.elite);
  piece(area.champion, plan.champion);
  if (plan.ordinary > 0) addOdds(source.materials, engine.landMaterialOdds(band.region, level, content), plan.ordinary * perDay);
  addOdds(source.items, championOdds(level, content), plan.itemChance * perDay);
  return { 'world-boss': source };
}

// What a chest's `draws` draws of a creature's material bring, each as a
// beaten one leaves it (materialDrops: a champion its trophy by its chance,
// another its rarity's materialChance), at least one piece (the guild's
// chests), `times` such chests.
function creatureDraws(into, monsterId, level, draws, content, times = 1) {
  const material = content.materialsByMonster[monsterId];
  if (!material || draws <= 0) return;
  const monster = content.monstersById[monsterId];
  const chance = monster?.champion ? content.balance.rewards.championMaterialChance : Math.min(1, content.raritiesById[material.rarity].materialChance);
  // The chest gives one piece of the species' own rarity when the draws
  // leave none.
  addOdds(into, raisedOdds(material.rarity, level, content), draws * chance * times);
  add(into, material.rarity, (1 - chance) ** draws * times);
}

// The Bestia Gildii (guild-beast.js): a week's chest of a fallen beast, a
// champion of the regions, at the members' average level (the player's):
// its draws of the beast's trophy and its pieces of the land's ordinary
// creatures, and its item.
function guildBeast(player, assumptions, content) {
  const source = empty();
  const rules = content.guilds.beast;
  const tier = rules.chests.find((chest) => chest.share === 1);
  const lairs = engine.beastLairs(content);
  // The beast's trophies from trophiesFrom on, before it as many
  // ordinary pieces.
  const trophies = engine.trophiesAt(player.level, content) ? tier.materials : 0;
  const ordinary = (tier.ordinary ?? 0) + tier.materials - trophies;
  for (const lair of lairs) {
    creatureDraws(source.materials, lair.champion, player.level, trophies, content, 1 / (7 * lairs.length));
    if (ordinary > 0) addOdds(source.materials, engine.landMaterialOdds(lair.regionId, player.level, content), ordinary / (7 * lairs.length));
  }
  if (tier.item) addOdds(source.items, championOdds(player.level, content), 1 / 7);
  return { 'guild-beast': source };
}

// The week of bosses (guild-gate.js): all six bosses of the days and the
// Nemezis fall, each a chest with its pieces of a land's ordinary creatures
// (the player's own land here), the better ones and its item.
function guildGate(player, assumptions, content) {
  const source = empty();
  const rules = content.guilds.gate;
  for (let stage = 1; stage <= engine.gateStages(content); stage++) {
    const plan = engine.gateChestPlan({ stage, level: player.level, classLevel: player.classLevel }, content);
    const items = engine.gateWeekly(stage, content) ? rules.items.week : rules.items.day;
    mapPieces(source.materials, player, plan, content);
    addOdds(source.items, shares(engine.gateRarities(items, player.level)), plan.itemChance / 7);
  }
  return { 'guild-gate': source };
}

// The pieces of a chest of the Leże's bosses or of the Mapa, a day's share
// of the week's.
function mapPieces(into, player, { pieces, fine }, content) {
  if (pieces > 0) addOdds(into, engine.landMaterialOdds(player.area.regionId, player.level, content), pieces / 7);
  if (fine > 0) addOdds(into, shares(engine.gateRarities(content.guilds.gate.fine, player.level)), fine / 7);
}

// The Mapa za Bramą (guild-map.js): a week as tools/guild-map-sim.mjs plays
// it (assumptions.map): the chests of the places a player wins, the second
// ones, the part of the great chest its guild gets on average, and the items
// for the numbers of its great chests, one a week.
function guildMap(player, assumptions, content) {
  const source = empty();
  if (!content.guilds.map || !assumptions.map) return {};
  const { chests, second, great, reward = null } = assumptions.map;
  for (const [count, share] of [[chests + second, null], [1, great]]) {
    const plan = engine.mapChestPlan({ level: player.level, classLevel: player.classLevel, share }, content);
    mapPieces(source.materials, player, { pieces: plan.pieces * count, fine: plan.fine * count }, content);
    // A team's chest has an item more often (guild-teams.js).
    const chance = reward !== null && share === null ? content.guilds.map.teams.chest.itemChance : plan.itemChance;
    addOdds(source.items, shares(engine.mapRarities({ level: player.level, great: share !== null }, content)), (chance * count) / 7);
  }
  if (reward) addOdds(source.items, shares(engine.rewardRarities(player.level, content)), reward / 7);
  // Beside them, on their own: the items for the numbers of its great chests
  // (data `gifts`), one chest a week, on average over the first stretch.
  const gifts = empty();
  const { stretch } = content.guilds.map.gifts;
  for (let number = 1; number <= stretch; number += 1) {
    const { rarity } = engine.greatGifts(number, content);
    if (rarity) addOdds(gifts.items, { [rarity]: 1 }, 1 / stretch / 7);
  }
  return { 'guild-map': source, 'guild-map-gifts': gifts };
}

// The Próby Gildii (guild-trials.js): every threshold's chest of a week,
// pieces of the universal material at the species' rarity of one ordinary
// creature of the newest place of the class (#295; before it, that
// creature's own material), the creature drawn by its rarity's
// materialChance.
function guildTrials(player, assumptions, content) {
  const source = empty();
  const area = engine.questArea({ classLevel: player.classLevel }, content);
  const ids = [...new Set(area.encounters.flatMap((encounter) => encounter.monsters))];
  const materials = ids.filter((id) => engine.ordinaryCreature(id, content)).map((id) => content.materialsByMonster[id]).filter(Boolean);
  const pieces = content.guilds.trials.chests.reduce((sum, chest) => sum + chest.materials, 0) / 7;
  const weight = (material) => content.raritiesById[material.rarity].materialChance;
  const total = materials.reduce((sum, material) => sum + weight(material), 0);
  for (const material of materials) add(source.materials, material.rarity, (pieces * weight(material)) / total);
  return { 'guild-trials': source };
}

// The Kram Gildii (guild-stall.js): its item each week.
function guildStall(player, assumptions, content) {
  const source = empty();
  const good = content.guilds.stall.goods.find((one) => one.id === 'item');
  if (good) addOdds(source.items, championOdds(player.level, content), (good.weekly ?? 1) / 7);
  return { 'guild-stall': source };
}

// The guild wars' league (guild-wars.js): a won week's chest of items in
// the Skrzynia Gildii, shared among the members.
function guildWars(player, assumptions, content) {
  const source = empty();
  addOdds(source.items, championOdds(player.level, content), (assumptions.warItemsPerWeek * assumptions.warWeeksWon) / assumptions.guildMembers / 7);
  return { 'guild-wars': source };
}

// Podbój (conquest.js; 1424 A): the guild holds the Ołtarz Pradawnych,
// the Kuźnia Runiczna and the Kopalnia `conquestHours` a day each, so each
// member gets their hours' packages at the character's level (the
// Ołtarz's pieces of the land's ordinary creatures at their own rarity, each
// place of the land alike, as conquestChest draws them; the Kuźnia's parts;
// the Kopalnia's gems) and, held bonusHours in a row, one rare piece of
// each a day (conquestRareOdds). The Kopalnia's gems are those the member
// knows from Górnictwo (#463), at the level the mining below assumes.
function conquest(player, assumptions, content) {
  const source = empty();
  const rules = content.guilds.conquest;
  const hours = assumptions.conquestHours ?? 0;
  if (!rules || hours <= 0) return { conquest: source };
  const mining = { level: Math.min(player.level, content.professionsById[content.mining?.profession]?.maxLevel ?? player.level) };
  const hourly = (kind) => engine.conquestHourly(kind, player.level, player.classLevel, content, { mining });
  const altar = hourly('altar').reduce((sum, entry) => sum + entry.count, 0) * hours;
  const places = content.regionsById[player.area.regionId]?.areas ?? [];
  for (const place of places) {
    const weights = engine.placeMaterialWeights(place, player.level, content);
    const total = weights.reduce((sum, one) => sum + one.weight, 0);
    for (const { monsterId, weight } of weights) add(source.materials, content.materialsByMonster[monsterId].rarity, (altar * weight) / total / places.length);
  }
  for (const entry of hourly('forge')) add(source.parts, content.partsById[entry.id].rarity, entry.count * hours);
  for (const entry of hourly('mine')) {
    const mineral = content.mineralsById[entry.id];
    if (mineral?.kind === 'gem') add(source.gems, mineral.rarity, entry.count * hours);
  }
  if (hours >= rules.bonusHours) {
    const odds = Object.fromEntries(engine.conquestRareOdds(player.level, content).map(({ rarity, share }) => [rarity, share]));
    for (const kind of ['materials', 'parts', 'gems']) addOdds(source[kind], odds, 1);
  }
  return { conquest: source };
}

// The narrator's quests (quests.js): of every period, its quests' rewards
// in the shares of the kinds it can bring (questRewardKinds, #458; the
// Odłamki Rdzenia left out, as if the Rdzeń were not open yet, so the
// other kinds count a little more): the level band's part (or its odds),
// the pieces of the land's creatures at their species' rarity, each place
// of the land alike (as the Ołtarz's in Podbój below), and the gems among
// the minerals the character knows from Górnictwo, at the level the
// mining assumes there; and the weekly chest's item.
function quests(player, assumptions, content) {
  const source = empty();
  const { rewards, periods } = content.quests;
  const band = engine.questLevel(player.level, content);
  const late = engine.lateRewards(player.classLevel, content);
  const days = { daily: 1, weekly: 7, monthly: 30 };
  const craft = Math.min(player.level, content.professionsById[content.mining?.profession]?.maxLevel ?? player.level);
  const rank = (rarity) => content.rarities.findIndex((entry) => entry.id === rarity);
  const minerals = engine.knownMinerals(craft, content).filter((mineral) => mineral.kind !== 'gem' || rank(mineral.rarity) <= rank(rewards.mineralTop));
  const places = content.regionsById[player.area.regionId]?.areas ?? [];
  let parts = 0;
  for (const [periodId, period] of Object.entries(periods)) {
    const kinds = engine.questRewardKinds(periodId, player, content);
    const weights = kinds.reduce((sum, [, weight]) => sum + weight, 0);
    // The period's quests a day that bring `kind`, and one's amount.
    const quests = (kind) => (period.count * (kinds.find(([id]) => id === kind)?.[1] ?? 0)) / weights / days[periodId];
    const amount = (value) => Math.max(1, value * (period.rewardFactor ?? 1) * late);
    const numbers = rewards[periodId] ?? {};
    if (numbers.part) parts += quests('part') * amount(numbers.part.base + numbers.part.perLevel * player.level);
    if (numbers.material) {
      const pieces = quests('material') * amount(numbers.material.base + numbers.material.perLevel * player.level);
      for (const place of places) {
        const found = engine.placeMaterialWeights(place, player.level, content).filter(({ monsterId }) => content.materialsByMonster[monsterId]);
        const total = found.reduce((sum, one) => sum + one.weight, 0);
        for (const { monsterId, weight } of found) add(source.materials, content.materialsByMonster[monsterId].rarity, (pieces * weight) / total / places.length);
      }
    }
    if (numbers.mineral) {
      for (const mineral of minerals.filter((entry) => entry.kind === 'gem')) add(source.gems, mineral.rarity, (quests('mineral') / minerals.length) * amount((engine.mineralsPerHour(mineral, craft, content) * numbers.mineral.minutes) / 60));
    }
  }
  addOdds(source.parts, engine.questPartOdds(player.level, content), parts);
  if (periods.weekly.chest.item) addOdds(source.items, shares(band.chestRarities), 1 / 7);
  return { quests: source };
}

// The residents who give materials once a week to a friend
// (resident-gifts.js): the universal material at the species' rarity of an
// ordinary creature of all those met (the lands up to the character's).
function residents(player, assumptions, content) {
  const source = empty();
  const givers = content.settlement.gifts.residents.filter((one) => one.weekly?.kind === 'material');
  const met = Object.values(content.materialsByMonster).filter((material) => engine.ordinaryCreature(material.monster, content) && content.areas.some((area) => area.minLevel <= player.level && [...area.encounters, ...(area.tough ?? [])].some((encounter) => encounter.monsters.includes(material.monster))));
  for (const giver of givers) {
    const count = (giver.weekly.min + giver.weekly.max) / 2;
    for (const material of met) add(source.materials, material.rarity, count / met.length / 7);
  }
  return { residents: source };
}

// The companions' weekly gifts (settlement.js: companionGift): one in three
// works in Rzemiosło and gives parts the orders may ask for.
function companions(player, assumptions, content) {
  const source = empty();
  const { gifts, professions } = content.settlement.companions;
  const top = content.rarities.findIndex((rarity) => rarity.id === content.settlement.orders.partRarity);
  const parts = content.parts.filter((part) => content.rarities.findIndex((rarity) => rarity.id === part.rarity) <= top);
  const count = (gifts.part.min + gifts.part.max) / 2 + gifts.part.perTenLevels * Math.floor(player.level / 10);
  const share = assumptions.companions / professions.length / 7;
  for (const part of parts) add(source.parts, part.rarity, (count * share) / parts.length);
  return { companions: source };
}

// Górnictwo (mining.js): the Awatar's hours a day at the character's level
// of the profession (at most its last), every mineral it knows.
function mining(player, assumptions, content) {
  const source = empty();
  if (!content.mining) return { mining: source };
  const level = Math.min(player.level, content.professionsById[content.mining.profession]?.maxLevel ?? player.level);
  for (const mineral of engine.knownMinerals(level, content)) {
    if (mineral.kind === 'gem') add(source.gems, mineral.rarity, engine.mineralsPerHour(mineral, level, content) * assumptions.miningHours);
  }
  return { mining: source };
}

// The attic of the Chata (house-attic.js), once a week: an item now and then,
// and a gem among its other finds.
function attic(player, { atticLevel: room }, content) {
  if (!room || player.level < content.unlocksById.house.level) return {};
  const source = empty();
  const { legendary, kinds } = content.house.attic;
  const chance = atticItemChance(room, content);
  add(source.items, legendary.rarity, chance / 7);
  const minerals = atticGoods('mineral', { level: player.level, room }, content);
  for (const { key, count } of minerals) {
    const { rarity } = content.mineralsById[key];
    if (rarity) add(source.gems, rarity, ((1 - chance) * count) / (7 * kinds.length * minerals.length));
  }
  return { attic: source };
}

// The Stół rozbiórki (crafting.js: salvageYield): the day's items taken
// apart, parts of each one's rarity, as many as an item of the place's
// level gives.
function salvage(items, player, content) {
  const source = empty();
  const { salvageBase, salvageLevelStep } = content.balance.crafting;
  const each = salvageBase + Math.floor(player.area.maxLevel / salvageLevelStep);
  for (const [rarity, count] of Object.entries(items)) add(source.parts, rarity, count * each);
  return { salvage: source };
}

// ---------------------------------------------------------------- the day

// The player of `level` the numbers are for.
export function playerAt(level, content) {
  return { level, classLevel: typicalClassLevel(level, content), area: placeOf(level, content) };
}

// The day of a player about `level`: the days at the levels of the five
// places around it (AROUND: two below, its own, two above), averaged, as a
// player levels through them and a land's last place has its rarer
// creatures. Every source's materials, parts, items and gems by rarity,
// and the total of each kind.
export const AROUND = [-10, -5, 0, 5, 10];

export function lootFlow(level, content, assumptions = ASSUMPTIONS) {
  const days = AROUND.map((offset) => lootFlowAt(Math.max(1, level + offset), content, assumptions));
  /** @param {Record<string, number>[]} list */
  const mean = (list) => {
    const sum = {};
    for (const one of list) for (const [rarity, count] of Object.entries(one)) add(sum, rarity, count / days.length);
    return sum;
  };
  const ids = [...new Set(days.flatMap((day) => Object.keys(day.sources)))];
  const sources = Object.fromEntries(ids.map((id) => [id, Object.fromEntries(KINDS.map((kind) => [kind, mean(days.map((day) => day.sources[id]?.[kind] ?? {}))]))]));
  const total = Object.fromEntries(KINDS.map((kind) => [kind, mean(days.map((day) => day.total[kind]))]));
  return { level, classLevel: days[AROUND.indexOf(0)].classLevel, area: days.map((day) => day.area).join(', '), sources, total };
}

// The day of a player of exactly `level`.
export function lootFlowAt(level, content, assumptions = ASSUMPTIONS) {
  const player = playerAt(level, content);
  const sources = {
    ...explorations(player, assumptions, content),
    ...wanted(player, assumptions, content),
    ...orbs(player, assumptions, content),
    ...portals(player, assumptions, content),
    ...towers(player, assumptions, content),
    ...worldBoss(player, assumptions, content),
    ...guildBeast(player, assumptions, content),
    ...guildGate(player, assumptions, content),
    ...guildMap(player, assumptions, content),
    ...guildTrials(player, assumptions, content),
    ...guildStall(player, assumptions, content),
    ...guildWars(player, assumptions, content),
    ...conquest(player, assumptions, content),
    ...quests(player, assumptions, content),
    ...residents(player, assumptions, content),
    ...companions(player, assumptions, content),
    ...mining(player, assumptions, content),
    ...attic(player, assumptions, content),
  };
  const total = empty();
  for (const source of Object.values(sources)) for (const kind of KINDS) for (const [rarity, count] of Object.entries(source[kind])) add(total[kind], rarity, count);
  if (assumptions.salvage) {
    Object.assign(sources, salvage(total.items, player, content));
    for (const [rarity, count] of Object.entries(sources.salvage.parts)) add(total.parts, rarity, count);
  }
  return { level, classLevel: player.classLevel, area: player.area.id, sources, total };
}

// ---------------------------------------------------------------- the Portale

// The rarities from legendary up, which the Portale's views count.
const topRarities = (content) => content.rarities.slice(content.rarities.findIndex((rarity) => rarity.id === 'legendary')).map((rarity) => rarity.id);

// The share of a piece of `portal` on `stage` that comes out legendary or
// rarer (portalPieceOdds).
export function portalTopShare(portal, stage, content) {
  const odds = engine.portalPieceOdds(portal, stage, content);
  return topRarities(content).reduce((sum, rarity) => sum + (odds[rarity] ?? 0), 0);
}

// The stage up to `level` (and the last stage) of `portal` whose pieces
// come out legendary or rarer most often, with that share.
export function portalTopStage(portal, level, content) {
  let best = { stage: 1, share: -1 };
  for (let stage = 1; stage <= Math.min(level, content.portals.maxStage); stage++) {
    const share = portalTopShare(portal, stage, content);
    if (share > best.share + 1e-12) best = { stage, share };
  }
  return best;
}

// The Portal Materiałów held by a player of `level`: no new stage won, its
// sweeps each day on the stage up to its level whose sweeps pay the most
// legendary or rarer pieces (a sweep pays the highest stage won):
// { stage, materials } a day, by rarity.
export function portalHeld(level, content) {
  const portal = engine.portalById('materials', content);
  const { classLevel } = playerAt(level, content);
  let best = { stage: 1, top: -1, materials: {} };
  for (let stage = 1; stage <= Math.min(level, content.portals.maxStage); stage++) {
    const materials = {};
    addOdds(materials, engine.portalPieceOdds(portal, stage, content), engine.portalAmount(portal, stage, false, content, classLevel) * content.portals.sweeps.perDay);
    const top = topRarities(content).reduce((sum, rarity) => sum + (materials[rarity] ?? 0), 0);
    if (top > best.top + 1e-12) best = { stage, top, materials };
  }
  return { stage: best.stage, materials: best.materials };
}

// A series from stage `from` up to `level` in the Portal Materiałów and the
// Portal Części, each stage's first win: what a character new to the
// portals (or back to them) gets once, { materials, parts } by rarity.
export function portalSeriesLoot(level, content, from = 1) {
  const { classLevel } = playerAt(level, content);
  const loot = { materials: {}, parts: {} };
  for (const portal of content.portals.portals) {
    if (portal.loot !== 'material' && portal.loot !== 'part') continue;
    for (let stage = from; stage <= Math.min(level, content.portals.maxStage); stage++) {
      addOdds(portal.loot === 'material' ? loot.materials : loot.parts, engine.portalPieceOdds(portal, stage, content), engine.portalAmount(portal, stage, true, content, classLevel));
    }
  }
  return loot;
}

// ---------------------------------------------------------------- the table

const pad = (text, width) => String(text).padStart(width);
const number = (value) => (value === undefined || value < 0.0005 ? '–' : value >= 100 ? value.toFixed(0) : value >= 10 ? value.toFixed(1) : value >= 1 ? value.toFixed(2) : value.toFixed(3));

export function printFlow(flow, content) {
  const rarities = content.rarities.map((rarity) => rarity.id);
  const lines = [`Poziom ${flow.level} (klasa ${flow.classLevel}, miejsce ${flow.area})`];
  for (const kind of KINDS) {
    lines.push(`  ${kind}`.padEnd(26) + rarities.map((rarity) => pad(rarity.slice(0, 6), 8)).join(''));
    for (const [id, source] of Object.entries(flow.sources)) {
      if (Object.keys(source[kind]).length === 0) continue;
      lines.push(`    ${id}`.padEnd(26) + rarities.map((rarity) => pad(number(source[kind][rarity]), 8)).join(''));
    }
    lines.push(`    RAZEM`.padEnd(26) + rarities.map((rarity) => pad(number(flow.total[kind][rarity]), 8)).join(''));
  }
  return lines.join('\n');
}

// The Portale's views at `flow`'s level: the day's (the table's row), the
// whole day's of every source, the Portal Materiałów held, a series from
// stage 1, and the largest share of legendary or rarer pieces of a stage;
// the last column the legendary or rarer pieces together.
export function printPortals(flow, content) {
  const rarities = content.rarities.map((rarity) => rarity.id);
  const top = topRarities(content);
  const row = (label, counts) => `    ${label}`.padEnd(34) + rarities.map((rarity) => pad(number(counts[rarity]), 8)).join('') + pad(number(top.reduce((sum, rarity) => sum + (counts[rarity] ?? 0), 0)), 9);
  const held = portalHeld(flow.level, content);
  const series = portalSeriesLoot(flow.level, content);
  const lines = [`Poziom ${flow.level}, Portale (klasa ${flow.classLevel})`];
  for (const kind of ['materials', 'parts']) {
    lines.push(`  ${kind}`.padEnd(34) + rarities.map((rarity) => pad(rarity.slice(0, 6), 8)).join('') + pad('legend+', 9));
    lines.push(row('portale, dzień', flow.sources.portals[kind]));
    lines.push(row('wszystkie źródła, dzień', flow.total[kind]));
    if (kind === 'materials') lines.push(row(`trzymany na stopniu ${held.stage}, dzień`, held.materials));
    lines.push(row(`seria 1–${Math.min(flow.level, content.portals.maxStage)}, raz`, series[kind]));
  }
  const share = (id) => {
    const best = portalTopStage(engine.portalById(id, content), flow.level, content);
    return `${(best.share * 100).toFixed(best.share < 0.01 ? 3 : 1)}% (stopień ${best.stage})`;
  };
  lines.push(`  najwięcej legendarnych i rzadszych na sztukę: materiały ${share('materials')}, części ${share('parts')}`);
  return lines.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const content = engine.buildContent(loadData());
  const at = process.argv.indexOf('--levels');
  const levels = at > 0 ? process.argv[at + 1].split(',').map(Number) : LEVELS;
  const map = process.argv.includes('--teams') ? TEAMS_WEEK : process.argv.includes('--map') ? MAP_WEEK : null;
  const assumptions = { ...ASSUMPTIONS, map };
  const flows = levels.map((level) => lootFlow(level, content, assumptions));
  if (process.argv.includes('--json')) console.log(JSON.stringify(flows, null, 1));
  else if (process.argv.includes('--portals')) console.log(flows.map((flow) => printPortals(flow, content)).join('\n\n'));
  else console.log(flows.map((flow) => printFlow(flow, content)).join('\n\n'));
}
