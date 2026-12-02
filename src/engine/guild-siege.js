// @ts-check
// The Oblężenie Grodu (data/guilds.json `siege`; src/server/guild-siege.js
// keeps it and answers the page, src/client/guild-siege.js; DECISIONS.md,
// "Nowa Gildia: plac grodu i Oblężenia Grodów", 1376–1414): a guild
// attacking takes the fort of another turn by turn. The fort has rings
// (the walls with the Gate and the towers, the courtyard, the Sala Narad),
// each of sections; every member of either guild gives one order a turn,
// on a section of the ring under attack: a way of fighting, or scouting or
// a ruse instead (1380 A). At the turn's end, on each section where both
// guilds have fighting orders, their members fight in pairs as at the
// Arena, the strongest against the strongest (1388 A): the winner's order
// counts whole, the loser's at loserShare, one without a pair or after a
// draw whole. Then the attack and the defence are weighed on each section
// (sectionOutcome): where the attack prevails the section loses
// durability and at none it falls, where the defence does its menders
// patch it. Once every section of a ring has fallen, the next ring is
// attacked from the next turn; the last one, the Sala Narad, takes no
// orders: the champions' duels decide it at every turn's end (1388 C), the
// attackers taking it with more duels won. A siege ends when the Sala
// Narad is taken or after its last turn, and each ring brings its Sława and
// a chest for each who fought to the guild that took it or held it
// (1381 A, 1385 A). Every week each guild attacks one guild and defends
// against another, the pairs drawn by lot whatever the guilds' strength
// (1378). Pure: the time and the seeds are the server's.

import { arenaDuel } from './pvp-arena.js';
import { questPeriod, zoneTime } from './quests.js';
import { createRng } from './rng.js';

const HOUR = 3600000;

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {import('./pvp-arena.js').Fighter} Fighter A character as it is saved, for a fight. */
/** @typedef {'attack' | 'defend'} SiegeSide A side of a siege. */
/** @typedef {'attack' | 'defend' | 'draw'} FightResult Which side won a fight. */
/** @typedef {{ key: number, side: SiegeSide, section: string, way: string, strength: number }} SiegeOrder An order at its turn's end: whose (`key`, its character's id), its side, section and way, and its strength (orderStrength). */
/** @typedef {{ attack: number, defend: number, result: FightResult, seed: string, fight: Record<string, any> }} SiegeFight A fight of two characters by their keys, its seed and its playback (the attacker's character at the bottom). */
/** @typedef {{ section: string, attack: number, defence: number, outcome: 'broken' | 'damage' | 'repair' | 'held', change: number }} SectionRow What the turn did on a section: the attack's and the defence's strength there, what came of it and by how many points of durability. */

/**
 * @param {Content} content
 * @returns {Record<string, any>}
 */
export const siegeRules = (content) => content.guilds?.siege ?? null;

// A turn's length in milliseconds.
/**
 * @param {Content} content
 * @returns {number}
 */
export const siegeTurnMs = (content) => siegeRules(content).turnHours * HOUR;

// The ring the champions' duels decide, the last (1388 C), by its number
// from 1.
/**
 * @param {Content} content
 * @returns {number}
 */
export const hallRing = (content) => siegeRules(content).rings.length;

// The week of the sieges around `now`: its key (its Monday, as the weekly
// quests'), start and end, and its parts (siege.phases), each from the
// midnight of its first day to the one after its last on the quests' clock,
// with the turns that fit in it. The Polish clocks change on a Sunday,
// which is free, so a part's turns all last turnHours.
/** @typedef {{ index: number, startsAt: number, endsAt: number, turns: number }} SiegePhase */
/**
 * @param {number} now
 * @param {Content} content
 * @returns {{ key: string, startsAt: number, endsAt: number, phases: SiegePhase[] }}
 */
