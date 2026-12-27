// The Chata over the API (house.js in the engine, data/house.json;
// DECISIONS.md, „Chata: zasady, dane i serwer”): a character's own house in
// the Obóz, only where HOUSE is on (elsewhere index.js has no routes of it),
// from the level of its unlock. One room is built at a time, beside the
// camp's own builds, for the camp's resources, the Skrzynia Konta's too
// (at-hand.js); a build called off gives everything back. A look is bought
// once and then changed freely. The guest of a day is kept as the day's
// first look drew it, so nothing changes it till midnight, and is answered
// once. Others see the house by its character's name and may leave it one
// „Podoba mi się” a day.
//
// A house has a row of its own (`houses`) from its first build on, read in
// one go with its character. Every change is one batch that holds only while
// the house, and the character where it pays or gets something, are as read
// (atomic.js), so two taps at once do one thing.

import {
  beginBuild,
  buildBlock,
  cellarKeeps,
  guestOf,
  hasLook,
  houseAt,
  houseDecor,
  levelOf,
  lookBlock,
  lookDecor,
  lookOf,
  lookShown,
  newHouse,
  roomCost,
  roomMinutes,
  topLevel,
  trophyDecor,
  wallBlock,
  wallPlaces,
  withLook,
  withLookBought,
} from '../engine/house.js';
import { heldTrophies, missingFor, newestTrophies, parseStack, questPeriod, samePeriod, wantsOf } from '../engine/index.js';
import { decimalText } from '../engine/text.js';
import { goodsAtHand } from './at-hand.js';
import { assertion, atomically, sameVersion } from './atomic.js';
import { characterView, keptAndLoaded, loadPlayer, requirePlayer, walletOf } from './characters.js';
import { content } from './content.js';
import { houseOn } from './features.js';
import { ApiError, json, readJson } from './http.js';
import { rowUnlocked } from './kept.js';
import { nameKey } from './names.js';
import { addTo } from './professions.js';
import { OWN_CHARACTERS } from './roles.js';
import { OF_SESSION, requirePlayable, requirePlayableWith } from './sessions.js';
import { goodLabel } from './settlement.js';

const rules = () => content().house;
const today = (now) => questPeriod('daily', now, content());
// Where a character keeps each kind of the goods a guest leaves.
const STORES = { herb: 'herbs', material: 'materials', potion: 'potions', dish: 'pantry' };

// A refusal by the name of its text (texts.errors in the data).
const STATUS = { locked: 403, no_house: 404, invalid_room: 400, invalid_look: 400, invalid_wall: 400, invalid_answer: 400 };
const refused = (code, vars = {}) => new ApiError(STATUS[code] ?? 409, code, rules().texts.errors[code].replace(/\{(\w+)\}/g, (whole, name) => vars[name] ?? whole));

const trophiesOf = (row) => heldTrophies(JSON.parse(row.discovered ?? '{}'), content());
// The Wystrój of a house with the trophies its character holds.
const decorOf = (house, row) => houseDecor(house, trophiesOf(row).length, content());

// ---- The house as it is now ----

// The house of a character from its row in `houses` (`kept`, or none): the
// build whose time has passed counted in, the Wystrój with what it has
// brought and the trophies won since, never less than it was, and the guest
// of today. `moved`: it is not as kept any more, so a look has to keep it.
function readHouse(kept, row, now) {
  const stored = kept ? JSON.parse(kept.state) : newHouse();
  const built = houseAt(stored, now);
  const decor = Math.max(kept?.decor ?? 0, decorOf(built, row));
  const house = withGuest(built, row, decor, now);
  return { house, decor, likes: kept?.likes ?? 0, version: kept?.version ?? null, moved: house !== stored || (kept?.decor ?? 0) !== decor };
}

// With today's guest in place of the one of a day gone by.
function withGuest(house, row, decor, now) {
  const day = today(now).key;
  if (samePeriod(house.guest?.day, day)) return house;
  const guest = guestOf({ id: row.id, day, level: row.level, classLevel: row.class_level, room: levelOf(house, 'main'), decor }, content());
  return guest ? { ...house, guest } : house;
}

