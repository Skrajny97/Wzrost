// @ts-check
// What happens on the brotherhoods' glade and what its people want of the
// player (brotherhood-place.js and brotherhood-work.js have the rest;
// DECISIONS.md, „Bractwa: zarządzanie na co dzień”). A few times a week
// something goes wrong: only once the player looks in, never two things at
// once, never on the first look after some days away, and never so that
// anything is lost for good. Each trouble has two ways out, and one left
// alone costs a day of one room at most. Somebody may feel unwell: a day in
// bed or a medicine at once, or they lie with a fever the next day. And
// people ask the player for something, two of them at a time: to be given a
// thing, to work beside somebody, to be let home. What is asked waits as
// long as it takes; what is done makes their hearts grow and may change how
// they work. For a free bed two people wait under the oak, and the player
// takes one in.
//
// All of it is data/brotherhood-place.json (`troubles`, `life`, and of the
// people `asks`, `quirk`, `true`); the words are data/brotherhood-words.json.
// Pure: the moment, the day and the seed are the server's; every function
// returns a new place.

import { createRng } from './rng.js';
import { HOUR, atHand, backToWork, bedFor, fitOf, houseNeeds, inBed, isTired, knownKeys, personOf, placeRules, powerOf, restAfter, roomOf, stocked, storeHolds, tradesOf, wayPower, workersOf } from './brotherhood-work.js';

/** @typedef {import('./brotherhood-work.js').Content} Content */
/** @typedef {import('./brotherhood-work.js').Place} Place */
/** @typedef {import('./brotherhood-work.js').Levels} Levels */
/** @typedef {import('./brotherhood-work.js').HouseStore} HouseStore */
/** @typedef {{ goods?: { kind: string, key: string, count: number }, anyOf?: { kind: string, count: number }, resources?: Record<string, number>, gold?: number }} Price What the character pays: a good, so many of any good of a kind, the camp's resources, and hours of exploration gold. */

const DAY = 24 * HOUR;
const rules = placeRules;
const lifeOf = (/** @type {Content} */ content) => rules(content).life;

/**
 * Somebody's record with so many points more, never past ten hearts'.
 * @param {Place} place
 * @param {string} personId
 * @param {number} points
 * @param {Content} content
 */
export function liked(place, personId, points, content) {
  const { per, most } = rules(content).hearts;
  return { ...place.people[personId], points: Math.min(per * most * most, place.people[personId].points + points) };
}

/**
 * The place with somebody liking the player more, and their guild's bough
 * of the oak grown by as much, past ten hearts too.
 * @param {Place} place
 * @param {string} personId
 * @param {number} points
 * @param {Content} content
 * @returns {Place}
 */
export function likedMore(place, personId, points, content) {
  const { brotherhood } = rules(content).huts.find((/** @type {any} */ hut) => hut.id === personOf(personId, content).hut);
  return { ...place, people: { ...place.people, [personId]: liked(place, personId, points, content) }, boughs: { ...place.boughs, [brotherhood]: (place.boughs[brotherhood] ?? 0) + points } };
}

/**
 * The place once the masters have heard of the brotherhoods' events the
 * player met on explorations since the last look (3380): half of what the
 * choice gave in reputation goes to the heart of that brotherhood's master.
 * @param {Place} place
 * @param {{ id: string, option: string }[]} meetings All of them in the order met, as the Osada keeps them.
 * @param {Content} content
 * @returns {Place}
 */
export function likedOnTheWay(place, meetings, content) {
  const heard = place.meetings ?? 0;
  if (meetings.length <= heard) return place;
  /** @type {Place} */
  let next = { ...place, meetings: meetings.length };
  for (const { id, option } of meetings.slice(heard)) {
    const event = content.eventsById[id];
    const hut = rules(content).huts.find((/** @type {any} */ one) => one.brotherhood === event?.brotherhood);
    const points = event?.options.find((/** @type {any} */ one) => one.id === option)?.outcome.reputation?.[event.brotherhood] ?? 0;
    if (hut && points > 0) next = likedMore(next, hut.master, points * lifeOf(content).meetingShare, content);
  }
  return next;
}

/**
 * Whether what somebody says or lives through is true now (`true` in the
 * data): the room they work in, who works beside them, who lives here, what
 * is built, and what the player has done for them. A request says so of its
 * own words.
 * @param {Place} place
 * @param {string} personId
 * @param {{ room?: string[], notIn?: string[], beside?: string, here?: string[], built?: string, opened?: string, wagon?: true } | undefined} so
 */
