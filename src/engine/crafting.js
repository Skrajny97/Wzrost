// @ts-check
// Materials and the Stół rozbiórki (data/materials.json). A creature
// beaten in a fight may leave a material, at the rarity of its species
// (its `rarity` in monsters.json) or, sometimes, a rarity or more higher:
// since #295 the one universal material, the same from every creature
// (the author, 12.12.2026: „Niepotrzebnie jest ich tyle że każdy stwór ma
// swój. Powinny być uniwersalne, bo nie mają osobnych zastosowań”). The table
// turns each material into one part of the same rarity and takes items apart
// into several parts of theirs, for free, one order after another, each
// taking its time. Its first levels open the higher rarities, and the last
// ones may add extra parts to an order. Parts wait for the professions.
//
// Stored state: materials { "material:rare": 2 }, parts { scraps: 5 } and
// the queue, a list of orders with their start and end. An order is done once
// its end has passed, and its parts count from then on. Until then it can
// leave the queue with all it took given back (takeOffQueue). The server
// passes the time and the random seed.

import { campBonus } from './camp.js';
import { countEvents } from './rng.js';
import { nameInText } from './text.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {import('./rng.js').Rng} Rng */
/** @typedef {Record<string, number>} Counts Pieces by key: materials by stack, parts and minerals by id. */
/** @typedef {Record<string, any>} Item An item as the bag keeps it. */
/** @typedef {Record<string, any>} Order An order of the Stół rozbiórki's queue. */
/** @typedef {{ materials: Counts, parts: Counts, queue: Order[] }} Crafting The table's state. */
/** @typedef {{ level: number, pace: number, maxRarity: number, bonusChance: number }} Table The Stół rozbiórki at the camp's levels (craftTable). */

// A material at one rarity, as the store keeps it: "material:rare".
/**
 * @param {string} materialId
 * @param {string} rarityId
 * @returns {string}
 */
export const stackKey = (materialId, rarityId) => `${materialId}:${rarityId}`;

/**
 * @param {string} key
 * @returns {{ materialId: string, rarityId: string }}
 */
export function parseStack(key) {
  const at = key.lastIndexOf(':');
  return { materialId: key.slice(0, at), rarityId: key.slice(at + 1) };
}

// A material key the data knows: an existing material at an existing rarity.
/**
 * @param {unknown} key
 * @param {Content} content
 * @returns {boolean}
 */
export function knownStack(key, content) {
  if (typeof key !== 'string' || !key.includes(':')) return false;
  const { materialId, rarityId } = parseStack(key);
  return Object.hasOwn(content.materialsById, materialId) && Object.hasOwn(content.raritiesById, rarityId);
}

// A stack key from before #295, of a creature's own material
// ("wolf-pelt:rare"), as the universal material's of that rarity
// ("material:rare"); any other key as it is (also an order's "any:rare",
// settlement.js). What was saved before #295 is read through it
// (canonicalCounts).
/**
 * @param {string} key
 * @param {Content} content
 * @returns {string}
 */
export function canonicalStack(key, content) {
  if (typeof key !== 'string' || !key.includes(':')) return key;
  const { materialId, rarityId } = parseStack(key);
  if (materialId === 'any' || Object.hasOwn(content.materialsById, materialId) || !Object.hasOwn(content.raritiesById, rarityId)) return key;
  return stackKey(content.materials[0].id, rarityId);
}

// Pieces by stack with the keys from before #295 summed into the universal
// material's (canonicalStack): "wolf-pelt:rare": 10 and "crow-feather:rare":
// 5 come back as "material:rare": 15 (the author's plan of 12.12.2026:
// „sumując sztuki tej samej rzadkości”). The same object when no key is
// old, so a caller can tell whether anything changed.
/**
 * @param {Counts} counts
 * @param {Content} content
 * @returns {Counts}
 */
export function canonicalCounts(counts, content) {
  if (!counts || Object.keys(counts).every((key) => canonicalStack(key, content) === key)) return counts;
  /** @type {Counts} */
  const sum = {};
  for (const [key, count] of Object.entries(counts)) {
    const canonical = canonicalStack(key, content);
    sum[canonical] = (sum[canonical] ?? 0) + count;
  }
  return sum;
}

// The pieces got in a trade or from the Skrzynia Konta, by "kind:key"
// (characters.foreign_stacks: "herb:comfrey", "material:wolf-pelt:rare"),
// with the materials' keys from before #295 summed as canonicalCounts sums
// them ("material:material:rare"); the other kinds as they are. The same
// object when no key is old.
/**
 * @param {Counts} foreign
 * @param {Content} content
 * @returns {Counts}
 */
export function canonicalForeign(foreign, content) {
  const KIND = 'material:';
  const canonical = (/** @type {string} */ key) => (key.startsWith(KIND) ? KIND + canonicalStack(key.slice(KIND.length), content) : key);
  if (!foreign || Object.keys(foreign).every((key) => canonical(key) === key)) return foreign;
  /** @type {Counts} */
  const sum = {};
  for (const [key, count] of Object.entries(foreign)) sum[canonical(key)] = (sum[canonical(key)] ?? 0) + count;
  return sum;
}

// Whether a creature is an ordinary one, not an elite or a champion: what
// hands out materials by the creatures met or living somewhere (the
// residents' presents, the orbs, the Osada's orders) leaves out theirs, as
// it left out their trophies before #295, so that it gives no rarer ones.
/**
 * @param {string} monsterId
 * @param {Content} content
 * @returns {boolean}
 */
