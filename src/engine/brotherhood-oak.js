// @ts-check
// Under the oak of the brotherhoods' glade (brotherhood-place.js;
// DECISIONS.md, „Bractwa: zarządzanie na co dzień”): the privileges the
// player takes on its boughs, one for each acorn, and the eight old feasts,
// each kept once a year on an evening of the player's choice. What a feast
// brings for a week is reckoned with the huts' ways (brotherhood-work.js,
// `wayPower`); what a privilege does is its own module's.
//
// The numbers are data/brotherhood-place.json (`oak`, `table`, `feasts`),
// the words data/brotherhood-words.json. Pure: every function returns a new
// place.

import { liked, likedMore } from './brotherhood-life.js';
import { boughGrown, oakOf, pointsAt } from './brotherhood-place.js';
import { HOUR, areFriends, atHand, atTable, goodOf, haveQuarrelled, houseNeeds, knownKeys, minutesAnHour, pileOf, placeRules, roomHolds, roomOf, tradesOf } from './brotherhood-work.js';

import { createRng } from './rng.js';

/** @typedef {import('./brotherhood-work.js').Content} Content */
/** @typedef {import('./brotherhood-work.js').Place} Place */
/** @typedef {import('./brotherhood-work.js').Levels} Levels */
/** @typedef {import('./brotherhood-work.js').Good} Good */

const rules = placeRules;

// The privileges.

/**
 * Where a privilege grows: on a guild's bough, or on a joint of two guilds.
 * @param {string} id
 * @param {Content} content
 * @returns {{ of: string[], after: string | null } | null} `after`: the one before it on its side of the bough.
 */
function leafAt(id, content) {
  const { joints, side } = rules(content).oak;
  const leaf = leavesAll(content).find((one) => one.id === id);
  if (!leaf) return null;
  const own = leavesAll(content).filter((one) => one.brotherhood === leaf.brotherhood);
  const at = own.indexOf(leaf);
  return leaf.brotherhood === JOINTS ? { of: joints[at], after: null } : { of: [leaf.brotherhood], after: at % side === 0 ? null : own[at - 1].id };
}
const JOINTS = 'joints';
const leavesAll = (/** @type {Content} */ content) => /** @type {{ id: string, brotherhood: string }[]} */ (rules(content).oak.leaves);

/**
 * Whether so many acorns are enough for these privileges together: one of
 * its guild's for each on a bough, and for each joint one of either of its
 * two guilds, whichever way they are best shared out.
 * @param {string[]} ids
 * @param {Record<string, number>} acorns
 * @param {Content} content
 * @returns {boolean}
 */
function enough(ids, acorns, content) {
  const [first, ...rest] = ids;
  if (first === undefined) return true;
  return (leafAt(first, content)?.of ?? []).some((guild) => acorns[guild] > 0 && enough(rest, { ...acorns, [guild]: acorns[guild] - 1 }, content));
}

/**
 * The privileges taken that the game still has.
 * @param {Place} place
 * @param {Content} content
 * @returns {string[]}
 */
export const leavesOf = (place, content) => (place.leaves ?? []).filter((id) => leafAt(id, content));

/**
 * The privileges that can be taken now: with an acorn left for them, and on
 * a bough only after the one before it on the same side.
 * @param {Place} place
 * @param {Content} content
 * @returns {string[]}
 */
export function leavesReady(place, content) {
  const taken = leavesOf(place, content);
  const { acorns } = oakOf(place, content);
  // The joints last: only they have a choice, so they are tried on what the boughs leave.
  const list = [...taken].sort((a, b) => (leafAt(a, content)?.of.length ?? 0) - (leafAt(b, content)?.of.length ?? 0));
  return leavesAll(content).map((one) => one.id).filter((id) => {
    const leaf = leafAt(id, content);
    if (!leaf || taken.includes(id) || (leaf.after && !taken.includes(leaf.after))) return false;
    return enough(leaf.of.length > 1 ? [...list, id] : [id, ...list], acorns, content);
  });
}

