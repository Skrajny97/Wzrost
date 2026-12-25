// @ts-check
// How the brotherhoods' huts work (brotherhood-place.js has the rest of the
// place; DECISIONS.md, „Bractwa: zarządzanie na co dzień”, 3340 and 3346).
// Every room works for the house, for the player or for the wagon, and
// there are never hands enough for all three. The house lives on food, the
// rooms wear out tools, and medicine is for the sick; without food or tools
// everybody is slower and nothing worse. A room that has filled up for the
// player or cannot get more on the wagon goes on for the house. Whoever has
// worked for some days is tired, does half and goes to bed at night, or
// sooner when the player carries them there.
//
// All of it is counted by whole hours (`place.at`), so a place looked at
// every minute and one looked at once a week come to the same.
//
// All numbers and names are data/brotherhood-place.json. Pure: the moment
// and the seed are the server's; every function returns a new place.

import { stackKey } from './crafting.js';
import { goodPrice } from './settlement.js';
import { explorationGold } from './mining.js';
import { createRng } from './rng.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {'house' | 'you' | 'wagon'} Aim Whom a room works for. */
/** @typedef {'food' | 'tools' | 'medicine'} HouseStore */
/** @typedef {{ level: number, aim: Aim, make: string | null, told: boolean, piles: Record<string, number>, gathered: number, round: number, shut?: number, care?: string, home?: boolean }} RoomRecord A room's level, whom it works for and whether the player has said so, the good it makes for the player (null: it makes none), the minutes of work that lie in each good made and not gathered; when it was last gathered and how many times, which is what its next goods hang on; `care`: who looks after it for the player, and `home` whether they have it work for the house now. */
/** @typedef {{ room: string | null, points: number, tired: number, asleep?: number, bed?: string | null, from?: string | null, talked?: string, choices?: number[], known?: Record<string, string>, sat?: boolean, away?: number, placed?: boolean, busy?: number, busyAt?: string | null, sick?: number, asked?: string[], said?: string[], tale?: number, trade?: string, learns?: { master: string, hours: number } }} PersonRecord `trade`: the second trade learnt beside a master; `learns`: beside whom they learn one now, and for how many hours so far; `busy` and `sick`: till when they are out on an errand or lie ill, and `busyAt` where: a room, „glade”, or null somewhere out of sight; `asked`: their requests behind the player; `said`: what they have said already, never to be said again; `tale`: how many chapters of theirs a master has told; `tired`: the days worked since the last sleep; `asleep`: till when, and in which bedroom (`bed`; null: by the stove of their hut's first room); `from`: the room of somebody who only stands in for one asleep or building; `placed`: the player has already given them a room, or taken one from them. */
/** @typedef {'timber' | 'gold' | 'gem'} Cargo What the wagon comes back with. */
/** @typedef {{ load: number, back: Cargo, until: number | null, comes: { back: Cargo, hours: number } | null, driver: string | null, by?: string | null, dear: string | null, next: string | null, week: number }} Wagon `load`: what lies on it, in hours of exploration gold; `driver`: whom the player wants to drive it, `by` who does while it is away; `dear` and `next`: the kind of goods the Merchants give more for in the week `week` and in the next; `until`: the hour it comes back, null while it stands on the glade; `comes`: what it has brought or is bringing. */
/** @typedef {{ person: string, id: string, hours: number, done: boolean }} Ask Somebody's request: which of theirs, the hours it has been so as they asked, and whether it is met and they wait to thank. */
/** @typedef {{ way: string, who: string[], until: number, back: boolean, nth: number, own: string[], haul: number, more: number, friends?: boolean }} Road Somebody sent into the lands (brotherhood-roads.js): where, who, till when, whether they are back and what they brought waits; `nth`: the how manieth road it is; `haul`: how many times more they bring the house, by the Skład łowców as it was, and `more` of everything, by the Strażnica's way; `own`: those whose trade the road is. */
/** @typedef {{ room: string, level: number, until: number, by: string }} Site A work under way and who builds. */
/**
 * @typedef {object} Place
 * @property {number} at The whole hour the place is counted up to.
 * @property {Record<string, RoomRecord>} rooms
 * @property {Record<string, PersonRecord>} people
 * @property {Record<HouseStore, number>} stores
 * @property {Partial<Record<HouseStore, number>>} lack For how many hours in a row the house has been without a store; while it helps itself, -1.
 * @property {Wagon} wagon
 * @property {Site[]} sites
 * @property {Record<string, number>} weekly The week each thing of once a week was last done.
 * @property {{ id: string, room: string | null, person: string | null, since: number } | null} trouble What has gone wrong and waits for the player (brotherhood-life.js).
 * @property {Ask[]} asks What people ask the player for now.
 * @property {{ person: string, kind: string, key: string } | null} wish Who would like what today, shown without a word.
 * @property {string[]} opened What people's requests have changed for good.
 * @property {Road[]} roads Those sent into the lands, till what they brought is taken.
 * @property {number} roadsGone How many roads were taken in all.
 * @property {string[]} heard The sentences about the roads read already.
 * @property {number | null} foundIn The wagon's week of the last rare find.
 * @property {Record<string, string>} ways What each hut has become, once all its rooms stood (brotherhood-ways.js).
 * @property {{ master: string, person: string }[]} taught Those who have learnt a trade, till the master has told the player.
 * @property {number} slowTill Till when everybody is slower.
 * @property {string[]} troubled The troubles already met in this round.
 * @property {string | null} unwell Who feels unwell today, and will lie ill tomorrow without a bed or a medicine.
 * @property {string[]} guests Who waits under the oak to be taken in, two for a bed.
 * @property {Record<string, number>} later Till when somebody not taken in stays away.
 * @property {number} looked The hour the player last looked in on a new day.
 * @property {number} works The works finished.
 * @property {Record<string, number>} boughs How far each guild's bough of the oak has grown.
 * @property {Record<string, string>} feasts The year each old feast was last kept under the oak.
 * @property {{ id: string, beside: string, until: number, week: number }} [feast] The last feast kept: who sat beside the player, till when its evening goes on and till when it helps.
 * @property {[string, string][]} [friends] Those who became friends on a feast.
 * @property {string[]} [leaves] The oak's privileges taken.
 * @property {number} [ahead] By how many hours of a day the glade's own clock is ahead for the hours skipped, so its nights come when they should.
 * @property {number} [tried] How many days the test mode has made come early (tryAhead).
 * @property {boolean} [arrived] The player has read, on the first visit, that the brotherhoods of the Osada live here now.
 * @property {number} [meetings] How many of the events met on explorations their masters have heard of.
 * @property {number | null} [waits] The moment something waits for the player from, as kept (waitsFrom).
 * @property {boolean} [feastFood] Whether the house had the food for a feast's table, as kept.
 * @property {{ id: string, talks: string[], gifts: number, scenes: number, tales?: number }} day What was done on the narrator's day `id`.
 */
