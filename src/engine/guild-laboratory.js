// @ts-check
// The Laboratorium Gildii (data/guilds.json, laboratory; src/server/guild-lab.js;
// DECISIONS.md, "Nowa Gildia: Laboratorium, Skrzynia Sławy i Tablica"; the
// author's 1349 A, 1354, 1387.2 and 1390): the Siedziba's buildings as
// technologies, raised as they were, by what the members donate in gold and
// each technology's camp resource, to level maxLevel, and four new ones,
// the Werbunek only to a top level of its own (maxLevel of the technology,
// the author, 7.12.2026: „technologię bym zrobił taką do max 40
// czlonkow”), its levels costing as the Laboratorium's from costFrom on.
// A technology with a Siedziba building's id takes over the building's
// resource, bonus and words, and its levels: they follow from the same
// donations (the guild_seat rows, by the same id), at the same costs up to
// the level before boostFrom, so the Laboratorium shows every guild's
// buildings at their levels whenever it opens. From boostFrom each level
// costs costGrowth times the level before's and adds bonusShare of the bonus
// a level below it gave; the Tropienie (the Dom Zwiadowców) gives from there
// a second bonus too, rarer materials from the creatures (scoutsMaterials).
// Each technology gives every member of the guild its bonus: more XP and
// gold from explorations (Taktyka, Kupiectwo), a cheaper Kowadło
// (Kowalstwo), rarer items and materials from explorations (Tropienie),
// faster work in the professions (Mechanika), more from the camp's resource
// buildings (Gospodarka), more class XP from explorations (Szkolenie)
// and room for one more member of the guild (Werbunek, guilds.json size
// and one more a level). Pure.

import { seatBuildings, seatLevelCost, seatLine, withSeatDiscount } from './guild-seat.js';
import { decimalText } from './text.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {'xp' | 'gold' | 'anvil' | 'rarity' | 'work' | 'camp' | 'class-xp' | 'members'} TechnologyBonus */
/** @typedef {{ id: string, name: string, accusative: string, art: string, resource: string, bonus: TechnologyBonus, perLevel: number, effect: string, maxLevel?: number, costFrom?: number }} Technology */
/** @typedef {{ gold: number, resource: number }} LabAmounts */
/** @typedef {{ xp: number, gold: number, anvil: number, rarity: number, materials: number, work: number, camp: number, classXp: number, members: number }} LabBonuses */

/**
 * @param {Content} content
 * @returns {{ maxLevel: number, boostFrom: number, costGrowth: number, bonusShare: number, technologies: Record<string, any>[], scoutsMaterials: { perLevel: number, effect: string }, texts: Record<string, any> }}
 */
const rules = (content) => content.guilds.laboratory;

/** @param {number} share */
const rounded = (share) => Math.round(share * 10000) / 10000;

// The technologies in their order (1387.2): one with a Siedziba building's
// id is the building under the technology's own name and icon, with its
// resource, bonus, perLevel and effect; a new one has its own.
/**
 * @param {Content} content
 * @returns {Technology[]}
 */
export function laboratoryTechnologies(content) {
  const buildings = new Map(seatBuildings(content).map((building) => [building.id, building]));
  return rules(content).technologies.map((technology) => /** @type {Technology} */ ({ ...buildings.get(technology.id), ...technology }));
}

// The technology of an id, or null.
/**
 * @param {string} id
 * @param {Content} content
 * @returns {Technology | null}
 */
export const laboratoryTechnology = (id, content) => laboratoryTechnologies(content).find((technology) => technology.id === id) ?? null;

// What level `level` of a technology costs (1354): the Siedziba's up to
// the level before boostFrom; from there the cost of that level times
// costGrowth for each level above it, the gold to the hundred and the
// resource to the ten, as the costs are written (the 20th about a million
// gold, the 30th about twenty millions).
/**
 * @param {number} level
 * @param {Content} content
 * @returns {LabAmounts}
 */
export function laboratoryLevelCost(level, content) {
  const { boostFrom, costGrowth } = rules(content);
  if (level < boostFrom) return seatLevelCost(level, content);
  const base = seatLevelCost(boostFrom - 1, content);
  const times = costGrowth ** (level - boostFrom + 1);
  return { gold: Math.round((base.gold * times) / 100) * 100, resource: Math.round((base.resource * times) / 10) * 10 };
}

// What levels 1 to `level` cost together.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {LabAmounts}
 */
