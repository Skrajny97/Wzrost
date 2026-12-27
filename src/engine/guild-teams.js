// @ts-check
// The Brama Wypraw with teams, roles and a leader (data/guilds.json
// `map.teams`; GUILD_TEAMS; DECISIONS.md, „Mapa za Bramą: drużyny z rolami,
// dowódcą i własną wyprawą”; the author's 3705, 27.12.2026).
//
// A team has five seats (`seats`): one for a Wojownik, who guards the others,
// one for a Kleryk, who heals them, and three for whoever strikes, those two
// classes too. Without the first two it does not set out (teamLacks); with
// fewer who strike it meets weaker creatures (`sizes`). The levels of a team
// stay as near as those of a band of the Mapa (levelsFit).
//
// Each team has a trip of its own along the guild's road of the week
// (teamRoad): places in the week's land, one after another, a trip a day, a
// place won opening the next. A trip is its fights one after another, the
// place's guard with some of its own last (teamTrip). How strong the
// creatures are comes from the team's level alone (`strength`, set by
// tools/guild-teams-sim.mjs so that a usual team wins as often as `aims`
// says), so who goes and in what gear is what wins.
//
// On Sunday all the teams that have passed their road strike one boss at
// once (heartFight): each at its own level, against the bar they share, as
// long as their number (heartPart), less what their deeds on the way took off
// it (heartWeakened). What each took is counted as a part of it, so a team of
// a low level does as much as one of a high one, and it falls when together
// they took it all (heartOutcome).
// Pure: the time, the members and the seeds are the server's.

import { simulateFight } from './combat.js';
import { combatantView, playerCombatant } from './combatant.js';
import { ownShares } from './guild-beast.js';
import { gateRarities } from './guild-gate.js';
import { fiveLevel, landGuards } from './guild-map.js';
import { encounterCombatants } from './hunt.js';
import { randomItem } from './items.js';
import { curveAt } from './progression.js';
import { createRng, shuffled } from './rng.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {import('./guild-map.js').Guard} Warden */
/** @typedef {'guard' | 'healer' | 'attack'} Role */
/** @typedef {{ damage: number, hp: number, company: number }} Foe How many times stronger than the others its blows and its HP are, and how many of its own stand by it. */
/** @typedef {{ name?: string, character: Record<string, any>, equipped?: Record<string, any>[], trophies?: Record<string, any> }} Fighter A member's copy with its gear. */
/** @typedef {Warden & { kind: string }} RoadPlace */
/** @typedef {{ landId: string, days: number, places: RoadPlace[], boss: Warden }} Road */

/**
 * @param {Content} content
 * @returns {{ seats: { role: Role, classId?: string }[], places: number[], fights: ({ kind: 'road' } | ({ kind: 'guard' } & Foe))[], rest: number, blow: number, groups: number[], forFighters: { damage: number, hp: number }, sizes: Record<string, number[][]>, strength: number[][], guards: Record<string, number>, aims: { place: number, heart: number }, chance: { trips: number, step: number }, heart: Foe & { hour: number, strength: number[][], more: number[][], deed: number, weaker: number }, silentDays: number, lastHour: number, chest: { itemChance: number }, fame: { place: number, heart: number } }}
 */
const rules = (content) => content.guilds.map.teams;

const HOUR = 3600000;

// --- Who sits where ------------------------------------------------------

// Who of a team sits in which seat, by its members' classes in the order
// they joined: the first Wojownik guards, the first Kleryk heals, the others
// strike. For each seat the member's number, null for a free one; null for
// all of it when they do not fit in five seats this way. Worked out anew each
// time, so another Kleryk of the team takes over from one who left.
/**
 * @param {string[]} classIds
 * @param {Content} content
 * @returns {(number | null)[] | null}
 */
export function teamSeats(classIds, content) {
  const left = classIds.map((_, index) => index);
  const own = rules(content).seats.map(({ classId }) => {
    const at = classId ? left.findIndex((index) => classIds[index] === classId) : -1;
    return at < 0 ? null : left.splice(at, 1)[0];
  });
  const taken = rules(content).seats.map(({ classId }, seat) => (classId ? own[seat] : (left.shift() ?? null)));
  return left.length > 0 ? null : taken;
}

// The seat of a team for one more of a class, -1 for none.
/**
 * @param {string[]} classIds
 * @param {string} classId
 * @param {Content} content
 * @returns {number}
 */
export const seatFor = (classIds, classId, content) => teamSeats([...classIds, classId], content)?.indexOf(classIds.length) ?? -1;

// The roles a team has nobody for: without them it does not set out.
/**
 * @param {string[]} classIds
 * @param {Content} content
 * @returns {Role[]}
 */
