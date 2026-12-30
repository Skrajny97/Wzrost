// The Chata over the API (house.js, house-guests.js and house-attic.js in the
// engine, data/house.json; DECISIONS.md, „Chata: poziom domu i siedem izb”): a
// character's own house in the Obóz, only where HOUSE is on (elsewhere index.js
// has no routes of it), from the level of its unlock. The whole house is a
// building of the camp, raised with its others in its queue (camp.js); with its
// levels come its rooms and the day's Punkty Czasu. One room is raised at a
// time, beside the camp's builds, for the camp's resources, the Skrzynia
// Konta's too (at-hand.js); a build called off gives everything back. A look is
// bought once and then changed freely. The guests are kept as the first look of
// a day drew them, so nothing changes them, and each is answered once. What
// others see of a house, and the Świetlica, is in house-visits.js, and who of them
// has looked in, in house-visitors.js. The Wystrój brings more Punkty Czasu a day, and at its steps better guests and gifts, each
// taken once (data/house.json, decor; the author, 28.12.2026).
//
// A house has a row of its own (`houses`) from the first look at it once it
// stands, read in one go with its character. Every change is one batch that
// holds only while the house, and the character where it pays or gets
// something, are as read (atomic.js), so two taps at once do one thing.

import { atticFind, atticItem, houseItem } from '../engine/house-attic.js';
import { exchangeDrops, exchangeGrowth, knownGoods, withGuests } from '../engine/house-guests.js';
import {
  beginBuild,
  buildBlock,
  buildCancelled,
  buildSkipped,
  cellarKeeps,
  dayPoints,
  giftsOf,
  givenAt,
  hasLook,
  houseDecor,
  houseFrom,
  houseState,
  levelOf,
  lookBlock,
  lookDecor,
  lookOf,
  lookShown,
  plannedRoom,
  roomCost,
  roomMinutes,
  roomOf,
  roomsOf,
  slotsOf,
  topLevel,
  trophyDecor,
  visitsCounted,
  wallBlock,
  wallPlaces,
  withGift,
  withLook,
  withLookBought,
} from '../engine/house.js';
import { achievementOf, buildMinutes, buildingLevel, campLevel, canUse, gearKey, goodStock, heldTrophies, itemName, laterPeriod, missingFor, newestTrophies, parseStack, plannedLevel, questPeriod, samePeriod, titleOf, upgradeCost, wantsOf } from '../engine/index.js';
import { decimalText } from '../engine/text.js';
import { itemInserts } from './arena-rewards.js';
import { goodsAtHand } from './at-hand.js';
import { assertion, atomically, sameVersion } from './atomic.js';
import { cardGains, cardsDropFor, sourceCards } from './cards.js';
import { bagCapacityOf, bagPlaces, buildQueue, characterView, equippedItems, keptAndLoaded, knowingCharacter, loadPlayer, queueSizeOf, requirePlayer, settlementGoods, walletOf } from './characters.js';
import { content } from './content.js';
import { cosmeticsOfRow } from './cosmetics.js';
import { houseOn } from './features.js';
import { visitorsAsked, visitorsSeen, visitorsView } from './house-visitors.js';
import { ApiError, json, readJson } from './http.js';
import { rowUnlocked } from './kept.js';
import { counted, foreign } from './market.js';
import { acornOf, oakAwake, withDrops } from './oak.js';
import { OF_SESSION } from './sessions.js';
import { goodLabel } from './settlement.js';

export const rules = () => content().house;
export const today = (now) => questPeriod('daily', now, content());
const thisWeek = (now) => questPeriod('weekly', now, content());
// The whole house among the camp's buildings (house.json, building).
const HOUSE = 'house';
// Where a character keeps each kind of goods, and as what the Encyklopedia has
// them (foreign in market.js).
const STORES = { resource: 'resources', herb: 'herbs', material: 'materials', potion: 'potions', dish: 'pantry', fish: 'pantry', crop: 'pantry', mineral: 'minerals' };
const FOREIGN = { dish: 'pantry', fish: 'pantry', crop: 'pantry' };

// How long after its tables came (the migration 0350) the first Chata is begun.
// Cloudflare may give some requests to the version before as long, which knows
// no such building and could not show a character that builds one.
const WAIT = 30 * 60000;
export async function houseReady(db, now) {
  const came = Number(await db.prepare("SELECT value FROM server_settings WHERE key = 'houses'").first('value'));
  if (now < came + WAIT) throw refused('soon', { minutes: Math.ceil((came + WAIT - now) / 60000) });
}

// A refusal by the name of its text (texts.errors in the data).
const STATUS = { locked: 403, no_house: 404, no_entry: 404, no_book: 403, invalid_room: 400, invalid_look: 400, invalid_wall: 400, invalid_answer: 400, invalid_gift: 400 };
export const refused = (code, vars = {}) => new ApiError(STATUS[code] ?? 409, code, rules().texts.errors[code].replace(/\{(\w+)\}/g, (whole, name) => vars[name] ?? whole));
// The same for a Block of the engine, or nothing for none.
function allowed(block) {
  if (block) throw refused(block.code, block);
}