export function siegeWeek(now, content) {
  // quests.js is not checked yet: its period is typed here.
  const week = /** @type {{ key: string, startsAt: number, endsAt: number }} */ (questPeriod('weekly', now, content));
  const zone = content.quests.timeZone;
  const turn = siegeTurnMs(content);
  return {
    key: week.key,
    startsAt: week.startsAt,
    endsAt: week.endsAt,
    phases: siegeRules(content).phases.map((/** @type {number[]} */ days, /** @type {number} */ index) => {
      const startsAt = zoneTime(week.startsAt, zone, days[0] - 1, 0);
      const endsAt = zoneTime(week.startsAt, zone, /** @type {number} */ (days.at(-1)), 0);
      return { index, startsAt, endsAt, turns: Math.round((endsAt - startsAt) / turn) };
    }),
  };
}

// A siege's clock at `now` (its start and its number of turns as kept):
// the turns that have ended (`due`, those to resolve), the turn going on
// (`number`: 0 before the siege, turns + 1 after it) and when it ends (null
// outside the siege).
/**
 * @param {{ startsAt: number, turns: number }} siege
 * @param {number} now
 * @param {Content} content
 * @returns {{ due: number, number: number, endsAt: number | null }}
 */
export function siegeClock({ startsAt, turns }, now, content) {
  const turn = siegeTurnMs(content);
  const passed = Math.floor((now - startsAt) / turn);
  const due = Math.max(0, Math.min(turns, passed));
  const number = now < startsAt ? 0 : passed >= turns ? turns + 1 : passed + 1;
  return { due, number, endsAt: number >= 1 && number <= turns ? startsAt + number * turn : null };
}

// When turn `number` (from 1) of a siege ends.
/**
 * @param {{ startsAt: number }} siege
 * @param {number} number
 * @param {Content} content
 * @returns {number}
 */
export const siegeTurnEnd = ({ startsAt }, number, content) => startsAt + number * siegeTurnMs(content);

// The sieges of a week (1378, with the author's correction: „niekoniecznie
// o podobnej sile gildie, bo mało ich jest”): the guilds (`ids`) in an order
// the seed shuffles, each attacking the next one and the last the first, so
// each attacks once and defends once, against two other guilds where there
// are three or more (two guilds besiege each other). The sieges go into the
// parts of the week in turn (`phases` of them): with an even number of
// guilds each attacks in one part and defends in another, with an odd one
// the first guild of the order does both in the first part. None with
// fewer than two guilds.
/**
 * @param {number[]} ids
 * @param {string | number} seed
 * @param {number} phases
 * @returns {{ attacker: number, defender: number, phase: number }[]}
 */
export function siegePairs(ids, seed, phases) {
  if (ids.length < 2) return [];
  const rng = createRng(`guild-siege-pairs:${seed}`);
  const order = [...ids].sort((a, b) => a - b);
  for (let index = order.length - 1; index > 0; index--) {
    const other = rng.int(0, index);
    [order[index], order[other]] = [order[other], order[index]];
  }
  return order.map((attacker, index) => ({ attacker, defender: order[(index + 1) % order.length], phase: index % phases }));
}

// A section's state by its durability: whole, damaged or taken.
/**
 * @param {number} durability
 * @returns {'whole' | 'damaged' | 'broken'}
 */
export const sectionState = (durability) => (durability >= 100 ? 'whole' : durability <= 0 ? 'broken' : 'damaged');

// Whether `way` is one of `side`'s ways of fighting (scouting and a ruse
// are not).
/**
 * @param {SiegeSide} side
 * @param {string} way
 * @param {Content} content
 * @returns {boolean}
 */
export const fightingWay = (side, way, content) => siegeRules(content).ways[side].some((/** @type {{ id: string }} */ one) => one.id === way);

// What an order of a character of `level` weighs before its machines
// (1376: „Siła rozkazu rośnie z poziomem postaci”): strength.base +
// strength.perLevel × the level.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export function orderBase(level, content) {
  const { base, perLevel } = siegeRules(content).strength;
  return Math.round(base + perLevel * level);
}

