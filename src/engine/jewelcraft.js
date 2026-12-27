// @ts-check
// Jubilerstwo (data/professions.json: jewelcrafting and minerals): the
// character makes rings, amulets and talismans in the Systemowa Szlifiernia
// the way Rzemiosło makes the rest of the gear (workshop.js, 537 A). The
// profession's level shows the patterns (a later base of a family from
// laterPatternLevel, and not before its class level) and the gems: a gem of
// a rarity gives a jewel that rarity, and each jewel also takes the ore of
// its rarity's setting (536 A). It takes time and may fail: a failed jewel
// loses its gem and gives its ore back, as a failed item of the Warsztat
// loses its parts and gives the camp's resources back. A jewel has the
// character's level, or a lower one chosen from its pattern's Tier up, as in
// the Warsztat (craftLevels; the author, 13.12.2026: „Jubilerstwo powinno
// mieć te sama opcje co Rzemiosło czyli robienie przedmiotów poniżej swojego
// poziomu postaci”), and affixes named by the creatures the character has
// met. Jubilerstwo also sets a gem in an item (538 A): one gem in an item,
// raising all its numbers by the gem's bonus (items.js), a new gem
// destroying the one before; since 1.12.2026 also in an item a hired
// companion wears (companionSettingItem, gemOnCompanion). A gem is cut and
// set from the level of Jubilerstwo at which Górnictwo finds it (mining.js).

import { gemView, generateItem, itemName, itemView } from './items.js';
import { countList, masteryChance, professionLevelLines, professionProgress } from './professions.js';
import { createRng } from './rng.js';
import { say } from './text.js';
import { madeWhere, metNames, professionLastLevel } from './workshop.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {Record<string, any>} Base An item base (data/item-bases.json). */
/** @typedef {Record<string, any>} Mineral An ore or a gem (data/professions.json: minerals). */
/** @typedef {Record<string, any>} Item An item, as items.js makes it. */
/** @typedef {{ made: boolean, item?: Item, kept?: boolean }} JewelResult One jewel of an order: whether it came out, the item if so, and whether its gem was not used up. */

// The bases of the slots Jubilerstwo makes (its `ores`), in the data's order.
/**
 * @param {Content} content
 * @returns {Base[]}
 */
export const jewelBases = (content) => content.bases.filter((/** @type {Base} */ base) => content.jewelcrafting.ores[base.slot] && jewelPatternMade(base, content));

// Whether the Szlifiernia makes a jewel's pattern at all, as in the Warsztat
// (patternMade in workshop.js): not above patternsUpTo, so never of Tier
// XIII (#418).
/**
 * @param {Base} base
 * @param {Content} content
 * @returns {boolean}
 */
export const jewelPatternMade = (base, content) => (base.classLevel ?? 1) <= content.jewelcrafting.patternsUpTo;

// The profession level a base's pattern opens at, as in the Warsztat: the
// first base of a family at once, a later one from laterPatternLevel, and
// not before the class level it asks for, but at the profession's last
// level at the latest (1246 A: Tiers XI and XII at the 200th).
/**
 * @param {Base} base
 * @param {Content} content
 * @returns {number}
 */
export const jewelPatternLevel = (base, content) =>
  base.classLevel ? Math.min(professionLastLevel(content.jewelcrafting.profession, content), Math.max(content.jewelcrafting.laterPatternLevel, base.classLevel)) : 1;

// Whether the character knows a jewel's pattern: by the profession's level,
// or learned by taking such a jewel apart (`learned`, base ids, the same list
// as the Warsztat's), as in the Warsztat (the author: "Rozbieranie
// przedmiotów jak pierścienie czy talizmany też powinny dawać dostępy do
// wyższych tierów jeśli chodzi o jubilerstwo tak jak w Rzemiośle jest").
/**
 * @param {Base} base
 * @param {number} level
 * @param {string[]} learned
 * @param {Content} content
 */
export const knowsJewelPattern = (base, level, learned, content) => jewelPatternMade(base, content) && (jewelPatternLevel(base, content) <= level || learned.includes(base.id));

// The patterns the character knows at a level of Jubilerstwo.
/**
 * @param {number} level
 * @param {string[]} learned
 * @param {Content} content
 */
export const knownJewelPatterns = (level, learned, content) => jewelBases(content).filter((base) => knowsJewelPattern(base, level, learned, content));

