// The place of the brotherhoods over the API (brotherhood-place.js and
// brotherhood-work.js in the engine; DECISIONS.md, „Bractwa: zarządzanie na
// co dzień”, 3340 and 3346): the four huts of the Teren Bractw with their
// rooms and people, only where BROTHERHOODS is on (features.js). A
// character's place is made at the first look (startPlace, from the
// reputation held) and kept in a table of its own, brotherhood_places.
// Every change is saved in one batch with what it gives or takes, only
// while the place and the character are as read (atomic.js), so two taps
// give once.

import {
  CARGOES,
  aimRoom,
  beginWork,
  brotherhoodStandingOf,
  buildable,
  buildersFor,
  feedHouse,
  forHouse,
  gatherRoom,
  giveBrew,
  goodOf,
  haveSupper,
  helpsItself,
  houseNeeds,
  isTired,
  materialView,
  minutesAnHour,
  moveTo,
  offersOf,
  personOf,
  placeAt,
  professionState,
  prospectOf,
  questPeriod,
  roomMakes,
  roomOf,
  roomPower,
  sitesMost,
  startPlace,
  storeHolds,
  wagonBrings,
  wagonEmptied,
  wagonLeaves,
  wagonWeek,
  waitingIn,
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
// Where a character keeps each kind of the rooms' goods and the wagon's.
const STORES = { herb: 'herbs', potion: 'potions', mineral: 'minerals', material: 'materials', part: 'parts', fish: 'pantry', crop: 'pantry', dish: 'pantry', resource: 'resources' };
const HOUSE = ['food', 'tools', 'medicine'];

function requireHuts(row) {
  if (!brotherhoodsOn() || !rules()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  requireOpen(row);
}

// The narrator's day now, „2026-12-22” (Polish time), as the quests have it.
const dayOf = (now) => questPeriod('daily', now, content()).key;

// The character's own level and its Professions', which say what the rooms
// can make for it.
function levelsOf(row) {
  const professions = JSON.parse(row.professions ?? '{}');
  return { character: row.level, ...Object.fromEntries(content().professions.map(({ id }) => [id, professionState(professions, id).level])) };
}

// The place as it stands now: the one kept, with the hours counted since
// and who has come, or a new one. `version` is null for one not kept yet.
async function readPlace(db, row, now) {
  const kept = await db.prepare('SELECT state, version FROM brotherhood_places WHERE character_id = ?').bind(row.id).first();
  const day = dayOf(now);
  if (kept) {
    const stored = JSON.parse(kept.state);
    const place = placeAt(stored, { now, day }, content());
    return { place, version: kept.version, moved: place.at !== stored.at || place.day.id !== stored.day.id };
  }
  const { reputation = {} } = settlementOf(row);
  const standings = Object.fromEntries(rules().huts.map(({ brotherhood }) => [brotherhood, brotherhoodStandingOf(reputation[brotherhood] ?? 0, content()).index]));
  return { place: startPlace({ now, day, levels: levelsOf(row), seed: String(row.id), standings }, content()), version: null, moved: true };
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
  const named = { herb: game.herbsById, potion: game.potionsById, mineral: game.mineralsById, part: game.partsById, fish: game.pantryById, crop: game.pantryById, dish: game.pantryById, resource: game.resourcesById }[kind];
  const material = kind === 'material' ? materialView(key, count ?? 1, game) : null;
  return { kind, key, name: material ? material.label : (named?.[key]?.name ?? null), ...(material && { material }), ...(count !== null && { count }) };
}

// The seed of a room's next goods: the same till they are gathered, whatever
// else happens in the huts, so the good shown over the room stays there,
// grows and is the one it gives.
const roomSeed = (row, place, roomId) => `${row.id}:${roomId}:${place.rooms[roomId].round}`;

// What a room has ready to gather now: after some hours (`work.readyHours`),
// so nothing calls for a tap every few minutes.
const readyIn = (row, place, roomId, now) =>
  roomMakes(roomId, content()) && now - place.rooms[roomId].gathered >= rules().work.readyHours * HOUR
    ? waitingIn(place, roomId, { level: row.level, seed: roomSeed(row, place, roomId) }, content())
    : [];

// What a room can make for this character this week.
const offersIn = (row, place, roomId, now) =>
  offersOf(roomId, { roomLevel: place.rooms[roomId].level, levels: levelsOf(row), week: wagonWeek(now, content()), seed: String(row.id) }, content());

// What of the Spiżarnia goes into the house's food, and how many portions
// one gives, the commonest goods first.
const FOOD = () => [['crop', content().crops], ['fish', content().fish], ['dish', content().dishes]];
function foodOf(row) {
  const held = JSON.parse(row.pantry ?? '{}');
  const { portions } = rules().house.food;
  return FOOD()
    .flatMap(([kind, list]) => list.map((good) => ({ id: good.id, kind, name: good.name, count: held[good.id] ?? 0, portions: portions[kind], level: good.level })))
    .filter((good) => good.count > 0)
    .sort((a, b) => a.level - b.level)
    .map(({ level, ...good }) => good);
}

// What of one good a character holds.
const heldOf = (row, column, key) => Math.floor(JSON.parse(row[column] ?? '{}')[key] ?? 0);

// What a room is for in one word, for the page's texts: its goods' kind or
// the first of its powers.
const givesOf = (room) => room.kind ?? Object.keys(room.powers)[0];
const opensAt = (room, level) => room.opens[String(level)] ?? null;

// Everything that can be built now, for the page: a new room or a level of
// one, what it opens, what it takes against what there is, and how long.
function buildsOf(row, place) {
  if (place.sites.length >= sitesMost(place, content())) return [];
  const { stores, resources, hours } = workCost(place, content());
  const costs = [
    ...Object.entries(stores).map(([key, count]) => ({ kind: 'store', key, count, held: Math.floor(place.stores[key]) })),
    ...Object.entries(resources).map(([key, count]) => ({ kind: 'resource', key, name: content().resourcesById[key].name, count, held: heldOf(row, 'resources', key) })),
  ];
  const enough = costs.every((cost) => cost.held >= cost.count);
  return buildable(place, content()).map(({ room: roomId, level }) => {
    const room = roomOf(roomId, content());
    return { room: roomId, hut: room.hut, name: room.name, at: room.at, gives: givesOf(room), level, opens: opensAt(room, level), hours, costs, enough };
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

// What a room with its people as they are now makes in a day, for each it
// could work for: the house's stores, the good chosen, a share of the wagon.
function aDayOf(row, place, roomId, pace) {
  const game = content();
  const minutes = minutesAnHour(place, roomId, pace, game) * 24;
  const { kind } = roomOf(roomId, game);
  const good = (key) => goodOf({ kind, key, minutes, level: row.level, seed: 'day' }, game)?.count ?? 0;
  return {
    house: Object.fromEntries(Object.entries(forHouse(place, roomId, minutes, game)).map(([store, count]) => [store, Math.round(count * 10) / 10])),
    you: good,
    wagon: Math.round(((minutes / 60) * rules().worth[kind] * 100) / (rules().wagon.holds * Math.max(1, roomPower(place, 'wagonHolds', game)))),
  };
}

// The place for the page: the huts with their rooms from the ground up, the
// cellar apart, each with whom it works for, who works there and what is
// ready; the people with where they are and how they would do elsewhere; the
// house's stores; the wagon; the works under way and what can be built.
export function placeView(player, place, now) {
  const { row } = player;
  const game = content();
  const { huts, rooms, house, wagon, weekly } = rules();
  const need = houseNeeds(place, game);
  const pace = { fed: place.stores.food > 0 ? 1 : 0, sharp: place.stores.tools > 0 ? 1 : 0 };
  const week = wagonWeek(now, game);
  const roomView = (room) => {
    const record = place.rooms[room.id];
    const makes = roomMakes(room.id, game);
    const aDay = makes && aDayOf(row, place, room.id, pace);
    const offers = makes ? offersIn(row, place, room.id, now) : [];
    const ready = readyIn(row, place, room.id, now).map(goodView);
    return {
      id: room.id,
      name: room.name,
      level: record.level,
      gives: givesOf(room),
      people: workersOf(place, room.id),
      asleep: Object.keys(place.people).filter((id) => place.people[id].asleep && place.people[id].bed === room.id),
      ready: ready[0] ?? null,
      more: Math.max(0, ready.length - 1),
      opened: [2, 3].filter((level) => level <= record.level).map((level) => opensAt(room, level)),
      ...(makes && {
        aim: record.aim,
        told: record.told,
        helps: helpsItself(place, room.id, game) && record.aim !== 'house',
        house: room.house,
        makes: record.make && goodView({ kind: room.kind, key: record.make }),
        aDay: { house: aDay.house, wagon: aDay.wagon },
        // What it makes now stays among them when the week's offers change.
        offers: (record.make && !offers.includes(record.make) ? [record.make, ...offers] : offers).map((key) => goodView({ kind: room.kind, key, count: aDay.you(key) })),
      }),
    };
  };
  const wagonGoods = place.wagon.comes && wagonBrings(place.wagon.comes, levelsOf(row), game).map(goodView);
  const holds = wagon.holds * Math.max(1, roomPower(place, 'wagonHolds', game));
  return {
    huts: huts.map((hut) => {
      const own = rooms.filter((room) => room.hut === hut.id && place.rooms[room.id]);
      const cellar = own.find((room) => room.at === 'cellar');
      return { id: hut.id, brotherhood: hut.brotherhood, name: hut.name, floors: own.filter((room) => room.at === 'floor').map(roomView), cellar: cellar ? roomView(cellar) : null };
    }),
    people: Object.entries(place.people).map(([id, one]) => {
      const person = personOf(id, game);
      const site = place.sites.find((work) => work.by === id);
      return {
        id,
        name: person.name,
        hut: person.hut,
        trade: person.trade,
        master: Boolean(person.master),
        room: one.room,
        isNew: !one.room && !one.placed,
        away: Boolean(one.away),
        tired: isTired(place, id, game),
        asleep: one.asleep ?? null,
        bed: one.bed ?? null,
        builds: site?.room ?? null,
        standsIn: one.from !== undefined,
        prospects: prospectsOf(place, id),
      };
    }),
    house: Object.fromEntries(HOUSE.map((store) => [store, { have: Math.floor(place.stores[store]), most: storeHolds(place, store, game), aDay: Math.round(need[store] * 10) / 10, helps: place.lack[store] === -1 }])),
    pantry: foodOf(row),
    wagon: {
      load: Math.min(1, place.wagon.load / holds),
      back: place.wagon.back,
      away: place.wagon.until,
      ready: place.wagon.until ? null : wagonGoods,
      leaves: wagonLeaves(now, game),
      brings: Object.fromEntries(CARGOES.map((back) => [back, place.wagon.load > 0 ? wagonBrings({ back, hours: place.wagon.load }, levelsOf(row), game).map(goodView) : []])),
      gemFrom: wagon.gemHours / holds,
    },
    sites: place.sites.map((site) => ({ ...site, hut: roomOf(site.room, game).hut, at: roomOf(site.room, game).at, name: roomOf(site.room, game).name })),
    builds: buildsOf(row, place),
    builders: buildersFor(place, game),
    supper: roomPower(place, 'supper', game) ? { ready: place.weekly.supper !== week, food: Object.keys(place.people).length * weekly.supperFood } : null,
    brew: roomPower(place, 'brew', game) ? { ready: place.weekly.brew !== week } : null,
    portions: house.food.portions,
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

// A change of the place alone: `change` takes the place as it is now and
// what the player sent, and gives the new one with what to answer.
async function changePlace(context, change) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireHuts(row);
  const body = await readJson(context.request);
  const db = context.env.DB;
  const read = await readPlace(db, row, context.now);
  const { place, extra, checks = [] } = await change(read.place, body, row, db);
  await atomically(db, [...checks, ...placeWrites(db, row, place, read.version)]);
  return changed(context, session, place, extra);
}

// POST /api/brotherhoods/place/gather { room } or { all: true }: what is
// ready in a room, or in every room and on the wagon, goes to the
// character's goods; `room` is „wagon” for the wagon alone.
export async function gatherPlace(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireHuts(row);
  const body = await readJson(context.request);
  const db = context.env.DB;
  const read = await readPlace(db, row, context.now);
  let { place } = read;
  const wanted = body.all === true ? ['wagon', ...Object.keys(place.rooms)] : typeof body.room === 'string' && (body.room === 'wagon' || Object.hasOwn(place.rooms, body.room)) ? [body.room] : null;
  if (!wanted) throw new ApiError(404, 'no_room', 'Nie ma takiej izby.');
  const got = [];
  for (const roomId of wanted) {
    if (roomId === 'wagon') {
      const emptied = wagonEmptied(place);
      if (!emptied) continue;
      for (const good of wagonBrings(place.wagon.comes, levelsOf(row), content())) got.push({ room: 'wagon', ...good });
      place = emptied;
      continue;
    }
    if (readyIn(row, place, roomId, context.now).length === 0) continue;
    const taken = gatherRoom(place, roomId, { now: context.now, level: row.level, seed: roomSeed(row, place, roomId) }, content());
    if (!taken) continue;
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
// or a dish of the Spiżarnia into the house's food, no more than it takes.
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
  // What there is no room for stays in the Spiżarnia.
  const most = storeHolds(read.place, 'food', content());
  const count = Math.min(body.count, Math.floor((most - read.place.stores.food) / rules().house.food.portions[kind]));
  const place = count > 0 ? feedHouse(read.place, { kind, count }, most, content()) : null;
  if (!place) throw new ApiError(409, 'pot_full', 'Zapas jedzenia jest pełny.');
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
// in another room, or to bed.
export const sendPerson = (context) =>
  changePlace(context, (place, body) => {
    const known = typeof body.person === 'string' && Object.hasOwn(place.people, body.person) && typeof body.room === 'string' && Object.hasOwn(place.rooms, body.room);
    if (!known) throw new ApiError(404, 'not_there', 'Nie ma tu takiej osoby albo izby.');
    const next = moveTo(place, body.person, body.room, content());
    if (!next) throw new ApiError(409, 'no_place', 'W tej izbie nie ma teraz dla niej miejsca.');
    return { place: next, extra: { sent: { person: body.person, room: body.room } } };
  });

// POST /api/brotherhoods/place/aim { room, aim, make? }: whom a room works
// for from now on, and what it makes for the player.
export const aimPlace = (context) =>
  changePlace(context, (place, body, row) => {
    if (typeof body.room !== 'string' || !Object.hasOwn(place.rooms, body.room) || !roomMakes(body.room, content())) throw new ApiError(404, 'no_room', 'Nie ma takiej izby.');
    const next = aimRoom(place, body.room, { aim: body.aim, make: body.make ?? null, offers: offersIn(row, place, body.room, context.now) }, content());
    if (!next) throw new ApiError(400, 'not_made', 'Tego ta izba teraz nie robi.');
    return { place: next, extra: { aimed: { room: body.room, aim: body.aim } } };
  });

// POST /api/brotherhoods/place/wagon { back }: what the wagon is to come
// back with. A gem comes to one character of an account at a time.
export const loadWagon = (context) =>
  changePlace(context, async (place, body, row, db) => {
    if (!CARGOES.includes(body.back)) throw new ApiError(400, 'no_cargo', 'Kupcy tego nie przywożą.');
    const next = { ...place, wagon: { ...place.wagon, back: body.back } };
    if (body.back !== 'gem') return { place: next, extra: {} };
    const others = "FROM brotherhood_places p JOIN characters c ON c.id = p.character_id WHERE c.user_id = ? AND p.character_id <> ? AND json_extract(p.state, '$.wagon.back') = 'gem'";
    const other = await db.prepare(`SELECT c.name ${others} LIMIT 1`).bind(row.user_id, row.id).first();
    if (other) throw new ApiError(409, 'gem_elsewhere', `Klejnot przywozi już wóz innej Twojej postaci: ${other.name}. Na całe konto przypada jeden tygodniowo.`);
    return { place: next, extra: {}, checks: [assertion(db, `(SELECT COUNT(*) ${others}) = 0`, [row.user_id, row.id])] };
  });

// POST /api/brotherhoods/place/supper: a supper for everybody, once a week.
export const supperAtPlace = (context) =>
  changePlace(context, (place) => {
    const next = haveSupper(place, wagonWeek(context.now, content()), content());
    if (!next) throw new ApiError(409, 'no_supper', 'Kolacji nie da się teraz zrobić.');
    return { place: next, extra: { supper: true } };
  });

// POST /api/brotherhoods/place/brew { person }: the Warzelnia's brew puts
// one tired person on their feet, once a week.
export const brewAtPlace = (context) =>
  changePlace(context, (place, body) => {
    const next = typeof body.person === 'string' ? giveBrew(place, body.person, wagonWeek(context.now, content()), content()) : null;
    if (!next) throw new ApiError(409, 'no_brew', 'Tego naparu nie da się teraz podać.');
    return { place: next, extra: { brewed: body.person } };
  });

// POST /api/brotherhoods/place/build { room, by }: somebody begins a new room
// or the next level of one, for the house's stores and some wood and stone.
export async function buildPlace(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireHuts(row);
  const body = await readJson(context.request);
  const db = context.env.DB;
  const read = await readPlace(db, row, context.now);
  if (read.place.sites.length >= sitesMost(read.place, content())) throw new ApiError(409, 'building', 'Trwa już inna budowa.');
  const build = buildsOf(row, read.place).find((one) => one.room === body.room);
  if (!build) throw new ApiError(404, 'no_build', 'Tego nie można teraz zbudować.');
  const by = body.by ?? buildersFor(read.place, content())[0];
  if (!buildersFor(read.place, content()).includes(by)) throw new ApiError(409, 'no_builder', 'Ta osoba nie może teraz budować.');
  const place = build.enough ? beginWork(read.place, body.room, by, content()) : null;
  if (!place) throw new ApiError(409, 'not_enough', 'Nie masz jeszcze wszystkiego, czego trzeba do budowy.');
  const taken = build.costs.filter((cost) => cost.kind === 'resource').map(({ key, count }) => [`$."${key}"`, count]);
  await atomically(db, [
    sameVersion(db, row),
    ...placeWrites(db, row, place, read.version),
    db.prepare(`UPDATE characters SET version = version + 1, resources = json_set(resources, ${taken.map(() => '?, json_extract(resources, ?) - ?').join(', ')}) WHERE id = ?`).bind(...taken.flatMap(([path, count]) => [path, path, count]), row.id),
  ]);
  return changed(context, session, place, { begun: { room: body.room, level: build.level, by } });
}