const trophiesOf = (row) => heldTrophies(JSON.parse(row.discovered ?? '{}'), content());
// The Wystrój of a house with the trophies its character holds.
const decorOf = (house, row) => houseDecor(house, trophiesOf(row).length, content());
// The gifts of so much Wystrój, taken, waiting or to come (giftsOf in the engine).
function giftsNow(house, decor, row) {
  const titles = JSON.parse(row.achievements ?? '{}');
  const { owned } = cosmeticsOfRow(row);
  return giftsOf(house, decor, ({ achievement, cosmetic }) => Boolean(titles[achievement]) || owned.includes(cosmetic), content());
}
// Whom an item of the house is for (Wearer in the engine).
const wearerOf = (player) => ({ level: player.row.level, classId: gearKey(player.row.class_id, player.row.evolution, content()), classLevel: player.row.class_level, wornSlots: equippedItems(player).map((worn) => worn.slot) });

// ---- The house as it is now ----

// A house of anybody in SQL, by the id of its character: the level the camp has
// for it and what it keeps, null for nobody's; and the house out of that.
export const houseSql = (whose) =>
  houseOn() ? `(SELECT json_object('level', b.level, 'endsAt', b.ends_at, 'state', h.state) FROM buildings b LEFT JOIN houses h ON h.character_id = b.character_id WHERE b.character_id = ${whose} AND b.building_id = '${HOUSE}')` : 'NULL';
export function houseRead(found, now) {
  if (!found) return null;
  const { state, ...built } = JSON.parse(found);
  return houseFrom(state && JSON.parse(state), buildingLevel(built, now), now);
}
// The level of an explorer's cellar for the Najazdy (invasions.js).
export function cellarOf(found, now) {
  const house = houseRead(found, now);
  return house ? levelOf(house, 'cellar', content()) : 0;
}

// The house of the player's character from its row in `houses` (`kept`, or
// none) and its camp's buildings: with what time has brought, the Wystrój never
// less than it was, and the guests of today. `moved`: it is not as kept any
// more, so a look has to keep it.
function readHouse(kept, player, now) {
  const { row, buildings } = player;
  const state = kept && JSON.parse(kept.state);
  const built = houseFrom(state, buildingLevel(buildings[HOUSE], now), now);
  const decor = Math.max(kept?.decor ?? 0, decorOf(built, row));
  const house = guestsIn(built, player, decor, now);
  const moved = built.level > 0 && (!kept || kept.decor !== decor || JSON.stringify(houseState(house)) !== JSON.stringify(houseState(houseFrom(state, built.level, 0))));
  return { house, decor, likes: kept?.likes ?? 0, version: kept?.version ?? null, visited: kept?.visited_at ?? null, moved };
}

// With the guests of today, and of the night before where they stay for it.
function guestsIn(house, { row }, decor, now) {
  const { key, startsAt } = today(now);
  // What it knows is asked for only as somebody new comes.
  let known = null;
  const host = {
    id: row.id,
    level: row.level,
    classLevel: row.class_level,
    decor,
    get knows() {
      return (known ??= knownGoods(knowingCharacter(row), JSON.parse(row.discovered ?? '{}'), content()));
    },
  };
  return withGuests(house, host, { today: key, before: today(startsAt - 1).key }, content());
}

// The character of the request with its house, read together. `standing`: only
// one that stands; `beside(id)`: what else is asked in the same go, by the session's
// id, as `more`.
async function atHouse(context, { standing = true, beside = () => [] } = {}) {
  const db = context.env.DB;
  const { session, player, read } = await requirePlayer(context, (id) => [db.prepare(`SELECT state, decor, likes, version, visited_at FROM houses WHERE character_id = ${OF_SESSION.id}`).bind(id), ...beside(id)]);
  const { row } = player;
  if (!rowUnlocked(HOUSE, row)) throw refused('locked', { level: content().unlocksById.house.level });
  const found = readHouse(read[0].results[0], player, context.now);
  if (standing && found.house.level < 1) throw refused('no_house');
  return { db, session, player, row, read: found, more: read.slice(1) };
}

// What was read with the house changed.
const withHouse = (read, house, row) => ({ ...read, house, decor: Math.max(read.decor, decorOf(house, row)) });