function isTrue(place, personId, so) {
  if (!so) return true;
  const { room } = place.people[personId];
  const here = room !== null && atHand(place, personId);
  return (
    (!so.room || (here && so.room.includes(room ?? ''))) &&
    (!so.notIn || !so.notIn.includes(room ?? '')) &&
    (!so.beside || (here && workersOf(place, room ?? '').includes(so.beside))) &&
    (so.here ?? []).every((id) => place.people[id]) &&
    (!so.built || Boolean(place.rooms[so.built])) &&
    (!so.opened || place.opened.includes(so.opened)) &&
    (!so.wagon || !place.wagon.until)
  );
}

// Troubles.

/**
 * @param {string} id
 * @param {Content} content
 * @returns {Record<string, any>}
 */
export const troubleOf = (id, content) => rules(content).troubles.find((/** @type {any} */ trouble) => trouble.id === id);

/**
 * Where and to whom a trouble could happen now: a room of its `rooms` that
 * stands, a person at hand (`person`), with everybody it needs there and
 * nothing that keeps it away. Null where it cannot.
 * @param {Place} place
 * @param {Record<string, any>} trouble
 * @param {{ month: number, seed: string }} options
 * @param {Content} content
 * @returns {{ room: string | null, person: string | null } | null}
 */
export function troublePlace(place, trouble, { month, seed }, content) {
  if (trouble.fever || (trouble.months && !trouble.months.includes(month))) return null;
  if (trouble.unless && powerOf(place, trouble.unless, content)) return null;
  if ((trouble.needs ?? []).some((/** @type {string} */ id) => !place.people[id] || !atHand(place, id))) return null;
  if (trouble.beforeScene && (place.people[trouble.beforeScene]?.choices?.length ?? 0) > 0) return null;
  if (trouble.wagon && place.wagon.until) return null;
  const rooms = (trouble.rooms ?? []).filter((/** @type {string} */ id) => place.rooms[id]);
  if (trouble.rooms && rooms.length === 0) return null;
  return { room: rooms.length > 0 ? createRng(`${seed}:where:${trouble.id}`).pick(rooms) : null, person: trouble.person ?? null };
}

/**
 * The place with a trouble come to it, one of those not met in this round.
 * @param {Place} place
 * @param {{ month: number, seed: string }} options
 * @param {Content} content
 * @returns {Place}
 */
export function withTrouble(place, options, content) {
  if (place.trouble) return place;
  /** @type {Record<string, any>[]} */
  const all = rules(content).troubles;
  const can = (/** @type {string[]} */ seen) => all.filter(({ id }) => !seen.includes(id)).flatMap((trouble) => { const at = troublePlace(place, trouble, options, content); return at ? [{ id: trouble.id, ...at }] : []; });
  let seen = place.troubled;
  let list = can(seen);
  if (list.length === 0) {
    // All that could happen here has: the round begins anew, but for the last one.
    seen = seen.slice(-1);
    list = can(seen);
  }
  if (list.length === 0) return place;
  const trouble = createRng(`${options.seed}:trouble`).pick(list);
  return { ...place, troubled: [...seen, trouble.id], trouble: { ...trouble, since: place.at } };
}

/**
 * The place with somebody lying ill for so many hours.
 * @param {Place} place
 * @param {string} person
 * @param {number} hours
 * @param {Content} content
 * @returns {Place}
 */
const ill = (place, person, hours, content) => ({ ...place, people: { ...place.people, [person]: { ...place.people[person], sick: place.at + hours * HOUR, bed: bedFor(place, person, content) } } });

/**
 * The place with whoever felt unwell yesterday, and got neither a medicine
 * nor a bed, ill today: with the Zielnik full grown they have the medicine
 * at once, else it is a trouble for the player.
 * @param {Place} place
 * @param {Content} content
 * @returns {Place}
 */
function fallenIll(place, content) {
  const { unwell } = place;
  if (!unwell) return place;
  const next = { ...place, unwell: null };
  if (!atHand(place, unwell)) return next;
  const life = lifeOf(content);
  if (powerOf(place, 'selfCure', content) && place.stores.medicine >= 1) return ill({ ...next, stores: { ...next.stores, medicine: next.stores.medicine - 1 } }, unwell, life.sameDayHours, content);
  if (place.trouble) return place;
  const fever = rules(content).troubles.find((/** @type {any} */ trouble) => trouble.fever);
  return { ...ill(next, unwell, life.sickHours, content), trouble: { id: fever.id, room: null, person: unwell, since: place.at } };
}

