// @ts-check
// The Mapa za Bramą (data/guilds.json `map`; DECISIONS.md, "Leże Bestii i
// Mapa za Bramą"): what the Brama Wypraw becomes with GUILD_MAP. The author,
// 23.12.2026: „myslalem o wyprawach po 5 członków poziomowo rozdzielanych”.
//
// Each week a guild has a map of places in a land drawn for the week, on
// roads from the Brama to the Serce mapy. Each place is for one band of
// class levels (mapBands). A member sits down in a five once a day, and
// gives its vote with the seat; its copy goes, so the character does what
// it likes (3388 A). Empty seats go to copies of other members of the band,
// then to the companions of those who sat down (fillFive), and with fewer
// fighters the creatures are fewer (groupOf) and weaker (forFighters).
//
// A five that wins brings a chest for each who sat down, and does one of two
// things at the place, as most of it chose (mapVote): the guild's, which
// opens the road on once enough fives did it (`work`), or a second chest
// for each of its own while there are any left (`chests`; deedOf). On
// Sunday each band has a door of the Serce, open once one road is, and the
// great chest is the same for every member, by the doors that fell.
//
// How strong the creatures of a place are comes from the members
// themselves, as the bar of the week's bosses (guild-gate.js): as a place
// opens, the server lets fives of its band try it out (trialFives) and sets
// the strength at which so many of them win as `aims` says
// (measuredStrength). So a guild of two wins its small map about as often
// as one of thirty.
// Pure: the time, the members and the seeds are the server's.

import { goldInChest } from './chest-gold.js';
import { simulateFight } from './combat.js';
import { combatantView, playerCombatant } from './combatant.js';
import { companionCombatant } from './companions.js';
import { drawnPieces, gateRarities } from './guild-gate.js';
import { encounterCombatants } from './hunt.js';
import { randomItem } from './items.js';
import { lateRewards } from './progression.js';
import { createRng, shuffled } from './rng.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ from: number, to: number, size: number }} MapBand Class levels from the lowest to the highest member's, and how many members. */
/** @typedef {{ areaId: string, monsterId: string }} Guard */
/** @typedef {Guard & { id: number, kind: string, band: number, row: number, road: number, after: number | null, work: number, chests: number }} MapPlace `after`: the place whose guild's deed opens it, null for the first of a road; `work`: how many fives that deed takes; `chests`: how many can have a second chest there. */
/** @typedef {{ landId: string, days: number, roads: number, places: MapPlace[], doors: (Guard & { band: number })[] }} GuildMap `doors`: the Serce's, none on a map of a Sunday alone. */
/** @typedef {{ gold: import('./chest-gold.js').ChestGold, pieces: number, fine: number, itemChance: number, items: import('./guild-gate.js').RarityStep[] }} ChestTuning */
/** @typedef {{ items: { at: { chests: number, rarity: string }[], every: { chests: number, rarity: string }[] }, cosmetics: { chests: number, cosmetic: string }[], titles: { chests: number, achievement: string }[], stretch: number }} GiftRules */
/** @typedef {{ chests: number, rarity: string | null, cosmetics: string[], titles: string[] }} ChestGifts What the great chest of that number brings beside what every one holds: an item of a rarity, ornaments and achievements by their ids. */
/** @typedef {'guild' | 'chest'} Deed */
/** @typedef {Record<string, { guild?: number, chest?: number }>} MapProgress How many fives did each of the two, by the place's id. */
/** @typedef {'done' | 'taken' | 'open' | 'near' | 'fog'} PlaceState */
/** @typedef {{ kind?: 'player' | 'companion', name?: string, character: Record<string, any>, equipped?: Record<string, any>[], companion?: Record<string, any>, trophies?: Record<string, any> }} Fighter A copy: a member's with its gear, or a companion with its owner's `character`. */

