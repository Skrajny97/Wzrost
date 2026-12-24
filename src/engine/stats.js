// @ts-check
// Character statistics: where each point comes from, free points and
// distributing them by class.

import { coreEffects } from './core.js';
import { classSpans, evolutionOf, levelsIn } from './evolutions.js';
import { autoPointsOf, gearKey, pointSpreadOf, statAsOf } from './gear.js';
import { baseResist, elementResistOf, upgradedItem, wornNow } from './items.js';
import { professionStats } from './professions.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {Record<string, any>} Character A character as the engine gets it (classId, level, classLevel, points…). */
/** @typedef {{ class: number, character: number, professions: number, equipment: number, core: number }} Source Where a stat's points come from. */
/** @typedef {{ armor: number, magicResist: number, elementResist: Record<string, number> }} Bonuses */
/**
 * The points of a stat the character's form counts as another (`as`, 988):
 * `to`, that other stat, and the points by where they come from, all of
 * them in that stat's sources now.
 * @typedef {{ to: string, class: number, character: number, professions: number, equipment: number }} Moved
 */

// The stats a character lives by: those its class's and its form's spread of
// points takes („Rozdaj według klasy”) and those its class levels give now,
// each by the stat the form counts it as (`as`, 988). A point of theirs gives the most;
// one of any other less, and something else (statGives, stat-gives.js; the
// author, 22.12.2026: „Te dodatkowe statystyki miały dawać lekkie bonusy, ale
// też pomijalne w pewnym większym obrazku, a nie dominować”).
/**
 * @param {Character} character
 * @param {Content} content
 * @returns {string[]}
 */
export function ownStatsOf(character, content) {
  const key = gearKey(character.classId, character.evolution, content);
  const as = statAsOf(key, content);
  const cls = content.classesById[character.classId];
  const growth = (evolutionOf(character, content) ?? cls).growth ?? {};
  const own = new Set([...Object.keys(cls.autoPoints ?? {}), ...Object.keys(autoPointsOf(key, content)), ...Object.keys(growth)].map((stat) => as[stat] ?? stat));
  return content.statIds.filter((/** @type {string} */ stat) => own.has(stat));
}

// Totals and their sources (the segments of the source bar on the stats
// screen). After the class's evolution its levels grow by the evolution's
// growth, from the level after the evolution on, and after the second form
// by the form's, from the level after it (classSpans). `moved`: the stats
// the form counts as others, with their points by source (Moved), for the
// stats screen to say where those points went (a gracz at level 86,
// 26.11.2026: a Wielki Inkwizytor's Intelekt showed 0 from everywhere).
/**
 * @param {Character} character
 * @param {Record<string, any>[]} equipped
 * @param {Content} content
 * @returns {{ totals: Record<string, number>, sources: Record<string, Source>, bonuses: Bonuses, moved: Record<string, Moved> }}
 */
export function computeStats(character, equipped, content) {
  const cls = content.classesById[character.classId];
  /** @type {Record<string, number>} */
  const totals = {};
  /** @type {Record<string, Source>} */
  const sources = {};
  const fromProfessions = /** @type {Record<string, number>} */ (professionStats(character.professions, content));
  /** @type {{ growth: Record<string, number>, levels: number }[]} */
  const spans = classSpans(character, content).map((/** @type {any} */ span) => ({ growth: span.owner.growth, levels: levelsIn(span, 2, character.classLevel) }));
  for (const stat of content.statIds) {
    const fromClass = Math.floor(spans.reduce((sum, span) => sum + (span.growth[stat] ?? 0) * span.levels, cls.baseStats[stat]));
    const fromPoints = character.points[stat] ?? 0;
    sources[stat] = { class: fromClass, character: fromPoints, professions: fromProfessions[stat] ?? 0, equipment: 0, core: 0 };
  }

  /** @type {Bonuses} */
  const bonuses = { armor: 0, magicResist: 0, elementResist: {} };
  // Of an item's properties only the affix "Pancerz" gives armour, and by
  // the rules of a fight it counts balance.combat.armorAffixWeight times
  // (1572; the author, 8.12.2026: „nie z pozycji przedmiotu tylko zasady
  // walk”): the item keeps its number, its card shows it, and the
  // character's armour takes it weighed.
  const affixArmor = content.balance.combat.armorAffixWeight ?? 1;
  // Not an item worn above the level lock (wornNow in items.js).
  for (const worn of wornNow(equipped, character, content)) {
    const item = upgradedItem(worn, content);
    if (item.armor) bonuses.armor += item.armor;
    // An armour item's own Odporność na magię, a share of its Pancerz
    // (baseResist in items.js; the author, 9.12.2026).
    bonuses.magicResist += baseResist(item, content);
    // An armour piece's zaklęcie żywiołu: resistance to its element, a share
    // of the piece's own Odporność na magię (#342, elementResistOf in
    // items.js), no longer the Odporność na magię (from #193 to #342).
    const resisted = elementResistOf(item, content);
    if (resisted > 0) {
      const element = /** @type {string} */ (item.imbue?.element);
      bonuses.elementResist[element] = (bonuses.elementResist[element] ?? 0) + resisted;
    }
    /** @type {{ stat: string, value: number }[]} */
    const properties = [...(item.implicit ? [item.implicit] : []), ...item.affixes];
    for (const { stat, value } of properties) {
      if (stat in sources) sources[stat].equipment += value;
      else if (stat === 'armor') bonuses.armor += value * affixArmor;
      // Every resistance an item gives is the Odporność na magię since #193
      // (9.12.2026), and one kept from before, written with its element
      // ("resist.fire"), counts as it.
      else if (stat.startsWith('resist.')) bonuses.magicResist += value;
    }
  }

  // A form that becomes another class's kind (gear.js, 988: „tak jakby się
  // inną klasą stawał”) counts every point of a stat as another's, from the
  // class, the character, the professions and the gear alike (`as`: the
  // Nekromanta's and the Licz's Zręczność is their Intelekt).
  /** @type {Record<string, Moved>} */
  const moved = {};
  for (const [from, to] of Object.entries(statAsOf(gearKey(character.classId, character.evolution, content), content))) {
    const out = sources[from];
    const into = sources[to];
    if (!out || !into) continue;
    moved[from] = { to, class: out.class, character: out.character, professions: out.professions, equipment: out.equipment };
    for (const part of /** @type {(keyof Source)[]} */ (['class', 'character', 'professions', 'equipment'])) {
      into[part] += out[part];
      out[part] = 0;
    }
  }

  // The Rdzeń's Artefakty (core.js) raise a stat by a share of its points
  // from the class, the character, the professions and the gear.
  const core = character.core ? coreEffects(character.core, gearKey(character.classId, character.evolution, content), content) : null;
  for (const [stat, share] of Object.entries(core?.stats ?? {})) {
    const s = sources[stat];
    if (s) s.core = Math.round(Math.max(0, s.class + s.character + s.professions + s.equipment) * share);
  }

  for (const stat of content.statIds) {
    const s = sources[stat];
    totals[stat] = s.class + s.character + s.professions + s.equipment + s.core;
  }
  return { totals, sources, bonuses, moved };
}