/**
 * The acorns the player can still spend, for the page: how many in all
 * (`left`), how many at most each guild's bough gives of them (`of`; an acorn
 * spent on a joint came from either of its two guilds, so the numbers may add
 * up to more than there are), and how far each bough is on its way to one
 * more (`share`, from 0 to 1, null once it has borne them all). The oak's very
 * first acorn comes with a heart, ahead of the first any bough bears
 * (oakOf): till a bough has borne that one, only a second is one more.
 * `needs`: how many points there are from one acorn to the next, which says
 * how much of the way a talk or a request done is; `none`: no acorn has come
 * yet, and the first one will with the first heart.
 * @param {Place} place
 * @param {Content} content
 * @returns {{ left: number, of: Record<string, number>, share: Record<string, number | null>, needs: Record<string, number | null>, none: boolean }}
 */
export function acornsOf(place, content) {
  const { oak, huts, people } = rules(content);
  const { acorns } = oakOf(place, content);
  const taken = leavesOf(place, content);
  const all = Object.values(acorns).reduce((sum, count) => sum + count, 0);
  const left = Math.max(0, all - taken.length);
  const borne = huts.some((/** @type {any} */ { brotherhood }) => (place.boughs[brotherhood] ?? 0) >= oak.acorns[brotherhood][0]);
  /** @type {Record<string, number>} */
  const of = {};
  /** @type {Record<string, number | null>} */
  const share = {};
  /** @type {Record<string, number | null>} */
  const needs = {};
  for (const { id, brotherhood } of huts) {
    let most = 0;
    while (most < Math.min(left, acorns[brotherhood]) && enough(taken, { ...acorns, [brotherhood]: acorns[brotherhood] - most - 1 }, content)) most += 1;
    of[brotherhood] = most;
    const grown = place.boughs[brotherhood] ?? 0;
    const [from = 0] = oak.acorns[brotherhood].filter((/** @type {number} */ at) => at <= grown).slice(-1);
    const to = all > 0 && !borne ? oak.acorns[brotherhood][1] : oak.acorns[brotherhood].find((/** @type {number} */ at) => at > grown);
    share[brotherhood] = to === undefined ? null : (grown - from) / (to - from);
    needs[brotherhood] = to === undefined ? null : all === 0 ? pointsAt(oak.first, content) : to - from;
    // With no acorn yet, the first heart is as good a way to it.
    if (all === 0) for (const person of people) if (person.hut === id && place.people[person.id]) share[brotherhood] = Math.min(0.99, Math.max(share[brotherhood] ?? 0, place.people[person.id].points / pointsAt(oak.first, content)));
  }
  return { left, of, share, needs, none: all === 0 };
}

/**
 * The place with a privilege taken, for good, or null.
 * @param {Place} place
 * @param {unknown} id
 * @param {Content} content
 * @returns {Place | null}
 */
export const takeLeaf = (place, id, content) => (leavesReady(place, content).includes(/** @type {string} */ (id)) ? { ...place, leaves: [...leavesOf(place, content), /** @type {string} */ (id)] } : null);

// The feasts.

const DAY = 24 * HOUR;

/**
 * The old feast kept on a day of the year (`today` is month-day), or
 * nothing: each has some days, so nobody misses it for an evening away.
 * @param {string} today
 * @param {Content} content
 * @returns {Record<string, any> | null}
 */
export const feastOn = (today, content) => rules(content).feasts.find((/** @type {any} */ feast) => feast.from <= today && today <= feast.until) ?? null;

/**
 * The feast that matters on a day (year-month-day): the one of these days
 * while it was not kept yet, or the next one from `table.ahead` days before
 * it, with the days till it begins (`in`, 0 once it has) and those left
 * (`left`). Null on any other day.
 * @param {Place} place
 * @param {string} day
 * @param {Content} content
 * @returns {{ feast: Record<string, any>, in: number, left: number } | null}
 */
