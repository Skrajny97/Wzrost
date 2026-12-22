// @ts-check
// The place of the brotherhoods (the Bractwa module, behind BROTHERHOODS;
// DECISIONS.md, „Bractwa: Fallout Shelter i relacje jak w Stardew Valley”):
// four open huts, each its guild's home, with the oak between them. A hut
// grows by rooms, floors above and a cellar below, and every room by levels;
// each work takes food and tools of the house's stores, a little wood and
// stone and somebody to build, dearer with every work done here and whoever
// the player is. How the rooms work, for the house, for the player or for
// the wagon, is brotherhood-work.js. The player
// talks to one of them a day, sits with two and gives one gift, and a person's
// hearts grow by it and never fall. A line is said once and never again: on a
// day without a new one nobody has the dots. What is lived through with a
// guild's people makes its bough of the oak grow, and the acorns on the
// boughs open its privileges.
//
// All numbers and names are data/brotherhood-place.json. Pure: the moment,
// the day and the seed are the server's; every function takes the place as
// it is kept and returns a new one.

import { createRng } from './rng.js';
import { HOUR, atHand, backToWork, bunksFree, countedTo, fitOf, inBed, isTired, makes, offersOf, personOf, placeRules, powerOf, roomOf, workDays, workStores, workersOf } from './brotherhood-work.js';

/** @typedef {import('./brotherhood-work.js').Content} Content */
/** @typedef {import('./brotherhood-work.js').Place} Place */
/** @typedef {import('./brotherhood-work.js').PersonRecord} PersonRecord */
/** @typedef {import('./brotherhood-work.js').Levels} Levels */
/** @typedef {import('./brotherhood-work.js').HouseStore} HouseStore */

const rules = placeRules;
/**
 * @param {string} id
 * @param {Content} content
 * @returns {Record<string, any>}
 */
const hutOf = (id, content) => rules(content).huts.find((/** @type {any} */ hut) => hut.id === id);

/**
 * The guild a person is of.
 * @param {string} personId
 * @param {Content} content
 * @returns {string}
 */
const guildOf = (personId, content) => hutOf(personOf(personId, content).hut, content).brotherhood;

// Hearts.

/**
 * The hearts so many points make: heart h needs per × h² points in all.
 * @param {number} points
 * @param {Content} content
 */
export function heartsOf(points, content) {
  const { most, per } = rules(content).hearts;
  return Math.min(most, Math.floor(Math.sqrt(Math.max(0, points) / per) + 1e-9));
}

/**
 * The points a person has at exactly so many hearts.
 * @param {number} hearts
 * @param {Content} content
 */
export const pointsAt = (hearts, content) => rules(content).hearts.per * hearts * hearts;

/**
 * The hearts of a guild's people together, its master among them.
 * @param {Place} place
 * @param {string} guild
 * @param {Content} content
 */
export const guildHearts = (place, guild, content) =>
  Object.entries(place.people).reduce((sum, [id, record]) => sum + (guildOf(id, content) === guild ? heartsOf(record.points, content) : 0), 0);

/**
 * The place with a guild's bough grown by so much.
 * @param {Place} place
 * @param {string} guild
 * @param {number} growth
 * @returns {Place}
 */
const boughGrown = (place, guild, growth) => (growth > 0 ? { ...place, boughs: { ...place.boughs, [guild]: (place.boughs[guild] ?? 0) + growth } } : place);

/**
 * The acorns on each guild's bough, and how many privileges they open
 * together: six of each guild's bough and the six joints, a joint for an
 * acorn of either of its two guilds. A bough grows by every moment with the
 * guild's people, past ten hearts too, by what is built in their hut, by
 * their scenes and by the feasts kept under the oak; an acorn stands at each
 * of the bough's `oak.acorns`, in another place on every bough, so that they
 * come one after another. The oak's very first acorn comes with the first heart,
 * whoever's it is.
 * @param {Place} place
 * @param {Content} content
 */
