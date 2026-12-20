// @ts-check
// The Rdzeń and its Artefakty (data/labyrinth.json, core; DECISIONS.md,
// "Labirynt Systemu i Rdzeń", 858–865). The Rdzeń opens once the character
// beats its first guardian of the Labirynt Systemu (labyrinth.js). It has
// floor(level / sockets.per) sockets, at least sockets.least (858 v2 A): a
// small Artefakt takes one socket and has one trait, a medium one two
// sockets and two traits, a large one three sockets, two traits and an
// ability. Each Artefakt has one of the game's eight elements, and its
// traits fit the element and help every class (860 A): fire raises the
// damage, earth the armour, nature the HP, water the healing after a fight
// of an exploration, and so on (core.elements). A trait's number is its
// value (for one socket's worth of a common Artefakt at the bottom of its
// range) times the Artefakt's rarity factor, the size's traitFactor,
// 1 + upgrade.bonus for each level of upgrade (862 A: +10% a level, up to
// +10, no failure; the cost of each level grows) and 1 + the setBonus of
// the gem set in the Rdzeń (863 A), so an Artefakt never ages with the
// character's level. The rarity factor lies in its rarity's range
// (core.ranges; the author, 16.12.2026: „Zakresy powinny być różne i wraz
// z poziomem rzadkości - Artefakty silniejsze”): each range starts at the
// rarity's budget (rarities.json), the factor of every Artefakt before the
// ranges, and ends just under the next rarity's start, so the same trait is
// always bigger on a rarer Artefakt of the same size and upgrade (before
// the gem). Each Artefakt draws its place in the range when it is made, one
// for all its numbers (`roll`, from 0 to 1 in hundredths); one made before
// the ranges has none and takes its place from its id (artifactRoll), the
// same at every request and never below its old numbers. A large one's
// ability grows with the square root of the factor. Two, four and six
// absorbed Artefakty of one element give a growing bonus of that element
// (861 A, the resonance). Absorbed Artefakty feed the
// character's `core` stat source (stats.js) and its fights (combatant.js,
// combat.js), never a companion's. An Artefakt absorbed stays until it is
// dissolved (859 A: half of the Odłamki spent on upgrading it come back);
// one kept in the Skrytka can be broken into Odłamki instead. The
// Artefakty and the Odłamki are bound to the character (865 A). Pure: the
// server keeps them and gives the seeds.

import { autoPointsOf } from './gear.js';
import { createRng } from './rng.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {import('./rng.js').Rng} Rng */
/**
 * An Artefakt as the character keeps it: its element, size and rarity, the
 * ids of its traits and of its ability (a large one), its place in its
 * rarity's range (`roll`, none on one made before the ranges), its level of
 * upgrade and the Odłamki spent on it. Its numbers come from the data.
 * @typedef {{ id?: number, element: string, size: string, rarity: string, traits: string[], ability?: string | null, roll?: number, upgrade?: number, spent?: number }} Artifact
 */
/**
 * The Rdzeń as the character keeps it: open or not, the Odłamki, the gem
 * set in it and the Artefakty absorbed.
 * @typedef {{ open?: boolean, shards?: number, gem?: string | null, absorbed?: Artifact[] }} Core
 */
/**
 * What a Rdzeń gives, all together: shares of stats (the `core` source),
 * the bonuses of the fights and the abilities of its large Artefakty.
 * @typedef {{
 *   stats: Record<string, number>,
 *   damage: number, armor: number, hp: number, recovery: number, resist: number, dodge: number,
 *   will: number, speed: number, crit: number, lifesteal: number, mana: number,
 *   armorPierce: number, magicPierce: number, wound: number,
 *   abilities: Record<string, number>,
 * }} CoreEffects
 */

/** @param {Content} content */
const rules = (content) => content.labyrinth.core;

// The kinds of the traits that are a fight's bonus, each a share of the
// number it raises (lifesteal: of the damage dealt; recovery: of the HP
// missing after a won fight). Since #532 (the author, 20.12.2026: „warto
// dodać nowe artefakty jakieś, które będą dawać penetrację pancerza i
// obrony magicznej, a także artefakty, które obniżają leczenie u
// przeciwników”) also the share of the foe's armour the character's
// physical blows skip (armorPierce), of its magic resistance its spells
// skip (magicPierce) and of every heal its foes get (wound), each up to
// its trait's `cap` all together.
const BONUS_KINDS = /** @type {const} */ (['damage', 'armor', 'hp', 'recovery', 'resist', 'dodge', 'will', 'speed', 'crit', 'lifesteal', 'mana', 'armorPierce', 'magicPierce', 'wound']);

