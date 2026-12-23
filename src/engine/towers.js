// @ts-check
// The Wieże Systemu, endless since the rework of 2.12.2026 (data/towers.json;
// DECISIONS.md, "Nowe Wieże: przebudowa"; the author: "niech nie beda
// uzaleznione od krain, ale niech idą w nieskończoność, coraz trudniejsze, z
// roznymi stworami na roznych poziomach, nie tylko elity i czempiony a
// wszystko w roznych kombinacjach, minimum 1000 stopni i co jakiś czas
// dodawane nowe"). A tower is a climb, floor after floor, and every floor
// holds a fixed group, the same for every player and after every loss
// (1393 A): two to five creatures of the whole Bestiariusz, each of another
// land, an elite among them every eliteEvery floor, a champion with its
// guards every championEvery and several champions every bossEvery floor.
// The creatures are of level firstFloorLevel - 1 + floor, at most levelCap,
// the System makes them stronger by the floor's strength (towerStrength,
// 1397 C), and one group factor per floor evens out how many they are
// (towerGroupFactor). Both towers have the same floors (1400 B), the Wieża
// Przymierzy its creatures stronger with each fighter beside the character
// by perFighter, by its share of the character's Moc since #435
// (towerHelp). open.floors floors are open at the start, and
// open.perMonth more with each month (towerOpenFloors, 1396 A).
// Pure: the seed of a fight and the moment of an entry are the server's.

import { classLevelFactor, combatantView, fightingClassLevel, monsterCombatant, playerCombatant } from './combatant.js';
import { simulateFight } from './combat.js';
import { companionAt, companionCombatant, companionForm, companionPower, trackerMaterials } from './companions.js';
import { gearPower } from './preview.js';
import { addCounts, materialDrops, materialsText, stackKey, trophiesAt } from './crafting.js';
import { areaDangers, encounterCombatants, expectedExploration, expectedFightXp, explorationPace, fightingPlayer, placeMaterialWeights } from './hunt.js';
import { itemName, randomItem } from './items.js';
import { portalArea } from './portals.js';
import { TIMED_KINDS, buffLeft } from './potions.js';
import { rewardGoods, rewardGoodsEmpty, rewardGoodsText } from './reward-goods.js';
import { lateRewards, lowLevelMultiplier } from './progression.js';
import { zoneClock, zoneMidnight } from './quests.js';
import { countEvents, createRng } from './rng.js';
import { say, word } from './text.js';
import { weekChance, weekFactor, weekFighter } from './weeks.js';
import { blesses } from './blessings.js';
import { gearKey } from './gear.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ monsterId: string, level: number, elite?: boolean, champion?: boolean }} Member One creature of a floor. */
/** @typedef {{ elite: boolean, champion?: boolean, members: Member[] }} Encounter */
/** @typedef {'regular' | 'elite' | 'champion' | 'boss'} FloorKind */
/** @typedef {{ floor: number, level: number, kind: FloorKind, draw: number, encounter: Encounter }} TowerFloor */
/** @typedef {{ id: string, minLevel: number, regular: string[], elite: string[], champion: string[] }} TowerLand A land of the towers' pool: its ordinary creatures, its elites and its champions. */
/** @typedef {import('./rng.js').Rng} Rng */

// The level of the creatures of floor `floor`: firstFloorLevel on floor 1
// (the author, 7.11.2026: "Wieże to tak jakby 1 poziom był 50ty w
// zamyśle"), each next one a level higher, at most levelCap (1397 C:
// 49 + N, at most 500).
/**
 * @param {number} floor
 * @param {Content} content
 * @returns {number}
 */
export const towerLevel = (floor, content) => Math.min(floor + content.towers.firstFloorLevel - 1, content.towers.levelCap);

// The floor a climb goes on at in a tower: the one above the highest won
// there (`best`), whatever the character's level.
/** @param {number | null | undefined} best */
export const towerTop = (best) => Math.max(0, best ?? 0) + 1;

// The System's strength on floor `floor` (1397 C): log-linear between the
// points [floor, s] of `strength.points`, the first one's before it, and
// past the last one `strength.tail` more with every floor (×1.005: 1% more
// power a floor, as the creatures' blows and HP both grow by it).
/**
 * @param {number} floor
 * @param {Content} content
 * @returns {number}
 */
export function towerStrength(floor, content) {
  /** @type {{ points: [number, number][], tail: number }} */
  const { points, tail } = content.towers.strength;
  if (floor <= points[0][0]) return points[0][1];
  const last = points[points.length - 1];
  if (floor >= last[0]) return last[1] * (1 + tail) ** (floor - last[0]);
  const next = points.findIndex(([at]) => at > floor);
  const [x0, y0] = points[next - 1];
  const [x1, y1] = points[next];
  return Math.exp(Math.log(y0) + ((Math.log(y1) - Math.log(y0)) * (floor - x0)) / (x1 - x0));
}

// What kind of floor `floor` is: several champions every bossEvery floor,
// a champion with its guards every championEvery, an elite among the
// creatures every eliteEvery, else a regular one (1393 A).
/**
 * @param {number} floor
 * @param {Content} content
 * @returns {FloorKind}
 */
export function towerKind(floor, content) {
  const { bossEvery, championEvery, eliteEvery } = content.towers.floors;
  return floor % bossEvery === 0 ? 'boss' : floor % championEvery === 0 ? 'champion' : floor % eliteEvery === 0 ? 'elite' : 'regular';
}

/** @type {WeakMap<Content, { lands: TowerLand[], byMonster: Map<string, TowerLand> }>} */
const pools = new WeakMap();

// The towers' pool: every land of the game in its order, with the
// creatures of its places (areaDangers), its ordinary ones, its elites and
// its champions apart, each once; and the land of each creature. Built
// once for each content: the game's data does not change while it runs.
/**
 * @param {Content} content
 */