export function oakOf(place, content) {
  const { oak, huts } = rules(content);
  /** @type {Record<string, number>} */
  const acorns = {};
  for (const { brotherhood } of huts) acorns[brotherhood] = oak.acorns[brotherhood].filter((/** @type {number} */ at) => at <= (place.boughs[brotherhood] ?? 0)).length;
  if (Object.values(acorns).every((count) => count === 0)) {
    const first = huts.find((/** @type {any} */ hut) => guildHearts(place, hut.brotherhood, content) >= oak.first);
    if (first) acorns[first.brotherhood] = 1;
  }
  // What the boughs do not take is for the joints, each guild's spare acorns
  // to a joint it shares.
  const own = Object.values(acorns).reduce((sum, count) => sum + Math.min(count, oak.leavesPerGuild), 0);
  /** @type {Record<string, number>} */
  const spare = Object.fromEntries(Object.entries(acorns).map(([id, count]) => [id, Math.max(0, count - oak.leavesPerGuild)]));
  let joints = 0;
  for (const pair of oak.joints) {
    const giver = pair.filter((/** @type {string} */ id) => spare[id] > 0).sort((/** @type {string} */ a, /** @type {string} */ b) => spare[b] - spare[a])[0];
    if (giver) {
      spare[giver] -= 1;
      joints += 1;
    }
  }
  return { acorns, privileges: own + joints, most: huts.length * oak.leavesPerGuild + oak.joints.length };
}

/**
 * The old feast kept on a day of the year (`today` is month-day), or
 * nothing: each has some days, so nobody misses it for an evening away.
 * @param {string} today
 * @param {Content} content
 * @returns {Record<string, any> | null}
 */
export const feastOn = (today, content) => rules(content).feasts.find((/** @type {any} */ feast) => feast.from <= today && today <= feast.until) ?? null;

/**
 * The place with today's feast kept under the oak, or null where there is
 * none or it was kept this year: every bough grows by it.
 * @param {Place} place
 * @param {{ day: string, today: string }} options The narrator's day (its first four signs the year) and the month-day.
 * @param {Content} content
 * @returns {Place | null}
 */
export function keepFeast(place, { day, today }, content) {
  const feast = feastOn(today, content);
  const year = day.slice(0, 4);
  if (!feast || place.feasts[feast.id] === year) return null;
  const next = { ...place, feasts: { ...place.feasts, [feast.id]: year } };
  return rules(content).huts.reduce((/** @type {Place} */ one, /** @type {any} */ hut) => boughGrown(one, hut.brotherhood, rules(content).oak.feast), next);
}

// The beginning.

/**
 * The place on its first day: a room in each hut with its master, and those
 * who come at once, with a little in the house's stores. The Kuchnia and the
 * Kuźnia begin with the house, the Zielnik and the Kantor with the player.
 * Who has a standing with a guild already starts with some hearts of its
 * master (`from`, by the standing's place from Obcy), and from Stały klient
 * on (`oak.standing`) that guild's bough with its first acorn.
 * @param {{ now: number, day: string, levels: Levels, seed: string, standings?: Record<string, number> }} options The standing's index in each brotherhood.
 * @param {Content} content
 * @returns {Place}
 */
export function startPlace({ now, day, levels, seed, standings = {} }, content) {
  const { huts, people, oak, house } = rules(content);
  /** @type {Place} */
  const place = { at: hourBefore(now), rooms: {}, people: {}, stores: { food: house.food.first, tools: house.tools.first, medicine: house.medicine.first }, lack: {}, wagon: { load: 0, back: 'timber', until: null, comes: null }, sites: [], weekly: {}, works: 0, boughs: {}, feasts: {}, day: { id: day, talks: [], sat: [], gifts: 0, scenes: 0 } };
  for (const hut of huts) {
    const [make = null] = offersOf(hut.first, { roomLevel: 1, levels, week: 0, seed }, content);
    place.rooms[hut.first] = { level: 1, aim: hut.aim, make, told: true, piles: {}, gathered: now, round: 0 };
    const hearts = oak.from[Math.min(standings[hut.brotherhood] ?? 0, oak.from.length - 1)];
    place.people[hut.master] = { room: hut.first, points: pointsAt(hearts, content), tired: 0 };
    place.boughs[hut.brotherhood] = (standings[hut.brotherhood] ?? 0) >= oak.standing ? oak.acorns[hut.brotherhood][0] : 0;
  }
  for (const person of people) if (!person.master && person.after === 0) place.people[person.id] = { room: hutOf(person.hut, content).first, points: 0, tired: 0 };
  return place;
}
const hourBefore = (/** @type {number} */ now) => Math.floor(now / HOUR) * HOUR;