/** @typedef {{ kind: string, key: string, count: number }} Good */
/** @typedef {Record<string, number>} Levels The character's level (`character`) and its Professions' by their ids. */

export const MINUTE = 60000;
export const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;
/** @type {HouseStore[]} */
export const STORES = ['food', 'tools', 'medicine'];
/** @type {Cargo[]} */
export const CARGOES = ['timber', 'gold', 'gem'];

/**
 * The place's data, or nothing where the module is not there.
 * @param {Content} content
 * @returns {Record<string, any>}
 */
export const placeRules = (content) => content.brotherhoodPlace;
const rules = placeRules;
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
 * The whole hour a moment lies in.
 * @param {number} now
 */
export const hourOf = (now) => Math.floor(now / HOUR) * HOUR;

/**
 * The week of the wagon a moment lies in: a new one begins on Monday at
 * the hour it leaves.
 * @param {number} now
 * @param {Content} content
 */
export const wagonWeek = (now, content) => Math.floor((now - weekStart(content)) / WEEK);
// Monday the 5th of January 1970, at the hour the wagon leaves.
const weekStart = (/** @type {Content} */ content) => 4 * DAY + rules(content).wagon.leavesHour * HOUR;

/**
 * The moment the wagon next leaves after `now`.
 * @param {number} now
 * @param {Content} content
 */
export const wagonLeaves = (now, content) => weekStart(content) + (wagonWeek(now, content) + 1) * WEEK;

/**
 * The moment the wagon sets off by the glade's own hours, which begin with
 * the world's only until some minutes are skipped (minutesBack): the first of
 * them that begins with the new week.
 * @param {Place} place Counted up to now (placeAt).
 * @param {Content} content
 */
export const wagonSetsOff = (place, content) => place.at + Math.ceil((wagonLeaves(place.at, content) - place.at) / HOUR) * HOUR;

// Who works where, and how.

/**
 * Whether somebody is at hand: not asleep or ill, not building or out on
 * an errand, not in the lands.
 * @param {Place} place
 * @param {string} id
 */
export const atHand = (place, id) => !place.people[id].asleep && !place.people[id].sick && !place.people[id].busy && !place.people[id].away && !place.sites.some((site) => site.by === id);

/**
 * The people at work in a room: those sent there who are at hand.
 * @param {Place} place
 * @param {string} roomId
 * @returns {string[]}
 */
export const workersOf = (place, roomId) => Object.keys(place.people).filter((id) => place.people[id].room === roomId && atHand(place, id));

/**
 * A person's trades: their own, and the one learnt beside a master.
 * @param {Place} place
 * @param {string} personId
 * @param {Content} content
 * @returns {string[]}
 */
export function tradesOf(place, personId, content) {
  const { trade } = personOf(personId, content);
  const learnt = place.people[personId]?.trade;
  return learnt ? [trade, learnt] : [trade];
}

/**
 * How well a person does in a room: `own` where it is a trade of theirs, and
 * for a master in the first room of their hut; `other` anywhere else.
 * @param {Place} place
 * @param {string} personId
 * @param {string} roomId
 * @param {Content} content
 * @returns {number}
 */
export function fitOf(place, personId, roomId, content) {
  const { work } = rules(content);
  const { trades } = roomOf(roomId, content);
  return personOf(personId, content).master || tradesOf(place, personId, content).some((trade) => trades.includes(trade)) ? work.own : work.other;
}

/**
 * What a hut has become: the way chosen for it, as the data has it now. One
 * the data no longer has counts as not chosen, so the player chooses again.
 * @param {Place} place
 * @param {any} hut
 * @returns {Record<string, any> | null}
 */
export const wayOf = (place, hut) => hut.ways.find((/** @type {any} */ way) => way.id === place.ways[hut.id]) ?? null;

/**
 * What the huts' ways add of a power (`powers` of each way in the data),
 * those chosen so far together, and the last feast for its week; 0 without
 * any.
 * @param {Place} place
 * @param {string} name
 * @param {Content} content
 * @returns {number}
 */
export const wayPower = (place, name, content) => rules(content).huts.reduce((/** @type {number} */ sum, /** @type {any} */ hut) => sum + (wayOf(place, hut)?.powers[name] ?? 0), feastPower(place, name, content));

/**
 * What the last feast kept under the oak adds of a power, for a week.
 * @param {Place} place
 * @param {string} name
 * @param {Content} content
 * @returns {number}
 */
const feastPower = (place, name, content) => (place.feast && place.feast.week > place.at ? (rules(content).feasts.find((/** @type {any} */ feast) => feast.id === place.feast?.id)?.powers?.[name] ?? 0) : 0);

/**
 * Whether two people are friends: from of old, or since a feast.
 * @param {Place} place
 * @param {string} one
 * @param {string} other
 * @param {Content} content
 */