/** @returns {CoreEffects} */
const noEffects = () => ({
  stats: {},
  damage: 0,
  armor: 0,
  hp: 0,
  recovery: 0,
  resist: 0,
  dodge: 0,
  will: 0,
  speed: 0,
  crit: 0,
  lifesteal: 0,
  mana: 0,
  armorPierce: 0,
  magicPierce: 0,
  wound: 0,
  abilities: {},
});

// The sockets of a Rdzeń at a character level (858 v2 A).
/**
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export function coreSockets(level, content) {
  const { per, least } = rules(content).sockets;
  return Math.max(least, Math.floor(level / per));
}

/**
 * @param {string} id
 * @param {Content} content
 * @returns {Record<string, any>}
 */
export const artifactSize = (id, content) => rules(content).sizes.find((/** @type {{ id: string }} */ size) => size.id === id) ?? rules(content).sizes[0];

/**
 * @param {string} id
 * @param {Content} content
 * @returns {Record<string, any> | undefined}
 */
const traitOf = (id, content) => rules(content).traits.find((/** @type {{ id: string }} */ trait) => trait.id === id);

/**
 * @param {string} id
 * @param {Content} content
 * @returns {Record<string, any> | undefined}
 */
const abilityOf = (id, content) => rules(content).abilities.find((/** @type {{ id: string }} */ ability) => ability.id === id);

/**
 * @param {string} id
 * @param {Content} content
 * @returns {Record<string, any> | undefined}
 */
const elementOf = (id, content) => rules(content).elements.find((/** @type {{ id: string }} */ element) => element.id === id);

// The sockets the Artefakty take.
/**
 * @param {Artifact[]} artifacts
 * @param {Content} content
 * @returns {number}
 */
export const socketsTaken = (artifacts, content) => artifacts.reduce((sum, artifact) => sum + artifactSize(artifact.size, content).sockets, 0);

// The sockets still free in a Rdzeń at a character level.
/**
 * @param {Core | null | undefined} core
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export const freeSockets = (core, level, content) => coreSockets(level, content) - socketsTaken(core?.absorbed ?? [], content);

// The rarity of an Artefakt from weights by rarity id (a level of the
// Labirynt, levels[].artifact).
/**
 * @param {Record<string, number>} weights
 * @param {Rng} rng
 * @returns {string}
 */
export const artifactRarity = (weights, rng) => rng.weighted(Object.entries(weights), ([, weight]) => weight)[0];

// An Artefakt's place in its rarity's range goes in hundredths: from 0, the
// bottom, to 1, the top.
const ROLL_STEPS = 100;

// A new Artefakt: its rarity drawn by `weights`, its size by the sizes'
// weights, its element any of the eight alike, its traits those of its
// element (a small one one of them), a large one's ability, and its place
// in its rarity's range (`roll`), drawn last, so the rest is what the same
// seed gave before the ranges.
/**
 * @param {Record<string, number>} weights
 * @param {Rng} rng
 * @param {Content} content
 * @returns {Artifact}
 */
export function makeArtifact(weights, rng, content) {
  const rarity = artifactRarity(weights, rng);
  /** @type {Record<string, any>[]} */
  const sizes = rules(content).sizes;
  /** @type {Record<string, any>[]} */
  const elements = rules(content).elements;
  const size = rng.weighted(sizes, (one) => one.weight);
  const element = rng.pick(elements);
  /** @type {string[]} */
  const pool = [...element.traits];
  /** @type {string[]} */
  const traits = [];
  while (traits.length < size.traits && pool.length > 0) traits.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]);
  const ability = size.ability ? rng.pick(rules(content).abilities).id : null;
  const roll = rng.int(0, ROLL_STEPS) / ROLL_STEPS;
  return { element: element.id, size: size.id, rarity, traits, ability, roll, upgrade: 0, spent: 0 };
}

// The range of a rarity's factor of the numbers (core.ranges): its bottom
// and its top. A rarity without one has its budget (rarities.json) for both.
/**
 * @param {string} rarityId
 * @param {Content} content
 * @returns {[number, number]}
 */
