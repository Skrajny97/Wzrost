// @ts-check
// The Wieże Systemu (data/towers.json; DECISIONS.md, "Wieże i Gildia:
// podwaliny" and "Wieże Systemu i Gildia"; the author: "Wieże Systemu które
// będzie robić się niezależnie od wypraw, profesji. Bedzie podział na Wieże
// Solo i w Tercecie"). A tower is a climb, floor after floor: floor f
// holds the creatures of one inner region, in order from the first one and
// round again after the last, at the floor's level: floor 1 at
// firstFloorLevel, each next one a level higher (the author, 7.11.2026:
// "Wieże to tak jakby 1 poziom był 50ty w zamyśle"), so the climb leads
// through the creatures of every land at the character's level (the
// author: "Pomoże to uzupełniać zaległe Bestiariusze po Ewolucji Klasy by
// się nie cofać"). The System makes them stronger by `strength` (the
// author, 744: "nie o 50% więcej [...] a nawet 100% więcej").
// Every eliteEvery floor waits the region's elite, but only in every
// eliteLapEvery lap of the regions (the author: 484 A), so in the laps
// between those floors are their region's usual ones and every creature
// comes in the towers; on the usual floors an elite now and then
// (eliteChance; "Elity mogą częściej"), and every championEvery floor, in
// every lap, its champion (an elite where the region has none). The
// champion leaves its trophy only at the first win of its floor in a tower
// (483 A, the server knows). The floors open one by one as they are won,
// whatever the character's level (the author, 7.11.2026: "wieże się
// odblokowują niezależnie od poziomu mozna isc w gore bez poziomu
// odpowiedniego inaczej niż Portale").
// Pure: the seed is the server's.

import { combatantView, fightingClassLevel, playerCombatant } from './combatant.js';
import { simulateFight } from './combat.js';
import { companionAt, companionCombatant, companionForm, trackerMaterials } from './companions.js';
import { addCounts, materialDrops, materialsText, stackKey, trophiesAt } from './crafting.js';
import { encounterCombatants, encountersFor, expectedExploration, explorationPace, placeMaterialWeights } from './hunt.js';
import { itemName, randomItem } from './items.js';
import { lowLevelMultiplier, monsterXp } from './progression.js';
import { createRng } from './rng.js';
import { say, word } from './text.js';
import { weekChance, weekFactor, weekFighter } from './weeks.js';
import { gearKey } from './gear.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ id: string, champion?: string, elite?: string, encounters: { monsters: string[], weight?: number }[] } & Record<string, any>} Area An inner region (data/areas.json). */
/** @typedef {{ elite: boolean, champion?: boolean, members: { monsterId: string, level: number }[] }} Encounter */
/** @typedef {{ floor: number, level: number, areaId: string, encounter: Encounter }} TowerFloor */
/** @typedef {import('./rng.js').Rng} Rng */

// The level of floor `floor`: floor 1 at firstFloorLevel, each next one a
// level higher.
/**
 * @param {number} floor
 * @param {Content} content
 * @returns {number}
 */
export const towerLevel = (floor, content) => floor + content.towers.firstFloorLevel - 1;

// The highest floor open in a tower: the one above the highest won there
// (`best`), whatever the character's level.
/** @param {number | null | undefined} best */
export const towerTop = (best) => Math.max(0, best ?? 0) + 1;

// The inner region whose creatures live on floor `floor`.
/**
 * @param {number} floor
 * @param {Content} content
 * @returns {Area}
 */
export function towerArea(floor, content) {
  const { areas } = content;
  return areas[(floor - 1) % areas.length];
}

// Whether floor `floor` has its region's elite for certain: every
// eliteEvery floor of every eliteLapEvery lap of the inner regions, from
// the first lap (floors 1–20 with 20 regions), so in the laps between,
// those floors are their region's usual ones (the author: "stałe elity co
// 5. piętro tylko w co drugim okrążeniu regionów", 484 A).
/**
 * @param {number} floor
 * @param {Content} content
 * @returns {boolean}
 */