/**
 * The place with a medicine given to somebody who feels unwell: they are
 * well again and go on working. Null where it cannot be.
 * @param {Place} place
 * @param {string} personId
 * @param {Content} content
 * @returns {Place | null}
 */
export function giveMedicine(place, personId, content) {
  if (place.unwell !== personId || place.stores.medicine < 1) return null;
  return likedMore({ ...place, unwell: null, stores: { ...place.stores, medicine: place.stores.medicine - 1 } }, personId, lifeOf(content).curePoints, content);
}

/**
 * What a way out of the trouble takes, in full numbers.
 * @param {Place} place
 * @param {Record<string, any>} way
 * @param {Content} content
 * @returns {{ stores: Partial<Record<HouseStore, number>>, price: Price }}
 */
export function wayCost(place, way, content) {
  const eats = houseNeeds(place, content).food;
  return {
    stores: Object.fromEntries(Object.entries(way.house ?? {}).map(([store, count]) => [store, store === 'food' ? Math.max(1, Math.round(eats * Number(count))) : Number(count)])),
    price: { ...(way.goods && { goods: way.goods }), ...(way.anyOf && { anyOf: way.anyOf }), ...(way.resources && { resources: way.resources }), ...(way.gold && { gold: way.gold }) },
  };
}

/**
 * What a way out brings the house, in full numbers.
 * @param {Place} place
 * @param {Record<string, any>} way
 * @param {Content} content
 * @returns {Partial<Record<HouseStore, number>>}
 */
export const wayGains = (place, { gains = {} }, content) => ({ ...(gains.food && { food: Math.max(1, Math.round(houseNeeds(place, content).food * gains.food)) }), ...(gains.tools && { tools: Math.max(1, Math.round(houseNeeds(place, content).food * gains.tools)) }) });

/**
 * Who can be sent on a way out that takes `hands`, those who are quick at
 * it first: anybody at hand but the masters.
 * @param {Place} place
 * @param {Record<string, any>} way
 * @param {Content} content
 * @returns {string[]}
 */
export function handsFor(place, way, content) {
  const slow = (/** @type {string} */ id) => ((way.quick ?? []).includes(id) ? 0 : 1);
  return Object.keys(place.people).filter((id) => id !== place.trouble?.person && !personOf(id, content).master && atHand(place, id)).sort((a, b) => slow(a) - slow(b));
}

/**
 * The place after the player has chosen a way out of its trouble, or null
 * where it cannot be: too little in the stores, too few hands, or somebody
 * who cannot go. What the character pays is the server's to take.
 * @param {Place} place
 * @param {number} nth Which way out.
 * @param {string[]} sent Whom the player sends, where the way takes hands.
 * @param {Content} content
 * @returns {{ place: Place, price: Price } | null}
 */
export function answerTrouble(place, nth, sent, content) {
  const { trouble } = place;
  const way = trouble && troubleOf(trouble.id, content).ways[nth];
  if (!trouble || !way) return null;
  const life = lifeOf(content);
  const { stores, price } = wayCost(place, way, content);
  if (Object.entries(stores).some(([store, count]) => place.stores[/** @type {HouseStore} */ (store)] < Number(count))) return null;
  const free = handsFor(place, way, content);
  const chosen = [...new Set(sent)];
  if (way.hands && (chosen.length !== way.hands || chosen.some((id) => !free.includes(id)))) return null;
  /** @type {Place} */
  let next = { ...place, trouble: null, stores: { ...place.stores } };
  for (const [store, count] of Object.entries(stores)) next.stores[/** @type {HouseStore} */ (store)] -= Number(count);
  for (const id of [...(way.hands ? chosen : []), ...(way.who ?? [])]) {
    if (!next.people[id] || !atHand(next, id)) continue;
    next = likedMore(next, id, life.helpPoints, content);
    next = { ...next, people: { ...next.people, [id]: { ...next.people[id], busy: place.at + ((way.quick ?? []).includes(id) ? life.quickHours : life.errandHours) * HOUR, busyAt: way.out ? null : (trouble.room ?? 'glade') } } };
  }
  const shut = way.shut === 'here' ? trouble.room : (way.shut ?? null);
  if (shut && next.rooms[shut]) next = { ...next, rooms: { ...next.rooms, [shut]: { ...next.rooms[shut], shut: place.at + life.errandHours * HOUR } } };
  if (way.cures && trouble.person) {
    next = likedMore(next, trouble.person, life.curePoints, content);
    const one = next.people[trouble.person];
    if (one.sick) next = { ...next, people: { ...next.people, [trouble.person]: { ...one, sick: place.at + (powerOf(place, 'sameDayCure', content) ? life.sameDayHours : life.curedHours) * HOUR } } };
  }
  next = { ...next, stores: stocked(next, wayGains(place, way, content), content) };
  if (way.gains?.potion && trouble.room) {
    const record = next.rooms[trouble.room];
    if (record.make) next = { ...next, rooms: { ...next.rooms, [trouble.room]: { ...record, piles: { ...record.piles, [record.make]: (record.piles[record.make] ?? 0) + way.gains.potion } } } };
  }
  return { place: weary(next, way, content), price };
}