export function ordinaryCreature(monsterId, content) {
  const monster = content.monstersById[monsterId];
  return Boolean(monster && !monster.elite && !monster.champion);
}

// What the scrapper pays for one piece of a material, before the camp's Skup
// złomu: sellGold times the sell factor of its rarity (proposal 1: "cena
// rośnie z rzadkością").
/**
 * @param {string} rarityId
 * @param {Content} content
 * @returns {number}
 */
export const materialPrice = (rarityId, content) => content.balance.crafting.sellGold * content.raritiesById[rarityId].sell;

// How many grades a stack stands above its material's lowest rarity: since
// #295 the universal material's, the commonest (a stack from before #295
// counts as the universal material's, canonicalStack).
/**
 * @param {string} key
 * @param {Content} content
 * @returns {number}
 */
export function gradeSteps(key, content) {
  const { materialId, rarityId } = parseStack(canonicalStack(key, content));
  /** @param {string} id */
  const index = (id) => content.rarities.findIndex((/** @type {{ id: string }} */ rarity) => rarity.id === id);
  return Math.max(0, index(rarityId) - index(content.materialsById[materialId].rarity));
}

// Adds counts from `more` to `counts`, without zeros.
/**
 * @param {Counts} counts
 * @param {Counts} more
 * @returns {Counts}
 */
export function addCounts(counts, more) {
  const sum = { ...counts };
  for (const [key, count] of Object.entries(more)) {
    const total = (sum[key] ?? 0) + count;
    if (total > 0) sum[key] = total;
    else delete sum[key];
  }
  return sum;
}

// A character's stacks of the materials of one rarity, in the order a need
// of that rarity takes them (piecesOfRarity): the material it holds the
// most pieces of first, on a tie the one first by its id.
/**
 * @param {Counts | null | undefined} materials
 * @param {string} rarityId
 * @param {Content} content
 * @returns {[string, number][]}
 */
export function stacksOfRarity(materials, rarityId, content) {
  /**
   * @param {string} a
   * @param {string} b
   */
  const byId = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  return Object.entries(materials ?? {})
    .filter(([key, count]) => count > 0 && knownStack(key, content) && parseStack(key).rarityId === rarityId)
    .sort(([a, x], [b, y]) => y - x || byId(parseStack(a).materialId, parseStack(b).materialId));
}

// How many pieces of materials of one rarity the character holds in all.
/**
 * @param {Counts | null | undefined} materials
 * @param {string} rarityId
 * @param {Content} content
 * @returns {number}
 */
export const heldOfRarity = (materials, rarityId, content) => stacksOfRarity(materials, rarityId, content).reduce((sum, [, count]) => sum + count, 0);

// The pieces a need of `count` materials of one rarity takes, by stack
// key: the Kowadło's from +5 on (upgradeMaterials in items.js), the
// Kuźnia's and the Zaklinaczka's zaklęcie afiksu. Any materials of that
// rarity add up (the author: 481 B), and the pieces go first from the
// material the character holds the most of (stacksOfRarity), so its single
// rarer pieces stay. Null when all of them together are fewer.
/**
 * @param {Counts | null | undefined} materials
 * @param {{ rarity: string, count: number }} need
 * @param {Content} content
 * @returns {Counts | null}
 */
export function piecesOfRarity(materials, { rarity, count }, content) {
  /** @type {Counts} */
  const taken = {};
  let left = count;
  for (const [key, held] of stacksOfRarity(materials, rarity, content)) {
    if (left <= 0) break;
    taken[key] = Math.min(held, left);
    left -= taken[key];
  }
  return left > 0 ? null : taken;
}

// Such a need as the pages show it: the pieces of that rarity held in all
// (`have`) and those it would take (`takes`: each stack's key, material,
// name and pieces, as piecesOfRarity picks them), or null while too few.
/**
 * @param {Counts | null | undefined} materials
 * @param {{ rarity: string, count: number } & Record<string, any>} need
 * @param {Content} content
 */
export function rarityNeedView(materials, need, content) {
  const pieces = piecesOfRarity(materials, need, content);
  return {
    ...need,
    have: heldOfRarity(materials, need.rarity, content),
    takes:
      pieces &&
      Object.entries(pieces).map(([key, count]) => {
        const { materialId, label } = materialView(key, count, content);
        return { key, materialId, label, count };
      }),
  };
}

// Whether the trophies of elites and champions come at `level` from the
// sources beside an exploration's own fights: the chests of the guild (the
// Bestia Gildii, the Wyprawa Gildii) and of the World Boss (at their
// creature's level, or the character's in the boss's band), and the
// champions' floors of the Wieże (at the floor's level): from
// rewards.trophiesFrom on (the author, 1.12.2026: „problem jest raczej z
// roznymi zrodlami tych legendarnych, mitycznych i boskich przedmiotow oraz
// materiałów na nizszych (do 150 poziomu) lvlach. One raczej nie są aż tak
// wcześnie potrzebne”). Below it the chests give as many pieces of the
// land's ordinary creatures instead (landMaterial in hunt.js), and a
// champion's floor no trophy.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {boolean}
 */
export const trophiesAt = (level, content) => level >= (content.balance.rewards.trophiesFrom ?? 0);