/**
 * @param {Content} content
 * @returns {{ seats: number, hours: number, band: { spread: number, highSpread: { above: number, spread: number } }, size: { most: number, rows: number[], tripsPerPlace: number, playing: number, left: number, tall: number }, leaves: { weekend: number, noon: number }, openFives: number, activeDays: number, gifts: GiftRules, fame: { place: number, heart: number }, pace: { road: number, roads: number, rows: number[], chests: number }, fights: { kind: string }[], rest: number, blow: number, forFighters: { damage: number[], hp: number[] }, groups: number[], aims: { places: number[], door: number }, measure: { fives: number, trips: number, first: number, step: number, kept: number }, heart: { weaker: number }, kinds: { id: string, effect?: string }[], lands: { least: number }, chest: ChestTuning, great: ChestTuning }}
 */
const rules = (content) => content.guilds.map;

// The bands of a guild: its members' class levels cut so that the levels of
// one band differ by at most `band.spread`, or `band.highSpread.spread`
// when its lowest is above `band.highSpread.above`, with as few members as
// possible in bands of fewer than three and fewer than five, and then as
// few bands as possible. From the lowest up.
/**
 * @param {number[]} levels
 * @param {Content} content
 * @returns {MapBand[]}
 */
export function mapBands(levels, content) {
  const { spread, highSpread } = rules(content).band;
  const sorted = [...levels].sort((a, b) => a - b);
  /** @type {{ cost: number, cut: number }[]} */
  const best = [{ cost: 0, cut: 0 }];
  for (let end = 1; end <= sorted.length; end++) {
    best[end] = { cost: Infinity, cut: end - 1 };
    for (let start = end - 1; start >= 0; start--) {
      if (sorted[end - 1] - sorted[start] > (sorted[start] > highSpread.above ? highSpread.spread : spread)) break;
      const size = end - start;
      const cost = best[start].cost + (size >= 5 ? 0 : size >= 3 ? size : 2.5 * size) + 0.5;
      if (cost < best[end].cost) best[end] = { cost, cut: start };
    }
  }
  /** @type {MapBand[]} */
  const bands = [];
  for (let end = sorted.length; end > 0; end = best[end].cut) bands.unshift({ from: sorted[best[end].cut], to: sorted[end - 1], size: end - best[end].cut });
  return bands;
}

// The band a member of `classLevel` sits in: the one that holds it, else
// the nearest (it grew past its band's top, or came in the middle of the
// week); of two as near, the lower.
/**
 * @param {number} classLevel
 * @param {{ from: number, to: number }[]} bands
 * @returns {number}
 */
export function bandOf(classLevel, bands) {
  const away = (/** @type {{ from: number, to: number }} */ band) => Math.max(0, band.from - classLevel, classLevel - band.to);
  let best = 0;
  bands.forEach((band, index) => {
    if (away(band) < away(bands[best])) best = index;
  });
  return best;
}

// How many fives a band sends in a day, on average: the part of its members
// that plays, five in each, and half of one for those that are left over;
// at least one.
/**
 * @param {{ size: number }} band
 * @param {Content} content
 */
function bandFives({ size }, content) {
  const { seats, size: { playing, left } } = rules(content);
  return Math.max(1, (size * playing + left) / seats);
}

// How much each place of a map needs, by road and row: `work`, the fives
// that do the guild's deed before the road goes on, and `chests`, the fives
// that can have a second chest there. A road takes its bands `pace.road` of
// the days before Sunday, and where there are more roads, one of which is
// always the quickest, `pace.roads` more for each beyond the first; its
// later places take more of it (`pace.rows`). By each band's own fives a
// day, so a big guild has as much to do for as long as a small one. Whole
// fives come from adding up along the road, each road from a start of its
// own, so half a five more on average is one more on every second road.
/**
 * @param {{ bandAt: (road: number, row: number) => { size: number }, days: number, roads: number, rows: number }} map
 * @param {Content} content
 * @returns {{ work: number, chests: number }[][]}
 */