// The pattern a jewel taken apart teaches, or null: its base's, if the
// profession's first level does not show it already and the character has
// not learned it yet (patternFrom in workshop.js for the Warsztat).
/**
 * @param {Item} item
 * @param {string[]} learned
 * @param {Content} content
 * @returns {string | null}
 */
export function jewelPatternFrom(item, learned, content) {
  const base = content.basesById[item.base];
  return base && content.jewelcrafting.ores[base.slot] && jewelPatternMade(base, content) && jewelPatternLevel(base, content) > 1 && !learned.includes(base.id) ? base.id : null;
}

// The gem that gives jewellery a rarity, and the ore its setting takes.
/**
 * @param {string} rarityId
 * @param {Content} content
 * @returns {Mineral | undefined}
 */
export const gemOf = (rarityId, content) => content.minerals.find((/** @type {Mineral} */ mineral) => mineral.kind === 'gem' && mineral.rarity === rarityId && !mineral.setOnly);
/**
 * @param {string} rarityId
 * @param {Content} content
 * @returns {Mineral | undefined}
 */
export const oreOf = (rarityId, content) => content.minerals.find((/** @type {Mineral} */ mineral) => mineral.kind === 'ore' && mineral.for.includes(rarityId));

// The gems a level of Jubilerstwo cuts and sets: those Górnictwo finds by
// the same level of its own.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {Mineral[]}
 */
export const knownGems = (level, content) => content.minerals.filter((/** @type {Mineral} */ mineral) => mineral.kind === 'gem' && mineral.level <= level);

// The chance a jewel of a rarity comes out at a level: every level adds
// chancePerLevel, up to maxChance, unless the rarity always comes out.
/**
 * @param {string} rarityId
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export function jewelChance(rarityId, level, content) {
  const { chances, chancePerLevel, maxChance } = content.jewelcrafting;
  const chance = chances[rarityId];
  return chance >= 1 ? 1 : Math.min(maxChance, chance + chancePerLevel * (level - 1));
}

// A rarity's step: 1 for common, 2 for rare and so on.
/**
 * @param {string} rarityId
 * @param {Content} content
 * @returns {number}
 */
const rarityStep = (rarityId, content) => content.rarities.findIndex((/** @type {{ id: string }} */ rarity) => rarity.id === rarityId) + 1;

// The share of the first level's time a level takes: each level takes
// speedPerLevel of it off, down to `fastest` of it.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
const pace = (level, content) => Math.max(content.jewelcrafting.fastest, 1 - content.jewelcrafting.speedPerLevel * (level - 1));

// Minutes rounded up to whole ones (and to a thousandth first, as the
// Warsztat's orders).
/** @param {number} minutes */
const wholeMinutes = (minutes) => Math.ceil(Math.round(minutes * 1000) / 1000);

// The minutes of one jewel of a rarity at a level: rarityTime times longer
// for each rarity up, at the level's pace; and an order of `count` in whole
// minutes. The Bractwo Kowali (3045 A, jewelsFaster) takes `faster` of it
// off, as of the Warsztat's.
/**
 * @param {string} rarityId
 * @param {number} level
 * @param {Content} content
 * @param {number} [faster]
 * @returns {number}
 */
export function jewelMinutes(rarityId, level, content, faster = 0) {
  const { itemMinutes, rarityTime } = content.jewelcrafting;
  return itemMinutes * rarityTime ** (rarityStep(rarityId, content) - 1) * pace(level, content) * (1 - faster);
}
/**
 * @param {number} count
 * @param {string} rarityId
 * @param {number} level
 * @param {Content} content
 * @param {number} [faster]
 */
export const jewelOrderMinutes = (count, rarityId, level, content, faster = 0) => wholeMinutes(count * jewelMinutes(rarityId, level, content, faster));

// The ore one jewel of a slot takes at the jewel's `level`: the slot's
// `ores` once more every `oreLevelStep` levels (the author,
// 1.12.2026: „ogranicz Jubilerstwo wyższymi cenami kruszców”), so taking
// a jewel apart, which gives back ore by its level as well (jewelSalvage
// in crafting.js), never gives back more than its making took.
/**
 * @param {string} slotId
 * @param {number} level The jewel's level.
 * @param {Content} content
 * @returns {number}
 */
export function jewelOres(slotId, level, content) {
  const { ores, oreLevelStep } = content.jewelcrafting;
  return ores[slotId] * (oreLevelStep ? 1 + Math.floor(Math.max(0, level) / oreLevelStep) : 1);
}

