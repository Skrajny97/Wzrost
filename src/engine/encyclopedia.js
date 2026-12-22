// @ts-check
// The Encyklopedia (DECISIONS.md, "Encyklopedia"): what a character has got
// so far, in tabs and tiers, each entry with where to get it
// (data/encyclopedia.json). Its record (`discovered`, characters.discovered)
// keeps a key for what the character has held: "item:sword" with the best
// rarity got (the rarity's index + 1), "potion:…", "herb:…", "part:…",
// "mineral:…" (Górnictwo's gems and ores) and "material:material:rare" for
// each rarity of the universal material (#295; up to it "material:
// wolf-pelt:rare" for each grade of each creature's material, kept in the
// record), each 1. A full set of items, or a count of discoveries reached,
// opens a chest once (`claimed`, by the chest's id). Up to #295 a material
// held in the grade of its species and the trophy's grades above it was a
// trophy: blows against its creature hit harder (1758 A: no trophies since;
// the Warownia's Sala trofeów stays, fortress.js).

import { knownStack, stackKey } from './crafting.js';
import { gearWearers } from './gear.js';
import { baseClasses, baseClassLevel, baseFamily } from './items.js';
import { jewelPatternLevel, jewelPatternMade } from './jewelcraft.js';
import { mealBonusText } from './cooking.js';
import { professionOpen, professionState, professionUnlockLevel } from './professions.js';
import { shopLevelFor } from './shop.js';
import { tannerySellsFrom } from './tannery.js';
import { say } from './text.js';
import { trophyBook } from './trophies.js';
import { partSource, patternLevel, patternMade } from './workshop.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {Record<string, any>} Entry An entry of the game's data: a rarity, a tier, a creature's material… */
/** @typedef {Record<string, number>} Discovered The record of discoveries by key (characters.discovered). */
/** @typedef {{ items?: Entry[], potions?: Record<string, number>, herbs?: Record<string, number>, pantry?: Record<string, number>, materials?: Record<string, number>, parts?: Record<string, number>, minerals?: Record<string, number> }} Held What a character holds. */
/** @typedef {{ id: string, tier: number, name: string, bases: string[] }} ItemSet A set of item bases, with a chest. */
/** @typedef {{ id: string, tab: string, chest: any, set?: ItemSet, count?: number }} Chest A chest of the Encyklopedia. */
/** @typedef {Chest & { have: number, need: number, opened: boolean, ready: boolean }} ChestState A chest with how far it is. */
/** @typedef {{ level: number, classLevel: number, professions: Record<string, any> }} Levels A character's levels. */
/** @typedef {{ levels?: Levels | null, patterns?: string[], hidden?: string[] }} Maker The character at a pattern: its levels, the patterns it learned by taking items apart (characters.patterns) and the professions this deployment hides (features.js). */
/** @typedef {{ profession: string, open: boolean, reason: string | null }} Way The way from an entry to its pattern: the profession's screen, open, or shut with why. */

/**
 * @param {string} rarityId
 * @param {Content} content
 * @returns {number}
 */
const rarityIndex = (rarityId, content) => content.rarities.findIndex((/** @type {Entry} */ rarity) => rarity.id === rarityId);
/**
 * @param {Content} content
 * @param {string} key
 * @param {Record<string, unknown>} [vars]
 * @returns {string}
 */
const text = (content, key, vars) => say(content.encyclopedia.texts, key, 0, vars);
/**
 * @param {number} from
 * @param {number} to
 * @returns {string}
 */
const levels = (from, to) => (from === to ? `${from}` : `${from}–${to}`);

// The keys of what a character holds now: its items, worn or in the bag
// (each base with the best rarity among them), and its potions, herbs, the
// Spiżarnia's goods, grades of materials, parts and minerals.
/**
 * @param {Held} held
 * @param {Content} content
 * @returns {Discovered}
 */