export function towerEliteFloor(floor, content) {
  const { floors } = content.towers;
  const lap = Math.floor((floor - 1) / content.areas.length);
  return floor % floors.eliteEvery === 0 && lap % floors.eliteLapEvery === 0;
}

// What waits on floor `floor` of a climb with `seed`: the region, the level
// and the encounter, as the hunt's encounters are (hunt.js), regular,
// elite or champion. A regular one is of those the floor's level lets come
// (the pairs at the end of the first land from level 5, encountersFor).
/**
 * @param {number} floor
 * @param {string | number} seed
 * @param {Content} content
 * @returns {TowerFloor}
 */
export function towerFloor(floor, seed, content) {
  const { floors } = content.towers;
  const area = towerArea(floor, content);
  const level = towerLevel(floor, content);
  const rng = createRng(`${seed}:floor:${floor}`);
  const champion = floor % floors.championEvery === 0 && area.champion;
  const elite = !champion && (towerEliteFloor(floor, content) || floor % floors.championEvery === 0 || rng.chance(floors.eliteChance)) && area.elite;
  if (champion) return { floor, level, areaId: area.id, encounter: { elite: false, champion: true, members: [{ monsterId: champion, level }] } };
  if (elite) return { floor, level, areaId: area.id, encounter: { elite: true, members: [{ monsterId: elite, level }] } };
  const open = encountersFor(area, level);
  const group = rng.weighted(open.length > 0 ? open : area.encounters, (/** @type {{ monsters: string[], weight?: number }} */ encounter) => encounter.weight ?? 1);
  return { floor, level, areaId: area.id, encounter: { elite: false, members: group.monsters.map((/** @type {string} */ monsterId) => ({ monsterId, level })) } };
}

// The gold a win on floor `floor` pays: what a whole exploration of
// rewardMinutes brings on average at the floor's level in its region,
// loot.goldMultiplier times (the author: "zmodyfikować Wieże by dawały
// więcej niż Portale, o wiele więcej"); for a character of class level
// `classLevel`, a part of it from the late class levels on (lateRewards in
// expectedExploration), 0 for all of it.
/**
 * @param {number} floor
 * @param {Content} content
 * @param {number} [classLevel]
 * @returns {number}
 */
export function towerGold(floor, content, classLevel = 0) {
  const { rewardMinutes, loot } = content.towers;
  return Math.round(expectedExploration(towerArea(floor, content), towerLevel(floor, content), rewardMinutes, content, classLevel).gold * loot.goldMultiplier);
}

// The rarity weights of a tower material on floor `floor`: those of the
// highest loot.materials.rarities step its level has reached.
/**
 * @param {number} floor
 * @param {Content} content
 * @returns {Record<string, number>}
 */
export function towerMaterialRarities(floor, content) {
  /** @type {{ fromLevel: number, rarities: Record<string, number> }[]} */
  const steps = content.towers.loot.materials.rarities;
  const level = towerLevel(floor, content);
  return (steps.filter((step) => step.fromLevel <= level).at(-1) ?? steps[0]).rarities;
}

// The creatures whose materials a win on floor `floor` after a fight with
// `enemies` brings, each with its weight: the ordinary creatures fought
// (not the elite, whose trophy it is not, nor the champion), each as often
// as its rarity's materialChance lets it leave its material, as on an
// exploration (a common pelt oftener than a rare feather); on a floor of
// the elite or the champion alone, the creatures of the floor's region as
// its fights leave them (placeMaterialWeights in hunt.js). Until 1.12.2026
// each creature fought came alike, the elite too, so an elite's floor paid
// only its trophy.
/**
 * @param {number} floor
 * @param {{ monsterId: string }[]} enemies
 * @param {Content} content
 * @returns {{ monsterId: string, weight: number }[]}
 */