export const areFriends = (place, one, other, content) => personOf(one, content).friends.includes(other) || personOf(other, content).friends.includes(one) || (place.friends ?? []).some((pair) => pair.includes(one) && pair.includes(other));

/**
 * Whether two people have quarrelled.
 * @param {Place} place
 * @param {string} one
 * @param {string} other
 * @param {Content} content
 */
export const haveQuarrelled = (place, one, other, content) => personOf(one, content).quarrels.includes(other) || personOf(other, content).quarrels.includes(one);

/**
 * What a power of the rooms is at the levels they have now (`powers` in the
 * data: a value for each level): the one of the only room that has it, 0
 * before it is built, and 0 where it needs hands and has none (but for the
 * `standing` ones); with what the huts' ways add to it.
 * @param {Place} place
 * @param {string} name
 * @param {Content} content
 * @returns {number}
 */
export function powerOf(place, name, content) {
  const room = rules(content).rooms.find((/** @type {any} */ one) => one.powers?.[name]);
  const record = room && place.rooms[room.id];
  const way = wayPower(place, name, content);
  if (!record || (room.trades.length > 0 && !rules(content).standing.includes(name) && workersOf(place, room.id).length === 0)) return way;
  return typeof room.powers[name][record.level - 1] === 'number' ? room.powers[name][record.level - 1] + way : room.powers[name][record.level - 1];
}

/**
 * A person's mood: fed or hungry (`fed`, from 0 to 1), the Browar's drink,
 * and who works in the same room, friends and those they have quarrelled
 * with.
 * @param {Place} place
 * @param {string} personId
 * @param {number} fed
 * @param {Content} content
 */
export function moodOf(place, personId, fed, content) {
  const { mood } = rules(content);
  const { room } = place.people[personId];
  const beside = room ? workersOf(place, room).filter((id) => id !== personId) : [];
  const friends = beside.filter((id) => areFriends(place, personId, id, content)).length;
  const quarrels = beside.filter((id) => haveQuarrelled(place, personId, id, content)).length;
  const value = 1 + mood.hungry * (1 - fed) + powerOf(place, 'mood', content) + friends * mood.friend + quarrels * mood.quarrel;
  return Math.min(mood.most, Math.max(mood.least, value));
}

/**
 * The days of work after which somebody is tired, more with the Browar.
 * @param {Place} place
 * @param {Content} content
 */
export const restAfter = (place, content) => rules(content).rest.after + powerOf(place, 'longerDays', content);

/**
 * Whether a person is tired and does only half. The masters never are.
 * @param {Place} place
 * @param {string} personId
 * @param {Content} content
 */
export const isTired = (place, personId, content) => !personOf(personId, content).master && place.people[personId].tired >= restAfter(place, content) - 1e-9;

/**
 * Whether a room stands still: a trouble keeps everybody out of it, for a
 * day at most, or it was shut till tomorrow to be rid of one.
 * @param {Place} place
 * @param {string} roomId
 */
export const isShut = (place, roomId) => place.trouble?.room === roomId || (place.rooms[roomId].shut ?? 0) > place.at;

/**
 * Whether somebody's own weakness slows them in a room: Gniewko's fear of
 * the fire in the Kuźnia, till the player has stood by him (`opened`).
 * @param {Place} place
 * @param {string} personId
 * @param {string} roomId
 * @param {Content} content
 */
export function isHeldBack(place, personId, roomId, content) {
  const { quirk } = personOf(personId, content);
  return Boolean(quirk?.pace && quirk.room === roomId && !place.opened.includes(quirk.until));
}

/**
 * Whether the evening of a feast goes on: everybody is under the oak and no
 * room works.
 * @param {Place} place
 */
export const atTable = (place) => (place.feast?.until ?? 0) > place.at;

/**
 * The minutes of the player's own work a room does in an hour with the
 * people in it now, `fed` and `sharp` from 0 to 1.
 * @param {Place} place
 * @param {string} roomId
 * @param {{ fed: number, sharp: number }} house
 * @param {Content} content
 */
export function minutesAnHour(place, roomId, { fed, sharp }, content) {
  const record = place.rooms[roomId];
  if (!record || roomOf(roomId, content).trades.length === 0 || isShut(place, roomId) || atTable(place)) return 0;
  const { work, rest } = rules(content);
  const tools = (1 - work.blunt * (1 - sharp)) * (place.slowTill > place.at ? 1 - work.blunt : 1);
  const more = (1 + wayPower(place, 'allMore', content)) * (1 + wayPower(place, `more:${roomId}`, content));
  return more * workersOf(place, roomId).reduce((sum, id) => sum + (work.minutes[record.level - 1] / 24) * fitOf(place, id, roomId, content) * (teaches(place, id, content) ? rules(content).learning.masterPace : 1) * moodOf(place, id, fed, content) * tools * (isTired(place, id, content) ? rest.pace : 1) * (isHeldBack(place, id, roomId, content) ? personOf(id, content).quirk.pace : 1), 0);
}

/**
 * Whether a room makes something: goods, or something for the house. The
 * Browar and the Warsztat help everybody by being there.
 * @param {string} roomId
 * @param {Content} content
 */
export const makes = (roomId, content) => Boolean(roomOf(roomId, content).kind);

/**
 * The most minutes of work that wait for the player in a room: what those
 * who belong there make in a day, more with the Spichlerz.
 * @param {Place} place
 * @param {string} roomId
 * @param {Content} content
 */
export function roomHolds(place, roomId, content) {
  const { work } = rules(content);
  const own = Object.keys(place.people).filter((id) => place.people[id].room === roomId).reduce((sum, id) => sum + fitOf(place, id, roomId, content), 0);
  return (work.minutes[place.rooms[roomId].level - 1] * own * (work.fillHours + powerOf(place, 'storeHours', content))) / 24;
}

