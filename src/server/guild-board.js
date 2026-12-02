// The Gildia as a board (1348 A; GUILD_BOARD, features.js): the answers of
// its new parts for the mock-ups, which the author rates before anything of
// them is built (1352 B): the Laboratorium Gildii (1349 A, 1354), the
// Oblężenie Grodu (1376–1382) with its players' fights (1388 A and C) and
// the Skrzynia Sławy (1385 A). Each answer has the shape the page will get
// from the part once it is built, with its words from data/guilds.json
// (laboratory, siege, fameChest) in the request's language; the guild, its
// members, the character and what it holds are real, the numbers of the
// parts themselves and the rival guilds' members are made up (the MOCK_
// tables below). Nothing is saved: a donation answers with the words that
// this is a mock-up, and an order or the champions come back in the answer
// without staying. Off (GUILD_BOARD), every route answers "not found".

import { arenaDuel, autoDistribute, createRng, generateItem, seatBuildings, seatLevelCost } from '../engine/index.js';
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

// The rival guilds' members who fought the guild's, made up for the
// mock-up with names of the old Slavic kind, no player's: [name, class,
// level]. Wilcza Wataha defends its fort from the guild's attack, Krucza
// Straż attacks the guild's fort.
const MOCK_RIVAL_MEMBERS = {
  attack: [
    ['Bożydar', 'warrior', 149],
    ['Czcibor', 'cleric', 144],
    ['Dobiesław', 'mage', 141],
    ['Lubomira', 'archer', 137],
    ['Wiesława', 'shadow', 133],
  ],
  defend: [
    ['Gniewosz', 'warrior', 152],
    ['Mirosława', 'mage', 147],
    ['Sobiesław', 'archer', 143],
    ['Radomiła', 'cleric', 139],
    ['Przybysław', 'shadow', 136],
    ['Witomir', 'warrior', 131],
  ],
};

// Each side's turn, ring, sections (state, durability in percent), the
// last turn's results, the scouting of this turn, the machines' progress
// ({ resource: share collected }) and the orders the guild's members gave
// this turn, by their place on the guild's list (the character's own
// first): attacking on the fifth turn, the walls cracking and the North
// Tower taken; defending on the eleventh, the walls fallen and the Lower
// Courtyard holding on. `last`: the orders of the turn before, the
// character's own, the other members' by their place on the list (as
// `orders`) and the rival's by its members' (MOCK_RIVAL_MEMBERS), and the
// clashes of each section won by the guild's member or not, the strongest
// pair first (1388 A).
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
    last: {
      own: ['gate', 'storm'],
      orders: [['east-wall', 'sap'], ['gate', 'storm'], ['gate', 'volley'], ['east-wall', 'sap'], ['gate', 'storm'], null, ['east-wall', 'volley'], ['west-wall', 'feint'], ['gate', 'scout'], ['gate', 'storm'], ['east-wall', 'storm']],
      rival: [['gate', 'man'], ['gate', 'pitch'], ['east-wall', 'man'], ['gate', 'repair'], ['east-wall', 'repair']],
      won: { gate: [true, false, true], 'east-wall': [true, true] },
    },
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
    last: {
      own: ['lower-yard', 'man'],
      orders: [['upper-yard', 'repair'], ['upper-yard', 'man'], ['lower-yard', 'pitch'], null, ['lower-yard', 'man'], ['upper-yard', 'scout'], null, null, ['upper-yard', 'repair'], ['lower-yard', 'repair'], null],
      rival: [['lower-yard', 'storm'], ['lower-yard', 'volley'], ['lower-yard', 'sap'], ['lower-yard', 'storm'], ['lower-yard', 'storm'], ['upper-yard', 'sap']],
      won: { 'lower-yard': [false, true, false, true, true], 'upper-yard': [true] },
    },
  },
};