/**
 * What a way out, or a trouble left alone, does to everybody: some tired,
 * some gone to bed, all of them rested, all of them slower till tomorrow,
 * and food gone.
 * @param {Place} place
 * @param {{ tires?: number, sleeps?: number, rests?: boolean, slow?: boolean, food?: number }} way
 * @param {Content} content
 * @returns {Place}
 */
function weary(place, { tires = 0, sleeps = 0, rests = false, slow = false, food = 0 }, content) {
  let next = place;
  // The most tired of those at hand first.
  const free = () => Object.keys(next.people).filter((id) => !personOf(id, content).master && atHand(next, id)).sort((a, b) => next.people[b].tired - next.people[a].tired);
  for (const id of free().filter((one) => !isTired(next, one, content)).slice(0, tires)) next = { ...next, people: { ...next.people, [id]: { ...next.people[id], tired: restAfter(next, content) } } };
  for (const id of free().slice(0, sleeps)) next = inBed(next, id, content);
  if (rests) next = { ...next, people: Object.fromEntries(Object.entries(next.people).map(([id, one]) => [id, one.asleep ? one : { ...one, tired: 0 }])) };
  if (food > 0) next = { ...next, stores: { ...next.stores, food: Math.max(0, next.stores.food - houseNeeds(next, content).food * food) } };
  return slow ? { ...next, slowTill: next.at + lifeOf(content).errandHours * HOUR } : next;
}

// What people ask.

/**
 * Whether what somebody asks makes sense now: goods the character's
 * Professions know, and everybody and every room it speaks of there.
 * @param {Place} place
 * @param {Record<string, any>} need
 * @param {Levels} levels
 * @param {Content} content
 */
function canBeAsked(place, need, levels, content) {
  if (need.goods && !knownKeys(need.goods.kind, levels, content).includes(need.goods.key)) return false;
  const people = [...(need.together ?? []), need.at?.person, need.without?.person, need.brings?.to, need.talk].filter(Boolean);
  const rooms = [need.at?.room, need.helper, need.level?.room].filter(Boolean);
  return people.every((id) => place.people[id]) && rooms.every((id) => place.rooms[id]);
}

/**
 * What somebody would ask for next: the first of their requests that is not
 * behind the player, with the hearts for it, possible now and true (`true`:
 * the room and the people its words speak of are there).
 * @param {Place} place
 * @param {string} personId
 * @param {Levels} levels
 * @param {Content} content
 * @returns {Record<string, any> | null}
 */
export function nextAsk(place, personId, levels, content) {
  const { per } = rules(content).hearts;
  const one = place.people[personId];
  return personOf(personId, content).asks.find((/** @type {any} */ ask) => !one.asked?.includes(ask.id) && one.points >= per * ask.hearts * ask.hearts && canBeAsked(place, ask.need, levels, content) && isTrue(place, personId, ask.true)) ?? null;
}

/**
 * The place on a new day with one more request, where there is room for it,
 * somebody has one and the day's lot falls so.
 * @param {Place} place
 * @param {{ levels: Levels, seed: string }} options
 * @param {Content} content
 * @returns {Place}
 */