// The chances that a creature of `level` leaves its material one, two or
// more rarities above its species' (the author: the second grade sometimes,
// the third much more rarely at low levels, and higher grades later). The
// first grows with the level between its floor and its cap, each further
// one is `materialRarityStepRatio` of the one before, and one more grade
// opens every `materialRarityStepEvery` levels.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {number[]}
 */
export function rarityUpChances(level, content) {
  const { materialRarityUpPerLevel, materialRarityUpMin, materialRarityUpMax, materialRarityStepRatio, materialRaritySteps, materialRarityStepEvery } =
    content.balance.rewards;
  const first = Math.min(materialRarityUpMax, Math.max(materialRarityUpMin, Math.max(0, level) * materialRarityUpPerLevel));
  const steps = materialRaritySteps + Math.floor(Math.max(0, level - 1) / materialRarityStepEvery);
  return Array.from({ length: steps }, (_, step) => first * materialRarityStepRatio ** step);
}

// Those chances with `rarer` more of each (0.5: half as often again), each
// at most certain: the Laboratorium Gildii's Tropienie (1354) and the portals'
// pieces (portals.json, `rarer`).
/**
 * @param {number} level
 * @param {number} rarer
 * @param {Content} content
 * @returns {number[]}
 */
export function rarerChances(level, rarer, content) {
  const chances = rarityUpChances(level, content);
  return rarer > 0 ? chances.map((chance) => Math.min(1, chance * (1 + rarer))) : chances;
}

/**
 * @param {string} rarityId
 * @param {Content} content
 * @returns {number}
 */
const rarityIndex = (rarityId, content) => content.rarities.findIndex((/** @type {{ id: string }} */ rarity) => rarity.id === rarityId);

// The rarity `steps` above `rarityId`, at most the last one.
/**
 * @param {string} rarityId
 * @param {number} steps
 * @param {Content} content
 * @returns {string}
 */
export function raisedRarity(rarityId, steps, content) {
  return content.rarities[Math.min(rarityIndex(rarityId, content) + steps, content.rarities.length - 1)].id;
}

// What a beaten creature of `level` leaves, as { stackKey: count }. `weight`
// is its part of the fight: the share of the exploration's time the fight
// stands for, the group factor and a demanding encounter. So the material
// comes at the same rate per hour whatever the length, and a fight that
// stands for many can leave more than one. A champion is a trophy: it
// leaves its own material almost always, one piece, whatever the length;
// `trophy` settles it instead of the chance, one piece for certain (true)
// or none (false), as in the Wieże (towers.js). `rarer`: the share more of
// the chances of a piece a rarity or more above its species' (the
// Laboratorium Gildii's Tropienie from its 11th level, 1354), each at most
// certain; with none, the draws are as ever.
/**
 * @param {string} monsterId
 * @param {number} level
 * @param {number} weight
 * @param {Rng} rng
 * @param {Content} content
 * @param {boolean | null} [trophy]
 * @param {number} [rarer]
 * @returns {Counts}
 */
export function materialDrops(monsterId, level, weight, rng, content, trophy = null, rarer = 0) {
  const material = content.materialsByMonster[monsterId];
  /** @type {Counts} */
  const found = {};
  if (!material) return found;
  const count = content.monstersById[monsterId]?.champion
    ? Number(trophy ?? rng.chance(content.balance.rewards.championMaterialChance))
    : countEvents(content.raritiesById[material.rarity].materialChance * weight, rng);
  const chances = rarerChances(level, rarer, content);
  for (let i = 0; i < count; i++) {
    const key = materialPiece(material, chances, rng, content);
    found[key] = (found[key] ?? 0) + 1;
  }
  return found;
}

// One piece of a material as a creature leaves it, by its stack key: one
// draw against `chances` (rarityUpChances at the creature's level), under
// the first a rarity higher than its species', under the second two, and so
// on. Also a party event's materials (party-events.js).
/**
 * @param {Record<string, any>} material
 * @param {number[]} chances
 * @param {Rng} rng
 * @param {Content} content
 * @returns {string}
 */
export function materialPiece(material, chances, rng, content) {
  const roll = rng.next();
  return stackKey(material.id, raisedRarity(material.rarity, chances.filter((chance) => roll < chance).length, content));
}

// The odds of the rarities a piece of `rarityId` comes out at, drawn
// against `chances` (rarityUpChances, each below the one before) as
// materialPiece draws it: a step up for each chance the draw falls under.
// By rarity id, adding up to 1 (tools/loot-flow.mjs counts with them).
/**
 * @param {string} rarityId
 * @param {number[]} chances
 * @param {Content} content
 * @returns {Record<string, number>}
 */
export function raisedOdds(rarityId, chances, content) {
  /** @type {Record<string, number>} */
  const odds = {};
  for (let steps = 0; steps <= chances.length; steps++) {
    const share = (steps === 0 ? 1 : chances[steps - 1]) - (steps < chances.length ? chances[steps] : 0);
    if (share <= 0) continue;
    const id = raisedRarity(rarityId, steps, content);
    odds[id] = (odds[id] ?? 0) + share;
  }
  return odds;
}

// A stack as the report and the table show it, by the name of its rarity
// (#295): "Materiał rzadki", in a sentence "materiał rzadki" (in English
// with the name's capitals, nameInText). A stack from before #295 shows as
// the universal material's (canonicalStack), so nothing saved then breaks
// a view.
/**
 * @param {string} key
 * @param {number} count
 * @param {Content} content
 */
