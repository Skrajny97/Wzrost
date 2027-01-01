// @ts-check
// The Brama Wypraw with teams, roles and a leader (data/guilds.json
// `map.teams`; GUILD_TEAMS; DECISIONS.md, „Mapa za Bramą: drużyny z rolami,
// dowódcą i własną wyprawą”; the author's 3705, 27.12.2026).
//
// A team has five seats (`seats`): one for a Wojownik, who guards the others,
// one for a Kleryk, who heals them, and three for whoever strikes, those two
// classes too. Without the first two it does not set out (teamLacks); with
// fewer who strike it meets fewer creatures (`groups`). The levels of a team
// stay as near as those of a band of the Mapa (levelsFit).
//
// From the day `open.from` (teamsOn; the author, 28.12.2026: „żeby jednak można było
// wyruszać w pięciu graczy o jakichkolwiek klasach, ale żeby wojownik + kleryk + 3
// atakujący dostawali wzmocnienie +50% a każda klasa inna […] +100%” and „za każdą
// powtórzoną formę -25%”) every seat is for anybody and `least` of them set out. What
// the roles were for, a full team is stronger by, and each form there is more than once
// makes it weaker (teamMakeup): by so much more or less HP and blows of all in it, as
// the Wzmocnienie and the Kara of the Najazdy (invasions.js).
//
// Each team has a trip of its own along the guild's road of the week
// (teamRoad): places in the week's land, one after another, a trip a day, a
// place won opening the next. A trip is its fights one after another, the
// place's guard with some of its own last (teamTrip).
//
// The creatures have the team's level (teamLevel), said beside the guard. As
// in every place outside the trips each has its own numbers from there
// (outsideTrips in combatant.js) and the Brama's table by its level
// (`creatures.strengthByLevel`), the same for whoever meets it: nothing about
// it comes from the class, the number, the forms or the gear of who came
// (the author, 27.12.2026: „Nie chcemy takich sztucznych mnożników,
// serio”). The numbers are set by tools/guild-teams-sim.mjs so that a usual
// team wins as often as `aims` says. From the day `creatures.tougher.from` (teamsOn)
// those of the places have the same blows and more HP: with the makeup above the real
// teams won 97 trips of 100 (the author, 31.12.2026: „Tak wydaj to”).
//
// On Sunday all the teams that have passed their road strike the boss at once
// (heartFight), each at its own level: there is one of him for every team, the
// same as for any other of that level, and the bar shows the HP of all of them
// together, less what the teams' deeds on the way took off it
// (heartWeakened). What each team took is counted as a part of it, so one of a
// low level does as much as one of a high one, and he falls when together they
// took it all (heartOutcome).
// Pure: the time, the members and the seeds are the server's.

import { simulateFight } from './combat.js';
import { combatantView, playerCombatant, strengthAt } from './combatant.js';
import { ownShares } from './guild-beast.js';
import { gateRarities } from './guild-gate.js';
import { fiveLevel, landGuards } from './guild-map.js';
import { evolutionLine } from './evolutions.js';
import { encounterCombatants } from './hunt.js';
import { handicapped } from './invasions.js';
import { randomItem } from './items.js';
import { createRng, shuffled } from './rng.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {import('./guild-map.js').Guard} Warden */
/** @typedef {'guard' | 'healer' | 'attack'} Role */
/** @typedef {{ role: Role, classId?: string, except?: string[] }} TeamSeat */
/** @typedef {{ classId: string, evolution?: string | null }} Seater Who sits: its class and the form it has now. */
/** @typedef {{ name?: string, character: Record<string, any>, equipped?: Record<string, any>[], trophies?: Record<string, any> }} Fighter A member's copy with its gear. */
/** @typedef {Warden & { kind: string }} RoadPlace */
/** @typedef {{ landId: string, days: number, places: RoadPlace[], boss: Warden }} Road */
/** @typedef {{ from: string, least: number, bonus: { roles: number, classes: number }, penalty: { each: number, most: number }, texts: Record<string, any> }} Opened */