export function withAsk(place, { levels, seed }, content) {
  const life = lifeOf(content);
  const rng = createRng(`${seed}:ask`);
  if (place.asks.length >= life.asksMost || rng.next() >= life.askChance) return place;
  const who = Object.keys(place.people).flatMap((person) => {
    const ask = atHand(place, person) && !place.asks.some((one) => one.person === person) && nextAsk(place, person, levels, content);
    // Nothing already as they would ask for it: that would be done before it was read.
    return ask && !isAsAsked(place, ask.need, { person }, content) ? [{ person, id: ask.id }] : [];
  });
  return who.length > 0 ? { ...place, asks: [...place.asks, { ...rng.pick(who), hours: 0, done: false }] } : place;
}

/**
 * @param {{ person: string, id: string }} ask
 * @param {Content} content
 * @returns {Record<string, any>}
 */
export const askOf = ({ person, id }, content) => personOf(person, content).asks.find((/** @type {any} */ ask) => ask.id === id);

/**
 * Whether it is now as somebody asked: people together, a store as full, the
 * wagon loaded, a room grown. Null for what the player gives with a tap.
 * @param {Place} place
 * @param {Record<string, any>} need
 * @param {{ person: string }} ask
 * @param {Content} content
 * @returns {boolean | null}
 */
export function isAsAsked(place, need, { person }, content) {
  const works = (/** @type {string} */ id, /** @type {string} */ room) => workersOf(place, room).includes(id);
  if (need.together) {
    const [a, b] = need.together;
    const { room } = place.people[a];
    return Boolean(room && works(a, room) && works(b, room));
  }
  if (need.company) {
    const { room } = place.people[person];
    return Boolean(room && works(person, room) && workersOf(place, room).length > 1);
  }
  if (need.at) return works(need.at.person, need.at.room) && (!need.without || !works(need.without.person, need.without.room));
  if (need.helper) return workersOf(place, need.helper).some((id) => id !== person && !personOf(id, content).master && !roomOf(need.helper, content).trades.some((/** @type {string} */ trade) => tradesOf(place, id, content).includes(trade)));
  if (need.relief) return Boolean(place.people[person].asleep) && workersOf(place, need.relief).some((id) => !personOf(id, content).master);
  if (need.stock) {
    const { store, days, share, count } = need.stock;
    return place.stores[/** @type {HouseStore} */ (store)] >= (days ? days * houseNeeds(place, content)[/** @type {HouseStore} */ (store)] : share ? share * storeHolds(place, store, content) : count);
  }
  if (need.load) return place.wagon.load >= need.load * rules(content).wagon.holds * Math.max(1, powerOf(place, 'wagonHolds', content));
  if (need.leaves) return Boolean(place.wagon.until);
  if (need.level) return (place.rooms[need.level.room]?.level ?? 0) >= need.level.level;
  return null;
}

/**
 * How many hours it has to be so.
 * @param {Record<string, any>} need
 * @param {Content} content
 */
export const askHours = (need, content) => (need.together || need.at || need.helper || need.company ? lifeOf(content).askHours : need.relief ? lifeOf(content).reliefHours : 1);

/**
 * An hour of what people asked for, and of the trouble: what has been so for
 * long enough is done and they wait to thank; whoever was let go is back; a
 * trouble left alone for a day is over. Only an hour gone by counts
 * (`passed`), however often the player looks in.
 * @param {Content} content
 * @returns {(place: Place, passed: boolean) => Place}
 */
export const lifeHour = (content) => (place, passed) => {
  let next = place;
  for (const [id, one] of Object.entries(place.people)) {
    if (!one.away || one.away > place.at) continue;
    const { away, ...home } = next.people[id];
    next = backToWork({ ...next, people: { ...next.people, [id]: home } }, id, content);
  }
  if (place.trouble && place.at - place.trouble.since >= DAY) next = weary({ ...next, trouble: null }, troubleOf(place.trouble.id, content).left ?? {}, content);
  if (!passed || !place.asks.some((ask) => !ask.done)) return next;
  return {
    ...next,
    asks: next.asks.map((ask) => {
      if (ask.done) return ask;
      const { need } = askOf(ask, content);
      if (need.away) return ask.hours > 0 && !next.people[ask.person].away ? { ...ask, done: true } : ask;
      if (!isAsAsked(next, need, ask, content)) return ask;
      return { ...ask, hours: ask.hours + 1, done: ask.hours + 1 >= askHours(need, content) };
    }),
  };
};

/**
 * What the player gives for a request that takes a tap, and what the house
 * gives; null for one that is met by how things are on the glade.
 * @param {Record<string, any>} need
 * @returns {{ stores: Partial<Record<HouseStore, number>>, price: Price } | null}
 */
