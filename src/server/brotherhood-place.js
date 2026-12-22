// The place of the brotherhoods over the API (brotherhood-place.js in the
// engine; DECISIONS.md, „Bractwa: Fallout Shelter i relacje jak w Stardew
// Valley”): the four huts of the Teren Bractw with their rooms and people,
// only where BROTHERHOODS is on (features.js). A character's place is made
// at the first look (startPlace, from the reputation held) and kept in a
// table of its own, brotherhood_places. Every change is saved in one batch
// with what it gives or takes, only while the place and the character are
// as read (atomic.js), so two taps give once.

import {
  beginWork,
  brotherhoodStandingOf,
  buildable,
  fedUntil,
  feedPot,
  fillHours,
  gatherRoom,
  goodsOf,
  moveTo,
  materialView,
  minutesWaiting,
  personOf,
  placeAt,
  prospectOf,
  questPeriod,
  roomOf,
  startPlace,
  workCost,
  workersOf,
} from '../engine/index.js';
import { assertion, atomically, sameVersion } from './atomic.js';
import { characterView, loadPlayer, requirePlayer } from './characters.js';
import { content } from './content.js';
import { brotherhoodsOn } from './features.js';
import { ApiError, json, readJson } from './http.js';
import { addTo } from './professions.js';
import { requireOpen, settlementOf } from './settlement.js';

const HOUR = 3600000;
const rules = () => content().brotherhoodPlace;
// Where a character keeps each kind of the rooms' goods.
const STORES = { herb: 'herbs', potion: 'potions', mineral: 'minerals', material: 'materials', part: 'parts', fish: 'pantry', crop: 'pantry', dish: 'pantry' };