// Who goes where. The place is always counted up to now first (placeAt).

/** @typedef {{ mark: number, own: boolean, friend: string | null, quarrel: string | null, leaves: string | null, bed?: true }} Prospect */

/**
 * How a person would do in a room, as the page marks it while they are
 * carried: `mark` is 2 in their own trade, 0 elsewhere, one more beside a
 * friend and one less beside somebody they have quarrelled with (from -1 to
 * 2); `leaves` is who would make place for them in a full room. A bedroom
 * (`bed`) is marked for the tired. Null where they cannot go: a master, a
 * room without work or a free bunk, and anybody who sleeps or builds.
 * @param {Place} place
 * @param {string} personId
 * @param {string} roomId
 * @param {Content} content
 * @returns {Prospect | null}
 */
export function prospectOf(place, personId, roomId, content) {
  const record = place.rooms[roomId];
  if (!record || !place.people[personId] || personOf(personId, content).master || !atHand(place, personId)) return null;
  const room = roomOf(roomId, content);
  if (room.powers?.beds) return bunksFree(place, roomId, content) > 0 ? { mark: isTired(place, personId, content) ? 2 : 0, own: false, friend: null, quarrel: null, leaves: null, bed: true } : null;
  if (room.trades.length === 0) return null;
  const inside = workersOf(place, roomId).filter((id) => id !== personId);
  if (inside.length < rules(content).work.places[record.level - 1]) return { ...lookedAt(personId, roomId, inside, content), leaves: null };
  const leaves = inside
    .filter((id) => !personOf(id, content).master)
    .map((id) => ({ id, mark: lookedAt(id, roomId, inside.filter((other) => other !== id), content).mark }))
    .reduce((/** @type {{ id: string, mark: number } | null} */ worst, each) => (worst && worst.mark <= each.mark ? worst : each), null);
  if (!leaves) return null;
  return { ...lookedAt(personId, roomId, inside.filter((id) => id !== leaves.id), content), leaves: leaves.id };
}

/**
 * How a person does in a room beside the given others.
 * @param {string} personId
 * @param {string} roomId
 * @param {string[]} beside
 * @param {Content} content
 */
function lookedAt(personId, roomId, beside, content) {
  const person = personOf(personId, content);
  const first = (/** @type {'friends' | 'quarrels'} */ what) => beside.find((id) => person[what].includes(id) || personOf(id, content)[what].includes(personId)) ?? null;
  const own = fitOf(personId, roomId, content) === rules(content).work.own;
  const friend = first('friends');
  const quarrel = first('quarrels');
  return { mark: Math.max(-1, Math.min(2, (own ? 2 : 0) + (friend ? 1 : 0) - (quarrel ? 1 : 0))), own, friend, quarrel };
}

/**
 * The place with a person moved by the player, or null where they cannot
 * go. To a bedroom: they sleep, and one who was tired likes the player for
 * it. To a full room: the one who does worst there (`leaves`) takes the room
 * the mover came from, or waits under the oak when they came from there. To
 * the place of somebody asleep or building: they stand in and go back once
 * the other returns (`from`).
 * @param {Place} place
 * @param {string} personId
 * @param {string} roomId
 * @param {Content} content
 * @returns {Place | null}
 */