function mapNeeds({ bandAt, days, roads, rows }, content) {
  const { pace } = rules(content);
  const parts = Array.from({ length: rows }, (_, row) => pace.rows[Math.min(row, pace.rows.length - 1)]);
  const all = parts.reduce((sum, part) => sum + part, 0);
  /** @param {number} road @param {(row: number) => number} wanted */
  const along = (road, wanted) => {
    let [sum, given] = [(road + 0.5) / roads, 0];
    return parts.map((_, row) => {
      sum += wanted(row);
      const whole = Math.max(1, Math.floor(sum + 1e-9) - given);
      given += whole;
      return whole;
    });
  };
  return Array.from({ length: roads }, (_, road) => {
    const fives = (/** @type {number} */ row) => bandFives(bandAt(road, row), content) * Math.max(1, days);
    const work = along(road, (row) => (fives(row) * (pace.road + pace.roads * (roads - 1)) * parts[row]) / all);
    const chests = along(road, (row) => (fives(row) * pace.chests) / rows);
    return parts.map((_, row) => ({ work: work[row], chests: chests[row] }));
  });
}

// How many places each road has: as many as the trips of the days left
// (`days` before Sunday) can take; on a whole week at least the last of
// `size.rows` and no more than `size.most` places in all, on a shorter one
// at most `size.rows` of its days.
/**
 * @param {{ bands: { size: number }[], days: number, roads: number }} guild
 * @param {Content} content
 * @returns {number}
 */
export function mapRows({ bands, days, roads }, content) {
  const { most, rows, tripsPerPlace } = rules(content).size;
  const least = rows[Math.min(days, rows.length - 1)];
  const trips = days * bands.reduce((sum, band) => sum + bandFives(band, content), 0);
  const fits = Math.max(1, Math.round(trips / tripsPerPlace / roads));
  return days < rows.length - 1 ? Math.min(least, fits) : Math.max(1, Math.min(Math.floor(most / roads), Math.max(least, fits)));
}

// The map of a week (`seed`, the server's "<guild>:<week>"): a road for each
// band, and more where so few would be longer than `size.tall` places; along
// a road the bands take turns, so the strong need the weaker ones to open
// theirs. `days`: how many days it has before Sunday (0: that Sunday
// alone, with no Serce). `level`: the highest character level in the
// guild, for lands its members know. `avoid`: the land of the week before.
/**
 * @param {{ seed: unknown, bands: MapBand[], days: number, level: number, avoid?: string | null }} week
 * @param {Content} content
 * @returns {GuildMap}
 */
export function guildMap({ seed, bands, days, level, avoid = null }, content) {
  const rng = createRng(`${seed}:map`);
  const { kinds, lands, size } = rules(content);
  const sorted = [...content.regions].sort((a, b) => a.minLevel - b.minLevel);
  const known = sorted.filter((land, index) => index < lands.least || land.minLevel <= level);
  const land = rng.pick(known.filter((one) => one.id !== avoid));
  let roads = bands.length;
  let rows = mapRows({ bands, days, roads }, content);
  while (rows > size.tall) {
    roads += bands.length;
    rows = mapRows({ bands, days, roads }, content);
  }
  // The guards: strong creatures of the land (landGuards), none twice
  // before all were.
  const guards = shuffled(landGuards(land.id, content), rng);
  // Every map has a place whose deed weakens the Serce's guards.
  const drawn = shuffled([...kinds], rng);
  const count = rows * roads;
  const helping = drawn.findIndex((kind) => kind.effect === 'heart');
  const names = helping < count ? drawn : [drawn[helping], ...drawn.filter((_, index) => index !== helping)];
  const bandAt = (/** @type {number} */ road, /** @type {number} */ row) => (road + row) % bands.length;
  const needs = mapNeeds({ bandAt: (road, row) => bands[bandAt(road, row)], days, roads, rows }, content);
  /** @type {MapPlace[]} */
  const places = [];
  for (let row = 0; row < rows; row++) {
    for (let road = 0; road < roads; road++) {
      const index = places.length;
      places.push({ id: index + 1, kind: names[index % names.length].id, band: bandAt(road, row), row, road, after: row === 0 ? null : index - roads + 1, ...needs[road][row], ...guards[index % guards.length] });
    }
  }
  const champion = land.areas.find((/** @type {Record<string, any>} */ area) => area.champion);
  const doors = days === 0 ? [] : bands.map((_, band) => ({ band, areaId: champion.id, monsterId: champion.champion }));
  return { landId: land.id, days, roads, places, doors };
}