export function materialView(key, count, content) {
  const { materialId, rarityId } = parseStack(canonicalStack(key, content));
  const material = content.materialsById[materialId];
  const rarity = content.raritiesById[rarityId];
  const name = material.names?.[rarityId] ?? material.name;
  return {
    key: stackKey(materialId, rarityId),
    materialId,
    name,
    label: nameInText(name, content),
    rarity: rarity.id,
    rarityName: rarity.name,
    color: rarity.color,
    count,
    part: content.partsByRarity[rarity.id].name,
  };
}

// "materiał pospolity, materiał rzadki ×2" for a line of the report.
/**
 * @param {Counts} found
 * @param {Content} content
 * @returns {string}
 */
export function materialsText(found, content) {
  return Object.entries(found)
    .map(([key, count]) => {
      const { label } = materialView(key, count, content);
      return count > 1 ? `${label} ×${count}` : label;
    })
    .join(', ');
}

// What taking an item apart gives (the author, 22.12.2026: „ogólnie
// legendarny przedmiot zawsze daje legendarne części i tak w przypadku każdej
// rzadkości i każdego przedmiotu - to samo z jubilerstwem i kruszcami”): the
// parts of the item's rarity, more for a higher item level and for each
// upgrade. An item made in the Warsztat (`crafted`) gives back half the parts
// it took (madeParts). One that came out rarer than it was ordered, by luck
// or by the smith, gives one part of its own rarity for every `luckyParts`
// it took, and what is left over is a chance of one more. When it took fewer,
// it has that chance alone, and gives the half it took when the chance fails,
// at least one, of the rarity ordered.
//
// `count`: the parts that are sure; `chance`: the chance of a part more
// (`partId`, `chance`), with what comes when it fails (`otherwise`), if
// anything; `gem`: the chance of jewellery's gem (jewelSalvage). The page
// tells an item's odds from here, never how they will fall.
/** @typedef {{ partId: string, count: number, minerals?: Counts, chance?: { partId: string, chance: number, otherwise: { partId: string, count: number } | null }, gem?: { id: string, chance: number } }} SalvageOdds */
/**
 * @param {Item} item
 * @param {Content} content
 * @returns {SalvageOdds}
 */
export function salvageOdds(item, content) {
  const { salvageBase, salvageLevelStep, luckyParts } = content.balance.crafting;
  const upgrade = item.upgrade ?? 0;
  const partId = content.partsByRarity[item.rarity].id;
  if (item.crafted) {
    const ordered = content.partsByRarity[item.crafted.rarity]?.id ?? partId;
    const half = madeParts(item.crafted, upgrade);
    if (ordered === partId) return { partId, count: half };
    const count = Math.floor(item.crafted.parts / luckyParts);
    const chance = (item.crafted.parts % luckyParts) / luckyParts;
    if (chance === 0) return { partId, count };
    return { partId, count, chance: { partId, chance, otherwise: count > 0 ? null : { partId: ordered, count: Math.max(1, half) } } };
  }
  const count = salvageBase + Math.floor(item.level / salvageLevelStep) + upgrade;
  const jewel = jewelSalvage(item, count, content);
  return jewel ? { partId, count: jewel.parts, minerals: jewel.minerals, ...(jewel.gem && { gem: jewel.gem }) } : { partId, count };
}

// The item with its draws for the Stół rozbiórki (`rolls`), made once, when
// it is first taken apart, and kept with it from then on: an order called
// off gives the item back, and it falls the same way the next time, whatever
// was changed in it meanwhile.
/**
 * @param {Item} item
 * @param {Rng} rng
 * @param {Content} content
 * @returns {Item}
 */
export function withRolls(item, rng, content) {
  if (item.rolls) return item;
  const { chance, gem } = salvageOdds(item, content);
  return chance || gem ? { ...item, rolls: { part: rng.next(), gem: rng.next() } } : item;
}

// What the Stół rozbiórki makes of an item with its draws (withRolls): the
// parts, of one kind, and jewellery's minerals. Without them no chance falls.
/**
 * @param {Item} item
 * @param {Content} content
 * @returns {{ partId: string, count: number, minerals?: Counts }}
 */
export function salvageYield(item, content) {
  const { partId, count, minerals, chance, gem } = salvageOdds(item, content);
  const { part = 1, gem: gemRoll = 1 } = item.rolls ?? {};
  const once = !chance ? { partId, count } : part < chance.chance ? { partId, count: count + 1 } : (chance.otherwise ?? { partId, count });
  const parts = item.twice ? { ...once, count: twiceParts(item, once, content) } : once;
  return minerals ? { ...parts, minerals: gem && gemRoll < gem.chance ? addCounts(minerals, { [gem.id]: 1 }) : minerals } : parts;
}

// The parts of the item the oak's Podwójna rozbiórka doubles (3369; `twice`,
// how many times, on the item as it is ordered): a made one of the rarity
// it was ordered in never gives back more than it took.
/**
 * @param {Item} item
 * @param {{ partId: string, count: number }} once
 * @param {Content} content
 */
function twiceParts(item, { partId, count }, content) {
  const ordered = item.crafted && content.partsByRarity[item.crafted.rarity]?.id === partId;
  return ordered ? Math.max(count, Math.min(count * item.twice, item.crafted.parts)) : count * item.twice;
}