export function askCost(need) {
  if (need.goods || need.resources || need.gold) return { stores: {}, price: need };
  if (need.brings) return { stores: {}, price: { anyOf: { kind: need.brings.kind, count: 1 } } };
  if (need.house) return { stores: need.house, price: {} };
  return need.act || need.away || need.talk ? { stores: {}, price: {} } : null;
}

/**
 * The place after the player has done what somebody asked with a tap (given
 * it, stood by them, let them home), or has heard their thanks for what is
 * done; null where it is not so. Whoever is let home thanks when they are
 * back. What the character pays is the server's to take.
 * @param {Place} place
 * @param {string} personId
 * @param {Content} content
 * @returns {{ place: Place, price: Price, thanks: string | null, gives: number } | null} `thanks`: the request thanked for; `gives`: how many times the price of the goods given comes back in gold (Wojsław's bargain).
 */
export function meetAsk(place, personId, content) {
  const ask = place.asks.find((one) => one.person === personId);
  if (!ask) return null;
  const { need, opens, gives = 0 } = askOf(ask, content);
  const cost = ask.done ? { stores: {}, price: {} } : askCost(need);
  if (!cost) return null;
  if (!ask.done && need.away) {
    if (ask.hours > 0 || !atHand(place, personId)) return null;
    return { place: { ...place, asks: place.asks.map((one) => (one === ask ? { ...ask, hours: 1 } : one)), people: { ...place.people, [personId]: { ...place.people[personId], away: place.at + need.away * DAY } } }, price: {}, thanks: null, gives: 0 };
  }
  const { stores, price } = cost;
  if (Object.entries(stores).some(([store, count]) => place.stores[/** @type {HouseStore} */ (store)] < Number(count))) return null;
  /** @type {Place} */
  let next = { ...place, asks: place.asks.filter((one) => one !== ask), stores: { ...place.stores }, opened: opens ? [...place.opened, opens] : place.opened };
  for (const [store, count] of Object.entries(stores)) next.stores[/** @type {HouseStore} */ (store)] -= Number(count);
  next = likedMore(next, personId, lifeOf(content).askPoints, content);
  next = { ...next, people: { ...next.people, [personId]: { ...next.people[personId], asked: [...(next.people[personId].asked ?? []), ask.id] } } };
  return { place: next, price, thanks: ask.id, gives };
}

/**
 * Who would like what today, shown over their head without a word: one
 * person at hand, a thing they love that the character's Professions know.
 * @param {Place} place
 * @param {{ levels: Levels, seed: string }} options
 * @param {Content} content
 * @returns {Place['wish']}
 */
export function wishOf(place, { levels, seed }, content) {
  const kinds = Object.keys(rules(content).knows.professions).filter((kind) => kind !== 'part');
  const all = Object.keys(place.people)
    .filter((id) => atHand(place, id) && !place.asks.some((ask) => ask.person === id))
    .flatMap((person) =>
      personOf(person, content).loves.flatMap((/** @type {string} */ key) => {
        const kind = kinds.find((one) => knownKeys(one, levels, content).includes(key));
        return kind ? [{ person, kind, key }] : [];
      }),
    );
  return all.length > 0 ? createRng(`${seed}:wish`).pick(all) : null;
}

// What people say.

/**
 * What somebody has new to say now: how they are (tired, unwell, in a
 * strange room, on a good day) or the next line their hearts have opened;
 * null once all that is true was said. A line is said once.
 * @param {Place} place
 * @param {string} personId
 * @param {Content} content
 * @returns {string | null} The line's key in data/brotherhood-words.json.
 */
export function lineOf(place, personId, content) {
  const words = content.brotherhoodWords.people[personId];
  const person = personOf(personId, content);
  const one = place.people[personId];
  const { per } = rules(content).hearts;
  const works = one.room !== null && atHand(place, personId);
  const is = /** @type {Record<string, boolean>} */ ({
    sick: place.unwell === personId,
    tired: works && isTired(place, personId, content),
    lost: works && fitOf(place, personId, one.room ?? '', content) < rules(content).work.own,
    glad: works && !isTired(place, personId, content) && fitOf(place, personId, one.room ?? '', content) === rules(content).work.own && one.points >= per * 4,
  });
  const hearts = Object.keys(words.lines ?? {}).filter((at) => one.points >= per * Number(at) ** 2);
  return [...['sick', 'tired', 'lost', 'glad'].filter((key) => is[key] && words[key]), ...(atHand(place, personId) && place.unwell !== personId ? hearts : [])].find((key) => !one.said?.includes(key) && isTrue(place, personId, person.true?.[key])) ?? null;
}