// The mock-up's third state (1388 C), on the page's ?siege=hall: the
// attack on its fourteenth turn, the walls and the courtyard taken, the
// Sala Narad decided by the champions' duels. `champions`: those the
// leader put up this turn, by their place on the guild's list; `last`: the
// duels of the turn before, the guild's champions drawn by the server
// (nobody put any up) and the rival's by their place on its list (who won
// each, hallView).
const MOCK_HALL = {
  turn: 14,
  ring: 3,
  sections: {
    gate: ['broken', 0],
    'west-wall': ['broken', 0],
    'east-wall': ['broken', 0],
    'north-tower': ['broken', 0],
    'lower-yard': ['broken', 0],
    'upper-yard': ['broken', 0],
    hall: ['whole', 100],
  },
  champions: [6, 0, 11, 10, 5],
  last: { turn: 13, rival: [0, 1, 2, 3, 4] },
};

// The two made-up characters of the fight every clash and duel of the
// mock-up plays back (mockReplay).
const MOCK_DUELISTS = [
  { name: 'Sędziwoj', classId: 'mage', level: 146, appearance: 'male' },
  { name: 'Bożydar', classId: 'warrior', level: 149, appearance: 'male' },
];

// The mock-up's state the request asks for: 'hall' on ?siege=hall, the
// page's own (guild-siege.js) from its address, else the usual one.
const mockStage = (context) => (new URL(context.request.url).searchParams.get('siege') === 'hall' ? 'hall' : null);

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

// What a member's order of `way` on `section` weighs, for the mock-up: its
// level's (strengthOf) with the side's built machines there that
// strengthen it (`ready`, their ids), as the page counts the character's.
function orderStrength(side, level, section, way, ready) {
  const bonus = siege()
    .machines[side].filter((machine) => ready.has(machine.id) && machine.sections.includes(section) && (!machine.ways || machine.ways.includes(way)))
    .reduce((sum, machine) => sum + machine.bonus, 0);
  return Math.round(strengthOf(level) * (1 + bonus / 100));
}

// The guild's members, the character first, as the siege lists them.
async function siegeMembers(db, guildId, characterId) {
  const { results } = await db
    .prepare('SELECT c.id, c.name, c.class_id, c.level FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE m.guild_id = ? ORDER BY c.id = ? DESC, m.joined_at, c.id')
    .bind(guildId, characterId)
    .all();
  return results.map((row) => ({ id: row.id, name: row.name, classId: row.class_id, level: row.level, own: row.id === characterId }));
}

// A member's order in one of the mock-up's lists of orders: the
// character's own apart (`own`), the others' by their place on the list
// after it, round and round, so a guild of any size has its orders.
const orderAt = (member, index, own, list) => (member.own ? own : list[(index - 1 + list.length) % list.length]);

// A character as the siege's fights show it, and a member with its id, to
// be put up as a champion.
const person = ({ name, classId, level, own }) => ({ name, classId, level, ...(own && { own: true }) });
const memberView = (member) => ({ id: member.id, ...person(member) });

// The clashes on one section at a turn's end (1388 A): the orders of both
// sides there that fight (scouting and a ruse do not), each side's from
// the strongest (`strength`), the first attacker against the first
// defender, the second against the second and so on; whoever is left has
// no pair, does not fight and counts at full strength.
export function pairClashes(attack, defend) {
  const { ways } = siege();
  const fighting = (orders, side) => orders.filter((order) => ways[side].some((way) => way.id === order.way)).sort((a, b) => b.strength - a.strength);
  const attackers = fighting(attack, 'attack');
  const defenders = fighting(defend, 'defend');
  const count = Math.min(attackers.length, defenders.length);
  return {
    pairs: attackers.slice(0, count).map((attacker, index) => ({ attack: attacker, defend: defenders[index] })),
    alone: [...attackers.slice(count), ...defenders.slice(count)],
  };
}