export function moveTo(place, personId, roomId, content) {
  const prospect = prospectOf(place, personId, roomId, content);
  if (!prospect) return null;
  if (prospect.bed) {
    const { points } = rules(content).care;
    const slept = inBed(place, personId, content, roomId);
    return isTired(place, personId, content) ? boughGrown({ ...slept, people: { ...slept.people, [personId]: { ...grown(slept, personId, points, content) } } }, guildOf(personId, content), points) : slept;
  }
  const { from, ...one } = place.people[personId];
  if (one.room === roomId) return place;
  const { leaves } = prospect;
  if (leaves) {
    const { from: other, ...worst } = place.people[leaves];
    return { ...place, people: { ...place.people, [personId]: { ...one, room: roomId, placed: true }, [leaves]: { ...worst, room: one.room, placed: true } } };
  }
  const taken = Object.keys(place.people).filter((id) => id !== personId && place.people[id].room === roomId).length >= rules(content).work.places[place.rooms[roomId].level - 1];
  const home = from !== undefined ? from : one.room;
  return { ...place, people: { ...place.people, [personId]: { ...one, room: roomId, placed: true, ...(taken && home !== roomId && { from: home }) } } };
}

// Once a week.

/**
 * The place after a supper for everybody (the Kuchnia's third level): a
 * portion or two each, and nobody awake is tired any more. Null where it
 * cannot be: not built, had this week already, or too little food.
 * @param {Place} place
 * @param {number} week
 * @param {Content} content
 * @returns {Place | null}
 */
export function haveSupper(place, week, content) {
  const food = Object.keys(place.people).length * rules(content).weekly.supperFood;
  if (!powerOf(place, 'supper', content) || place.weekly.supper === week || place.stores.food < food) return null;
  return { ...place, weekly: { ...place.weekly, supper: week }, stores: { ...place.stores, food: place.stores.food - food }, people: Object.fromEntries(Object.entries(place.people).map(([id, one]) => [id, one.asleep ? one : { ...one, tired: 0 }])) };
}

/**
 * The place with one tired person on their feet again by the Warzelnia's
 * brew (its second level), or null where it cannot be.
 * @param {Place} place
 * @param {string} personId
 * @param {number} week
 * @param {Content} content
 * @returns {Place | null}
 */
export function giveBrew(place, personId, week, content) {
  if (!place.people[personId] || !powerOf(place, 'brew', content) || place.weekly.brew === week || !isTired(place, personId, content) || !atHand(place, personId)) return null;
  return { ...place, weekly: { ...place.weekly, brew: week }, people: { ...place.people, [personId]: { ...place.people[personId], tired: 0 } } };
}

/**
 * The place with food of the player's Spiżarnia put in the house's: a crop,
 * a fish or a dish, each so many portions; null where it takes none.
 * @param {Place} place
 * @param {{ kind: string, count: number }} food
 * @param {number} most The most it holds.
 * @param {Content} content
 * @returns {Place | null}
 */
export function feedHouse(place, { kind, count }, most, content) {
  const { portions } = rules(content).house.food;
  if (!portions[kind] || count < 1 || place.stores.food >= most) return null;
  return { ...place, stores: { ...place.stores, food: Math.min(most, place.stores.food + portions[kind] * count) } };
}

// The huts grow.

/**
 * How many works can go on at once: one, two with the Warsztat full grown.
 * @param {Place} place
 * @param {Content} content
 */
export const sitesMost = (place, content) => 1 + powerOf(place, 'moreSites', content);

/**
 * What can be built now: in each hut the next floor and, after enough works,
 * the cellar, and the next level of each room that has one; not what is
 * being built already.
 * @param {Place} place
 * @param {Content} content
 * @returns {{ room: string, level: number }[]}
 */
export function buildable(place, content) {
  const { huts, rooms, levels, cellarAfter } = rules(content);
  const busy = new Set(place.sites.map((site) => site.room));
  /** @type {{ room: string, level: number }[]} */
  const list = [];
  for (const hut of huts) {
    const own = rooms.filter((/** @type {any} */ room) => room.hut === hut.id);
    const floor = own.find((/** @type {any} */ room) => room.at === 'floor' && !place.rooms[room.id]);
    if (floor) list.push({ room: floor.id, level: 1 });
    if (place.works >= cellarAfter) for (const room of own) if (room.at === 'cellar' && !place.rooms[room.id]) list.push({ room: room.id, level: 1 });
  }
  for (const [room, record] of Object.entries(place.rooms)) if (record.level < levels) list.push({ room, level: record.level + 1 });
  return list.filter(({ room }) => !busy.has(room));
}