function requireHuts(row) {
  if (!brotherhoodsOn() || !rules()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  requireOpen(row);
}

// The narrator's day now, „2026-12-22” (Polish time), as the quests have it.
const dayOf = (now) => questPeriod('daily', now, content()).key;

// The place as it stands now: the one kept, with the work finished since and
// who has come, or a new one. `version` is null for one not kept yet.
async function readPlace(db, row, now) {
  const kept = await db.prepare('SELECT state, version FROM brotherhood_places WHERE character_id = ?').bind(row.id).first();
  const day = dayOf(now);
  if (kept) {
    const stored = JSON.parse(kept.state);
    const place = placeAt(stored, { now, day }, content());
    return { place, version: kept.version, moved: place !== stored };
  }
  const { reputation = {} } = settlementOf(row);
  const standings = Object.fromEntries(rules().huts.map(({ brotherhood }) => [brotherhood, brotherhoodStandingOf(reputation[brotherhood] ?? 0, content()).index]));
  return { place: startPlace({ now, day, standings }, content()), version: null, moved: true };
}

// The writes that keep a place, only while the one read is still there.
function placeWrites(db, row, place, version) {
  if (version === null) return [db.prepare('INSERT INTO brotherhood_places (character_id, state) VALUES (?, ?)').bind(row.id, JSON.stringify(place))];
  return [
    assertion(db, '(SELECT version FROM brotherhood_places WHERE character_id = ?) = ?', [row.id, version]),
    db.prepare('UPDATE brotherhood_places SET state = ?, version = version + 1 WHERE character_id = ?').bind(JSON.stringify(place), row.id),
  ];
}

// A good as the page shows it: its kind, its key for the picture and its
// name, a material's with the material itself.
function goodView({ kind, key, count = null }) {
  const game = content();
  const named = { herb: game.herbsById, potion: game.potionsById, mineral: game.mineralsById, part: game.partsById, fish: game.pantryById, crop: game.pantryById, dish: game.pantryById }[kind];
  const material = kind === 'material' ? materialView(key, count ?? 1, game) : null;
  return { kind, key, name: material ? material.label : (named?.[key]?.name ?? null), ...(material && { material }), ...(count !== null && { count }) };
}

// The seed of a room's next goods: the same till they are gathered, whatever
// else happens in the huts, so the good shown over the room stays there,
// grows and is the one it gives.
const roomSeed = (row, place, roomId) => `${row.id}:${roomId}:${place.rooms[roomId].round}`;

// What a room has ready to gather now, or null: after some hours
// (`work.readyHours`), so nothing calls for a tap every few minutes.
function readyIn(row, place, roomId, now) {
  const { kind } = roomOf(roomId, content()).gives;
  if (!kind) return null;
  if (now - place.rooms[roomId].gathered < rules().work.readyHours * HOUR) return null;
  const minutes = minutesWaiting(place, roomId, now, content());
  if (minutes < 1) return null;
  const [good] = goodsOf({ kind, minutes, level: row.level, seed: roomSeed(row, place, roomId) }, content());
  return good ? goodView(good) : null;
}

// What of the Spiżarnia goes into the pot, and how many portions one gives,
// the commonest goods first.
const FOOD = () => [['crop', content().crops], ['fish', content().fish], ['dish', content().dishes]];
function foodOf(row) {
  const held = JSON.parse(row.pantry ?? '{}');
  const { portions } = rules().pot;
  return FOOD()
    .flatMap(([kind, list]) => list.map((good) => ({ id: good.id, kind, name: good.name, count: held[good.id] ?? 0, portions: portions[kind], level: good.level })))
    .filter((good) => good.count > 0)
    .sort((a, b) => a.level - b.level)
    .map(({ level, ...good }) => good);
}

// What a room is for: its goods' kind, or the help it is.
const givesOf = (room) => room.gives.kind ?? Object.keys(room.gives)[0];

// What of one good a character holds.
const heldOf = (row, column, key) => JSON.parse(row[column] ?? '{}')[key] ?? 0;

// Everything that can be built now, for the page: a new room or a level of
// one, what it takes against what the character has, and how long.
function buildsOf(row, place) {
  if (place.site) return [];
  return buildable(place, content()).map(({ room: roomId, level }) => {
    const room = roomOf(roomId, content());
    const { resources, goods, minutes } = workCost(place, roomId, row.level, content());
    const costs = [
      ...Object.entries(resources).map(([id, count]) => ({ kind: 'resource', key: id, name: content().resourcesById[id].name, count, held: Math.floor(heldOf(row, 'resources', id)) })),
      { ...goodView(goods), held: heldOf(row, STORES[goods.kind], goods.key) },
    ];
    return { room: roomId, hut: room.hut, name: room.name, at: room.at, gives: givesOf(room), level, minutes, costs, enough: costs.every((cost) => cost.held >= cost.count) };
  });
}

// How a person would do in every room they can go to, theirs too.
const prospectsOf = (place, personId) =>
  Object.fromEntries(
    Object.keys(place.rooms).flatMap((roomId) => {
      const one = prospectOf(place, personId, roomId, content());
      return one ? [[roomId, one]] : [];
    }),
  );

// The place for the page: the huts with their rooms from the ground up, the
// cellar apart, each with its level, who works there and what is ready; the
// people with where they are and how they would do elsewhere; the pot; the
// work under way and what can be built.
export function placeView(player, place, now) {
  const { row } = player;
  const { huts, rooms, pot } = rules();
  const fed = fedUntil(place);
  const eaters = Object.keys(place.people).length;
  const roomView = (room) => ({
    id: room.id,
    name: room.name,
    level: place.rooms[room.id].level,
    gives: givesOf(room),
    people: workersOf(place, room.id),
    ready: readyIn(row, place, room.id, now),
  });
  return {
    huts: huts.map((hut) => {
      const own = rooms.filter((room) => room.hut === hut.id && place.rooms[room.id]);
      const cellar = own.find((room) => room.at === 'cellar');
      return { id: hut.id, brotherhood: hut.brotherhood, name: hut.name, floors: own.filter((room) => room.at === 'floor').map(roomView), cellar: cellar ? roomView(cellar) : null };
    }),
    people: Object.entries(place.people).map(([id, one]) => {
      const person = personOf(id, content());
      return { id, name: person.name, hut: person.hut, trade: person.trade, master: Boolean(person.master), room: one.room, isNew: !one.room && !one.placed, away: Boolean(one.away), prospects: prospectsOf(place, id) };
    }),
    pot: { portions: Math.floor((Math.max(0, fed - now) / (24 * HOUR)) * eaters), most: pot.most, until: fed > now ? fed : null, people: eaters, food: foodOf(row) },
    fillHours: fillHours(place, content()),
    site: place.site && { ...place.site, hut: roomOf(place.site.room, content()).hut, at: roomOf(place.site.room, content()).at, name: roomOf(place.site.room, content()).name },
    builds: buildsOf(row, place),
    now,
  };
}

// GET /api/brotherhoods/place: a look at the huts, which keeps what has
// moved since the last one.
export async function getPlace(context) {
  const { player } = await requirePlayer(context);
  const { row } = player;
  requireHuts(row);
  const db = context.env.DB;
  const { place, version, moved } = await readPlace(db, row, context.now);
  if (moved) {
    try {
      await atomically(db, placeWrites(db, row, place, version));
    } catch (error) {
      // Another look kept it a moment ago: this one only shows it.
      if (!(error instanceof ApiError) && !/UNIQUE/.test(String(error?.message))) throw error;
    }
  }
  return json({ place: placeView(player, place, context.now), character: characterView(player, context.now) });
}

// The answer after a change: the place and the character as they are now.
async function changed(context, session, place, extra) {
  const after = await loadPlayer(context.env.DB, session.userId);
  return json({ ...extra, place: placeView(after, place, context.now), character: characterView(after, context.now) });
}

// POST /api/brotherhoods/place/gather { room } or { all: true }: what is
// ready in a room, or in every room, goes to the character's goods.
export async function gatherPlace(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireHuts(row);
  const body = await readJson(context.request);
  const db = context.env.DB;
  const read = await readPlace(db, row, context.now);
  let { place } = read;
  const wanted = body.all === true ? Object.keys(place.rooms) : typeof body.room === 'string' && Object.hasOwn(place.rooms, body.room) ? [body.room] : null;
  if (!wanted) throw new ApiError(404, 'no_room', 'Nie ma takiej izby.');
  const got = [];
  for (const roomId of wanted) {
    if (!readyIn(row, place, roomId, context.now)) continue;
    const taken = gatherRoom(place, roomId, { now: context.now, level: row.level, seed: roomSeed(row, place, roomId) }, content());
    if (!taken || taken.goods.length === 0) continue;
    place = taken.place;
    for (const good of taken.goods) got.push({ room: roomId, ...good });
  }
  if (got.length === 0) throw new ApiError(409, 'nothing_ready', 'Nie ma tu jeszcze nic do zebrania.');
  const stores = {};
  let gold = 0;
  for (const { kind, key, count } of got) {
    if (kind === 'gold') gold += count;
    else {
      const store = (stores[STORES[kind]] ??= {});
      store[key] = (store[key] ?? 0) + count;
    }
  }
  const parts = Object.entries(stores).map(([column, amounts]) => addTo(column, amounts));
  await atomically(db, [
    ...placeWrites(db, row, place, read.version),
    db.prepare(`UPDATE characters SET version = version + 1, gold = gold + ?${parts.map((part) => part.sql).join('')} WHERE id = ?`).bind(gold, ...parts.flatMap((part) => part.binds), row.id),
  ]);
  return changed(context, session, place, { gathered: got.map((good) => ({ room: good.room, ...goodView(good) })) });
}

// POST /api/brotherhoods/place/feed { id, count }: so many of a crop, a fish
// or a dish of the Spiżarnia into the pot, no more than it takes.
export async function feedPlace(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireHuts(row);
  const body = await readJson(context.request);
  const kind = FOOD().find(([, list]) => list.some((good) => good.id === body.id))?.[0];
  if (!kind) throw new ApiError(400, 'not_food', 'Tego nie da się włożyć do garnka.');
  const have = JSON.parse(row.pantry ?? '{}')[body.id] ?? 0;
  if (have < 1) throw new ApiError(409, 'no_good', 'Nie masz tego w Spiżarni.');
  if (!Number.isInteger(body.count) || body.count < 1 || body.count > have) throw new ApiError(400, 'invalid_count', `Wybierz od 1 do ${have} szt.`);
  const db = context.env.DB;
  const read = await readPlace(db, row, context.now);
  // What the pot has no room for stays in the Spiżarnia.
  const { most, portions } = rules().pot;
  const inside = (Math.max(0, fedUntil(read.place) - context.now) / (24 * HOUR)) * Object.keys(read.place.people).length;
  const count = Math.min(body.count, Math.floor((most - inside) / portions[kind]));
  const place = count > 0 ? feedPot(read.place, { kind, count }, context.now, content()) : null;
  if (!place) throw new ApiError(409, 'pot_full', 'Garnek jest pełny.');
  const path = `$."${body.id}"`;
  await atomically(db, [
    sameVersion(db, row),
    ...placeWrites(db, row, place, read.version),
    db
      .prepare('UPDATE characters SET version = version + 1, pantry = CASE WHEN json_extract(pantry, ?) > ? THEN json_set(pantry, ?, json_extract(pantry, ?) - ?) ELSE json_remove(pantry, ?) END WHERE id = ?')
      .bind(path, count, path, path, count, path, row.id),
  ]);
  return changed(context, session, place, { fed: { ...goodView({ kind, key: body.id }), count } });
}

// POST /api/brotherhoods/place/send { person, room }: somebody goes to work
// in another room.
export async function sendPerson(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireHuts(row);
  const body = await readJson(context.request);
  const db = context.env.DB;
  const read = await readPlace(db, row, context.now);
  const known = typeof body.person === 'string' && Object.hasOwn(read.place.people, body.person) && typeof body.room === 'string' && Object.hasOwn(read.place.rooms, body.room);
  if (!known) throw new ApiError(404, 'not_there', 'Nie ma tu takiej osoby albo izby.');
  const place = moveTo(read.place, body.person, body.room, context.now, content());
  if (!place) throw new ApiError(409, 'no_place', 'W tej izbie nie ma dla niej pracy.');
  await atomically(db, placeWrites(db, row, place, read.version));
  return changed(context, session, place, { sent: { person: body.person, room: body.room } });
}

// POST /api/brotherhoods/place/build { room }: begins a new room or the next
// level of one, for the camp's resources and some goods of the hut's trade.
export async function buildPlace(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireHuts(row);
  const body = await readJson(context.request);
  const db = context.env.DB;
  const read = await readPlace(db, row, context.now);
  if (read.place.site) throw new ApiError(409, 'building', 'Trwa już inna budowa.');
  const build = buildsOf(row, read.place).find((one) => one.room === body.room);
  if (!build) throw new ApiError(404, 'no_build', 'Tego nie można teraz zbudować.');
  if (!build.enough) throw new ApiError(409, 'not_enough', 'Nie masz jeszcze wszystkiego, czego trzeba do budowy.');
  const place = beginWork(read.place, body.room, row.level, context.now, content());
  const taken = {};
  for (const { kind, key, count } of build.costs) (taken[kind === 'resource' ? 'resources' : STORES[kind]] ??= []).push([`$."${key}"`, count]);
  const columns = Object.entries(taken);
  await atomically(db, [
    sameVersion(db, row),
    ...placeWrites(db, row, place, read.version),
    db
      .prepare(`UPDATE characters SET version = version + 1${columns.map(([column, list]) => `, ${column} = json_set(${column}, ${list.map(() => '?, json_extract(' + column + ', ?) - ?').join(', ')})`).join('')} WHERE id = ?`)
      .bind(...columns.flatMap(([, list]) => list.flatMap(([path, count]) => [path, path, count])), row.id),
  ]);
  return changed(context, session, place, { begun: { room: body.room, level: build.level, until: place.site.until } });
}