/**
 * @param {Content} content
 * @returns {{ seats: TeamSeat[], anyone?: Opened, places: number[], fights: { kind: 'road' | 'guard' }[], rest: number, groups: number[], company: number[], creatures: { strengthByLevel: { places: number[][], boss: number[][] }, tougher?: { from: string, places: number[][] }, guard: { damage: number, hp: number }, own: Record<string, number>, champions: Record<string, [number, number]> }, aims: { place: number, heart: number }, chance: { trips: number, step: number }, heart: { hour: number, deed: number, weaker: number }, silentDays: number, lastHour: number, chest: { itemChance: number }, fame: { place: number, heart: number } }}
 */
const rules = (content) => content.guilds.map.teams;

const HOUR = 3600000;

// The words `over` in their places among `texts`.
/** @param {any} texts @param {any} over @returns {any} */
const laidOver = (texts, over) =>
  typeof over !== 'object' ? over : Object.entries(over).reduce((all, [key, own]) => Object.assign(all, { [key]: laidOver(all[key], own) }), Array.isArray(texts) ? [...texts] : { ...texts });

// The game as the Brama has it on the day `key` ("2026-12-29"): from `open.from` on by
// the rules of `open`, with its words, and from `creatures.tougher.from` with that table
// of its places. Before those days as it was, so that an older trip plays back the same.
// (The Serce takes its own numbers from the game as it is, its boss's company too.)
/** @type {WeakMap<object, Map<boolean, Content>>} */
const opened = new WeakMap();
/**
 * @param {string} key
 * @param {Content} content
 * @returns {Content}
 */
export function teamsOn(key, content) {
  const { guilds } = content;
  const { open, ...teams } = guilds.map.teams;
  if (!open || key < open.from) return content;
  const { strengthByLevel, tougher } = teams.creatures;
  const harder = tougher !== undefined && key >= tougher.from;
  const kept = opened.get(guilds) ?? new Map();
  const known = kept.get(harder);
  if (known) return known;
  const creatures = harder ? { ...teams.creatures, strengthByLevel: { ...strengthByLevel, places: tougher.places } } : teams.creatures;
  const anyone = Object.create(content, { guilds: { value: { ...guilds, map: { ...guilds.map, teams: { ...teams, creatures, anyone: open, texts: laidOver(teams.texts, open.texts) } } } } });
  opened.set(guilds, kept.set(harder, anyone));
  return anyone;
}

// --- Who sits where ------------------------------------------------------

// Whether one can do what a seat of its own class is for: a Kleryk heals, but for the
// line of the Inkwizytor (`except`: the first form of a line), which only strikes
// (the author, 28.12.2026: „Ścieżka Egzorcysty w bramach wypraw nie powinna mieć
// roli healera”).
/**
 * @param {TeamSeat} seat
 * @param {Seater} one
 * @param {Content} content
 * @returns {boolean}
 */
export const canTakeSeat = ({ classId, except = [] }, one, content) =>
  classId === one.classId && !(except.length > 0 && evolutionLine(one, content).some(({ id }) => except.includes(id)));

// Who of a team sits in which seat, in the order they joined: the first Wojownik
// guards, the first Kleryk who heals does, the others strike. `spare`: those left
// without a seat this way. Worked out anew each time, so another Kleryk of the team
// takes over from one who left.
/**
 * @param {Seater[]} people
 * @param {Content} content
 * @returns {{ taken: (number | null)[], spare: number[] }}
 */
function seated(people, content) {
  const left = people.map((_, index) => index);
  const own = rules(content).seats.map((seat) => {
    const at = seat.classId ? left.findIndex((index) => canTakeSeat(seat, people[index], content)) : -1;
    return at < 0 ? null : left.splice(at, 1)[0];
  });
  const taken = rules(content).seats.map(({ classId }, seat) => (classId ? own[seat] : (left.shift() ?? null)));
  return { taken, spare: left };
}