export function rarityRange(rarityId, content) {
  const range = rules(content).ranges?.[rarityId];
  if (Array.isArray(range) && range.length === 2) return [range[0], range[1]];
  const budget = content.raritiesById[rarityId]?.budget ?? 1;
  return [budget, budget];
}

// An Artefakt's place in its rarity's range, from 0 (the bottom) to 1 (the
// top): the one it drew when it was made (`roll`). One made before the
// ranges has none: its place comes from its id, which the Skrytka gives
// once and never again (core_artifacts) and an absorbed one keeps, so it
// is the same at every request, and the bottom is its old numbers. One
// with neither (only outside the game's rows) is at the bottom.
/**
 * @param {Artifact} artifact
 * @returns {number}
 */
export function artifactRoll(artifact) {
  const { roll, id } = artifact;
  if (typeof roll === 'number' && roll >= 0 && roll <= 1) return roll;
  if (typeof id === 'number' && Number.isSafeInteger(id) && id > 0) return createRng(`core-roll:${id}`).int(0, ROLL_STEPS) / ROLL_STEPS;
  return 0;
}

// An Artefakt with its place in its range written in (`roll`, as
// artifactRoll finds it). The server reads every Artefakt so: one kept from
// before the ranges has its place counted from its id once, not at every
// number, and keeps it in its row once the row is written again.
/**
 * @param {Artifact} artifact
 * @returns {Artifact}
 */
export function withRoll(artifact) {
  const roll = artifactRoll(artifact);
  return artifact.roll === roll ? artifact : { ...artifact, roll };
}

// The rarity's factor of an Artefakt's numbers: its place in its rarity's
// range.
/**
 * @param {Artifact} artifact
 * @param {Content} content
 * @returns {number}
 */
export function rarityFactor(artifact, content) {
  const [bottom, top] = rarityRange(artifact.rarity, content);
  return bottom + (top - bottom) * artifactRoll(artifact);
}

// The gem's share more of every number of the absorbed Artefakty (863 A),
// none without one or with a gem the game no longer has.
/**
 * @param {string | null | undefined} gemId
 * @param {Content} content
 * @returns {number}
 */
export const coreGemBonus = (gemId, content) => (gemId ? (content.mineralsById[gemId]?.setBonus ?? 0) : 0);

// The factor of an Artefakt's numbers: its rarity's (rarityFactor), its
// upgrade and the gem's bonus.
/**
 * @param {Artifact} artifact
 * @param {number} gemBonus
 * @param {Content} content
 * @returns {number}
 */
function artifactFactor(artifact, gemBonus, content) {
  return rarityFactor(artifact, content) * (1 + rules(content).upgrade.bonus * (artifact.upgrade ?? 0)) * (1 + gemBonus);
}

// A trait's number on an Artefakt, as a share (0.05 for +5%).
/**
 * @param {Artifact} artifact
 * @param {string} traitId
 * @param {number} gemBonus
 * @param {Content} content
 * @returns {number}
 */
export function traitValue(artifact, traitId, gemBonus, content) {
  const trait = traitOf(traitId, content);
  if (!trait) return 0;
  return trait.value * artifactSize(artifact.size, content).traitFactor * artifactFactor(artifact, gemBonus, content);
}

// The number of a large Artefakt's ability (a share of the maximum HP),
// or 0 for one without a number: as a trait's, but with the square root
// of the rarity's factor, so a boski one at +10 with a diamond heals or
// shields about a quarter of the HP (at the top of its range under a
// third), not a half.
/**
 * @param {Artifact} artifact
 * @param {number} gemBonus
 * @param {Content} content
 * @returns {number}
 */
export function abilityValue(artifact, gemBonus, content) {
  const ability = artifact.ability ? abilityOf(artifact.ability, content) : null;
  if (!ability?.value) return 0;
  const rarity = rarityFactor(artifact, content);
  return (ability.value * artifactFactor(artifact, gemBonus, content) * Math.sqrt(rarity)) / rarity;
}

// The range of a trait's number on an Artefakt of its rarity, size and
// upgrade with the gem's bonus `gemBonus`: the number at the bottom of the
// rarity's range and at its top.
/**
 * @param {Artifact} artifact
 * @param {string} traitId
 * @param {number} gemBonus
 * @param {Content} content
 * @returns {[number, number]}
 */