export function heldDiscoveries({ items = [], potions = {}, herbs = {}, pantry = {}, materials = {}, parts = {}, minerals = {} }, content) {
  /** @type {Discovered} */
  const found = {};
  for (const item of items) {
    if (!Object.hasOwn(content.basesById, item.base)) continue;
    const key = `item:${item.base}`;
    found[key] = Math.max(found[key] ?? 0, rarityIndex(item.rarity, content) + 1);
  }
  for (const [kind, held, known] of [
    ['potion', potions, content.potionsById],
    ['herb', herbs, content.herbsById],
    ['pantry', pantry, content.pantryById],
    ['part', parts, content.partsById],
    ['mineral', minerals, content.mineralsById],
  ]) {
    for (const [id, count] of Object.entries(held)) if (count > 0 && Object.hasOwn(known, id)) found[`${kind}:${id}`] = 1;
  }
  for (const [key, count] of Object.entries(materials)) if (count > 0 && knownStack(key, content)) found[`material:${key}`] = 1;
  return found;
}

// The discoveries of what the character holds by its own doing (the
// author: "postac sama musi wytworzyć przedmiot albo zdobyć żeby zaliczylo w
// Encyklopedii"): no item got in a Wymiana or from another character
// through the Skrzynia Konta (data.traded, data.chest), and of each stack of
// potions, herbs, materials, parts and minerals only what is over the
// pieces got in a trade.
// `foreign` holds those pieces by key ("herb:comfrey": 2), used up first;
// it comes back with what is still held of them.
/**
 * @param {Held} held
 * @param {Record<string, number>} foreign
 * @param {Content} content
 * @returns {{ found: Discovered, foreign: Record<string, number> }}
 */
export function ownDiscoveries({ items = [], potions = {}, herbs = {}, pantry = {}, materials = {}, parts = {}, minerals = {} }, foreign, content) {
  /** @type {Record<string, number>} */
  const left = {};
  /**
   * @param {string} kind
   * @param {Record<string, number>} held
   */
  const own = (kind, held) =>
    Object.fromEntries(
      Object.entries(held).map(([id, count]) => {
        const traded = Math.min(foreign[`${kind}:${id}`] ?? 0, count);
        if (traded > 0) left[`${kind}:${id}`] = traded;
        return [id, count - traded];
      }),
    );
  const found = heldDiscoveries(
    {
      items: items.filter((item) => !item.traded && !item.chest),
      potions: own('potion', potions),
      herbs: own('herb', herbs),
      pantry: own('pantry', pantry),
      materials: own('material', materials),
      parts: own('part', parts),
      minerals: own('mineral', minerals),
    },
    content,
  );
  return { found, foreign: left };
}

// The record with what is held now added, or null when nothing is new.
/**
 * @param {Discovered} stored
 * @param {Discovered} held
 * @returns {Discovered | null}
 */
export function mergeDiscoveries(stored, held) {
  /** @type {Discovered | null} */
  let merged = null;
  for (const [key, value] of Object.entries(held)) {
    if ((Object.hasOwn(stored, key) ? stored[key] : 0) >= value) continue;
    merged ??= { ...stored };
    merged[key] = value;
  }
  return merged;
}

// The tier of a level (a potion's, a herb's, a creature's): the first that
// reaches it, else the last.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export function levelTier(level, content) {
  const { tiers } = content.encyclopedia;
  const index = tiers.findIndex((/** @type {Entry} */ tier) => level <= tier.upTo);
  return index < 0 ? tiers.length - 1 : index;
}

// The tier of an item base, by the class level it is worn from.
/**
 * @param {string} baseId
 * @param {Content} content
 * @returns {number}
 */
export const baseTier = (baseId, content) => content.encyclopedia.tiers.findIndex((/** @type {Entry} */ tier) => tier.classLevel === baseClassLevel(baseId, content));

// Built once for each content, as the game's data does not change while it
// runs (the code review: the sets and the chests were built anew for every
// character view), or for each part of it that `keyOf` gives, where the
// server's content switches that part (as the Bractwa module the
// Encyklopedia's tabs). What comes back is shared: callers only read it.
/**
 * @template T
 * @param {(content: Content) => T} build
 * @param {(content: Content) => object} [keyOf]
 * @returns {(content: Content) => T}
 */