// For each seat of a team its member's number, null for a free one; null for all of
// it when there are more of them than seats. One who took another path since it
// joined, so that the team has a fourth to strike, waits in the seat nobody does the
// work of (teamLacks) until somebody makes room.
/**
 * @param {Seater[]} people
 * @param {Content} content
 * @returns {(number | null)[] | null}
 */
export function teamSeats(people, content) {
  const { taken, spare } = seated(people, content);
  const all = taken.map((index) => index ?? spare.shift() ?? null);
  return spare.length > 0 ? null : all;
}

// The seat of a team for one more, -1 for none.
/**
 * @param {Seater[]} people
 * @param {Seater} one
 * @param {Content} content
 * @returns {number}
 */
export function seatFor(people, one, content) {
  const all = [...people, one];
  if (rules(content).anyone) return teamSeats(all, content)?.indexOf(people.length) ?? -1;
  const { taken, spare } = seated(all, content);
  return spare.length > 0 ? -1 : taken.indexOf(people.length);
}

// The roles a team has nobody for: without them it does not set out. Where every seat is
// for anybody, somebody more ("attack") while fewer than `least` are in it.
/**
 * @param {Seater[]} people
 * @param {Content} content
 * @returns {Role[]}
 */
export function teamLacks(people, content) {
  const { anyone } = rules(content);
  if (anyone) return people.length < anyone.least ? ['attack'] : [];
  const { taken } = seated(people, content);
  return rules(content).seats.filter(({ classId }, seat) => classId && taken[seat] === null).map(({ role }) => role);
}

// What a team is stronger and weaker by for who is in it, as parts of the HP and the
// blows of all of them, `all` together: a full one by `bonus`, with somebody of every
// class ("classes") or else one who guards, one who heals and three who strike ("roles");
// any by `penalty` for each who is of a form another one of it is already (`forms`: the
// forms there are more than one of). Nothing while the seats have roles.
/**
 * @param {Seater[]} people
 * @param {Content} content
 * @returns {{ bonus: number, by: 'classes' | 'roles' | null, penalty: number, forms: string[], all: number }}
 */
export function teamMakeup(people, content) {
  const { anyone, seats } = rules(content);
  if (!anyone) return { bonus: 0, by: null, penalty: 0, forms: [], all: 0 };
  const full = people.length === seats.length;
  const { taken } = seated(people, content);
  const by = full && new Set(people.map(({ classId }) => classId)).size === seats.length ? 'classes' : full && seats.every(({ classId }, seat) => !classId || taken[seat] !== null) ? 'roles' : null;
  const forms = people.map(({ classId, evolution }) => evolution ?? classId);
  const again = forms.filter((form, index) => forms.indexOf(form) < index);
  const bonus = by ? anyone.bonus[by] : 0;
  const penalty = Math.min(anyone.penalty.most, anyone.penalty.each * again.length);
  return { bonus, by, penalty, forms: [...new Set(again)], all: bonus - penalty };
}

// Whether class levels are near enough for one team: as near as a band of
// the Mapa may be wide (map.band).
/**
 * @param {number[]} levels
 * @param {Content} content
 */
export function levelsFit(levels, content) {
  const { spread, highSpread } = content.guilds.map.band;
  const lowest = Math.min(...levels);
  return levels.length === 0 || Math.max(...levels) - lowest <= (lowest > highSpread.above ? highSpread.spread : spread);
}

// What keeps a guild from making any team: the roles nobody in it can do
// (`roles`), or, with all of them there, their levels too far apart
// (`apart`); null when it can make one.
/**
 * @param {(Seater & { classLevel: number })[]} members
 * @param {Content} content
 * @returns {{ roles: Role[], apart: boolean } | null}
 */
