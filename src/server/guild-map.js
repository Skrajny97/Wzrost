// The Mapa za Bramą (GUILD_MAP; the engine's guild-map.js has the rules,
// data/guilds.json `map` the numbers and the words; DECISIONS.md, "Mapa za
// Bramą"; the author's 3386, 23.12.2026): what the Brama Wypraw has once the
// week of bosses stands in the Leże Bestii (GUILD_DEN).
//
// A guild's map of the week comes with the first look at it. In the week
// the maps first came to the game it starts on the day of the first guild's
// look, the day of the release, and a guild founded in the middle of a week
// has its first one from that day (startsOn): no date is set anywhere.
//
// A member sits down in a five (guild_fives) that waits at a place, or opens
// one there, and gives its vote with the seat. The five sets out as its
// fifth sits down, as nobody of its band who could still sit is left, or at
// its latest hour (fiveLeavesBy): then the copies of its people, of other
// members and of companions are made, and how the trip ends is settled at
// once and kept with them (setOut). Four hours later it is home and does
// what its people chose (comeHome); until then nobody is told how it went, only
// those who sit in it who went (wayOf).
// Both are done by the scheduled job each minute (settleMaps) and before any
// look or tap in the guild, in the order they happened, so a map is never
// behind what its people see. Each step holds only while what it was worked
// out from still holds (atomic.js), so two that come at once, a tap and the
// job, do it once; a seat, an account in a five, a character's day and its
// great chest of a week are each unique in the database.

import {
  achievementOf,
  bandOf,
  canUse,
  companionFormId,
  countedForm,
  deedOf,
  fillFive,
  fiveLeavesBy,
  fiveTrip,
  gearKey,
  giftItem,
  greatGifts,
  greatRoad,
  greatShare,
  guildMap,
  heartReached,
  heartFight,
  heartReward,
  heartShare,
  heartWeaker,
  isUnlocked,
  itemName,
  mapAim,
  mapBands,
  mapChest,
  mapChestPlan,
  mapRarities,
  mapVote,
  materialsText,
  materialView,
  measuredStrength,
  placeAdvice,
  placeOpened,
  placeStates,
  questPeriod,
  teamCompanions,
  teamsOn,
  teamTrip,
  titleOf,
  trialDay,
  trialFives,
  tripCreatures,
} from '../engine/index.js';
import { featGains } from './achievements.js';
import { assertion, atomically, raced, sameVersion } from './atomic.js';
import { bagCapacityOf, bagPlaces, characterView, engineCharacter, equippedItems, loadPlayer, lookOfRow, requirePlayer, trophiesFor } from './characters.js';
import { fightersOf } from './conquest.js';
import { content } from './content.js';
import { wayLook } from './cosmetics.js';
import { toHex } from './encoding.js';
import { guildMapOn, guildTeamsOn } from './features.js';
import { chronicle } from './guild-chronicle.js';
import { HEART, crewPower, placeAt, settleGuildTeams, settleTeams, teamsPage, teamsTodo } from './guild-teams.js';
import { guildOf } from './guilds.js';
import { ApiError, json, readJson } from './http.js';
import { numberText } from './i18n.js';

const rules = () => content().guilds.map;
const words = () => rules().texts;
export const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
export const refused = (code, vars = {}, status = 409) => new ApiError(status, code, filled(words().errors[code], { weekend: hourOf(rules().leaves.weekend), ...vars }));
const HOUR = 3600000;
const DAY = 24 * HOUR;
const hourOf = (hour) => `${hour}:00`;
const path = (key) => `$."${key}"`;
// The number a door of the Serce has among the places: 100 and its band. From
// HEART on (guild-teams.js) they are the teams', which the Mapa does not count.
export const DOOR = 100;

// The members of a waiting or full five, for the statements below.
const SEATED = '(SELECT COUNT(*) FROM guild_five_members s WHERE s.five_id = f.id)';