/**
 * The minutes of work waiting in a room.
 * @param {RoomRecord} record
 */
export const pileOf = (record) => Object.values(record.piles).reduce((sum, minutes) => sum + minutes, 0);

/**
 * The most of each of the house's stores: more with every work done, so the
 * next one can always be paid, and twice the food with the Kuchnia grown.
 * @param {Place} place
 * @param {HouseStore} store
 * @param {Content} content
 */
export function storeHolds(place, store, content) {
  const { first, perWork } = rules(content).house[store].most;
  return Math.floor(first + perWork * place.works) * (store === 'food' ? Math.max(1, powerOf(place, 'foodStore', content)) : 1);
}

/**
 * What the house uses up in a day: a portion of food for everybody and a
 * tool for every room with somebody at work, half of it once the Kuźnia
 * makes them last.
 * @param {Place} place
 * @param {Content} content
 * @returns {Record<HouseStore, number>}
 */
export function houseNeeds(place, content) {
  const { house } = rules(content);
  const busy = Object.keys(place.rooms).filter((id) => workersOf(place, id).length > 0 && !isShut(place, id)).length;
  return { food: Object.keys(place.people).length * house.food.perPerson * (1 - wayPower(place, 'eatsLess', content)), tools: ((busy * house.tools.perRoom) / Math.max(1, powerOf(place, 'toolsLast', content))) * (1 - wayPower(place, 'wearsLess', content)), medicine: 0 };
}

/**
 * What so many minutes of a room's work bring the house. The Kantor buys
 * what the house has the least of; the Suszarnia, once grown, gives food
 * and medicine at once.
 * @param {Place} place
 * @param {string} roomId
 * @param {number} minutes
 * @param {Content} content
 * @returns {Partial<Record<HouseStore, number>>}
 */
export function forHouse(place, roomId, minutes, content) {
  const { house } = rules(content);
  const room = roomOf(roomId, content);
  const { level } = place.rooms[roomId];
  const give = (/** @type {HouseStore} */ store, share = 1) => minutes * house[store].perMinute * share;
  if (room.house === 'least') {
    const least = STORES.map((store) => ({ store, share: place.stores[store] / storeHolds(place, store, content) })).reduce((a, b) => (b.share < a.share ? b : a)).store;
    return { [least]: give(least, house.bought) };
  }
  const also = room.powers?.alsoHouse?.[level - 1];
  return { [room.house]: give(room.house), ...(also && { [also]: give(also) }) };
}

/**
 * The stores with something put in them, never over the most they hold; a
 * store that holds more already (its room has lost its hands) keeps it.
 * @param {Place} place
 * @param {Partial<Record<HouseStore, number>>} more
 * @param {Content} content
 * @returns {Record<HouseStore, number>}
 */
export const stocked = (place, more, content) =>
  /** @type {Record<HouseStore, number>} */ (Object.fromEntries(STORES.map((store) => [store, Math.max(place.stores[store], Math.min(storeHolds(place, store, content), place.stores[store] + (more[store] ?? 0)))])));

/**
 * Whether a room works for the house now though it was told otherwise: the
 * house has been a day without what this room gives.
 * @param {Place} place
 * @param {string} roomId
 * @param {Content} content
 */
export const helpsItself = (place, roomId, content) => place.lack[/** @type {HouseStore} */ (roomOf(roomId, content).house)] === -1;

/**
 * What the next work takes of the house's stores: worth so many days of one
 * person's work, more with each work done or begun here, less with the
 * Warsztat.
 * @param {Place} place
 * @param {Content} content
 * @returns {Partial<Record<HouseStore, number>>}
 */
export function workStores(place, content) {
  const { build } = rules(content);
  return Object.fromEntries(Object.entries(build.stores).map(([id, count]) => [id, Math.max(1, Math.round(workDays(place, content) * Number(count)))]));
}
/**
 * How many days of one person's work the next work is worth.
 * @param {Place} place
 * @param {Content} content
 */
export function workDays(place, content) {
  const { days } = rules(content).build;
  return (days.first + days.step * (place.works + place.sites.length)) * (1 - powerOf(place, 'cheaper', content));
}

// Learning beside a master, and a room in somebody's care
// (brotherhood-ways.js chooses both).

/**
 * Who learns beside a master now, both at work in the first room of the
 * master's hut; null for anybody else.
 * @param {Place} place
 * @param {string} masterId
 * @param {Content} content
 * @returns {string | null}
 */
export function pupilOf(place, masterId, content) {
  const master = personOf(masterId, content);
  const { room } = place.people[masterId];
  if (!master.master || !room || isShut(place, room) || atTable(place)) return null;
  return workersOf(place, room).find((id) => place.people[id].learns?.master === masterId) ?? null;
}
const teaches = (/** @type {Place} */ place, /** @type {string} */ id, /** @type {Content} */ content) => pupilOf(place, id, content) !== null;

/**
 * Whether whoever looks after a room has it work for the house now: from
 * the time the store it fills falls under two days' worth and the next
 * work's, till there is half as much again.
 * @param {Place} place
 * @param {string} roomId
 * @param {Content} content
 */
export function wantsHome(place, roomId, content) {
  const record = place.rooms[roomId];
  const { house } = roomOf(roomId, content);
  if (!record.care || place.people[record.care]?.room !== roomId || !house) return false;
  const enough = houseNeeds(place, content);
  const work = workStores(place, content);
  return (house === 'least' ? /** @type {HouseStore[]} */ (['food', 'tools']) : [/** @type {HouseStore} */ (house)]).some((store) => {
    const least = store === 'medicine' ? 3 : enough[store] * rules(content).house.helpDays + (work[store] ?? 0);
    return place.stores[store] < Math.min(storeHolds(place, store, content) - 1, least * (record.home ? 1.5 : 1));
  });
}