// The writes that keep a house (withHouse), only while nobody has changed it
// since it was read. `level`: the one its Wystrój was counted with (settleHouses).
function houseWrites(db, row, { version, house, decor }) {
  const values = [JSON.stringify(houseState(house)), decor, house.level, house.build?.endsAt ?? null, row.id];
  return version === null
    ? [assertion(db, 'NOT EXISTS (SELECT 1 FROM houses WHERE character_id = ?)', [row.id]), db.prepare('INSERT INTO houses (state, decor, level, recount_at, character_id) VALUES (?, ?, ?, ?, ?)').bind(...values)]
    : [
        assertion(db, '(SELECT version FROM houses WHERE character_id = ?) = ?', [row.id, version]),
        db.prepare('UPDATE houses SET state = ?, decor = MAX(decor, ?), level = ?, recount_at = ?, version = version + 1 WHERE character_id = ?').bind(...values),
      ];
}

// The write that puts pieces into a character's goods and takes them away
// (`goods`, each { kind, key, count }, less than 0 to take), and with it `also`
// ({ sql, binds }, a SET's own). What is left at 0 goes, but for the camp's
// resources.
function goodsMoved(db, id, goods, also = []) {
  const moved = {};
  for (const { kind, key, count } of goods) {
    const by = (moved[STORES[kind]] ??= {});
    by[key] = (by[key] ?? 0) + count;
  }
  const sets = Object.entries(moved).map(([column, by]) => {
    const { sql, binds } = counted(`characters.${column}`, by);
    return { sql: `${column} = ${column === 'resources' ? sql : `(SELECT COALESCE(json_group_object(key, value), '{}') FROM json_each(${sql}) WHERE value > 0)`}`, binds };
  });
  const all = [...sets, ...also];
  return db.prepare(`UPDATE characters SET ${[...all.map((one) => one.sql), 'version = version + 1'].join(', ')} WHERE id = ?`).bind(...all.flatMap((one) => one.binds), id);
}
const resourcesOf = (amounts, sign) => Object.entries(amounts).map(([key, amount]) => ({ kind: 'resource', key, count: sign * amount }));

// ---- What the page shows ----

const percent = (share) => Math.round(share * 1000) / 10;

// What a level of a room gives, as the number in its words (`gives` in the
// data), or 0 for nothing yet: the main room, how many per cent larger an
// exchange with a guest is than at its first level; the cellar, how many per
// cent less a Najeźdźca takes; the hunter's room, the Wystrój of each trophy;
// the others, their own list of the data.
const VALUES = {
  main: (level) => Math.round(100 * exchangeGrowth(level, content())),
  cellar: (level) => percent(cellarKeeps(level, content())),
  hunter: (level) => trophyDecor(level, content()),
  guest: (level) => roomOf('guest', content()).guests[level - 1],
  common: (level) => roomOf('common', content()).visits[level - 1],
  attic: (level) => roomOf('attic', content()).hours[level - 1],
};
function given({ id, gives }, level) {
  const value = VALUES[id]?.(level);
  return gives && value ? gives.replace('{value}', decimalText(value, content())) : null;
}

function roomView(house, room) {
  const { id, name, description, cost } = room;
  if (!cost) return { id, name, description, level: null, effect: null, next: null };
  const level = levelOf(house, id, content());
  // After those under way and waiting, as the camp's buildings (houseBuilding).
  const planned = plannedRoom(house, id, content());
  const next = planned < topLevel(content()) ? planned + 1 : null;
  const [now, then] = [given(room, level), next && given(room, next)];
  return {
    id,
    name,
    description,
    level,
    effect: now,
    // `effect` only where the next level gives more than this one, the Wystrój
    // that any level adds, and the level the whole house needs first (`house`).
    next: next && { level: next, effect: then === now ? null : then, decor: rules().decor.level, cost: roomCost(id, next, content()), minutes: roomMinutes(next, content()), house: next > house.level ? next : null },
  };
}

// The slot of the whole house's look, which stands in no room.
const wholeSlot = () => rules().slots.find((slot) => !slot.room);
// The look each slot of the house shows, by its id, for its drawing.
export const looksOf = (house) => Object.fromEntries(slotsOf(house, content()).map((slot) => [slot.id, lookShown(house, slot)]));
const slotView = (house) => (slot) => ({
  id: slot.id,
  room: slot.room ?? null,
  name: slot.name,
  worn: slot.worn,
  put: slot.put,
  // `gift`: the Wystrój a look is given at, which is never sold.
  looks: slot.looks.map((look) => ({ id: look.id, name: look.name, cost: look.cost ?? null, decor: lookDecor(look, content()), owned: hasLook(house, slot, look), worn: lookShown(house, slot) === look.id, ...(look.gift && { gift: givenAt(slot.id, look.id, content()) }) })),
});

const goodView = ({ kind, key, count }) => ({ kind, key, name: goodLabel({ kind, key }), count, ...(kind === 'material' && { rarity: parseStack(key).rarityId }) });

