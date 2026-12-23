// @ts-check
// What the player makes of the brotherhoods' glade over the months
// (brotherhood-place.js; DECISIONS.md, „Bractwa: zarządzanie na co dzień”):
// which of two ways each hut takes once all its rooms stand, for good, so
// that no two glades are alike; who learns a second trade beside a master;
// and which room is in the care of somebody whose heart is full, so that a
// big glade takes no more time than a small one. What all of it does is
// reckoned in brotherhood-work.js.
//
// The numbers are data/brotherhood-place.json (`ways` of the huts,
// `learning`, `care`), the words data/brotherhood-words.json. Pure: every
// function returns a new place.

import { likedMore } from './brotherhood-life.js';
import { moveTo } from './brotherhood-place.js';
import { makes, personOf, placeRules, roomOf, tradesOf, wayOf } from './brotherhood-work.js';

/** @typedef {import('./brotherhood-work.js').Content} Content */
/** @typedef {import('./brotherhood-work.js').Place} Place */

const rules = placeRules;

/**
 * The two ways a hut can take now, or none: all its rooms stand and nothing
 * was chosen yet. A hut with fewer than two in the data has nothing to
 * choose from and stays as it is.
 * @param {Place} place
 * @param {string} hutId
 * @param {Content} content
 * @returns {Record<string, any>[]}
 */
export function waysOpen(place, hutId, content) {
  const hut = rules(content).huts.find((/** @type {any} */ one) => one.id === hutId);
  if (!hut || hut.ways.length < 2 || wayOf(place, hut)) return [];
  return rules(content).rooms.filter((/** @type {any} */ room) => room.hut === hutId).every((/** @type {any} */ room) => place.rooms[room.id]) ? hut.ways : [];
}

/**
 * The place with a hut's way chosen for good, or null.
 * @param {Place} place
 * @param {string} hutId
 * @param {unknown} way
 * @param {Content} content
 * @returns {Place | null}
 */
export const chooseWay = (place, hutId, way, content) => (waysOpen(place, hutId, content).some((one) => one.id === way) ? { ...place, ways: { ...place.ways, [hutId]: /** @type {string} */ (way) } } : null);

/**
 * Who could learn a master's trade: anybody but the masters who does not
 * know it, has learnt no other yet and is not at it with somebody else.
 * @param {Place} place
 * @param {string} masterId
 * @param {Content} content
 * @returns {string[]}
 */
export function pupilsFor(place, masterId, content) {
  const { master, trade } = personOf(masterId, content);
  if (!master || !place.people[masterId]) return [];
  return Object.entries(place.people).filter(([id, one]) => !personOf(id, content).master && !one.trade && !one.learns && !tradesOf(place, id, content).includes(trade)).map(([id]) => id);
}

/**
 * The place with somebody gone to learn beside a master: they work in his
 * first room from now on, and whoever learnt there before learns no more
 * (what they know so far is lost). Null where they cannot. The hours go only
 * while both are at work there.
 * @param {Place} place
 * @param {string} personId
 * @param {string} masterId
 * @param {Content} content
 * @returns {Place | null}
 */
export function learnFrom(place, personId, masterId, content) {
  if (!pupilsFor(place, masterId, content).includes(personId)) return null;
  const { room } = place.people[masterId];
  const moved = !room || place.people[personId].room === room ? place : moveTo(place, personId, room, content);
  if (!room || !moved) return null;
  const people = Object.fromEntries(Object.entries(moved.people).map(([id, one]) => {
    if (one.learns?.master !== masterId) return [id, one];
    const { learns, ...rest } = one;
    return [id, rest];
  }));
  return { ...moved, people: { ...people, [personId]: { ...people[personId], learns: { master: masterId, hours: 0 } } } };
}

/**
 * The place once the player has heard from a master that somebody knows the
 * trade now, who likes the player more for it; null where there is nothing
 * to tell.
 * @param {Place} place
 * @param {string} masterId
 * @param {Content} content
 * @returns {{ place: Place, person: string } | null}
 */
export function hearTaught(place, masterId, content) {
  const news = place.taught.find((one) => one.master === masterId);
  if (!news) return null;
  return { person: news.person, place: likedMore({ ...place, taught: place.taught.filter((one) => one !== news) }, news.person, rules(content).learning.points, content) };
}

/**
 * Who could look after a room: those who work there and have all ten
 * hearts, in a room that makes something.
 * @param {Place} place
 * @param {string} roomId
 * @param {Content} content
 * @returns {string[]}
 */
export function carersFor(place, roomId, content) {
  const { per, most } = rules(content).hearts;
  if (!place.rooms[roomId] || !makes(roomOf(roomId, content).id, content)) return [];
  return Object.entries(place.people).filter(([, one]) => one.room === roomId && one.points >= per * most * most).map(([id]) => id);
}

/**
 * The place with a room given into somebody's care, or (`personId` null)
 * taken back; null where it cannot be.
 * @param {Place} place
 * @param {string} roomId
 * @param {string | null} personId
 * @param {Content} content
 * @returns {Place | null}
 */
export function giveCare(place, roomId, personId, content) {
  const record = place.rooms[roomId];
  if (!record) return null;
  if (personId === null) {
    const { care, home, ...rest } = record;
    return care ? { ...place, rooms: { ...place.rooms, [roomId]: rest } } : null;
  }
  return carersFor(place, roomId, content).includes(personId) ? { ...place, rooms: { ...place.rooms, [roomId]: { ...record, care: personId } } } : null;
}
