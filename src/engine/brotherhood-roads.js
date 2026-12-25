// @ts-check
// Whoever the player sends from the brotherhoods' glade into the lands
// (brotherhood-place.js; DECISIONS.md, „Bractwa: zarządzanie na co dzień”):
// for a day, with some food of the house, to bring what no room makes. The
// Skład łowców opens the roads and lets two go together or on two roads at
// once. Each road has its own trade, which brings the most, and by chance a
// rare find: a herb or a gem just beyond what the character's Profession
// knows, once a week for the whole account (the server keeps the week).
// Whoever comes back is a little tired, but from the lake they come rested.
//
// The numbers are data/brotherhood-place.json (`roads`), the words
// data/brotherhood-words.json (`roads`). Pure: the hour and the seed are
// the server's.

import { createRng } from './rng.js';
import { HOUR, areFriends, atHand, knownKeys, personOf, placeRules, powerOf, stocked, tradesOf, wayPower } from './brotherhood-work.js';

/** @typedef {import('./brotherhood-work.js').Content} Content */
/** @typedef {import('./brotherhood-work.js').Place} Place */
/** @typedef {import('./brotherhood-work.js').Road} Road */
/** @typedef {import('./brotherhood-work.js').Good} Good */
/** @typedef {import('./brotherhood-work.js').Levels} Levels */
/** @typedef {import('./brotherhood-work.js').HouseStore} HouseStore */

const rulesOf = (/** @type {Content} */ content) => placeRules(content).roads;

/**
 * @param {string} id
 * @param {Content} content
 * @returns {Record<string, any>}
 */
export const roadOf = (id, content) => rulesOf(content).ways.find((/** @type {any} */ way) => way.id === id);

/**
 * How many roads can be taken at once, and how many people go on one; 0
 * before the Skład łowców stands.
 * @param {Place} place
 * @param {Content} content
 */
export const roadsMost = (place, content) => ({ roads: powerOf(place, 'roads', content), party: powerOf(place, 'party', content) });

/**
 * The roads open now: all but the old tunnel, which the Sztolnia digs
 * through to once it is full grown.
 * @param {Place} place
 * @param {Content} content
 * @returns {Record<string, any>[]}
 */
export const roadsOpen = (place, content) => (roadsMost(place, content).roads > 0 ? rulesOf(content).ways.filter((/** @type {any} */ way) => !way.needs || powerOf(place, way.needs, content)) : []);

/**
 * The food so many people take with them: none with the Wędzarnia full
 * grown, whose smoked meat they take instead.
 * @param {Place} place
 * @param {number} people
 * @param {Content} content
 */
export const roadFood = (place, people, content) => (powerOf(place, 'freeFood', content) ? 0 : people * rulesOf(content).food);

/**
 * Who can be sent, those of the road's own trade first: anybody at hand but
 * the masters.
 * @param {Place} place
 * @param {string} way
 * @param {Content} content
 * @returns {string[]}
 */
export function travellersFor(place, way, content) {
  const { trades } = roadOf(way, content);
  const strange = (/** @type {string} */ id) => (knowsRoad(place, id, trades, content) ? 0 : 1);
  return Object.keys(place.people).filter((id) => !personOf(id, content).master && atHand(place, id)).sort((a, b) => strange(a) - strange(b));
}

const knowsRoad = (/** @type {Place} */ place, /** @type {string} */ id, /** @type {string[]} */ trades, /** @type {Content} */ content) => tradesOf(place, id, content).some((trade) => trades.includes(trade));

/**
 * The place with somebody gone down a road, or null where it cannot be: too
 * many on the roads, too many together, too little food, or somebody who
 * cannot go. A road whose goods still wait to be taken is not free yet.
 * @param {Place} place
 * @param {unknown} way
 * @param {string[]} who
 * @param {Content} content
 * @returns {Place | null}
 */
export function takeRoad(place, way, who, content) {
  const { roads, party } = roadsMost(place, content);
  const going = [...new Set(who)];
  const open = roadsOpen(place, content).find((one) => one.id === way);
  if (!open || place.roads.length >= roads || going.length < 1 || going.length > party || going.some((id) => !place.people[id] || personOf(id, content).master || !atHand(place, id))) return null;
  const food = roadFood(place, going.length, content);
  if (place.stores.food < food) return null;
  const until = place.at + rulesOf(content).hours * HOUR;
  return {
    ...place,
    stores: { ...place.stores, food: place.stores.food - food },
    roads: [...place.roads, { way: open.id, who: going, until, back: false, nth: place.roadsGone, own: going.filter((id) => knowsRoad(place, id, open.trades, content)), haul: powerOf(place, 'haul', content), more: 1 + wayPower(place, 'roadsMore', content), ...(going.length > 1 && areFriends(place, going[0], going[1], content) && { friends: true }) }],
    roadsGone: place.roadsGone + 1,
    people: { ...place.people, ...Object.fromEntries(going.map((id) => [id, { ...place.people[id], away: until }])) },
  };
}

/**
 * Those whose road ends at the hour the place is at are back: rested from
 * the lake, from elsewhere a little more tired; what they brought waits.
 * @param {Content} content
 * @returns {(place: Place) => Place}
 */