export function laboratoryCostTo(level, content) {
  const total = { gold: 0, resource: 0 };
  for (let at = 1; at <= level; at += 1) {
    const cost = laboratoryLevelCost(at, content);
    total.gold += cost.gold;
    total.resource += cost.resource;
  }
  return total;
}

// A technology's top level: its own (the Werbunek's) or the
// Laboratorium's maxLevel.
/**
 * @param {Partial<Technology> | null | undefined} technology
 * @param {Content} content
 */
export const technologyMaxLevel = (technology, content) => technology?.maxLevel ?? rules(content).maxLevel;

// What level `level` of a technology costs: the Laboratorium's level of the
// same number, or, for one whose levels cost as the Laboratorium's from
// costFrom on, that many levels further (the Werbunek's 1st as the 11th).
/**
 * @param {Partial<Technology> | null | undefined} technology
 * @param {number} level
 * @param {Content} content
 * @returns {LabAmounts}
 */
export const technologyLevelCost = (technology, level, content) => laboratoryLevelCost(level + (technology?.costFrom ?? 1) - 1, content);

// What levels 1 to `level` of a technology cost together.
/**
 * @param {Partial<Technology> | null | undefined} technology
 * @param {number} level
 * @param {Content} content
 * @returns {LabAmounts}
 */
export function technologyCostTo(technology, level, content) {
  const total = { gold: 0, resource: 0 };
  for (let at = 1; at <= level; at += 1) {
    const cost = technologyLevelCost(technology, at, content);
    total.gold += cost.gold;
    total.resource += cost.resource;
  }
  return total;
}

// A technology as the donations to it make it (`donated`: all the gold and
// the resource ever donated, { gold, resource }, or nothing), as a
// building of the Siedziba (seatProgress): its level, the highest whose
// cost and every cost below it are covered; the next level with its cost,
// what is collected for it and the surplus beyond, which goes on to the
// levels after it; and the room left below its top level. Without the
// technology, at the Laboratorium's costs and to its maxLevel.
/**
 * @param {Partial<LabAmounts> | null | undefined} donated
 * @param {Content} content
 * @param {Partial<Technology> | null} [technology]
 */
export function laboratoryProgress(donated, content, technology = null) {
  const maxLevel = technologyMaxLevel(technology, content);
  const gold = donated?.gold ?? 0;
  const resource = donated?.resource ?? 0;
  let level = 0;
  const spent = { gold: 0, resource: 0 };
  while (level < maxLevel) {
    const cost = technologyLevelCost(technology, level + 1, content);
    if (gold - spent.gold < cost.gold || resource - spent.resource < cost.resource) break;
    spent.gold += cost.gold;
    spent.resource += cost.resource;
    level += 1;
  }
  const top = technologyCostTo(technology, maxLevel, content);
  const room = { gold: Math.max(0, top.gold - gold), resource: Math.max(0, top.resource - resource) };
  if (level >= maxLevel) return { level, maxLevel, next: null, room };
  const cost = technologyLevelCost(technology, level + 1, content);
  const over = { gold: gold - spent.gold, resource: resource - spent.resource };
  return {
    level,
    maxLevel,
    next: {
      level: level + 1,
      cost,
      collected: { gold: Math.min(cost.gold, over.gold), resource: Math.min(cost.resource, over.resource) },
      surplus: { gold: Math.max(0, over.gold - cost.gold), resource: Math.max(0, over.resource - cost.resource) },
    },
    room,
  };
}

// The level of each technology from the donations to them, by id; one
// nobody donated to stands at 0.
/**
 * @param {Record<string, Partial<LabAmounts>> | null | undefined} donated
 * @param {Content} content
 * @returns {Record<string, number>}
 */
export const laboratoryLevels = (donated, content) =>
  Object.fromEntries(laboratoryTechnologies(content).map((technology) => [technology.id, laboratoryProgress(donated?.[technology.id], content, technology).level]));

// A technology's bonus at a level, as a share (1354): perLevel a level up
// to the level before boostFrom, then bonusShare of it a level.
/**
 * @param {Pick<Technology, 'perLevel'>} technology
 * @param {number} level
 * @param {Content} content
 */
export function laboratoryBonusAt(technology, level, content) {
  const { boostFrom, bonusShare } = rules(content);
  const full = Math.min(level, boostFrom - 1);
  const more = Math.max(0, level - (boostFrom - 1));
  return rounded(technology.perLevel * full + technology.perLevel * bonusShare * more);
}

// The Tropienie's second bonus at a level (1354, the author: „Dodatkowo
// daje szanse na rzadkie materiały - dwa bonusy”): scoutsMaterials.perLevel
// for each level from boostFrom on, nothing below it.
/**
 * @param {number} level
 * @param {Content} content
 */