// What `count` jewels of a base and rarity take, by mineral id: a gem of
// the rarity each, and the ore of its setting, as much as the slot takes
// at the jewels' `level` (jewelOres).
/**
 * @param {Base} base
 * @param {string} rarityId A rarity that has a gem and an ore.
 * @param {number} count
 * @param {Content} content
 * @param {number} [level] The jewels' level.
 * @returns {Record<string, number>}
 */
export function jewelCost(base, rarityId, count, content, level = 1) {
  const gem = /** @type {Mineral} */ (gemOf(rarityId, content));
  const ore = /** @type {Mineral} */ (oreOf(rarityId, content));
  return { [gem.id]: count, [ore.id]: jewelOres(base.slot, level, content) * count };
}

// The most jewels of a rarity one order makes at a level of Jubilerstwo:
// as many as fit in `maxMinutes` (the author, 1.12.2026: „maksymalnym
// czasem pracy 48h”; players had set orders of four weeks), at least one.
/**
 * @param {string} rarityId
 * @param {number} level The level of Jubilerstwo.
 * @param {Content} content
 * @param {number} [faster]
 * @returns {number}
 */
export function jewelMaxCount(rarityId, level, content, faster = 0) {
  const { maxMinutes } = content.jewelcrafting;
  if (!maxMinutes) return Number.MAX_SAFE_INTEGER;
  let count = Math.max(1, Math.floor(maxMinutes / jewelMinutes(rarityId, level, content, faster)));
  while (count > 1 && jewelOrderMinutes(count, rarityId, level, content, faster) > maxMinutes) count -= 1;
  return count;
}

// The `count` jewels of an order, one after another from the seed: whether
// each came out and, if so, the item, of the gem's rarity at the order's
// level (the character's, or one chosen lower, 13.12.2026), with affixes
// named by the creatures met. An order stopped early keeps the draws of
// the jewels it made. A made jewel is bound to the account, as the
// Warsztat's items (`bound`, #418, #453, craftItems in workshop.js), and
// marked as the jeweler's (`jewel`, #459), so the Osada's orders for jewels
// take it and no jewel from an exploration. Past the mastery (3047 A)
// each jewel made has its chance not to use its gem up (`kept`), drawn apart, so the jewels
// come out as without it.
/**
 * @param {{ baseId: string, rarityId: string, count: number, level: number, professionLevel: number, met?: string[], seed: string, luck?: number }} order
 * @param {Content} content
 * @returns {JewelResult[]}
 */
export function craftJewels({ baseId, rarityId, count, level, professionLevel, met = [], seed, luck = 0 }, content) {
  const rng = createRng(seed);
  const saved = masteryChance(content.jewelcrafting, professionLevel);
  const gems = createRng(`${seed}:gems`);
  const chance = jewelChance(rarityId, professionLevel, content);
  const area = metNames(met, content);
  /** @type {JewelResult[]} */
  const results = [];
  for (let index = 0; index < count; index += 1) {
    const made = rng.chance(chance);
    // The mini-game's luck (minigame.js; 1006): a chance of the rarity
    // above, drawn only with some, so the jewels without it come as ever.
    const lucky = made && luck > 0 && rng.chance(luck);
    const rarity = lucky ? content.rarities[Math.min(content.rarities.length - 1, content.rarities.findIndex((/** @type {{ id: string }} */ one) => one.id === rarityId) + 1)].id : rarityId;
    const kept = made && saved > 0 && gems.chance(saved);
    results.push(made ? { made, item: { ...generateItem({ baseId, level, rarityId: rarity, area }, rng, content), bound: true, jewel: true }, ...(kept && { kept }) } : { made });
  }
  return results;
}

// The minutes of setting a gem at a level of Jubilerstwo: setting.minutes
// for the commonest gem, rarityTime times longer for each rarity up, at the
// level's pace, in whole minutes, `faster` as for a jewel (jewelMinutes).
/**
 * @param {string} gemId
 * @param {number} level
 * @param {Content} content
 * @param {number} [faster]
 */
export function setMinutes(gemId, level, content, faster = 0) {
  const { minutes, rarityTime } = content.jewelcrafting.setting;
  return wholeMinutes(minutes * rarityTime ** (rarityStep(content.mineralsById[gemId].rarity, content) - 1) * pace(level, content) * (1 - faster));
}