// The hours.

/**
 * The place an hour later: everybody eats, the rooms wear their tools and
 * work for whom they are told, and those who work get tired.
 * @param {Place} place
 * @param {Content} content
 * @returns {Place}
 */
function hourLater(place, content) {
  const { wagon, house } = rules(content);
  const need = houseNeeds(place, content);
  const share = (/** @type {HouseStore} */ store) => (need[store] > 0 ? Math.min(1, place.stores[store] / (need[store] / 24)) : 1);
  const state = { fed: share('food'), sharp: share('tools') };
  /** @type {Place} */
  let next = { ...place, stores: { ...place.stores, food: place.stores.food - (need.food / 24) * state.fed, tools: place.stores.tools - (need.tools / 24) * state.sharp } };
  // Nobody starves by order: after a day without something, the rooms that
  // give it work for the house unasked, till there is some for two days and
  // for the next work.
  /** @type {Partial<Record<HouseStore, number>>} */
  const lack = {};
  const work = workStores(place, content);
  for (const store of STORES) {
    const before = place.lack[store] ?? 0;
    if (need[store] <= 0) continue;
    if (before < 0 ? place.stores[store] < Math.min(storeHolds(place, store, content) - 1, need[store] * house.helpDays + (work[store] ?? 0)) : before >= 24) lack[store] = -1;
    else if (share(store) < 1) lack[store] = Math.max(0, before) + 1;
  }
  /** @type {Record<string, RoomRecord>} */
  const rooms = { ...place.rooms };
  let { load } = place.wagon;
  const holds = wagon.holds * Math.max(1, powerOf(place, 'wagonHolds', content));
  for (const [id, record] of Object.entries(place.rooms)) {
    if (!makes(id, content)) continue;
    const made = minutesAnHour(place, id, state, content);
    if (made <= 0) continue;
    let left = made;
    const home = record.care ? wantsHome(place, id, content) : undefined;
    if (record.care) rooms[id] = { ...record, home };
    if (helpsItself({ ...place, lack }, id, content) || home) {
      // All of it goes to the house.
    } else if (record.aim === 'you' && record.make) {
      const kept = Math.max(0, Math.min(made, roomHolds(place, id, content) - pileOf(record)));
      if (kept > 0) rooms[id] = { ...rooms[id], piles: { ...record.piles, [record.make]: (record.piles[record.make] ?? 0) + kept } };
      left -= kept;
    } else if (record.aim === 'wagon') {
      const hours = onWagon(place, roomOf(id, content).kind, made, content);
      const put = Math.max(0, Math.min(hours, holds - load));
      load += put;
      left -= made * (put / hours);
    }
    // What there is no more room for is not lost: it goes to the house.
    if (left > 1e-9) next = { ...next, stores: stocked(next, forHouse(next, id, left, content), content) };
  }
  const people = Object.fromEntries(Object.entries(next.people).map(([id, one]) => [id, one.room && atHand(place, id) && !atTable(place) && !personOf(id, content).master ? { ...one, tired: one.tired + 1 / 24 } : one]));
  // A month beside a master makes a second trade.
  const { learning } = rules(content);
  let { taught } = place;
  for (const { id: master, trade } of rules(content).people.filter((/** @type {any} */ person) => person.master)) {
    const pupil = place.people[master] && pupilOf(place, master, content);
    if (!pupil) continue;
    const { learns, ...one } = people[pupil];
    const hours = (learns?.hours ?? 0) + (learning.quick.includes(pupil) && !isHeldBack(place, pupil, roomOf(place.people[pupil].room ?? '', content).id, content) ? learning.quickTimes : 1);
    people[pupil] = hours >= learning.hours ? { ...one, trade } : { ...one, learns: { master, hours } };
    if (hours >= learning.hours) taught = [...taught, { master, person: pupil }];
  }
  return { ...next, at: place.at + HOUR, rooms, people, lack, taught, wagon: { ...place.wagon, load } };
}

/**
 * The place with somebody back at their own work, awake or their building
 * done: when the room has no place for them any more, whoever stood in for
 * them goes back where they came from, or waits under the oak.
 * @param {Place} place
 * @param {string} id
 * @param {Content} content
 * @returns {Place}
 */
export function backToWork(place, id, content) {
  const { room } = place.people[id];
  if (!room || roomOf(room, content).trades.length === 0) return place;
  const inside = workersOf(place, room);
  const places = rules(content).work.places[place.rooms[room].level - 1];
  if (inside.length <= places) return place;
  const standIn = inside.filter((one) => one !== id && place.people[one].from !== undefined).at(-1);
  if (!standIn) return place;
  const { from, ...one } = place.people[standIn];
  const home = from && place.rooms[from] && Object.values(place.people).filter((other) => other.room === from).length < rules(content).work.places[place.rooms[from].level - 1] ? from : null;
  return { ...place, people: { ...place.people, [standIn]: { ...one, room: home } } };
}

/**
 * The beds free in a bedroom to sleep in: its bunks but for those asleep.
 * @param {Place} place
 * @param {string} roomId
 * @param {Content} content
 */
export const bunksFree = (place, roomId, content) => (place.rooms[roomId] ? roomOf(roomId, content).powers.beds[place.rooms[roomId].level - 1] - Object.values(place.people).filter((one) => (one.asleep || one.sick) && one.bed === roomId).length : 0);

/**
 * A bedroom with a free bunk for somebody: their own hut's or any other,
 * null while there is none.
 * @param {Place} place
 * @param {string} id
 * @param {Content} content
 * @returns {string | null}
 */
export function bedFor(place, id, content) {
  const { hut } = personOf(id, content);
  const free = rules(content).rooms.filter((/** @type {any} */ room) => room.powers?.beds && bunksFree(place, room.id, content) > 0);
  return free.find((/** @type {any} */ room) => room.hut === hut)?.id ?? free[0]?.id ?? null;
}