function towerPool(content) {
  const built = pools.get(content);
  if (built) return built;
  /** @type {Map<string, TowerLand>} */
  const lands = new Map();
  /** @type {Map<string, TowerLand>} */
  const byMonster = new Map();
  for (const area of content.areas) {
    const region = content.regionsById[area.regionId];
    if (!lands.has(region.id)) lands.set(region.id, { id: region.id, minLevel: region.minLevel, regular: [], elite: [], champion: [] });
    const land = /** @type {TowerLand} */ (lands.get(region.id));
    for (const danger of areaDangers(area, content)) {
      const list = land[danger.champion ? 'champion' : danger.elite ? 'elite' : 'regular'];
      if (!list.includes(danger.monsterId)) list.push(danger.monsterId);
      if (!byMonster.has(danger.monsterId)) byMonster.set(danger.monsterId, land);
    }
  }
  const pool = { lands: [...lands.values()], byMonster };
  pools.set(content, pool);
  return pool;
}

// The land a creature lives in, or undefined for one of no land.
/**
 * @param {string} monsterId
 * @param {Content} content
 * @returns {TowerLand | undefined}
 */
export const towerLand = (monsterId, content) => towerPool(content).byMonster.get(monsterId);

// The creatures beaten in a tower that go into the character's
// Bestiariusz: those of the lands its level has reached, by the land's
// first level (regions.json minLevel; 1399 A: "Stwór pokonany w Wieży
// trafia do Bestiariusza tylko wtedy, gdy postać ma już poziom jego
// krainy"). The others it meets there for good once it grows into their
// land.
/**
 * @param {string[]} monsterIds
 * @param {number} level
 * @param {Content} content
 * @returns {string[]}
 */
export const towerMet = (monsterIds, level, content) => monsterIds.filter((monsterId) => (towerLand(monsterId, content)?.minLevel ?? Infinity) <= level);

/**
 * @template T
 * @param {T[]} list
 * @param {Rng} rng
 * @returns {T[]}
 */
function shuffled(list, rng) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// What waits on floor `floor`, the same for everyone, whenever (1393 A):
// drawn from floors.seed and the floor, the lands in an order of its own,
// each creature from the next land not used yet that has one of its kind
// (so every creature of a floor is of another land). A regular floor has
// size[0] to size[1] ordinary creatures; an elite's floor its elite and
// one to size[1] - 1 others; a champion's floor its champion and guards[0]
// to guards[1] guards, one of them an elite where the floor is an elite's
// one too; a boss's floor bossChampions champions. A floor of
// floors.rerolls is drawn again, its number of times over (`draw`): the
// floors whose creatures' traits made them far harder than the floors
// around them (tools/tower-walls.mjs; 1397 C).
/**
 * @param {number} floor
 * @param {Content} content
 * @returns {TowerFloor}
 */
export function towerFloor(floor, content) {
  const { floors } = content.towers;
  const level = towerLevel(floor, content);
  const kind = towerKind(floor, content);
  const draw = Number(floors.rerolls?.[String(floor)] ?? 0);
  const rng = createRng(draw > 0 ? `${floors.seed}:${floor}:${draw}` : `${floors.seed}:${floor}`);
  const order = shuffled([...towerPool(content).lands], rng);
  /** @type {Set<string>} */
  const used = new Set();
  /**
   * @param {'regular' | 'elite' | 'champion'} of
   * @returns {Member}
   */
  const take = (of) => {
    const land = /** @type {TowerLand} */ (order.find((one) => !used.has(one.id) && one[of].length > 0));
    used.add(land.id);
    return { monsterId: rng.pick(land[of]), level, ...(of === 'elite' && { elite: true }), ...(of === 'champion' && { champion: true }) };
  };
  const [fewest, most] = floors.size;
  /** @type {Member[]} */
  let members;
  if (kind === 'boss') {
    members = Array.from({ length: floors.bossChampions }, () => take('champion'));
  } else if (kind === 'champion') {
    const guards = rng.int(floors.guards[0], floors.guards[1]);
    const elite = floor % floors.eliteEvery === 0;
    members = [take('champion'), ...(elite ? [take('elite')] : []), ...Array.from({ length: elite ? guards - 1 : guards }, () => take('regular'))];
    while (members.length < fewest) members.push(take('regular'));
  } else if (kind === 'elite') {
    members = [take('elite'), ...Array.from({ length: rng.int(fewest - 1, most - 1) }, () => take('regular'))];
  } else {
    members = Array.from({ length: rng.int(fewest, most) }, () => take('regular'));
  }
  return { floor, level, kind, draw, encounter: { elite: kind === 'elite', champion: kind === 'champion' || kind === 'boss', members } };
}

/** @type {WeakMap<Content, Map<string, { hp: number, blow: number, position: string }>>} */
const unitsBuilt = new WeakMap();

// A creature of `level` as the floors' measure sees it: its HP and its
// average blow, as it comes with no strength, growth or group.
/**
 * @param {string} monsterId
 * @param {number} level
 * @param {Content} content
 */
function towerUnit(monsterId, level, content) {
  let units = unitsBuilt.get(content);
  if (!units) unitsBuilt.set(content, (units = new Map()));
  const key = `${monsterId}:${level}`;
  let unit = units.get(key);
  if (!unit) {
    const one = monsterCombatant({ monsterId, level, id: 'r' }, content);
    unit = { hp: one.maxHp, blow: ((one.weapon.min + one.weapon.max) / 2) * one.damageScale, position: one.position };
    units.set(key, unit);
  }
  return unit;
}

const ROWS = /** @type {Record<string, number>} */ ({ front: 0, middle: 1, back: 2 });