const once = (build, keyOf = (content) => content) => {
  /** @type {WeakMap<object, T>} */
  const built = new WeakMap();
  return (content) => {
    const key = keyOf(content);
    if (!built.has(key)) built.set(key, build(content));
    return /** @type {T} */ (built.get(key));
  };
};

// The item sets: in every tier one for each class, of the bases it wears,
// and one of the bases for all ("Dodatki").
export const itemSets = once((content) => {
  /** @type {ItemSet[]} */
  const sets = [];
  content.encyclopedia.tiers.forEach((/** @type {Entry} */ tier, /** @type {number} */ index) => {
    /** @type {Entry[]} */
    const bases = content.bases.filter((/** @type {Entry} */ base) => baseTier(base.id, content) === index);
    for (const cls of content.classes) {
      const own = bases.filter((base) => baseClasses(base.id, content)?.includes(cls.id));
      if (own.length > 0) sets.push({ id: `items:${index + 1}:${cls.id}`, tier: index, name: cls.name, bases: own.map((base) => base.id) });
    }
    const shared = bases.filter((base) => baseClasses(base.id, content) === null);
    if (shared.length > 0) sets.push({ id: `items:${index + 1}:accessories`, tier: index, name: text(content, 'accessories'), bases: shared.map((base) => base.id) });
  });
  return sets;
});

// What counts for a tab's thresholds: discovered entries (since #295 the
// rarities of the universal material).
/** @type {Record<string, (discovered: Discovered, content: Content) => number>} */
const TALLIES = {
  potions: (discovered, content) => content.potions.filter((/** @type {Entry} */ potion) => discovered[`potion:${potion.id}`]).length,
  herbs: (discovered, content) => content.herbs.filter((/** @type {Entry} */ herb) => discovered[`herb:${herb.id}`]).length,
  // The Spiżarnia's fish, crops and dishes together (3048 A).
  pantry: (discovered, content) => content.pantry.filter((/** @type {Entry} */ good) => discovered[`pantry:${good.id}`]).length,
  materials: (discovered, content) => content.rarities.filter((/** @type {Entry} */ rarity) => discovered[`material:${stackKey(content.materials[0].id, rarity.id)}`]).length,
  parts: (discovered, content) => content.parts.filter((/** @type {Entry} */ part) => discovered[`part:${part.id}`]).length,
  minerals: (discovered, content) => content.minerals.filter((/** @type {Entry} */ mineral) => discovered[`mineral:${mineral.id}`]).length,
  // The creatures' trophies (#343, trophies.js).
  trophies: (discovered, content) => content.trophies.filter((/** @type {Entry} */ trophy) => discovered[`trophy:${trophy.monster}`]).length,
};

// Every chest of the Encyklopedia: the item sets with the chest of their
// tier, and each tab's thresholds with its chests in turn (those of the
// tab Trofea only with the Bractwa module, so they are built for each
// encyclopedia).
export const encyclopediaChests = once((content) => {
  const { chests, milestones } = content.encyclopedia;
  /** @param {number} index */
  const chestAt = (index) => chests[Math.min(index, chests.length - 1)];
  /** @type {Chest[]} */
  const all = [
    ...itemSets(content).map((set) => ({ id: set.id, tab: 'items', set, chest: chestAt(set.tier) })),
    ...Object.entries(milestones).flatMap(([tab, counts]) => counts.map((/** @type {number} */ count, /** @type {number} */ step) => ({ id: `${tab}:${count}`, tab, count, chest: chestAt(step) }))),
  ];
  return all;
}, (content) => content.encyclopedia);

// How far a chest's list is: what is discovered of it and what it asks for.
// `tally` counts a tab's discoveries.
/**
 * @param {Chest} entry
 * @param {Discovered} discovered
 * @param {(tab: string) => number} tally
 * @returns {{ have: number, need: number }}
 */