export const traitRange = (artifact, traitId, gemBonus, content) => [traitValue({ ...artifact, roll: 0 }, traitId, gemBonus, content), traitValue({ ...artifact, roll: 1 }, traitId, gemBonus, content)];

// The same of a large Artefakt's ability's number (abilityValue).
/**
 * @param {Artifact} artifact
 * @param {number} gemBonus
 * @param {Content} content
 * @returns {[number, number]}
 */
export const abilityRange = (artifact, gemBonus, content) => [abilityValue({ ...artifact, roll: 0 }, gemBonus, content), abilityValue({ ...artifact, roll: 1 }, gemBonus, content)];

// The resonance of the absorbed Artefakty (861 A): for every element with
// at least the first count of them, its tier (1–3), the trait it raises
// and by how much.
/**
 * @param {Artifact[]} absorbed
 * @param {Content} content
 * @returns {{ element: string, count: number, tier: number, next: number | null, trait: string, value: number }[]}
 */
export function coreResonance(absorbed, content) {
  /** @type {number[]} */
  const counts = rules(content).resonance.counts;
  return rules(content).elements.map((/** @type {Record<string, any>} */ element) => {
    const count = absorbed.filter((artifact) => artifact.element === element.id).length;
    const tier = counts.filter((needed) => count >= needed).length;
    return {
      element: element.id,
      count,
      tier,
      next: counts.find((needed) => count < needed) ?? null,
      trait: element.resonance.trait,
      value: tier > 0 ? element.resonance.values[tier - 1] : 0,
    };
  });
}

// The class's main stat, which an Artefakt's "Główna statystyka" raises:
// the stat of the class's biggest share of autoPoints, the one "Rozdaj
// według klasy" gives the most (Siła of a Wojownik, Zręczność of a Łucznik
// and a Cień, Intelekt of a Mag and a Kleryk).
/**
 * @param {string} classId
 * @param {Content} content
 * @returns {string}
 */
export function mainStatOf(classId, content) {
  // A gear key (gear.js) has its form's spread.
  /** @type {Record<string, number>} */
  const autoPoints = autoPointsOf(classId, content);
  return Object.entries(autoPoints).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'vitality';
}

// Everything a Rdzeń gives (CoreEffects): each absorbed Artefakt's traits
// and ability with the gem's bonus, and the resonance of its elements. A
// stat trait of the class's main stat ("main") goes to the class's biggest
// share of autoPoints. Null for a Rdzeń without Artefakty.
/**
 * @param {Core | null | undefined} core
 * @param {string} classId
 * @param {Content} content
 * @returns {CoreEffects | null}
 */
export function coreEffects(core, classId, content) {
  const absorbed = core?.absorbed ?? [];
  if (absorbed.length === 0 || !content.labyrinth) return null;
  const gem = coreGemBonus(core?.gem, content);
  const effects = noEffects();
  const main = mainStatOf(classId, content);
  /**
   * @param {string} traitId
   * @param {number} value
   */
  const add = (traitId, value) => {
    const trait = traitOf(traitId, content);
    if (!trait || !value) return;
    if (trait.kind === 'stat') {
      const stat = trait.stat === 'main' ? main : trait.stat;
      effects.stats[stat] = (effects.stats[stat] ?? 0) + value;
    } else if (/** @type {readonly string[]} */ (BONUS_KINDS).includes(trait.kind)) {
      const kind = /** @type {typeof BONUS_KINDS[number]} */ (trait.kind);
      effects[kind] += value;
    }
  };
  for (const artifact of absorbed) {
    for (const traitId of artifact.traits) add(traitId, traitValue(artifact, traitId, gem, content));
    if (artifact.ability && abilityOf(artifact.ability, content)) {
      const value = abilityValue(artifact, gem, content);
      effects.abilities[artifact.ability] = (effects.abilities[artifact.ability] ?? 0) + (value || 1);
    }
  }
  for (const resonance of coreResonance(absorbed, content)) if (resonance.tier > 0) add(resonance.trait, resonance.value);
  // A trait with a `cap` (#532) gives at most that much all together.
  for (const trait of rules(content).traits) {
    const kind = /** @type {typeof BONUS_KINDS[number]} */ (trait.kind);
    if (typeof trait.cap === 'number' && /** @type {readonly string[]} */ (BONUS_KINDS).includes(kind)) effects[kind] = Math.min(effects[kind], trait.cap);
  }
  return effects;
}