export function feastNear(place, day, content) {
  const at = Date.parse(day);
  const year = day.slice(0, 4);
  const on = feastOn(day.slice(5), content);
  if (on) return place.feasts[on.id] === year ? null : { feast: on, in: 0, left: Math.round((Date.parse(`${year}-${on.until}`) - at) / DAY) + 1 };
  const next = rules(content).feasts.map((/** @type {any} */ feast) => ({ feast, in: Math.round((Date.parse(`${year}-${feast.from}`) - at) / DAY), left: 0 })).find((/** @type {any} */ one) => one.in > 0 && one.in <= rules(content).table.ahead);
  return next ?? null;
}

/**
 * The food the table takes: some days' of the whole house.
 * @param {Place} place
 * @param {Content} content
 */
export const tableFood = (place, content) => Math.ceil((houseNeeds(place, content).food * rules(content).table.days) / 5) * 5;

/**
 * Who could become friends on a feast that makes some: the pairs of those
 * at hand but the masters who are not friends yet and have not quarrelled,
 * by the one named first.
 * @param {Place} place
 * @param {Content} content
 * @returns {Record<string, string[]>}
 */
export function matesFor(place, content) {
  const here = Object.keys(place.people).filter((id) => atHand(place, id) && !rules(content).people.find((/** @type {any} */ one) => one.id === id)?.master);
  const pairs = here.map((id) => /** @type {[string, string[]]} */ ([id, here.filter((other) => other !== id && !areFriends(place, id, other, content) && !haveQuarrelled(place, id, other, content))]));
  return Object.fromEntries(pairs.filter(([, others]) => others.length > 0));
}

/**
 * The place with today's feast kept, or null where it cannot be: there is
 * none or it was kept this year, too little food for the table, nobody
 * named to sit beside, or no pair where the feast joins two. Every bough
 * grows, whoever sat beside the player likes them more and says a sentence
 * of theirs (`says`, only once), and the feast's own gift comes: its powers
 * for a week, everybody rested, more liking from all, or something each has
 * made (`goods`).
 * @param {Place} place
 * @param {{ day: string, beside: unknown, pair?: unknown, levels: Levels, seed: string }} options `day`: the narrator's (year-month-day).
 * @param {Content} content
 * @returns {{ place: Place, says: boolean, goods: Good[] } | null}
 */
export function keepFeast(place, { day, beside, pair, levels, seed }, content) {
  const { oak, table } = rules(content);
  const feast = feastOn(day.slice(5), content);
  const year = day.slice(0, 4);
  const food = tableFood(place, content);
  if (!feast || place.feasts[feast.id] === year || atTable(place) || place.stores.food < food) return null;
  if (typeof beside !== 'string' || !Object.hasOwn(place.people, beside) || !atHand(place, beside)) return null;
  const [one, other] = Array.isArray(pair) ? pair : [];
  if (feast.friends && !matesFor(place, content)[one]?.includes(other)) return null;
  /** @type {Place} */
  let next = { ...place, stores: { ...place.stores, food: place.stores.food - food }, feasts: { ...place.feasts, [feast.id]: year }, feast: { id: feast.id, beside, until: place.at + table.hours * HOUR, week: place.at + table.week * DAY } };
  for (const hut of rules(content).huts) next = boughGrown(next, hut.brotherhood, oak.feast);
  if (feast.friends) next = { ...next, friends: [...(next.friends ?? []), [one, other]] };
  if (feast.rests) next = { ...next, people: Object.fromEntries(Object.entries(next.people).map(([id, each]) => [id, { ...each, tired: 0 }])) };
  if (feast.liked) next = { ...next, people: Object.fromEntries(Object.keys(next.people).map((id) => [id, liked(next, id, feast.liked, content)])) };
  next = likedMore(next, beside, table.points, content);
  const says = !next.people[beside].sat;
  next = { ...next, people: { ...next.people, [beside]: { ...next.people[beside], sat: true } } };
  return { place: next, says, goods: feast.gifts ? giftsOf(place, { minutes: feast.gifts, levels, seed: `${seed}:${feast.id}:${year}` }, content) : [] };
}