// The one group factor of a floor's creatures (1397 C): g = √(units / U),
// U the floor's size in creatures of the reference one (group.reference,
// the Wrzosowa Mara, which keeps to the median ordinary creature at every
// level): the HP to cut through, the front row first and the weakest
// first, each times the blows still coming while it stands. So a floor of
// two strong creatures is about as hard as one of five weak ones, and
// group.units is three median creatures at the hunt's group factor of
// three (0.55). The elites and champions stay harder by their own traits.
/**
 * @param {{ monsterId: string }[]} members
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export function towerGroupFactor(members, level, content) {
  const { units, reference } = content.towers.group;
  const ref = towerUnit(reference, level, content);
  const list = members
    .map(({ monsterId }) => towerUnit(monsterId, level, content))
    .map((unit) => ({ hp: unit.hp / ref.hp, blow: unit.blow / ref.blow, row: ROWS[unit.position] ?? 1 }))
    .sort((a, b) => a.row - b.row || a.hp - b.hp);
  let blows = list.reduce((sum, unit) => sum + unit.blow, 0);
  let total = 0;
  for (const unit of list) {
    total += unit.hp * blows;
    blows -= unit.blow;
  }
  return Math.sqrt(units / total);
}

// How many times stronger the creatures of the Wieża Przymierzy are with
// the character's helpers beside it (#435, 17.12.2026; the author: „Wieże
// Przymierzy są troche za trudne w stosunku do tych Solo. Nie mają być
// idealnie takie same w trudności, Przymierzy ma być trudniejsze ze wzgledu
// na złożoność to wiadomo, ale nie może być aż takiej przepaści”): each
// player of its Przymierze and each companion adds perFighter by its share
// of the character's Moc (gearPower and companionPower, the simplified
// mode's number, without the week's bonus and by the numbers alone), its whole at most. A helper as
// strong as the character or stronger counts as every fighter did from
// 1400 B on (×1.5 with two fighters, ×2 with three; before that, as many
// times as there were fighters), a weaker one less: a companion with a
// fifth of the character's Moc adds a tenth, not a half. `shares`: each
// helper's share, the players first, then the companions, as towerSides
// puts them; `times`: the creatures' strength by them, 1 alone.
/**
 * @param {{
 *   character: Record<string, any>,
 *   equipped: Record<string, any>[],
 *   partners?: { character: Record<string, any>, equipped: Record<string, any>[] }[],
 *   companions?: Record<string, any>[],
 * }} side
 * @param {Content} content
 * @returns {{ shares: number[], times: number }}
 */
export function towerHelp({ character, equipped, partners = [], companions = [] }, content) {
  if (partners.length + companions.length === 0) return { shares: [], times: 1 };
  const own = gearPower(character, equipped, content, { bare: true });
  const owner = { level: character.level, classLevel: character.classLevel };
  const shares = [
    ...partners.map((partner) => gearPower(partner.character, partner.equipped, content, { bare: true })),
    ...companions.map((companion) => companionPower(/** @type {any} */ (companion), owner, content, null, { bare: true })),
  ].map((power) => (own > 0 ? Math.min(1, Math.max(0, power / own)) : 1));
  return { shares, times: 1 + content.towers.perFighter * shares.reduce((sum, share) => sum + share, 0) };
}

// The month of `ms` on the towers' clock (Polish time) and the first month
// open.since names, counted in months.
/**
 * @param {number} ms
 * @param {Content} content
 */
function towerMonths(ms, content) {
  const [year, month] = String(content.towers.open.since).split('-').map(Number);
  const clock = zoneClock(ms, content.quests.timeZone);
  return { now: clock.year * 12 + clock.month - 1, since: year * 12 + month - 1, clock };
}

// How many floors are open at `now` (1396 A): open.floors at the start, and
// open.perMonth more from the midnight (Polish time) before the first day
// of each month from open.since on, by themselves, with no new version of
// the game: 1100 from 1.01.2027, 1200 from 1.02.2027 and so on.
/**
 * @param {number} now
 * @param {Content} content
 * @returns {number}
 */
export function towerOpenFloors(now, content) {
  const { floors, perMonth } = content.towers.open;
  const months = towerMonths(now, content);
  return floors + perMonth * Math.max(0, months.now - months.since + 1);
}

// The next floors to open after `now`: how many are open then and the
// moment they open (the midnight before the first day of the next month,
// or of open.since's while it has not come).
/**
 * @param {number} now
 * @param {Content} content
 * @returns {{ floors: number, at: number }}
 */
export function towerNextFloors(now, content) {
  const months = towerMonths(now, content);
  const next = Math.max(months.now + 1, months.since);
  const { clock } = months;
  const days = Math.round((Date.UTC(Math.floor(next / 12), next % 12, 1) - Date.UTC(clock.year, clock.month - 1, clock.day)) / 86400000);
  return { floors: towerOpenFloors(now, content) + content.towers.open.perMonth, at: zoneMidnight(now, content.quests.timeZone, days) };
}

// The champion whose trophy the first win of a floor brings: its first
// one, so a floor of several champions leaves one trophy too, as many a
// hundred floors as before the rework (four: 0.5.91 measured the trophies'
// inflow by them); undefined on a floor without one.
/**
 * @param {Encounter} encounter
 * @returns {string | undefined}
 */
export const towerTrophyChampion = (encounter) => encounter.members.find((member) => member.champion)?.monsterId;

// Whether a first win of floor `floor` brings the tower's chest (every
// chestEvery floor), and whether it brings a champion's trophy (a
// champion's or a boss's floor of a level from rewards.trophiesFrom on).
/**
 * @param {number} floor
 * @param {Content} content
 */
export const towerChestFloor = (floor, content) => floor % content.towers.chestEvery === 0;
/**
 * @param {number} floor
 * @param {Content} content
 */