// The item among `items` that gains the most by it: the rarest part, then
// the most of them.
/**
 * @param {Item[]} items
 * @param {number} times
 * @param {Content} content
 * @returns {Item | null}
 */
export function bestTwice(items, times, content) {
  const worth = (/** @type {Item} */ item) => {
    const { partId, count } = salvageYield(item, content);
    const more = twiceParts({ ...item, twice: times }, { partId, count }, content) - count;
    return more > 0 ? content.rarities.findIndex((/** @type {{ id: string }} */ rarity) => rarity.id === content.partsById[partId].rarity) * 1000 + more : 0;
  };
  return items.reduce((/** @type {Item | null} */ best, item) => (worth(item) > (best ? worth(best) : 0) ? item : best), null);
}

// The parts the table's time for an item is counted by: the sure ones, so
// the time tells nothing of the chance.
/**
 * @param {Item} item
 * @param {Content} content
 */
export const salvageWork = (item, content) => Math.max(1, salvageOdds(item, content).count);

// How many parts a made item (`crafted`: the parts it took and the upgrade it
// came with) gives back at an upgrade.
/**
 * @param {{ parts: number, upgrade: number }} crafted
 * @param {number} upgrade
 * @returns {number}
 */
function madeParts(crafted, upgrade) {
  const half = Math.floor(crafted.parts / 2);
  return Math.max(half, Math.min(half + Math.max(0, upgrade - crafted.upgrade), Math.floor((crafted.parts * 3) / 5)));
}

// Jewellery, a base the Szlifiernia sets (a ring, an amulet, a talisman),
// gives more for Jubilerstwo than for Rzemiosło (the author: „Niech
// wisiory amulety pierscienie itd. dają też z rozbiórki bardziej rzeczy do
// Jubilerstwa niż do Rzemieślnictwa”): `partsDivisor` times fewer parts, at
// least one (made in the Szlifiernia, one alone), as many pieces of the ore of its rarity's setting as it would
// have given parts, and with `gemChance` the gem of its own rarity (every
// time it would let a jewel be made, taken apart and made again for nothing
// but time). The minerals come at once.
/**
 * @param {Item} item
 * @param {number} count
 * @param {Content} content
 * @returns {{ parts: number, minerals: Counts, gem?: { id: string, chance: number } } | null}
 */
function jewelSalvage(item, count, content) {
  const tuning = content.jewelcrafting?.salvage;
  if (!tuning || !content.jewelcrafting.ores[item.slot]) return null;
  /** @type {Counts} */
  const minerals = {};
  const ore = content.minerals.find((/** @type {Record<string, any>} */ mineral) => mineral.kind === 'ore' && mineral.for.includes(item.rarity));
  if (ore) minerals[ore.id] = count;
  const gem = content.minerals.find((/** @type {Record<string, any>} */ mineral) => mineral.kind === 'gem' && mineral.rarity === item.rarity && !mineral.setOnly);
  // Made in the Szlifiernia (`jewel`) it took no parts, so it gives madeParts
  // of them (3131 A, 22.12.2026); found, as the parts of any other item.
  const parts = item.jewel ? tuning.madeParts : Math.max(1, Math.floor(count / tuning.partsDivisor));
  return { parts, minerals, ...(gem && { gem: { id: gem.id, chance: tuning.gemChance } }) };
}

// The Stół rozbiórki in the data: the building whose effect is craftSpeed.
/**
 * @param {Content} content
 * @returns {Record<string, any> | undefined}
 */
export const tableBuilding = (content) => content.buildings.find((/** @type {Record<string, any>} */ building) => building.effect.kind === 'craftSpeed');

// The table at the camp's levels: its level; its pace, 0 until it stands,
// then 1 plus its bonus; the highest rarity it takes, as an index into the
// rarities (effect.rarities names one for each level, the last one for every
// level from there on), and the chance of an extra part for each part an
// order makes (effect.bonusPerLevel for each level from bonusFromLevel).
/**
 * @param {Record<string, number>} levels
 * @param {Content} content
 * @returns {Table}
 */
export function craftTable(levels, content) {
  const building = tableBuilding(content);
  const level = building ? (levels[building.id] ?? 0) : 0;
  if (!building || level === 0) return { level: 0, pace: 0, maxRarity: -1, bonusChance: 0 };
  const { rarities, bonusFromLevel, bonusPerLevel } = building.effect;
  return {
    level,
    pace: 1 + campBonus(levels, 'craftSpeed', content),
    maxRarity: rarityIndex(rarities[Math.min(level, rarities.length) - 1], content),
    bonusChance: Math.max(0, level - bonusFromLevel + 1) * bonusPerLevel,
  };
}

// How fast the table works at the camp's levels: 0 until it stands.
/**
 * @param {Record<string, number>} levels
 * @param {Content} content
 * @returns {number}
 */
export const craftPace = (levels, content) => craftTable(levels, content).pace;

// The table's level that takes a rarity.
/**
 * @param {string} rarityId
 * @param {Content} content
 * @returns {number}
 */
export function craftLevelFor(rarityId, content) {
  const index = rarityIndex(rarityId, content);
  return /** @type {Record<string, any>} */ (tableBuilding(content)).effect.rarities.findIndex((/** @type {string} */ cap) => rarityIndex(cap, content) >= index) + 1;
}

// Whether the table takes a rarity.
/**
 * @param {{ maxRarity: number }} table
 * @param {string} rarityId
 * @param {Content} content
 * @returns {boolean}
 */