export function guildLacks(members, content) {
  const { anyone } = rules(content);
  if (anyone) {
    if (members.length < anyone.least) return { roles: ['attack'], apart: false };
    // So many of them near enough: the nearest stand side by side in the order of levels.
    const levels = members.map(({ classLevel }) => classLevel).sort((a, b) => a - b);
    return levels.some((_, index) => index + anyone.least <= levels.length && levelsFit(levels.slice(index, index + anyone.least), content)) ? null : { roles: [], apart: true };
  }
  const asked = rules(content).seats.filter(({ classId }) => classId);
  const roles = asked.filter((seat) => !members.some((one) => canTakeSeat(seat, one, content))).map(({ role }) => role);
  if (roles.length > 0) return { roles, apart: false };
  // One of each, all of them near enough.
  /** @param {number} seat @param {number[]} levels @returns {boolean} */
  const near = (seat, levels) => levelsFit(levels, content) && (seat === asked.length || members.some((one) => canTakeSeat(asked[seat], one, content) && near(seat + 1, [...levels, one.classLevel])));
  return near(0, []) ? null : { roles: [], apart: true };
}

// --- The road ------------------------------------------------------------

// The guild's road of a week in its land: so many places as `places` says
// for the days it has before Sunday (0: that Sunday alone), each of another
// kind and with another guard (of the creatures that can guard a place of
// the Mapa, but those too strong for any team, 0 in `creatures.own`), and
// the champion of the land in the Serce.
// The same for every team of the guild.
/**
 * @param {{ seed: unknown, landId: string, days: number }} week
 * @param {Content} content
 * @returns {Road}
 */
export function teamRoad({ seed, landId, days }, content) {
  const rng = createRng(`${seed}:road`);
  const { places, creatures } = rules(content);
  const guards = shuffled(landGuards(landId, content).filter((guard) => creatures.own[guard.monsterId] !== 0), rng);
  const kinds = shuffled([...content.guilds.map.kinds], rng);
  const lair = content.regionsById[landId].areas.find((/** @type {Record<string, any>} */ area) => area.champion);
  return {
    landId,
    days,
    places: Array.from({ length: places[Math.min(days, places.length - 1)] }, (_, index) => ({ kind: kinds[index % kinds.length].id, ...guards[index % guards.length] })),
    boss: { areaId: lair.id, monsterId: lair.champion },
  };
}

// The hours of a Polish day (`endsAt`, `day` 0 Monday): when a team that can
// sets out by itself and who asked to join comes in, the end of the day, on
// Sunday `lastHour`, so that it is back for the Serce; and when all of them
// strike its boss.
/**
 * @param {{ day: number, endsAt: number }} date
 * @param {Content} content
 */
export const teamsLeaveAt = ({ day, endsAt }, content) => (day === 6 ? endsAt - (24 - rules(content).lastHour) * HOUR : endsAt);
/**
 * @param {number} endsAt
 * @param {Content} content
 */
export const heartStrikesAt = (endsAt, content) => endsAt - (24 - rules(content).heart.hour) * HOUR;

// --- A trip --------------------------------------------------------------

// The fighters of a team as they go, each with its Sala trofeów's bonuses and so much
// stronger or weaker as the team's makeup says (`power`: teamMakeup's `all`).
/**
 * @param {Fighter[]} fighters
 * @param {Record<string, any>} area
 * @param {number} power
 * @param {Content} content
 */
const unitsOf = (fighters, area, power, content) =>
  fighters.map(({ name = '', character, equipped, trophies = {} }, index) => {
    const unit = handicapped(playerCombatant(/** @type {any} */ ({ character, equipped, name, area, id: `a${index}` }), content), -power);
    return Object.keys(trophies).length > 0 ? { ...unit, trophies } : unit;
  });