// Each character level gives the same number of points to everybody
// (statRule.pointsPerLevel, 14; the author's 3335 A, 22.12.2026: „I niech to
// będzie ustandaryzowane”), a class level none to give out: it gives the
// class's two main stats instead (`growth`). An event may give a few more
// (`bonusPoints`, the blue mushroom). By where they come from, as the free
// reset after an evolution shows them. Without the rule in the data, as
// before it: as many a character level as there are stats, a quarter of
// that a class level.
/**
 * @param {Character} character
 * @param {Content} content
 * @returns {{ character: number, class: number, bonus: number, total: number }}
 */
export function pointSources(character, content) {
  const own = content.balance.statRule?.pointsPerLevel;
  const perLevel = own ?? content.statIds.length;
  const sources = {
    character: perLevel * (character.level - 1),
    class: own === undefined ? Math.floor(perLevel / 4) * (character.classLevel - 1) : 0,
    bonus: character.bonusPoints ?? 0,
  };
  return { ...sources, total: sources.character + sources.class + sources.bonus };
}

/**
 * @param {Character} character
 * @param {Content} content
 */
export function earnedPoints(character, content) {
  return pointSources(character, content).total;
}

// Only whole numbers count, so a stored value of another kind cannot turn
// the sum into text or NaN.
/**
 * @param {Character} character
 * @returns {number}
 */
export function spentPoints(character) {
  return Object.values(character.points).reduce((/** @type {number} */ sum, value) => sum + (Number.isInteger(value) ? value : 0), 0);
}

/**
 * @param {Character} character
 * @param {Content} content
 */
export function freePoints(character, content) {
  return earnedPoints(character, content) - spentPoints(character);
}

// "Rozdaj według klasy": splits the free points in the proportions of the
// spread of its form or class (`weights`, pointSpreadOf; a companion's its
// own, companions.js): largest remainder method, ties broken by stat order.
/**
 * @param {Character} character
 * @param {Content} content
 * @param {Record<string, number>} [weights]
 * @param {number} [free] how many, when not all it has free
 * @returns {Record<string, number>}
 */
export function autoDistribute(character, content, weights = pointSpreadOf(/** @type {any} */ (character), content), free = freePoints(character, content)) {
  const totalWeight = Object.values(weights).reduce((sum, value) => sum + value, 0);
  const shares = /** @type {string[]} */ (content.statIds)
    .filter((stat) => weights[stat] > 0)
    .map((stat, order) => {
      const exact = (free * weights[stat]) / totalWeight;
      return { stat, order, whole: Math.floor(exact), rest: exact - Math.floor(exact) };
    });
  let left = free - shares.reduce((sum, share) => sum + share.whole, 0);
  for (const share of [...shares].sort((a, b) => b.rest - a.rest || a.order - b.order)) {
    if (left === 0) break;
    share.whole += 1;
    left -= 1;
  }
  const points = { ...character.points };
  for (const share of shares) {
    if (share.whole > 0) points[share.stat] = (points[share.stat] ?? 0) + share.whole;
  }
  return points;
}