// The creatures of a land that can guard a place: the strong ones of its
// places (`tough`) and their elites, each once, with the place it lives in.
/**
 * @param {string} landId
 * @param {Content} content
 * @returns {Guard[]}
 */
export function landGuards(landId, content) {
  /** @type {Map<string, string>} */
  const found = new Map();
  for (const area of content.regionsById[landId].areas) {
    for (const id of [...area.tough.flatMap((/** @type {{ monsters: string[] }} */ one) => one.monsters), area.elite]) if (id && !found.has(id)) found.set(id, area.id);
  }
  return [...found].map(([monsterId, areaId]) => ({ monsterId, areaId }));
}

// Whether the guild's deed is done at a place, by as many fives as it takes.
/**
 * @param {MapPlace | undefined} place
 * @param {MapProgress} progress
 * @returns {boolean}
 */
export const placeOpened = (place, progress) => place !== undefined && (progress[place.id]?.guild ?? 0) >= place.work;

// Where each place stands: "done" (both deeds, to the last), "taken" (a five
// was there and something is left), "open", "near" (seen, still shut: the
// one before it is open) or "fog". `sight`: the fire of a watchtower lit the
// whole map.
/**
 * @param {GuildMap} map
 * @param {MapProgress} progress
 * @param {Content} content
 * @returns {Record<number, PlaceState>}
 */
export function placeStates(map, progress, content) {
  const effects = Object.fromEntries(rules(content).kinds.map((kind) => [kind.id, kind.effect]));
  const sight = map.places.some((place) => effects[place.kind] === 'sight' && placeOpened(place, progress));
  /** @type {Record<number, PlaceState>} */
  const states = {};
  for (const place of map.places) {
    const { guild = 0, chest = 0 } = progress[place.id] ?? {};
    const before = map.places.find((one) => one.id === place.after);
    if (before === undefined || placeOpened(before, progress)) states[place.id] = guild >= place.work && chest >= place.chests ? 'done' : guild + chest > 0 ? 'taken' : 'open';
    else states[place.id] = sight || states[before.id] === 'open' || states[before.id] === 'taken' ? 'near' : 'fog';
  }
  return states;
}

// Whether a road leads to the Serce: the guild's deed is done at the last
// place of one.
/**
 * @param {GuildMap} map
 * @param {MapProgress} progress
 */
export const heartReached = (map, progress) => map.places.some((place) => !map.places.some((next) => next.after === place.id) && placeOpened(place, progress));

// Where a five of a band helps its guild most: of the places it can go to,
// the one still to be opened on the road with the fewest fives left to the
// Serce; else one with a second chest left, else its first. The screen
// shows it first.
/**
 * @param {{ map: GuildMap, progress: MapProgress, band: number }} guild
 * @param {Content} content
 * @returns {MapPlace | undefined}
 */
export function placeAdvice({ map, progress, band }, content) {
  const states = placeStates(map, progress, content);
  const mine = map.places.filter((place) => place.band === band && (states[place.id] === 'open' || states[place.id] === 'taken' || states[place.id] === 'done'));
  const toHeart = (/** @type {number} */ road) => map.places.filter((place) => place.road === road).reduce((sum, place) => sum + Math.max(0, place.work - (progress[place.id]?.guild ?? 0)), 0);
  const shut = mine.filter((place) => !placeOpened(place, progress)).sort((a, b) => toHeart(a.road) - toHeart(b.road) || b.row - a.row || a.id - b.id);
  return shut[0] ?? mine.find((place) => states[place.id] !== 'done') ?? mine[0];
}