// The character of the request with its house, read together.
async function atHouse(context) {
  const db = context.env.DB;
  const { session, player, read } = await requirePlayer(context, (id) => [db.prepare(`SELECT state, decor, likes, version FROM houses WHERE character_id = ${OF_SESSION.id}`).bind(id)]);
  const { row } = player;
  if (!rowUnlocked('house', row)) throw refused('locked', { level: content().unlocksById.house.level });
  return { db, session, player, row, read: readHouse(read[0].results[0], row, context.now) };
}

// What was read with the house changed.
const withHouse = (read, house, row) => ({ ...read, house, decor: Math.max(read.decor, decorOf(house, row)) });

// The writes that keep a house (withHouse), only while nobody has changed it
// since it was read.
function houseWrites(db, row, { version, house, decor }) {
  const values = [JSON.stringify(house), decor, house.build?.endsAt ?? null, row.id];
  return version === null
    ? [assertion(db, 'NOT EXISTS (SELECT 1 FROM houses WHERE character_id = ?)', [row.id]), db.prepare('INSERT INTO houses (state, decor, recount_at, character_id) VALUES (?, ?, ?, ?)').bind(...values)]
    : [
        assertion(db, '(SELECT version FROM houses WHERE character_id = ?) = ?', [row.id, version]),
        db.prepare('UPDATE houses SET state = ?, decor = MAX(decor, ?), recount_at = ?, version = version + 1 WHERE character_id = ?').bind(...values),
      ];
}

// The write that takes resources from a character (or with `sign` 1 gives
// them back), and puts `goods` ({ sql, binds } of addTo) with its own.
function resourcesMoved(db, id, amounts, sign, goods = { sql: '', binds: [] }) {
  const moved = Object.entries(amounts).map(([resource, amount]) => [`$."${resource}"`, sign * amount]);
  return db
    .prepare(`UPDATE characters SET resources = json_set(resources, ${moved.map(() => '?, COALESCE(json_extract(resources, ?), 0) + ?').join(', ')})${goods.sql}, version = version + 1 WHERE id = ?`)
    .bind(...moved.flatMap(([path, amount]) => [path, path, amount]), ...goods.binds, id);
}

// ---- What the page shows ----

const percent = (share) => Math.round(share * 1000) / 10;

// What a level of a room gives, as the number in its words (`gives` in the
// data): the cellar, how many per cent less a Najeźdźca takes; the hunter's
// room, the Wystrój of each trophy. A room without words of its own says it
// all in its description.
const VALUES = {
  cellar: (level) => percent(cellarKeeps(level, content())),
  hunter: (level) => trophyDecor(level, content()),
};
const given = ({ id, gives }, level) => (gives && VALUES[id] ? gives.replace('{value}', decimalText(VALUES[id](level), content())) : null);

function roomView(house, room) {
  const { id, name, description } = room;
  const level = levelOf(house, id);
  const next = level < topLevel(content()) ? level + 1 : null;
  const [now, then] = [given(room, level), next && given(room, next)];
  return {
    id,
    name,
    description,
    level,
    maxLevel: topLevel(content()),
    effect: level > 0 ? now : null,
    // Why it cannot be built yet, in words, null where it can: the main room
    // comes first.
    shut: id === 'main' || levelOf(house, 'main') > 0 ? null : rules().texts.errors.main_first,
    // `effect` only where the next level gives more than this one, and the
    // Wystrój that any level adds.
    next: next && { level: next, effect: then === now ? null : then, decor: rules().decor.level, cost: roomCost(id, next, content()), minutes: roomMinutes(next, content()) },
  };
}

// The slots with looks to choose from (one without a drawing yet has none),
// and the look each of them shows, by its id, for the drawing of the house.
const slotsShown = () => rules().slots.filter((slot) => slot.looks.length > 0);
const looksOf = (house) => Object.fromEntries(slotsShown().map((slot) => [slot.id, lookShown(house, slot)]));
const slotView = (house) => (slot) => ({
  id: slot.id,
  room: slot.room ?? null,
  name: slot.name,
  worn: slot.worn,
  looks: slot.looks.map((look) => ({ id: look.id, name: look.name, cost: look.cost ?? null, decor: lookDecor(look, content()), owned: hasLook(house, slot, look), worn: lookShown(house, slot) === look.id })),
});