/**
 * The place with somebody gone to bed at the hour `place.at`: in the
 * bedroom told, or wherever there is a bunk (`bedFor`).
 * @param {Place} place
 * @param {string} id
 * @param {Content} content
 * @param {string | null} [bed]
 * @returns {Place}
 */
export const inBed = (place, id, content, bed = null) => ({ ...place, unwell: place.unwell === id ? null : place.unwell, people: { ...place.people, [id]: { ...place.people[id], asleep: place.at + Math.round(rules(content).rest.hours * (1 - wayPower(place, 'sleepsLess', content))) * HOUR, bed: bed ?? bedFor(place, id, content) } } });

/**
 * What an hour begins with: whoever has slept enough gets up, the tired go
 * to bed at night, and the wagon leaves or comes back.
 * @param {Place} place
 * @param {Content} content
 * @param {number | null} [held] The wagon's week that lasts all the time counted (skipAhead in brotherhood-place.js); null: as the hours go.
 * @returns {Place}
 */
function hourBegins(place, content, held = null) {
  const { rest, wagon } = rules(content);
  let next = place;
  for (const [id, one] of Object.entries(place.people)) {
    if ((one.asleep && one.asleep <= place.at) || (one.sick && one.sick <= place.at)) {
      const { asleep, sick, bed, ...awake } = next.people[id];
      next = backToWork({ ...next, people: { ...next.people, [id]: { ...awake, tired: 0 } } }, id, content);
    } else if (one.busy && one.busy <= place.at) {
      const { busy, busyAt, ...home } = next.people[id];
      next = backToWork({ ...next, people: { ...next.people, [id]: home } }, id, content);
    }
  }
  if (new Date(place.at + aheadOf(place) * MINUTE).getUTCHours() === rest.nightHour) for (const id of Object.keys(next.people)) if (atHand(next, id) && next.people[id].room && isTired(next, id, content)) next = inBed(next, id, content);
  // In a room somebody looks after, the tired go to bed at any hour, one at a
  // time, while there is a bunk.
  for (const [room, { care }] of Object.entries(next.rooms)) {
    if (!care || next.people[care]?.room !== room || Object.values(next.people).some((one) => one.room === room && one.asleep)) continue;
    const id = workersOf(next, room).find((one) => isTired(next, one, content));
    if (id && bedFor(next, id, content)) next = inBed(next, id, content);
  }
  if (next.wagon.until && next.wagon.until <= place.at) next = { ...next, wagon: { ...next.wagon, until: null, by: null } };
  const week = held ?? wagonWeek(place.at, content);
  if (week === next.wagon.week) return next;
  // It leaves with something on it and somebody to drive, and only once what
  // it brought is taken. A new week brings another better price.
  const by = driverOf(next, content);
  if (by && !next.wagon.until && !next.wagon.comes && next.wagon.load > 0) {
    const until = place.at + (wagon.driver.quick.includes(by) ? wagon.driver.quickHours : wagon.driver.hours) * HOUR;
    next = { ...next, wagon: { ...next.wagon, load: 0, until, by, comes: { back: next.wagon.back, hours: next.wagon.load * (1 + wayPower(next, 'wagonMore', content)) } }, people: { ...next.people, [by]: { ...next.people[by], away: until } } };
  }
  return { ...next, wagon: { ...next.wagon, week, dear: next.wagon.next, next: dearAfter(next, next.wagon.next, week + 1, content) } };
}

/**
 * The place counted up to `now` by whole hours of its own clock, which is as
 * the world's until some minutes are skipped (minutesBack): what is left of
 * an hour waits for the rest of it. A long time away is counted in full for
 * its last weeks only: by then every room is full and every store settled.
 * @param {Place} place
 * @param {number} now
 * @param {Content} content
 * @param {(place: Place, passed: boolean) => Place} [each] What else an hour begins with (the works finished: brotherhood-place.js); `passed`: whether an hour has gone by since the last call, or the player only looks in again.
 * @param {number | null} [held] The wagon's week that lasts all that time (hourBegins).
 * @returns {Place}
 */
export function countedTo(place, now, content, each = (one) => one, held = null) {
  let next = place;
  const until = next.at + Math.max(0, Math.floor((now - next.at) / HOUR)) * HOUR;
  const longest = rules(content).work.countDays * DAY;
  if (until - next.at > longest) next = { ...next, at: until - longest };
  next = hourBegins(each(next, false), content, held);
  while (next.at < until) next = hourBegins(each(hourLater(next, content), true), content, held);
  return next;
}

/**
 * How many minutes the glade's own clock is ahead of the world's, within a
 * day: `ahead` is kept in hours, since whole ones were all there were.
 * @param {Place} place
 */
export const aheadOf = (place) => Math.round((place.ahead ?? 0) * 60);

/**
 * The place with everything that goes by its hours so many minutes earlier:
 * who sleeps, builds or is away till when, the works, the roads, the wagon,
 * a trouble, a feast's evening and its week; the glade's own clock is so much
 * ahead (`ahead`). The day, the wagon's week and all that is kept by them stay
 * (skipAhead in brotherhood-place.js).
 * @param {Place} place
 * @param {number} minutes
 * @returns {Place}
 */
export function minutesBack(place, minutes) {
  const by = minutes * MINUTE;
  const back = (/** @type {any} */ one, /** @type {string[]} */ keys) => ({ ...one, ...Object.fromEntries(keys.filter((key) => typeof one[key] === 'number').map((key) => [key, one[key] - by])) });
  const each = (/** @type {Record<string, any>} */ all, /** @type {string[]} */ keys) => Object.fromEntries(Object.entries(all).map(([id, one]) => [id, back(one, keys)]));
  return {
    ...back(place, ['at', 'slowTill']),
    ahead: ((aheadOf(place) + minutes) % (24 * 60)) / 60,
    rooms: each(place.rooms, ['gathered', 'shut']),
    people: each(place.people, ['asleep', 'sick', 'busy', 'away']),
    sites: place.sites.map((site) => back(site, ['until'])),
    roads: place.roads.map((road) => back(road, ['until'])),
    wagon: back(place.wagon, ['until']),
    trouble: place.trouble && back(place.trouble, ['since']),
    later: back(place.later, Object.keys(place.later)),
    ...(place.feast && { feast: back(place.feast, ['until', 'week']) }),
  };
}