/**
 * What the next work takes, the same for every character and dearer with
 * each work done or begun here: food and tools of the house, worth so many
 * days of one person's work, a little wood and stone, less with the
 * Warsztat; and the hours.
 * @param {Place} place
 * @param {Content} content
 * @returns {{ stores: Partial<Record<HouseStore, number>>, resources: Record<string, number>, hours: number }}
 */
export function workCost(place, content) {
  const { build } = rules(content);
  const days = workDays(place, content);
  return {
    stores: workStores(place, content),
    resources: Object.fromEntries(Object.entries(build.resources).map(([id, count]) => [id, Math.max(10, Math.round((days * Number(count)) / 10) * 10)])),
    hours: Math.ceil(Math.min(build.hours.most, build.hours.first + build.hours.step * (place.works + place.sites.length)) * (1 - powerOf(place, 'buildFaster', content))),
  };
}

/**
 * Who could build, the one whose own work suffers least by it first: anybody
 * but the masters who is at hand.
 * @param {Place} place
 * @param {Content} content
 * @returns {string[]}
 */
export function buildersFor(place, content) {
  const { minutes } = rules(content).work;
  const loses = (/** @type {string} */ id) => {
    const { room } = place.people[id];
    return room ? minutes[place.rooms[room].level - 1] * fitOf(id, room, content) : 0;
  };
  return Object.keys(place.people).filter((id) => !personOf(id, content).master && atHand(place, id)).sort((a, b) => loses(a) - loses(b));
}

/**
 * The place with a work begun by somebody, the house's stores paid, or null
 * where it cannot be: too many under way, not to be built yet, nobody at
 * hand, or too little in the stores. The wood and stone are the server's to
 * take.
 * @param {Place} place
 * @param {string} roomId
 * @param {string} by
 * @param {Content} content
 * @returns {Place | null}
 */
export function beginWork(place, roomId, by, content) {
  const next = place.sites.length < sitesMost(place, content) && buildable(place, content).find((one) => one.room === roomId);
  if (!next || !buildersFor(place, content).includes(by)) return null;
  const { stores, hours } = workCost(place, content);
  if (Object.entries(stores).some(([id, count]) => place.stores[/** @type {HouseStore} */ (id)] < count)) return null;
  const left = { ...place.stores };
  for (const [id, count] of Object.entries(stores)) left[/** @type {HouseStore} */ (id)] -= count;
  return { ...place, stores: left, sites: [...place.sites, { ...next, until: place.at + hours * HOUR, by }] };
}

/**
 * The works that are over at the hour the place is at: the room stands or
 * has grown, its guild's bough with it, and who built goes back to work. A
 * new room works for the house till the player says otherwise.
 * @param {Content} content
 * @returns {(place: Place) => Place}
 */
const worksEnd = (content) => (place) => {
  let next = place;
  for (const site of place.sites.filter((one) => one.until <= place.at)) {
    const old = next.rooms[site.room];
    next = { ...next, works: next.works + 1, sites: next.sites.filter((one) => one !== site), rooms: { ...next.rooms, [site.room]: old ? { ...old, level: site.level } : { level: 1, aim: 'house', make: null, told: !makes(site.room, content), piles: {}, gathered: site.until, round: 0 } } };
    next = boughGrown(next, hutOf(roomOf(site.room, content).hut, content).brotherhood, rules(content).oak.work);
    if (next.people[site.by]) next = backToWork(next, site.by, content);
  }
  return next;
};

/**
 * The place as it is at `now`: every hour counted (brotherhood-work.js), the
 * works finished, those away back home, and whoever comes to live there: one
 * a day at most, in the data's order, once enough works are done and their
 * hut has a bed.
 * @param {Place} place
 * @param {{ now: number, day: string }} options
 * @param {Content} content
 * @returns {Place}
 */