// Whether a gem is weaker than the one set now in an item or the Rdzeń
// (`current`, its id; none for an empty one): it raises the numbers less
// (setBonus). A weaker gem never takes the place of a stronger one (the
// author, 13.11.2026: „Trzeba uniemożliwić oprawianie niższym - słabszym
// kamieniem niż aktualnie jest w przedmiocie”). A gem the data no longer
// knows is weaker than none.
/**
 * @param {string} gemId
 * @param {string | null | undefined} current
 * @param {Content} content
 * @returns {boolean}
 */
export function weakerGem(gemId, current, content) {
  const now = current ? content.mineralsById[current] : undefined;
  const next = content.mineralsById[gemId];
  return Boolean(now && next && next.setBonus < now.setBonus);
}

// What the Kowadło, a setting and the wearing change in an item: its
// upgrade and its last try, its gem (and one waiting to go in) and its own
// number, and whether it came to a companion from the bag; and the failed
// tries at its next star (ascension.js).
const SETTING_CHANGES = new Set(['upgrade', 'lastRoll', 'starTries', 'gem', 'pendingGem', 'tag', 'given']);

// The mark of a companion's item in a setting ordered before 26.12.2026
// (companionSettingItem): made of all of the item but what SETTING_CHANGES
// names, so each service that changes more of it moves the mark too
// (settingFollows on the server). A short mark, as the companions' in the
// threat's key (companionsKey in hunts.js).
/**
 * @param {Item} item
 * @returns {string}
 */
export function settingMark(item) {
  /**
   * @param {unknown} value
   * @returns {unknown}
   */
  const sorted = (value) => {
    if (Array.isArray(value)) return value.map(sorted);
    if (!value || typeof value !== 'object') return value;
    const fields = /** @type {Record<string, unknown>} */ (value);
    return Object.fromEntries(
      Object.keys(fields)
        .sort()
        .map((key) => [key, sorted(fields[key])]),
    );
  };
  const kept = Object.fromEntries(Object.entries(item).filter(([key]) => !SETTING_CHANGES.has(key)));
  return createRng(JSON.stringify(sorted(kept))).int(0, 2 ** 30).toString(36);
}

// The item a companion wears that a gem was ordered for (`order`, the
// setting's options; the author, 1.12.2026: „Trzeba też jakoś zrobić tak, by
// przedmioty założone przez towarzyszy też mogły być oprawiane”), or null
// when it no longer wears it: taken off, given to another, broken. Such an
// item lives in the Osada's record and has no id, so with its first gem it
// gets a number of its own (`tag`, companionSettingOrder on the server),
// which it keeps whatever it is made into: upgraded, its affixes, element,
// stars or rarity changed, made into its companion's new form's gear, taken
// off and put on again. An order from before 26.12.2026 has no number: it
// names the item by its mark (settingMark), or, as the queue of the Profesje
// wrote its own word over the mark, by its name alone.
/**
 * @param {{ gear?: Item[] }} companion
 * @param {{ slot: string, tag?: string, mark?: string, itemName?: string }} order
 * @param {Content} content
 * @returns {Item | null}
 */
export function companionSettingItem(companion, order, content) {
  const worn = (companion.gear ?? []).find((item) => item.slot === order.slot);
  if (!worn) return null;
  const same = order.tag === undefined ? settingMark(worn) === order.mark || itemName(worn, content) === order.itemName : worn.tag === order.tag;
  return same ? worn : null;
}

// The companion with `gemId` set in `item`, one it wears (the gem before it
// gone, as in a character's item).
/**
 * @template {{ gear: Item[] }} C
 * @param {C} companion
 * @param {Item} item
 * @param {string} gemId
 * @returns {C}
 */
export const gemOnCompanion = (companion, item, gemId) => ({ ...companion, gear: companion.gear.map((worn) => (worn === item ? { ...worn, gem: gemId } : worn)) });

// The next stronger gem after a gem (Kwarc → Agat → … → Diament → Kamień
// Peruna → Kamień Wyraju), or null for the strongest and for a mineral that
// is no gem.
/**
 * @param {string} gemId
 * @param {Content} content
 * @returns {Mineral | null}
 */
export function nextGem(gemId, content) {
  const gem = content.mineralsById[gemId];
  if (gem?.kind !== 'gem') return null;
  const up = content.minerals.filter((/** @type {Mineral} */ mineral) => mineral.kind === 'gem' && mineral.setBonus > gem.setBonus);
  up.sort((/** @type {Mineral} */ a, /** @type {Mineral} */ b) => a.setBonus - b.setBonus);
  return up[0] ?? null;
}