// Those who wait for an answer, who came first first. Each is answered by its
// `key`, so that a page left open since yesterday answers nobody of today.
// `stayed`: the night before; `have`: how much of what one asks for the character
// has; `acorn`: how much of an acorn the exchange is, only once the oak is awake.
const guestKey = ({ day, n }) => `${day}/${n}`;
const waitingGuests = (house) => house.guests.filter((guest) => !guest.answer && rules().guests.some((one) => one.id === guest.id));
function guestsView(house, player, now) {
  const guests = waitingGuests(house);
  if (guests.length === 0) return [];
  const stocks = settlementGoods(player.row, player.items, now);
  const acorn = acornOf(player.row, exchangeDrops(house, content()));
  return guests.map((guest) => {
    const who = rules().guests.find((one) => one.id === guest.id);
    const request = who.asks.find(({ kind, key }) => kind === guest.ask.kind && (!key || key === guest.ask.key)) ?? who.asks[0];
    return { key: guestKey(guest), id: who.id, name: who.name, ...(guest.day !== today(now).key && { stayed: true }), says: request.says, asks: { ...goodView(guest.ask), have: goodStock(guest.ask, stocks, content()) }, leaves: goodView(guest.leave), ...(acorn && { acorn }) };
  });
}

// The trophies on the wall, place by place, null for an empty one and for that
// of a creature the game no longer has.
export const wallView = (house) =>
  Array.from({ length: wallPlaces(content()) }, (_, place) => {
    const trophy = content().trophyByMonster[house.wall[place]];
    return trophy ? { id: trophy.id, monster: trophy.monster, name: trophy.name, rarity: content().monstersById[trophy.monster].rarity } : null;
  });

// The trophies the character holds, how many more open the next chest of the
// Encyklopedia's tab Trofea (null once all are open), and the wall.
function trophiesView(house, held) {
  const next = content().encyclopedia.milestones.trophies.find((count) => count > held) ?? null;
  return { held, next: next && { count: next, left: next - held }, wall: wallView(house) };
}

// The week's find as the page tells it: a card's by the creature it is of, an
// item's by no more than its rarity, as it is long in the bag or gone from it.
function findView({ kind, key, count }) {
  if (kind === 'card') return { kind, name: content().monstersById[key]?.name ?? null, count };
  if (kind === 'pack') return { kind, name: content().cards.texts.packName, count };
  if (kind === 'item') return { kind, rarity: key, count };
  return goodView({ kind, key, count });
}

// What the Wystrój gives (house-decor.js on the page): the day's Punkty Czasu,
// those of the house's level and those of the Wystrój, one for each whole `each`;
// and its steps in order, each with the guests who begin to look in or a gift.
// The outline of an item not drawn yet is the best weapon the character can hold.
function givesView(house, decor, row) {
  const gifts = giftsNow(house, decor, row).map(({ id, at, name, timePoints, slot, look, rarity, cosmetic, achievement, taken, waits }) => {
    const step = (kind, more) => ({ at, gift: { id, kind, ...more, taken, waits } });
    if (timePoints) return step('time', { count: timePoints });
    if (look) return step('look', { name, slot, look });
    if (cosmetic) return step('frame', { name: name.replace('{name}', content().cosmeticsById[cosmetic].name), look: cosmetic });
    if (achievement) return step('title', { name: name.replace('{title}', titleOf(achievementOf(achievement, content()), row.appearance)) });
    const gear = gearKey(row.class_id, row.evolution, content());
    return step('item', { name, color: content().raritiesById[rarity].color, look: content().bases.findLast((base) => base.slot === 'weapon' && canUse(base.id, gear, content(), row.class_level))?.id });
  });
  const guests = [...new Set(rules().guests.map((guest) => guest.from))].filter((at) => at > 0).map((at) => ({ at, guests: rules().guests.filter((guest) => guest.from === at).map(({ id, name }) => ({ id, name })) }));
  const { house: own, decor: more } = dayPoints(house.level, decor, content());
  return { daily: { house: own, decor: more, each: rules().decor.each }, steps: [...guests, ...gifts].sort((a, b) => a.at - b.at) };
}