// The Odłamki the next level of upgrade costs (862 A), or null at the top.
/**
 * @param {Artifact} artifact
 * @param {Content} content
 * @returns {number | null}
 */
export function artifactUpgradeCost(artifact, content) {
  const { max, costs } = rules(content).upgrade;
  const level = artifact.upgrade ?? 0;
  if (level >= max) return null;
  return costs[level] * artifactSize(artifact.size, content).upgradeCost;
}

// The Artefakt one level of upgrade higher, with the Odłamki spent on it.
/**
 * @param {Artifact} artifact
 * @param {Content} content
 * @returns {Artifact}
 */
export function upgradedArtifact(artifact, content) {
  const cost = artifactUpgradeCost(artifact, content);
  if (cost === null) return artifact;
  return { ...artifact, upgrade: (artifact.upgrade ?? 0) + 1, spent: (artifact.spent ?? 0) + cost };
}

// The Odłamki an absorbed Artefakt gives back when dissolved (859 A): half
// of those spent on upgrading it, rounded down.
/**
 * @param {Artifact} artifact
 * @param {Content} content
 * @returns {number}
 */
export const dissolveShards = (artifact, content) => Math.floor((artifact.spent ?? 0) * rules(content).dissolveRefund);

// The Odłamki a stored Artefakt breaks into: its rarity's number for each
// of its sockets, and, as a dissolved one, half of those spent on it.
/**
 * @param {Artifact} artifact
 * @param {Content} content
 * @returns {number}
 */
export function breakShards(artifact, content) {
  const each = rules(content).break[artifact.rarity] ?? 1;
  return each * artifactSize(artifact.size, content).sockets + dissolveShards(artifact, content);
}

// The Synteza (#422; the author, 17.12.2026: „Zróbmy też w Rdzeniu opcję
// Syntezy - łączenie jakiejś ilości (np. 3, czy ile tam sensownie by było
// musisz pomyśleć) jednej rzadkości artefaktów w nową rzadkość. Mogłyby być
// różnego typu ale wyższa rzadkość też byłaby losowa”): Artefakty of the
// Skrytka of one rarity, of any size and element, by threes
// (core.synthesis.count), each three into one new Artefakt of the next
// rarity, made as one from the Labirynt is (makeArtifact: its size,
// element, traits, ability and place in the range drawn anew). Three a
// step: on the Labirynt's hardest level each rarity from the epic on drops
// two to three and a third times as often as the next, so the Synteza
// never makes the rarer ones much faster than the Labirynt gives them.
// Half of the Odłamki spent on upgrading those combined come back, as on
// breaking or dissolving them. The top rarity has no next.

// The rarity a Synteza of Artefakty of `rarityId` makes: the next of the
// game's rarities with a range in the Rdzeń (core.ranges), or null.
/**
 * @param {string} rarityId
 * @param {Content} content
 * @returns {string | null}
 */
export function synthesisRarity(rarityId, content) {
  /** @type {string[]} */
  const order = content.rarities.map((/** @type {{ id: string }} */ rarity) => rarity.id).filter((/** @type {string} */ id) => Boolean(rules(content).ranges?.[id]));
  const at = order.indexOf(rarityId);
  return at >= 0 && at + 1 < order.length ? order[at + 1] : null;
}

// Why Artefakty cannot be combined, or null: none or not by threes
// (`count`), more than the most at once (`most`), of more than one rarity
// (`rarity`) or of the top one (`top`).
/**
 * @param {Artifact[]} artifacts
 * @param {Content} content
 * @returns {'count' | 'most' | 'rarity' | 'top' | null}
 */
export function synthesisBlock(artifacts, content) {
  const { count, most } = rules(content).synthesis;
  if (artifacts.length === 0 || artifacts.length % count !== 0) return 'count';
  if (artifacts.length > most) return 'most';
  const { rarity } = artifacts[0];
  if (artifacts.some((one) => one.rarity !== rarity)) return 'rarity';
  if (!synthesisRarity(rarity, content)) return 'top';
  return null;
}

// The Synteza of Artefakty: a new Artefakt of the next rarity for each
// three of them, and the Odłamki that come back; null where it cannot be
// (synthesisBlock).
/**
 * @param {Artifact[]} artifacts
 * @param {Rng} rng
 * @param {Content} content
 * @returns {{ artifacts: Artifact[], shards: number } | null}
 */