export function laboratoryMaterialsAt(level, content) {
  const { boostFrom, scoutsMaterials } = rules(content);
  return rounded(scoutsMaterials.perLevel * Math.max(0, level - boostFrom + 1));
}

// What the Laboratorium gives every member at the technologies' levels
// (`levels`, by id; none: all at 0): each bonus the share of the
// technologies that give it, the rarer materials the Tropienie's second,
// and the Werbunek's members (`members`: how many more the guild may have).
/**
 * @param {Record<string, number> | null | undefined} levels
 * @param {Content} content
 * @returns {LabBonuses}
 */
export function laboratoryBonuses(levels, content) {
  /** @type {LabBonuses} */
  const bonuses = { xp: 0, gold: 0, anvil: 0, rarity: 0, materials: 0, work: 0, camp: 0, classXp: 0, members: 0 };
  for (const technology of laboratoryTechnologies(content)) {
    const level = levels?.[technology.id] ?? 0;
    const kind = technology.bonus === 'class-xp' ? 'classXp' : technology.bonus;
    bonuses[kind] = rounded(bonuses[kind] + laboratoryBonusAt(technology, level, content));
    if (technology.bonus === 'rarity') bonuses.materials = rounded(bonuses.materials + laboratoryMaterialsAt(level, content));
  }
  return bonuses;
}

// How many members a guild may have at its technologies' levels: the
// guilds' size (30) and one more for each level of the Werbunek (to 40).
/**
 * @param {Record<string, number> | null | undefined} levels
 * @param {Content} content
 */
export const laboratoryMemberCap = (levels, content) => content.guilds.size + laboratoryBonuses(levels, content).members;

// The Laboratorium's bonuses an exploration takes along as it sets out
// (hunts.js, simulateHunt's `seat`, as the Siedziba's seatHuntBonus): the
// XP, the gold, the rarer items and materials and the class XP, only those
// above nothing, marked as the Laboratorium's (`lab`) for the report's
// words; null with none.
/**
 * @param {Record<string, number> | null | undefined} levels
 * @param {Content} content
 * @returns {Record<string, any> | null}
 */
export function laboratoryHuntBonus(levels, content) {
  const { xp, gold, rarity, materials, classXp } = laboratoryBonuses(levels, content);
  const kept = Object.fromEntries(Object.entries({ xp, gold, rarity, materials, classXp }).filter(([, share]) => share > 0));
  return Object.keys(kept).length > 0 ? { ...kept, lab: true } : null;
}

// "20" from 0.2, "0,5" from 0.005: a share as the card writes it, in the
// language of the `content` given.
/**
 * @param {number} share
 * @param {Content} content
 */
const percent = (share, content) => decimalText(Math.round(share * 1000) / 10, content);

// What a technology gives every member at a level, in the words of its
// card: "+12% XP z wypraw", the Tropienie with its second bonus from
// boostFrom on ("…, +2% szans na rzadsze materiały ze stworów"), the
// Werbunek the guild's room ("do 33 członków w gildii"); null at level 0.
/**
 * @param {Technology} technology
 * @param {number} level
 * @param {Content} content
 */
export function laboratoryEffect(technology, level, content) {
  if (level <= 0) return null;
  const bonus = laboratoryBonusAt(technology, level, content);
  if (technology.bonus === 'members') return technology.effect.replace('{value}', String(content.guilds.size + bonus));
  const first = technology.effect.replace('{value}', percent(bonus, content));
  const materials = technology.bonus === 'rarity' ? laboratoryMaterialsAt(level, content) : 0;
  if (materials <= 0) return first;
  return `${first}, ${rules(content).scoutsMaterials.effect.replace('{value}', percent(materials, content))}`;
}

// The bonuses of `shares` that changed the exploration's result, in words, one after another:
// the XP, the gold and the class XP where it brought some, the rarer items where it found any,
// the rarer materials where the creatures left some; null where none did.
/**
 * @param {Record<string, any>} shares
 * @param {Record<string, any>} hunt
 * @param {Content} content
 * @returns {string | null}
 */