// The clashes of the turn before (1388 A) on one side's page: each section
// where both guilds had fighting orders, with its pairs, the guild's
// member against the rival's, each won by the guild's member or not (the
// mock-up's `won`), and whoever had no pair; and the character's own
// clash: won or lost against whom, or without a pair; none without a
// fighting order.
function lastClashes(side, members, mock, ready) {
  const rival = side === 'attack' ? 'defend' : 'attack';
  const { last } = mock;
  const ours = members.flatMap((member, index) => {
    const order = orderAt(member, index, last.own, last.orders);
    return order ? [{ ...person(member), ours: true, section: order[0], way: order[1], strength: orderStrength(side, member.level, order[0], order[1], ready) }] : [];
  });
  const theirs = last.rival.map(([section, way], index) => {
    const [name, classId, level] = MOCK_RIVAL_MEMBERS[side][index];
    return { name, classId, level, ours: false, section, way, strength: strengthOf(level) };
  });
  const sections = siege().sections.flatMap(({ id }) => {
    const here = (orders) => orders.filter((order) => order.section === id);
    const { pairs, alone } = side === 'attack' ? pairClashes(here(ours), here(theirs)) : pairClashes(here(theirs), here(ours));
    if (pairs.length === 0) return [];
    const won = last.won[id] ?? [];
    return [
      {
        section: id,
        pairs: pairs.map((pair, index) => ({ ours: person(pair[side]), theirs: person(pair[rival]), won: Boolean(won[index]) })),
        alone: alone.map((one) => ({ ...person(one), ours: one.ours })),
      },
    ];
  });
  const mine = sections.flatMap((one) => one.pairs).find((pair) => pair.ours.own);
  const fought = last.own && siege().ways[side].some((way) => way.id === last.own[1]);
  return { turn: mock.turn - 1, sections, own: mine ? { result: mine.won ? 'won' : 'lost', rival: mine.theirs } : fought ? { result: 'alone' } : null };
}

// The champions the server puts up for a guild that put none up by the
// turn's end (1388 C, with the author's correction: „jeśli lider nie
// wybierze itp. to niech serwer losuje to automatycznie, by nie stanęło
// nagle”): `count` drawn by lot, in the order drawn, from the members who
// gave at least one order in this siege (`ordered`), or from all members
// when fewer than `count` did; all of them in a smaller guild. The same
// `seed` (the guild's and the turn's) draws the same.
export function drawChampions(members, ordered, count, seed) {
  const pool = [...(ordered.length >= count ? ordered : members)];
  const rng = createRng(seed);
  for (let index = pool.length - 1; index > 0; index -= 1) {
    const other = rng.int(0, index);
    [pool[index], pool[other]] = [pool[other], pool[index]];
  }
  return pool.slice(0, count);
}

// The Sala Narad decided by the champions' duels (1388 C), in the mock-up's
// third state: the guild's champions of this turn in their order (the ids
// the character just put up, `champions`, else the mock-up's), whether the
// character may put them up (the leader or a deputy) and the members to
// choose from; and the duels of the turn before: the guild's champions
// drawn by the server (drawChampions, from the members with an order in
// the mock-up's turns of the siege; nobody put any up), the rival's, each
// duel won by the guild's champion or not, the score and what it brought.
// The guild's champions won the duels where they stood best against the
// rival's, by level, and fewer than half of them (2:3 of five): the Sala
// Narad held, as the mock-up's turn at it says, and no drawn champion far
// below its rival beats it.
function hallView(side, members, guild, mock, champions = null) {
  const count = siege().champions;
  const byId = new Map(members.map((member) => [member.id, member]));
  // The mock-up's, those of a smaller guild filled up with the others.
  const places = [...new Set([...MOCK_HALL.champions.filter((index) => index < members.length), ...members.keys()])].slice(0, count);
  const chosen = champions ? champions.map((id) => byId.get(id)) : places.map((index) => members[index]);
  const ordered = members.filter((member, index) => orderAt(member, index, mock.own, mock.orders) || orderAt(member, index, mock.last.own, mock.last.orders));
  const drawn = drawChampions(members, ordered, count, `siege-hall:${guild.id}:${MOCK_HALL.last.turn}`);
  const rivals = drawn.map((_, index) => MOCK_RIVAL_MEMBERS[side][MOCK_HALL.last.rival[index]]);
  const edge = (index) => drawn[index].level - rivals[index][2];
  const best = drawn.map((_, index) => index).sort((a, b) => edge(b) - edge(a) || a - b);
  const wins = new Set(best.slice(0, Math.floor((drawn.length - 1) / 2)));
  const duels = drawn.map((member, index) => {
    const [name, classId, level] = rivals[index];
    return { ours: person(member), theirs: { name, classId, level }, won: wins.has(index) };
  });
  const ours = duels.filter((duel) => duel.won).length;
  const theirs = duels.length - ours;
  // The attackers take the Sala Narad with more duels won; the defenders
  // hold it otherwise.
  const won = side === 'attack' ? ours > theirs : ours >= theirs;
  return {
    count,
    champions: chosen.map(memberView),
    canSet: guild.role !== 'member',
    members: members.map(memberView),
    last: { turn: MOCK_HALL.last.turn, drawn: true, ours, theirs, duels, result: won ? 'won' : 'lost' },
  };
}