export function placeAt(place, { now, day }, content) {
  let next = countedTo(place, now, content, worksEnd(content));
  for (const [id, one] of Object.entries(next.people)) {
    if (!one.away || one.away > now) continue;
    const { away, ...home } = one;
    next = { ...next, people: { ...next.people, [id]: home } };
  }
  if (next.day.id !== day) {
    next = { ...next, day: { id: day, talks: [], sat: [], gifts: 0, scenes: 0 } };
    const guest = rules(content).people.find((/** @type {any} */ person) => !next.people[person.id] && person.after <= next.works && bedsFree(next, person.hut, content) > 0);
    if (guest) next = { ...next, people: { ...next.people, [guest.id]: { room: null, points: 0, tired: 0 } } };
  }
  return next;
}

/**
 * The beds free in a hut for somebody new: two in its first room and the
 * Izba's own.
 * @param {Place} place
 * @param {string} hutId
 * @param {Content} content
 */
export function bedsFree(place, hutId, content) {
  const { rooms, bedsAtFirst } = rules(content);
  const beds = rooms.find((/** @type {any} */ room) => room.hut === hutId && room.powers?.beds);
  const record = beds && place.rooms[beds.id];
  const taken = Object.keys(place.people).filter((id) => personOf(id, content).hut === hutId).length;
  return bedsAtFirst + (record ? beds.powers.beds[record.level - 1] : 0) - taken;
}

// Talks, gifts and scenes.

/**
 * Who has something new to say today (the three dots over them): of those in
 * `fresh`, whom a line never said yet waits for, the one spoken to the
 * longest ago, among equals by the day's seed. Nobody on a day without a new
 * line: a line is said once and never comes back.
 * @param {Place} place
 * @param {{ day: string, seed: string, fresh: string[] }} options
 * @param {Content} content
 * @returns {string[]}
 */
export function talkers(place, { day, seed, fresh }, content) {
  const rng = createRng(`${seed}:talk:${day}`);
  const spoken = place.day.id === day ? place.day.talks : [];
  return Object.entries(place.people)
    .map(([id, one]) => ({ id, last: one.talked ?? '', order: rng.next() }))
    .filter(({ id }) => fresh.includes(id) && !spoken.includes(id))
    .sort((a, b) => (a.last < b.last ? -1 : a.last > b.last ? 1 : a.order - b.order))
    .slice(0, Math.max(0, rules(content).talk.perDay - spoken.length))
    .map(({ id }) => id);
}

/**
 * @param {Place} place
 * @param {string} personId
 * @param {number} points
 * @param {Content} content
 * @returns {PersonRecord}
 */
const grown = (place, personId, points, content) => ({ ...place.people[personId], points: Math.min(pointsAt(rules(content).hearts.most, content), place.people[personId].points + points) });

/**
 * The place after a talk with somebody who had something to say, or null.
 * @param {Place} place
 * @param {string} personId
 * @param {{ day: string, seed: string, fresh: string[] }} options
 * @param {Content} content
 * @returns {Place | null}
 */
export function talkTo(place, personId, options, content) {
  const { day } = options;
  if (place.day.id !== day || !talkers(place, options, content).includes(personId)) return null;
  const { points } = rules(content).talk;
  return boughGrown({ ...place, people: { ...place.people, [personId]: { ...grown(place, personId, points, content), talked: day } }, day: { ...place.day, talks: [...place.day.talks, personId] } }, guildOf(personId, content), points);
}

/**
 * The place after the player has sat with somebody for a while, without a
 * word: so many a day, each person once, whomever the player likes.
 * @param {Place} place
 * @param {string} personId
 * @param {{ day: string }} options
 * @param {Content} content
 * @returns {Place | null}
 */