export const towerTrophyFloor = (floor, content) => ['champion', 'boss'].includes(towerKind(floor, content)) && trophiesAt(towerLevel(floor, content), content);

// The inner region of a level, for the measure of a win's gold and the
// names of its items: the one whose levels hold it, past the lands the
// last one (portalArea in portals.js).
/**
 * @param {number} level
 * @param {Content} content
 * @returns {Record<string, any>}
 */
export const towerPlace = (level, content) => portalArea(level, content);

// The gold a win on floor `floor` pays: what a whole exploration of
// rewardMinutes brings on average at the floor's gold level, in the place of
// that level, loot.goldMultiplier times (the author: "zmodyfikować Wieże by
// dawały więcej niż Portale, o wiele więcej"), and since 10.12.2026 as
// many times more as loot.goldCurve gives at that level (the same curve as
// the Portal Złota's lootCurve, so a win stays far above its sweep). The
// gold level is the floor's level without levelCap (#451, 18.12.2026): the
// creatures stop at level 500 on floor 451, but every next floor still pays
// more (1396 A: the new floors "trudniejsze i z lepszymi nagrodami"), and
// since 0.8.7 every floor pays more than the one below it, also where the
// place changes (towerBaseGold). For a character of class level `classLevel`, a part of
// it from the late class levels on (lateRewards), 0 for all of it.
/**
 * @param {number} floor
 * @param {Content} content
 * @param {number} [classLevel]
 * @returns {number}
 */
export function towerGold(floor, content, classLevel = 0) {
  return Math.round(towerBaseGold(floor, content) * lateRewards(classLevel, content));
}

// The level a floor's gold is measured at: its creatures' level without
// levelCap.
/**
 * @param {number} floor
 * @param {Content} content
 */
const towerGoldLevel = (floor, content) => floor + content.towers.firstFloorLevel - 1;

// The whole gold of floor `floor` by its gold level alone (towerGold).
/**
 * @param {number} floor
 * @param {Content} content
 */
function towerLevelGold(floor, content) {
  const { rewardMinutes, loot } = content.towers;
  const level = towerGoldLevel(floor, content);
  return expectedExploration(towerPlace(level, content), level, rewardMinutes, content).gold * loot.goldMultiplier * classLevelFactor(level, loot.goldCurve);
}

// A floor's measure by `of`, but at least loot.minRisePerFloor (a gold or
// an XP) more than the floor below's (a new place's first levels bring a little less than
// the last levels of the place before it; #456, the author: „na wyższym
// poziomie Wieży ma być więcej złota i nagród niż niżej”). Kept in `tables`
// per content from floor 1 up, so a floor is worked out once.
/**
 * @param {WeakMap<Content, number[]>} tables
 * @param {(floor: number, content: Content) => number} of
 * @param {number} floor
 * @param {Content} content
 * @returns {number}
 */
function risingByFloor(tables, of, floor, content) {
  const at = Math.max(1, Math.floor(floor));
  let table = tables.get(content);
  if (!table) tables.set(content, (table = [0]));
  const rise = content.towers.loot.minRisePerFloor;
  for (let next = table.length; next <= at; next++) table.push(Math.max(table[next - 1] + rise, of(next, content)));
  return table[at];
}

// The whole gold of floor `floor`: towerLevelGold, more than the floor
// below's.
/** @type {WeakMap<Content, number[]>} */
const towerGoldTables = new WeakMap();
/**
 * @param {number} floor
 * @param {Content} content
 */
const towerBaseGold = (floor, content) => risingByFloor(towerGoldTables, towerLevelGold, floor, content);

// The XP a win on floor `floor` pays before the character's own shares
// (towerFight): what one fight of an exploration brings on average at the
// floor's gold level (towerGoldLevel, without levelCap) in the place of that
// level (expectedFightXp), loot.xpMultiplier times, and more than the floor
// below's (#456, 18.12.2026; the author: „po prostu na wyższym poziomie
// Wieży ma być więcej złota i nagród niż niżej, tyle”). Until
// 0.8.7 a win paid its own creatures' XP: a floor of five creatures paid
// more than the one above it of two, and from floor 451 on (the creatures'
// levelCap) it grew no more. loot.xpMultiplier keeps the XP of floors 1 to
// 450 together as it was (tools: the sum of their creatures' XP over the
// sum of expectedFightXp).
/** @type {WeakMap<Content, number[]>} */
const towerXpTables = new WeakMap();
/**
 * @param {number} floor
 * @param {Content} content
 */
const towerLevelXp = (floor, content) => {
  const level = towerGoldLevel(floor, content);
  return expectedFightXp(towerPlace(level, content), level, content) * content.towers.loot.xpMultiplier;
};
/**
 * @param {number} floor
 * @param {Content} content
 * @returns {number}
 */
export const towerXp = (floor, content) => risingByFloor(towerXpTables, towerLevelXp, floor, content);

// The step of a table by the floor (loot.materials.rarities, loot.items):
// the last one whose fromFloor the floor has reached, so the higher the
// floor, the rarer (1395 A).
/**
 * @param {{ fromFloor: number, rarities: Record<string, number> }[]} steps
 * @param {number} floor
 * @returns {Record<string, number>}
 */
const stepAt = (steps, floor) => (steps.filter((step) => step.fromFloor <= floor).at(-1) ?? steps[0]).rarities;

// The rarity weights of a tower material on floor `floor`
// (loot.materials.rarities): the lowest rarity of the step stands for the
// creature's own, the others are the chances of a rarer piece.
/**
 * @param {number} floor
 * @param {Content} content
 * @returns {Record<string, number>}
 */
export const towerMaterialRarities = (floor, content) => stepAt(content.towers.loot.materials.rarities, floor);