// The level of the creatures a team meets: its own, the average of those who
// go (fiveLevel).
/** @param {{ level: number }[]} people */
export const teamLevel = (people) => fiveLevel(people.map((character) => ({ character })));

// How many times the blows and the HP of a creature of the level those of the
// Brama have: by the table of its places, all on the trip to a guard as many
// times more as it has in `creatures.own` (some places' creatures are harder
// than others' of the same level, and this makes every trip as hard), and the
// guard itself as many times those as `creatures.guard` says; or the boss in
// the Serce, by a table of his own, each of the champions with his own blows
// and HP on top (`champions`).
/**
 * @param {{ level: number, guard?: string | null }} place
 * @param {Content} content
 * @returns {number[]}
 */
const placeStrength = ({ level, guard = null }, content) => strengthAt(level, rules(content).creatures.strengthByLevel.places).map((one) => one * (guard === null ? 1 : (rules(content).creatures.own[guard] ?? 1)));
/**
 * @param {{ level: number, monsterId: string }} boss
 * @param {Content} content
 * @returns {number[]}
 */
const bossStrength = ({ level, monsterId }, content) => strengthAt(level, rules(content).creatures.strengthByLevel.boss).map((one, index) => one * (rules(content).creatures.champions[monsterId]?.[index] ?? 1));

// The chief of a fight with `count` of the place's others beside it, or a group of
// those alone; each with its numbers at the level (`others`, `strength` of the
// chief), however many there are. None beside the chief is of its kind, as it
// is stronger than those.
/**
 * @param {{ chief?: string | null, champion?: boolean, strength?: number[], others: number[], areaId: string, level: number, count: number }} fight
 * @param {ReturnType<typeof createRng>} rng
 * @param {Content} content
 * @returns {Record<string, any>[]}
 */
function foesOf({ chief = null, champion = false, strength = [1, 1], others, areaId, level, count }, rng, content) {
  /** @type {string[][]} */
  const groups = content.areasById[areaId].encounters.map((/** @type {{ monsters: string[] }} */ one) => one.monsters.filter((id) => id !== chief)).filter((/** @type {string[]} */ one) => one.length > 0);
  const own = count > 0 && groups.length > 0 ? rng.pick(groups) : [];
  const members = Array.from({ length: own.length > 0 ? count : 0 }, (_, index) => ({ monsterId: own[index % own.length], level }));
  return [
    ...(chief ? encounterCombatants(/** @type {any} */ ({ ...(champion && { champion }), members: [{ monsterId: chief, level }] }), content, { strength, groupFactor: 1, outside: true }) : []),
    ...(members.length > 0 ? encounterCombatants(/** @type {any} */ ({ members }), content, { strength: others, groupFactor: 1, outside: true }) : []),
  ].map((unit, index) => ({ ...unit, id: `e${index}` }));
}

// A trip of a team to a place: its fights one after another, each fighter
// going on with the HP it has left and `rest` of what it lost given back
// after each, who fell too. Won when the last one is. With `record` the
// fights to play back.
/**
 * @param {{ fighters: Fighter[], guard: Warden, seed: unknown, power?: number, record?: boolean }} trip
 * @param {Content} content
 */
