// The Gildia as a board (1348 A; GUILD_BOARD, features.js): the answers of
// its new parts for the mock-ups, which the author rates before anything of
// them is built (1352 B): the Laboratorium Gildii (1349 A, 1354) and the
// Skrzynia Sławy (1385 A); the Oblężenie Grodu (1376–1414) is built, in
// guild-siege.js. Each answer has the shape the page will get
// from the part once it is built, with its words from data/guilds.json
// (laboratory, fameChest) in the request's language; the guild, its
// members, the character and what it holds are real, the numbers of the
// parts themselves are made up (the MOCK_
// tables below). Nothing is saved: a donation answers with the words that
// this is a mock-up. Off (GUILD_BOARD), every route answers "not found".

import { seatBuildings, seatLevelCost } from '../engine/index.js';
import { decimalText } from '../engine/text.js';
import { walletOf } from './characters.js';
import { content } from './content.js';
import { guildBoardOn } from './features.js';
import { guildPlayer, requireMember } from './guild-trials.js';
import { ApiError, json } from './http.js';
import { numberText } from './i18n.js';

const guilds = () => content().guilds;
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));
const number = (value) => numberText(value);
const minLevel = () => content().community.trade.minLevel;

function requireBoard() {
  if (!guildBoardOn()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
}

// --- The Laboratorium Gildii ------------------------------------------------

// Each technology's level, the share of the next level's gold and resource
// collected, and the leaders' mark, for the mock-up: the four that take
// over the Siedziba's buildings above their old top (10) and the three new
// ones lower.
const MOCK_LABORATORY = {
  'guild-banner': { level: 14, collected: [0.62, 0.48] },
  'guild-treasury': { level: 12, collected: [0.3, 0.55] },
  'guild-forge': { level: 10, collected: [0.84, 0.9] },
  'scouts-house': { level: 12, collected: [0.45, 0.2], preferred: true },
  workshop: { level: 6, collected: [0.7, 0.35] },
  granary: { level: 3, collected: [0.15, 0.6] },
  'training-hall': { level: 0, collected: [0.25, 0.1] },
};

const laboratory = () => guilds().laboratory;
// Gold to the hundred and the resource to the ten, as the costs are written.
const roundCost = ({ gold, resource }) => ({ gold: Math.round(gold / 100) * 100, resource: Math.round(resource / 10) * 10 });

// What level `level` of a technology costs (1354): as the Siedziba's up to
// the level before boostFrom, then each level costGrowth times the one
// before.
export function laboratoryLevelCost(level) {
  const { boostFrom, costGrowth } = laboratory();
  if (level < boostFrom) return seatLevelCost(level, content());
  const base = seatLevelCost(boostFrom - 1, content());
  const times = costGrowth ** (level - boostFrom + 1);
  return roundCost({ gold: base.gold * times, resource: base.resource * times });
}

// A technology's bonus at a level, as a share (1354): perLevel a level up
// to the level before boostFrom, then bonusShare of it a level.
export function laboratoryBonusAt(technology, level) {
  const { boostFrom, bonusShare } = laboratory();
  const full = Math.min(level, boostFrom - 1);
  const half = Math.max(0, level - (boostFrom - 1));
  return Math.round((technology.perLevel * full + technology.perLevel * bonusShare * half) * 10000) / 10000;
}

// What a technology gives every member at a level, in words; the
// Tropienie's second bonus, rarer materials, from boostFrom on (1354).
function laboratoryEffect(technology, level) {
  if (level <= 0) return null;
  const percent = (share) => decimalText(Math.round(share * 1000) / 10, content());
  const { boostFrom, scoutsMaterials } = laboratory();
  const first = technology.effect.replace('{value}', percent(laboratoryBonusAt(technology, level)));
  if (technology.bonus !== 'rarity' || level < boostFrom) return first;
  const second = scoutsMaterials.effect.replace('{value}', percent(scoutsMaterials.perLevel * (level - boostFrom + 1)));
  return `${first}, ${second}`;
}

// The Laboratorium's words: the Siedziba's, with its own in their place
// and the rules' numbers filled in.
function laboratoryTexts() {
  const { maxLevel, boostFrom, costGrowth, texts } = laboratory();
  const { errors: _, ...seat } = guilds().seat.texts;
  const first = laboratoryLevelCost(1);
  const last = laboratoryLevelCost(maxLevel);
  const vars = {
    max: maxLevel,
    boost: boostFrom,
    growth: Math.round((costGrowth - 1) * 100),
    firstGold: number(first.gold),
    firstResource: number(first.resource),
    lastGold: number(last.gold),
    lastResource: number(last.resource),
    level: minLevel(),
  };
  return { ...seat, ...texts, how: texts.how.map((line) => filled(line, vars)), donateLevel: filled(texts.donateLevel, vars) };
}

// The technologies, in their order (1387.2): one with a Siedziba
// building's id takes over its levels and its rules (its resource, its
// bonus and its words) under its own name and icon; a new one has its own.
function laboratoryTechnologies() {
  const buildings = new Map(seatBuildings(content()).map((building) => [building.id, building]));
  return laboratory().technologies.map((technology) => ({ ...buildings.get(technology.id), ...technology }));
}

// GET /api/guild/laboratory: the Laboratorium in the Siedziba's shape
// (src/server/guild-seat.js, seatView), each technology with its icon
// (`art`, src/client/art/laboratory), its level to maxLevel, what it gives
// now and at its next level, that level's cost with what is collected for
// it, the room left and what the character holds; outside a guild, only
// the words.
export async function getGuildLaboratory(context) {
  requireBoard();
  const { player, guild } = await guildPlayer(context, guilds().seat.texts.errors);
  const texts = laboratoryTexts();
  if (!guild) return json({ guild: null, texts });
  const { maxLevel } = laboratory();
  const wallet = walletOf(player.row);
  const buildings = laboratoryTechnologies().map((technology) => {
    const mock = MOCK_LABORATORY[technology.id] ?? { level: 0, collected: [0, 0] };
    const resource = content().resourcesById[technology.resource];
    const top = mock.level >= maxLevel;
    const cost = top ? null : laboratoryLevelCost(mock.level + 1);
    let room = { gold: 0, resource: 0 };
    for (let level = mock.level + 1; level <= maxLevel; level += 1) {
      const step = laboratoryLevelCost(level);
      room = { gold: room.gold + step.gold, resource: room.resource + step.resource };
    }
    const collected = cost && { gold: Math.round(cost.gold * mock.collected[0]), resource: Math.round(cost.resource * mock.collected[1]) };
    return {
      id: technology.id,
      name: technology.name,
      accusative: technology.accusative,
      art: technology.art,
      resource: { id: resource.id, name: resource.name, genitive: resource.genitive },
      level: mock.level,
      maxLevel,
      effect: laboratoryEffect(technology, mock.level),
      nextEffect: top ? null : laboratoryEffect(technology, mock.level + 1),
      next: cost && { level: mock.level + 1, cost, collected, surplus: { gold: 0, resource: 0 } },
      room: collected ? { gold: room.gold - collected.gold, resource: room.resource - collected.resource } : room,
      preferred: Boolean(mock.preferred),
      have: { gold: wallet.gold, resource: wallet[technology.resource] ?? 0 },
    };
  });
  const effects = buildings.map((building) => building.effect).filter(Boolean);
  return json({
    guild: { name: guild.name, tag: guild.tag },
    canMark: guild.role !== 'member',
    locked: player.row.level < minLevel(),
    buildings,
    bonusesText: effects.length > 0 ? filled(texts.bonuses, { bonuses: effects.join(', ') }) : texts.noBonuses,
    rules: { maxLevel, quick: guilds().seat.quick },
    texts,
  });
}

// POST /api/guild/laboratory/donate and /prefer: nothing yet, the mock-up's
// words.
export async function mockLaboratoryAction(context) {
  requireBoard();
  await requireMember(context, guilds().seat.texts.errors);
  throw new ApiError(409, 'mock_up', laboratory().texts.mock);
}

// --- The Skrzynia Sławy ------------------------------------------------------

// The guild's Sława of this week, for the mock-up: past the third tier,
// 360 short of the fourth.
const MOCK_FAME = 640;
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];

// GET /api/guild/fame-chest: the guild's Sława of this week, the tiers of
// the Skrzynia Sławy with what each holds, the tier reached and what the
// next one lacks, and the words.
export async function getGuildFameChest(context) {
  requireBoard();
  const { player, guild } = await guildPlayer(context, guilds().seat.texts.errors);
  const { tiers, lowLevel, parts, texts } = guilds().fameChest;
  const fame = guild ? MOCK_FAME : 0;
  const reached = tiers.filter((tier) => fame >= tier.fame).at(-1) ?? null;
  const next = tiers.find((tier) => fame < tier.fame) ?? null;
  return json({
    guild: guild && { name: guild.name, tag: guild.tag },
    fame,
    tiers: tiers.map((tier) => ({ id: tier.id, roman: ROMAN[Number(tier.id) - 1] ?? tier.id, fame: tier.fame, points: tier.points, contents: tier.contents })),
    reached: reached?.id ?? null,
    next: next && { id: next.id, roman: ROMAN[Number(next.id) - 1] ?? next.id, missing: next.fame - fame },
    low: player.row.level < lowLevel.below,
    parts,
    texts: { ...texts, low: filled(texts.low, { level: lowLevel.below }) },
  });
}