export const roadsEnd = (content) => (place) => {
  if (!place.roads.some((road) => !road.back && road.until <= place.at)) return place;
  const people = { ...place.people };
  const roads = place.roads.map((road) => {
    if (road.back || road.until > place.at) return road;
    for (const id of road.who) if (people[id]) people[id] = { ...people[id], tired: roadOf(road.way, content).rests ? 0 : people[id].tired + rulesOf(content).tires };
    return { ...road, back: true };
  });
  return { ...place, people, roads };
};

/**
 * How much the travellers bring, in people of the road's own trade: friends
 * together a little more, those who have quarrelled a little less.
 * @param {string[]} who
 * @param {string[]} own Those of them whose trade it is.
 * @param {Content} content
 * @param {boolean} [friends] Whether two of them became friends on the glade.
 */
export function handsOf(who, own, content, friends = false) {
  const { other, together } = rulesOf(content);
  const hands = who.reduce((sum, id) => sum + (own.includes(id) ? 1 : other), 0);
  const pair = (/** @type {'friends' | 'quarrels'} */ what) => who.some((id) => who.some((one) => one !== id && personOf(id, content)[what].includes(one)));
  return hands * (1 + (friends || pair('friends') ? together : 0) - (pair('quarrels') ? together : 0));
}

/**
 * The rarest good of a kind just beyond what the character knows: the next
 * one its Profession would learn, or the last one there is.
 * @param {string} kind
 * @param {Levels} levels
 * @param {Content} content
 * @returns {string}
 */
export function beyondKnown(kind, levels, content) {
  const all = [...(kind === 'mineral' ? content.minerals.filter((/** @type {any} */ one) => one.kind === 'gem') : content.herbs)].sort((/** @type {any} */ a, /** @type {any} */ b) => a.level - b.level);
  const known = knownKeys(kind, levels, content);
  return (all.find((/** @type {any} */ one) => !known.includes(one.id)) ?? all.at(-1)).id;
}

/**
 * What a finished road has brought a character: goods, and what goes into
 * the house's stores. `mayFind`: the account has had no find this week;
 * `found` tells that it has one now. The same seed always brings the same.
 * @param {Pick<Road, 'way' | 'who' | 'own' | 'nth' | 'haul' | 'more' | 'friends'>} road
 * @param {{ levels: Levels, seed: string, mayFind: boolean }} options
 * @param {Content} content
 * @returns {{ goods: Good[], stores: Partial<Record<HouseStore, number>>, found: boolean }}
 */
export function roadBrings({ way, who, own, nth, haul, more, friends = false }, { levels, seed, mayFind }, content) {
  const chances = rulesOf(content).find;
  const { gives, find, luck = 1 } = roadOf(way, content);
  const hands = handsOf(who, own, content, friends) * more;
  const perHour = placeRules(content).wagon.cargo.timber.perLevelHour * levels.character;
  const goods = Object.entries(gives.resources ?? {}).map(([key, hours]) => ({ kind: 'resource', key, count: Math.max(1, Math.round(Number(hours) * perHour * hands)) }));
  const stores = Object.fromEntries(Object.entries(gives.house ?? {}).map(([store, count]) => [store, Math.max(1, Math.round(Number(count) * hands * haul))]));
  const lucky = Boolean(find) && createRng(`${seed}:find:${nth}`).next() < (own.length > 0 ? chances.own : chances.chance) * luck;
  const found = lucky && mayFind;
  if (found) goods.push({ kind: find.kind, key: beyondKnown(find.kind, levels, content), count: find.count });
  return { goods, stores, found };
}

/**
 * The next sentence about a road that the player has not read yet, by its
 * number in data/brotherhood-words.json, or null once all were.
 * @param {Place} place
 * @param {string} way
 * @param {string} seed
 * @param {Content} content
 * @returns {number | null}
 */
export function sayingOf(place, way, seed, content) {
  const left = content.brotherhoodWords.roads[way].said.map((/** @type {string} */ _, /** @type {number} */ at) => at).filter((/** @type {number} */ at) => !place.heard.includes(`${way}:${at}`));
  return left.length > 0 ? createRng(`${seed}:road:${way}:${left.length}`).pick(left) : null;
}

/**
 * The place with what all finished roads brought taken: into the house's
 * stores at once, the goods for the character; with one sentence about each
 * road. Null where nothing waits.
 * @param {Place} place
 * @param {{ levels: Levels, seed: string, mayFind: boolean, week: number }} options `week`: the wagon's week, kept with a find.
 * @param {Content} content
 * @returns {{ place: Place, roads: { way: string, who: string[], goods: Good[], stores: Partial<Record<HouseStore, number>>, says: number | null }[], found: boolean } | null}
 */
export function roadsGathered(place, { levels, seed, mayFind, week }, content) {
  const done = place.roads.filter((road) => road.back);
  if (done.length === 0) return null;
  /** @type {Place} */
  let next = { ...place, roads: place.roads.filter((road) => !road.back) };
  let found = false;
  const roads = done.map((road) => {
    const brought = roadBrings(road, { levels, seed, mayFind: mayFind && !found }, content);
    found ||= brought.found;
    const says = sayingOf(next, road.way, seed, content);
    next = { ...next, stores: stocked(next, brought.stores, content), heard: says === null ? next.heard : [...next.heard, `${road.way}:${says}`] };
    return { way: road.way, who: road.who, goods: brought.goods, stores: brought.stores, says };
  });
  return { place: found ? { ...next, foundIn: week } : next, roads, found };
}
