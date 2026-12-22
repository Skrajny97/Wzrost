// @ts-check
// The place of the brotherhoods (the Bractwa module, behind BROTHERHOODS;
// DECISIONS.md, „Bractwa: Fallout Shelter i relacje jak w Stardew Valley”):
// four open huts, each its guild's home, with the oak between them. A hut
// grows by rooms, floors above and a cellar below, and every room by levels;
// each work costs the camp's resources and some goods of the hut's trade and
// takes hours. People live in the huts: whom the player sends to a room
// works there and the room fills with goods of its kind, up to a day's
// worth, so a day away loses that day's goods and nothing else. The player
// talks to one of them a day, sits with two and gives one gift, and a person's
// hearts grow by it and never fall. A line is said once and never again: on a
// day without a new one nobody has the dots. What is lived through with a
// guild's people makes its bough of the oak grow, and the acorns on the
// boughs open its privileges.
//
// All numbers and names are data/brotherhood-place.json. Pure: the moment,
// the day and the seed are the server's; every function takes the place as
// it is kept and returns a new one.

import { stackKey } from './crafting.js';
import { goodPrice } from './settlement.js';
import { explorationGold } from './mining.js';
import { createRng } from './rng.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ level: number, since: number, kept: number, gathered: number, round: number }} RoomRecord A room's level, the moment it was last counted at and the minutes of work kept till then; when it was last gathered and how many times, which is what its next goods hang on. */
/** @typedef {{ room: string | null, points: number, talked?: string, sat?: string, choices?: number[], known?: Record<string, string>, away?: number, placed?: boolean }} PersonRecord `placed`: the player has already given them a room, or taken one from them. */
/**
 * @typedef {object} Place
 * @property {Record<string, RoomRecord>} rooms
 * @property {Record<string, PersonRecord>} people
 * @property {{ portions: number, at: number }} pot
 * @property {{ room: string, level: number, until: number } | null} site The one work under way.
 * @property {number} works The works finished.
 * @property {Record<string, number>} boughs How far each guild's bough of the oak has grown.
 * @property {Record<string, string>} feasts The year each old feast was last kept under the oak.
 * @property {{ id: string, talks: string[], sat: string[], gifts: number, scenes: number }} day What was done on the narrator's day `id`.
 */
/** @typedef {{ kind: string, key: string, count: number }} Good */

const HOUR = 3600000;
const DAY = 24 * HOUR;

/**
 * The place's data, or nothing where the module is not there.
 * @param {Content} content
 * @returns {Record<string, any>}
 */
const rules = (content) => content.brotherhoodPlace;
/**
 * @param {string} id
 * @param {Content} content
 * @returns {Record<string, any>}
 */
export const roomOf = (id, content) => rules(content).rooms.find((/** @type {any} */ room) => room.id === id);
/**
 * @param {string} id
 * @param {Content} content
 * @returns {Record<string, any>}
 */