export function synthesize(artifacts, rng, content) {
  if (synthesisBlock(artifacts, content)) return null;
  const next = /** @type {string} */ (synthesisRarity(artifacts[0].rarity, content));
  const made = Array.from({ length: artifacts.length / rules(content).synthesis.count }, () => makeArtifact({ [next]: 1 }, rng, content));
  return { artifacts: made, shards: artifacts.reduce((sum, artifact) => sum + dissolveShards(artifact, content), 0) };
}

// Whether an Artefakt kept by a character is one the game knows (its
// element, size, rarity and traits in the data), so a row from a day the
// data had others does nothing.
/**
 * @param {unknown} artifact
 * @param {Content} content
 * @returns {artifact is Artifact}
 */
export function knownArtifact(artifact, content) {
  if (!artifact || typeof artifact !== 'object') return false;
  const one = /** @type {Record<string, any>} */ (artifact);
  return (
    Boolean(elementOf(one.element, content)) &&
    rules(content).sizes.some((/** @type {{ id: string }} */ size) => size.id === one.size) &&
    Boolean(content.raritiesById[one.rarity]) &&
    Array.isArray(one.traits) &&
    one.traits.every((/** @type {string} */ id) => Boolean(traitOf(id, content)))
  );
}

// A share as the page shows it: "0,15", "0,20", "1,5" or "12" (percent), in the
// content's language.
/**
 * @param {number} share
 * @param {Content} content
 * @returns {string}
 */
function percent(share, content) {
  const value = share * 100;
  // Below 1% two decimals, so an upgrade of a small number shows (the
  // author, 14.11.2026, of a Mały Artefakt trucizny +4: „ulepszone na +4 a
  // nic sie nie zmienilo - nie powinno tak byc”; its 0,16% and 0,22% both
  // read 0,2%).
  const text = value >= 10 ? String(Math.round(value)) : value >= 1 ? String(Math.round(value * 10) / 10) : value.toFixed(2);
  return content.language === 'en' ? text : text.replace('.', ',');
}

// A range of numbers as the page shows it: "0,15–0,20%".
/**
 * @param {[number, number]} range
 * @param {Content} content
 * @returns {string}
 */
const rangeText = ([bottom, top], content) => `${percent(bottom, content)}–${percent(top, content)}%`;

// A trait's line with its number: "+2,4% obrażeń".
/**
 * @param {string} traitId
 * @param {number} value
 * @param {Content} content
 * @returns {string}
 */
export function traitText(traitId, value, content) {
  const trait = traitOf(traitId, content);
  return trait ? trait.text.replace('{value}', percent(value, content)).replace('{cap}', percent(trait.cap ?? 0, content)) : '';
}

// An Artefakt's name: its size and its element's ("Mały Artefakt ognia").
/**
 * @param {Artifact} artifact
 * @param {Content} content
 * @returns {string}
 */
export function artifactName(artifact, content) {
  const texts = rules(content).texts;
  return texts.name[0].replace('{size}', artifactSize(artifact.size, content).name).replace('{name}', elementOf(artifact.element, content)?.name ?? '');
}

// An Artefakt as the page shows it: its name, element with its colour,
// size and sockets, rarity with its colour, its traits and ability with
// their numbers (with the gem of the Rdzeń: `gemBonus`, given back as
// `gem`) and under each number its rarity's range at the Artefakt's size
// and upgrade with the same gem (`range`), its upgrade, the Odłamki its
// next level costs, and what breaking and dissolving it give. For a
// character of `classId` the trait of the class's main stat names that
// stat (a player: „jak sprawdzić która to jest główna?”, 15.11.2026).
/**
 * @param {Artifact} artifact
 * @param {Content} content
 * @param {number} [gemBonus]
 * @param {string | null} [classId]
 */