// The przemiana of gems (913, the author 13.11.2026: „zrób droższą
// przemianę (chociaż 10 słabszych kamieni na lepszy)”): `count` times
// transmute.cost gems of one kind give `count` gems one rarity up, at once,
// with no work. Only into a gem the System shows at the level of
// Jubilerstwo (as its setting). Why it cannot be done, or null.
/**
 * @param {{ gemId: string, count: unknown, have: number, level: number }} ask
 * @param {Content} content
 * @returns {{ code: string, message: string } | null}
 */
export function transmuteBlock({ gemId, count, have, level }, content) {
  const gem = content.mineralsById[gemId];
  if (gem?.kind !== 'gem') return { code: 'unknown_gem', message: 'Nie ma takiego kamienia.' };
  const next = nextGem(gemId, content);
  if (!next) return { code: 'top_gem', message: `${gem.name} to najrzadszy kamień. Nie ma go w co przemienić.` };
  if (next.level > level) return { code: 'locked', message: say(content.jewelcrafting.texts, 'hidden', 0, { level: next.level }) };
  if (!Number.isInteger(count) || /** @type {number} */ (count) < 1) return { code: 'invalid_count', message: 'Podaj, ile przemian.' };
  const cost = content.jewelcrafting.transmute.cost;
  if (have < /** @type {number} */ (count) * cost) return { code: 'no_minerals', message: `Brakuje: ${gem.name} (potrzeba ${/** @type {number} */ (count) * cost}).` };
  return null;
}

// The minerals after `count` przemiany of a gem: transmute.cost of it fewer
// for each, and one gem one rarity up more (a mineral at none goes away).
/**
 * @param {Record<string, number>} minerals
 * @param {string} gemId
 * @param {number} count
 * @param {Content} content
 * @returns {Record<string, number>}
 */
export function transmuteGems(minerals, gemId, count, content) {
  const next = /** @type {Mineral} */ (nextGem(gemId, content));
  const left = { ...minerals, [gemId]: (minerals[gemId] ?? 0) - count * content.jewelcrafting.transmute.cost, [next.id]: (minerals[next.id] ?? 0) + count };
  if (left[gemId] <= 0) delete left[gemId];
  return left;
}

// The report of a work in the Szlifiernia: a line about the place from the
// seed, whether the player called it back early, the profession's new levels
// with their stats and the patterns and gems the System opened with them,
// and the character's XP; and then for an order of jewellery the jewels made
// and those that failed, or for a gem set (`set`: the gem, the item after
// it, or null when the item was gone and the gem came back, and the gem
// that was in it before). `learned`: the patterns the character learned by
// taking jewels apart, which a new level does not reveal again.
/**
 * @typedef {object} JewelWork A finished work of the Szlifiernia, as the server hands it over.
 * @property {Base} [base] The pattern of an order of jewellery (none for a gem set).
 * @property {string} [rarityId] The rarity of the order's jewels.
 * @property {JewelResult[]} [results] The order's jewels.
 * @property {number | null} [bag] With the bag chosen for the jewels made (src/server/storage.js), how many went into it; null without (madeWhere in workshop.js).
 * @property {{ gem: string, item?: Item | null, core?: boolean, replaced?: string | null, pending?: string, companion?: string }} [set] A gem set instead of an order: in an item, or in the Rdzeń (`core`); `pending` ('hunt') when it waits for the character's return from an exploration; `companion`, the name of the companion who wears the item (1.12.2026).
 * @property {string[]} [learned]
 * @property {number} minutes
 * @property {number} startedAt
 * @property {number} endsAt
 * @property {string} seed
 * @property {boolean} [stopped]
 * @property {{ level: number }} before The profession before the work.
 * @property {{ level: number, xp: number, gained?: number }} after The profession after it (workProfession).
 * @property {{ level: number } & Record<string, any>} character The character before the work.
 * @property {number} xp
 * @property {{ level: number, timePoints: number, messages: string[] } & Record<string, any>} work The character's gains (workGains).
 */
/**
 * @param {JewelWork} done
 * @param {Content} content
 */