/**
 * What everybody at hand has made for the player: a good of their trade
 * each, one the character knows, the same ones together.
 * @param {Place} place
 * @param {{ minutes: number, levels: Levels, seed: string }} options
 * @param {Content} content
 * @returns {Good[]}
 */
function giftsOf(place, { minutes, levels, seed }, content) {
  /** @type {Record<string, Good>} */
  const goods = {};
  for (const id of Object.keys(place.people)) {
    if (!atHand(place, id)) continue;
    const [trade] = tradesOf(place, id, content);
    const kind = rules(content).rooms.map((/** @type {any} */ room) => roomOf(room.id, content)).find((/** @type {any} */ room) => room.trades.includes(trade) && room.kind && room.kind !== 'gold')?.kind ?? 'dish';
    const known = knownKeys(kind, levels, content);
    const key = known[[...`${seed}${id}`].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 7) % known.length];
    const good = key && goodOf({ kind, key, minutes, level: levels.character, seed: `${seed}:${id}` }, content);
    if (good) goods[`${kind}:${key}`] = { ...good, count: good.count + (goods[`${kind}:${key}`]?.count ?? 0) };
  }
  return Object.values(goods);
}

// What waits for the player.

/**
 * The moment from which something on the glade waits for the player, for the
 * dot at the Świat: now with a trouble, a thanks to hear, an acorn to use or
 * goods brought and not taken, else when the wagon or somebody from the road
 * comes back or a room is full. Null while nothing will by itself. A feast
 * waits by its day (`feastNear`).
 * @param {Place} place
 * @param {Content} content
 * @returns {number | null}
 */
export function waitsFrom(place, content) {
  const thanks = place.asks.some((ask) => ask.done) || place.taught.length > 0;
  if (place.trouble || thanks || leavesReady(place, content).length > 0) return place.at;
  /** @type {number[]} */
  const times = place.roads.map((road) => (road.back ? place.at : road.until));
  if (place.wagon.comes) times.push(place.wagon.until ?? place.at);
  for (const [id, record] of Object.entries(place.rooms)) {
    if (record.aim !== 'you' || !record.make) continue;
    const pace = minutesAnHour(place, id, { fed: 1, sharp: 1 }, content);
    const left = roomHolds(place, id, content) - pileOf(record);
    if (left <= 1e-9 && pileOf(record) > 0) times.push(place.at);
    else if (pace > 0) times.push(place.at + Math.ceil(left / pace) * HOUR);
  }
  return times.length > 0 ? Math.min(...times) : null;
}

// What some privileges draw.

/**
 * `count` random parts of Rzemiosło (Części z elit, Części za zlecenie), by
 * the weights of `oak.parts`.
 * @param {number} count
 * @param {string} seed
 * @param {Content} content
 * @returns {Record<string, number>}
 */
export function oakParts(count, seed, content) {
  const rng = createRng(`${seed}:oak-parts`);
  /** @type {Record<string, number>} */
  const parts = {};
  for (let i = 0; i < count; i += 1) {
    const [id] = rng.weighted(/** @type {[string, number][]} */ (Object.entries(rules(content).oak.parts)), ([, weight]) => weight);
    parts[id] = (parts[id] ?? 0) + 1;
  }
  return parts;
}

/**
 * The gem of the week's order (Kamień tygodnia).
 * @param {string} seed
 * @param {Content} content
 * @returns {string}
 */
export const oakGem = (seed, content) => createRng(`${seed}:oak-gem`).weighted(/** @type {[string, number][]} */ (Object.entries(rules(content).oak.gems)), ([, weight]) => weight)[0];