function chestProgress(entry, discovered, tally) {
  if (entry.set) return { have: entry.set.bases.filter((id) => discovered[`item:${id}`]).length, need: entry.set.bases.length };
  const count = /** @type {number} */ (entry.count);
  return { have: Math.min(count, tally(entry.tab)), need: count };
}

// The chests with how far each is, whether it is ready to open and whether
// it is open already. Each tab's discoveries are counted once.
/**
 * @param {Discovered} discovered
 * @param {string[]} claimed
 * @param {Content} content
 * @returns {ChestState[]}
 */
export function chestStates(discovered, claimed, content) {
  /** @type {Record<string, number>} */
  const tallies = {};
  /** @param {string} tab */
  const tally = (tab) => (tallies[tab] ??= TALLIES[tab](discovered, content));
  return encyclopediaChests(content).map((entry) => {
    const { have, need } = chestProgress(entry, discovered, tally);
    const opened = claimed.includes(entry.id);
    return { ...entry, have, need, opened, ready: !opened && have >= need };
  });
}

/**
 * @param {Discovered} discovered
 * @param {string[]} claimed
 * @param {Content} content
 * @returns {number}
 */
export const readyChests = (discovered, claimed, content) => chestStates(discovered, claimed, content).filter((entry) => entry.ready).length;

// A chest to open by its id: { chest } with what is inside, or { code } of
// why not.
/**
 * @param {string} id
 * @param {Discovered} discovered
 * @param {string[]} claimed
 * @param {Content} content
 * @returns {{ code: string, entry?: ChestState, chest?: undefined } | { chest: any, entry: ChestState, code?: undefined }}
 */
export function encyclopediaChest(id, discovered, claimed, content) {
  const entry = chestStates(discovered, claimed, content).find((candidate) => candidate.id === id);
  if (!entry) return { code: 'no_chest' };
  if (entry.opened) return { code: 'opened' };
  if (!entry.ready) return { code: 'not_ready', entry };
  return { chest: entry.chest, entry };
}

// The tiers of a tab as headings: "Tier II · od 10. poziomu klasy".
/**
 * @param {Content} content
 * @param {boolean} byClassLevel
 * @returns {{ index: number, name: string, range: string }[]}
 */
function tierHeadings(content, byClassLevel) {
  const { tiers } = content.encyclopedia;
  return tiers.map((/** @type {Entry} */ tier, /** @type {number} */ index) => ({
    index,
    name: tier.name,
    range: byClassLevel
      ? index === 0
        ? text(content, 'tierItemsFirst')
        : text(content, 'tierItems', { level: tier.classLevel })
      : text(content, 'tierLevels', { from: index === 0 ? 1 : tiers[index - 1].upTo + 1, to: tier.upTo }),
  }));
}

// The first inner region whose levels reach `level`, for loot of a later
// base.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {Entry | null}
 */
const firstAreaTo = (level, content) =>
  content.regions.flatMap((/** @type {Entry} */ region) => region.areas).find((/** @type {Entry} */ area) => area.maxLevel >= level) ?? null;

// Where an item base is made, for its entry (a player's wish of 24.11.2026:
// from the Encyklopedia straight to the item's pattern): the Warsztat of
// Rzemiosło or the Szlifiernia of Jubilerstwo, else null. Its line says
// the profession's level the pattern opens at, or that the character knows
// it: by that level once the profession is open, or learned by taking such
// an item apart, which may come earlier. The way there („Do Warsztatu”, „Do
// Szlifierni”) is open when the profession and the pattern both are, else
// shut with the level it waits for: the character's, then the profession's.
// Without the character's levels, or where this deployment hides the
// profession, only the line of the level.
/**
 * @param {import('./workshop.js').Base} base
 * @param {Maker} maker
 * @param {Content} content
 * @returns {{ line: string, way: Way | null } | null}
 */