function towerCreatures(floor, enemies, content) {
  /** @type {Map<string, number>} */
  const weights = new Map();
  for (const { monsterId } of enemies) {
    const material = content.materialsByMonster[monsterId];
    const monster = content.monstersById[monsterId];
    if (!material || monster?.elite || monster?.champion) continue;
    weights.set(monsterId, (weights.get(monsterId) ?? 0) + content.raritiesById[material.rarity].materialChance);
  }
  if (weights.size > 0) return [...weights].map(([monsterId, weight]) => ({ monsterId, weight }));
  return placeMaterialWeights(towerArea(floor, content), towerLevel(floor, content), content);
}

// The rarity weights of a tower's item on floor `floor`: those of the
// highest loot.items step its level has reached (since 1.12.2026; until
// then a champion's, championItems in balance.json, so that each win of a
// climb at level 200 brought a legendary or rarer item by its chance and
// every chestEvery floor one for certain: the author, „Za dużo też zewsząd
// leci mitycznych, boskich a nawet legendarnych materiałów i przedmiotów”).
/**
 * @param {number} floor
 * @param {Content} content
 * @returns {Record<string, number>}
 */
export function towerItemRarities(floor, content) {
  /** @type {{ fromLevel: number, rarities: Record<string, number> }[]} */
  const steps = content.towers.loot.items;
  const level = towerLevel(floor, content);
  return (steps.filter((step) => step.fromLevel <= level).at(-1) ?? steps[0]).rarities;
}

// The rarity of a tower's item on floor `floor` (towerItemRarities).
/**
 * @param {number} floor
 * @param {Rng} rng
 * @param {Content} content
 * @returns {string}
 */
export const towerItemRarity = (floor, rng, content) => rng.weighted(Object.entries(towerItemRarities(floor, content)), ([, weight]) => weight)[0];

// The materials a win on floor `floor` brings for certain (the author:
// "rzadkie łupy i materiały szczególnie legendarne i mityczne na
// odpowiednich poziomach", and on 1.12.2026: „Za dużo też zewsząd leci
// mitycznych, boskich a nawet legendarnych materiałów i przedmiotów”):
// loot.materials.pieces pieces, each of one of the creatures of
// towerCreatures, its rarity drawn by the floor's level
// (towerMaterialRarities) and never below its species' own, so mostly the
// species' own and now and then a rarer one. `more`: the share more of the
// Tropiciel's trait (tracker), a part of a piece by chance.
/**
 * @param {number} floor
 * @param {{ monsterId: string }[]} enemies
 * @param {Rng} rng
 * @param {Content} content
 * @param {number} [more]
 * @returns {Record<string, number>}
 */
export function towerMaterials(floor, enemies, rng, content, more = 1) {
  const creatures = towerCreatures(floor, enemies, content);
  /** @type {Record<string, number>} */
  const found = {};
  if (creatures.length === 0) return found;
  /** @param {string} id */
  const index = (id) => content.rarities.findIndex((/** @type {{ id: string }} */ rarity) => rarity.id === id);
  const weights = Object.entries(towerMaterialRarities(floor, content));
  const pieces = content.towers.loot.materials.pieces * more;
  const count = Math.floor(pieces) + (rng.chance(pieces - Math.floor(pieces)) ? 1 : 0);
  for (let i = 0; i < count; i++) {
    const material = content.materialsByMonster[rng.weighted(creatures).monsterId];
    const [drawn] = rng.weighted(weights, ([, weight]) => weight);
    const key = stackKey(material.id, index(drawn) > index(material.rarity) ? drawn : material.rarity);
    found[key] = (found[key] ?? 0) + 1;
  }
  return found;
}

// The odds of the rarities one piece of towerMaterials comes out at on
// floor `floor` after a fight with `enemies`, as it draws them, by rarity
// id (tools/loot-flow.mjs counts with them, with the weights of another
// level's floor as `rarities`).
/**
 * @param {number} floor
 * @param {{ monsterId: string }[]} enemies
 * @param {Content} content
 * @param {Record<string, number>} [rarities]
 * @returns {Record<string, number>}
 */