export const craftTakes = (table, rarityId, content) => rarityIndex(rarityId, content) <= table.maxRarity;

// Minutes the table needs for `count` parts of a rarity at its pace: the
// rarity's craftMinutes for each part, times crafting.minutesFactor (0.05
// since 24.11.2026, twenty times faster at every level; the author:
// „zmienię czas trwania i zwiększę kolejkę”, four times faster first, then
// „jeszcze przyspiesz od nowego poziomu … tak z 5 razy”), at least a
// minute. An order keeps the minutes it was given: those made before go on
// as they were.
/**
 * @param {string} rarityId
 * @param {number} count
 * @param {number} pace
 * @param {Content} content
 * @returns {number}
 */
export function craftMinutes(rarityId, count, pace, content) {
  const { minutesFactor } = content.balance.crafting;
  return Math.max(1, Math.round((count * content.raritiesById[rarityId].craftMinutes * minutesFactor) / pace));
}

// The state at `now`: the parts of every finished order, with its extra
// ones, are in `parts` and the order is gone from the queue. `done` lists
// those orders.
/**
 * @param {Crafting} state
 * @param {number} now
 * @returns {Crafting & { done: Order[] }}
 */
export function settleCrafting({ materials, parts, queue }, now) {
  const done = queue.filter((order) => order.endsAt <= now);
  /** @type {Counts} */
  const made = {};
  for (const order of done) made[order.partId] = (made[order.partId] ?? 0) + order.parts + (order.bonus ?? 0);
  return { materials, parts: addCounts(parts, made), queue: queue.filter((order) => order.endsAt > now), done };
}

// An order at the end of the queue: it starts when the one before it ends.
// It keeps when it was ordered, and counts for the quests and the Próby
// Gildii once it ends (`countsAtEnd`, countedAtEnd), so one taken off the
// queue never counted.
/**
 * @param {Order[]} queue
 * @param {Order} order
 * @param {number} minutes
 * @param {number} now
 * @returns {Order[]}
 */
function append(queue, order, minutes, now) {
  const startsAt = Math.max(now, queue.at(-1)?.endsAt ?? now);
  return [...queue, { ...order, orderedAt: now, countsAtEnd: true, startsAt, endsAt: startsAt + minutes * 60000 }];
}

// An item as the bag keeps it, without its place there (id, equippedSlot):
// an order taking it apart keeps it, to give it back if it leaves the queue.
/**
 * @param {Item} item
 * @returns {Item}
 */
const storedItem = ({ id: _id, equippedSlot: _slot, ...item }) => item;

// The pieces of a stack an order takes that came from a trade: the
// Encyklopedia counts only the rest as the character's own (ownDiscoveries
// in encyclopedia.js, `foreign` by "material:<stack>"), and the character's
// own pieces go first. They are marked as traded again if the order leaves
// the queue.
/**
 * @param {Counts} foreign
 * @param {string} key
 * @param {number} held
 * @param {number} count
 * @returns {number}
 */
function tradedPieces(foreign, key, held, count) {
  return Math.max(0, Math.min(foreign[`material:${key}`] ?? 0, held) - (held - count));
}

// The extra parts of an order of `parts`, known from its start, shown when it ends.
/**
 * @param {number} parts
 * @param {Table} table
 * @param {Rng} rng
 * @returns {number}
 */
const bonusParts = (parts, table, rng) => (table.bonusChance > 0 ? countEvents(parts * table.bonusChance, rng) : 0);

// Orders for stacks of materials, one order each, while the queue has
// room: a whole stack, or as many of its pieces as `counts` gives for its
// key (the author: "Powinna być mozliwosc przerobienia pojedynczej sztuki
// danego materiału nie wszystkie danej jakości"). `state` is settled at
// `now`; `table` is craftTable(). A stack of a rarity the table does not
// take yet stays. `foreign` is the character's record of pieces from trades
// (tradedPieces). Returns the new state, the number of stacks ordered and of
// those too rare.
/**
 * @param {Crafting} state
 * @param {string[]} keys
 * @param {Table} table
 * @param {number} now
 * @param {Rng} rng
 * @param {Content} content
 * @param {Counts} [counts]
 * @param {Counts} [foreign]
 */
export function orderMaterials(state, keys, table, now, rng, content, counts = {}, foreign = {}) {
  const limit = content.balance.crafting.queueLimit;
  let { materials, queue } = state;
  let ordered = 0;
  let tooRare = 0;
  for (const key of keys) {
    const held = materials[key] ?? 0;
    const count = Math.min(held, counts[key] ?? held);
    if (count <= 0) continue;
    const { rarityId } = parseStack(key);
    if (!craftTakes(table, rarityId, content)) {
      tooRare += 1;
      continue;
    }
    if (queue.length >= limit) continue;
    const traded = tradedPieces(foreign, key, held, count);
    const order = {
      kind: 'material',
      key,
      count,
      partId: content.partsByRarity[rarityId].id,
      parts: count,
      bonus: bonusParts(count, table, rng),
      ...(traded > 0 && { traded }),
    };
    queue = append(queue, order, craftMinutes(rarityId, count, table.pace, content), now);
    materials = addCounts(materials, { [key]: -count });
    ordered += 1;
  }
  return { state: { ...state, materials, queue }, ordered, tooRare };
}