// What the votes of a five choose: most of them, and the guild's deed when
// they are even (or there are none).
/**
 * @param {(Deed | null | undefined)[]} votes
 * @returns {Deed}
 */
export const mapVote = (votes) => (votes.filter((vote) => vote === 'chest').length > votes.filter((vote) => vote === 'guild').length ? 'chest' : 'guild');

// What a five that won does at the place: what it chose, or the other when
// nothing is left of that; null when nothing is left at all, and it brings
// the usual chest alone.
/**
 * @param {Deed} chosen
 * @param {{ work: number, chests: number }} place
 * @param {{ guild?: number, chest?: number }} [done]
 * @returns {Deed | null}
 */
export function deedOf(chosen, place, { guild = 0, chest = 0 } = {}) {
  const left = { guild: guild < place.work, chest: chest < place.chests };
  if (left[chosen]) return chosen;
  const other = chosen === 'guild' ? 'chest' : 'guild';
  return left[other] ? other : null;
}

// The share the Serce's guards lose by the guild's deeds that weaken them
// (kinds with `effect: "heart"`): `heart.weaker` in all, evenly by place.
/**
 * @param {GuildMap} map
 * @param {MapProgress} progress
 * @param {Content} content
 * @returns {number}
 */
export function heartWeaker(map, progress, content) {
  const effects = Object.fromEntries(rules(content).kinds.map((kind) => [kind.id, kind.effect]));
  const all = map.places.filter((place) => effects[place.kind] === 'heart');
  return all.length === 0 ? 0 : (rules(content).heart.weaker * all.filter((place) => placeOpened(place, progress)).length) / all.length;
}

// The five that goes: those seated, then copies of the band's other members
// (`others`, first those who `rests`: without a seat that day), then the
// companions of those seated, one of each in turn.
/**
 * @template {{ companions?: any[] }} Member
 * @param {{ seated: Member[], others: (Member & { rests?: boolean })[], seed: unknown }} five
 * @param {Content} content
 * @returns {{ seated: Member[], echoes: Member[], companions: { owner: Member, companion: any }[] }}
 */
export function fillFive({ seated, others, seed }, content) {
  const { seats } = rules(content);
  const rng = createRng(`${seed}:fill`);
  const drawn = shuffled([...others], rng);
  const echoes = [...drawn.filter((one) => one.rests), ...drawn.filter((one) => !one.rests)].slice(0, Math.max(0, seats - seated.length));
  /** @type {{ owner: Member, companion: any }[]} */
  const companions = [];
  const most = Math.max(0, ...seated.map((one) => one.companions?.length ?? 0));
  for (let turn = 0; turn < most; turn++) {
    for (const owner of seated) {
      if (seated.length + echoes.length + companions.length >= seats) break;
      const companion = owner.companions?.[turn];
      if (companion) companions.push({ owner, companion });
    }
  }
  return { seated, echoes, companions };
}

// The fives of a band that try a place out as it opens (measuredStrength),
// so many as `measure.fives`: one to five of its members seated by turns, the rest
// filled as any five's.
/**
 * @template {{ companions?: any[] }} Member
 * @param {{ members: Member[], seed: unknown }} band
 * @param {Content} content
 * @returns {ReturnType<typeof fillFive<Member>>[]}
 */
export function trialFives({ members, seed }, content) {
  const { seats, measure } = rules(content);
  if (members.length === 0) return [];
  return Array.from({ length: measure.fives }, (_, index) => {
    const drawn = shuffled([...members], createRng(`${seed}:trial:${index}`));
    const seated = drawn.slice(0, 1 + (index % Math.min(seats, drawn.length)));
    return fillFive({ seated, others: drawn.slice(seated.length), seed: `${seed}:trial:${index}` }, content);
  });
}