// From when there is something to do in the house (`houseNews`), for the dot on
// the Obóz's tab: { guest, points, attic, gifts, visitors }, each 0 while it waits, else the
// moment it does, or null for never (the next gift comes with the Wystrój, not
// with the time). Before the house stands, nothing; one that is being built has
// its guest and its Punkty Czasu from the build's end on. With them the look of
// the whole house (`look`), for the camp's board. `visited`: since when somebody
// has looked in whom the host has not seen (house-visitors.js), which waits too.
function newsOf(house, decor, visited, { row, buildings }, now) {
  const look = lookShown(house, wholeSlot());
  const { endsAt = null } = buildings[HOUSE] ?? {};
  if (house.level < 1) return { guest: endsAt, points: endsAt, attic: null, gifts: null, visitors: null, look };
  const [day, week] = [today(now), thisWeek(now)];
  const come = house.guests.some((guest) => guest.day === day.key || laterPeriod(guest.day, day.key));
  return {
    guest: !come || waitingGuests(house).length > 0 ? 0 : day.endsAt,
    points: samePeriod(house.points, day.key) ? day.endsAt : 0,
    attic: levelOf(house, 'attic', content()) < 1 ? null : samePeriod(house.attic?.week, week.key) ? week.endsAt : 0,
    gifts: giftsNow(house, decor, row).some((gift) => gift.waits) ? 0 : null,
    visitors: visited ? 0 : null,
    look,
  };
}
// The same with every answer about the character (playerStatements in
// characters.js), in the one question of a request, only where HOUSE is on: its
// house as kept (`player.house`).
export const houseNewsSql = (id) => (houseOn() ? `, (SELECT json_object('state', state, 'decor', decor, 'visited', visited_at) FROM houses WHERE character_id = ${id}) AS house` : '');
const keptOf = ({ house }) => (house ? JSON.parse(house) : { state: null, decor: 0 });
export function houseNews(player, now) {
  const { state, decor, visited } = keptOf(player);
  return newsOf(houseFrom(state && JSON.parse(state), buildingLevel(player.buildings[HOUSE], now), now), decor, visited, player, now);
}

// The player's own house: what of it stands, and what waits in it.
function houseView(player, { house, decor, likes }, now) {
  const { points, attic } = newsOf(house, decor, null, player, now);
  return {
    level: house.level,
    decor,
    gives: givesView(house, decor, player.row),
    likes,
    rooms: roomsOf(house, content()).map((room) => roomView(house, room)),
    build: house.build,
    queue: house.queue,
    looks: looksOf(house),
    slots: slotsOf(house, content()).map(slotView(house)),
    guests: guestsView(house, player, now),
    points: { count: dayPoints(house.level, decor, content()).count, at: points },
    attic: attic === null ? null : { at: attic, found: house.attic && samePeriod(house.attic.week, thisWeek(now).key) ? findView(house.attic) : null },
    visits: visitsCounted(house, content()),
    trophies: trophiesView(house, trophiesOf(player.row).length),
  };
}

// What every answer of the house says of it.
const told = (player, read, now) => ({ house: houseView(player, read, now), houseNews: newsOf(read.house, read.decor, read.visited, player, now) });

// The whole house among the buildings of the camp, as the camp's own screen has
// them (campView in characters.js), or null where the character has none yet:
// what it gives, and what comes with the next level, in words.
export function houseBuilding(player, now) {
  if (!houseOn() || !rowUnlocked(HOUSE, player.row)) return null;
  const { building } = rules();
  const queue = buildQueue(player.row);
  const level = buildingLevel(player.buildings[HOUSE], now);
  const planned = plannedLevel(building, player.buildings, queue);
  const next = planned < building.maxLevel ? planned + 1 : null;
  return {
    id: building.id,
    name: building.name,
    description: building.description,
    level,
    maxLevel: building.maxLevel,
    effect: level > 0 ? building.gives.replace('{value}', String(dayPoints(level, keptOf(player).decor, content()).count)) : null,
    next: next && { level: next, effect: building.adds[next - 1], minutes: buildMinutes(building, next, plannedLevel(content().camp, player.buildings, queue), content()), cost: upgradeCost(building, next) },
    queued: queue.filter((entry) => entry.buildingId === HOUSE).map((entry) => entry.level),
  };
}

// ---- The player's own house ----

// GET /api/house: the house, with today's guests and, as `visitors`, who has looked
// into it (house-visitors.js). What time has brought is kept at the first look at
// it, and those visitors are seen then.
export async function getHouse(context) {
  const { db, player, row, read, more } = await atHouse(context, { standing: false, beside: (id) => [visitorsAsked(context.env.DB, id)] });
  const writes = [...(read.moved ? houseWrites(db, row, read) : []), ...(read.visited === null ? [] : [visitorsSeen(db, row.id)])];
  if (writes.length > 0) {
    try {
      await atomically(db, writes);
    } catch (error) {
      // Another request kept it a moment ago: this one only shows it.
      if (!(error instanceof ApiError)) throw error;
    }
  }
  const { house, houseNews: news } = told(player, { ...read, visited: null }, context.now);
  return json({ house: { ...house, visitors: visitorsView(more[0].results, read.visited, context.now) }, houseNews: news });
}

// The answer to a change that cost or gave something: the house and the
// character as they are after it.
const both = (after, next, now, extra) => json({ ...extra, ...told(after, next, now), character: characterView(after, now) });