// The creatures whose materials a win after a fight with `enemies` brings,
// each with its weight: the ordinary creatures fought (not the elite,
// whose trophy it is not, nor the champions), each as often as its
// rarity's materialChance lets it leave its material, as on an
// exploration (a common pelt oftener than a rare feather). On a floor of
// elites and champions alone, the ordinary creatures of their lands, each
// land alike and each of its places alike, as the places' fights leave
// them (placeMaterialWeights in hunt.js), as the guild's chests give a
// land's pieces (landMaterial).
/**
 * @param {{ monsterId: string }[]} enemies
 * @param {Content} content
 * @returns {{ monsterId: string, weight: number }[]}
 */
function towerCreatures(enemies, content) {
  /** @type {Map<string, number>} */
  const weights = new Map();
  for (const { monsterId } of enemies) {
    const material = content.materialsByMonster[monsterId];
    const monster = content.monstersById[monsterId];
    if (!material || monster?.elite || monster?.champion) continue;
    weights.set(monsterId, (weights.get(monsterId) ?? 0) + content.raritiesById[material.rarity].materialChance);
  }
  if (weights.size > 0) return [...weights].map(([monsterId, weight]) => ({ monsterId, weight }));
  const lands = [...new Set(enemies.map(({ monsterId }) => towerLand(monsterId, content)?.id).filter((id) => id !== undefined))];
  for (const id of lands) {
    /** @type {Record<string, any>[]} */
    const places = content.regionsById[/** @type {string} */ (id)].areas;
    for (const place of places) {
      const list = placeMaterialWeights(place, place.maxLevel, content);
      const total = list.reduce((sum, one) => sum + one.weight, 0);
      if (total <= 0) continue;
      for (const { monsterId, weight } of list) weights.set(monsterId, (weights.get(monsterId) ?? 0) + weight / total / places.length / lands.length);
    }
  }
  return [...weights].map(([monsterId, weight]) => ({ monsterId, weight }));
}

// The rarity weights of a tower's item on floor `floor` (loot.items).
/**
 * @param {number} floor
 * @param {Content} content
 * @returns {Record<string, number>}
 */
export const towerItemRarities = (floor, content) => stepAt(content.towers.loot.items, floor);

// The rarity of a tower's item on floor `floor` (towerItemRarities), with
// the Ołtarz Systemu's `luck` (luckyRarities).
/**
 * @param {number} floor
 * @param {Rng} rng
 * @param {Content} content
 * @param {number} [luck]
 * @returns {string}
 */
export const towerItemRarity = (floor, rng, content, luck = 0) => rng.weighted(Object.entries(luckyRarities(towerItemRarities(floor, content), luck, content)), ([, weight]) => weight)[0];

// Rarity weights with the Ołtarz Systemu's luck (#525, fortress.js): every
// rarity above the commonest of `weights` `luck` more likely, as the luck
// makes the rarer items of an exploration more likely (rarityWeights in
// items.js); without luck, or with one rarity, as they are.
/**
 * @param {Record<string, number>} weights
 * @param {number} luck
 * @param {Content} content
 * @returns {Record<string, number>}
 */
export function luckyRarities(weights, luck, content) {
  const ids = Object.keys(weights);
  if (!(luck > 0) || ids.length < 2) return weights;
  const order = content.rarities.map((/** @type {{ id: string }} */ rarity) => rarity.id);
  const commonest = ids.reduce((low, id) => (order.indexOf(id) < order.indexOf(low) ? id : low));
  return Object.fromEntries(ids.map((id) => [id, id === commonest ? weights[id] : weights[id] * (1 + luck)]));
}

// The chance that a win on floor `floor` brings an item too (loot.items'
// step of the floor; since 10.12.2026 it grows with the floor, the author:
// „więcej powinno lecieć przedmiotów lepszych, bo jednak trochę za mało
// leci, szczególnie na wyższych poziomach Wież”).
/**
 * @param {number} floor
 * @param {Content} content
 * @returns {number}
 */
export function towerItemChance(floor, content) {
  /** @type {{ fromFloor: number, chance: number }[]} */
  const steps = content.towers.loot.items;
  return (steps.filter((step) => step.fromFloor <= floor).at(-1) ?? steps[0]).chance;
}

// The sure loot of an elite's, a champion's and several champions' floor
// (loot.floorItems; the author, 10.12.2026: „Chodzi szczególnie o poziomy
// elit i czempionów”): so many items of the character's class, each at
// least of the data's `rarity` (`atLeast`), one more every full moreEvery
// floors; null on a regular floor.
/**
 * @param {number} floor
 * @param {Content} content
 * @returns {{ count: number, atLeast: string } | null}
 */
export function towerFloorItems(floor, content) {
  const { floorItems } = content.towers.loot;
  const kind = towerKind(floor, content);
  const sure = kind === 'regular' ? null : floorItems[kind];
  return sure ? { count: sure.count + Math.floor(floor / floorItems.moreEvery), atLeast: sure.rarity } : null;
}

// The rarity weights of a sure item on floor `floor`: the floor's
// (towerItemRarities), the rarities below `atLeast` giving their weight to
// it, so the rarer ones keep their odds (1370–1375), and since 0.7.80 the
// rarities above it floorItems.rarer times their weight (#383, the author,
// 16.12.2026: „można trochę zwiększyć jednak częstotliwość wypadania,
// dosłownie troszkę - rzadszych przedmiotów z wież, szczególnie na
// istotniejszych poziomach”).
/**
 * @param {number} floor
 * @param {string} atLeast
 * @param {Content} content
 * @returns {Record<string, number>}
 */