// When a five waiting for people sets out at the latest: at the end of the
// Polish day (`endsAt`) it was opened on (`day`, 0 Monday); on Saturday at
// `leaves.weekend` o'clock, so Sunday starts with the roads known; and on
// Sunday at noon (`leaves.noon`), a five for a door of the Serce and one
// opened after noon at `leaves.weekend`. Null when no five sets out any
// more that week.
/**
 * @param {{ day: number, endsAt: number, now: number, door?: boolean }} five
 * @param {Content} content
 * @returns {number | null}
 */
export function fiveLeavesBy({ day, endsAt, now, door = false }, content) {
  const { weekend, noon } = rules(content).leaves;
  const at = (/** @type {number} */ hour) => endsAt - (24 - hour) * 3600000;
  if (day < 5) return endsAt;
  if (day === 5) return now < at(weekend) ? at(weekend) : endsAt;
  if (now >= at(weekend)) return null;
  return !door && now < at(noon) ? at(noon) : at(weekend);
}

// The level of the creatures a five meets: the average character level of
// its fighters, so fives of lower and of higher levels of one band have
// foes of their own.
/**
 * @param {Fighter[]} fighters
 * @returns {number}
 */
export const fiveLevel = (fighters) => Math.max(1, Math.round(fighters.reduce((sum, one) => sum + one.character.level, 0) / Math.max(1, fighters.length)));

// The creatures of one fight of a trip: `road`, a few of the place's own,
// or `guard`, the place's guard alone. As many as `groups` says for so many
// fighters.
/**
 * @param {string} kind
 * @param {{ guard: Guard, fighters: number, level: number }} trip
 * @param {ReturnType<typeof createRng>} rng
 * @param {Content} content
 */
function groupOf(kind, { guard, fighters, level }, rng, content) {
  if (kind === 'guard') return [{ monsterId: guard.monsterId, level }];
  const { monsters } = rng.pick(content.areasById[guard.areaId].encounters);
  const count = rules(content).groups[Math.min(fighters, rules(content).groups.length) - 1];
  return Array.from({ length: count }, (_, index) => ({ monsterId: monsters[index % monsters.length], level }));
}

// Every creature a five may meet on a trip to a place: those that live
// there and the guard.
/**
 * @param {Guard} guard
 * @param {Content} content
 * @returns {string[]}
 */
export const tripCreatures = (guard, content) => [...new Set([...content.areasById[guard.areaId].encounters.flatMap((/** @type {{ monsters: string[] }} */ one) => one.monsters), guard.monsterId])];

// A trip of a five: its fights one after another (`fights`), each fighter
// going on with the HP it has left and `rest` of what it lost given back
// after each. Won when the last one is; a five that falls gets nothing.
// `strength`: how many times as strong the creatures are, by their blows
// (its power `blow`) and their HP (the rest) together, on top of what so
// many fighters meet (`forFighters`). With `record` the fights to play back.
/**
 * @param {{ fighters: Fighter[], guard: Guard, strength: number, seed: unknown, record?: boolean }} trip
 * @param {Content} content
 */