// The rooms' goods.

/**
 * The goods of a kind that the character knows how to make, by its
 * Profession's level and not its own (so nobody without Zielarstwo has the
 * rarest herbs from the Zielnik), the simplest first.
 * @param {string} kind
 * @param {Levels} levels
 * @param {Content} content
 * @returns {string[]}
 */
export function knownKeys(kind, levels, content) {
  const { professions, materialsFrom, partsFrom } = rules(content).knows;
  if (kind === 'gold') return ['gold'];
  if (kind === 'material') return Object.entries(materialsFrom).filter(([, from]) => levels.character >= Number(from)).map(([rarity]) => stackKey(content.materials[0].id, rarity));
  const level = Math.max(1, levels[professions[kind]] ?? 1);
  if (kind === 'part') return content.parts.filter((/** @type {any} */ part) => level >= (partsFrom[part.rarity] ?? Infinity)).map((/** @type {any} */ part) => part.id);
  /** @type {Record<string, string>} */
  const lists = { herb: 'herbs', fish: 'fish', crop: 'crops', dish: 'dishes', potion: 'potions', mineral: 'minerals' };
  return [...content[lists[kind]]].sort((a, b) => a.level - b.level).filter((good) => good.level <= level).map((good) => good.id);
}

/**
 * What a room can make for the player this week: three goods, one of each
 * third of those the character knows, others every week; all of them where
 * the room has grown so far (`anyGood`). The Sztolnia finds only ores till
 * its second level.
 * @param {string} roomId
 * @param {{ roomLevel: number, levels: Levels, week: number, seed: string, any?: boolean }} options `any`: every good known, by the hut's way.
 * @param {Content} content
 * @returns {string[]}
 */
export function offersOf(roomId, { roomLevel, levels, week, seed, any = false }, content) {
  const { kind, powers } = roomOf(roomId, content);
  if (!kind) return [];
  let known = knownKeys(kind, levels, content);
  if (kind === 'mineral' && !any && !powers?.gems?.[roomLevel - 1]) known = known.filter((id) => content.mineralsById[id].kind === 'ore');
  if (any || powers?.anyGood?.[roomLevel - 1]) return known;
  if (known.length > 3 && kind === 'part') return known.slice(0, 3);
  if (known.length <= 3) return known;
  const rng = createRng(`${seed}:offers:${roomId}:${week}`);
  return [0, 1, 2].map((third) => rng.pick(known.slice(Math.floor((known.length * third) / 3), Math.floor((known.length * (third + 1)) / 3))));
}

/**
 * What so many minutes of work make of a good for a character of `level`:
 * worth as much at the scrapper's price whatever the good is, so a rarer
 * one comes in fewer pieces. A part of a piece comes by a chance fixed with
 * the seed, so nothing is lost on rounding, and more minutes with the same
 * seed never give fewer.
 * @param {{ kind: string, key: string, minutes: number, level: number, seed: string }} options
 * @param {Content} content
 * @returns {Good | null}
 */
export function goodOf({ kind, key, minutes, level, seed }, content) {
  const gold = (minutes / 60) * rules(content).worth[kind] * explorationGold(level, content);
  if (gold <= 0) return null;
  const count = kind === 'gold' ? Math.round(gold) : Math.floor(gold / goodPrice({ kind, key }, content, level) + createRng(`${seed}:place:${key}`).next());
  return count > 0 ? { kind, key, count } : null;
}

/**
 * „Zbierz”: the goods waiting in a room, the most first, and the place with
 * it empty; null where there is nothing yet.
 * @param {Place} place
 * @param {string} roomId
 * @param {{ now: number, level: number, seed: string, known?: string[] }} options
 * @param {Content} content
 * @returns {{ place: Place, goods: Good[] } | null}
 */
export function gatherRoom(place, roomId, { now, level, seed, known }, content) {
  const goods = waitingIn(place, roomId, { level, seed, known }, content);
  if (goods.length === 0) return null;
  const record = place.rooms[roomId];
  return { goods, place: { ...place, rooms: { ...place.rooms, [roomId]: { ...record, piles: {}, gathered: now, round: record.round + 1 } } } };
}

/**
 * The goods waiting in a room, the most work first.
 * @param {Place} place
 * @param {string} roomId
 * @param {{ level: number, seed: string, known?: string[] }} options `known`: the goods of this room the character knows, for whoever mixes them up.
 * @param {Content} content
 * @returns {Good[]}
 */
export function waitingIn(place, roomId, { level, seed, known = [] }, content) {
  const { kind } = roomOf(roomId, content);
  const mixes = workersOf(place, roomId).some((id) => { const { quirk } = personOf(id, content); return quirk?.mixes && quirk.room === roomId && !place.opened.includes(quirk.until); });
  // Mikora without his notebook: every second time another potion comes out.
  const comes = (/** @type {string} */ key) => {
    const rng = createRng(`${seed}:mixes:${key}`);
    return mixes && known.length > 1 && rng.next() < 0.5 ? rng.pick(known.filter((one) => one !== key)) : key;
  };
  return Object.entries(place.rooms[roomId].piles)
    .sort((a, b) => b[1] - a[1])
    .flatMap(([key, minutes]) => goodOf({ kind, key: comes(key), minutes, level, seed }, content) ?? []);
}