export function towerMaterialOdds(floor, enemies, content, rarities = towerMaterialRarities(floor, content)) {
  const creatures = towerCreatures(floor, enemies, content);
  /** @type {Record<string, number>} */
  const odds = {};
  const all = creatures.reduce((sum, one) => sum + one.weight, 0);
  if (creatures.length === 0 || all <= 0) return odds;
  /** @param {string} id */
  const index = (id) => content.rarities.findIndex((/** @type {{ id: string }} */ rarity) => rarity.id === id);
  const weights = Object.entries(rarities);
  const total = weights.reduce((sum, [, weight]) => sum + weight, 0);
  for (const { monsterId, weight: share } of creatures) {
    const species = content.materialsByMonster[monsterId].rarity;
    for (const [drawn, weight] of weights) {
      const rarity = index(drawn) > index(species) ? drawn : species;
      odds[rarity] = (odds[rarity] ?? 0) + (weight / total) * (share / all);
    }
  }
  return odds;
}

// One entry: a fight on floor `floor` (the author: "wspinaczka nie zajmuje
// postaci: kilka wejść dziennie, wynik od razu"), the character at full HP
// with no potions, beside it in the Wieża Drużyn the other players of its
// Drużyna as they are (`partners`, as in parties.js) and its companions,
// in the floor's region (its trait counts). A win pays far more than a
// portal (the author: "zmodyfikować Wieże by dawały więcej niż Portale, o
// wiele więcej - rzadkie łupy i materiały szczególnie legendarne i
// mityczne na odpowiednich poziomach"): the XP of one fight of an
// exploration of rewardMinutes at the floor's level, the elite and the
// champion as a regular creature (the companions and the other players
// take their shares of it as on an exploration), the gold of towerGold,
// the rare materials of towerMaterials and, by loot.itemChance, an item of
// the character's class it can wear, of the floor's level and a rarity of
// towerItemRarities. A champion leaves its trophy (its material) only at
// the first win of its floor in this tower (`championTrophy`, the server
// knows; the author: 483 A), and then for certain, else none, and only
// from the floor's level of trophiesFrom on (crafting.js). A win of a
// chestEvery floor the first time in this tower (`chest`, the server
// knows) brings the tower's chest too: one more such item. Returns a hunt
// of one fight, for applyHunt and huntReport, with `tower`. `week`: the
// week of the year of the entry (weeks.js), or null: its share more (or
// less) of the win's XP and gold, of the chance of the loot's item, of the
// materials and of the players' stats in the fight.
/**
 * @param {{
 *   character: Record<string, any>,
 *   equipped: Record<string, any>[],
 *   name: string,
 *   floor: number,
 *   seed: string | number,
 *   partners?: { character: Record<string, any>, equipped: Record<string, any>[], name: string }[],
 *   companions?: Record<string, any>[],
 *   trophies?: Record<string, any>,
 *   chest?: boolean,
 *   championTrophy?: boolean,
 *   week?: Record<string, any> | null,
 * }} options
 * @param {Content} content
 * @returns {Record<string, any>}
 */