// Those at the door, none before the main room stands and once answered. The
// page answers one by its `key`, so that a page left open since yesterday
// answers nobody of today.
const guestsView = (house) =>
  [house.guest].filter((guest) => guest && !guest.answer).flatMap((guest) => {
    const who = rules().guests.find((one) => one.id === guest.id);
    return who ? [{ key: guest.day, id: who.id, name: who.name, says: who.says, asks: { resource: who.resource, amount: guest.amount }, leaves: goodView(guest) }] : [];
  });
const goodView = ({ kind, key, count }) => ({ kind, key, name: goodLabel({ kind, key }), count, ...(kind === 'material' && { rarity: parseStack(key).rarityId }) });

// The trophies on the wall, place by place, null for an empty one and for that
// of a creature the game no longer has.
const wallView = (house) =>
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

// The player's own house. `nextGuestAt`: when somebody else will look in, the
// next Polish midnight, null before there is a room to look into.
function houseView(row, { house, decor, likes }, now) {
  return {
    decor,
    likes,
    rooms: rules().rooms.map((room) => roomView(house, room)),
    build: house.build,
    looks: looksOf(house),
    slots: slotsShown().map(slotView(house)),
    guests: guestsView(house),
    nextGuestAt: levelOf(house, 'main') > 0 ? today(now).endsAt : null,
    trophies: trophiesView(house, trophiesOf(row).length),
  };
}

// From when somebody waits at the door, for the dot on the Obóz's tab
// (`houseNews`): 0 while a guest does, or will as soon as the player looks in;
// else the moment it begins, the next midnight or the end of the main room's
// build; null while there is no room to look into.
function guestAt(house, now) {
  const { key, endsAt } = today(now);
  if (levelOf(house, 'main') < 1) return house.build?.room === 'main' ? house.build.endsAt : null;
  return samePeriod(house.guest?.day, key) && house.guest.answer ? endsAt : 0;
}
// The same with every answer about the character (playerStatements in
// characters.js), in the one question of a request, only where HOUSE is on.
export const houseNewsSql = (id) => (houseOn() ? `, (SELECT state FROM houses WHERE character_id = ${id}) AS house` : '');
export const houseNews = (state, now) => ({ guestAt: state ? guestAt(houseAt(JSON.parse(state), now), now) : null });

// What every answer of the house says of it.
const told = (row, read, now) => ({ house: houseView(row, read, now), houseNews: { guestAt: guestAt(read.house, now) } });

// ---- The player's own house ----

// GET /api/house: the house, with today's guest. What time has brought is
// kept at the first look at it.
export async function getHouse(context) {
  const { db, row, read } = await atHouse(context);
  if (read.moved) {
    try {
      await atomically(db, houseWrites(db, row, read));
    } catch (error) {
      // Another request kept it a moment ago: this one only shows it.
      if (!(error instanceof ApiError)) throw error;
    }
  }
  return json(told(row, read, context.now));
}

// The answer to a change that cost or gave something: the house and the
// character as they are after it.
const both = (after, next, now, extra) => json({ ...extra, ...told(after.row, next, now), character: characterView(after, now) });

// A change of the house paid in the camp's resources, those the character
// lacks from the Skrzynia Konta. `lacking`: the refusal without enough.
async function paid(context, { db, session, player, row, read }, house, cost, lacking) {
  const hand = await goodsAtHand(db, player, wantsOf('resource', cost), context.now);
  if (missingFor(cost, walletOf(hand.player.row)).length > 0) throw refused(lacking);
  const next = withHouse(read, house, row);
  await hand.run([sameVersion(db, row), resourcesMoved(db, row.id, cost, -1), ...houseWrites(db, row, next)]);
  return both(await loadPlayer(db, session.userId), next, context.now, hand.told);
}

// A change of the house alone, which costs nothing.
async function changed(context, { db, row, read }, house) {
  const next = withHouse(read, house, row);
  await atomically(db, houseWrites(db, row, next));
  return json(told(row, next, context.now));
}

// POST /api/house/build { room }: the next level of a room begun, one at a
// time.
export async function buildRoom(context) {
  const at = await atHouse(context);
  const { room } = await readJson(context.request);
  const block = buildBlock(at.read.house, room, content());
  if (block) throw refused(block);
  const house = beginBuild(at.read.house, room, context.now, content());
  return paid(context, at, house, house.build.cost, 'not_enough');
}