export function fiveTrip({ fighters, guard, strength, seed, record = false }, content) {
  const { fights: plan, rest, forFighters, blow } = rules(content);
  const rng = createRng(`${seed}:trip`);
  const area = content.areasById[guard.areaId];
  const level = fiveLevel(fighters);
  const units = fighters.map(({ kind, name = '', character, equipped, companion, trophies = {} }, index) => {
    const id = `a${index}`;
    const unit = kind === 'companion' ? companionCombatant(/** @type {any} */ (companion), { area, id, level: character.level, classLevel: character.classLevel }, content) : playerCombatant(/** @type {any} */ ({ character, equipped, name, area, id }), content);
    return Object.keys(trophies).length > 0 ? { ...unit, trophies } : unit;
  });
  /** @type {number[]} */
  let hp = units.map((unit) => unit.maxHp);
  const count = Math.min(units.length, forFighters.hp.length) - 1;
  /** @type {Record<string, any>[]} */
  const fights = [];
  let won = true;
  for (const { kind } of plan) {
    const members = groupOf(kind, { guard, fighters: units.length, level }, rng, content);
    const enemies = encounterCombatants(/** @type {any} */ ({ members }), content, { strength: [forFighters.damage[count] * strength ** blow, forFighters.hp[count] * strength ** (1 - blow)], outside: true });
    const allies = units.map((unit, index) => ({ ...unit, hp: hp[index] }));
    const fight = simulateFight({ allies, enemies, rng, content, record, trait: area.trait });
    const left = units.map((unit) => Math.max(0, /** @type {{ hp: number }} */ (fight.units.find((/** @type {{ id: string }} */ one) => one.id === unit.id)).hp));
    fights.push({
      kind,
      won: fight.won === true,
      hpBefore: hp,
      hpAfter: left,
      ...(record && { allies: allies.map((unit) => combatantView(unit, level, content)), enemies: enemies.map((/** @type {Record<string, any>} */ unit) => combatantView(unit, level, content)), events: fight.events }),
    });
    won = fight.won === true;
    if (!won) break;
    // Those who fell get up with the rest's share too, as copies do not
    // stay behind.
    hp = left.map((one, index) => Math.max(1, Math.round(one + (units[index].maxHp - one) * rest)));
  }
  return { won, level, fights };
}

// How strong the creatures of a place are for its band, found on the band's
// own fives (`fives`, trialFives' fighters) as the place opens: they go one
// after another, the creatures grow a little after each that wins and
// shrink after each that falls, so much that they end where the share `aim`
// of the fives wins (the average of the later half). At least
// `measure.kept` of what they were on average the weeks before (`before`),
// so gear taken off for the measuring makes no place easier; without a five
// to try (an empty band) as then, or 1.
/**
 * @param {{ fives: Fighter[][], guard: Guard, aim: number, seed: unknown, before?: number[] }} band
 * @param {Content} content
 * @returns {number}
 */
export function measuredStrength({ fives, guard, aim, seed, before = [] }, content) {
  const { trips, first, step, kept } = rules(content).measure;
  const past = before.length > 0 ? before.reduce((sum, one) => sum + one, 0) / before.length : 0;
  if (fives.length === 0) return past || 1;
  let at = Math.log(past || first);
  let sum = 0;
  for (let trip = 0; trip < trips; trip++) {
    const { won } = fiveTrip({ fighters: fives[trip % fives.length], guard, strength: Math.exp(at), seed: `${seed}:${trip}` }, content);
    // Large steps to find where it is, then smaller ones to settle there.
    const by = step * Math.max(1, 8 * (1 - (4 * trip) / trips));
    at += won ? by * (1 - aim) * 2 : -by * aim * 2;
    if (trip >= trips / 2) sum += at;
  }
  return Math.max(kept * past, Math.exp(sum / (trips - Math.ceil(trips / 2))));
}

// The share of the fives that should win at a place of `row`, or a door of
// the Serce.
/**
 * @param {number | 'door'} row
 * @param {Content} content
 */
export const mapAim = (row, content) => (row === 'door' ? rules(content).aims.door : rules(content).aims.places[Math.min(row, rules(content).aims.places.length - 1)]);

// The part of the great chest a guild gets: the doors of the Serce that
// fell, and on the map of a shorter week as many sixths as it had days
// before Sunday.
/**
 * @param {{ doors: number, fallen: number, days: number }} week
 * @returns {number}
 */
export const greatShare = ({ doors, fallen, days }) => (doors === 0 ? 0 : ((fallen / doors) * Math.min(6, days)) / 6);

// The plain numbers of a chest for a character: of a place, the same for
// the second one there, or with `share` (greatShare) the great one.
/**
 * @param {{ level: number, classLevel: number, share?: number | null }} chest
 * @param {Content} content
 */
export function mapChestPlan({ level, classLevel, share = null }, content) {
  const tuning = share === null ? rules(content).chest : rules(content).great;
  const part = share ?? 1;
  return {
    gold: Math.round(goldInChest(tuning.gold, level, content) * lateRewards(classLevel, content) * part),
    pieces: Math.round(tuning.pieces * part),
    fine: Math.round(tuning.fine * part),
    itemChance: tuning.itemChance * part,
  };
}