// The minerals an item taken apart gives at once: jewellery's ore and gem
// (salvageYield), and the gem set in any item in Jubilerstwo, which falls
// out and goes back to the character's minerals (the author's 757 B,
// 10.11.2026: „kamień wypada i wraca do Twoich minerałów”); a gem the data
// no longer knows is not given. Null when there are none.
/**
 * @param {Item} item
 * @param {Content} content
 * @returns {Counts | null}
 */
export function salvageMinerals(item, content) {
  const { minerals } = salvageYield(item, content);
  const gem = item.gem && content.mineralsById[item.gem] ? { [item.gem]: 1 } : null;
  return minerals || gem ? addCounts(minerals ?? {}, gem ?? {}) : null;
}

// An order to take an item apart. `state` is settled at `now`; the caller
// checks that the table takes the item's rarity and the queue has room, and
// removes the item. The order keeps the item, and the minerals it gives at
// once (`minerals`, salvageMinerals), to give back and take back if it
// leaves the queue: the item comes back with its gem in it.
/**
 * @param {Crafting} state
 * @param {Item} item
 * @param {string} name
 * @param {Table} table
 * @param {number} now
 * @param {Rng} rng
 * @param {Content} content
 * @returns {Crafting}
 */
export function orderSalvage(state, item, name, table, now, rng, content) {
  const { partId, count } = salvageYield(item, content);
  const minerals = salvageMinerals(item, content);
  const order = {
    kind: 'item',
    name,
    rarity: item.rarity,
    partId,
    parts: count,
    bonus: bonusParts(count, table, rng),
    items: [storedItem(item)],
    ...(minerals && { minerals }),
  };
  return { ...state, queue: append(state.queue, order, craftMinutes(item.rarity, salvageWork(item, content), table.pace, content), now) };
}

// Orders to take several items apart at once ("Rozbierz kilka", the author:
// "zaznaczać które chcemy (i możemy) przedmioty i dać do rozbiórki"): one
// order for each kind of part, so a handful of items takes a place or two in
// the queue and not one each. The parts and the minutes are those of taking
// the items apart one by one, added up. `entries` are { item, name }; an
// order of one item keeps its name, one of more has `count` items and no
// name. Each order keeps its items and their minerals, as orderSalvage's.
// The caller checks as for orderSalvage, and room for every order.
/**
 * @param {Crafting} state
 * @param {{ item: Item, name: string }[]} entries
 * @param {Table} table
 * @param {number} now
 * @param {Rng} rng
 * @param {Content} content
 * @returns {Crafting}
 */
export function orderSalvageMany(state, entries, table, now, rng, content) {
  /** @type {Map<string, { name: string, rarity: string, items: Item[], parts: number, minutes: number, minerals: Counts | null }>} */
  const groups = new Map();
  for (const { item, name } of entries) {
    const { partId, count } = salvageYield(item, content);
    const minerals = salvageMinerals(item, content);
    const group = groups.get(partId) ?? { name, rarity: item.rarity, items: [], parts: 0, minutes: 0, minerals: null };
    groups.set(partId, {
      ...group,
      items: [...group.items, storedItem(item)],
      parts: group.parts + count,
      minutes: group.minutes + craftMinutes(item.rarity, salvageWork(item, content), table.pace, content),
      minerals: minerals ? addCounts(group.minerals ?? {}, minerals) : group.minerals,
    });
  }
  let { queue } = state;
  for (const [partId, group] of groups) {
    const order =
      group.items.length === 1
        ? { kind: 'item', name: group.name, rarity: group.rarity, partId, parts: group.parts }
        : { kind: 'item', count: group.items.length, rarity: content.partsById[partId].rarity, partId, parts: group.parts };
    const kept = { items: group.items, ...(group.minerals && { minerals: group.minerals }) };
    queue = append(queue, { ...order, bonus: bonusParts(group.parts, table, rng), ...kept }, group.minutes, now);
  }
  return { ...state, queue };
}

// Whether an order can leave the queue with all it took given back: one of
// materials always; one taking items apart only from 0.1.65 on, when
// orders began to keep their items (before, the item was gone at once).
/**
 * @param {Order} order
 * @returns {boolean}
 */
export const orderCancellable = (order) => order.kind === 'material' || Array.isArray(order.items);

// The work of an order for the narrator's quests and the Próby Gildii, by
// their kind: the pieces of materials processed or the items salvaged, and
// when it was ordered. An order from before 0.1.65 does not know when it
// was ordered: its start stands for it.
/**
 * @param {Order} order
 * @returns {{ kind: string, pieces: number, orderedAt: number }}
 */
export function orderWork(order) {
  const pieces = order.kind === 'material' ? order.count : (order.items?.length ?? order.count ?? 1);
  return { kind: order.kind === 'material' ? 'process' : 'salvage', pieces, orderedAt: order.orderedAt ?? order.startsAt };
}

// The work of the orders done (settleCrafting's `done`) that counts now for
// the narrator's quests and the Próby Gildii: those that count at their end
// (`countsAtEnd`, every order made since the author's „zrób też tak zeby
// zadania rozbiórki przedmiotów liczyły się po zakończonej rozbiórce bo
// inaczej bedzie mozna anulować rozbiórkę a zadanie zaliczone”). An older
// order counted when it was ordered, so not again. Each as orderWork gives it.
/**
 * @param {Order[]} done
 */