// The percent `side`'s machines built (`ready`, their ids) add to an order
// of `way` on `section` (1379 A): each one standing on the section that
// strengthens every way of fighting, or that way.
/**
 * @param {SiegeSide} side
 * @param {string} section
 * @param {string} way
 * @param {Set<string>} ready
 * @param {Content} content
 * @returns {number}
 */
export function machineBonus(side, section, way, ready, content) {
  return siegeRules(content)
    .machines[side].filter((/** @type {Record<string, any>} */ machine) => ready.has(machine.id) && machine.sections.includes(section) && (!machine.ways || machine.ways.includes(way)))
    .reduce((/** @type {number} */ sum, /** @type {{ bonus: number }} */ machine) => sum + machine.bonus, 0);
}

// An order's strength: its character's (orderBase) with its machines'
// percent (machineBonus); scouting and a ruse weigh nothing.
/**
 * @param {number} level
 * @param {SiegeSide} side
 * @param {string} section
 * @param {string} way
 * @param {Set<string>} ready
 * @param {Content} content
 * @returns {number}
 */
export function orderStrength(level, side, section, way, ready, content) {
  if (!fightingWay(side, way, content)) return 0;
  return Math.round(orderBase(level, content) * (1 + machineBonus(side, section, way, ready, content) / 100));
}

// Whether a machine has all its cost: `collected` by resource.
/**
 * @param {{ cost: Record<string, number> }} machine
 * @param {Record<string, number>} collected
 * @returns {boolean}
 */
export const machineBuilt = (machine, collected) => Object.entries(machine.cost).every(([resource, need]) => (collected[resource] ?? 0) >= need);

// The clashes on one section at a turn's end (1388 A): the orders of both
// sides there that fight (scouting and a ruse do not), each side's from the
// strongest (ties by key), the first attacker against the first defender,
// the second against the second and so on; whoever is left has no pair.
/**
 * @template {{ key: number, way: string, strength: number }} T
 * @param {T[]} attack
 * @param {T[]} defend
 * @param {Content} content
 * @returns {{ pairs: { attack: T, defend: T }[], alone: T[] }}
 */
export function pairClashes(attack, defend, content) {
  /**
   * @param {T[]} orders
   * @param {SiegeSide} side
   */
  const fighting = (orders, side) => orders.filter((order) => fightingWay(side, order.way, content)).sort((a, b) => b.strength - a.strength || a.key - b.key);
  const attackers = fighting(attack, 'attack');
  const defenders = fighting(defend, 'defend');
  const count = Math.min(attackers.length, defenders.length);
  return {
    pairs: attackers.slice(0, count).map((attacker, index) => ({ attack: attacker, defend: defenders[index] })),
    alone: [...attackers.slice(count), ...defenders.slice(count)],
  };
}

// What the fighting orders on a section do at a turn's end (1376, 1391):
// each side's strength there, its orders' strengths (each as its clash
// left it) grown together.perOrder for each order beyond the first, at
// most together.max; each way of attack weighs edge × the share of the
// defence's strength in the defence it beats more, and as much less for
// the one that stops it. Where the attack prevails, the section loses 100
// × the surplus / (toughness × `garrison`, the defending guild's members'
// average order) points of durability, at least one, and falls at none;
// where the defence does, its menders' share of what it had to spare,
// times mendRate, patches it by the same measure, up to whole. `attack`
// and `defence`: the strengths weighed, rounded.
/**
 * @param {{ attack: { way: string, strength: number }[], defend: { way: string, strength: number }[], durability: number, garrison: number }} section
 * @param {Content} content
 * @returns {{ attack: number, defence: number, outcome: SectionRow['outcome'], change: number, durability: number }}
 */