export function patternWay(base, { levels = null, patterns = [], hidden = [] }, content) {
  const jewel = Boolean(content.jewelcrafting.ores[base.slot]);
  if (jewel ? !jewelPatternMade(base, content) : !(content.workshop.parts[base.slot] && patternMade(base, content))) return null;
  const professionId = jewel ? content.jewelcrafting.profession : content.workshop.profession;
  const from = jewel ? jewelPatternLevel(base, content) : patternLevel(base, content);
  const later = text(content, jewel ? 'itemJewelPattern' : 'itemPattern', { level: from });
  if (!levels || hidden.includes(professionId)) return { line: later, way: null };
  const profession = content.professionsById[professionId];
  const open = professionOpen(profession, levels.level, content);
  const known = patterns.includes(base.id) || (open && from <= professionState(levels.professions, professionId).level);
  const reason = !open
    ? text(content, 'patternProfession', { profession: profession.name, level: professionUnlockLevel(profession, content) })
    : known
      ? null
      : text(content, 'patternLevel', { profession: profession.genitive, level: from });
  return {
    line: known ? text(content, jewel ? 'itemJewelPatternKnown' : 'itemPatternKnown') : later,
    way: { profession: professionId, open: reason === null, reason },
  };
}

/**
 * @param {import('./workshop.js').Base} base
 * @param {Discovered} discovered
 * @param {Content} content
 * @param {Maker} maker
 */
function itemEntry(base, discovered, content, maker) {
  const best = discovered[`item:${base.id}`] ?? 0;
  const classes = baseClasses(base.id, content);
  const classLevel = baseClassLevel(base.id, content);
  const area = classLevel > 1 ? firstAreaTo(classLevel, content) : null;
  // The classes and the forms that wear its kind, and the forms of those
  // classes that no longer do (gearWearers, 988), as on the item's card.
  const wearers = classes ? gearWearers(baseFamily(base), content) : { forms: [], without: [] };
  /** @type {string[]} */
  const wearing = [...(classes?.map((/** @type {string} */ id) => content.classesById[id].name) ?? []), ...wearers.forms.map((id) => content.evolutionsById[id].name)];
  const names = wearing.join(', ');
  const notFor = wearers.without.map((id) => content.evolutionsById[id].name).join(', ');
  const pattern = patternWay(base, maker, content);
  return {
    id: base.id,
    found: best > 0,
    name: best > 0 ? base.name : text(content, 'unknown'),
    slot: content.slotsById[base.slot]?.name ?? base.slot,
    slotId: base.slot,
    rarity: best > 0 ? content.rarities[best - 1].id : null,
    sources: [
      area
        ? text(content, 'itemDrop', { area: area.name, levels: levels(area.minLevel, area.maxLevel) })
        : // A Tier above the last place (Tier XIII from class level 500, while
          // the lands end at 425) drops on no exploration yet.
          text(content, classLevel > 1 ? 'itemDropNone' : 'itemDropAny'),
      classes ? text(content, wearing.length > 1 ? 'itemClasses' : 'itemClass', { classes: names }) : text(content, 'itemAnyClass'),
      notFor && text(content, 'itemNotFor', { classes: notFor }),
      classLevel > 1 && text(content, 'itemWear', { level: classLevel }),
      pattern?.line,
      best > 0 && text(content, 'itemBest', { rarity: content.rarities[best - 1].name }),
    ].filter(Boolean),
    ...(pattern?.way && { craft: pattern.way }),
  };
}

// A potion's entry: where its recipe comes from (a rare one of the
// herbalist's from a standing of the relation with her, 121 A), and once
// discovered what it is brewed of: its herbs, and its ingredient beside
// them, a fish, a crop or a part (1.12.2026).
/**
 * @param {import('./brewing.js').Recipe & Record<string, any>} potion
 * @param {Discovered} discovered
 * @param {Content} content
 */
function potionEntry(potion, discovered, content) {
  const found = Boolean(discovered[`potion:${potion.id}`]);
  const herbs = [
    ...Object.entries(potion.herbs).map(([id, count]) => `${count} × ${content.herbsById[id].name}`),
    ...Object.entries(potion.ingredients ?? {}).map(([id, count]) => `${count} × ${(content.pantryById[id] ?? content.partsById[id])?.name ?? id}`),
  ];
  return {
    id: potion.id,
    found,
    name: found ? potion.name : text(content, 'unknown'),
    level: potion.level,
    description: found ? potion.description : null,
    sources: [
      text(content, 'potionRecipe', { level: potion.level }),
      found && text(content, 'potionHerbs', { herbs: herbs.join(', ') }),
    ].filter(Boolean),
  };
}