// A change of the house paid in the camp's resources, those the character
// lacks from the Skrzynia Konta. `lacking`: the refusal without enough.
async function paid(context, { db, session, player, row, read }, house, cost, lacking) {
  const hand = await goodsAtHand(db, player, wantsOf('resource', cost), context.now);
  if (missingFor(cost, walletOf(hand.player.row)).length > 0) throw refused(lacking);
  const next = withHouse(read, house, row);
  await hand.run([sameVersion(db, row), goodsMoved(db, row.id, resourcesOf(cost, -1)), ...houseWrites(db, row, next)]);
  return both(await loadPlayer(db, session.userId), next, context.now, hand.told);
}

// A change of the house alone, which costs nothing.
async function changed(context, { db, player, row, read }, house) {
  const next = withHouse(read, house, row);
  await atomically(db, houseWrites(db, row, next));
  return json(told(player, next, context.now));
}

// A change of the house with `statements` that change its character too.
async function gained(context, { db, row, read }, house, statements, extra) {
  const next = withHouse(read, house, row);
  const after = await keptAndLoaded(db, row.id, [sameVersion(db, row), ...statements, ...houseWrites(db, row, next)]);
  return both(after, next, context.now, extra);
}

// POST /api/house/build { room }: the next level of a room begun, or put into the
// queue, paid now; none above the house's own. The queue holds as many as the
// camp's, more with the Dłuższa kolejka budowy (queueSizeOf).
export async function buildRoom(context) {
  const at = await atHouse(context);
  const { room } = await readJson(context.request);
  allowed(buildBlock(at.read.house, room, queueSizeOf(at.player), content()));
  const { house, build } = beginBuild(at.read.house, room, context.now, content());
  return paid(context, at, house, build.cost, 'not_enough');
}

// POST /api/house/cancel { room, level }: a build called off, under way or waiting,
// with the higher levels of its room after it, for all they cost. Without a room it
// is the one under way, as a page from before the queue asks.
export async function cancelBuild(context) {
  const at = await atHouse(context);
  const { build } = at.read.house;
  if (!build) throw refused('not_building');
  const { room = build.room, level = build.level } = await readJson(context.request);
  const called = buildCancelled(at.read.house, room, level, context.now);
  if (!called) throw refused('not_queued');
  return gained(context, at, called.house, [goodsMoved(at.db, at.row.id, resourcesOf(called.refund, 1))], { refund: called.refund });
}

// POST /api/time/skip { target: 'room', minutes } (time.js): Punkty Czasu on the build
// under way, as on one of the camp's (the author, 28.12.2026: „Rozbudowa izb w Chacie
// nie pozwala przewijać punktami czasu”). `toSpend`: how many of a character's may go.
export async function skipRoom(context, toSpend) {
  const at = await atHouse(context);
  if (!at.read.house.build) throw refused('not_building');
  const { spent, house } = buildSkipped(at.read.house, context.now, toSpend(at.row));
  return gained(
    context,
    at,
    house,
    [
      assertion(at.db, '(SELECT time_points FROM characters WHERE id = ?) >= ?', [at.row.id, spent]),
      at.db.prepare('UPDATE characters SET time_points = time_points - ?, version = version + 1 WHERE id = ?').bind(spent, at.row.id),
    ],
    { spent },
  );
}

// POST /api/house/look/buy { slot, look }: a look bought for good, and put on.
export async function buyLook(context) {
  const at = await atHouse(context);
  const { slot, look } = await readJson(context.request);
  allowed(lookBlock(at.read.house, slot, look, true, content()));
  return paid(context, at, withLookBought(at.read.house, slot, look), lookOf(slot, look, content()).look.cost, 'not_enough_look');
}

// POST /api/house/look { slot, look }: one of the player's looks put on.
export async function chooseLook(context) {
  const at = await atHouse(context);
  const { slot, look } = await readJson(context.request);
  allowed(lookBlock(at.read.house, slot, look, false, content()));
  return changed(context, at, withLook(at.read.house, slot, look));
}

// GET /api/house/trophies: the trophies to choose from, the one won last
// first, and the lands they come from, in the order of the Encyklopedia.
export async function getTrophies(context) {
  const { row } = await atHouse(context);
  const trophies = newestTrophies(JSON.parse(row.discovered ?? '{}'), content());
  const from = new Set(trophies.map((trophy) => trophy.land));
  return json({ trophies, lands: content().regions.filter((region) => from.has(region.id)).map(({ id, name }) => ({ id, name })) });
}

// POST /api/house/wall { trophies }: the trophies on the wall, place by place,
// by the creatures they are of, null for a place left empty.
export async function hangTrophies(context) {
  const at = await atHouse(context);
  const { trophies } = await readJson(context.request);
  const block = wallBlock(at.read.house, trophies, trophiesOf(at.row), content());
  if (block) throw refused(block.code, { ...block, count: wallPlaces(content()) });
  return changed(context, at, { ...at.read.house, wall: trophies });
}