export function sectionOutcome({ attack, defend, durability, garrison }, content) {
  const rules = siegeRules(content);
  const { together, edge, toughness, mendRate } = rules;
  /** @param {{ strength: number }[]} orders */
  const raw = (orders) => orders.reduce((sum, order) => sum + order.strength, 0);
  /** @param {{ strength: number }[]} orders */
  const grown = (orders) => raw(orders) * (1 + Math.min(together.max, together.perOrder * Math.max(0, orders.length - 1)));
  const defenceRaw = raw(defend);
  /** @param {string} way */
  const share = (way) => (defenceRaw > 0 ? raw(defend.filter((order) => order.way === way)) / defenceRaw : 0);
  const attackRaw = raw(attack);
  /** @type {Map<string, { beats: string, stoppedBy: string }>} */
  const ways = new Map(rules.ways.attack.map((/** @type {{ id: string, beats: string, stoppedBy: string }} */ way) => [way.id, way]));
  const weight =
    attackRaw > 0
      ? attack.reduce((sum, order) => {
          const way = ways.get(order.way);
          return sum + order.strength * (way ? 1 + edge * share(way.beats) - edge * share(way.stoppedBy) : 1);
        }, 0) / attackRaw
      : 1;
  const attackTotal = grown(attack) * weight;
  const defenceTotal = grown(defend);
  const scale = toughness * Math.max(1, garrison);
  const totals = { attack: Math.round(attackTotal), defence: Math.round(defenceTotal) };
  if (attack.length > 0 && attackTotal > defenceTotal) {
    const change = Math.min(durability, Math.max(1, Math.round((100 * (attackTotal - defenceTotal)) / scale)));
    const left = durability - change;
    return { ...totals, outcome: left <= 0 ? 'broken' : 'damage', change, durability: left };
  }
  const mender = rules.ways.defend.find((/** @type {{ mends?: boolean }} */ way) => way.mends);
  const spare = defenceTotal - attackTotal;
  const mended = mender ? Math.min(100 - durability, Math.round((100 * spare * share(mender.id) * mendRate) / scale)) : 0;
  return mended > 0 ? { ...totals, outcome: 'repair', change: mended, durability: durability + mended } : { ...totals, outcome: 'held', change: 0, durability };
}

// The end of a turn on the ring under attack (`ring`, not the last): on
// each of its sections still standing, where either side gave fighting
// orders, the clashes (pairClashes; each pair a duel of the Arena from the
// seed, arenaDuel, the attacker's character as the attacker), then what
// the orders did (sectionOutcome). `orders`: every order of the turn
// (scouting and a ruse among them), `fighters` their characters by key (an
// order without one fights no clash), `sections` the durabilities before
// it, `garrison` the defending guild's members' average order (orderBase).
// Gives the durabilities after it, the ring under attack from the next
// turn (the next one once all the sections of this one fell), each
// section's row and each section's clashes: its fights and who had no pair.
/** @typedef {{ section: string, fights: SiegeFight[], alone: { key: number, side: SiegeSide }[] }} SectionClashes */
/**
 * @param {{ ring: number, sections: Record<string, number>, orders: SiegeOrder[], fighters: Map<number, Fighter>, seed: string | number, garrison: number }} turn
 * @param {Content} content
 * @param {{ record?: boolean }} [options]
 * @returns {{ sections: Record<string, number>, ring: number, fell: boolean, rows: SectionRow[], clashes: SectionClashes[] }}
 */