/**
 * The place with a room told whom to work for and what to make. What it has
 * made till now stays as it is: the change counts from this hour on. Null
 * where the room makes nothing or the good is not one it offers.
 * @param {Place} place
 * @param {string} roomId
 * @param {{ aim: unknown, make?: unknown, offers: string[] }} options
 * @param {Content} content
 * @returns {Place | null}
 */
export function aimRoom(place, roomId, { aim, make = null, offers }, content) {
  const record = place.rooms[roomId];
  if (!record || !makes(roomId, content) || !['house', 'you', 'wagon'].includes(/** @type {string} */ (aim))) return null;
  if (make !== null && make !== record.make && !offers.includes(/** @type {string} */ (make))) return null;
  return { ...place, rooms: { ...place.rooms, [roomId]: { ...record, told: true, aim: /** @type {Aim} */ (aim), make: /** @type {string | null} */ (make ?? record.make ?? offers[0] ?? null) } } };
}

// The wagon.

/**
 * How much more the Merchants give this week for a kind of goods: 1, or the
 * better price.
 * @param {Place} place
 * @param {string} kind
 * @param {Content} content
 * @returns {number}
 */
export const dearer = (place, kind, content) => (dearNow(place, content).includes(kind) ? rules(content).wagon.dearer + wayPower(place, 'dearer', content) : 1);

/**
 * The kinds of goods the Merchants give more for this week: one, and with
 * the Faktoria's way the next week's as well (`dearSoon`).
 * @param {Place} place
 * @param {Content} content
 * @returns {(string | null)[]}
 */
export const dearNow = (place, content) => (wayPower(place, 'dearSoon', content) ? [place.wagon.dear, place.wagon.next] : [place.wagon.dear]);

/**
 * What so many minutes of a room's work are on the wagon, in hours of
 * exploration gold: no kind of goods is worth nothing to the Merchants, and
 * this week's one more.
 * @param {Place} place
 * @param {string} kind
 * @param {number} minutes
 * @param {Content} content
 */
export const onWagon = (place, kind, minutes, content) => (minutes / 60) * Math.max(rules(content).worth[kind], rules(content).wagon.least) * dearer(place, kind, content);

/**
 * The kind of goods the Merchants give more for in the week after one of
 * `kind`: of those the rooms here make now, never gold, another each time.
 * @param {Place} place
 * @param {string | null} kind
 * @param {number} week The week it is for.
 * @param {Content} content
 * @returns {string | null}
 */
export function dearAfter(place, kind, week, content) {
  const kinds = Object.keys(place.rooms).map((id) => roomOf(id, content).kind).filter((one) => one && one !== 'gold' && one !== kind);
  return kinds.length > 0 ? createRng(`dear:${week}:${kinds.length}`).pick([...new Set(kinds)]) : kind;
}

/**
 * Those at hand but the masters, whoever's own work suffers least first.
 * @param {Place} place
 * @param {Content} content
 * @returns {string[]}
 */
export function leastMissed(place, content) {
  const { minutes } = rules(content).work;
  const loses = (/** @type {string} */ id) => {
    const { room } = place.people[id];
    return room ? minutes[place.rooms[room].level - 1] * fitOf(place, id, room, content) : 0;
  };
  return Object.keys(place.people).filter((id) => !personOf(id, content).master && atHand(place, id)).sort((a, b) => loses(a) - loses(b));
}

/**
 * Who would drive the wagon now: whom the player has chosen, else whoever
 * is quick at it, else the one missed least; null with nobody at hand.
 * @param {Place} place
 * @param {Content} content
 * @returns {string | null}
 */
export function driverOf(place, content) {
  const free = leastMissed(place, content);
  const { driver } = place.wagon;
  return driver && free.includes(driver) ? driver : (free.find((id) => rules(content).wagon.driver.quick.includes(id)) ?? free[0] ?? null);
}

/**
 * The place with somebody told to drive the wagon from now on, or null: a
 * master does not.
 * @param {Place} place
 * @param {string} driver
 * @param {Content} content
 * @returns {Place | null}
 */
export const drivenBy = (place, driver, content) => (place.people[driver] && !personOf(driver, content).master ? { ...place, wagon: { ...place.wagon, driver } } : null);

/**
 * What the wagon has brought for a character of `level`: wood and stone for
 * building, gold, or one gem of the rarest the character can work with and
 * the rest in gold. A load too small for the gem comes back as gold.
 * @param {{ back: Cargo, hours: number }} comes
 * @param {Levels} levels
 * @param {Content} content
 * @returns {Good[]}
 */
export function wagonBrings({ back, hours }, levels, content) {
  const { wagon } = rules(content);
  const gold = (/** @type {number} */ worth) => ({ kind: 'gold', key: 'gold', count: Math.max(1, Math.round(worth * explorationGold(levels.character, content))) });
  if (back === 'timber') return Object.entries(wagon.timber).map(([key, share]) => ({ kind: 'resource', key, count: Math.max(1, Math.round(hours * wagon.timberPerLevelHour * levels.character * Number(share))) }));
  if (back === 'gem' && hours >= wagon.gemHours) {
    const gem = content.minerals.filter((/** @type {any} */ mineral) => mineral.kind === 'gem' && mineral.level <= Math.max(1, levels[rules(content).knows.professions.mineral] ?? 1)).at(-1);
    return [{ kind: 'mineral', key: gem.id, count: 1 }, ...(hours > wagon.gemHours + 0.01 ? [gold(hours - wagon.gemHours)] : [])];
  }
  return [gold(hours)];
}

/**
 * The place with what the wagon brought taken off it, or null while there
 * is nothing.
 * @param {Place} place
 * @returns {Place | null}
 */
export const wagonEmptied = (place) => (place.wagon.comes && !place.wagon.until ? { ...place, wagon: { ...place.wagon, comes: null } } : null);