// The herbs an event of an exploration may give (events.json, anywhere in
// its outcomes).
/**
 * @param {Content} content
 * @returns {Set<string>}
 */
function eventHerbs(content) {
  /** @type {Set<string>} */
  const found = new Set();
  /**
   * @param {any} value
   * @returns {void}
   */
  const walk = (value) => {
    if (!value || typeof value !== 'object') return;
    if (!Array.isArray(value) && value.herbs && typeof value.herbs === 'object') for (const id of Object.keys(value.herbs)) found.add(id);
    for (const child of Object.values(value)) walk(child);
  };
  walk(content.events?.list ?? []);
  return found;
}

/**
 * @param {Entry} herb
 * @param {Discovered} discovered
 * @param {Content} content
 * @param {Set<string>} fromEvents
 */
function herbEntry(herb, discovered, content, fromEvents) {
  const found = Boolean(discovered[`herb:${herb.id}`]);
  return {
    id: herb.id,
    found,
    name: found ? herb.name : text(content, 'unknown'),
    level: herb.level,
    description: found ? herb.description : null,
    sources: [text(content, 'herbGather', { level: herb.level }), fromEvents.has(herb.id) && text(content, 'herbEvent')].filter(Boolean),
  };
}

// A good of the Spiżarnia (3048 A): a fish, a crop, or a dish, whose recipe
// and meal's bonus show once it is discovered; its profession and level.
/**
 * @param {Entry} good
 * @param {Discovered} discovered
 * @param {Content} content
 */
function pantryEntry(good, discovered, content) {
  const found = Boolean(discovered[`pantry:${good.id}`]);
  const where = { fish: 'fishCatch', crop: 'cropGrow', dish: 'dishRecipe' }[/** @type {'fish' | 'crop' | 'dish'} */ (good.group)];
  const dish = found && good.group === 'dish';
  return {
    id: good.id,
    found,
    name: found ? good.name : text(content, 'unknown'),
    level: good.level,
    description: found ? good.description : null,
    sources: [
      text(content, where, { level: good.level }),
      dish && text(content, 'potionHerbs', { herbs: Object.entries(good.ingredients).map(([id, count]) => `${count} × ${(content.pantryById[id] ?? content.herbsById[id])?.name ?? id}`).join(', ') }),
      dish && text(content, 'dishBonus', { bonus: mealBonusText(/** @type {any} */ (good), content) }),
    ].filter(Boolean),
  };
}

// The universal material's entry in a rarity (#295): its stack as the id,
// left by beaten creatures, and sold by the tanner from a standing of the
// relation with him (tannerySellsFrom).
/**
 * @param {Entry} material
 * @param {Entry} rarity
 * @param {Discovered} discovered
 * @param {Content} content
 */
function materialEntry(material, rarity, discovered, content) {
  const key = stackKey(material.id, rarity.id);
  const found = Boolean(discovered[`material:${key}`]);
  const standing = tannerySellsFrom(rarity.id, content);
  return {
    id: key,
    materialId: material.id,
    found,
    name: found ? (material.names?.[rarity.id] ?? material.name) : text(content, 'unknown'),
    rarity: rarity.id,
    description: found ? material.description : null,
    sources: [text(content, 'materialSource'), standing && text(content, 'materialTannery', { standing })].filter(Boolean),
  };
}

/**
 * @param {Entry} part
 * @param {Discovered} discovered
 * @param {Content} content
 */
function partEntry(part, discovered, content) {
  const found = Boolean(discovered[`part:${part.id}`]);
  const source = partSource(part.id, content);
  const shop = shopLevelFor(part.rarity, content);
  return {
    id: part.id,
    found,
    name: found ? part.name : text(content, 'unknown'),
    rarity: part.rarity,
    description: found ? part.description : null,
    sources: [
      text(content, 'partTable'),
      source && text(content, 'partExchange', { rate: source.rate, part: content.partsById[source.partId].name }),
      shop && text(content, 'partShop', { level: shop }),
    ].filter(Boolean),
  };
}