// One side's siege as the page shows it: `order`, an order the character
// just gave ({ section, way }), in place of the mock-up's; `stage`, the
// mock-up's third state ('hall': the attack at the Sala Narad, its
// champions those the character just put up, `champions`, if any).
function sideView(side, members, guild, now, { order = null, stage = null, champions = null } = {}) {
  const mock = MOCK_SIEGE[side];
  const rules = siege();
  const hall = side === 'attack' && stage === 'hall';
  const turn = hall ? MOCK_HALL : mock;
  // At the Sala Narad nobody gives orders any more (1388 C).
  const own = hall ? null : order ? [order.section, order.way] : mock.own;
  const orders = members.map((member, index) => {
    const given = hall ? null : orderAt(member, index, own, mock.orders);
    return { name: member.name, classId: member.classId, level: member.level, own: member.own, order: given ? { section: given[0], way: given[1] } : null };
  });
  const tally = {};
  for (const { order: given } of orders) {
    if (!given) continue;
    const ways = (tally[given.section] ??= {});
    ways[given.way] = (ways[given.way] ?? 0) + 1;
  }
  const sections = Object.fromEntries(
    rules.sections.map((section) => {
      const [state, durability] = turn.sections[section.id];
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
  const ready = new Set(machines.filter((machine) => machine.ready).map((machine) => machine.id));
  return {
    side,
    rival: MOCK_RIVALS[side],
    turn: { number: turn.turn, of: (24 / rules.turnHours) * rules.attackDays.length, endsAt: turnEnd(now) },
    ring: turn.ring,
    sections,
    strength: strengthOf(me?.level ?? 1),
    order: own ? { section: own[0], way: own[1] } : null,
    orders: { given: orders.filter((one) => one.order).length, of: orders.length, members: orders },
    // At the Sala Narad the turn before had only the champions' duels.
    results: hall ? null : { turn: mock.turn - 1, rows: mock.results.map(([section, attack, defence, outcome, change]) => ({ section, attack, defence, outcome, change })) },
    clashes: hall ? null : lastClashes(side, members, mock, ready),
    hall: hall ? hallView(side, members, guild, mock, champions) : null,
    scouting: hall ? [] : mock.scouting.map(([section, count, by, minutes]) => ({ section, count, by: members[by % members.length]?.name ?? '', at: now - minutes * 60000 })),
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

// The siege for the page: `order`, an order the character just gave
// ({ side, section, way }); `champions`, the champions it just put up.
async function siegeAnswer(context, { order = null, champions = null } = {}) {
  const { player, guild, db } = await guildPlayer(context, guilds().seat.texts.errors);
  if (!guild) return { guild: null, ...siegeRules() };
  const members = await siegeMembers(db, guild.id, player.row.id);
  const now = context.now;
  const stage = mockStage(context);
  const day = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Warsaw', weekday: 'short' }).format(new Date(now));
  return {
    guild: { name: guild.name, tag: guild.tag },
    // The side going on today; outside its days, the attack.
    side: siege().defendDays.includes(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(day) + 1) ? 'defend' : 'attack',
    sides: {
      attack: sideView('attack', members, guild, now, { order: order?.side === 'attack' ? order : null, stage, champions }),
      defend: sideView('defend', members, guild, now, { order: order?.side === 'defend' ? order : null, stage }),
    },
    ...siegeRules(),
  };
}

// GET /api/guild/siege: this week's attack and defence of the character's
// guild; with ?siege=hall, the mock-up's third state (MOCK_HALL).
export async function getGuildSiege(context) {
  requireBoard();
  return json(await siegeAnswer(context));
}

// POST /api/guild/siege/order { side, section, way }: the character's order
// for this turn, on a section of the ring now under attack, or scouting or
// a ruse on any; none at the Sala Narad, which the champions' duels decide
// (1388 C); answered with the siege as if given (the mock-up keeps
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
  if (side === 'attack' && mockStage(context) === 'hall') throw new ApiError(409, 'hall', rules.texts.hall.lead);
  const ring = rules.rings[MOCK_SIEGE[side].ring - 1];
  const fights = rules.ways[side].some((one) => one.id === way.id);
  if (fights && !ring.sections.includes(section.id)) throw new ApiError(409, 'closed', rules.texts.sheet.closed);
  const answer = await siegeAnswer(context, { order: { side, section: section.id, way: way.id } });
  return json({ ...answer, side, text: filled(rules.texts.sheet.sent, { order: filled(rules.texts.order.given, { way: way.name, section: section.name }) }) });
}

// POST /api/guild/siege/champions { champions: [id, …] }: the guild's
// champions for the Sala Narad's duels, in their order (1388 C), put up by
// the leader or a deputy while the duels decide it (in the mock-up, its
// third state, ?siege=hall): siege.champions of the guild's members, each
// once, or all of them in a smaller guild; answered with the siege as if
// saved (the mock-up keeps nothing).
export async function setSiegeChampions(context) {
  requireBoard();
  const { player, guild, db } = await requireMember(context, guilds().seat.texts.errors);
  const rules = siege();
  if (guild.role === 'member') throw new ApiError(403, 'not_leader', rules.texts.hall.who);
  if (mockStage(context) !== 'hall') throw new ApiError(409, 'closed', rules.rings.at(-1).locked);
  const body = await readJson(context.request);
  const members = new Set((await siegeMembers(db, guild.id, player.row.id)).map((member) => member.id));
  const champions = Array.isArray(body.champions) ? body.champions : [];
  const needed = Math.min(rules.champions, members.size);
  if (champions.length !== needed || new Set(champions).size !== needed || !champions.every((id) => members.has(id))) {
    throw new ApiError(400, 'invalid_champions', rules.texts.hall.sheet.hint);
  }
  return json(await siegeAnswer(context, { champions }));
}

// A made-up character of the mock-up's fight: its class's first form with
// its skills at level 20 and a common item a little below its level in
// each of its class's slots, as the engine's skill preview makes one
// (skill-demo.js); the class's own skills where the evolutions are off.
function mockFighter({ name, classId, level, appearance }, rules) {
  const cls = rules.classesById[classId];
  const path = rules.skills.find((skill) => skill.classId === classId);
  const evolution = rules.evolutions.find((one) => one.classId === classId && !one.from && one.path === path.id) ?? null;
  const skills = evolution ? evolution.skills : rules.skills.filter((skill) => skill.classId === classId && !skill.evolution).map((skill) => skill.id);
  const character = {
    classId,
    level,
    classLevel: 90,
    xp: 0,
    classXp: 0,
    points: {},
    position: cls.position,
    appearance,
    skin: rules.defaultSkin,
    skills: Object.fromEntries(skills.map((id) => [id, 20])),
    evolution: evolution?.id ?? null,
  };
  character.points = autoDistribute(character, rules);
  const gear = createRng(`siege-mock:${name}`);
  const equipped = [cls.weapons[0], cls.offhands[0], ...cls.armor].map((baseId) => generateItem({ baseId, level: level - 4 }, gear, rules));
  return { character, equipped, name };
}

// The fight every clash and duel of the mock-up plays back (1388): one duel
// of the Arena (arenaDuel, as src/server/pvp-arena.js fights one) of the
// two made-up MOCK_DUELISTS, made once for each language's content.
const mockReplays = new WeakMap();
function mockReplay() {
  const rules = content();
  if (!mockReplays.has(rules)) {
    const [attacker, defender] = MOCK_DUELISTS.map((one) => mockFighter(one, rules));
    mockReplays.set(rules, arenaDuel({ attacker, defender, seed: 'siege-mock' }, rules).fight);
  }
  return mockReplays.get(rules);
}

// GET /api/guild/siege/replay: a clash's or a duel's playback (1388), on
// the Arena's sand, as the Arena plays its fights back; in the mock-up the
// same fight for each (mockReplay).
export async function getSiegeReplay(context) {
  requireBoard();
  await requireMember(context, guilds().seat.texts.errors);
  const board = content().settlement.places.find((place) => place.id === 'arena')?.fightBoard ?? guilds().war.fightBoard;
  return json({ fight: mockReplay(), board });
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