export const personOf = (id, content) => rules(content).people.find((/** @type {any} */ person) => person.id === id);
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
 * who come at once. Who has a standing with a guild already starts with some
 * hearts of its master (`from`, by the standing's place from Obcy), and from
 * Stały klient on (`oak.standing`) that guild's bough with its first acorn.
 * @param {{ now: number, day: string, standings?: Record<string, number> }} options The standing's index in each brotherhood.
 * @param {Content} content
 * @returns {Place}
 */
export function startPlace({ now, day, standings = {} }, content) {
  const { huts, people, oak } = rules(content);
  /** @type {Place} */
  const place = { rooms: {}, people: {}, pot: { portions: 0, at: now }, site: null, works: 0, boughs: {}, feasts: {}, day: { id: day, talks: [], sat: [], gifts: 0, scenes: 0 } };
  for (const hut of huts) {
    place.rooms[hut.first] = { level: 1, since: now, kept: 0, gathered: now, round: 0 };
    const hearts = oak.from[Math.min(standings[hut.brotherhood] ?? 0, oak.from.length - 1)];
    place.people[hut.master] = { room: hut.first, points: pointsAt(hearts, content) };
    place.boughs[hut.brotherhood] = (standings[hut.brotherhood] ?? 0) >= oak.standing ? oak.acorns[hut.brotherhood][0] : 0;
  }
  for (const person of people) if (!person.master && person.after === 0) place.people[person.id] = { room: hutOf(person.hut, content).first, points: 0 };
  return place;
}

// Who works where, and how.

/**
 * The people at work in a room: those sent there who are not away.
 * @param {Place} place
 * @param {string} roomId
 * @returns {string[]}
 */
export const workersOf = (place, roomId) => Object.keys(place.people).filter((id) => place.people[id].room === roomId && !place.people[id].away);

/**
 * How well a person does in a room: `own` where it is their trade, `other`
 * anywhere else.
 * @param {string} personId
 * @param {string} roomId
 * @param {Content} content
 * @returns {number}
 */
export const fitOf = (personId, roomId, content) => (roomOf(roomId, content).trades.includes(personOf(personId, content).trade) ? rules(content).work.own : rules(content).work.other);

/**
 * What a level of a room that is not goods adds (mood, storeHours, cheaper):
 * nothing before it is built, and nothing where it needs hands and has none.
 * @param {Place} place
 * @param {string} what
 * @param {Content} content
 * @returns {number}
 */
function roomGives(place, what, content) {
  const room = rules(content).rooms.find((/** @type {any} */ one) => one.gives[what]);
  const record = room && place.rooms[room.id];
  if (!record || (room.trades.length > 0 && workersOf(place, room.id).length === 0)) return 0;
  return room.gives[what][record.level - 1];
}

/**
 * A person's mood: fed or hungry, the Browar's drink, and who sits in the
 * same room, friends and those they have quarrelled with.
 * @param {Place} place
 * @param {string} personId
 * @param {boolean} fed
 * @param {Content} content
 */
export function moodOf(place, personId, fed, content) {
  const { mood } = rules(content);
  const person = personOf(personId, content);
  const { room } = place.people[personId];
  const beside = room ? workersOf(place, room).filter((id) => id !== personId) : [];
  const friends = beside.filter((id) => person.friends.includes(id) || personOf(id, content).friends.includes(personId)).length;
  const quarrels = beside.filter((id) => person.quarrels.includes(id) || personOf(id, content).quarrels.includes(personId)).length;
  const value = 1 + (fed ? 0 : mood.hungry) + roomGives(place, 'mood', content) + friends * mood.friend + quarrels * mood.quarrel;
  return Math.min(mood.most, Math.max(mood.least, value));
}

/**
 * The minutes of the player's own work a room does in a day.
 * @param {Place} place
 * @param {string} roomId
 * @param {boolean} fed
 * @param {Content} content
 */
export function minutesPerDay(place, roomId, fed, content) {
  const record = place.rooms[roomId];
  if (!record || !roomOf(roomId, content).gives.kind) return 0;
  const { minutes } = rules(content).work;
  return workersOf(place, roomId).reduce((sum, id) => sum + minutes[record.level - 1] * fitOf(id, roomId, content) * moodOf(place, id, fed, content), 0);
}

/**
 * The hours a room gathers before it is full, longer with the Spichlerz.
 * @param {Place} place
 * @param {Content} content
 */
export const fillHours = (place, content) => rules(content).work.fillHours + roomGives(place, 'storeHours', content);

/**
 * The moment the pot is empty: everybody there eats a portion a day.
 * @param {Place} place
 */
export const fedUntil = (place) => place.pot.at + (place.pot.portions / Math.max(1, Object.keys(place.people).length)) * DAY;

/**
 * The minutes of work waiting in a room at a moment.
 * @param {Place} place
 * @param {string} roomId
 * @param {number} now
 * @param {Content} content
 */
export function minutesWaiting(place, roomId, now, content) {
  const record = place.rooms[roomId];
  if (!record) return 0;
  const fed = Math.max(0, Math.min(now, fedUntil(place)) - record.since) / DAY;
  const hungry = Math.max(0, now - record.since) / DAY - fed;
  const full = minutesPerDay(place, roomId, true, content);
  const work = record.kept + fed * full + hungry * minutesPerDay(place, roomId, false, content);
  // What was kept before a change is not lost by it, however little the room does now.
  return Math.max(Math.min(record.kept, work), Math.min(work, (full * fillHours(place, content)) / 24));
}

/**
 * The place with every room counted up to `now`: before anything that
 * changes how the rooms work (a move, a new level, the pot, a new hand).
 * @param {Place} place
 * @param {number} now
 * @param {Content} content
 * @returns {Place}
 */
export function settledPlace(place, now, content) {
  const eaten = (Math.max(0, now - place.pot.at) / DAY) * Object.keys(place.people).length;
  return {
    ...place,
    rooms: Object.fromEntries(Object.entries(place.rooms).map(([id, record]) => [id, { ...record, since: now, kept: minutesWaiting(place, id, now, content) }])),
    pot: { portions: Math.max(0, place.pot.portions - eaten), at: now },
  };
}

/**
 * The place with a person sent to a room, or null where there is no room for
 * them. A master stays in the hut's first room.
 * @param {Place} place
 * @param {string} personId
 * @param {string} roomId
 * @param {number} now
 * @param {Content} content
 * @returns {Place | null}
 */
export function sendTo(place, personId, roomId, now, content) {
  const record = place.rooms[roomId];
  const room = roomOf(roomId, content);
  if (!record || !place.people[personId] || personOf(personId, content).master || room.trades.length === 0) return null;
  if (place.people[personId].room !== roomId && Object.values(place.people).filter((one) => one.room === roomId).length >= rules(content).work.places[record.level - 1]) return null;
  const next = settledPlace(place, now, content);
  return { ...next, people: { ...next.people, [personId]: { ...next.people[personId], room: roomId, placed: true } } };
}

/**
 * The place with a person moved to a room by the player: where it is full,
 * the one who does worst there (`leaves` of `prospectOf`) takes the room the
 * mover came from, or waits under the oak when they came from there. Null
 * where the person cannot go.
 * @param {Place} place
 * @param {string} personId
 * @param {string} roomId
 * @param {number} now
 * @param {Content} content
 * @returns {Place | null}
 */
export function moveTo(place, personId, roomId, now, content) {
  const leaves = prospectOf(place, personId, roomId, content)?.leaves;
  if (!leaves || place.people[personId].room === roomId) return sendTo(place, personId, roomId, now, content);
  const next = settledPlace(place, now, content);
  const { room } = next.people[personId];
  return { ...next, people: { ...next.people, [personId]: { ...next.people[personId], room: roomId, placed: true }, [leaves]: { ...next.people[leaves], room, placed: true } } };
}

/** @typedef {{ mark: number, own: boolean, friend: string | null, quarrel: string | null, leaves: string | null }} Prospect */

/**
 * How a person would do in a room, as the page marks it while they are
 * carried: `mark` is 2 in their own trade, 0 elsewhere, one more beside a
 * friend and one less beside somebody they have quarrelled with (from -1 to
 * 2); `leaves` is who would make place for them in a full room. Null where
 * they cannot go: a master, a room without work.
 * @param {Place} place
 * @param {string} personId
 * @param {string} roomId
 * @param {Content} content
 * @returns {Prospect | null}
 */
export function prospectOf(place, personId, roomId, content) {
  const record = place.rooms[roomId];
  if (!record || !place.people[personId] || personOf(personId, content).master || roomOf(roomId, content).trades.length === 0) return null;
  const inside = Object.keys(place.people).filter((id) => id !== personId && place.people[id].room === roomId);
  const one = lookedAt(personId, roomId, inside, content);
  if (inside.length < rules(content).work.places[record.level - 1]) return { ...one, leaves: null };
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

// The rooms' goods.

/**
 * The goods so many minutes of a room's work bring a character of `level`:
 * gold as it is, the others pieces of one good the character already knows,
 * of the `newest`, worth as much at the scrapper's price. A part of a piece
 * comes by a chance fixed with the seed, so nothing is lost on rounding, and
 * with more minutes the same seed gives the same good and never fewer.
 * @param {{ kind: string, minutes: number, level: number, seed: string }} options
 * @param {Content} content
 * @returns {Good[]}
 */
export function goodsOf({ kind, minutes, level, seed }, content) {
  const { worth, newest } = rules(content);
  const gold = (minutes / 60) * worth[kind] * explorationGold(level, content);
  if (gold <= 0) return [];
  if (kind === 'gold') return [{ kind, key: 'gold', count: Math.round(gold) }];
  const rng = createRng(`${seed}:place:${kind}`);
  const known = knownKeys(kind, level, content).slice(-newest);
  const key = rng.pick(known);
  const count = Math.floor(gold / goodPrice({ kind, key }, content, level) + rng.next());
  return count > 0 ? [{ kind, key, count }] : [];
}

/**
 * The goods of a kind a character of `level` knows, the newest last.
 * @param {string} kind
 * @param {number} level
 * @param {Content} content
 * @returns {string[]}
 */
export function knownKeys(kind, level, content) {
  if (kind === 'material') return ['common', 'rare', ...(level >= 40 ? ['unique'] : [])].map((rarity) => stackKey(content.materials[0].id, rarity));
  if (kind === 'part') return content.parts.slice(0, level >= 60 ? 3 : 2).map((/** @type {{ id: string }} */ part) => part.id);
  /** @type {Record<string, string>} */
  const lists = { herb: 'herbs', fish: 'fish', crop: 'crops', dish: 'dishes', potion: 'potions', mineral: 'minerals' };
  return [...content[lists[kind]]].sort((a, b) => a.level - b.level).filter((good) => good.level <= level).map((good) => good.id);
}

/**
 * „Zbierz”: the goods waiting in a room and the place with it empty, or null
 * where there is nothing yet.
 * @param {Place} place
 * @param {string} roomId
 * @param {{ now: number, level: number, seed: string }} options
 * @param {Content} content
 * @returns {{ place: Place, goods: Good[], minutes: number } | null}
 */
export function gatherRoom(place, roomId, { now, level, seed }, content) {
  const { kind } = roomOf(roomId, content).gives;
  const minutes = minutesWaiting(place, roomId, now, content);
  if (!kind || minutes < 1) return null;
  return { place: { ...place, rooms: { ...place.rooms, [roomId]: { ...place.rooms[roomId], since: now, kept: 0, gathered: now, round: place.rooms[roomId].round + 1 } } }, goods: goodsOf({ kind, minutes, level, seed }, content), minutes };
}

/**
 * The place with food put in the pot: a crop, a fish or a dish, each so many
 * portions; null where the pot does not take it or is full.
 * @param {Place} place
 * @param {{ kind: string, count: number }} food
 * @param {number} now
 * @param {Content} content
 * @returns {Place | null}
 */
export function feedPot(place, { kind, count }, now, content) {
  const { most, portions } = rules(content).pot;
  if (!portions[kind] || count < 1) return null;
  const next = settledPlace(place, now, content);
  if (next.pot.portions >= most) return null;
  return { ...next, pot: { portions: Math.min(most, next.pot.portions + portions[kind] * count), at: now } };
}

// The huts grow.

/**
 * What can be built now: in each hut the next floor and, after enough works,
 * the cellar, and the next level of each room that has one.
 * @param {Place} place
 * @param {Content} content
 * @returns {{ room: string, level: number }[]}
 */
export function buildable(place, content) {
  const { huts, rooms, levels, cellarAfter } = rules(content);
  /** @type {{ room: string, level: number }[]} */
  const list = [];
  for (const hut of huts) {
    const own = rooms.filter((/** @type {any} */ room) => room.hut === hut.id);
    const floor = own.find((/** @type {any} */ room) => room.at === 'floor' && !place.rooms[room.id]);
    if (floor) list.push({ room: floor.id, level: 1 });
    if (place.works >= cellarAfter) for (const room of own) if (room.at === 'cellar' && !place.rooms[room.id]) list.push({ room: room.id, level: 1 });
  }
  for (const [room, record] of Object.entries(place.rooms)) if (record.level < levels) list.push({ room, level: record.level + 1 });
  return list;
}

/**
 * What the next work costs a character of `level`: the camp's resources and
 * some goods of the hut's trade, dearer with every work done, cheaper with
 * the Warsztat; and the minutes it takes.
 * @param {Place} place
 * @param {string} roomId
 * @param {number} level
 * @param {Content} content
 * @returns {{ resources: Record<string, number>, goods: Good, minutes: number }}
 */
export function workCost(place, roomId, level, content) {
  const { build, huts } = rules(content);
  const hours = (build.hours + build.hoursStep * place.works) * (1 - roomGives(place, 'cheaper', content));
  const round = (/** @type {number} */ count) => Math.max(5, Math.round(count / 5) * 5);
  const resources = Object.fromEntries(Object.entries(build.resources).map(([id, share]) => [id, round(hours * build.perLevelHour * level * Number(share))]));
  const hut = huts.find((/** @type {any} */ one) => one.id === roomOf(roomId, content).hut);
  const kind = { hunters: 'dish', merchants: 'crop', herbalists: 'herb', smiths: 'mineral' }[/** @type {'hunters'} */ (hut.id)];
  const known = knownKeys(kind, level, content);
  // The good is one the character has known for a while, so it is at hand.
  const key = known[Math.max(0, known.length - 3)];
  const count = Math.max(1, Math.round((hours * build.goodsShare * explorationGold(level, content)) / goodPrice({ kind, key }, content, level)));
  return { resources, goods: { kind, key, count }, minutes: Math.min(build.minutesMost, build.minutes + build.minutesStep * place.works) };
}

/**
 * The place with a work begun, or null where one is under way or it cannot
 * be built yet. The cost is the server's to take.
 * @param {Place} place
 * @param {string} roomId
 * @param {number} level The character's.
 * @param {number} now
 * @param {Content} content
 * @returns {Place | null}
 */
export function beginWork(place, roomId, level, now, content) {
  const next = place.site ? null : buildable(place, content).find((one) => one.room === roomId);
  return next ? { ...place, site: { ...next, until: now + workCost(place, roomId, level, content).minutes * 60000 } } : null;
}

/**
 * The place as it is at `now`: the work finished, those away back home, and
 * whoever comes to live there: one a day at most, in the data's order, once
 * enough works are done and their hut has a bed.
 * @param {Place} place
 * @param {{ now: number, day: string }} options
 * @param {Content} content
 * @returns {Place}
 */
export function placeAt(place, { now, day }, content) {
  let next = place;
  const { site } = next;
  if (site && site.until <= now) {
    next = settledPlace(next, site.until, content);
    next = { ...next, site: null, works: next.works + 1, rooms: { ...next.rooms, [site.room]: { ...(next.rooms[site.room] ?? { kept: 0, gathered: site.until, round: 0 }), level: site.level, since: site.until } } };
    next = boughGrown(next, hutOf(roomOf(site.room, content).hut, content).brotherhood, rules(content).oak.work);
  }
  const back = Object.entries(next.people).filter(([, one]) => one.away && one.away <= now);
  if (back.length > 0) {
    next = settledPlace(next, now, content);
    for (const [id] of back) {
      const { away, ...home } = next.people[id];
      next = { ...next, people: { ...next.people, [id]: home } };
    }
  }
  if (next.day.id !== day) {
    next = { ...next, day: { id: day, talks: [], sat: [], gifts: 0, scenes: 0 } };
    const guest = rules(content).people.find((/** @type {any} */ person) => !next.people[person.id] && person.after <= next.works && bedsFree(next, person.hut, content) > 0);
    if (guest) {
      next = settledPlace(next, now, content);
      next = { ...next, people: { ...next.people, [guest.id]: { room: null, points: 0 } } };
    }
  }
  return next;
}

/**
 * The beds free in a hut: two in its first room and the Izba's own.
 * @param {Place} place
 * @param {string} hutId
 * @param {Content} content
 */
export function bedsFree(place, hutId, content) {
  const { rooms, bedsAtFirst } = rules(content);
  const beds = rooms.find((/** @type {any} */ room) => room.hut === hutId && room.gives.beds);
  const record = beds && place.rooms[beds.id];
  const taken = Object.keys(place.people).filter((id) => personOf(id, content).hut === hutId).length;
  return bedsAtFirst + (record ? beds.gives.beds[record.level - 1] : 0) - taken;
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
  return rules(content).rooms.some((/** @type {any} */ room) => room.gives.kind === kind && room.trades.includes(person.trade)) ? 'liked' : 'other';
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
  if (!place.people[personId] || personOf(personId, content).master || Object.values(place.people).some((one) => one.away)) return null;
  const next = settledPlace(place, now, content);
  return { ...next, people: { ...next.people, [personId]: { ...next.people[personId], away: now + rules(content).away.hours * HOUR } } };
}