export function towerItemRaritiesFrom(floor, atLeast, content) {
  const order = content.rarities.map((/** @type {{ id: string }} */ rarity) => rarity.id);
  const least = order.indexOf(atLeast);
  const rarer = content.towers.loot.floorItems.rarer ?? 1;
  /** @type {Record<string, number>} */
  const weights = { [atLeast]: 0 };
  for (const [id, weight] of Object.entries(towerItemRarities(floor, content))) {
    const rank = order.indexOf(id);
    const key = rank < least ? atLeast : id;
    weights[key] = (weights[key] ?? 0) + (rank > least ? weight * rarer : weight);
  }
  if (weights[atLeast] <= 0) delete weights[atLeast];
  return weights;
}

// The materials a win on floor `floor` brings for certain (the author:
// "rzadkie łupy i materiały szczególnie legendarne i mityczne na
// odpowiednich poziomach", and on 1.12.2026: „Za dużo też zewsząd leci
// mitycznych, boskich a nawet legendarnych materiałów i przedmiotów”):
// loot.materials.pieces pieces, each of one of the creatures of
// towerCreatures, its rarity drawn by the floor (towerMaterialRarities) and
// never below its species' own, so mostly the species' own and now and
// then a rarer one. `more`: the share more of the Tropiciel's trait
// (tracker), a part of a piece by chance.
/**
 * @param {number} floor
 * @param {{ monsterId: string }[]} enemies
 * @param {Rng} rng
 * @param {Content} content
 * @param {number} [more]
 * @returns {Record<string, number>}
 */
export function towerMaterials(floor, enemies, rng, content, more = 1) {
  const creatures = towerCreatures(enemies, content);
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
// id (tools/loot-flow.mjs counts with them, with another floor's weights
// as `rarities`).
/**
 * @param {number} floor
 * @param {{ monsterId: string }[]} enemies
 * @param {Content} content
 * @param {Record<string, number>} [rarities]
 * @returns {Record<string, number>}
 */
export function towerMaterialOdds(floor, enemies, content, rarities = towerMaterialRarities(floor, content)) {
  const creatures = towerCreatures(enemies, content);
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

// The bonuses of the potions and events at work in a tower's fight (#525,
// the author, 20.12.2026: „Niech mikstury i bonusy na określoną ilość walk
// działają w Wieżach […] jedna próba Wieży to 1 walka i zużywa tyle z
// bonusu/mikstury”): of `buffs` (potions.js) each kind with fights left, at
// its bonus. Every entry is one fight of each of them.
/**
 * @param {Record<string, { fights: number, bonus: number }> | null | undefined} buffs
 * @returns {Record<string, number>}
 */
export const towerOn = (buffs) =>
  Object.fromEntries(TIMED_KINDS.filter((kind) => buffLeft(buffs, kind) > 0).map((kind) => [kind, /** @type {Record<string, any>} */ (buffs)[kind].bonus]));

// The two sides of an entry's fight on floor `floor` (towerFight), and of
// its sample fights (towerChance): the character, beside it in the Wieża
// Przymierzy the other players of its Drużyna and its companions, against
// the floor's group (towerFight says how). `plan`: towerFloor's floor;
// `player`: the character's own combatant; `on`: the bonuses at work in it
// (towerOn of `buffs`, the character's potions and events in fights).
/**
 * @param {{
 *   character: Record<string, any>,
 *   equipped: Record<string, any>[],
 *   name: string,
 *   floor: number,
 *   partners?: { character: Record<string, any>, equipped: Record<string, any>[], name: string }[],
 *   companions?: Record<string, any>[],
 *   trophies?: Record<string, any>,
 *   week?: Record<string, any> | null,
 *   buffs?: Record<string, { fights: number, bonus: number }>,
 *   blessing?: { kind: string, bonus: number, fights: number } | null,
 * }} options
 * @param {Content} content
 */
export function towerSides({ character, equipped, name, floor, partners = [], companions = [], trophies = {}, week = null, buffs = {} }, content) {
  const plan = towerFloor(floor, content);
  // The character's strengthening potions, and the strengthenings and
  // curses of events, still at work (#525: towerOn), as in a fight of an
  // exploration (fightingPlayer); its partners fight as they are.
  const on = towerOn(buffs);
  // combatant.js and companions.js are not checked yet: their options are
  // typed by their defaults alone (hp, area). A mixed floor has no land,
  // so no land's trait (area: null).
  const fighter = weekFighter(character, week);
  const base = playerCombatant(/** @type {any} */ ({ character: fighter, equipped, name, area: null }), content);
  const player = Object.keys(on).length > 0 ? fightingPlayer(/** @type {any} */ ({ unit: base, character: fighter, equipped, name, area: null, hp: base.hp, on }), content) : base;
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
      inTower(playerCombatant(/** @type {any} */ ({ character: weekFighter(partner.character, week), equipped: partner.equipped, name: partner.name, area: null, id: `p${index + 1}` }), content), partner.character.evolution),
    ),
    // The character's companions, stronger by its own class level
    // (companionBoost in companions.js).
    ...companions.map((companion, index) =>
      inTower(companionCombatant(companion, /** @type {any} */ ({ area: null, id: `a${index + 1}`, level: character.level, classLevel: character.classLevel }), content), companionForm(companionAt(companion, character, content), content)?.id),
    ),
  ];
  // Alone on a floor (the Wieża Solo), the monsters have only a share of the
  // late and end game's growth, as no companion helps (the author: 438.3 A).
  const alone = allies.length === 1;
  // The System's strength of the floor (1397 C), for blows and HP alike, in
  // the Wieża Przymierzy towerHelp's times over (1400 B, by the helpers' Moc
  // since #435). From class level 250 of the highest of its players the
  // creatures are stronger (the myth game, fightingClassLevel in
  // combatant.js), but here no more for each player of the Drużyna beside
  // the character, as on a trip (partyStrength; the author, 19.11.2026:
  // „szczególnie z drużyną”): towerHelp counts every helper already, and
  // the two together left the Wieża Przymierzy with players far harder
  // than the Wieża Solo (#435).
  const power = towerStrength(floor, content) * towerHelp({ character, equipped, partners, companions }, content).times;
  const classLevel = fightingClassLevel([character, ...partners.map((partner) => partner.character)]);
  const enemies = encounterCombatants(plan.encounter, content, {
    growth: alone ? content.balance.monsters.soloGrowth : 1,
    strength: [power, power],
    classLevel,
    groupFactor: towerGroupFactor(plan.encounter.members, plan.level, content),
  });
  return { plan, player, allies, enemies, on };
}