export const countedAtEnd = (done) => done.filter((order) => order.countsAtEnd === true).map(orderWork);

// Orders one after another, each as long as it was: the first starts at its
// own start, or now when that was still to come (an order waiting whose
// turn came early), and each next one as the one before it ends.
/**
 * @param {Order[]} orders
 * @param {number} now
 * @returns {Order[]}
 */
function inLine(orders, now) {
  /** @type {Order[]} */
  const queue = [];
  for (const order of orders) {
    const startsAt = queue.length === 0 ? Math.min(order.startsAt, now) : /** @type {Order} */ (queue.at(-1)).endsAt;
    queue.push({ ...order, startsAt, endsAt: startsAt + order.endsAt - order.startsAt });
  }
  return queue;
}

// A waiting order moved to another place in the queue (the author's 905 C,
// after a player's note: „Do zrobienia w stole do rozbiórki jakiś shuffle w
// kolejce”): the order `id` goes right before the order `before`, or last
// with null. The order at work stays first: it does not move, and nothing
// goes before it. The orders after it run one after another from its end
// again (inLine), each as long as it was, so their "Gotowe o" are counted
// anew and the queue ends when it did; nothing else of them changes.
// `state` is settled at `now`. A move the queue does not allow gives its
// `reason`: `gone` for an order not in the queue (done, taken off or never
// there), `running` for the order at work, `first` for a place before it
// and `changed` when the order `before` is no longer there.
/**
 * @param {Crafting} state
 * @param {unknown} id
 * @param {unknown} before
 * @param {number} now
 * @returns {{ state: Crafting, reason?: undefined } | { reason: 'gone' | 'running' | 'first' | 'changed', state?: undefined }}
 */
export function moveInQueue(state, id, before, now) {
  const at = typeof id === 'string' ? state.queue.findIndex((order) => order.id === id) : -1;
  if (at < 0) return { reason: 'gone' };
  if (at === 0) return { reason: 'running' };
  if (before === id) return { state };
  const others = state.queue.filter((_, index) => index !== at);
  const to = before === null ? others.length : others.findIndex((order) => order.id === before);
  if (to < 0) return { reason: 'changed' };
  if (to === 0) return { reason: 'first' };
  return { state: { ...state, queue: inLine([...others.slice(0, to), state.queue[at], ...others.slice(to)], now) } };
}

// Orders taken off the queue ("Usuń z kolejki", "Usuń wszystkie"; the
// author: „nie wiem czy jest sens karania za takie pomyłki”), `ids` of
// orderCancellable ones in `state`, settled at `now`: their materials are
// back with the character's, and the orders after them move up, each keeping
// its length, so whichever comes first starts now when the one at work goes
// (its work so far is lost). Also returns what goes back to the bag
// (`items`), what they gave at once and now goes (`minerals` of jewellery,
// `patterns` taught), the traded pieces of each stack (`traded`, by stack)
// and the `work` the quests and the trials counted for the orders of the
// queue that counted when ordered (orderWork; those made before work began
// to count at the end), `cancelled` for those leaving. An order that
// counts at its end has counted nothing yet, so it takes nothing back.
/**
 * @param {Crafting} state
 * @param {Set<unknown>} ids
 * @param {number} now
 */
export function takeOffQueue(state, ids, now) {
  const leaving = state.queue.filter((order) => ids.has(order.id));
  const queue = inLine(state.queue.filter((order) => !ids.has(order.id)), now);
  /** @type {Counts} */
  const back = {};
  /** @type {Counts} */
  const traded = {};
  for (const order of leaving.filter((one) => one.kind === 'material')) {
    back[order.key] = (back[order.key] ?? 0) + order.count;
    if (order.traded) traded[order.key] = (traded[order.key] ?? 0) + order.traded;
  }
  return {
    state: { ...state, materials: addCounts(state.materials, back), queue },
    items: leaving.flatMap((order) => order.items ?? []),
    minerals: leaving.reduce((/** @type {Counts} */ sum, order) => addCounts(sum, order.minerals ?? {}), {}),
    patterns: [...new Set(leaving.flatMap((order) => order.patterns ?? []))],
    traded,
    work: state.queue.filter((order) => order.countsAtEnd !== true).map((order) => ({ ...orderWork(order), cancelled: ids.has(order.id) })),
  };
}

// The patterns `ids` that the items of orders taken off the queue taught,
// with the orders staying (`queue`, after takeOffQueue). A pattern stays
// known while an order staying holds an item of its base, as that item
// would have taught it, and its mark moves onto the first such order: taken
// off later, that order hides it in turn (the author: a pattern "znów się
// ukrywa, chyba że w kolejce czeka inny przedmiot tego wzoru (wtedy on go
// odsłania)"). The others are `hidden`.
/**
 * @param {Order[]} queue
 * @param {string[]} ids
 * @returns {{ queue: Order[], hidden: string[] }}
 */
export function patternsKept(queue, ids) {
  let kept = queue;
  /** @type {string[]} */
  const hidden = [];
  for (const id of ids) {
    const at = kept.findIndex((order) => (order.items ?? []).some((/** @type {Item} */ item) => item.base === id));
    if (at < 0) {
      hidden.push(id);
      continue;
    }
    kept = kept.map((order, index) => (index === at && !(order.patterns ?? []).includes(id) ? { ...order, patterns: [...(order.patterns ?? []), id] } : order));
  }
  return { queue: kept, hidden };
}