// POST /api/house/points: the day's Punkty Czasu, once a Polish day.
export async function takePoints(context) {
  const at = await atHouse(context);
  const { house } = at.read;
  const day = today(context.now).key;
  if (samePeriod(house.points, day)) throw refused('points_taken');
  const points = dayPoints(house.level, at.read.decor, content()).count;
  return gained(context, at, { ...house, points: day }, [at.db.prepare('UPDATE characters SET time_points = time_points + ?, version = version + 1 WHERE id = ?').bind(points, at.row.id)], { points });
}

// POST /api/house/guest { key, accept }: the guest of that key, as the page
// shows it, gets what it asks for and leaves its good, or is refused; gone
// either way. What the character lacks of it comes from the Skrzynia Konta, as the
// gifts to the residents do (a player, 29.12.2026), and what it leaves is no find of
// the character's (foreign). The exchange ripens the acorns of the oak of the Bractwa,
// once it is awake.
export async function answerGuest(context) {
  const at = await atHouse(context);
  const { player, row, read } = at;
  const { key, accept } = await readJson(context.request);
  if (typeof accept !== 'boolean') throw refused('invalid_answer');
  const guest = waitingGuests(read.house).find((one) => guestKey(one) === key);
  if (!guest) throw refused('no_guest');
  const house = { ...read.house, guests: read.house.guests.map((one) => (one === guest ? { ...one, answer: accept ? 'given' : 'refused' } : one)) };
  if (!accept) return changed(context, at, house);
  const { ask, leave } = guest;
  const hand = await goodsAtHand(at.db, player, wantsOf(FOREIGN[ask.kind] ?? ask.kind, { [ask.key]: ask.count }), context.now);
  if (goodStock(ask, settlementGoods(hand.player.row, player.items, context.now), content()) < ask.count) throw refused('not_enough_guest');
  const others = foreign({ [FOREIGN[leave.kind] ?? leave.kind]: { [leave.key]: leave.count } });
  const drops = exchangeDrops(read.house, content());
  const also = [{ sql: `foreign_stacks = ${others.sql}`, binds: others.binds }];
  if (oakAwake(row)) also.push({ sql: 'settlement = ?', binds: [JSON.stringify(withDrops(row, JSON.parse(row.settlement ?? '{}'), drops))] });
  const next = withHouse(read, house, row);
  await hand.run([sameVersion(at.db, row), goodsMoved(at.db, row.id, [{ ...ask, count: -ask.count }, leave], also), ...houseWrites(at.db, row, next)]);
  return both(await loadPlayer(at.db, at.session.userId), next, context.now, { left: goodView(leave), acorn: acornOf(row, drops), ...hand.told });
}

// POST /api/house/attic: the attic searched, once a calendar week: what it
// holds goes to the character's goods, an item to the bag, which has to have
// room for it, else the attic waits. A card comes as from any other source
// (sourceCards), and where none is left to come, something else is there.
export async function searchAttic(context) {
  const at = await atHouse(context);
  const { db, player, row, read } = at;
  const { now } = context;
  const room = levelOf(read.house, 'attic', content());
  if (room < 1) throw refused('no_room', { level: roomOf('attic', content()).from });
  const week = thisWeek(now).key;
  if (samePeriod(read.house.attic?.week, week)) throw refused('searched');
  const whose = { id: row.id, week, level: row.level, room };
  let find = atticFind({ ...whose, cards: cardsDropFor(row) }, content());
  const cards = find.kind === 'card' ? await sourceCards(db, row, [`${row.id}:${week}:attic-card`], 1) : null;
  if (find.kind === 'card' && !cards) find = atticFind({ ...whose, cards: false }, content());
  const searched = (found, statements, told_) => gained(context, at, { ...read.house, attic: { week, ...found } }, statements, { found: told_ });
  if (cards) {
    const [card] = cards.cards;
    const found = cards.ids.length > 0 ? { kind: 'card', key: cards.ids[0], count: 1 } : { kind: 'pack', count: 1 };
    return searched(found, cardGains(db, row, cards.ids, now, cards.packs), { ...findView(found), name: card.name });
  }
  if (find.kind === 'item') {
    if (bagPlaces(player) >= bagCapacityOf(player, now)) throw refused('bag_full');
    const item = atticItem({ id: row.id, week, ...wearerOf(player) }, content());
    const found = { kind: 'item', key: item.rarity, count: 1 };
    return searched(found, [goodsMoved(db, row.id, []), ...itemInserts(db, row, item, now)], { ...findView(found), name: itemName(item, content()) });
  }
  return searched(find, [goodsMoved(db, row.id, [find])], findView(find));
}