// One entry: a fight on floor `floor` (the author: "wspinaczka nie zajmuje
// postaci: kilka wejść dziennie, wynik od razu"), the character at full HP
// with no potions to drink, though with the strengthening potions and the
// events' bonuses and curses at work (`buffs`) and the Ołtarz Systemu's
// blessing of the day (`blessing`), the entry one fight of each (#525),
// beside it in the Wieża Przymierzy the other players of
// its Drużyna as they are (`partners`, as in parties.js) and its
// companions. The floor's group is towerFloor's, at its level, each
// creature with the floor's group factor (towerGroupFactor) and the
// System's strength of the floor (towerStrength) for its blows and its HP,
// in the Wieża Przymierzy towerHelp's times that; a mixed floor has no
// land, so no land's trait counts. A win pays far more than a portal (the
// author: "zmodyfikować Wieże by dawały więcej niż Portale, o wiele
// więcej"): the XP of towerXp, rising with the floor (the companions and
// the other players take their shares of it as on an exploration), the
// gold of towerGold, the materials of towerMaterials and, by towerItemChance, an
// item of the character's class it can wear, of the character's level
// (1395 A: "przedmioty z Wież mają poziom postaci, a nie piętra") and of a
// rarity of towerItemRarities. An elite's, a champion's and several
// champions' floor leaves its sure items too (towerFloorItems), and every
// win supplies of the professions (loot.goods pieces of rewardGoods, at the
// character's level, at most the floor's, a part of a piece by chance since
// 0.7.80, #383; `goods`). A champion leaves its trophy (its
// material) only at the first win of its floor in this tower
// (`championTrophy`, the server knows; the author: 483 A), and then for
// certain, else none, and only from the floor's level of trophiesFrom on
// (crafting.js); of several champions the first one (towerTrophyChampion).
// A win of a chestEvery
// floor the first time in this tower (`chest`, the server knows) brings
// the tower's chest too: one more such item. Returns a hunt of one fight,
// for applyHunt and huntReport, with `tower`; its place (areaId) is the
// one of the character's level, which names its items. `week`: the week
// of the year of the entry (weeks.js), or null: its share more (or less) of
// the win's XP and gold, of the chance of the loot's item, of the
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
 *   buffs?: Record<string, { fights: number, bonus: number }>,
 *   blessing?: { kind: string, bonus: number, fights: number } | null,
 * }} options
 * @param {Content} content
 * @returns {Record<string, any>}
 */