export function teamTrip({ fighters, guard, seed, power = 0, record = false }, content) {
  const { fights: plan, rest, groups, company, creatures } = rules(content);
  const rng = createRng(`${seed}:trip`);
  const area = content.areasById[guard.areaId];
  const level = teamLevel(fighters.map(({ character }) => /** @type {any} */ (character)));
  const units = unitsOf(fighters, area, power, content);
  const others = placeStrength({ level, guard: guard.monsterId }, content);
  const strength = [others[0] * creatures.guard.damage, others[1] * creatures.guard.hp];
  // Fewer of them for fewer who go.
  const count = (/** @type {number[]} */ most) => most[Math.min(units.length, most.length) - 1];
  /** @type {number[]} */
  let hp = units.map((unit) => unit.maxHp);
  /** @type {Record<string, any>[]} */
  const fights = [];
  let won = true;
  for (const part of plan) {
    const enemies = foesOf({ ...(part.kind === 'guard' && { chief: guard.monsterId, strength }), others, areaId: guard.areaId, level, count: count(part.kind === 'guard' ? company : groups) }, rng, content);
    const allies = units.map((unit, index) => ({ ...unit, hp: hp[index] }));
    const fight = simulateFight({ allies, enemies, rng, content, record, trait: area.trait });
    const left = units.map((unit) => Math.max(0, /** @type {{ hp: number }} */ (fight.units.find((/** @type {{ id: string }} */ one) => one.id === unit.id)).hp));
    fights.push({
      kind: part.kind,
      won: fight.won === true,
      hpBefore: hp,
      hpAfter: left,
      ...(record && { allies: allies.map((unit) => combatantView(unit, level, content)), enemies: enemies.map((unit) => combatantView(unit, level, content)), events: fight.events }),
    });
    won = fight.won === true;
    if (!won) break;
    hp = left.map((one, index) => Math.max(1, Math.round(one + (units[index].maxHp - one) * rest)));
  }
  return { won, level, fights };
}

// How often in a hundred such a team would win the trip, rounded to
// `chance.step`, never none and never all: from trial trips of its own to
// that very place, `chance.trips` of them.
/**
 * @param {{ fighters: Fighter[], guard: Warden, seed: unknown, power?: number }} trip
 * @param {Content} content
 * @returns {number}
 */
export function teamChance({ fighters, guard, seed, power = 0 }, content) {
  const { trips, step } = rules(content).chance;
  let won = 0;
  for (let trip = 0; trip < trips; trip++) if (teamTrip({ fighters, guard, seed: `${seed}:chance:${trip}`, power }, content).won) won += 1;
  return Math.min(100 - step, Math.max(step, Math.round((100 * won) / trips / step) * step));
}

// --- The Serce -----------------------------------------------------------

// The part of its HP the boss has lost by what the teams did at their
// places (`deeds`, how many chose the guild's): each takes `heart.deed` of
// what one of him has, and he is there as many times as `teams` strike; at
// most `heart.weaker` of all of it.
/**
 * @param {{ deeds: number, teams: number }} week
 * @param {Content} content
 * @returns {number}
 */
export const heartWeakened = ({ deeds, teams }, content) => Math.min(rules(content).heart.weaker, (deeds * rules(content).heart.deed) / Math.max(1, teams));

// The boss as a team of a level meets him, with `count` of his own.
/** @param {{ boss: Warden, level: number, count: number }} strike @param {ReturnType<typeof createRng>} rng @param {Content} content */
const bossOf = ({ boss, level, count }, rng, content) => foesOf({ chief: boss.monsterId, champion: true, strength: bossStrength({ level, monsterId: boss.monsterId }, content), others: placeStrength({ level }, content), areaId: boss.areaId, level, count }, rng, content);
/** @param {{ boss: Warden, level: number }} strike @param {Content} content @returns {number} */
export const bossHp = ({ boss, level }, content) => bossOf({ boss, level, count: 0 }, createRng(''), content)[0].maxHp;

// One team's fight with the boss at the team's level: the bar holds the HP of
// one of him for each of `teams`, less `weaker`, and the team strikes it as
// long as it stands and an attack on a common bar lasts (`attackMoves`), so
// one that has beaten its own goes on for the others.
// What he does with a share of his HP he does with that of one of him, not of
// the bar (ownShares, guild-beast.js). `took`: the part of the bar the team
// took.
/**
 * @param {{ fighters: Fighter[], boss: Warden, teams: number, weaker: number, seed: unknown, power?: number, record?: boolean }} strike
 * @param {Content} content
 */