export function towerFight({ character, equipped, name, floor, seed, partners = [], companions = [], trophies = {}, chest = false, championTrophy = false, week = null }, content) {
  const plan = towerFloor(floor, seed, content);
  const area = content.areasById[plan.areaId];
  const rng = createRng(`${seed}:fight`);
  const tuning = content.balance.hunt;
  const { texts } = content.towers;
  const pace = explorationPace(content.towers.rewardMinutes, content);
  const lengthed = pace.timeFactor * (1 + pace.lengthBonus);
  const partyXp = 1 - companions.length * content.settlement.companions.xpCost - partners.length * content.balance.parties.xpCost;
  const moreMaterials = (1 + trackerMaterials(character, companions, content)) * weekFactor(week, 'materials');
  // combatant.js and companions.js are not checked yet: their options are
  // typed by their defaults alone (hp, area).
  const player = playerCombatant(/** @type {any} */ ({ character: weekFighter(character, week), equipped, name, area }), content);
  // In the Wieże a form's summons may root their foes by a share of what
  // they do elsewhere (evolutions.json towerSummonRoot; combat.js), so that
  // the form climbs about as high as the best other form of its evolution
  // (1249 B, the author 24.11.2026): the Pradruid's two oaks' roots held
  // every foe back so that it hardly ever struck, and alone it climbed some
  // 150 floors above the other fourth forms; since 1271 B, which took
  // Wisdom out of its summons' blows and halved its oaks' roots everywhere,
  // its share is above 1, the Ojciec Puszczy's below. Its own form's,
  // whoever fights: the character, a partner or a companion.
  /**
   * @param {Record<string, any>} unit
   * @param {string | null | undefined} formId
   */
  const inTower = (unit, formId) => {
    const share = formId ? content.evolutionsById?.[formId]?.towerSummonRoot : undefined;
    return share === undefined ? unit : { ...unit, summonRootScale: share };
  };
  const allies = [
    inTower({ ...player, ...(Object.keys(trophies).length > 0 && { trophies }) }, character.evolution),
    ...partners.map((partner, index) =>
      inTower(playerCombatant(/** @type {any} */ ({ character: weekFighter(partner.character, week), equipped: partner.equipped, name: partner.name, area, id: `p${index + 1}` }), content), partner.character.evolution),
    ),
    // The character's companions, stronger by its own class level
    // (companionBoost in companions.js).
    ...companions.map((companion, index) =>
      inTower(companionCombatant(companion, /** @type {any} */ ({ area, id: `a${index + 1}`, level: character.level, classLevel: character.classLevel }), content), companionForm(companionAt(companion, character, content), content)?.id),
    ),
  ];
  // Alone on a floor (the Wieża Solo), the monsters have only a share of the
  // late and end game's growth, as no companion helps (the author: 438.3 A).
  const alone = partners.length === 0 && companions.length === 0;
  // The System's strength on top, in both towers (744), as many times over
  // as there are fighters on the character's side: in the Wieża Drużyn three
  // players or companions face creatures three times as strong as the Wieża
  // Solo's (the author, 7.11.2026: "drużynowych chyba nie ruszałeś bo dalej
  // są banalnie łatwe").
  // From class level 250 of the highest of its players the creatures are
  // stronger (the myth game), and the players of the Drużyna make them
  // stronger still, beyond that, as on a trip (fightingClassLevel and
  // partyStrength in combatant.js; the author, 19.11.2026: „szczególnie z
  // drużyną”): three players more than a player with two companions.
  const [damage, hp] = content.towers.strength;
  const strength = [damage * allies.length, hp * allies.length];
  const classLevel = fightingClassLevel([character, ...partners.map((partner) => partner.character)]);
  const enemies = encounterCombatants(plan.encounter, content, { growth: alone ? content.balance.monsters.soloGrowth : 1, strength, classLevel, players: 1 + partners.length });
  const fight = simulateFight({ allies, enemies, rng, content, record: true, trait: area.trait });
  const won = fight.won === true;
  const hpAfter = Math.max(0, fight.units.find((/** @type {{ id: string }} */ unit) => unit.id === player.id)?.hp ?? 0);

  let xp = 0;
  let gold = 0;
  /** @type {Record<string, number>} */
  let materials = {};
  /** @type {Record<string, any>[]} */
  const items = [];
  let lootItem = null;
  if (won) {
    let fightXp = 0;
    for (const enemy of enemies) {
      const monster = content.monstersById[enemy.monsterId];
      fightXp += monsterXp({ ...monster, elite: false, champion: false }, enemy.level, content) * enemy.groupFactor * lowLevelMultiplier(character.level, enemy.level, content);
      // A champion's trophy, its own material (483 A), from the floor's
      // level of trophiesFrom on (crafting.js).
      if (monster.champion) materials = addCounts(materials, materialDrops(enemy.monsterId, enemy.level, 1, rng, content, /** @type {any} */ (championTrophy && trophiesAt(plan.level, content))));
    }
    xp = Math.round(fightXp * (1 + tuning.soloXpBonus) * lengthed * partyXp * weekFactor(week, 'xp'));
    // The tower's loot (towerGold, towerMaterials), far above a portal's.
    gold = Math.round(towerGold(floor, content, character.classLevel ?? 0) * weekFactor(week, 'gold'));
    materials = addCounts(materials, towerMaterials(floor, enemies, rng, content, moreMaterials));
    // items.js is not checked yet: its options are typed by their defaults
    // alone (classId, rarityId and area have none).
    const classItem = () => randomItem(plan.level, rng, content, /** @type {any} */ ({ classId: gearKey(character.classId, character.evolution, content), maxClassLevel: character.classLevel, rarityId: towerItemRarity(floor, rng, content), area }));
    // The loot's item drawn first, so the chest changes nothing else.
    const lucky = rng.chance(weekChance(content.towers.loot.itemChance, week, 'items'));
    if (chest) items.push(classItem());
    if (lucky) {
      lootItem = classItem();
      items.push(lootItem);
    }
  }

  const enemyList = enemies.map((/** @type {{ name: string, level: number }} */ enemy) => word(content, '{name} (poz. {level})', { name: enemy.name, level: enemy.level })).join(', ');
  const start = plan.encounter.champion ? 'championStart' : plan.encounter.elite ? 'eliteStart' : 'fightStart';
  // The towers' own words for the start, not the forest's and the road's.
  const lines = [say(texts, start, floor, { enemies: enemyList })];
  if (won) {
    lines.push(say(content.texts, 'victory', floor), word(content, '+{xp} XP, +{gold} złota.', { xp, gold }));
    if (Object.keys(materials).length > 0) lines.push(say(content.texts, 'materials', floor, { materials: materialsText(materials, content) }));
    for (const item of items) lines.push(say(texts, item === lootItem ? 'loot' : 'chest', floor, { item: itemName(item, content) }));
  } else {
    lines.push(say(texts, 'defeat', floor, { target: player.name }));
  }
  const summary = {
    index: 0,
    t: 0,
    elite: plan.encounter.elite,
    champion: plan.encounter.champion ?? false,
    tough: false,
    enemies: enemies.map((/** @type {{ name: string, level: number, monsterId: string }} */ enemy) => ({ name: enemy.name, level: enemy.level, monsterId: enemy.monsterId })),
    won: fight.won,
    hpBefore: player.maxHp,
    hpAfter,
    xp,
    gold,
    materials,
    chests: items.map((_, index) => index),
    recovered: 0,
    allies: allies.map((unit) => combatantView(unit, enemies[0].level, content)),
    enemiesView: enemies.map((/** @type {any} */ enemy) => combatantView(enemy, player.level, content)),
    events: fight.events,
  };
  return {
    areaId: area.id,
    minutes: 0,
    // A lost floor costs no XP: the System only leads the character out.
    result: won ? 'success' : 'escaped',
    xp,
    gold,
    resources: {},
    materials,
    timePoints: 0,
    items,
    hpStart: player.maxHp,
    hpEnd: hpAfter,
    maxHp: player.maxHp,
    fights: [summary],
    entries: [{ t: 0, type: 'fight', fight: 0, text: lines.join(' ') }],
    keyFight: { index: 0 },
    potionsUsed: {},
    buffFights: {},
    // The week of the entry, for the report's line (weeks.js).
    ...(week && { week }),
    tower: {
      floor,
      level: plan.level,
      won,
      elite: plan.encounter.elite,
      champion: plan.encounter.champion ?? false,
      chest: won && chest,
      lootItem: lootItem !== null,
      text: say(texts, won ? 'won' : 'lost', floor, { floor }),
    },
  };
}