export async function requireMapPlayer(context) {
  if (!guildMapOn()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  const found = await requirePlayer(context);
  if (!isUnlocked('community', found.player.row.level, content())) throw refused('locked', { level: content().unlocksById.community.level }, 403);
  return { ...found, db: context.env.DB };
}

export function weeksAround(now) {
  const current = questPeriod('weekly', now, content());
  return { current, previous: questPeriod('weekly', current.startsAt - 1, content()), nextEndsAt: questPeriod('weekly', current.endsAt, content()).endsAt };
}

// --- The map of a week ---------------------------------------------------

// `road` and `heart`: the week of the teams (guild-teams.js), null without them.
export const mapRow = (row) => row && { ...row, bands: JSON.parse(row.bands), map: JSON.parse(row.map), road: row.road ? JSON.parse(row.road) : null, heart: row.heart ? JSON.parse(row.heart) : null };
const readMap = async (db, guildId, week) => mapRow(await db.prepare('SELECT * FROM guild_maps WHERE guild_id = ? AND week = ?').bind(guildId, week).first());

// The rows of the weeks before `week`, of every guild, taken away as a new
// week's first map comes: nothing of them shows or opens any more. The great
// chests opened stay: the gifts count them (greatGifts).
const clearedBefore = (db, week) => [
  db.prepare('DELETE FROM guild_five_members WHERE five_id IN (SELECT f.id FROM guild_fives f JOIN guild_maps m ON m.id = f.map_id WHERE m.week < ?)').bind(week),
  db.prepare('DELETE FROM guild_fives WHERE map_id IN (SELECT id FROM guild_maps WHERE week < ?)').bind(week),
  db.prepare('DELETE FROM guild_map_places WHERE map_id IN (SELECT id FROM guild_maps WHERE week < ?)').bind(week),
  db.prepare('DELETE FROM guild_maps WHERE week < ?').bind(week),
];

// The guild's map of the week, made now at the first look at it: its bands
// from the members in the game in the last activeDays days (all of them
// when none was), the day it starts on, and another land than last week's.
// Of two looks at once the first one's stays.
export async function mapOfWeek(db, guild, now) {
  const { current, previous } = weeksAround(now);
  const found = await readMap(db, guild.id, current.key);
  if (found) return found;
  const [members, before, first, founded] = await db.batch([
    db.prepare('SELECT c.level, c.class_level, COALESCE(c.seen_at, 0) >= ? AS active FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE m.guild_id = ?').bind(now - rules().activeDays * DAY, guild.id),
    db.prepare('SELECT land_id FROM guild_maps WHERE guild_id = ? AND week = ?').bind(guild.id, previous.key),
    db.prepare('SELECT EXISTS (SELECT 1 FROM guild_maps WHERE week = ?) AS before, (SELECT MIN(created_at) FROM guild_maps WHERE week = ?) AS first').bind(previous.key, current.key),
    db.prepare('SELECT created_at FROM guilds WHERE id = ?').bind(guild.id),
  ]);
  const active = members.results.filter((member) => member.active);
  const counted = active.length > 0 ? active : members.results;
  if (counted.length === 0) return null;
  // The day of the week it starts on: the day of the first look of any guild
  // in the week the maps came to the game, and of a guild founded this
  // week, the day it was.
  const release = first.results[0].before ? 0 : trialDay(first.results[0].first ?? now, content());
  const since = founded.results[0]?.created_at ?? 0;
  const starts = Math.max(release, since >= current.startsAt ? trialDay(since, content()) : 0);
  const bands = mapBands(counted.map((member) => member.class_level), content());
  const map = guildMap({ seed: `${guild.id}:${current.key}`, bands, days: 6 - starts, level: Math.max(...counted.map((member) => member.level)), avoid: before.results[0]?.land_id ?? null }, content());
  await db.batch([
    ...clearedBefore(db, previous.key),
    db
      .prepare('INSERT OR IGNORE INTO guild_maps (guild_id, week, starts, land_id, bands, map, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(guild.id, current.key, starts, map.landId, JSON.stringify(bands), JSON.stringify(map), now),
  ]);
  return readMap(db, guild.id, current.key);
}

const placeOf = (map, id) => map.map.places.find((place) => place.id === id);
const doorOf = (map, id) => map.map.doors.find((door) => DOOR + door.band === id);
export const kindOf = (place) => rules().kinds.find((kind) => kind.id === place.kind) ?? rules().kinds[0];

// What the fives home did (MapProgress of the engine), and the bands whose
// doors fell.
const deedsOf = (db, mapId) =>
  db.prepare(`SELECT place, deed, COUNT(*) AS count FROM guild_fives WHERE map_id = ? AND place < ${HEART} AND state = 'home' AND won = 1 GROUP BY place, deed`).bind(mapId);
function progressOf(rows) {
  const progress = {};
  const fallen = new Set();
  for (const { place, deed, count } of rows) {
    if (place >= DOOR) fallen.add(place - DOOR);
    else if (deed) progress[place] = { ...progress[place], [deed]: count };
  }
  return { progress, fallen };
}

// --- How strong a place is -----------------------------------------------

// The members of a guild as copies for a trip to `guard`'s place, by their
// rows: each with the gear it wears, its Sala trofeów's bonus against the
// creatures there, as in the guild's other fights (guild-gate.js), and the
// companions set to go with it.
export async function copiesOf(db, rows, guard, now) {
  const [fighters, { results }] = await Promise.all([
    fightersOf(db, rows),
    db.prepare('SELECT character_id, building_id, level, started_at, ends_at, collected_at FROM buildings WHERE character_id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(rows.map((row) => row.id))).all(),
  ]);
  const camps = new Map(rows.map((row) => [row.id, {}]));
  for (const one of results) camps.get(one.character_id)[one.building_id] = { level: one.level, startedAt: one.started_at, endsAt: one.ends_at, collectedAt: one.collected_at };
  const creatures = tripCreatures(guard, content());
  return rows.map((row) => ({
    id: row.id,
    row,
    ...fighters.get(row.id),
    trophies: trophiesFor({ row, buildings: camps.get(row.id) }, now, creatures),
    companions: teamCompanions(JSON.parse(row.settlement ?? '{}').companions ?? [], content()),
  }));
}

// The fighters of a five for the engine: people, copies, then companions,
// each beside the levels of the one it fights for.
const engineFive = ({ seated, echoes, companions }) => [
  ...[...seated, ...echoes].map(({ name, character, equipped, trophies }) => ({ name, character, equipped, trophies })),
  ...companions.map(({ owner, companion }) => ({ kind: 'companion', name: companion.name, character: { level: owner.character.level, classLevel: owner.character.classLevel }, companion })),
];

const bandRows = async (db, map, band, now) => {
  const { results } = await db
    .prepare('SELECT c.*, COALESCE(c.seen_at, 0) >= ? AS active FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE m.guild_id = ? ORDER BY c.id')
    .bind(now - rules().activeDays * DAY, map.guild_id)
    .all();
  const own = results.filter((row) => bandOf(row.class_level, map.bands) === band);
  const active = own.filter((row) => row.active);
  return active.length > 0 ? active : own;
};

// The strength of a place's creatures (or a door's guard), measured once on
// the band's own fives (measuredStrength): by the scheduled job as the place
// opens, else as the first five sets out for it.
const strengthAt = (db, mapId, id) => db.prepare('SELECT strength FROM guild_map_places WHERE map_id = ? AND place = ?').bind(mapId, id);
async function strengthOf(db, map, id, now) {
  const read = async () => (await strengthAt(db, map.id, id).first())?.strength ?? null;
  const kept = await read();
  if (kept !== null) return kept;
  const place = id >= DOOR ? doorOf(map, id) : placeOf(map, id);
  const members = await copiesOf(db, await bandRows(db, map, place.band, now), place, now);
  const seed = `${map.guild_id}:${map.week}:${id}`;
  const fives = trialFives({ members, seed }, content()).map(engineFive);
  const strength = measuredStrength({ fives, guard: place, aim: mapAim(id >= DOOR ? 'door' : place.row, content()), seed, before: await strengthsBefore(db, map, place.band, now) }, content());
  await db
    .prepare('INSERT INTO guild_map_places (map_id, place, strength) VALUES (?, ?, ?) ON CONFLICT (map_id, place) DO UPDATE SET strength = COALESCE(strength, excluded.strength)')
    .bind(map.id, id, Number(strength.toPrecision(5)))
    .run();
  return read();
}

// The strengths of last week's places for the same people: those of the
// band that would hold the middle of this one.
async function strengthsBefore(db, map, band, now) {
  const last = await readMap(db, map.guild_id, weeksAround(now).previous.key);
  if (!last || last.id === map.id) return [];
  const { from, to } = map.bands[band];
  const then = bandOf(Math.round((from + to) / 2), last.bands);
  const { results } = await db.prepare('SELECT place, strength FROM guild_map_places WHERE map_id = ? AND strength IS NOT NULL').bind(last.id).all();
  return results.filter(({ place }) => (place >= DOOR ? place - DOOR : placeOf(last, place)?.band) === then).map((one) => one.strength);
}

// --- Setting out and coming home -----------------------------------------

const seatedIn = (db, fiveId) =>
  db
    .prepare(
      `SELECT s.character_id, s.user_id, s.vote, s.claimed_at, s.sat_at, c.name, c.level, c.class_level, c.class_id, c.appearance, c.skin, c.evolution FROM guild_five_members s
       JOIN characters c ON c.id = s.character_id AND c.created_at <= s.sat_at WHERE s.five_id = ? ORDER BY s.sat_at, s.character_id`,
    )
    .bind(fiveId);

// How one looks, for its face and its figure: with the outfit and the look of
// evolution it wears (characters.js).
export const lookOf = (row) => {
  const { outfit = null, form = null } = row.cosmetics ? lookOfRow(row) : {};
  return { classId: row.class_id, appearance: row.appearance, skin: row.skin ?? content().defaultSkin, evolution: content().evolutionsById[row.evolution] ? row.evolution : null, outfit, form };
};

// A waiting five sets out at `at`: its people, the copies of the band's
// other members, first of those without a seat that day, and companions
// (fillFive), all as they are now; how the trip ends is settled at once.
// Holds only while the five waits with the same people; false when it no
// longer does. A five everyone has left goes away.
export async function setOut(db, map, five, at) {
  const door = five.place >= DOOR;
  const [people, rows, taken, deeds, kept] = await db.batch([
    seatedIn(db, five.id),
    db.prepare('SELECT c.* FROM characters c WHERE c.id IN (SELECT character_id FROM guild_five_members WHERE five_id = ?1) OR c.id IN (SELECT character_id FROM guild_members WHERE guild_id = ?2)').bind(five.id, map.guild_id),
    db.prepare('SELECT s.character_id FROM guild_five_members s JOIN guild_fives f ON f.id = s.five_id WHERE f.map_id = ? AND s.day = ? AND s.door = ?').bind(map.id, five.day, Number(door)),
    deedsOf(db, map.id),
    strengthAt(db, map.id, five.place),
  ]);
  const ids = people.results.map((one) => one.character_id);
  if (ids.length === 0) {
    await db.prepare(`DELETE FROM guild_fives AS f WHERE f.id = ? AND f.state = 'waiting' AND ${SEATED} = 0`).bind(five.id).run();
    return true;
  }
  const busy = new Set(taken.results.map((one) => one.character_id));
  const byId = new Map(rows.results.map((row) => [row.id, row]));
  const others = rows.results.filter((row) => !ids.includes(row.id) && bandOf(row.class_level, map.bands) === five.band);
  // The copies are chosen before their gear is read: five at most go.
  const chosen = fillFive({ seated: ids.map((id) => ({ id })), others: others.map((row) => ({ id: row.id, rests: !busy.has(row.id) })), seed: five.id }, content()).echoes.map((one) => one.id);
  const place = door ? doorOf(map, five.place) : placeOf(map, five.place);
  const copies = new Map((await copiesOf(db, [...ids, ...chosen].map((id) => byId.get(id)), place, at)).map((copy) => [copy.id, copy]));
  const filledFive = fillFive({ seated: ids.map((id) => copies.get(id)), others: chosen.map((id) => ({ ...copies.get(id), rests: true })), seed: five.id }, content());
  const { progress } = progressOf(deeds.results);
  const strength = (kept.results[0]?.strength ?? (await strengthOf(db, map, five.place, at))) * (door ? 1 - heartWeaker(map.map, progress, content()) : 1);
  const fighters = engineFive(filledFive);
  const seed = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const trip = fiveTrip({ fighters, guard: place, strength, seed }, content());
  // Each with how it looks on the way (wayLook), for the scene of the five going
  // (wayOf). A companion has a horse of its own once the one it goes for has a
  // mount, as on an exploration: `rides`.
  const looks = [...filledFive.seated, ...filledFive.echoes].map((copy, index) => ({ role: index < filledFive.seated.length ? 'seat' : 'echo', id: copy.id, level: copy.row.level, classLevel: copy.row.class_level, ...wayLook(copy.row) }));
  const mates = filledFive.companions.map(({ owner }) => ({ role: 'companion', rides: looks.some((one) => one.id === owner.id && one.mount !== null) }));
  const crew = fighters.map((fighter, index) => ({ ...[...looks, ...mates][index], ...fighter }));
  try {
    await db.batch([
      assertion(db, "(SELECT state FROM guild_fives WHERE id = ?1) = 'waiting' AND (SELECT group_concat(character_id) FROM (SELECT character_id FROM guild_five_members WHERE five_id = ?1 ORDER BY character_id)) = ?2", [
        five.id,
        [...ids].sort((a, b) => a - b).join(','),
      ]),
      db
        .prepare("UPDATE guild_fives SET state = 'road', left_at = ?, back_at = ?, seed = ?, strength = ?, crew = ?, won = ? WHERE id = ?")
        .bind(at, at + rules().hours * HOUR, seed, strength, JSON.stringify(crew), Number(trip.won), five.id),
    ]);
    return true;
  } catch (error) {
    if (raced(error)) return false;
    throw error;
  }
}

// A five home at `back_at`: one that won does at its place what most of it
// chose, or the other thing while that is left (deedOf), or its band's door
// of the Serce falls; with the guild's deed done or a door fallen come the
// Sława and the Kronika's lines. Holds only while the votes and what the
// others did there are as read.
export async function comeHome(db, map, five) {
  const at = five.back_at;
  const [people, deeds] = await db.batch([seatedIn(db, five.id), deedsOf(db, map.id)]);
  const { progress, fallen } = progressOf(deeds.results);
  const votes = people.results.map((one) => one.vote);
  const chests = votes.filter((vote) => vote === 'chest').length;
  const characterId = people.results[0]?.character_id ?? null;
  const doors = map.map.doors.length;
  let deed = null;
  const more = [];
  const marked = (id, fame) =>
    db
      .prepare('INSERT INTO guild_map_places (map_id, place, done_at, fame) VALUES (?, ?, ?, ?) ON CONFLICT (map_id, place) DO UPDATE SET fame = CASE WHEN done_at IS NULL THEN excluded.fame ELSE fame END, done_at = COALESCE(done_at, excluded.done_at)')
      .bind(map.id, id, at, fame);
  const told = (key, params, once = five.place) => chronicle(db, map.guild_id, key, params, at, { characterId, once: `map:${map.id}:${key}:${once}` });
  if (five.won && five.place >= DOOR) {
    if (!fallen.has(five.band)) {
      const count = fallen.size + 1;
      more.push(marked(five.place, Math.round(rules().fame.heart / doors)), count === doors ? told('mapDoors', {}) : told('mapDoor', { fallen: count, doors }));
    }
  } else if (five.won) {
    const place = placeOf(map, five.place);
    const done = progress[place.id];
    deed = deedOf(mapVote(votes), place, done);
    if (deed === 'guild' && (done?.guild ?? 0) + 1 === place.work) {
      const after = { ...progress, [place.id]: { ...done, guild: place.work } };
      more.push(marked(place.id, rules().fame.place), told('mapRoad', { mapPlace: place.kind }));
      if (heartReached(map.map, after) && !heartReached(map.map, progress)) more.push(told('mapHeart', {}, 'heart'));
    }
  }
  const did = (kind) => `(SELECT COUNT(*) FROM guild_fives WHERE map_id = ?1 AND place = ?2 AND state = 'home' AND won = 1 AND ${kind === null ? 'deed IS NULL' : `deed = '${kind}'`})`;
  const counted = progress[five.place] ?? {};
  try {
    await db.batch([
      assertion(db, `(SELECT state FROM guild_fives WHERE id = ?3) = 'road' AND ${did('guild')} = ?4 AND ${did('chest')} = ?5 AND (SELECT COUNT(*) FROM guild_five_members WHERE five_id = ?3 AND vote = 'chest') = ?6 AND (SELECT COUNT(DISTINCT place) FROM guild_fives WHERE map_id = ?1 AND state = 'home' AND won = 1 AND place >= ${DOOR} AND place < ${HEART}) = ?7`, [
        map.id,
        five.place,
        five.id,
        counted.guild ?? 0,
        counted.chest ?? 0,
        chests,
        fallen.size,
      ]),
      db.prepare("UPDATE guild_fives SET state = 'home', deed = ? WHERE id = ?").bind(deed, five.id),
      ...more,
    ]);
    return true;
  } catch (error) {
    if (raced(error)) return false;
    throw error;
  }
}

// The first of the fives something is due for at `now`, but those in
// `failed`: those on the road home by then, and those waiting whose hour has
// come or that are full; `at`: when it happened. Of the guild `guildId`, by
// its maps alone, or of all. The teams' trips wait while those are off.
export const firstDue = (db, now, guildId = null, failed = []) =>
  db
    .prepare(
      `SELECT * FROM (SELECT f.*, CASE f.state WHEN 'road' THEN f.back_at ELSE MIN(f.leaves_by, ?1) END AS at FROM guild_fives f
         WHERE ${guildId === null ? '' : "f.map_id IN (SELECT id FROM guild_maps WHERE guild_id = ?4) AND f.state IN ('road', 'waiting') AND "}
           ((f.state = 'road' AND f.back_at <= ?1${guildTeamsOn() ? '' : ` AND f.place < ${HEART}`}) OR (f.state = 'waiting' AND (f.leaves_by <= ?1 OR ${SEATED} >= ?2))))
       WHERE id NOT IN (SELECT value FROM json_each(?3)) ORDER BY at, state, id LIMIT 1`,
    )
    .bind(now, rules().seats, JSON.stringify(failed), ...(guildId === null ? [] : [guildId]));

// Everything due until `now`, of the guild `guildId` or of all of them, in
// the order it happened, a five home before one that sets out at the same
// moment. A five that fails is left for the next time, so it holds up no
// other (`until` as settleMaps has it).
async function settleDue(db, now, { guildId = null, until = Infinity } = {}) {
  const maps = new Map();
  const failed = [];
  for (let step = 0; step < 1000 && Date.now() < until; step++) {
    const five = await firstDue(db, now, guildId, failed).first();
    if (!five) return;
    if (!maps.has(five.map_id)) maps.set(five.map_id, mapRow(await db.prepare('SELECT * FROM guild_maps WHERE id = ?').bind(five.map_id).first()));
    try {
      // One that raced is due again with what changed, or done by the other.
      await (five.state === 'road' ? comeHome(db, maps.get(five.map_id), five) : setOut(db, maps.get(five.map_id), five, five.at));
    } catch (error) {
      console.error(error);
      failed.push(five.id);
    }
  }
}

// The places a map has open that no five has measured yet, and its doors
// once the Serce can be reached: by what its fives did (`deeds`) and the
// strengths it has (`kept`).
function unmeasured(map, deeds, kept) {
  const { progress } = progressOf(deeds);
  const known = new Set(kept.map((one) => one.place));
  const states = placeStates(map.map, progress, content());
  return [
    ...map.map.places.filter((place) => states[place.id] !== 'near' && states[place.id] !== 'fog').map((place) => place.id),
    ...(heartReached(map.map, progress) ? map.map.doors.map((door) => DOOR + door.band) : []),
  ].filter((id) => !known.has(id));
}

// The scheduled job (index.js): the fives of every guild that set out or
// came home by `now`, then the strengths of the places opened, so nobody
// waits for them at a tap; for at most until `until` (Date.now(), which a
// Worker's clock moves on with each query), the rest the next minute.
export async function settleMaps(db, now, { until = Infinity } = {}) {
  if (!guildMapOn()) return;
  if (guildTeamsOn()) return settleGuildTeams(db, now, { until });
  await settleDue(db, now, { until });
  const week = weeksAround(now).current.key;
  const [maps, deeds, kept] = await db.batch([
    db.prepare('SELECT * FROM guild_maps WHERE week = ?').bind(week),
    db.prepare(`SELECT map_id, place, deed, COUNT(*) AS count FROM guild_fives WHERE map_id IN (SELECT id FROM guild_maps WHERE week = ?) AND place < ${HEART} AND state = 'home' AND won = 1 GROUP BY map_id, place, deed`).bind(week),
    db.prepare('SELECT map_id, place FROM guild_map_places WHERE map_id IN (SELECT id FROM guild_maps WHERE week = ?) AND strength IS NOT NULL').bind(week),
  ]);
  const ofMap = (rows, map) => rows.results.filter((one) => one.map_id === map.id);
  for (const map of maps.results.map(mapRow)) {
    for (const id of unmeasured(map, ofMap(deeds, map), ofMap(kept, map))) {
      if (Date.now() >= until) return;
      await strengthOf(db, map, id, now);
    }
  }
}

// --- What a character sees -----------------------------------------------

export const dayNow = (now) => ({ day: trialDay(now, content()), ...questPeriod('daily', now, content()) });

// What the page and the dots are drawn from: `state`, the guild's map with
// what was due on it done, its fives of the week with their people, and the
// character's own seats of the day (null outside a guild, `guild` null); and
// with `chests` its chests (chestsFrom), whatever its guild now. All of it
// is read in one go, and once more only when a five had to set out or come
// home first, those of last week's Sunday evening too. `seats`: only the
// people of the fives that wait, enough to know where a seat is free (the
// dots ask once a minute). `way`: with who went in the character's own fives
// on their way, as they look (wayOf).
async function weekOf(db, row, guild, now, { chests = false, seats: waiting = false, way = false } = {}) {
  const weeks = weeksAround(now);
  const read = () => db.batch([...(guild ? stateReads(db, row, guild, now, { waiting, way }) : []), ...(chests ? chestReads(db, row, weeks) : [])]);
  let found = await read();
  if (guild && found[0].results.length > 0) {
    await settleDue(db, now, { guildId: guild.id });
    found = await read();
  }
  const [, kept, fives, people, seats] = guild ? found : [];
  // The first look of the week makes the map.
  const map = guild && (mapRow(kept.results[0]) ?? (await mapOfWeek(db, guild, now)));
  return {
    state: map ? stateFrom(row, map, { fives, people, seats }, now) : null,
    ...(chests && chestsFrom(row, weeks, found.slice(guild ? 5 : 0))),
  };
}

// Who went in a five on its way in which the character sits (bound here, with
// when it was made); null for any other five, whose copies are never opened.
// Read with the fives themselves, so nobody waits for it, and without the gear
// and the numbers, most of what a copy holds.
export const CREW = `CASE WHEN f.state = 'road' AND EXISTS (SELECT 1 FROM guild_five_members o WHERE o.five_id = f.id AND o.character_id = ? AND o.sat_at >= ?) THEN
    (SELECT json_group_array(CASE one.value ->> 'role' WHEN 'companion' THEN json_remove(one.value, '$.companion.gear') ELSE json_remove(one.value, '$.character', '$.equipped', '$.trophies') END) FROM json_each(f.crew) one) END`;

const stateReads = (db, row, guild, now, { waiting, way }) => {
  const week = weeksAround(now).current.key;
  const onMap = 'f.map_id = (SELECT id FROM guild_maps WHERE guild_id = ? AND week = ?)';
  const today = dayNow(now);
  return [
    firstDue(db, now, guild.id),
    db.prepare('SELECT * FROM guild_maps WHERE guild_id = ? AND week = ?').bind(guild.id, week),
    db
      .prepare(`SELECT f.id, f.place, f.band, f.day, f.state, f.created_at, f.leaves_by, f.left_at, f.back_at, f.won, f.deed${way ? `, ${CREW} AS crew` : ''} FROM guild_fives f WHERE ${onMap} AND f.place < ${HEART} ORDER BY f.id`)
      .bind(...(way ? [row.id, row.created_at] : []), guild.id, week),
    db
      .prepare(
        `SELECT s.five_id, s.character_id, s.user_id, s.vote, s.claimed_at, c.name, c.level, c.class_level, c.class_id, c.appearance, c.skin, c.evolution, c.cosmetics FROM guild_five_members s JOIN guild_fives f ON f.id = s.five_id
         JOIN characters c ON c.id = s.character_id AND c.created_at <= s.sat_at WHERE ${onMap} AND f.place < ${HEART}${waiting ? " AND f.state = 'waiting'" : ''} ORDER BY s.sat_at, s.character_id`,
      )
      .bind(guild.id, week),
    // Its own seats of the day, and of the day before: that five may still be
    // on its way (`away`).
    db.prepare('SELECT s.door, s.five_id, s.day FROM guild_five_members s WHERE s.character_id = ? AND s.day IN (?, ?) AND s.sat_at >= ?').bind(row.id, today.key, dayNow(today.startsAt - 1).key, row.created_at),
  ];
};

function stateFrom(row, map, { fives, people, seats }, now) {
  const today = dayNow(now);
  const seated = Map.groupBy ? Map.groupBy(people.results, (one) => one.five_id) : people.results.reduce((all, one) => all.set(one.five_id, [...(all.get(one.five_id) ?? []), one]), new Map());
  const home = fives.results.filter((five) => five.state === 'home' && five.won).reduce((all, five) => all.set(`${five.place}:${five.deed}`, (all.get(`${five.place}:${five.deed}`) ?? 0) + 1), new Map());
  const { progress, fallen } = progressOf([...home].map(([key, count]) => ({ place: Number(key.split(':')[0]), deed: key.split(':')[1] === 'null' ? null : key.split(':')[1], count })));
  return {
    map,
    today,
    band: bandOf(row.class_level, map.bands),
    fives: fives.results.map((five) => ({ ...five, people: seated.get(five.id) ?? [] })),
    progress,
    fallen,
    states: placeStates(map.map, progress, content()),
    seats: { place: seats.results.some((one) => one.day === today.key && !one.door), door: seats.results.some((one) => one.day === today.key && one.door) },
    away: fives.results.some((five) => five.state === 'road' && seats.results.some((one) => one.five_id === five.id)),
  };
}

// What stops the character from sitting down at `id` (a place's, or a
// door's of the Serce), as an error, or null; `five`: the one waiting there
// it would join.
function seatAt(state, row, id, now) {
  const { map, today, band, fives, fallen, states, seats, progress } = state;
  const door = id >= DOOR ? doorOf(map, id) : null;
  const place = door ? null : placeOf(map, id);
  if (!door && !place) return { error: refused('noPlace', {}, 404) };
  const leavesBy = fiveLeavesBy({ day: today.day, endsAt: today.endsAt, now, door: Boolean(door) }, content());
  if (leavesBy === null) return { error: refused('closed') };
  const at = door ?? place;
  if (at.band !== band) return { error: refused('notBand', map.bands[at.band]) };
  if (door) {
    if (today.day !== 6 || !heartReached(map.map, progress)) return { error: refused('heartShut') };
    if (fallen.has(door.band)) return { error: refused('doorFell') };
    if (seats.door) return { error: refused('doorSeated') };
  } else {
    if (!['open', 'taken', 'done'].includes(states[id])) return { error: refused('shut') };
    if (seats.place) return { error: refused('seated') };
  }
  const waiting = fives.filter((five) => five.state === 'waiting' && five.people.length < rules().seats);
  const five = waiting.find((one) => one.place === id) ?? null;
  if (five?.people.some((one) => one.user_id === row.user_id)) return { error: refused('account') };
  if (!five && !door && waiting.filter((one) => one.band === band && one.place < DOOR).length >= rules().openFives) return { error: refused('twoOpen') };
  return { five, leavesBy, door: Boolean(door), band: at.band };
}

const today = (now) => questPeriod('daily', now, content()).key;

// POST /api/guild/map/seat { place, vote }: a seat in the five that waits at
// the place, or in a new one there; `vote` what it wants done there
// ("guild" or "chest"). A tap that comes at once with another's is worked
// out anew from what that one left. The five sets out at once with its
// fifth, or when nobody of its band who was in the game lately and has no
// seat that day is left to wait for.
export async function sitDown(context) {
  const { player, db } = await requireMapPlayer(context);
  if (guildTeamsOn()) throw refused('changed');
  const { row } = player;
  const { now } = context;
  const body = await readJson(context.request);
  const id = Number.isInteger(body.place) ? body.place : -1;
  const vote = body.vote === 'chest' ? 'chest' : 'guild';
  const guild = await guildOf(db, row.id);
  if (!guild) throw refused('noGuild');
  const inside = assertion(db, 'EXISTS (SELECT 1 FROM guild_members WHERE character_id = ? AND guild_id = ?)', [row.id, guild.id]);
  let sat = null;
  for (let attempt = 0; attempt < 5 && !sat; attempt++) {
    const { state } = await weekOf(db, row, guild, now);
    if (!state) throw refused('noGuild');
    const { error, five, leavesBy, door, band } = seatAt(state, row, id, now);
    if (error) throw error;
    const member = (fiveId) =>
      db
        .prepare(`INSERT INTO guild_five_members (five_id, character_id, user_id, day, door, vote, sat_at) VALUES (${fiveId === null ? 'last_insert_rowid()' : '?'}, ?, ?, ?, ?, ?, ?)`)
        .bind(...(fiveId === null ? [] : [fiveId]), row.id, row.user_id, today(now), Number(door), vote, now);
    try {
      await db.batch(
        five
          ? [inside, assertion(db, `EXISTS (SELECT 1 FROM guild_fives f WHERE f.id = ? AND f.state = 'waiting' AND ${SEATED} < ?)`, [five.id, rules().seats]), member(five.id)]
          : [
              inside,
              assertion(db, `NOT EXISTS (SELECT 1 FROM guild_fives f WHERE f.map_id = ?1 AND f.place = ?2 AND f.state = 'waiting' AND ${SEATED} < ?3) AND (?4 OR (SELECT COUNT(*) FROM guild_fives f WHERE f.map_id = ?1 AND f.band = ?5 AND f.place < ${DOOR} AND f.state = 'waiting' AND ${SEATED} < ?3) < ?6)`, [
                state.map.id,
                id,
                rules().seats,
                Number(door),
                band,
                rules().openFives,
              ]),
              db.prepare('INSERT INTO guild_fives (map_id, guild_id, place, band, day, created_at, leaves_by) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(state.map.id, guild.id, id, band, today(now), now, leavesBy),
              member(null),
            ],
      );
      sat = { map: state.map, band, door };
    } catch (failed) {
      const text = String(failed?.message ?? failed);
      if (/UNIQUE.*guild_five_members/.test(text)) {
        // Another tap of this character came first, or its other character sits there.
        const twice = await db.prepare('SELECT 1 FROM guild_five_members WHERE character_id = ? AND day = ? AND door = ?').bind(row.id, today(now), Number(door)).first();
        throw refused(!twice ? 'account' : door ? 'doorSeated' : 'seated');
      }
      if (!raced(failed)) throw failed;
      if (!(await guildOf(db, row.id))) throw refused('noGuild');
    }
  }
  if (!sat) throw refused('raced');
  const [last, page] = await Promise.all([withNobodyLeft(db, sat, row, now), mapPage(db, player, guild, now)]);
  if (!last) return json({ ...page, sat: id }, 201);
  await setOut(db, sat.map, last, now);
  return json({ ...(await mapPage(db, player, guild, now)), sat: id }, 201);
}

// The five the character has just sat down in when it has nobody to wait
// for, so it sets out now: no member of its band who was in the game in the
// last activeDays days, has no seat of that kind that day and is of an
// account not in it; else null. Full, it goes with whatever else is due
// (weekOf).
async function withNobodyLeft(db, { map, band, door }, row, now) {
  const [found, others] = await db.batch([
    db.prepare("SELECT f.* FROM guild_fives f JOIN guild_five_members s ON s.five_id = f.id WHERE s.character_id = ? AND s.day = ? AND s.door = ? AND f.state = 'waiting'").bind(row.id, today(now), Number(door)),
    db
      .prepare(
        `SELECT c.class_level FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE m.guild_id = ?1 AND c.seen_at >= ?2
           AND NOT EXISTS (SELECT 1 FROM guild_five_members s WHERE s.character_id = c.id AND s.day = ?3 AND s.door = ?4)
           AND c.user_id NOT IN (SELECT s.user_id FROM guild_five_members s JOIN guild_five_members own ON own.five_id = s.five_id WHERE own.character_id = ?5 AND own.day = ?3 AND own.door = ?4)`,
      )
      .bind(map.guild_id, now - rules().activeDays * DAY, today(now), Number(door), row.id),
  ]);
  return others.results.some((one) => bandOf(one.class_level, map.bands) === band) ? null : (found.results[0] ?? null);
}

const fiveAsked = async (context) => {
  const body = await readJson(context.request);
  return { body, id: Number.isInteger(body.five) ? body.five : -1 };
};

// The character's seat in a five of any guild, with the five.
const ownFive = (db, row, id) =>
  db
    .prepare('SELECT f.*, s.vote, s.claimed_at AS opened_at, m.map, m.road, m.bands, m.week FROM guild_fives f JOIN guild_five_members s ON s.five_id = f.id JOIN guild_maps m ON m.id = f.map_id WHERE f.id = ? AND s.character_id = ? AND s.sat_at >= ?')
    .bind(id, row.id, row.created_at)
    .first();

// POST /api/guild/map/vote { five, vote }: another vote, while the five has
// not come to its place.
export async function changeVote(context) {
  const { player, db } = await requireMapPlayer(context);
  const { row } = player;
  const { body, id } = await fiveAsked(context);
  if (body.vote !== 'chest' && body.vote !== 'guild') throw refused('noFive', {}, 404);
  const [five, guild] = await Promise.all([ownFive(db, row, id), guildOf(db, row.id)]);
  if (!five) throw refused('noFive', {}, 404);
  await atomically(
    db,
    [
      assertion(db, "EXISTS (SELECT 1 FROM guild_fives WHERE id = ? AND (state = 'waiting' OR (state = 'road' AND back_at > ?)))", [id, context.now]),
      db.prepare('UPDATE guild_five_members SET vote = ? WHERE five_id = ? AND character_id = ?').bind(body.vote, id, row.id),
    ],
    () => refused('counted'),
  );
  return json(await pageOf(db, player, guild, context.now));
}

// POST /api/guild/map/leave { five }: the seat given back while the five
// waits, and with it the day's; a five left empty goes away.
export async function leaveSeat(context) {
  const { player, db } = await requireMapPlayer(context);
  if (guildTeamsOn()) throw refused('changed');
  const { row } = player;
  const { id } = await fiveAsked(context);
  const [five, guild] = await Promise.all([ownFive(db, row, id), guildOf(db, row.id)]);
  if (!five) throw refused('noFive', {}, 404);
  await atomically(
    db,
    [
      assertion(db, "(SELECT state FROM guild_fives WHERE id = ?) = 'waiting'", [id]),
      db.prepare('DELETE FROM guild_five_members WHERE five_id = ? AND character_id = ?').bind(id, row.id),
      db.prepare(`DELETE FROM guild_fives AS f WHERE f.id = ? AND ${SEATED} = 0`).bind(id),
    ],
    () => refused('gone'),
  );
  return json(await mapPage(db, player, guild, context.now));
}

// --- The chests ----------------------------------------------------------

// The fives of this week and the last that won with the character in them
// and whose chests it has not opened, whatever its guild now.
const wonFives = (db, row, weeks) =>
  db
    .prepare(
      `SELECT f.id, f.place, f.band, f.deed, f.back_at, m.map, m.road, m.week FROM guild_five_members s JOIN guild_fives f ON f.id = s.five_id JOIN guild_maps m ON m.id = f.map_id
       WHERE s.character_id = ? AND s.sat_at >= ? AND s.claimed_at IS NULL AND f.state = 'home' AND f.won = 1 AND m.week IN (?, ?) ORDER BY f.back_at, f.id`,
    )
    .bind(row.id, row.created_at, weeks.current.key, weeks.previous.key);

// The great chests the character may open: of the last week's map, by the
// doors that fell, and of this week's once all of them did; of a guild it
// was in as the last of them fell or in whose fives it sat that week, one a
// week, the fuller of two guilds'. And in a week of the teams by what they
// took of the boss in the Serce (heartShare), at once when it fell.
const greatReads = (db, row, weeks) => [
  db
    .prepare(
      `SELECT m.id, m.week, m.map, COUNT(*) AS fallen FROM guild_maps m JOIN guild_map_places p ON p.map_id = m.id AND p.place >= ${DOOR} AND p.place < ${HEART} AND p.done_at IS NOT NULL
       WHERE m.week IN (?2, ?3) AND (EXISTS (SELECT 1 FROM guild_members g WHERE g.character_id = ?1 AND g.guild_id = m.guild_id
           AND g.joined_at <= (SELECT MAX(d.done_at) FROM guild_map_places d WHERE d.map_id = m.id AND d.place >= ${DOOR} AND d.place < ${HEART}))
         OR EXISTS (SELECT 1 FROM guild_five_members s JOIN guild_fives f ON f.id = s.five_id WHERE f.map_id = m.id AND s.character_id = ?1 AND s.sat_at >= ?4))
       GROUP BY m.id`,
    )
    .bind(row.id, weeks.current.key, weeks.previous.key, row.created_at),
  db
    .prepare(
      `SELECT m.id, m.week, m.road, m.heart FROM guild_maps m WHERE m.heart IS NOT NULL AND m.week IN (?2, ?3)
         AND (EXISTS (SELECT 1 FROM guild_members g WHERE g.character_id = ?1 AND g.guild_id = m.guild_id AND g.joined_at <= m.heart_at)
           OR EXISTS (SELECT 1 FROM guild_five_members s JOIN guild_fives f ON f.id = s.five_id WHERE f.map_id = m.id AND s.character_id = ?1 AND s.sat_at >= ?4))`,
    )
    .bind(row.id, weeks.current.key, weeks.previous.key, row.created_at),
  // The weeks whose great chest it has opened, all of them: the gifts count
  // them (greatGifts).
  db.prepare('SELECT week FROM guild_map_chests WHERE character_id = ? AND claimed_at >= ?').bind(row.id, row.created_at),
];
function greatFrom(weeks, [found, hearts, opened]) {
  const gone = new Set(opened.results.map((one) => one.week));
  const best = new Map();
  // `areaId`: whose land its materials are from.
  const offer = (one) => one.share > (best.get(one.week)?.share ?? 0) && best.set(one.week, one);
  for (const { id, week, map: text, fallen } of found.results) {
    const map = JSON.parse(text);
    if (gone.has(week) || (week === weeks.current.key && fallen < map.doors.length)) continue;
    offer({ id, week, areaId: map.doors[0]?.areaId, share: greatShare({ doors: map.doors.length, fallen, days: map.days }) });
  }
  for (const { id, week, road, heart } of hearts.results) {
    const { won, left } = JSON.parse(heart);
    if (gone.has(week) || (week === weeks.current.key && !won)) continue;
    const { days, boss } = JSON.parse(road);
    offer({ id, week, areaId: boss.areaId, share: heartShare({ left, days }) });
  }
  return [...best.values()].sort((a, b) => a.week.localeCompare(b.week));
}

const ornamentOf = (id) => {
  const { kind, name, description } = content().cosmeticsById[id];
  return { id, kind, name, description };
};
const titleWords = (id, row) => titleOf(achievementOf(id, content()), row.appearance);

// The road of the gifts (greatRoad): how many great chests the character
// has opened, and each chest of its stretch that brings something: an item
// of a rarity, ornaments, titles. An item not drawn yet shows the outline of
// the best base the character wears of a slot, of the slots by turns (`look`).
function roadFrom(row, opened) {
  const gear = gearKey(row.class_id, row.evolution, content());
  const looks = content().slots.flatMap((slot) => content().bases.findLast((base) => base.slot === slot.id && canUse(base.id, gear, content(), row.class_level))?.id ?? []);
  let drawn = 0;
  return {
    opened: opened.results.length,
    gifts: greatRoad(opened.results.length, content()).map(({ chests, rarity, cosmetics, titles }) => ({
      chests,
      item: rarity && { rarity, name: words().giftItems[rarity], color: content().raritiesById[rarity].color, look: looks[drawn++ % looks.length] },
      ornaments: cosmetics.map(ornamentOf),
      titles: titles.map((id) => titleWords(id, row)),
    })),
  };
}

// What the great chest the character opens now brings beside what every
// one holds, by its number (greatGifts), or null: the item, with a seed of
// its own; the ornaments of that number and of those before it that it has
// not got, for one that joined the road later; and the titles.
function roundOf(row, opened, opener) {
  const chests = opened.results.length + 1;
  const { rarity } = greatGifts(chests, content());
  const { owned = [] } = JSON.parse(row.cosmetics ?? '{}');
  const titled = JSON.parse(row.achievements ?? '{}');
  const item = rarity && giftItem({ ...opener, rarity, seed: `${row.id}:map-gift:${chests}` }, content());
  const ornaments = rules().gifts.cosmetics.filter((one) => one.chests <= chests && !owned.includes(one.cosmetic)).map((one) => ornamentOf(one.cosmetic));
  const titles = rules().gifts.titles.filter((one) => one.chests <= chests && !titled[one.achievement]).map((one) => one.achievement);
  return item || ornaments.length > 0 || titles.length > 0 ? { chests, item, ornaments, titles } : null;
}

// The character's chests as weekOf reads them: the fives that won for it
// (`won`), the great chests to open (`great`) and the road of their gifts.
export const chestReads = (db, row, weeks) => [wonFives(db, row, weeks), ...greatReads(db, row, weeks)];
export const chestsFrom = (row, weeks, [won, found, hearts, opened]) => ({ won: won.results, great: greatFrom(weeks, [found, hearts, opened]), road: roadFrom(row, opened) });

// The statements that put chests into the character's hands: the gold, the
// materials, the items and what a great chest of a round number brings
// (`round`: roundOf), together with `marks`, what says they are open; held
// to the character as read. Gives the answer's part about them.
async function open(context, { session, player, db }, { chests, marks, claimed, round = null }) {
  const { row } = player;
  const { now } = context;
  const items = [...chests, ...(round ? [round] : [])].flatMap((one) => (one.item ? [one.item] : []));
  if (items.length > 0 && bagPlaces(player) + items.length > bagCapacityOf(player, now)) throw items.length > 1 ? new ApiError(409, 'bagFull', words().errors.bagShort) : refused('bagFull');
  const gold = chests.reduce((sum, chest) => sum + chest.gold, 0);
  const materials = {};
  for (const chest of chests) for (const [key, count] of Object.entries(chest.materials)) materials[key] = (materials[key] ?? 0) + count;
  const found = Object.entries(materials);
  const setMaterials = found.length > 0 ? `, materials = json_set(materials, ${found.map(() => '?, COALESCE(json_extract(materials, ?), 0) + ?').join(', ')})` : '';
  const cosmetics = JSON.parse(row.cosmetics ?? '{}');
  const ornaments = round?.ornaments ?? [];
  const given = [
    ...(ornaments.length > 0 ? [['cosmetics', { ...cosmetics, owned: [...new Set([...(Array.isArray(cosmetics.owned) ? cosmetics.owned : []), ...ornaments.map((one) => one.id)])] }]] : []),
    // The titles as claimed in the Osiągnięcia, so they can be worn at once.
    ...(round?.titles.length > 0 ? [['achievements', { ...JSON.parse(row.achievements ?? '{}'), ...Object.fromEntries(round.titles.map((id) => [id, now])) }]] : []),
  ];
  try {
    await atomically(db, [
      sameVersion(db, row),
      ...marks,
      db
        .prepare(`UPDATE characters SET gold = gold + ?${setMaterials}${given.map(([column]) => `, ${column} = ?`).join('')}, version = version + 1 WHERE id = ? AND version = ?`)
        .bind(gold, ...found.flatMap(([key, count]) => [path(key), path(key), count]), ...given.map(([, value]) => JSON.stringify(value)), row.id, row.version),
      ...items.map((item) =>
        db.prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT ?, NULL, ?, ? WHERE EXISTS (SELECT 1 FROM characters WHERE id = ? AND version = ?)').bind(row.id, JSON.stringify(item), now, row.id, row.version + 1),
      ),
    ]);
  } catch (error) {
    // Opened meanwhile by another tap: its mark is there already.
    if (await claimed()) throw refused('claimed');
    throw error;
  }
  const after = await loadPlayer(db, session.userId);
  // The items came last, so their ids are the highest of the character's.
  const ids = after.items.map((one) => one.id).sort((a, b) => a - b).slice(-items.length);
  const contents = [gold > 0 && filled(words().gold, { gold: numberText(gold) }), ...items.map((item) => itemName(item, content())), found.length > 0 && materialsText(materials, content())].filter(Boolean).join(', ');
  return {
    after,
    chest: {
      gold,
      items: items.map((item, index) => ({ id: ids[index], name: itemName(item, content()), rarity: item.rarity, color: content().raritiesById[item.rarity].color })),
      materials: found.map(([key, count]) => {
        const view = materialView(key, count, content());
        return { key, materialId: view.materialId, name: view.name, label: view.label, color: view.color, rarityName: view.rarityName, count };
      }),
      text: filled(words().opened, { contents }),
      ...(ornaments.length > 0 && { gifts: ornaments.map(({ id, kind, name }) => ({ id, kind, name })) }),
      // Its number, which of the items came for it, and the titles.
      ...(round && { round: { chests: round.chests, item: round.item ? ids.at(-1) : null, titles: round.titles.map((id) => titleWords(id, row)) } }),
    },
  };
}

// Whose chest it is: its class with the form's gear, and the slots it wears.
const openerOf = (player) => ({ level: player.row.level, classId: gearKey(player.row.class_id, player.row.evolution, content()), classLevel: player.row.class_level, wornSlots: equippedItems(player).map((worn) => worn.slot) });

// POST /api/guild/map/claim { five } or { week }: the chest of a five that
// won, and the second one with it when that is what it did there; or the
// great chest of a week. Each holds what suits the character as it opens
// it, from a seed of its own, so the same whenever it is opened.
export async function claimMapChest(context) {
  const found = await requireMapPlayer(context);
  const { player, db } = found;
  const { row } = player;
  const { now } = context;
  const { body, id } = await fiveAsked(context);
  const guild = await guildOf(db, row.id);
  // A five due home comes first: its chest may be the one asked for.
  if (guild) await (guildTeamsOn() ? settleTeams : settleDue)(db, now, { guildId: guild.id });
  const opener = openerOf(player);
  let opening;
  if (typeof body.week === 'string') {
    const weeks = weeksAround(now);
    const read = await db.batch(greatReads(db, row, weeks));
    const great = greatFrom(weeks, read).find((one) => one.week === body.week);
    const claimed = async () => Boolean(await db.prepare('SELECT 1 FROM guild_map_chests WHERE character_id = ? AND week = ? AND claimed_at >= ?').bind(row.id, body.week, row.created_at).first());
    if (!great) throw (await claimed()) ? refused('claimed') : refused('noChest', {}, 404);
    const { areaId } = great;
    opening = {
      chests: [mapChest({ ...opener, areaId, seed: `${row.id}:map:${great.week}`, share: great.share }, content())],
      // OR REPLACE: a chest written down for a removed character whose id
      // came back does not count (greatReads), one of this character's does.
      marks: [
        assertion(db, 'NOT EXISTS (SELECT 1 FROM guild_map_chests WHERE character_id = ? AND week = ? AND claimed_at >= ?)', [row.id, great.week, row.created_at]),
        db.prepare('INSERT OR REPLACE INTO guild_map_chests (character_id, week, map_id, claimed_at) VALUES (?, ?, ?, ?)').bind(row.id, great.week, great.id, now),
      ],
      claimed,
      round: roundOf(row, read.at(-1), { ...opener, areaId }),
    };
  } else {
    const five = await ownFive(db, row, id);
    if (!five || five.state !== 'home' || !five.won) throw refused('noChest', {}, 404);
    if (five.opened_at) throw refused('claimed');
    const { areaId } = placeOfFive(five);
    // For the boss in the Serce an item of its own to each who struck it; a
    // team's chest has an item more often (map.teams.chest).
    const reward = five.place === HEART ? heartReward({ ...opener, areaId, seed: `${row.id}:five:${five.id}` }, content()) : null;
    const itemChance = five.place > HEART ? rules().teams.chest.itemChance : undefined;
    opening = {
      chests: reward ? [{ gold: 0, materials: {}, item: reward }] : Array.from({ length: five.deed === 'chest' ? 2 : 1 }, (_, index) => mapChest({ ...opener, areaId, itemChance, seed: `${row.id}:five:${five.id}:${index}` }, content())),
      marks: [
        assertion(db, '(SELECT claimed_at FROM guild_five_members WHERE five_id = ? AND character_id = ?) IS NULL', [five.id, row.id]),
        db.prepare('UPDATE guild_five_members SET claimed_at = ?, reward = ? WHERE five_id = ? AND character_id = ?').bind(now, reward && JSON.stringify(reward), five.id, row.id),
        // Among the character's feats (achievements.js).
        ...featGains(db, row.id, { gateTrips: 1 }),
      ],
      claimed: async () => Boolean((await ownFive(db, row, id))?.opened_at),
    };
  }
  const { after, chest } = await open(context, found, opening);
  return json({ chest: { ...chest, ...(typeof body.week === 'string' ? { great: true, week: body.week } : { five: id }) }, character: characterView(after, now), ...(await pageOf(db, after, await guildOf(db, row.id), now)) });
}

// The place of a five that comes with its week's `map` and `road`.
const placeOfFive = ({ place, map, road }) => placeAt({ map: JSON.parse(map), road: JSON.parse(road) }, place);

// --- The page ------------------------------------------------------------

const levelsText = ({ from, to }) => filled(from === to ? words().level : words().levels, { from, to });

// What a chest of a place holds for the character, or with `share` the great
// one, in one line.
export function chestWords(row, share = null, itemChance = undefined) {
  const plan = { ...mapChestPlan({ level: row.level, classLevel: row.class_level, share }, content()), ...(itemChance !== undefined && { itemChance }) };
  const drawn = Object.entries(mapRarities({ level: row.level, great: share !== null }, content())).filter(([, weight]) => weight > 0).map(([id]) => words().rarities[id]);
  const { gate } = content().guilds;
  const count = plan.fine || plan.pieces;
  return filled(share === null ? words().chest : words().great, {
    gold: numberText(plan.gold),
    pieces: `${count} ${countedForm(count, plan.fine ? gate.texts.fineForms : gate.texts.pieceForms)}`,
    percent: Math.round(plan.itemChance * 100),
    from: drawn[0],
    to: drawn.at(-1),
  });
}

// What a deed gives, in one line (data `deeds`).
function deedText(map, place, deed) {
  const { deeds } = rules();
  if (deed === 'chest') return deeds.second;
  const kind = kindOf(place);
  const last = !map.map.places.some((one) => one.after === place.id);
  const heart = map.map.places.filter((one) => kindOf(one).effect === 'heart').length;
  const percent = numberText(Math.round((1000 * rules().heart.weaker) / Math.max(1, heart)) / 10);
  if (kind.effect === 'heart') return filled(last ? deeds.lastHeart : deeds.heart, { percent });
  return last ? deeds.last : kind.effect === 'sight' ? deeds.sight : deeds.road;
}

// The people of a five for the page, as they see it: a name, the class
// level, the look, and the vote.
const peopleView = (five, row) => five.people.map((one) => ({ id: one.character_id, name: one.name, level: one.class_level, ...lookOf(one), vote: one.vote, own: one.character_id === row.id }));

// A companion of a five's copies as the page shows it: by its name, in its
// form's look at the levels of the one it goes for.
const mateView = ({ role, name, character, companion }) => ({ role, name, classId: companion.classId, appearance: companion.appearance, form: companionFormId(companion, character, content()) });

// Everybody who went in the character's own five on its way, for the scene of
// it (scenes.js walkScene, as an exploration's activity in characters.js), the
// faces and the window of the five: those who sat down, the echoes and the
// companions, each as it looked when it set out, but the character itself
// (`own`) as it looks now, as it leads the scene. And the place, for the
// shadows of its creatures. Names, levels and looks alone, nothing that would
// tell how the trip ends. The copies of a five that set out before there was
// this scene hold no mounts, auras, trails or pets: in it the others walk, the
// companions go as on the character's exploration.
export function wayOf({ areaId }, five, row) {
  const crew = JSON.parse(five.crew).map((one) => {
    if (one.role === 'companion') return { ...mateView(one), rides: one.rides };
    const { role, id, name, classLevel: level } = one;
    if (id === row.id) return { role, name, level, own: true, ...lookOf(row) };
    const { classId, appearance, skin, evolution, outfit, form, mount = null, mountSkin = null, aura = null, trail = null, pets = [] } = one;
    return { role, name, level, classId, appearance, skin, evolution, outfit, form, mount, mountSkin, aura, trail, pets };
  });
  return { areaId, crew };
}

function fiveView(state, five, row) {
  const place = five.place >= DOOR ? null : placeOf(state.map, five.place);
  const own = five.people.find((one) => one.character_id === row.id);
  return {
    id: five.id,
    place: five.place,
    name: place ? kindOf(place).name : words().heart,
    band: five.band,
    state: five.state,
    people: peopleView(five, row),
    own: Boolean(own),
    ...(own && { vote: own.vote, canVote: five.state !== 'home' && !(five.place >= DOOR) }),
    leavesBy: five.leaves_by,
    backAt: five.back_at,
    ...(five.crew && { way: wayOf(five.place >= DOOR ? doorOf(state.map, five.place) : placeOf(state.map, five.place), five, row) }),
    // Told only once it is home.
    ...(five.state === 'home' && { won: Boolean(five.won), deed: five.deed, ...(five.deed && place && { did: five.deed === 'chest' ? kindOf(place).chest : kindOf(place).guild, swapped: five.deed !== mapVote(five.people.map((one) => one.vote)) }), ...(own && { opened: Boolean(own.claimed_at) }) }),
  };
}

// The words of the tab with the rules' numbers.
export function mapTexts() {
  const { errors: _, rarities: __, dangers: ___, dangerDoor: ____, ...texts } = words();
  const numbers = { weekend: hourOf(rules().leaves.weekend), noon: hourOf(rules().leaves.noon) };
  const gate = content().guilds.gate.texts;
  return { ...texts, how: texts.how.map((line) => filled(line, numbers)), hours: filled(texts.hours, { hours: rules().hours }), sundayShut: filled(texts.sundayShut, numbers), opening: { opened: gate.openedTitle, gold: gate.winGold, notInBag: gate.notInBag, gift: texts.giftNew, gifts: texts.giftNewOf, round: texts.giftRound, title: texts.giftTitleNew } };
}

// The chests that wait for the character, each until the end of the week after
// its own; `reward`: what it draws for the boss beaten in the Serce.
export function waitingChests(row, { won, great }, now) {
  const weeks = weeksAround(now);
  const until = (week) => (week === weeks.current.key ? weeks.nextEndsAt : weeks.current.endsAt);
  return [
    ...won.map((five) => {
      const heart = five.place >= DOOR && five.place <= HEART;
      return { five: five.id, place: five.place, name: heart ? words().heart : kindOf(placeOfFive(five)).name, second: five.deed === 'chest', until: until(five.week), ...(five.place === HEART && { reward: true }) };
    }),
    ...great.map((one) => ({ week: one.week, great: true, name: one.week === weeks.current.key ? words().greatChest : words().greatPast, holds: chestWords(row, one.share), until: until(one.week) })),
  ];
}

// Everything the tab shows: the week's land, day and bands; each place with
// its name (none in the fog), levels, state and what is left to do there;
// the Serce with its doors; the fives of the week; the place shown first
// (placeAdvice); whether the character may sit down and until when; and its
// chests. Outside a guild the chests and the words alone.
async function mapPage(db, player, guild, now) {
  const { row } = player;
  const weeks = weeksAround(now);
  const texts = mapTexts();
  const { state, won, great, road } = await weekOf(db, row, guild, now, { chests: true, way: true });
  const chests = waitingChests(row, { won, great }, now);
  // `gifts`: for a page of 0.8.73 still open, which lists them; none here.
  const gifts = [];
  if (!state) return { map: null, chests, gifts, road, texts, noGuild: words().errors.noGuild };
  const { map, today: date, band, progress, fallen, states } = state;
  const reached = heartReached(map.map, progress);
  const opens = (id) => {
    const { error } = seatAt(state, row, id, now);
    return error ? { can: false, why: error.message } : { can: true };
  };
  const advice = placeAdvice({ map: map.map, progress, band }, content());
  const leavesBy = fiveLeavesBy({ day: date.day, endsAt: date.endsAt, now }, content());
  const doorBy = date.day === 6 ? fiveLeavesBy({ day: date.day, endsAt: date.endsAt, now, door: true }, content()) : null;
  return {
    map: {
      week: map.week,
      day: date.day,
      starts: map.starts,
      land: { id: map.land_id, name: content().regionsById[map.land_id]?.name ?? map.land_id, board: content().regionsById[map.land_id]?.fightBoard ?? null },
      roads: map.map.roads,
      band,
      bands: map.bands.map((one) => ({ ...one, text: levelsText(one) })),
      advice: reached && date.day === 6 && !fallen.has(band) && !state.seats.door && doorBy !== null ? DOOR + band : (advice?.id ?? null),
      places: map.map.places.map((place) => {
        const hidden = states[place.id] === 'fog';
        const { guild: did = 0, chest: taken = 0 } = progress[place.id] ?? {};
        const kind = kindOf(place);
        return {
          id: place.id,
          row: place.row,
          road: place.road,
          after: place.after,
          state: states[place.id],
          opened: placeOpened(place, progress),
          ...(!hidden && {
            kind: place.kind,
            name: kind.name,
            band: place.band,
            levels: levelsText(map.bands[place.band]),
            own: place.band === band,
            danger: words().dangers[Math.min(place.row, words().dangers.length - 1)],
            monsterId: place.monsterId,
            guard: content().monstersById[place.monsterId]?.name ?? null,
            deeds: {
              guild: { name: kind.guild, text: deedText(map, place, 'guild'), done: Math.min(did, place.work), need: place.work },
              chest: { name: kind.chest, text: deedText(map, place, 'chest'), done: Math.min(taken, place.chests), need: place.chests },
            },
            ...(place.band === band && { seat: opens(place.id) }),
          }),
        };
      }),
      heart: {
        reached,
        weaker: Math.round(100 * heartWeaker(map.map, progress, content())),
        doors: map.map.doors.map((door) => ({ id: DOOR + door.band, band: door.band, levels: levelsText(map.bands[door.band]), fallen: fallen.has(door.band), own: door.band === band, monsterId: door.monsterId, guard: content().monstersById[door.monsterId]?.name ?? null, ...(door.band === band && { seat: opens(DOOR + door.band) }) })),
        ...(map.map.doors.length > 0 && { great: chestWords(row, greatShare({ doors: map.map.doors.length, fallen: map.map.doors.length, days: map.map.days })), short: map.map.days < 6, danger: words().dangerDoor }),
      },
      fives: state.fives.map((five) => fiveView(state, five, row)),
      seats: state.seats,
      leavesBy,
      doorBy,
      midnight: date.endsAt,
    },
    holds: chestWords(row),
    chests,
    gifts,
    road,
    texts,
  };
}

// The tab as the game has it: the teams (guild-teams.js) where they are on.
const pageOf = (db, player, guild, now) => (guildTeamsOn() ? teamsPage : mapPage)(db, player, guild, now);

// GET /api/guild/map
export async function getGuildMap(context) {
  const { player, db } = await requireMapPlayer(context);
  return json(await pageOf(db, player, await guildOf(db, player.row.id), context.now));
}

// GET /api/guild/map/trip?five=12: the fights of a five that is home, for the
// members of its guild and whoever sat in it: worked out again from its
// copies and its seed, blow by blow, by today's rules, those of the Brama as they were
// on the day it set out (teamsOn). Where those end the
// trip otherwise than it ended, as they changed since it set out, no fights:
// a five that won would be seen falling (0.8.91, up to one in five of those
// before it).
export async function getFiveTrip(context) {
  const { player, db } = await requireMapPlayer(context);
  const { row } = player;
  const id = Number(new URL(context.request.url).searchParams.get('five'));
  const five = Number.isInteger(id)
    ? await db
        .prepare(
          `SELECT f.*, m.map, m.road, m.heart FROM guild_fives f JOIN guild_maps m ON m.id = f.map_id
           WHERE f.id = ?1 AND f.state = 'home' AND (f.guild_id = (SELECT g.guild_id FROM guild_members g WHERE g.character_id = ?2)
             OR EXISTS (SELECT 1 FROM guild_five_members s WHERE s.five_id = f.id AND s.character_id = ?2 AND s.sat_at >= ?3))`,
        )
        .bind(id, row.id, row.created_at)
        .first()
    : null;
  if (!five) throw refused('noFive', {}, 404);
  const place = placeOfFive(five);
  const crew = JSON.parse(five.crew);
  const trip = five.place === HEART ? strikeAgain(five, place, crew) : five.place > HEART ? teamTrip({ fighters: crew, guard: place, seed: five.seed, power: crewPower(crew, five.day), record: true }, teamsOn(five.day, content())) : fiveTrip({ fighters: crew, guard: place, strength: five.strength, seed: five.seed, record: true }, content());
  if (trip.won !== (five.won === 1)) throw refused('otherRules');
  return json({
    five: id,
    won: trip.won,
    level: trip.level,
    crew: crew.map(({ role, name, level, classLevel, character, companion, classId, appearance, skin, evolution, outfit, form }) =>
      role === 'companion'
        ? { ...mateView({ role, name, character, companion }), level: character.classLevel }
        : { role, name, level: classLevel ?? level, classId, appearance, skin, evolution, outfit, form },
    ),
    fights: trip.fights,
  });
}

// A team's strike at the boss in the Serce fought again; its end is the one of
// all of them (`heart`), while it takes as much off the boss as it did.
function strikeAgain(five, boss, fighters) {
  const { won, weaker, teams } = JSON.parse(five.heart);
  const { took, level, fight } = heartFight({ fighters, boss, teams: teams.length, weaker, seed: five.seed, power: crewPower(fighters, five.day), record: true }, content());
  return { won: Math.abs(took - five.strength) < 1e-6 ? won : !won, level, fights: [fight] };
}

// Whether something of the Mapa waits for the character: a chest, or a seat
// it may take now (the guild's dots, guild-todo.js).
export async function mapTodo(db, row, guild, now) {
  if (guildTeamsOn()) return teamsTodo(db, row, guild, now);
  const { state, won, great } = await weekOf(db, row, guild, now, { chests: true, seats: true });
  if (won.length > 0 || great.length > 0) return true;
  if (!state) return false;
  // With its five on the way, the seat of a new day at a place can wait till
  // they are back (the author, 25.12.2026: „W Bramie Wypraw swieci sie zolta
  // kropka jak druzyna jest w drodze”); a door of the Serce, open on Sunday
  // alone, cannot.
  const ids = [...(state.away ? [] : state.map.map.places.map((place) => place.id)), ...state.map.map.doors.map((door) => DOOR + door.band)];
  return ids.some((id) => !seatAt(state, row, id, now).error);
}