/**
 * Whether a person's scene can be lived through now, besides the hearts.
 * @param {Place} place
 * @param {string} personId
 * @param {Content} content
 */
export const sceneIsTrue = (place, personId, content) => atHand(place, personId) && isTrue(place, personId, personOf(personId, content).true?.scene);

// Who comes to live here.

/**
 * The beds nobody lives in yet: a few in the first rooms and those of the
 * bedrooms, less everybody who lives there but the masters.
 * @param {Place} place
 * @param {Content} content
 */
export function bedsFree(place, content) {
  const { rooms, bedsAtFirst } = rules(content);
  const beds = rooms.reduce((/** @type {number} */ sum, /** @type {any} */ room) => sum + (room.powers?.beds && place.rooms[room.id] ? room.powers.beds[place.rooms[room.id].level - 1] : 0), bedsAtFirst);
  return beds - Object.keys(place.people).filter((id) => !personOf(id, content).master).length;
}

/**
 * The place with two people waiting under the oak for a free bed (one,
 * where nobody else could come): the next in the data's order, once as many
 * works are done as the next arrival takes (`after`), but nobody sent away
 * less than two weeks ago.
 * @param {Place} place
 * @param {Content} content
 * @returns {Place}
 */
export function withGuests(place, content) {
  /** @type {any[]} */
  const strangers = rules(content).people.filter((/** @type {any} */ person) => !person.master && person.after > 0);
  const came = strangers.filter(({ id }) => place.people[id]).length;
  const needs = strangers.map(({ after }) => after).sort((a, b) => a - b)[came];
  if (place.guests.length > 0 || needs === undefined || place.works < needs || bedsFree(place, content) < 1) return place;
  return { ...place, guests: strangers.filter(({ id }) => !place.people[id] && (place.later[id] ?? 0) <= place.at).slice(0, 2).map(({ id }) => id) };
}

/**
 * The place with one of those under the oak taken in: they live here from
 * now on and look for a room; the other comes again in two weeks. Null
 * where they do not wait.
 * @param {Place} place
 * @param {string} personId
 * @param {Content} content
 * @returns {Place | null}
 */
export function takeIn(place, personId, content) {
  if (!place.guests.includes(personId) || bedsFree(place, content) < 1) return null;
  const others = place.guests.filter((id) => id !== personId);
  return { ...place, guests: [], later: { ...place.later, ...Object.fromEntries(others.map((id) => [id, place.at + lifeOf(content).guestDays * DAY])) }, people: { ...place.people, [personId]: { room: null, points: 0, tired: 0 } } };
}

/**
 * The place on a new day: whoever was unwell falls ill, or perhaps a
 * trouble comes, but not on the first look after some days away nor before
 * the first work is done; perhaps somebody feels unwell, one more request
 * comes; and somebody's wish and the guests under the oak.
 * @param {Place} place
 * @param {{ day: string, levels: Levels, seed: string }} options
 * @param {Content} content
 * @returns {Place}
 */
export function lifeOnNewDay(place, { day, levels, seed }, content) {
  const life = lifeOf(content);
  const today = `${seed}:${day}`;
  const rng = createRng(`${today}:luck`);
  const quiet = place.works < 1 || place.at - place.looked >= life.quietAfterDays * DAY;
  let next = { ...place, looked: place.at };
  if (quiet) next = { ...next, unwell: null };
  else {
    next = fallenIll(next, content);
    if (rng.next() < life.troubleChance && !wayPower(next, 'noTrouble', content)) next = withTrouble(next, { month: Number(day.slice(5, 7)), seed: today }, content);
    const well = Object.keys(next.people).filter((id) => !personOf(id, content).master && next.people[id].room && atHand(next, id) && next.trouble?.person !== id);
    if (!next.unwell && well.length > 0 && rng.next() < life.unwellChance && !wayPower(next, 'neverIll', content)) next = { ...next, unwell: rng.pick(well) };
  }
  next = withGuests(withAsk(next, { levels, seed: today }, content), content);
  return { ...next, wish: wishOf(next, { levels, seed: today }, content) };
}