// POST /api/house/cancel: the build under way called off, for all it cost.
export async function cancelBuild(context) {
  const { db, row, read } = await atHouse(context);
  const { build } = read.house;
  if (!build) throw refused('not_building');
  const next = withHouse(read, { ...read.house, build: null }, row);
  const after = await keptAndLoaded(db, row.id, [sameVersion(db, row), resourcesMoved(db, row.id, build.cost, 1), ...houseWrites(db, row, next)]);
  return both(after, next, context.now, { refund: build.cost });
}

// POST /api/house/look/buy { slot, look }: a look bought for good, and put on.
export async function buyLook(context) {
  const at = await atHouse(context);
  const { slot, look } = await readJson(context.request);
  const block = lookBlock(at.read.house, slot, look, true, content());
  if (block) throw refused(block);
  return paid(context, at, withLookBought(at.read.house, slot, look), lookOf(slot, look, content()).look.cost, 'not_enough_look');
}

// POST /api/house/look { slot, look }: one of the player's looks put on.
export async function chooseLook(context) {
  const at = await atHouse(context);
  const { slot, look } = await readJson(context.request);
  const block = lookBlock(at.read.house, slot, look, false, content());
  if (block) throw refused(block);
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
  if (block) throw refused(block, { count: wallPlaces(content()) });
  return changed(context, at, { ...at.read.house, wall: trophies });
}

// POST /api/house/guest { key, accept }: the guest of that key, as the page
// shows it, gets what it asks for and leaves its good, or is refused; gone
// either way until tomorrow. It takes the character's own resources alone,
// as everything given away does.
export async function answerGuest(context) {
  const at = await atHouse(context);
  const { db, row, read } = at;
  const { key: asked, accept } = await readJson(context.request);
  if (typeof accept !== 'boolean') throw refused('invalid_answer');
  const guest = guestsView(read.house).find((one) => one.key === asked);
  if (!guest) throw refused('no_guest');
  const house = { ...read.house, guest: { ...read.house.guest, answer: accept ? 'given' : 'refused' } };
  if (!accept) return changed(context, at, house);
  const cost = { [guest.asks.resource]: guest.asks.amount };
  if (missingFor(cost, walletOf(row)).length > 0) throw refused('not_enough_guest');
  const { kind, key, count } = guest.leaves;
  const next = withHouse(read, house, row);
  const after = await keptAndLoaded(db, row.id, [sameVersion(db, row), resourcesMoved(db, row.id, cost, -1, addTo(STORES[kind], { [key]: count })), ...houseWrites(db, row, next)]);
  return both(after, next, context.now, { left: guest.leaves });
}

// ---- Visits ----

// The Ranking's list of houses (by=house, community.js) by their Wystrój, a
// tie going to the higher level as in its other lists.
export const HOUSE_RANKING = { join: ' JOIN houses h ON h.character_id = c.id', where: ' AND h.decor > 0', order: 'h.decor DESC, c.level DESC, c.xp DESC, c.id' };

// The house of the character of a name, of one a player plays or has set
// aside, as the Ranking and the cards show characters: one removed, or kept
// aside by the test version, has none.
const NAMED = `SELECT c.id, c.user_id, c.name, h.state, h.decor, h.likes FROM characters c LEFT JOIN houses h ON h.character_id = c.id WHERE c.name_key = ?1 AND c.${OWN_CHARACTERS}`;

// That row with its house, or a refusal where there is none to look into.
function requireStanding(found, now) {
  if (!found) throw new ApiError(404, 'no_character', 'Nie ma takiej postaci.');
  const house = found.state ? houseAt(JSON.parse(found.state), now) : newHouse();
  if (levelOf(house, 'main') < 1) throw refused('no_house');
  return { ...found, house };
}