export function siegeTurn({ ring, sections, orders, fighters, seed, garrison }, content, { record = true } = {}) {
  const rules = siegeRules(content);
  const open = /** @type {string[]} */ (rules.rings[ring - 1].sections);
  const { loserShare } = rules;
  /** @type {Record<string, number>} */
  const after = { ...sections };
  /** @type {SectionRow[]} */
  const rows = [];
  /** @type {SectionClashes[]} */
  const clashes = [];
  for (const id of open) {
    if ((sections[id] ?? 0) <= 0) continue;
    /** @param {SiegeSide} side */
    const here = (side) => orders.filter((order) => order.side === side && order.section === id && fightingWay(side, order.way, content));
    const attack = here('attack');
    const defend = here('defend');
    if (attack.length === 0 && defend.length === 0) continue;
    /** @param {SiegeOrder[]} list */
    const able = (list) => list.filter((order) => fighters.has(order.key));
    const { pairs, alone } = pairClashes(able(attack), able(defend), content);
    /** @type {Map<number, number>} */
    const shares = new Map();
    const fights = pairs.map((pair, index) => {
      const fightSeed = `${seed}:${id}:${index}`;
      const duel = arenaDuel({ attacker: /** @type {Fighter} */ (fighters.get(pair.attack.key)), defender: /** @type {Fighter} */ (fighters.get(pair.defend.key)), seed: fightSeed }, content, { record });
      /** @type {FightResult} */
      const result = duel.result === 'win' ? 'attack' : duel.result === 'loss' ? 'defend' : 'draw';
      if (result === 'attack') shares.set(pair.defend.key, loserShare);
      if (result === 'defend') shares.set(pair.attack.key, loserShare);
      return { attack: pair.attack.key, defend: pair.defend.key, result, seed: fightSeed, fight: duel.fight };
    });
    /** @param {SiegeOrder[]} list */
    const weighed = (list) => list.map((order) => ({ way: order.way, strength: order.strength * (shares.get(order.key) ?? 1) }));
    const outcome = sectionOutcome({ attack: weighed(attack), defend: weighed(defend), durability: sections[id], garrison }, content);
    after[id] = outcome.durability;
    rows.push({ section: id, attack: outcome.attack, defence: outcome.defence, outcome: outcome.outcome, change: outcome.change });
    if (fights.length > 0) clashes.push({ section: id, fights, alone: alone.map((order) => ({ key: order.key, side: order.side })) });
  }
  const fell = open.every((id) => (after[id] ?? 0) <= 0);
  return { sections: after, ring: fell ? ring + 1 : ring, fell, rows, clashes };
}

// The champions the server puts up for a guild that put none up by the
// turn's end (1388 C, with the author's correction: „jeśli lider nie
// wybierze itp. to niech serwer losuje to automatycznie, by nie stanęło
// nagle”): `count` drawn by lot, in the order drawn, from the members who
// gave at least one order in this siege (`ordered`), or from all members
// when fewer than `count` did; all of them in a smaller guild. The same
// `seed` (the guild's and the turn's) draws the same.
/**
 * @template T
 * @param {T[]} members
 * @param {T[]} ordered
 * @param {number} count
 * @param {string | number} seed
 * @returns {T[]}
 */
export function drawChampions(members, ordered, count, seed) {
  const pool = [...(ordered.length >= count ? ordered : members)];
  const rng = createRng(`guild-siege-champions:${seed}`);
  for (let index = pool.length - 1; index > 0; index -= 1) {
    const other = rng.int(0, index);
    [pool[index], pool[other]] = [pool[other], pool[index]];
  }
  return pool.slice(0, count);
}

// A guild's champions for a turn's duels (1388 C): those its leader or a
// deputy put up (`saved`, ids in their order) who are still its members,
// and in the places left, up to siege.champions or all its members in a
// smaller guild, those the server draws (drawChampions, from `members` and
// `ordered`, those who gave an order in the siege, without the ones put up)
// with `seed`. `drawn`: whether the server drew any.
/**
 * @param {{ saved: number[], members: number[], ordered: number[], seed: string | number }} guild
 * @param {Content} content
 * @returns {{ ids: number[], drawn: boolean }}
 */
export function championLineup({ saved, members, ordered, seed }, content) {
  const needed = Math.min(siegeRules(content).champions, members.length);
  const here = new Set(members);
  const kept = [...new Set(saved.filter((id) => here.has(id)))].slice(0, needed);
  if (kept.length >= needed) return { ids: kept, drawn: false };
  const taken = new Set(kept);
  const free = (/** @type {number[]} */ list) => list.filter((id) => !taken.has(id));
  return { ids: [...kept, ...drawChampions(free(members), free(ordered), needed - kept.length, seed)], drawn: true };
}