function sharesTold(shares, hunt, content) {
  const texts = { ...content.guilds.seat.texts, ...rules(content).texts };
  const bonuses = [
    shares.xp > 0 && hunt.xp > 0 && texts.reportXp.replace('{value}', percent(shares.xp, content)),
    shares.gold > 0 && hunt.gold > 0 && texts.reportGold.replace('{value}', percent(shares.gold, content)),
    shares.rarity > 0 && (hunt.items ?? []).length > 0 && texts.reportRarity.replace('{value}', percent(shares.rarity, content)),
    shares.materials > 0 && Object.keys(hunt.materials ?? {}).length > 0 && texts.reportMaterials.replace('{value}', percent(shares.materials, content)),
    shares.classXp > 0 && hunt.xp > 0 && texts.reportClassXp.replace('{value}', percent(shares.classXp, content)),
  ].filter((part) => typeof part === 'string');
  if (bonuses.length === 0) return null;
  return bonuses.length === 1 ? bonuses[0] : texts.both.replace('{first}', bonuses.slice(0, -1).join(', ')).replace('{second}', String(bonuses.at(-1)));
}

// What of `hunt.seat` is the Laboratorium's: its shares without the Opiekun's among them
// (`keeper`, src/server/guild-keeper.js).
/**
 * @param {Record<string, any>} seat
 * @returns {Record<string, any>}
 */
const withoutKeeper = ({ keeper = {}, lab, ...shares }) => ({
  ...Object.fromEntries(Object.entries(shares).map(([kind, share]) => [kind, Math.round((share - (keeper[kind] ?? 0)) * 10000) / 10000])),
  ...(lab && { lab }),
});

// The report's line of the guild's bonuses an exploration set out with
// (`hunt.seat`): the Laboratorium's in its own words ("Technologie Twojej
// gildii: +3% XP, +2% złota i +2% XP klasy z wyprawy."), those that changed
// its result (sharesTold); a Siedziba's of before, or one set out with while the
// Laboratorium was off, in the Siedziba's words (seatLine); null where none
// did. A faint loses it all, so it has none.
/**
 * @param {Record<string, any>} hunt
 * @param {Content} content
 * @returns {string | null}
 */
export function laboratoryLine(hunt, content) {
  const seat = hunt.seat && withoutKeeper(hunt.seat);
  if (!seat?.lab) return seatLine({ ...hunt, seat }, content);
  const listed = sharesTold(seat, hunt, content);
  return listed && rules(content).texts.report.replace('{bonuses}', listed);
}

// And the line of its Opiekun's, with the gifts of those it has raised ("Opiekun Grodu: +4%
// XP i +4% złota z wyprawy."), so that none of it passes for the technologies'.
/**
 * @param {Record<string, any>} hunt
 * @param {Content} content
 * @returns {string | null}
 */
export function keeperLine(hunt, content) {
  const listed = hunt.seat?.keeper && content.keeper ? sharesTold(hunt.seat.keeper, hunt, content) : null;
  return listed && content.keeper.texts.report.replace('{bonuses}', listed);
}

// The Kowadło's discount with the guild's (the Kuźnia Gildii's or the
// Kowalstwo's share, `guild`) taken off the price another discount leaves
// (withSeatDiscount), and never more than the share of an upgrade's price
// that an upgraded item gives back when sold (balance.upgrades.sellRefund):
// an upgrade always costs at least what it gives back, so upgrading never
// pays (the Siedziba's rule, 616 A, which the Kowalstwo's levels above the
// 27th would break with the Bractwo Kowali's 20%).
/**
 * @param {number} discount
 * @param {number} guild
 * @param {Content} content
 */
export const guildAnvilDiscount = (discount, guild, content) => Math.min(withSeatDiscount(discount, guild), rounded(1 - content.balance.upgrades.sellRefund));

// The wait of a work of `minutes` in a profession with the Mechanika's
// share faster (`haste`), in ms: the work, its rewards and its report stay
// those of the minutes chosen, only its end comes sooner (as the Stajnia's
// mount shortens an exploration's wait).
/**
 * @param {number} minutes
 * @param {number} [haste]
 */
export const workSpan = (minutes, haste = 0) => Math.round(minutes * 60000 * (1 - Math.max(0, Math.min(0.9, haste))));

// How much of a work of `minutes` is done at `now`, in ms of its own
// minutes (`activity`: its row, started_at and ends_at): the share of its
// wait gone by, of a work sped up by the Mechanika or helped by the guild
// (guild-help.js, which moves its start and end alike) as of any other.
/**
 * @param {{ minutes: number, started_at: number, ends_at: number }} activity
 * @param {number} now
 */
export function workElapsed(activity, now) {
  const span = activity.ends_at - activity.started_at;
  const real = now - activity.started_at;
  return span > 0 ? Math.round((real * activity.minutes * 60000) / span) : real;
}
