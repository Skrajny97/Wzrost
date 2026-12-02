// The Gildia as a board (1348 A; GUILD_BOARD, features.js): the answers of
// its new parts for the mock-ups, which the author rates before anything of
// them is built (1352 B): the Laboratorium Gildii (1349 A, 1354), the
// Oblężenie Grodu (1376–1382) and the Skrzynia Sławy (1385 A). Each answer
// has the shape the page will get from the part once it is built, with its
// words from data/guilds.json (laboratory, siege, fameChest) in the
// request's language; the guild, its members, the character and what it
// holds are real, the numbers of the parts themselves are made up (the
// MOCK_ tables below). Nothing is saved: a donation answers with the words
// that this is a mock-up, and an order comes back in the answer without
// staying. Off (GUILD_BOARD), every route answers "not found".

import { seatBuildings, seatLevelCost } from '../engine/index.js';
import { decimalText } from '../engine/text.js';
import { walletOf } from './characters.js';
import { content } from './content.js';
import { guildBoardOn } from './features.js';
import { guildPlayer, requireMember } from './guild-trials.js';
import { ApiError, json, readJson } from './http.js';
import { numberText } from './i18n.js';

const guilds = () => content().guilds;
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));
const number = (value) => numberText(value);
const minLevel = () => content().community.trade.minLevel;
const HOUR = 3600000;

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

// --- The Oblężenie Grodu -----------------------------------------------------

const siege = () => guilds().siege;

// The rival guilds of the week, made up for the mock-up.
const MOCK_RIVALS = { attack: { name: 'Wilcza Wataha', tag: 'WW' }, defend: { name: 'Krucza Straż', tag: 'KS' } };

// Each side's turn, ring, sections (state, durability in percent), the
// last turn's results, the scouting of this turn, the machines' progress
// ({ resource: share collected }) and the orders the guild's members gave
// this turn, by their place on the guild's list (the character's own
// first): attacking on the fifth turn, the walls cracking and the North
// Tower taken; defending on the eleventh, the walls fallen and the Lower
// Courtyard holding on.
const MOCK_SIEGE = {
  attack: {
    turn: 5,
    ring: 1,
    sections: {
      gate: ['damaged', 55],
      'west-wall': ['whole', 100],
      'east-wall': ['damaged', 80],
      'north-tower': ['broken', 0],
      'lower-yard': ['whole', 100],
      'upper-yard': ['whole', 100],
      hall: ['whole', 100],
    },
    results: [
      ['gate', 5840, 4120, 'damage', 30],
      ['west-wall', 1210, 2950, 'held', 0],
      ['east-wall', 2650, 2280, 'damage', 20],
      ['north-tower', 3100, 900, 'broken', 35],
    ],
    scouting: [
      ['east-wall', 6, 2, 50],
      ['gate', 9, 4, 20],
    ],
    machines: { ram: 1, catapult: 0.62, ladders: 0.3 },
    own: ['gate', 'storm'],
    orders: [['gate', 'storm'], ['gate', 'storm'], ['east-wall', 'scout'], ['gate', 'volley'], ['east-wall', 'sap'], null, ['gate', 'storm'], null, ['west-wall', 'feint'], null, ['east-wall', 'sap'], null, null, ['gate', 'storm'], null, null],
  },
  defend: {
    turn: 11,
    ring: 2,
    sections: {
      gate: ['broken', 0],
      'west-wall': ['broken', 0],
      'east-wall': ['broken', 0],
      'north-tower': ['broken', 0],
      'lower-yard': ['damaged', 40],
      'upper-yard': ['whole', 100],
      hall: ['whole', 100],
    },
    results: [
      ['lower-yard', 6200, 4400, 'damage', 35],
      ['upper-yard', 900, 2800, 'held', 0],
    ],
    scouting: [['lower-yard', 11, 3, 35]],
    machines: { palisade: 1, 'pitch-pots': 0.45, crossbows: 0.8 },
    own: null,
    orders: [['lower-yard', 'man'], ['lower-yard', 'repair'], ['lower-yard', 'scout'], ['upper-yard', 'man'], null, ['lower-yard', 'man'], null, ['upper-yard', 'feint'], null, null, ['lower-yard', 'man'], null, null, null, ['lower-yard', 'repair'], null],
  },
};

// The end of the turn now going: turns of turnHours start at midnight on
// the Polish clock.
const WARSAW = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
function turnEnd(now) {
  const [hour, minute, second] = WARSAW.format(new Date(now)).split(':').map(Number);
  const into = ((hour % siege().turnHours) * 60 + minute) * 60000 + second * 1000;
  return now - (now % 1000) + siege().turnHours * HOUR - into;
}

// What an order of the character weighs, for the mock-up: its level's.
const strengthOf = (level) => 40 + level * 8;

// The guild's members, the character first, as the siege lists them.
async function siegeMembers(db, guildId, characterId) {
  const { results } = await db
    .prepare('SELECT c.id, c.name, c.class_id, c.level FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE m.guild_id = ? ORDER BY c.id = ? DESC, m.joined_at, c.id')
    .bind(guildId, characterId)
    .all();
  return results.map((row) => ({ id: row.id, name: row.name, classId: row.class_id, level: row.level, own: row.id === characterId }));
}