export function heartFight({ fighters, boss, teams, weaker, seed, power = 0, record = false }, content) {
  const { company } = rules(content);
  const rng = createRng(`${seed}:heart`);
  const area = content.areasById[boss.areaId];
  const level = teamLevel(fighters.map(({ character }) => /** @type {any} */ (character)));
  const allies = unitsOf(fighters, area, power, content);
  const [chief, ...own] = bossOf({ boss, level, count: company[Math.min(allies.length, company.length) - 1] }, rng, content);
  const hp = Math.max(1, Math.round(chief.maxHp * teams * (1 - weaker)));
  const foe = { ...chief, maxHp: hp, hp, ...ownShares(/** @type {any} */ (chief), { hp, maxHp: hp }), boss: true };
  const enemies = [foe, ...own];
  const fight = simulateFight({ allies, enemies, rng, content, record, trait: area.trait, maxActions: content.balance.combat.attackMoves });
  const left = Math.max(0, /** @type {{ hp: number }} */ (fight.units.find((/** @type {{ id: string }} */ one) => one.id === chief.id)).hp);
  return {
    took: (hp - Math.min(hp, left)) / hp,
    level,
    fight: {
      kind: 'heart',
      won: fight.won === true,
      // The attack's time was up, with both sides on their feet.
      ...(fight.won === null && { over: true }),
      ...(record && { allies: allies.map((unit) => combatantView(unit, level, content)), enemies: enemies.map((unit) => combatantView(unit, level, content)), events: fight.events }),
    },
  };
}

// How the common fight ended, by the part of the bar each team took: beaten
// when together they took all of it; else `left` of it stays. `shares`: each
// team's part, of all they took when it fell (they may take more than there
// was), else of the bar.
/**
 * @param {number[]} took
 * @returns {{ won: boolean, left: number, shares: number[] }}
 */
export function heartOutcome(took) {
  const all = took.reduce((sum, one) => sum + one, 0);
  const won = all >= 1;
  return { won, left: won ? 0 : 1 - all, shares: took.map((one) => (won ? one / all : one)) };
}

// Whole per cents of parts that make a whole, that make a hundred too: the
// largest of what was cut off are rounded up.
/**
 * @param {number[]} parts
 * @returns {number[]}
 */
export function wholePercents(parts) {
  const cut = parts.map((part) => Math.floor(100 * part + 1e-9));
  const short = Math.round(100 * parts.reduce((sum, part) => sum + part, 0)) - cut.reduce((sum, one) => sum + one, 0);
  const next = parts.map((part, index) => ({ index, over: 100 * part - cut[index] })).sort((a, b) => b.over - a.over || a.index - b.index).slice(0, Math.max(0, short));
  for (const { index } of next) cut[index] += 1;
  return cut;
}

// The part of the great chest the whole guild gets: as much as was taken of
// the boss's bar, and on a map of a shorter week as many sixths as it had days
// before Sunday, as the doors of the Mapa gave it (greatShare).
/**
 * @param {{ left: number, days: number }} week
 */
export const heartShare = ({ left, days }) => ((1 - left) * Math.min(6, days)) / 6;

// Everybody's own reward for a boss beaten: an item for the character as it
// is, of a rarity drawn by its level as in the great chest.
/** @param {number} level @param {Content} content */
export const rewardRarities = (level, content) => gateRarities(content.guilds.map.great.items, level);
/**
 * @param {{ level: number, classId: string, classLevel: number, wornSlots?: string[], areaId: string, seed: unknown }} reward
 * @param {Content} content
 */
export function heartReward({ level, classId, classLevel, wornSlots = [], areaId, seed }, content) {
  const rng = createRng(`${seed}:reward`);
  const rarityId = rng.weighted(Object.entries(rewardRarities(level, content)), ([, weight]) => weight)[0];
  return randomItem(level, rng, content, /** @type {any} */ ({ classId, maxClassLevel: classLevel, rarityId, filled: new Set(wornSlots), area: content.areasById[areaId] }));
}