// The rarities of the item of a place's chest or of the great one
// (`great`), at the character's level, as weights.
/**
 * @param {{ level: number, great?: boolean }} chest
 * @param {Content} content
 */
export const mapRarities = ({ level, great = false }, content) => gateRarities((great ? rules(content).great : rules(content).chest).items, level);

// A chest for a character as it is, as the week's bosses' (gateChest): the
// gold, the materials of the land, and maybe an item of its class at its
// level, rarer than elsewhere, favouring its empty slots. The same seed,
// the same chest.
// `itemChance`: another than the data's, of a team's chest (guild-teams.js).
/**
 * @param {{ level: number, classId: string, classLevel: number, wornSlots?: string[], areaId: string, seed: unknown, share?: number | null, itemChance?: number }} chest
 * @param {Content} content
 * @returns {{ gold: number, materials: Record<string, number>, item: Record<string, any> | null }}
 */
export function mapChest({ level, classId, classLevel, wornSlots = [], areaId, seed, share = null, itemChance }, content) {
  const plan = mapChestPlan({ level, classLevel, share }, content);
  const rng = createRng(`${seed}:chest`);
  const area = content.areasById[areaId];
  const rarityId = rng.weighted(Object.entries(mapRarities({ level, great: share !== null }, content)), ([, weight]) => weight)[0];
  const item = rng.chance(itemChance ?? plan.itemChance) ? randomItem(level, rng, content, /** @type {any} */ ({ classId, maxClassLevel: classLevel, rarityId, filled: new Set(wornSlots), area })) : null;
  return { gold: plan.gold, materials: drawnPieces(plan, { level, regionId: area.regionId }, rng, content), item };
}

// --- The gifts of the great chests ---------------------------------------

// What a character's great chest brings beside what every one holds, by its
// number (the first is 1; data `gifts`): the item of a single number, else
// that of the first of `every` its number is a multiple of, so the road of
// them never ends; the ornaments and the achievements of that number.
/**
 * @param {number} chests
 * @param {Content} content
 * @returns {ChestGifts}
 */
export function greatGifts(chests, content) {
  const { items, cosmetics, titles } = rules(content).gifts;
  return {
    chests,
    rarity: (items.at.find((one) => one.chests === chests) ?? items.every.find((one) => chests % one.chests === 0))?.rarity ?? null,
    cosmetics: cosmetics.filter((one) => one.chests === chests).map((one) => one.cosmetic),
    titles: titles.filter((one) => one.chests === chests).map((one) => one.achievement),
  };
}

// The road of the gifts for who has opened `opened` great chests, as long
// as `gifts.stretch` at a time: every chest of the stretch it is on that
// brings something, from its first one on. Once a stretch is behind, the
// next one.
/**
 * @param {number} opened
 * @param {Content} content
 * @returns {ChestGifts[]}
 */
export function greatRoad(opened, content) {
  const { stretch } = rules(content).gifts;
  const from = Math.floor(opened / stretch) * stretch;
  return Array.from({ length: stretch }, (_, index) => greatGifts(from + index + 1, content)).filter((one) => one.rarity || one.cosmetics.length > 0 || one.titles.length > 0);
}

// The item such a chest brings: of its rarity, for the character as it is,
// as the great chest's own (mapChest), from a seed of its own.
/**
 * @param {{ level: number, classId: string, classLevel: number, wornSlots?: string[], areaId: string, rarity: string, seed: unknown }} gift
 * @param {Content} content
 */
export const giftItem = ({ level, classId, classLevel, wornSlots = [], areaId, rarity, seed }, content) =>
  randomItem(level, createRng(`${seed}:gift`), content, /** @type {any} */ ({ classId, maxClassLevel: classLevel, rarityId: rarity, filled: new Set(wornSlots), area: content.areasById[areaId] }));