// The champions' duels for the Sala Narad (1388 C): the first of
// `attack`'s champions against the first of `defend`'s, the second against
// the second and so on, as many duels as the smaller lineup has; each a
// duel of the Arena from the seed. The attackers take the Sala Narad with
// more duels won than the defenders; a tie (a lineup of an even number, or
// a draw) leaves it to the defenders, and a drawn duel is nobody's win.
/**
 * @param {{ attack: Fighter[], defend: Fighter[], seed: string | number }} duels
 * @param {Content} content
 * @param {{ record?: boolean }} [options]
 * @returns {{ duels: { result: FightResult, seed: string, fight: Record<string, any> }[], attack: number, defend: number, taken: boolean }}
 */
export function hallDuels({ attack, defend, seed }, content, { record = true } = {}) {
  const count = Math.min(attack.length, defend.length);
  const duels = Array.from({ length: count }, (_, index) => {
    const duelSeed = `${seed}:hall:${index}`;
    const duel = arenaDuel({ attacker: attack[index], defender: defend[index], seed: duelSeed }, content, { record });
    /** @type {FightResult} */
    const result = duel.result === 'win' ? 'attack' : duel.result === 'loss' ? 'defend' : 'draw';
    return { result, seed: duelSeed, fight: duel.fight };
  });
  const won = (/** @type {FightResult} */ side) => duels.filter((duel) => duel.result === side).length;
  return { duels, attack: won('attack'), defend: won('defend'), taken: won('attack') > won('defend') };
}

// The ways instead of fighting (ways.both, 1380 A): scouting, which shows
// how many enemies stand on a section, and a ruse, which shows the enemy's
// scouts more there.
export const SCOUT = 'scout';
export const FEINT = 'feint';

// What `orders` of one side show the other's scouts on `section` (1380 A):
// how many of them stand there to fight, and for each ruse there `feint`
// more.
/**
 * @param {{ section: string, way: string }[]} orders
 * @param {SiegeSide} side
 * @param {string} section
 * @param {Content} content
 * @returns {number}
 */
export function scoutCount(orders, side, section, content) {
  const here = orders.filter((order) => order.section === section);
  const feints = here.filter((order) => order.way === FEINT).length;
  return here.filter((order) => fightingWay(side, order.way, content)).length + feints * siegeRules(content).feint;
}

// What a siege brings each side (1381 A, 1385 A): each ring's Sława
// (rewards.fame) to the guild that took it (the attackers, `taken` of the
// rings from the first) or held it (the defenders, the rest), and for each
// such ring a chest for each of the guild's fighters.
/**
 * @param {number} taken
 * @param {Content} content
 * @returns {Record<SiegeSide, { rings: number, fame: number, chests: number }>}
 */
export function siegeRewards(taken, content) {
  const { rewards, rings } = siegeRules(content);
  /** @type {number[]} */
  const fame = rewards.fame;
  const sum = (/** @type {number[]} */ list) => list.reduce((total, one) => total + one, 0);
  const count = rings.length;
  const attack = Math.max(0, Math.min(count, taken));
  return {
    attack: { rings: attack, fame: sum(fame.slice(0, attack)), chests: attack },
    defend: { rings: count - attack, fame: sum(fame.slice(attack, count)), chests: count - attack },
  };
}

// What `chests` siege chests hold for a character of `level`: each
// rewards.chest.gold.base + gold.perLevel × the level in gold, rounded, and
// rewards.chest.systemPoints Punkty Systemu.
/**
 * @param {number} level
 * @param {number} chests
 * @param {Content} content
 * @returns {{ gold: number, systemPoints: number }}
 */
export function siegeChest(level, chests, content) {
  const { gold, systemPoints } = siegeRules(content).rewards.chest;
  return { gold: chests * Math.round(gold.base + gold.perLevel * level), systemPoints: chests * systemPoints };
}