// A gem or an ore of Górnictwo: where it is dug from, from which level of
// Jubilerstwo it is cut and set (its `level` too), and what a gem gives
// jewellery and an item it is set in, or which jewellery an ore sets.
/**
 * @param {Entry} mineral
 * @param {Discovered} discovered
 * @param {Content} content
 */
function mineralEntry(mineral, discovered, content) {
  const found = Boolean(discovered[`mineral:${mineral.id}`]);
  /** @param {string[]} ids */
  const rarityNames = (ids) => ids.map((id) => content.raritiesById[id].name).join(', ');
  return {
    id: mineral.id,
    found,
    name: found ? mineral.name : text(content, 'unknown'),
    rarity: mineral.rarity ?? mineral.for[0],
    level: mineral.level,
    description: found ? mineral.description : null,
    sources: [
      text(content, 'mineralMine', { level: mineral.level }),
      text(content, 'mineralCraft', { level: mineral.level }),
      found && mineral.kind === 'gem' && text(content, mineral.setOnly ? 'mineralGemSet' : 'mineralGem', { rarity: content.raritiesById[mineral.rarity].name, percent: Math.round(mineral.setBonus * 100) }),
      found && mineral.kind === 'ore' && text(content, 'mineralOre', { rarities: rarityNames(mineral.for) }),
    ].filter(Boolean),
  };
}

// The tier a character is in on each tab, to unfold first: items by its
// class level, potions, herbs and minerals by the level of their profession
// (materials have no tiers since #295). None without `levels`.
/**
 * @param {Levels | null} levels
 * @param {Content} content
 * @returns {Record<string, number>}
 */
function currentTiers(levels, content) {
  if (!levels) return {};
  const { tiers } = content.encyclopedia;
  /** @param {string} id */
  const profession = (id) => professionState(levels.professions, id).level;
  return {
    items: tiers.reduce((/** @type {number} */ found, /** @type {Entry} */ tier, /** @type {number} */ index) => (levels.classLevel >= tier.classLevel ? index : found), 0),
    potions: levelTier(profession(content.brewing.profession), content),
    herbs: levelTier(profession(content.gathering.profession), content),
    minerals: levelTier(profession(content.mining.profession), content),
  };
}

// The Encyklopedia as a character sees it: each tab with its tiers of
// entries (a stranger as "???" with only where to get it), how many are
// discovered, and the chests; the tier the character is in is `current`.
// `levels` is the character's { level, classLevel, professions };
// `patterns` and `hidden` lead an item to its pattern (patternWay). The
// creatures met (`met`, characters.met) name the creature of a trophy
// (#343; up to #295 that of a material).
/**
 * @param {{ discovered: Discovered, claimed: string[], met?: string[], levels?: Levels | null, patterns?: string[], hidden?: string[] }} character
 * @param {Content} content
 */