// GET /api/house/visit/:name: anybody's house as any player signed in sees
// it: its rooms, looks and wall, its Wystrój with the place it has in the
// Ranking, its „Podoba mi się” and whether the player's own is among today's.
export async function visitHouse(context) {
  const db = context.env.DB;
  const key = nameKey(String(context.params.name ?? ''));
  const { join, where, order } = HOUSE_RANKING;
  const { session, read } = await requirePlayableWith(context, (id) => [
    db.prepare(NAMED).bind(key),
    db.prepare(`SELECT place FROM (SELECT c.name_key, ROW_NUMBER() OVER (ORDER BY ${order}) AS place FROM characters c${join} WHERE c.${OWN_CHARACTERS}${where}) WHERE name_key = ?`).bind(key),
    db
      .prepare(`SELECT 1 FROM house_likes WHERE user_id = ${OF_SESSION.account} AND day >= ?2 AND house_id = (SELECT id FROM characters WHERE name_key = ?3 AND ${OWN_CHARACTERS})`)
      .bind(id, today(context.now).key, key),
  ]);
  const [[named], [ranked], [liked]] = read.map((one) => one.results);
  const { house, ...found } = requireStanding(named, context.now);
  return json({
    visit: {
      name: found.name,
      own: found.user_id === session.userId,
      decor: found.decor,
      place: ranked?.place ?? null,
      likes: found.likes,
      liked: Boolean(liked),
      rooms: rules().rooms.map(({ id, name }) => ({ id, name, level: levelOf(house, id) })),
      looks: looksOf(house),
      wall: wallView(house),
    },
  });
}

// POST /api/house/like { name }: „Podoba mi się”, once a day for each account
// and house, never in a house of one's own.
export async function likeHouse(context) {
  const session = await requirePlayable(context);
  const { name } = await readJson(context.request);
  const db = context.env.DB;
  const { id, user_id: owner } = requireStanding(await db.prepare(NAMED).bind(nameKey(String(name ?? ''))).first(), context.now);
  if (owner === session.userId) throw refused('own_house');
  const day = today(context.now).key;
  const [, , counted] = await atomically(
    db,
    [
      assertion(db, 'NOT EXISTS (SELECT 1 FROM house_likes WHERE house_id = ? AND user_id = ? AND day >= ?)', [id, session.userId, day]),
      db.prepare('INSERT INTO house_likes (house_id, user_id, day) VALUES (?, ?, ?) ON CONFLICT (house_id, user_id) DO UPDATE SET day = excluded.day').bind(id, session.userId, day),
      db.prepare('UPDATE houses SET likes = likes + 1 WHERE character_id = ? RETURNING likes').bind(id),
    ],
    () => refused('liked'),
  );
  return json({ likes: counted.results[0].likes, liked: true });
}

// What a character's card tells of its house (characterProfile in
// characters.js), for the way there: null without one.
export const houseAsked = (db, whose, value) => db.prepare(`SELECT decor, likes FROM houses WHERE character_id = ${whose} AND decor > 0`).bind(value);

// ---- For the rest of the game ----

// Trophies won (trophiesWon in characters.js) raise the Wystrój: the write,
// for their own batch, that has it counted anew.
export const houseRecount = (db, characterId, now) => db.prepare('UPDATE houses SET recount_at = MIN(COALESCE(recount_at, ?1), ?1), version = version + 1 WHERE character_id = ?2').bind(now, characterId);

// The cron's part (index.js): the Wystrój counted anew where a build has
// ended or a trophy was won, so the Ranking has it whether its owner looks or
// not; so many of them in a run, the rest the next minute.
const AT_ONCE = 100;
export async function settleHouses(db, now) {
  if (!houseOn()) return;
  const { results } = await db.prepare('SELECT h.character_id, h.state, h.version, c.discovered FROM houses h JOIN characters c ON c.id = h.character_id WHERE h.recount_at <= ? ORDER BY h.recount_at LIMIT ?').bind(now, AT_ONCE).all();
  if (results.length === 0) return;
  await db.batch(
    results.map((one) => {
      const house = houseAt(JSON.parse(one.state), now);
      return db
        .prepare('UPDATE houses SET decor = MAX(decor, ?), recount_at = ? WHERE character_id = ? AND version = ?')
        .bind(decorOf(house, one), house.build?.endsAt ?? null, one.character_id, one.version);
    }),
  );
}

// The house of an explorer for the Najazdy (invasions.js): in SQL, by the id
// of its character, and the level of its cellar from what that gives.
export const houseSql = (whose) => (houseOn() ? `(SELECT state FROM houses WHERE character_id = ${whose})` : 'NULL');
export const cellarOf = (state, now) => (state ? levelOf(houseAt(JSON.parse(state), now), 'cellar') : 0);