export function sitWith(place, personId, { day }, content) {
  const { company } = rules(content);
  if (!place.people[personId] || place.people[personId].away || place.day.id !== day || place.day.sat.includes(personId) || place.day.sat.length >= company.perDay) return null;
  return boughGrown({ ...place, people: { ...place.people, [personId]: { ...grown(place, personId, company.points, content), sat: day } }, day: { ...place.day, sat: [...place.day.sat, personId] } }, guildOf(personId, content), company.points);
}

/**
 * How a person takes a good: loved, disliked, liked where it is of their own
 * trade, or like any other.
 * @param {string} personId
 * @param {{ kind: string, key: string }} good
 * @param {Content} content
 */
export function tasteOf(personId, { kind, key }, content) {
  const person = personOf(personId, content);
  if (person.loves.includes(key)) return 'loved';
  if (person.dislikes.includes(key)) return 'disliked';
  return rules(content).rooms.some((/** @type {any} */ room) => room.kind === kind && room.trades.includes(person.trade)) ? 'liked' : 'other';
}

/**
 * The place after a gift, with how it was taken, which the player knows from
 * then on; null when the day's gift is given already. On the person's
 * birthday (`today` is month-day) it counts double.
 * @param {Place} place
 * @param {string} personId
 * @param {{ kind: string, key: string }} good
 * @param {{ day: string, today?: string }} options
 * @param {Content} content
 * @returns {{ place: Place, taste: string } | null}
 */
export function giveTo(place, personId, good, { day, today = '' }, content) {
  const { gift } = rules(content);
  if (!place.people[personId] || place.day.id !== day || place.day.gifts >= gift.perDay) return null;
  const taste = tasteOf(personId, good, content);
  const points = gift.points[taste] * (personOf(personId, content).birthday === today ? gift.birthday : 1);
  const record = grown(place, personId, points, content);
  const next = { ...place, people: { ...place.people, [personId]: { ...record, known: { ...record.known, [good.key]: taste } } }, day: { ...place.day, gifts: place.day.gifts + 1 } };
  return { taste, place: boughGrown(next, guildOf(personId, content), points) };
}

/**
 * Whether a person's next scene waits: they have the hearts for it, and the
 * scenes before it are behind the player. A master's scenes are the seven
 * chapters of the tale (settlement.json brotherhoodsModule.masters).
 * @param {Place} place
 * @param {string} personId
 * @param {Content} content
 */
export function sceneWaits(place, personId, content) {
  const one = place.people[personId];
  const at = one && personOf(personId, content).scenesAt[one.choices?.length ?? 0];
  return at !== undefined && heartsOf(one.points, content) >= at;
}

/**
 * The place with a scene's choice made and kept for good, or null: one scene
 * a day. No choice is worth more than another, and a master's chapter has
 * none (0).
 * @param {Place} place
 * @param {string} personId
 * @param {number} choice
 * @param {Content} content
 * @returns {Place | null}
 */
export function chooseInScene(place, personId, choice, content) {
  const { scene } = rules(content);
  if (!sceneWaits(place, personId, content) || place.day.scenes >= scene.perDay || !(personOf(personId, content).master ? [0] : [0, 1, 2]).includes(choice)) return null;
  const record = grown(place, personId, scene.points, content);
  const next = { ...place, people: { ...place.people, [personId]: { ...record, choices: [...(record.choices ?? []), choice] } }, day: { ...place.day, scenes: place.day.scenes + 1 } };
  return boughGrown(next, guildOf(personId, content), rules(content).oak.scene);
}

/**
 * The place with a person gone into the lands for some hours, or null: one
 * at a time, never a master. They bring what `away.minutes` of work of their
 * hut's first room is worth (the server gives it when they are back).
 * @param {Place} place
 * @param {string} personId
 * @param {number} now
 * @param {Content} content
 * @returns {Place | null}
 */
export function sendToLands(place, personId, now, content) {
  if (!place.people[personId] || personOf(personId, content).master || !atHand(place, personId) || Object.values(place.people).some((one) => one.away)) return null;
  return { ...place, people: { ...place.people, [personId]: { ...place.people[personId], away: now + rules(content).away.hours * HOUR } } };
}