export function towerFight({ character, equipped, name, floor, seed, partners = [], companions = [], trophies = {}, chest = false, championTrophy = false, week = null, buffs = {}, blessing = null }, content) {
  const place = towerPlace(character.level, content);
  const rng = createRng(`${seed}:fight`);
  const tuning = content.balance.hunt;
  const { texts } = content.towers;
  const pace = explorationPace(content.towers.rewardMinutes, content);
  const lengthed = pace.timeFactor * (1 + pace.lengthBonus);
  const partyXp = 1 - companions.length * content.settlement.companions.xpCost - partners.length * content.balance.parties.xpCost;
  const moreMaterials = (1 + trackerMaterials(character, companions, content)) * weekFactor(week, 'materials');
  const { plan, player, allies, enemies, on } = towerSides({ character, equipped, name, floor, partners, companions, trophies, week, buffs }, content);
  // The Ołtarz Systemu's blessing of the day (fortress.js) works in the
  // entry, won or lost, as in one fight of an exploration (#525): its share
  // more XP or gold of a win, or its luck for the rarer items.
  const blessed = blessing && blessing.fights > 0 ? blessing : null;
  /** @param {string} kind */
  const blessedBy = (kind) => (blessed && blesses(blessed, kind) ? 1 + blessed.bonus : 1);
  const luck = blessed && blesses(blessed, 'luck') ? blessed.bonus : 0;
  const fight = simulateFight({ allies, enemies, rng, content, record: true, trait: null });
  const won = fight.won === true;
  const hpAfter = Math.max(0, fight.units.find((/** @type {{ id: string }} */ unit) => unit.id === player.id)?.hp ?? 0);

  let xp = 0;
  let gold = 0;
  /** @type {Record<string, number>} */
  let materials = {};
  /** @type {Record<string, any>[]} */
  const items = [];
  let lootItem = null;
  /** @type {Record<string, any>[]} */
  const sureItems = [];
  let goods = null;
  if (won) {
    const trophyFrom = towerTrophyChampion(plan.encounter);
    for (const enemy of enemies) {
      const monster = content.monstersById[enemy.monsterId];
      // A champion's trophy, its own material (483 A), from the floor's
      // level of trophiesFrom on (crafting.js), one a floor.
      if (monster.champion && enemy.monsterId === trophyFrom) materials = addCounts(materials, materialDrops(enemy.monsterId, enemy.level, 1, rng, content, /** @type {any} */ (championTrophy && trophiesAt(plan.level, content))));
    }
    // The floor's XP (towerXp), less for a character far above the level of
    // its creatures, as on an exploration.
    xp = Math.round(towerXp(floor, content) * lowLevelMultiplier(character.level, plan.level, content) * (1 + tuning.soloXpBonus) * lengthed * partyXp * weekFactor(week, 'xp') * blessedBy('xp'));
    // The tower's loot (towerGold, towerMaterials), far above a portal's.
    gold = Math.round(towerGold(floor, content, character.classLevel ?? 0) * weekFactor(week, 'gold') * blessedBy('gold'));
    materials = addCounts(materials, towerMaterials(floor, enemies, rng, content, moreMaterials));
    // items.js is not checked yet: its options are typed by their defaults
    // alone (classId, rarityId and area have none). Of the character's
    // level, its rarity by the floor (1395 A).
    const classItem = () =>
      randomItem(character.level, rng, content, /** @type {any} */ ({ classId: gearKey(character.classId, character.evolution, content), maxClassLevel: character.classLevel, rarityId: towerItemRarity(floor, rng, content, luck), area: place }));
    // The loot's item drawn first, so the chest changes nothing else.
    const lucky = rng.chance(weekChance(towerItemChance(floor, content), week, 'items'));
    if (chest) items.push(classItem());
    if (lucky) {
      lootItem = classItem();
      items.push(lootItem);
    }
    // The floor's sure loot and the supplies, each from its own seed, so
    // they change nothing else.
    const sure = towerFloorItems(floor, content);
    if (sure) {
      const sureRng = createRng(`${seed}:floor-items`);
      const weights = Object.entries(luckyRarities(towerItemRaritiesFrom(floor, sure.atLeast, content), luck, content));
      for (let index = 0; index < sure.count; index++) {
        const rarityId = sureRng.weighted(weights, ([, weight]) => weight)[0];
        const item = randomItem(character.level, sureRng, content, /** @type {any} */ ({ classId: gearKey(character.classId, character.evolution, content), maxClassLevel: character.classLevel, rarityId, area: place }));
        sureItems.push(item);
        items.push(item);
      }
    }
    // Half a piece on a regular floor is one every other win (#383).
    const goodsPieces = countEvents(content.towers.loot.goods[plan.kind] ?? 0, createRng(`${seed}:goods-pieces`));
    goods = rewardGoods({ level: Math.min(character.level, plan.level), pieces: goodsPieces, seed }, content);
  }

  const enemyList = enemies.map((/** @type {{ name: string, level: number }} */ enemy) => word(content, '{name} (poz. {level})', { name: enemy.name, level: enemy.level })).join(', ');
  const start = { boss: 'bossStart', champion: 'championStart', elite: 'eliteStart', regular: 'fightStart' }[plan.kind];
  // The towers' own words for the start, not the forest's and the road's.
  const lines = [say(texts, start, floor, { enemies: enemyList })];
  if (won) {
    lines.push(say(content.texts, 'victory', floor), word(content, '+{xp} XP, +{gold} złota.', { xp, gold }));
    if (Object.keys(materials).length > 0) lines.push(say(content.texts, 'materials', floor, { materials: materialsText(materials, content) }));
    for (const item of items) lines.push(say(texts, item === lootItem ? 'loot' : sureItems.includes(item) ? `${plan.kind}Item` : 'chest', floor, { item: itemName(item, content) }));
    if (goods && !rewardGoodsEmpty(goods)) lines.push(say(texts, 'goods', floor, { goods: rewardGoodsText(goods, content) }));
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
    areaId: place.id,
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
    // The entry is one fight of each potion and event bonus at work, and of
    // the Ołtarz's blessing (#525), which the server takes off them; the
    // report's lines name them (huntReport).
    buffFights: Object.fromEntries(Object.keys(on).map((kind) => [kind, 1])),
    ...(blessed && { blessingKind: blessed.kind, blessingFights: 1 }),
    // The supplies of the win (rewardGoods), for the server to store.
    ...(goods && !rewardGoodsEmpty(goods) && { goods }),
    // The week of the entry, for the report's line (weeks.js).
    ...(week && { week }),
    tower: {
      floor,
      level: plan.level,
      kind: plan.kind,
      won,
      elite: plan.encounter.elite,
      champion: plan.encounter.champion ?? false,
      chest: won && chest,
      lootItem: lootItem !== null,
      sureItems: sureItems.length,
      text: say(texts, won ? 'won' : 'lost', floor, { floor }),
    },
  };
}

// The sample fights of towerChance: TOWER_CHANCE_SAMPLES, and where all of
// them or all but one went the same way, TOWER_CHANCE_MORE more, so that
// „poniżej 1%” and „ponad 99%” stand on enough fights.
export const TOWER_CHANCE_SAMPLES = 100;
export const TOWER_CHANCE_MORE = 300;

// The chance to win floor `floor` with the climbers of an entry (towerFight's
// options, without the seed; a player's idea from Discord, the author,
// 13.12.2026: „liczenie prawdopodobieństwa pokonania danego poziomu”): the
// share of sample fights won, each as the entry fights it but from its own
// seed, the floor's and its number (common random numbers, as threat.js
// draws them), so the same climbers always get the same chance and a change
// among them moves only the fights it changes. { won, fights }.
/**
 * @param {Parameters<typeof towerSides>[0]} options
 * @param {Content} content
 * @returns {{ won: number, fights: number }}
 */
export function towerChance(options, content) {
  const { allies, enemies } = towerSides(options, content);
  /** @param {number} from @param {number} to */
  const wonOf = (from, to) => {
    let won = 0;
    for (let n = from; n < to; n++) {
      if (simulateFight({ allies, enemies, rng: createRng(`tower-chance:${options.floor}:${n}`), content, trait: null }).won === true) won += 1;
    }
    return won;
  };
  let fights = TOWER_CHANCE_SAMPLES;
  let won = wonOf(0, fights);
  if (won <= 1 || won >= fights - 1) {
    won += wonOf(fights, fights + TOWER_CHANCE_MORE);
    fights += TOWER_CHANCE_MORE;
  }
  return { won, fights };
}