// One side's siege as the page shows it; `given`, an order the character
// just gave ({ section, way }), in place of the mock-up's.
function sideView(side, members, now, given = null) {
  const mock = MOCK_SIEGE[side];
  const rules = siege();
  const own = given ? [given.section, given.way] : mock.own;
  const orders = members.map((member, index) => {
    const order = member.own ? own : mock.orders[(index - 1 + mock.orders.length) % mock.orders.length];
    return { name: member.name, classId: member.classId, level: member.level, own: member.own, order: order ? { section: order[0], way: order[1] } : null };
  });
  const tally = {};
  for (const { order } of orders) {
    if (!order) continue;
    const ways = (tally[order.section] ??= {});
    ways[order.way] = (ways[order.way] ?? 0) + 1;
  }
  const sections = Object.fromEntries(
    rules.sections.map((section) => {
      const [state, durability] = mock.sections[section.id];
      const ways = tally[section.id] ?? {};
      return [section.id, { state, durability, ours: Object.values(ways).reduce((sum, count) => sum + count, 0), ways }];
    }),
  );
  const me = members.find((member) => member.own);
  const machines = rules.machines[side].map((machine) => {
    const share = mock.machines[machine.id] ?? 0;
    return {
      id: machine.id,
      ready: share >= 1,
      progress: Object.fromEntries(Object.entries(machine.cost).map(([resource, need]) => [resource, [Math.round(need * Math.min(1, share)), need]])),
    };
  });
  return {
    side,
    rival: MOCK_RIVALS[side],
    turn: { number: mock.turn, of: (24 / rules.turnHours) * rules.attackDays.length, endsAt: turnEnd(now) },
    ring: mock.ring,
    sections,
    strength: strengthOf(me?.level ?? 1),
    order: own ? { section: own[0], way: own[1] } : null,
    orders: { given: orders.filter((one) => one.order).length, of: orders.length, members: orders },
    results: { turn: mock.turn - 1, rows: mock.results.map(([section, attack, defence, outcome, change]) => ({ section, attack, defence, outcome, change })) },
    scouting: mock.scouting.map(([section, count, by, minutes]) => ({ section, count, by: members[by % members.length]?.name ?? '', at: now - minutes * 60000 })),
    machines,
    rewards: rules.texts.rewards[side],
  };
}

// The siege's rules and words for the page: rings, sections, ways and
// machines with their words, the guild's resources' names.
function siegeRules() {
  const { rings, sections, ways, machines, turnHours, texts } = siege();
  const resources = Object.fromEntries(content().resources.map((resource) => [resource.id, { name: resource.name, genitive: resource.genitive }]));
  return {
    rings,
    sections,
    ways,
    machines,
    resources,
    texts: { ...texts, how: texts.how.map((line) => filled(line, { hours: turnHours })), week: filled(texts.week, { attack: rivalText(MOCK_RIVALS.attack), defend: rivalText(MOCK_RIVALS.defend) }) },
  };
}
const rivalText = (rival) => `${rival.name} [${rival.tag}]`;

async function siegeAnswer(context, given = null) {
  const { player, guild, db } = await guildPlayer(context, guilds().seat.texts.errors);
  if (!guild) return { guild: null, ...siegeRules() };
  const members = await siegeMembers(db, guild.id, player.row.id);
  const now = context.now;
  const day = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Warsaw', weekday: 'short' }).format(new Date(now));
  return {
    guild: { name: guild.name, tag: guild.tag },
    // The side going on today; outside its days, the attack.
    side: siege().defendDays.includes(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(day) + 1) ? 'defend' : 'attack',
    sides: {
      attack: sideView('attack', members, now, given?.side === 'attack' ? given : null),
      defend: sideView('defend', members, now, given?.side === 'defend' ? given : null),
    },
    ...siegeRules(),
  };
}

// GET /api/guild/siege: this week's attack and defence of the character's
// guild.
export async function getGuildSiege(context) {
  requireBoard();
  return json(await siegeAnswer(context));
}

// POST /api/guild/siege/order { side, section, way }: the character's order
// for this turn, on a section of the ring now under attack, or scouting or
// a ruse on any; answered with the siege as if given (the mock-up keeps
// nothing).
export async function giveSiegeOrder(context) {
  requireBoard();
  await requireMember(context, guilds().seat.texts.errors);
  const body = await readJson(context.request);
  const rules = siege();
  const side = body.side === 'defend' ? 'defend' : 'attack';
  const way = [...rules.ways[side], ...rules.ways.both].find((one) => one.id === body.way);
  const section = rules.sections.find((one) => one.id === body.section);
  if (!way || !section) throw new ApiError(400, 'invalid_order', rules.texts.sheet.pick);
  const ring = rules.rings[MOCK_SIEGE[side].ring - 1];
  const fights = rules.ways[side].some((one) => one.id === way.id);
  if (fights && !ring.sections.includes(section.id)) throw new ApiError(409, 'closed', rules.texts.sheet.closed);
  const answer = await siegeAnswer(context, { side, section: section.id, way: way.id });
  return json({ ...answer, side, text: filled(rules.texts.sheet.sent, { order: filled(rules.texts.order.given, { way: way.name, section: section.name }) }) });
}

// POST /api/guild/siege/donate: nothing yet, the mock-up's words.
export async function mockSiegeDonation(context) {
  requireBoard();
  await requireMember(context, guilds().seat.texts.errors);
  throw new ApiError(409, 'mock_up', siege().texts.machines.mock);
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