// POST /api/house/gift { gift }: a gift of the Wystrój that waits, once and for
// good: Punkty Czasu; a look, to be put on like a bought one; an item drawn for
// the character as it is now, into the bag, which has to have room for it; an
// ornament, as bought in the Sklep Systemu; or a title, as claimed among the
// Osiągnięcia, so that it can be worn at once.
export async function takeGift(context) {
  const at = await atHouse(context);
  const { db, player, row, read } = at;
  const { now } = context;
  const { gift: id } = await readJson(context.request);
  const gift = giftsNow(read.house, read.decor, row).find((one) => one.id === id);
  if (!gift) throw refused('invalid_gift');
  if (gift.taken) throw refused('gift_taken');
  if (!gift.waits) throw refused('gift_early', { decor: gift.at });
  const item = gift.rarity ? houseItem({ seed: `${row.id}:house-gift:${gift.id}`, rarity: gift.rarity, ...wearerOf(player) }, content()) : null;
  if (item && bagPlaces(player) >= bagCapacityOf(player, now)) throw refused('gift_bag_full');
  const also = [];
  if (gift.timePoints) also.push({ sql: 'time_points = time_points + ?', binds: [gift.timePoints] });
  if (gift.cosmetic) {
    const cosmetics = cosmeticsOfRow(row);
    also.push({ sql: 'cosmetics = ?', binds: [JSON.stringify({ ...cosmetics, owned: [...cosmetics.owned, gift.cosmetic] })] });
  }
  if (gift.achievement) also.push({ sql: 'achievements = ?', binds: [JSON.stringify({ ...JSON.parse(row.achievements ?? '{}'), [gift.achievement]: now })] });
  return gained(context, at, withGift(read.house, gift), [goodsMoved(db, row.id, [], also), ...itemInserts(db, row, item, now)], { gift: { id: gift.id, ...(item && { item: itemName(item, content()) }) } });
}

// ---- For the rest of the game ----

// A house stands from the moment the camp has built it. Its own row comes only with
// its owner's first look or with the cron, a minute later at the most: until then its
// Wystrój is counted as it is asked for, and whoever leaves something there begins
// the row.
export const decorShown = (decor, house, row) => decor || decorOf(house, row);
export const houseBegun = (db, id, house, row) =>
  db.prepare('INSERT INTO houses (character_id, state, decor, level) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING').bind(id, JSON.stringify(houseState(house)), decorOf(house, row), house.level);

// The Chata on a character's card (characterProfile in characters.js), null without
// one; and whether a friend has one (community.js), by the camp's building in SQL.
export function houseOnCard(player, now) {
  const level = buildingLevel(player.buildings[HOUSE], now);
  const { state, decor } = keptOf(player);
  return level < 1 ? null : { decor: decorShown(decor, houseFrom(state && JSON.parse(state), level, now), player.row) };
}
export const houseBuilt = (whose) => (houseOn() ? `(SELECT json_object('level', level, 'endsAt', ends_at) FROM buildings WHERE character_id = ${whose} AND building_id = '${HOUSE}')` : 'NULL');
export const houseStands = (built, now) => Boolean(built) && buildingLevel(JSON.parse(built), now) > 0;

// Trophies won (trophiesWon in characters.js) raise the Wystrój: the write,
// for their own batch, that has it counted anew.
export const houseRecount = (db, characterId, now) => db.prepare('UPDATE houses SET recount_at = MIN(COALESCE(recount_at, ?1), ?1), version = version + 1 WHERE character_id = ?2').bind(now, characterId);

// The cron's part (index.js): the Wystrój counted anew where a room was
// finished, a trophy won, or the camp raised the house itself since its last
// count (`level`), so the Ranking has it whether its owner looks or not; so many
// of them in a run, the rest the next minute. A house the camp has raised within
// a day is looked for, as nobody writes that down.
const AT_ONCE = 100;
const DAY = 86_400_000;
export async function settleHouses(db, now) {
  if (!houseOn()) return;
  const { results } = await db
    .prepare(
      `SELECT c.id, c.discovered, h.version, ${houseSql('c.id')} AS house FROM (
         SELECT character_id FROM houses WHERE recount_at <= ?1
         UNION SELECT b.character_id FROM buildings b LEFT JOIN houses h ON h.character_id = b.character_id
           WHERE b.building_id = '${HOUSE}' AND b.ends_at <= ?1 AND b.ends_at > ?2 AND COALESCE(h.level, 0) < b.level
         LIMIT ?3
       ) due JOIN characters c ON c.id = due.character_id LEFT JOIN houses h ON h.character_id = c.id`,
    )
    .bind(now, now - DAY, AT_ONCE)
    .all();
  const due = results.map((one) => ({ ...one, house: houseRead(one.house, now) })).filter((one) => one.house?.level > 0);
  if (due.length === 0) return;
  await db.batch(
    due.map(({ house, version, ...one }) =>
      version === null
        ? houseBegun(db, one.id, house, one)
        : db.prepare('UPDATE houses SET decor = MAX(decor, ?), level = ?, recount_at = ? WHERE character_id = ? AND version = ?').bind(decorOf(house, one), house.level, house.build?.endsAt ?? null, one.id, version),
    ),
  );
}