export function teamLacks(classIds, content) {
  const taken = teamSeats(classIds, content);
  return rules(content).seats.filter(({ classId }, seat) => classId && (taken?.[seat] ?? null) === null).map(({ role }) => role);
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

// What keeps a guild from making any team: the roles whose class nobody in
// it has (`roles`), or, with all of them there, their levels too far apart
// (`apart`); null when it can make one.
/**
 * @param {{ classId: string, classLevel: number }[]} members
 * @param {Content} content
 * @returns {{ roles: Role[], apart: boolean } | null}
 */
export function guildLacks(members, content) {
  const asked = rules(content).seats.filter(({ classId }) => classId);
  const roles = asked.filter(({ classId }) => !members.some((one) => one.classId === classId)).map(({ role }) => role);
  if (roles.length > 0) return { roles, apart: false };
  // One of each, all of them near enough.
  /** @param {number} seat @param {number[]} levels @returns {boolean} */
  const near = (seat, levels) => levelsFit(levels, content) && (seat === asked.length || members.some((one) => one.classId === asked[seat].classId && near(seat + 1, [...levels, one.classLevel])));
  return near(0, []) ? null : { roles: [], apart: true };
}

// --- The road ------------------------------------------------------------

// The guild's road of a week in its land: so many places as `places` says
// for the days it has before Sunday (0: that Sunday alone), each of another
// kind and with another guard (of the creatures that can guard a place of
// the Mapa, but those too strong for any team, 0 in `guards`), and the
// champion of the land in the Serce.
// The same for every team of the guild.
/**
 * @param {{ seed: unknown, landId: string, days: number }} week
 * @param {Content} content
 * @returns {Road}
 */
export function teamRoad({ seed, landId, days }, content) {
  const rng = createRng(`${seed}:road`);
  const { places, guards: known } = rules(content);
  const guards = shuffled(landGuards(landId, content).filter((guard) => known[guard.monsterId] !== 0), rng);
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

// The fighters of a team as they go, each with its Sala trofeów's bonuses.
/**
 * @param {Fighter[]} fighters
 * @param {Record<string, any>} area
 * @param {Content} content
 */
const unitsOf = (fighters, area, content) =>
  fighters.map(({ name = '', character, equipped, trophies = {} }, index) => {
    const unit = playerCombatant(/** @type {any} */ ({ character, equipped, name, area, id: `a${index}` }), content);
    return Object.keys(trophies).length > 0 ? { ...unit, trophies } : unit;
  });

// A curve's value for a team: at the class level of each who goes, all of them
// alike (their geometric mean).
/** @param {number[][]} curve @param {Fighter[]} fighters */
const meanAt = (curve, fighters) => Math.exp(fighters.reduce((sum, { character }) => sum + Math.log(curveAt(curve, character.classLevel)), 0) / Math.max(1, fighters.length));

// How many times as strong as plain ones the creatures are that a team
// meets, by their blows and their HP: by the class level of each who goes
// (`curve`, with a step at each evolution), all of them alike, so a team half
// evolved meets creatures in the middle; less for one of fewer than five
// (`sizes`), and as much more or less against each guard as evens it with
// the others (`guards`). Their own level is the characters' (fiveLevel).
/**
 * @param {{ curve: number[][], fighters: Fighter[], guard: Warden }} team
 * @param {Content} content
 */
function scaleOf({ curve, fighters, guard }, content) {
  const { sizes, forFighters, blow, guards } = rules(content);
  const fewer = sizes[fighters.length];
  const met = meanAt(curve, fighters) * (fewer ? meanAt(fewer, fighters) : 1) * (guards[guard.monsterId] ?? 1);
  return [forFighters.damage * met ** blow, forFighters.hp * met ** (1 - blow)];
}

// The creatures of a fight: the guard (`chief`) with `company` of the
// place's own at its side, or a group of those alone; each of a group with
// the share of one of so many, of three at most (balance.hunt.groupFactors).
/**
 * @param {{ chief: Warden | null, areaId: string, level: number, count: number, scale: number[], foe?: Foe, champion?: boolean }} fight
 * @param {ReturnType<typeof createRng>} rng
 * @param {Content} content
 * @returns {Record<string, any>[]}
 */
function foesOf({ chief, areaId, level, count, scale, foe = { damage: 1, hp: 1, company: 0 }, champion = false }, rng, content) {
  const { groupFactors } = content.balance.hunt;
  const own = count > 0 ? rng.pick(content.areasById[areaId].encounters).monsters : [];
  const members = Array.from({ length: count }, (_, index) => ({ monsterId: own[index % own.length], level }));
  const all = members.length + (chief ? 1 : 0);
  const groupFactor = groupFactors[Math.min(all, groupFactors.length) - 1];
  return [
    ...(chief ? encounterCombatants(/** @type {any} */ ({ ...(champion && { champion }), members: [{ monsterId: chief.monsterId, level }] }), content, { strength: [scale[0] * foe.damage, scale[1] * foe.hp], groupFactor: 1 }) : []),
    ...(members.length > 0 ? encounterCombatants(/** @type {any} */ ({ members }), content, { strength: scale, groupFactor }) : []),
  ].map((unit, index) => ({ ...unit, id: `e${index}` }));
}

// A trip of a team to a place: its fights one after another, each fighter
// going on with the HP it has left and `rest` of what it lost given back
// after each, who fell too. Won when the last one is. With `record` the
// fights to play back.
/**
 * @param {{ fighters: Fighter[], guard: Warden, seed: unknown, record?: boolean }} trip
 * @param {Content} content
 */
export function teamTrip({ fighters, guard, seed, record = false }, content) {
  const { fights: plan, rest, groups, strength } = rules(content);
  const rng = createRng(`${seed}:trip`);
  const area = content.areasById[guard.areaId];
  const level = fiveLevel(fighters);
  const units = unitsOf(fighters, area, content);
  const scale = scaleOf({ curve: strength, fighters, guard }, content);
  /** @type {number[]} */
  let hp = units.map((unit) => unit.maxHp);
  /** @type {Record<string, any>[]} */
  const fights = [];
  let won = true;
  for (const part of plan) {
    const enemies =
      part.kind === 'guard'
        ? foesOf({ chief: guard, areaId: guard.areaId, level, count: part.company, scale, foe: part }, rng, content)
        : foesOf({ chief: null, areaId: guard.areaId, level, count: groups[Math.min(units.length, groups.length) - 1], scale }, rng, content);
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
 * @param {{ fighters: Fighter[], guard: Warden, seed: unknown }} trip
 * @param {Content} content
 * @returns {number}
 */
export function teamChance({ fighters, guard, seed }, content) {
  const { trips, step } = rules(content).chance;
  let won = 0;
  for (let trip = 0; trip < trips; trip++) if (teamTrip({ fighters, guard, seed: `${seed}:chance:${trip}` }, content).won) won += 1;
  return Math.min(100 - step, Math.max(step, Math.round((100 * won) / trips / step) * step));
}

// --- The Serce -----------------------------------------------------------

// The part of its HP the boss has lost by what the teams did at their
// places (`deeds`, how many chose the guild's): each takes `heart.deed` of
// one team's share of it, so the more teams strike (`teams`), the less of
// the whole; `heart.weaker` of it at most.
/**
 * @param {{ deeds: number, teams: number }} week
 * @param {Content} content
 * @returns {number}
 */
export const heartWeakened = ({ deeds, teams }, content) => Math.min(rules(content).heart.weaker, (deeds * rules(content).heart.deed) / Math.max(1, teams));

// The part of the bar that a team adds to it, before what the deeds took: the
// HP the boss has against such a team, by the levels of its people alone,
// whatever they wear; with other teams beside it somewhat more (`heart.more`,
// by the class level), as a team that holds out goes on striking for those
// who fell.
/**
 * @param {{ people: { level: number, classLevel: number }[], boss: Warden, teams: number }} strike
 * @param {Content} content
 * @returns {number}
 */
export function heartPart({ people, boss, teams }, content) {
  const { heart } = rules(content);
  const fighters = people.map((character) => ({ character }));
  const scale = scaleOf({ curve: heart.strength, fighters, guard: boss }, content);
  const [chief] = foesOf({ chief: boss, areaId: boss.areaId, level: fiveLevel(fighters), count: 0, scale, foe: heart }, createRng(''), content);
  return chief.maxHp * (teams > 1 ? meanAt(heart.more, fighters) : 1);
}

// One team's fight with the boss: at the team's own level, the boss with a
// few of its own beside it, its HP the whole bar the teams share, as if all of
// them were like this one: `teams` times its part, less `weaker`. What the
// boss does with a share of its HP it does with that of its own, not of the
// bar (ownShares, guild-beast.js). `took`: the part of the bar the team took.
/**
 * @param {{ fighters: Fighter[], boss: Warden, teams: number, weaker: number, seed: unknown, record?: boolean }} strike
 * @param {Content} content
 */
export function heartFight({ fighters, boss, teams, weaker, seed, record = false }, content) {
  const { heart } = rules(content);
  const rng = createRng(`${seed}:heart`);
  const area = content.areasById[boss.areaId];
  const level = fiveLevel(fighters);
  const allies = unitsOf(fighters, area, content);
  const [chief, ...own] = foesOf({ chief: boss, areaId: boss.areaId, level, count: heart.company, scale: scaleOf({ curve: heart.strength, fighters, guard: boss }, content), foe: heart }, rng, content);
  const hp = Math.max(1, Math.round(heartPart({ people: fighters.map(({ character }) => /** @type {any} */ (character)), boss, teams }, content) * teams * (1 - weaker)));
  const foe = { ...chief, maxHp: hp, hp, ...ownShares(/** @type {any} */ (chief), { hp, maxHp: hp }), boss: true };
  const enemies = [foe, ...own];
  const fight = simulateFight({ allies, enemies, rng, content, record, trait: area.trait });
  const left = Math.max(0, /** @type {{ hp: number }} */ (fight.units.find((/** @type {{ id: string }} */ one) => one.id === chief.id)).hp);
  return {
    took: (hp - Math.min(hp, left)) / hp,
    level,
    fight: {
      kind: 'heart',
      won: fight.won === true,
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