export function artifactView(artifact, content, gemBonus = 0, classId = null) {
  const size = artifactSize(artifact.size, content);
  const rarity = content.raritiesById[artifact.rarity];
  const element = content.elementsById[artifact.element];
  const ability = artifact.ability ? abilityOf(artifact.ability, content) : null;
  const value = ability ? abilityValue(artifact, gemBonus, content) : 0;
  return {
    id: artifact.id ?? null,
    name: artifactName(artifact, content),
    element: artifact.element,
    elementName: element?.name ?? artifact.element,
    color: element?.color ?? '#cccccc',
    size: size.id,
    sizeName: size.name,
    sockets: size.sockets,
    rarity: artifact.rarity,
    rarityName: rarity?.forms?.m ?? rarity?.name ?? artifact.rarity,
    rarityColor: rarity?.color ?? '#9b9b9b',
    traits: artifact.traits.map((id) => {
      const text = traitText(id, traitValue(artifact, id, gemBonus, content), content);
      const main = classId && traitOf(id, content)?.stat === 'main' ? content.statsById[mainStatOf(classId, content)]?.name : null;
      return { id, name: traitOf(id, content)?.name ?? id, text: main ? `${text} (${main})` : text, range: rangeText(traitRange(artifact, id, gemBonus, content), content) };
    }),
    ability: ability
      ? {
          id: ability.id,
          name: ability.name,
          text: ability.text.replace('{value}', percent(value, content)).replace('{below}', percent(ability.below ?? 0, content)),
          // Only an ability with a number has a range.
          range: value > 0 ? rangeText(abilityRange(artifact, gemBonus, content), content) : null,
        }
      : null,
    gem: gemBonus,
    upgrade: artifact.upgrade ?? 0,
    // Its place in its rarity's range (0 the bottom, 1 the top), by which
    // the Synteza marks the weakest first.
    roll: artifactRoll(artifact),
    // The rarity a Synteza of it makes (#422), none at the top.
    nextRarity: synthesisRarity(artifact.rarity, content),
    maxUpgrade: rules(content).upgrade.max,
    nextCost: artifactUpgradeCost(artifact, content),
    breakShards: breakShards(artifact, content),
    dissolveShards: dissolveShards(artifact, content),
  };
}

// The resonance of the absorbed Artefakty as the page shows it: each
// element with any, its count, the next count and the bonus of its tier.
/**
 * @param {Artifact[]} absorbed
 * @param {Content} content
 */
export function resonanceView(absorbed, content) {
  const texts = rules(content).texts;
  const tiers = ['I', 'II', 'III'];
  return coreResonance(absorbed, content)
    .filter((one) => one.count > 0)
    .map((one) => ({
      element: one.element,
      elementName: content.elementsById[one.element]?.name ?? one.element,
      color: content.elementsById[one.element]?.color ?? '#cccccc',
      count: one.count,
      tier: one.tier,
      next: one.next,
      text: one.tier > 0 ? texts.resonance[0].replace('{tier}', tiers[one.tier - 1]).replace('{bonus}', traitText(one.trait, one.value, content)) : null,
      nextText: one.next !== null ? traitText(one.trait, elementOf(one.element, content)?.resonance.values[one.tier] ?? 0, content) : null,
    }));
}

// What the whole Rdzeń gives, line by line, as the page sums it up: the
// stats' shares, the fights' bonuses and the abilities, each once.
/**
 * @param {CoreEffects | null} effects
 * @param {Content} content
 * @returns {string[]}
 */
export function coreEffectLines(effects, content) {
  if (!effects) return [];
  /** @type {string[]} */
  const lines = [];
  // A stat with no trait of its own is the class's main one: its trait's
  // words with the stat's name.
  const main = rules(content).traits.find((/** @type {Record<string, any>} */ one) => one.kind === 'stat' && one.stat === 'main');
  for (const [stat, value] of Object.entries(effects.stats)) {
    const trait = rules(content).traits.find((/** @type {Record<string, any>} */ one) => one.kind === 'stat' && one.stat === stat);
    const name = content.statsById[stat]?.name ?? stat;
    lines.push(trait ? traitText(trait.id, value, content) : main ? `${traitText(main.id, value, content)} (${name})` : `+${percent(value, content)}% ${name}`);
  }
  for (const kind of BONUS_KINDS) {
    const value = effects[kind];
    if (!value) continue;
    const trait = rules(content).traits.find((/** @type {Record<string, any>} */ one) => one.kind === kind);
    if (trait) lines.push(traitText(trait.id, value, content));
  }
  for (const [id, value] of Object.entries(effects.abilities)) {
    const ability = abilityOf(id, content);
    if (ability) lines.push(`${ability.name}: ${ability.text.replace('{value}', percent(value, content)).replace('{below}', percent(ability.below ?? 0, content))}`);
  }
  return lines;
}