export function jewelReport({ base, rarityId, results = [], bag = null, set, learned = [], minutes, startedAt, endsAt, seed, stopped, before, after, character, xp, work }, content) {
  const { jewelcrafting } = content;
  const texts = jewelcrafting.texts;
  const profession = content.professionsById[jewelcrafting.profession];
  /** @param {number} level */
  const opened = (level) => level > before.level && level <= after.level;
  const patterns = jewelBases(content).filter((candidate) => opened(jewelPatternLevel(candidate, content)) && !learned.includes(candidate.id));
  /** @type {Mineral[]} */
  const gems = content.minerals.filter((/** @type {Mineral} */ mineral) => mineral.kind === 'gem' && opened(mineral.level));
  const report = {
    kind: 'jewels',
    placeName: jewelcrafting.place.name,
    minutes,
    startedAt,
    endsAt,
    line: say(texts, 'report', createRng(`${seed}:line`).int(0, texts.report.length - 1)),
    stopped: stopped ? say(texts, 'stopped', 0) : null,
    profession: professionProgress(profession, before, after, minutes),
    revealed: patterns.map((candidate) => candidate.id),
    summary: { xp, levelBefore: character.level, levelAfter: work.level, timePoints: work.timePoints },
    system: [
      ...professionLevelLines(profession, before, after, content),
      ...(patterns.length > 0 ? [say(texts, 'revealed', 0, { patterns: patterns.map((candidate) => candidate.name).join(', ') })] : []),
      ...gems.map((gem, index) => say(texts, 'gem', index, { gem: gem.name })),
      ...work.messages,
    ],
  };
  if (set) {
    const gem = content.mineralsById[set.gem];
    const replaced = (set.item || set.core) && set.replaced ? content.mineralsById[set.replaced] : null;
    // A gem set in the Rdzeń (core.js) has a line of its own, "… tkwi teraz
    // w Rdzeniu." (setCore; the code review, 13.11.2026: it said "…
    // w przedmiocie: Rdzeń.").
    const target = set.item ? itemName(set.item, content) : null;
    // One claimed on an exploration waits for the character's return
    // (`pending`, src/server/jewelcraft.js), its gem before it still there
    // till then. One in a companion's item names it, also when it no
    // longer wears the item and the gem came back.
    const companion = typeof set.companion === 'string' ? set.companion : null;
    const text = set.pending
      ? set.core
        ? say(texts, 'pendingCore', 0, { gem: gem.name })
        : say(texts, 'pending', 0, { gem: gem.name, item: target })
      : set.core
        ? say(texts, 'setCore', 0, { gem: gem.name })
        : companion !== null
          ? target
            ? say(texts, 'setCompanion', 0, { gem: gem.name, item: target, name: companion })
            : say(texts, 'missingCompanion', 0, { gem: gem.name, name: companion })
          : target
            ? say(texts, 'set', 0, { gem: gem.name, item: target })
            : say(texts, 'missing', 0, { gem: gem.name });
    return {
      ...report,
      set: {
        gem: gemView(gem.id, content),
        item: set.item ? itemView(set.item, content) : null,
        ...(companion !== null && { companion }),
        ...(set.core && { core: true }),
        ...(set.pending && { pending: true }),
        text,
        replaced: replaced && !set.pending ? say(texts, 'replaced', 0, { gem: replaced.name }) : null,
      },
    };
  }
  const pattern = /** @type {Base} */ (base);
  const made = results.filter((result) => result.made).map((result) => /** @type {Item} */ (result.item));
  const failed = results.length - made.length;
  const kept = results.filter((result) => result.kept).length;
  const gem = rarityId ? gemOf(rarityId, content) : null;
  return {
    ...report,
    base: { id: pattern.id, name: pattern.name },
    rarity: { id: rarityId, name: content.raritiesById[/** @type {string} */ (rarityId)].name },
    items: made.map((item) => itemView(item, content)),
    failed,
    made: made.length > 0 ? say(texts, 'made', 0, { items: countList({ [pattern.id]: made.length }, content.basesById) }) : null,
    // The gems the mastery saved (3047 A), back in the bag.
    kept: kept > 0 && gem ? say(texts, 'kept', 0, { gems: countList({ [gem.id]: kept }, content.mineralsById) }) : null,
    // Where the jewels made went: the Przechowalnia, out of the bag (842),
    // or the bag, as the player chose (madeWhere).
    stored: madeWhere(texts, made.length, bag),
    failedText: failed > 0 ? say(texts, 'failed', 0, { items: countList({ [pattern.id]: failed }, content.basesById) }) : null,
  };
}