export function encyclopediaView({ discovered, claimed, met = [], levels = null, patterns = [], hidden = [] }, content) {
  const current = currentTiers(levels, content);
  const chests = chestStates(discovered, claimed, content);
  /** @param {ChestState} entry */
  const chestView = (entry) => ({
    id: entry.id,
    name: entry.set?.name ?? null,
    count: entry.count ?? null,
    tier: entry.set ? entry.set.tier : null,
    have: entry.have,
    need: entry.need,
    ready: entry.ready,
    opened: entry.opened,
    chest: entry.chest,
  });
  /** @type {Maker} */
  const maker = { levels, patterns, hidden };
  const fromEvents = eventHerbs(content);
  // A level past the last tier with entries, as a profession above the 100th
  // (825) on the potions, herbs and minerals, is in that last one.
  /**
   * @param {any[]} entries
   * @param {(entry: any) => number} tierOf
   * @param {{ index: number, name: string, range: string }[]} headings
   * @param {string} tab
   */
  const byTier = (entries, tierOf, headings, tab) => {
    const tiers = headings.map((heading) => ({ ...heading, entries: entries.filter((entry) => tierOf(entry) === heading.index) })).filter((tier) => tier.entries.length > 0);
    const at = current[tab] === undefined ? undefined : Math.min(current[tab], tiers.at(-1)?.index ?? current[tab]);
    return tiers.map(({ entries: own, ...tier }) => ({ ...tier, current: tier.index === at, entries: own }));
  };
  /** @param {{ found: boolean }[]} entries */
  const count = (entries) => ({ found: entries.filter((entry) => entry.found).length, all: entries.length });

  /** @type {(ReturnType<typeof itemEntry> & { tier: number })[]} */
  const items = content.bases.map((/** @type {import('./workshop.js').Base} */ base) => ({ ...itemEntry(base, discovered, content, maker), tier: baseTier(base.id, content) }));
  const potions = [...content.potions].sort((a, b) => a.level - b.level).map((potion) => potionEntry(potion, discovered, content));
  const herbs = [...content.herbs].sort((a, b) => a.level - b.level).map((herb) => herbEntry(herb, discovered, content, fromEvents));
  // The Spiżarnia in its three parts, each by level.
  const larder = [
    ['fish', 'pantryFish'],
    ['crop', 'pantryCrops'],
    ['dish', 'pantryDishes'],
  ].map(([id, name]) => {
    const entries = content.pantry.filter((/** @type {Entry} */ good) => good.group === id).sort((/** @type {Entry} */ a, /** @type {Entry} */ b) => a.level - b.level).map((/** @type {Entry} */ good) => pantryEntry(good, discovered, content));
    return { id, name: text(content, name), entries };
  });
  const materials = content.rarities.map((/** @type {Entry} */ rarity) => materialEntry(content.materials[0], rarity, discovered, content));
  const parts = [...content.parts].sort((a, b) => rarityIndex(a.rarity, content) - rarityIndex(b.rarity, content)).map((part) => partEntry(part, discovered, content));
  const minerals = [...content.minerals].sort((a, b) => a.level - b.level).map((mineral) => mineralEntry(mineral, discovered, content));

  /** @param {string} tab */
  const tabChests = (tab) => chests.filter((entry) => entry.tab === tab).map(chestView);
  return {
    tabs: content.encyclopedia.tabs,
    items: {
      ...count(items),
      tiers: byTier(items, (entry) => entry.tier, tierHeadings(content, true), 'items').map((tier) => ({
        ...tier,
        sets: itemSets(content)
          .filter((set) => set.tier === tier.index)
          .map((set) => ({ ...chestView(/** @type {ChestState} */ (chests.find((entry) => entry.id === set.id))), bases: set.bases })),
      })),
      note: text(content, 'itemOtherClasses', { level: content.balance.items.otherClass.fromLevel }),
    },
    potions: { ...count(potions), tiers: byTier(potions, (entry) => levelTier(entry.level, content), tierHeadings(content, false), 'potions'), chests: tabChests('potions') },
    herbs: { ...count(herbs), tiers: byTier(herbs, (entry) => levelTier(entry.level, content), tierHeadings(content, false), 'herbs'), chests: tabChests('herbs') },
    pantry: { ...count(larder.flatMap((group) => group.entries)), groups: larder, chests: tabChests('pantry') },
    materials: { ...count(materials), entries: materials, chests: tabChests('materials') },
    parts: { ...count(parts), entries: parts, chests: tabChests('parts') },
    minerals: { ...count(minerals), tiers: byTier(minerals, (entry) => levelTier(entry.level, content), tierHeadings(content, false), 'minerals'), chests: tabChests('minerals') },
    // The trophies (#343) by land, with the chests of their count, where
    // the tabs have them (the Bractwa module's).
    trophies: content.encyclopedia.tabs.some((/** @type {Entry} */ tab) => tab.id === 'trophies') ? { ...trophyBook(discovered, met, content), chests: tabChests('trophies') } : undefined,
  };
}
