// The Brama Wypraw with teams, roles and a leader (GUILD_TEAMS; the engine's
// guild-teams.js has the rules, data/guilds.json `map.teams` the numbers and
// the words; DECISIONS.md, „Mapa za Bramą: drużyny z rolami, dowódcą i własną
// wyprawą”; the author's 3705 and 3729–3732, 27.12.2026), in the place of
// the Mapa's page and seats (guild-map.js), whose weeks, chests and fights
// it goes on with.
//
// A guild's teams stand from week to week (guild_teams). Whoever makes one
// leads it; the others of the guild ask to join, and the leader answers.
// Nothing waits for anybody: at the end of each Polish day (`due_at`; on
// Sunday at `lastHour` too) whoever asked comes in while there is a seat, and
// a team with a Wojownik and a Kleryk that has not set out that day does
// (endOfDay); a leader away from the game for `silentDays`, or gone, is
// followed by the one longest in the team (silentLeaders, leftTeams).
//
// From the day `open.from` on, by the engine's teamsOn, any classes make a team, and
// who is in it makes it stronger or weaker (teamMakeup). Each trip goes by the rules of
// its own day (`key`, "2026-12-29"), those of before that one by theirs, also when
// played back; who asks comes in by the rules of the moment, and the Serce by those of
// its Sunday.
//
// The week's road is made with the first look at it, or by the scheduled job
// for a guild with teams, beside the Mapa of the week, whose land it shares
// (roadOfWeek). In the week the teams come to the game it starts on the day
// of the release, and the fives of the Mapa that wait or are on their way
// then become teams, led by whoever sat down first: a five that waited goes
// by the new rules, one on its way ends by the old ones.
//
// A trip is one of the Mapa's fives (guild_fives) with its team: how it ends
// is settled from the copies of those who go as it sets out (setOut), four
// hours later it is home (teamHome). On Sunday at 20:00 every team that has
// passed the road strikes the boss (strikeHeart), each in a five of its own
// too, home at once. Everything due happens in its order before any look or
// tap in the guild, and each minute in the scheduled job (settleTeams), as
// on the Mapa, and each step holds only while what it was worked out from
// does (atomic.js): of two leaders' taps, two requests for the last seat, a
// request and a leaving, the first counts and the other is told.

import {
  bossHp,
  canTakeSeat,
  classNameOf,
  guildLacks,
  heartFight,
  heartOutcome,
  heartShare,
  heartStrikesAt,
  heartWeakened,
  itemName,
  levelsFit,
  mapVote,
  questPeriod,
  rewardRarities,
  seatFor,
  teamChance,
  teamLacks,
  teamLevel,
  teamMakeup,
  teamRoad,
  teamSeats,
  teamsLeaveAt,
  teamsOn,
  teamTrip,
  trialDay,
  wholePercents,
} from '../engine/index.js';
import { assertion, raced } from './atomic.js';
import { engineCharacter, simpleOn } from './characters.js';
import { content } from './content.js';
import { wayLook } from './cosmetics.js';
import { sha256Hex, toHex } from './encoding.js';
import { guildTeamsOn } from './features.js';
import { chronicle } from './guild-chronicle.js';
import { powersOf } from './guild-applications.js';
import { rulesFor } from './guild-how.js';
import { CREW, chestReads, chestWords, chestsFrom, comeHome, copiesOf, dayNow, filled, firstDue, kindOf, lookOf, mapOfWeek, mapRow, mapTexts, refused as refusedOnMap, requireMapPlayer, setOut as fiveSetsOut, waitingChests, wayOf, weeksAround, DOOR } from './guild-map.js';
import { mayIn } from './guild-rights.js';
import { guildOf } from './guilds.js';
import { ApiError, json, readJson } from './http.js';
import { numberText } from './i18n.js';

const rules = () => content().guilds.map;
const teamRules = () => rules().teams;
// The game, and the words, by the rules of the day `key`.
const on = (key) => teamsOn(key, content());
const words = (key = '') => on(key).guilds.map.teams.texts;
const HOUR = 3600000;
const DAY = 24 * HOUR;
const hourOf = (hour) => `${hour}:00`;
const errorVars = () => ({ lastHour: hourOf(teamRules().lastHour), heartHour: hourOf(teamRules().heart.hour) });
const refused = (code, vars = {}, status = 409, key = '') => (words(key).errors[code] ? new ApiError(status, code, filled(words(key).errors[code], { ...errorVars(), ...vars })) : refusedOnMap(code, vars, status));

// The numbers of the teams' places among the fives' (migration 0352): 999 the
// Serce, from 1000 on ten for each team, one for each place of its road.
export const HEART = 999;
const OWN = 1000;
const placeId = (teamId, row) => OWN + 10 * teamId + row;
// The place of a five by its number, on its week's `map` (mapRow): one of the
// road's, the Serce with its boss, or for a five of before the teams one of the
// Mapa's or a door of its Serce.
export function placeAt({ map, road }, id) {
  if (id >= HEART) return id === HEART ? road.boss : road.places[id % 10];
  return id >= DOOR ? map.doors.find((door) => DOOR + door.band === id) : map.places.find((place) => place.id === id);
}

async function teamPlayer(context) {
  if (!guildTeamsOn()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  const found = await requireMapPlayer(context);
  const guild = await guildOf(found.db, found.player.row.id);
  if (!guild) throw refused('noGuild');
  return { ...found, guild };
}

// --- The teams as they stand ---------------------------------------------

// The people of a guild's teams who are still in it, the longest in a team first.
const PEOPLE = `SELECT m.team_id, m.character_id, m.user_id, m.joined_at, c.name, c.level, c.class_level, c.class_id, c.appearance, c.skin, c.evolution, c.cosmetics
  FROM guild_team_members m JOIN guild_teams t ON t.id = m.team_id JOIN characters c ON c.id = m.character_id
  JOIN guild_members g ON g.character_id = m.character_id AND g.guild_id = t.guild_id`;
const ASKING = `SELECT r.team_id, r.character_id, r.asked_at, c.user_id, c.name, c.level, c.class_level, c.class_id, c.appearance, c.skin, c.evolution, c.cosmetics
  FROM guild_team_requests r JOIN guild_teams t ON t.id = r.team_id JOIN characters c ON c.id = r.character_id
  JOIN guild_members g ON g.character_id = r.character_id AND g.guild_id = t.guild_id`;
const WEEK = '(SELECT id FROM guild_maps WHERE guild_id = ? AND week = ?)';

// A guild's teams, their people, who asks to join and what they did on the
// week's road; of a trip on its way also the level of whoever it meets, the
// average of those who went (teamLevel). `own`: with who went in the trip on its way of the character
// `own` (guild-map.js CREW).
const teamReads = (db, guildId, week, own = null) => [
  db.prepare('SELECT * FROM guild_teams WHERE guild_id = ? ORDER BY id').bind(guildId),
  db.prepare(`${PEOPLE} WHERE t.guild_id = ? ORDER BY m.joined_at, m.character_id`).bind(guildId),
  db.prepare(`${ASKING} WHERE t.guild_id = ? ORDER BY r.asked_at, r.character_id`).bind(guildId),
  db
    .prepare(`SELECT f.id, f.team_id, f.map_id, f.place, f.day, f.state, f.left_at, f.back_at, f.won, f.deed, CASE f.state WHEN 'road' THEN (SELECT CAST(ROUND(AVG(one.value ->> 'level')) AS INTEGER) FROM json_each(f.crew) one) END AS level${own ? `, ${CREW} AS crew` : ''} FROM guild_fives f WHERE f.map_id = ${WEEK} AND f.team_id IS NOT NULL ORDER BY f.id`)
    .bind(...(own ? [own.id, own.created_at] : []), guildId, week),
];
function teamsFrom([teams, people, asking, trips]) {
  return teams.results.flatMap((team) => {
    const own = people.results.filter((one) => one.team_id === team.id);
    // Never, as whoever leaves the guild leaves its team (teamsRemoval).
    if (own.length === 0) return [];
    const went = trips.results.filter((one) => one.team_id === team.id);
    const seats = teamSeats(classesOf(own), content()) ?? teamRules().seats.map(() => null);
    return {
      ...team,
      people: own,
      seats: seats.map((index) => (index === null ? null : own[index])),
      asking: asking.results.filter((one) => one.team_id === team.id),
      trips: went,
      away: went.find((one) => one.state === 'road') ?? null,
      done: went.filter((one) => one.place >= OWN && one.state === 'home' && one.won).length,
    };
  });
}
const teamsOf = async (db, guildId, week) => teamsFrom(await db.batch(teamReads(db, guildId, week)));
// How many of the week's trips did the guild's deed, of teams gone since too.
const deedsDone = (trips) => trips.filter((one) => one.place >= OWN && one.state === 'home' && one.deed === 'guild').length;
// Its class and the form it has now, which say what it can do in a team.
const classOf = (one) => ({ classId: one.class_id, evolution: one.evolution });
const classesOf = (people) => people.map(classOf);
const leaderOf = (team) => team.people.find((one) => one.character_id === team.leader_id) ?? team.people[0];
const passed = (map, team) => team.done >= map.road.places.length;
const wentOn = (team, day) => team.trips.some((one) => one.day === day && one.place !== HEART);

// Why `one`, a character, may not sit in the team, as the code of an error
// or, for the page, of a few words; null when it may, by the rules of the day `key`.
// Its level is near enough to each of the others', who may have grown apart themselves.
function shutTo(team, one, key) {
  if (team.people.some((other) => other.user_id === one.user_id)) return 'account';
  if (seatFor(classesOf(team.people), classOf(one), on(key)) < 0) return 'noSeat';
  return team.people.every((other) => levelsFit([other.class_level, one.class_level], content())) ? null : 'levels';
}

// Why a team does not set out at `now` on `date`, as the code of an error, or
// null when it can.
function stops(map, team, date, now) {
  if (team.away) return 'away';
  if (passed(map, team)) return 'passed';
  if (date.day === 6 && now > teamsLeaveAt(date, content())) return 'closed';
  if (wentOn(team, date.key)) return 'wentToday';
  return teamLacks(classesOf(team.people), on(date.key)).length > 0 ? 'lacks' : null;
}

// How much stronger or weaker those with these classes and forms go on the day `key`
// (teamMakeup), also of the crew of a five as it is kept (guild-map.js getFiveTrip).
const powerOf = (people, key) => teamMakeup(classesOf(people), on(key)).all;
export const crewPower = (crew, key) => teamMakeup(crew.map(({ character }) => ({ classId: character.classId, evolution: character.evolution })), on(key)).all;

// --- The week's road, and the fives that were there before the teams -------

// The fives of the Mapa that wait or are on their way as the teams come, as
// teams: the ones that sat down last first, each character in one, led by
// who sat down first, those of them who fit in five seats with roles. None who
// is in a team already, from when the teams were there before.
function teamsOfFives(fives, seats, key) {
  const taken = new Set();
  return [...fives]
    .sort((a, b) => Number(a.state === 'road') - Number(b.state === 'road') || b.id - a.id)
    .map((five) => {
      const people = [];
      for (const one of seats.filter((seat) => seat.five_id === five.id && !taken.has(seat.character_id))) if (shutTo({ people }, one, key) === null) people.push(one);
      for (const one of people) taken.add(one.character_id);
      return { five, people };
    })
    .filter(({ people }) => people.length > 0);
}

// The guild's week with its road, made now where it has none: by the first
// look or the scheduled job of a week; from the day of the release in the
// week the teams come to the game (the first road of any guild), and of a
// guild founded in the middle of a week from that day, as the Mapa's
// (mapOfWeek). Of two at once the first one's stays.
async function roadOfWeek(db, guild, now) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const map = await mapOfWeek(db, guild, now);
    if (!map || map.road) return map;
    const { current, previous } = weeksAround(now);
    const [first, founded, fives, seats] = await db.batch([
      db.prepare('SELECT EXISTS (SELECT 1 FROM guild_maps WHERE week = ? AND road_at IS NOT NULL) AS before, (SELECT MIN(road_at) FROM guild_maps WHERE week = ?) AS first').bind(previous.key, current.key),
      db.prepare('SELECT created_at FROM guilds WHERE id = ?').bind(guild.id),
      db.prepare("SELECT id, state FROM guild_fives WHERE map_id = ? AND team_id IS NULL AND state <> 'home' ORDER BY id").bind(map.id),
      db
        .prepare(
          `SELECT s.five_id, s.character_id, s.user_id, s.sat_at, c.class_id, c.class_level, c.evolution FROM guild_five_members s JOIN guild_fives f ON f.id = s.five_id
           JOIN characters c ON c.id = s.character_id AND c.created_at <= s.sat_at JOIN guild_members g ON g.character_id = c.id AND g.guild_id = f.guild_id
           WHERE f.map_id = ? AND f.team_id IS NULL AND f.state <> 'home' AND s.character_id NOT IN (SELECT character_id FROM guild_team_members) ORDER BY s.sat_at, s.character_id`,
        )
        .bind(map.id),
    ]);
    const release = first.results[0].before ? 0 : trialDay(first.results[0].first ?? now, content());
    const since = founded.results[0]?.created_at ?? 0;
    const starts = Math.max(release, since >= current.startsAt ? trialDay(since, content()) : 0);
    const road = teamRoad({ seed: `${guild.id}:${current.key}`, landId: map.land_id, days: 6 - starts }, content());
    const due = teamDue(now);
    try {
      await db.batch([
        assertion(db, "(SELECT road FROM guild_maps WHERE id = ?1) IS NULL AND COALESCE((SELECT group_concat(s.five_id || ':' || s.character_id) FROM (SELECT s.five_id, s.character_id FROM guild_five_members s JOIN guild_fives f ON f.id = s.five_id WHERE f.map_id = ?1 AND f.team_id IS NULL AND f.state = 'waiting' ORDER BY s.five_id, s.character_id) s), '') = ?2", [
          map.id,
          seats.results
            .filter((seat) => fives.results.some((five) => five.id === seat.five_id && five.state === 'waiting'))
            .sort((a, b) => a.five_id - b.five_id || a.character_id - b.character_id)
            .map((seat) => `${seat.five_id}:${seat.character_id}`)
            .join(','),
        ]),
        db.prepare('UPDATE guild_maps SET road = ?, road_at = ?, heart_at = ? WHERE id = ?').bind(JSON.stringify(road), now, heartStrikesAt(current.endsAt, content()), map.id),
        ...teamsOfFives(fives.results, seats.results, dayNow(now).key).flatMap(({ five, people }) => [
          db.prepare('INSERT INTO guild_teams (guild_id, leader_id, created_at, due_at) VALUES (?, ?, ?, ?)').bind(guild.id, people[0].character_id, now, due),
          db
            .prepare('INSERT INTO guild_team_members (character_id, team_id, user_id, joined_at) SELECT one.value ->> 0, (SELECT MAX(id) FROM guild_teams WHERE guild_id = ?), one.value ->> 1, one.value ->> 2 FROM json_each(?) one')
            .bind(guild.id, JSON.stringify(people.map((one) => [one.character_id, one.user_id, one.sat_at]))),
          ...(five.state === 'road' ? [db.prepare('UPDATE guild_fives SET team_id = (SELECT MAX(id) FROM guild_teams WHERE guild_id = ?) WHERE id = ?').bind(guild.id, five.id)] : []),
        ]),
        db.prepare("DELETE FROM guild_five_members WHERE five_id IN (SELECT id FROM guild_fives WHERE map_id = ? AND team_id IS NULL AND state = 'waiting')").bind(map.id),
        db.prepare("DELETE FROM guild_fives WHERE map_id = ? AND team_id IS NULL AND state = 'waiting'").bind(map.id),
      ]);
    } catch (error) {
      if (!raced(error) && !/UNIQUE/.test(String(error?.message ?? error))) throw error;
    }
  }
  throw refused('raced');
}

// --- What is due -----------------------------------------------------------

// When who asked to join a team comes in and it next sets out by itself,
// after `now`: on Sunday first at the last hour, then at the end of the day.
function teamDue(now) {
  const date = dayNow(now);
  const last = teamsLeaveAt(date, content());
  return now < last ? last : date.endsAt;
}

const sameTeam = (db, team) =>
  assertion(db, `EXISTS (SELECT 1 FROM guild_teams WHERE id = ?1) AND (SELECT group_concat(character_id) FROM (SELECT character_id FROM guild_team_members WHERE team_id = ?1 ORDER BY character_id)) = ?2`, [
    team.id,
    team.people
      .map((one) => one.character_id)
      .sort((a, b) => a - b)
      .join(','),
  ]);
const join = (db, teamId, one, now) => db.prepare('INSERT INTO guild_team_members (character_id, team_id, user_id, joined_at) VALUES (?, ?, ?, ?)').bind(one.character_id, teamId, one.user_id, now);
const forgetAsking = (db, ids) => db.prepare('DELETE FROM guild_team_requests WHERE character_id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(ids));

// The end of a team's day at `at`: who asked comes in, the first who did
// first (and in the team so much longer), while each fits, and every request is answered this way; then the
// team sets out unless something stops it (stops), and its next day begins.
async function endOfDay(db, guildId, team, at) {
  const date = dayNow(at - 1);
  const week = questPeriod('weekly', at - 1, content()).key;
  const read = async () => (await teamsOf(db, guildId, week)).find((one) => one.id === team.id);
  let now = await read();
  if (!now) return;
  if (now.asking.length > 0) {
    const coming = [];
    for (const one of now.asking) if (shutTo({ people: [...now.people, ...coming] }, one, dayNow(at).key) === null) coming.push(one);
    try {
      await db.batch([sameTeam(db, now), ...coming.map((one, index) => join(db, team.id, one, at + index)), forgetAsking(db, coming.map((one) => one.character_id)), db.prepare('DELETE FROM guild_team_requests WHERE team_id = ? AND asked_at < ?').bind(team.id, at)]);
    } catch (error) {
      // Somebody came, left or found another team meanwhile: once more.
      if (raced(error) || /UNIQUE/.test(String(error?.message ?? error))) return;
      throw error;
    }
    now = await read();
  }
  const map = mapRow(await db.prepare('SELECT * FROM guild_maps WHERE guild_id = ? AND week = ?').bind(guildId, week).first());
  if (map?.road && stops(map, now, date, date.day === 6 ? at : at - 1) === null) await setOut(db, map, now, at, date);
  await db.prepare('UPDATE guild_teams SET due_at = ? WHERE id = ? AND due_at = ?').bind(teamDue(at), team.id, team.due_at).run();
}

// A team sets out at `at` on the day `date`, for its next place: those of its
// people who have not gone with another team that day, as they are now; how
// the trip ends is settled at once. Holds only while its people are the same
// and it has not gone yet. Gives the roles it lacks for who has gone, "raced",
// or null once it is on its way.
async function setOut(db, map, team, at, date) {
  const { results: gone } = await db
    .prepare('SELECT character_id FROM guild_five_members WHERE day = ? AND door = 0 AND character_id IN (SELECT value FROM json_each(?))')
    .bind(date.key, JSON.stringify(team.people.map((one) => one.character_id)))
    .all();
  const going = team.people.filter((one) => !gone.some((other) => other.character_id === one.character_id));
  if (teamLacks(classesOf(going), on(date.key)).length > 0) return 'lacks';
  const place = map.road.places[team.done];
  const copies = await teamCopies(db, going, place, at);
  const seed = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const trip = teamTrip({ fighters: copies.map(fighterOf), guard: place, seed, power: powerOf(going, date.key) }, on(date.key));
  try {
    await db.batch([
      sameTeam(db, team),
      assertion(db, `NOT EXISTS (SELECT 1 FROM guild_fives WHERE team_id = ?1 AND (state = 'road' OR (day = ?2 AND place <> ${HEART}))) AND (SELECT COUNT(*) FROM guild_fives WHERE team_id = ?1 AND map_id = ?3 AND place >= ${OWN} AND state = 'home' AND won = 1) = ?4`, [team.id, date.key, map.id, team.done]),
      db
        .prepare("INSERT INTO guild_fives (map_id, guild_id, team_id, place, band, day, state, created_at, leaves_by, left_at, back_at, seed, crew, won) VALUES (?, ?, ?, ?, 0, ?, 'road', ?, ?, ?, ?, ?, ?, ?)")
        .bind(map.id, map.guild_id, team.id, placeId(team.id, team.done), date.key, at, at, at, at + rules().hours * HOUR, seed, JSON.stringify(copies.map(crewOf)), Number(trip.won)),
      seated(db, team.id, going, date.key, 0, at),
    ]);
    return null;
  } catch (error) {
    if (raced(error) || /UNIQUE/.test(String(error?.message ?? error))) return 'raced';
    throw error;
  }
}

// Those who go in the last five of a team, each with a vote for the guild's
// deed until it says otherwise. `door`: 0 a day's trip, 2 the Serce's (1 was a
// door's on the Mapa), one of each a day (guild_five_members).
const seated = (db, teamId, people, day, door, at) =>
  db
    .prepare("INSERT INTO guild_five_members (five_id, character_id, user_id, day, door, vote, sat_at) SELECT (SELECT MAX(id) FROM guild_fives WHERE team_id = ?1), one.value ->> 0, one.value ->> 1, ?2, ?3, 'guild', ?4 FROM json_each(?5) one")
    .bind(teamId, day, door, at, JSON.stringify(people.map((one) => [one.character_id, one.user_id])));

// The copies of a team's people for a fight at `guard`'s place, in the order
// of their seats, and as the engine and the page have them.
async function teamCopies(db, people, guard, now) {
  const order = teamSeats(classesOf(people), content()).filter((index) => index !== null);
  const { results } = await db.prepare('SELECT * FROM characters WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(people.map((one) => one.character_id))).all();
  return copiesOf(db, order.map((index) => results.find((row) => row.id === people[index].character_id)), guard, now);
}
const fighterOf = ({ name, character, equipped, trophies }) => ({ name, character, equipped, trophies });
const crewOf = (copy) => ({ role: 'seat', id: copy.id, level: copy.row.level, classLevel: copy.row.class_level, ...wayLook(copy.row), ...fighterOf(copy) });

// A trip home at its hour: won, it does at the place what most of its people
// chose and the team's next place is open; the Sława for the place, and the
// Kronika's line of a road passed to its end.
async function teamHome(db, map, five) {
  const at = five.back_at;
  const [votes, before, leader] = await db.batch([
    db.prepare('SELECT character_id, vote FROM guild_five_members WHERE five_id = ? ORDER BY sat_at, character_id').bind(five.id),
    db.prepare(`SELECT COUNT(*) AS n FROM guild_fives WHERE team_id = ? AND map_id = ? AND place >= ${OWN} AND state = 'home' AND won = 1`).bind(five.team_id, five.map_id),
    db.prepare('SELECT c.name FROM guild_teams t JOIN characters c ON c.id = t.leader_id WHERE t.id = ?').bind(five.team_id),
  ]);
  const chosen = votes.results.map((one) => one.vote);
  const chests = chosen.filter((vote) => vote === 'chest').length;
  const whole = five.won && before.results[0].n + 1 === map.road.places.length;
  try {
    await db.batch([
      assertion(db, "(SELECT state FROM guild_fives WHERE id = ?1) = 'road' AND (SELECT COUNT(*) FROM guild_five_members WHERE five_id = ?1 AND vote = 'chest') = ?2", [five.id, chests]),
      db.prepare("UPDATE guild_fives SET state = 'home', deed = ? WHERE id = ?").bind(five.won ? mapVote(chosen) : null, five.id),
      ...(five.won ? [db.prepare('INSERT OR IGNORE INTO guild_map_places (map_id, place, done_at, fame) VALUES (?, ?, ?, ?)').bind(map.id, five.place, at, teamRules().fame.place)] : []),
      ...(whole && leader.results[0] ? [chronicle(db, map.guild_id, 'teamHeart', { name: leader.results[0].name }, at, { characterId: votes.results[0]?.character_id ?? null, once: `map:${map.id}:teamHeart:${five.team_id}` })] : []),
    ]);
  } catch (error) {
    if (!raced(error)) throw error;
  }
}

// The Serce at its hour: every team that has passed the road, with a
// Wojownik and a Kleryk in it, strikes the boss at once (heartFight), and
// how it ends is told at once: to those who struck a reward each, to the
// guild the great chest (guild-map.js greatFrom).
async function strikeHeart(db, map) {
  const at = map.heart_at;
  const date = dayNow(at);
  const read = await db.batch(teamReads(db, map.guild_id, map.week));
  const teams = teamsFrom(read);
  const striking = teams.filter((team) => passed(map, team) && !team.away && teamLacks(classesOf(team.people), on(date.key)).length === 0);
  const weaker = heartWeakened({ deeds: deedsDone(read.at(-1).results), teams: striking.length }, content());
  const fights = [];
  for (const team of striking) {
    const copies = await teamCopies(db, team.people, map.road.boss, at);
    const seed = toHex(crypto.getRandomValues(new Uint8Array(16)));
    fights.push({ team, copies, seed, ...heartFight({ fighters: copies.map(fighterOf), boss: map.road.boss, teams: striking.length, weaker, seed, power: powerOf(team.people, date.key) }, content()) });
  }
  const { won, left, shares } = heartOutcome(fights.map((one) => one.took));
  const heart = { won, left, weaker, teams: fights.map(({ team }, index) => ({ team: team.id, leader: leaderOf(team).name, share: shares[index] })) };
  const told = (key, params) => chronicle(db, map.guild_id, key, { monster: map.road.boss.monsterId, ...params }, at, { characterId: striking[0].people[0].character_id, once: `map:${map.id}:${key}` });
  try {
    await db.batch([
      assertion(db, '(SELECT heart FROM guild_maps WHERE id = ?) IS NULL', [map.id]),
      ...striking.map((team) => sameTeam(db, team)),
      db.prepare('UPDATE guild_maps SET heart = ? WHERE id = ?').bind(JSON.stringify(heart), map.id),
      ...fights.flatMap(({ team, copies, seed, took }) => [
        db
          .prepare("INSERT INTO guild_fives (map_id, guild_id, team_id, place, band, day, state, created_at, leaves_by, left_at, back_at, seed, strength, crew, won) VALUES (?, ?, ?, ?, 0, ?, 'home', ?, ?, ?, ?, ?, ?, ?, ?)")
          .bind(map.id, map.guild_id, team.id, HEART, date.key, at, at, at, at, seed, took, JSON.stringify(copies.map(crewOf)), Number(won)),
        seated(db, team.id, team.people, date.key, 2, at),
      ]),
      ...(won ? [db.prepare('INSERT OR IGNORE INTO guild_map_places (map_id, place, done_at, fame) VALUES (?, ?, ?, ?)').bind(map.id, HEART, at, teamRules().fame.heart)] : []),
      ...(striking.length > 0 ? [won ? told('teamsWon', {}) : told('teamsLost', { percent: Math.max(1, Math.round(100 * left)) })] : []),
    ]);
  } catch (error) {
    if (!raced(error)) throw error;
  }
}

// What is due first at `now`, of the guild `guildId` or of all: a five home
// or, by the old rules, setting out; a team at the end of its day; the Serce
// at its hour; but what has failed already.
const dueReads = (db, now, guildId, failed = { fives: [], teams: [], maps: [] }) => [
  firstDue(db, now, guildId, failed.fives),
  db
    .prepare(`SELECT * FROM guild_teams WHERE due_at <= ?1 AND id NOT IN (SELECT value FROM json_each(?2))${guildId === null ? '' : ' AND guild_id = ?3'} ORDER BY due_at, id LIMIT 1`)
    .bind(now, JSON.stringify(failed.teams), ...(guildId === null ? [] : [guildId])),
  db
    .prepare(`SELECT * FROM guild_maps WHERE heart_at <= ?1 AND heart IS NULL AND id NOT IN (SELECT value FROM json_each(?2))${guildId === null ? '' : ' AND guild_id = ?3'} ORDER BY heart_at, id LIMIT 1`)
    .bind(now, JSON.stringify(failed.maps), ...(guildId === null ? [] : [guildId])),
];

// Everything due until `now`, of the guild `guildId` or of all of them, in
// the order it happened: at one moment first who comes home, then who sets
// out, then the Serce. What fails is left for the next time.
export async function settleTeams(db, now, { guildId = null, until = Infinity } = {}) {
  const maps = new Map();
  const failed = { fives: [], teams: [], maps: [] };
  const mapOf = async (id) => {
    if (!maps.has(id)) maps.set(id, mapRow(await db.prepare('SELECT * FROM guild_maps WHERE id = ?').bind(id).first()));
    return maps.get(id);
  };
  for (let step = 0; step < 2000 && Date.now() < until; step++) {
    const [five, team, map] = (await db.batch(dueReads(db, now, guildId, failed))).map(({ results }) => results[0]);
    const next = [five && { at: five.at, kind: 'fives', one: five }, team && { at: team.due_at, kind: 'teams', one: team }, map && { at: map.heart_at, kind: 'maps', one: map }].filter(Boolean).sort((a, b) => a.at - b.at)[0];
    if (!next) return;
    try {
      if (next.kind === 'teams') await endOfDay(db, team.guild_id, team, team.due_at);
      else if (next.kind === 'maps') await strikeHeart(db, mapRow(map));
      else if (five.state === 'road') await (five.place >= OWN ? teamHome(db, await mapOf(five.map_id), five) : comeHome(db, await mapOf(five.map_id), five));
      else await fiveSetsOut(db, await mapOf(five.map_id), five, five.at);
    } catch (error) {
      console.error(error);
      failed[next.kind].push(next.one.id);
    }
  }
}

// The scheduled job of the teams (guild-map.js settleMaps): the road of the
// week for each guild with teams or with a Mapa of it, so the fives of
// before go on as teams and teams set out though nobody looks; what is due;
// and the leaders who are silent.
export async function settleGuildTeams(db, now, { until = Infinity } = {}) {
  await settleTeams(db, now, { until });
  const week = weeksAround(now).current.key;
  const { results } = await db
    .prepare('SELECT guild_id FROM guild_maps WHERE week = ?1 AND road IS NULL AND guild_id IN (SELECT guild_id FROM guild_members) UNION SELECT guild_id FROM guild_teams WHERE guild_id NOT IN (SELECT guild_id FROM guild_maps WHERE week = ?1)')
    .bind(week)
    .all();
  for (const one of results) {
    if (Date.now() >= until) return;
    await roadOfWeek(db, { id: one.guild_id }, now).catch((error) => console.error(error));
  }
  await silentLeaders(db, now).run();
}

// A leader not seen in the game for `silentDays` gives the lead to the one
// longest in the team who was.
const silentLeaders = (db, now) => {
  const seen = 'SELECT m.character_id FROM guild_team_members m JOIN characters c ON c.id = m.character_id WHERE m.team_id = guild_teams.id AND c.seen_at >= ?1';
  return db
    .prepare(`UPDATE guild_teams SET leader_id = (${seen} ORDER BY m.joined_at, m.character_id LIMIT 1) WHERE EXISTS (${seen}) AND leader_id NOT IN (${seen})`)
    .bind(now - teamRules().silentDays * DAY);
};

// The teams after some of their people left, for the same batch: a leader
// gone is followed by the one longest in the team, and a team left empty goes
// with the requests to it.
export const leftTeams = (db) => [
  db.prepare(
    `UPDATE guild_teams SET leader_id = (SELECT m.character_id FROM guild_team_members m WHERE m.team_id = guild_teams.id ORDER BY m.joined_at, m.character_id LIMIT 1)
     WHERE EXISTS (SELECT 1 FROM guild_team_members m WHERE m.team_id = guild_teams.id) AND leader_id NOT IN (SELECT m.character_id FROM guild_team_members m WHERE m.team_id = guild_teams.id)`,
  ),
  db.prepare('DELETE FROM guild_teams WHERE id NOT IN (SELECT team_id FROM guild_team_members)'),
  db.prepare('DELETE FROM guild_team_requests WHERE team_id NOT IN (SELECT id FROM guild_teams)'),
];
// The same for characters who leave their guild (`characters`: SQL for their
// ids, with `binds`; guilds.js guildRemoval).
export const teamsRemoval = (db, characters, binds) => [
  db.prepare(`DELETE FROM guild_team_members WHERE character_id IN (${characters})`).bind(...binds),
  db.prepare(`DELETE FROM guild_team_requests WHERE character_id IN (${characters})`).bind(...binds),
  ...leftTeams(db),
];

// --- What a character sees -------------------------------------------------

// The guild's week and its teams with everything due done, read in one go, and
// once more only when something was due or the week had no road yet: the
// characters in the guild by their classes and forms (`roster`), the people of the
// character's own trip on its way and of the strikes at the Serce (`struck`),
// and with `chests` its chests, whatever its guild now (guild-map.js).
async function weekOf(db, row, guild, now, { chests = false, way = false } = {}) {
  const weeks = weeksAround(now);
  const week = weeks.current.key;
  const read = () =>
    db.batch([
      ...dueReads(db, now, guild.id),
      db.prepare('SELECT * FROM guild_maps WHERE guild_id = ? AND week = ?').bind(guild.id, week),
      db.prepare('SELECT c.id, c.class_id, c.class_level, c.evolution FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE m.guild_id = ?').bind(guild.id),
      db
        .prepare(
          `SELECT s.five_id, s.character_id, s.vote, s.claimed_at, s.reward, c.name, c.level, c.class_level, c.class_id, c.appearance, c.skin, c.evolution, c.cosmetics
           FROM guild_five_members s JOIN guild_fives f ON f.id = s.five_id JOIN characters c ON c.id = s.character_id AND c.created_at <= s.sat_at
           WHERE f.map_id = ${WEEK} AND (f.place = ${HEART} OR (f.state = 'road' AND f.team_id = (SELECT team_id FROM guild_team_members WHERE character_id = ?))) ORDER BY s.sat_at, s.character_id`,
        )
        .bind(guild.id, week, row.id),
      ...teamReads(db, guild.id, week, way ? row : null),
      ...(chests ? chestReads(db, row, weeks) : []),
    ]);
  let found = await read();
  if (found.slice(0, 3).some(({ results }) => results.length > 0) || !found[3].results[0]?.road) {
    await settleTeams(db, now, { guildId: guild.id });
    if (!(await roadOfWeek(db, guild, now))) throw refused('noGuild');
    // The fives of before are teams now, and what they had due.
    await settleTeams(db, now, { guildId: guild.id });
    found = await read();
  }
  const [, , , map, roster, struck, teams, people, asking, trips, ...rest] = found;
  return {
    map: mapRow(map.results[0]),
    date: dayNow(now),
    roster: roster.results,
    struck: struck.results,
    teams: teamsFrom([teams, people, asking, trips]),
    trips: trips.results,
    ...(chests && chestsFrom(row, weeks, rest)),
  };
}
const ownTeam = (teams, row) => teams.find((team) => team.people.some((one) => one.character_id === row.id)) ?? null;

// --- Taps --------------------------------------------------------------------

const inGuild = (db, row, guild) => assertion(db, 'EXISTS (SELECT 1 FROM guild_members WHERE character_id = ? AND guild_id = ?)', [row.id, guild.id]);
const leads = (db, team, row) => assertion(db, '(SELECT leader_id FROM guild_teams WHERE id = ?) = ?', [team.id, row.id]);

// A tap: `work` gives its statements from the teams as they are, or throws
// why not. They hold only while what they were worked out from does; one that
// comes at once with another's is worked out anew from what that one left.
async function tap(context, work, status = 200) {
  const { player, db, guild } = await teamPlayer(context);
  const { row } = player;
  const { now } = context;
  const body = await readJson(context.request);
  for (let attempt = 0; attempt < 6; attempt++) {
    const week = await weekOf(db, row, guild, now);
    const statements = work({ ...week, own: ownTeam(week.teams, row), row, db, guild, now, body });
    try {
      await db.batch([inGuild(db, row, guild), ...statements]);
      return json(await teamsPage(db, player, guild, now), status);
    } catch (error) {
      if (!raced(error) && !/UNIQUE/.test(String(error?.message ?? error))) throw error;
      if ((await guildOf(db, row.id))?.id !== guild.id) throw refused('noGuild');
    }
  }
  throw refused('raced');
}

// The words of shutTo for the one who asks, or of the leader about `one`.
function whyShut(code, key, one = null) {
  if (code === 'levels') return refused('levels', bandWords());
  return refused(one && code === 'noSeat' ? 'noSeatFor' : one && code === 'account' ? 'accountOf' : code, one ? { name: one.name } : {}, 409, key);
}
const bandWords = () => ({ spread: rules().band.spread, above: rules().band.highSpread.above, highSpread: rules().band.highSpread.spread });
const asSeat = (row) => ({ character_id: row.id, user_id: row.user_id, class_id: row.class_id, class_level: row.class_level, evolution: row.evolution, name: row.name });

// POST /api/guild/team/found: a team of its own, which it leads.
export const foundTeam = (context) =>
  tap(
    context,
    ({ own, roster, row, db, guild, now, date }) => {
      if (own) throw refused('inTeam');
      const lacks = guildLacks(roster.map((one) => ({ ...classOf(one), classLevel: one.class_level })), on(date.key));
      if (lacks) throw new ApiError(409, 'small', smallText(lacks, date.key));
      return [
        db.prepare('INSERT INTO guild_teams (guild_id, leader_id, created_at, due_at) VALUES (?, ?, ?, ?)').bind(guild.id, row.id, now, teamDue(now)),
        db.prepare('INSERT INTO guild_team_members (character_id, team_id, user_id, joined_at) VALUES (?, (SELECT MAX(id) FROM guild_teams WHERE guild_id = ?), ?, ?)').bind(row.id, guild.id, row.user_id, now),
        forgetAsking(db, [row.id]),
      ];
    },
    201,
  );

const askedTeam = ({ teams, body }) => {
  const team = teams.find((one) => one.id === body.team);
  if (!team) throw refused('noTeam', {}, 404);
  return team;
};

// POST /api/guild/team/ask { team }: asks to join, of as many teams as it likes.
export const askTeam = (context) =>
  tap(context, (state) => {
    const { own, row, db, now, date } = state;
    if (own) throw refused('inTeam');
    const team = askedTeam(state);
    const shut = shutTo(team, asSeat(row), date.key);
    if (shut) throw whyShut(shut, date.key);
    return [
      assertion(db, 'EXISTS (SELECT 1 FROM guild_teams WHERE id = ?) AND NOT EXISTS (SELECT 1 FROM guild_team_members WHERE character_id = ?)', [team.id, row.id]),
      db.prepare('INSERT OR IGNORE INTO guild_team_requests (team_id, character_id, asked_at) VALUES (?, ?, ?)').bind(team.id, row.id, now),
    ];
  });

// POST /api/guild/team/withdraw { team }: no longer asks.
export const withdrawAsking = (context) => tap(context, ({ row, db, body }) => [db.prepare('DELETE FROM guild_team_requests WHERE team_id = ? AND character_id = ?').bind(Number(body.team) || 0, row.id)]);

const ledTeam = ({ own, row }) => {
  if (!own) throw refused('noTeamOwn');
  if (own.leader_id !== row.id) throw refused('notLeader', {}, 403);
  return own;
};

// POST /api/guild/team/answer { character, accept }: the leader's answer to
// one who asked.
export const answerAsking = (context) =>
  tap(context, (state) => {
    const { db, row, now, body, date } = state;
    const team = ledTeam(state);
    const one = team.asking.find((other) => other.character_id === body.character);
    if (!one) throw refused('noRequest');
    if (body.accept !== true) return [leads(db, team, row), db.prepare('DELETE FROM guild_team_requests WHERE team_id = ? AND character_id = ?').bind(team.id, one.character_id)];
    const shut = shutTo(team, one, date.key);
    if (shut) throw whyShut(shut, date.key, one);
    return [
      sameTeam(db, team),
      leads(db, team, row),
      assertion(db, 'EXISTS (SELECT 1 FROM guild_team_requests WHERE team_id = ? AND character_id = ?)', [team.id, one.character_id]),
      join(db, team.id, one, now),
      forgetAsking(db, [one.character_id]),
    ];
  });

// POST /api/guild/team/dismiss { character }: the leader sends one of the
// others away, between the trips.
export const dismissFromTeam = (context) =>
  tap(context, (state) => {
    const { db, row, body } = state;
    const team = ledTeam(state);
    const one = team.people.find((other) => other.character_id === body.character && other.character_id !== row.id);
    if (!one) throw refused('notInTeam');
    if (team.away) throw refused('dismissAway');
    return [
      leads(db, team, row),
      assertion(db, "NOT EXISTS (SELECT 1 FROM guild_fives WHERE team_id = ? AND state = 'road')", [team.id]),
      db.prepare('DELETE FROM guild_team_members WHERE character_id = ? AND team_id = ?').bind(one.character_id, team.id),
      ...leftTeams(db),
    ];
  });

// POST /api/guild/team/leave: out of the team, also while it is on its way:
// the copy goes on, and what it wins is still the character's.
export const leaveTeam = (context) =>
  tap(context, ({ own, row, db }) => {
    if (!own) throw refused('noTeamOwn');
    return [db.prepare('DELETE FROM guild_team_members WHERE character_id = ? AND team_id = ?').bind(row.id, own.id), ...leftTeams(db)];
  });

// POST /api/guild/team/go: the leader's sign to set out.
export async function sendTeam(context) {
  const { player, db, guild } = await teamPlayer(context);
  const { row } = player;
  const { now } = context;
  for (let attempt = 0; attempt < 6; attempt++) {
    const week = await weekOf(db, row, guild, now);
    const team = ledTeam({ own: ownTeam(week.teams, row), row });
    const stop = stops(week.map, team, week.date, now);
    if (stop === 'lacks') throw new ApiError(409, stop, words(week.date.key).lacking[teamLacks(classesOf(team.people), on(week.date.key))[0]]);
    if (stop) throw refused(stop);
    const went = await setOut(db, week.map, team, now, week.date);
    if (went === null) return json(await teamsPage(db, player, guild, now), 201);
    if (went === 'lacks') throw refused('goneToday', {}, 409, week.date.key);
  }
  throw refused('raced');
}

// GET /api/guild/team/chance: how often the leader's team as it is now would
// win its next trip (teamChance), from trial trips of its own copies. Kept
// with the team until who sits in it, what they wear or the place changes
// (or the game does), so the trials are fought once for each make of it.
export async function getTeamChance(context) {
  const { player, db, guild } = await teamPlayer(context);
  const { row } = player;
  const { now } = context;
  const week = await weekOf(db, row, guild, now);
  const team = ledTeam({ own: ownTeam(week.teams, row), row });
  if (passed(week.map, team) || teamLacks(classesOf(team.people), on(week.date.key)).length > 0) return json({ chance: null });
  const place = week.map.road.places[team.done];
  const fighters = (await teamCopies(db, team.people, place, now)).map(fighterOf);
  const power = powerOf(team.people, week.date.key);
  const of = `${chanceOf(week.map, team)}:${(await sha256Hex(JSON.stringify([context.env.APP_VERSION, fighters, power]))).slice(0, 32)}`;
  if (team.chance_of === of) return json({ chance: team.chance });
  const chance = teamChance({ fighters, guard: place, seed: `${team.id}:${place.monsterId}`, power }, on(week.date.key));
  await db.prepare('UPDATE guild_teams SET chance = ?, chance_of = ? WHERE id = ?').bind(chance, of, team.id).run();
  return json({ chance });
}
// What a chance was counted for, but the gear: the place and who goes.
const chanceOf = (map, team) => `${map.week}:${team.done}:${team.people.map((one) => one.character_id).sort((a, b) => a - b).join('.')}`;

// GET /api/guild/team/trips: the trips of the guild's week that are home, the
// last first, the fives of before the teams too, for the Kronika mapy.
export async function getTeamTrips(context) {
  const { player, db, guild } = await teamPlayer(context);
  const week = weeksAround(context.now).current.key;
  const [kept, fives, people] = await db.batch([
    db.prepare('SELECT * FROM guild_maps WHERE guild_id = ? AND week = ?').bind(guild.id, week),
    db.prepare(`SELECT id, place, back_at, won, deed FROM guild_fives WHERE map_id = ${WEEK} AND state = 'home' ORDER BY back_at DESC, id DESC`).bind(guild.id, week),
    db
      .prepare(`SELECT s.five_id, s.character_id, c.name FROM guild_five_members s JOIN guild_fives f ON f.id = s.five_id JOIN characters c ON c.id = s.character_id AND c.created_at <= s.sat_at WHERE f.map_id = ${WEEK} AND f.state = 'home' ORDER BY s.sat_at, s.character_id`)
      .bind(guild.id, week),
  ]);
  const map = mapRow(kept.results[0]);
  return json({
    trips: fives.results.map((five) => {
      const own = people.results.filter((one) => one.five_id === five.id);
      const place = placeView(map, five.place);
      return { id: five.id, name: place.name, heart: place.heart, backAt: five.back_at, won: Boolean(five.won), did: five.deed && place.deeds ? place.deeds[five.deed].name : null, names: own.map((one) => one.name), own: own.some((one) => one.character_id === player.row.id) };
    }),
  });
}

// --- The page ----------------------------------------------------------------

// A place of a five by its number: of the teams' road, of the Mapa of before
// or the Serce, with its guard and what its deeds give (`percent`: what the
// guild's takes off the boss).
function placeView(map, id, percent = null) {
  const heart = id >= DOOR && id <= HEART;
  const place = placeAt(map, id);
  const kind = heart ? null : kindOf(place);
  const { vote } = words();
  return {
    heart,
    kind: kind?.id ?? null,
    name: kind?.name ?? rules().texts.heart,
    guard: { id: place.monsterId, name: content().monstersById[place.monsterId]?.name ?? null },
    ...(kind && { deeds: { guild: { name: kind.guild, ...(percent !== null && { text: filled(vote.guild, { percent }) }) }, chest: { name: kind.chest, ...(percent !== null && { text: vote.chest }) } } }),
  };
}

/** The name of a five's place by its number, on its week's `map` and `road` (a member's card, guild-card.js); null for none there. */
export const tripName = (map, id) => (placeAt(map, id) ? placeView(map, id).name : null);

const personView = (one, row) => ({ id: one.character_id, name: one.name, level: one.class_level, ...lookOf(one), ...(one.character_id === row.id && { own: true }) });
const levelsOf = (people) => ({ from: Math.min(...people.map((one) => one.class_level)), to: Math.max(...people.map((one) => one.class_level)) });

// A team as anybody of the guild sees it, and for one without a team
// (`mine`) whether it may join: the seat it would have, or why not.
function teamView(map, team, row, mine, key) {
  const leader = leaderOf(team);
  const shut = mine ? shutTo(team, asSeat(row), key) : null;
  const levels = levelsOf(team.people);
  return {
    id: team.id,
    leader: { name: leader.name, appearance: leader.appearance },
    lead: team.seats.indexOf(leader),
    seats: team.seats.map((one) => one && personView(one, row)),
    levels,
    done: team.done,
    passed: passed(map, team),
    ...(team.away && { backAt: team.away.back_at }),
    ...(mine && { seat: shut ? -1 : seatFor(classesOf(team.people), classOf(row), on(key)), shut: shut === 'levels' ? (levels.from < row.class_level ? 'low' : 'high') : shut, asked: team.asking.some((one) => one.character_id === row.id) }),
  };
}

// What makes the team stronger or weaker on the day `key`, a line of words for each,
// with what they come to together where there are two; with neither how a full one gets
// stronger. Nothing of it while the seats have roles.
function makeupView(team, key) {
  const { makeup } = words(key);
  if (!makeup) return {};
  const { bonus, by, penalty, forms, all } = teamMakeup(classesOf(team.people), on(key));
  const percent = (part) => Math.round(100 * part);
  const names = forms.map((id) => (content().evolutionsById[id] ?? content().classesById[id]).name);
  const lines = [by && filled(makeup[by], { percent: percent(bonus) }), penalty > 0 && filled(makeup.penalty, { percent: percent(penalty), forms: names.join(', ') })].filter(Boolean);
  if (lines.length > 1) lines.push(filled(makeup.all, { percent: all > 0 ? `+${percent(all)}` : all < 0 ? `−${percent(-all)}` : '0' }));
  return { makeup: lines.length > 0 ? { lines, weaker: all < 0 } : { lines: [filled(makeup.none, makeupNumbers())], hint: true } };
}
const makeupNumbers = () => {
  const { bonus, penalty } = teamRules().open;
  const percent = (part) => Math.round(100 * part);
  return { roles: percent(bonus.roles), classes: percent(bonus.classes), each: percent(penalty.each), three: percent(2 * penalty.each), most: percent(penalty.most) };
};

// What the character sees of its own team besides: whether it leads it, what
// stops it from setting out, who asks to join and the chance as last counted
// for the leader; its trip on the way, with who goes and the votes; and the
// last trip while it was lost.
function ownView(week, team, row, percent) {
  const { map, date, struck, now } = week;
  const last = team.trips.filter((one) => one.place !== HEART).at(-1);
  const leader = team.leader_id === row.id;
  const votes = team.away ? struck.filter((one) => one.five_id === team.away.id) : [];
  const own = votes.find((one) => one.character_id === row.id);
  return {
    ...teamView(map, team, row, false, date.key),
    leads: leader,
    stop: stops(map, team, date, now),
    lacks: teamLacks(classesOf(team.people), on(date.key)),
    ...makeupView(team, date.key),
    // The level of whoever it meets on its next trip.
    level: teamLevel(team.people),
    ...(leader && {
      asking: team.asking.filter((one) => shutTo(team, one, date.key) === null).map((one) => ({ ...personView(one, row), className: classNameOf(engineCharacter({ ...one, id: one.character_id }), content()) })),
      chance: team.chance_of?.startsWith(`${chanceOf(map, team)}:`) ? team.chance : null,
    }),
    ...(team.away && {
      away: {
        five: team.away.id,
        backAt: team.away.back_at,
        level: team.away.level,
        place: placeView(map, team.away.place, percent),
        votes: votes.map((one) => ({ ...personView(one, row), vote: one.vote })),
        ...(own && { vote: own.vote, way: wayOf(placeAt(map, team.away.place), team.away, row) }),
      },
    }),
    ...(last && last.state === 'home' && !last.won && { lost: last.id }),
  };
}

// The Serce before its hour: the HP of one boss for each team that can still
// be there, less what the deeds took off it, and how each team stands.
function heartView({ map, teams, trips, date, now }) {
  const over = date.day === 6 && now >= teamsLeaveAt(date, content());
  const lacks = (team) => teamLacks(classesOf(team.people), on(dayNow(map.heart_at).key));
  const stateOf = (team) => (passed(map, team) ? (lacks(team)[0] ?? 'ready') : team.away && team.away.place >= OWN && team.away.back_at <= map.heart_at ? 'away' : over ? 'late' : 'road');
  const states = teams.map((team) => ({ id: team.id, state: stateOf(team) }));
  const coming = teams.filter((team, index) => states[index].state !== 'late' && lacks(team).length === 0);
  const weaker = heartWeakened({ deeds: deedsDone(trips), teams: coming.length }, content());
  const hp = coming.reduce((sum, team) => sum + bossHp({ boss: map.road.boss, level: teamLevel(team.people) }, content()), 0);
  return { today: date.day === 6, over, hp: Math.round(hp * (1 - weaker)), weaker: Math.round(100 * weaker), teams: states };
}

// The Serce after it: each team's part in whole per cents and who was in it,
// and the character's own reward, drawn or still to draw.
function resultView({ map, struck, trips }, row) {
  const { won, left, teams } = map.heart;
  const percents = wholePercents([...teams.map((one) => one.share), left]);
  const fives = trips.filter((one) => one.place === HEART);
  const own = struck.find((one) => one.character_id === row.id && fives.some((five) => five.id === one.five_id));
  return {
    won,
    left: teams.length > 0 ? Math.max(won ? 0 : 1, percents.at(-1)) : 100,
    teams: teams.map((one, index) => {
      const five = fives.find((other) => other.team_id === one.team);
      const people = struck.filter((other) => other.five_id === five?.id);
      const seats = teamSeats(classesOf(people), content()) ?? [];
      return { id: one.team, five: five?.id ?? null, leader: one.leader, own: own !== undefined && own.five_id === five?.id, percent: percents[index], seats: seats.map((at) => (at === null ? null : personView(people[at], row))) };
    }),
    ...(own && { five: own.five_id, ...(won && { drawn: Boolean(own.claimed_at), item: own.reward ? rewardView(JSON.parse(own.reward)) : null }) }),
  };
}

// What it drew there, as it was then.
const rewardView = (item) => {
  const { name, color } = content().raritiesById[item.rarity];
  return { base: item.base, name: itemName(item, content()), color, rarityName: name, slotName: content().slots.find((slot) => slot.id === content().basesById[item.base].slot)?.name ?? null, level: item.level };
};

// What a guild that can make no team is told: whom it lacks, by the classes
// that have a seat of their own.
function smallText({ roles, apart }, key) {
  const { small } = words(key);
  if (apart) return filled(small.apart, bandWords());
  return filled(small.text, { who: roles.map((role) => small.who[role]).join(small.and) });
}
// And whom it has: the character with those of the guild nearest to its
// level who could go with it.
async function smallView(db, { roster, date, now }, row, guild, lacks) {
  const mine = { ...asSeat(row), level: row.level };
  const near = [...roster].filter((one) => one.id !== row.id).sort((a, b) => Math.abs(a.class_level - row.class_level) - Math.abs(b.class_level - row.class_level) || a.id - b.id);
  const people = [mine];
  const add = (list) => {
    for (const one of list) if (!people.some((other) => other.character_id === one.id) && shutTo({ people }, { ...one, character_id: one.id }, date.key) === null) people.push({ ...one, character_id: one.id });
  };
  for (const seat of teamRules().seats) if (seat.classId && !people.some((one) => canTakeSeat(seat, classOf(one), content()))) add(near.filter((one) => canTakeSeat(seat, classOf(one), content())).slice(0, 1));
  add(near);
  const { results } = await db.prepare('SELECT id AS character_id, name, class_level, class_id, appearance, skin, evolution, cosmetics FROM characters WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(people.map((one) => one.character_id))).all();
  const seats = teamSeats(classesOf(people), content()).map((at) => (at === null ? null : personView(results.find((one) => one.character_id === people[at].character_id), row)));
  return { text: smallText(lacks, date.key), lacks: lacks.roles, seats, invite: mayIn(guild, 'recruit', now) };
}

// The words of the page: the teams' own, with the rules' numbers, the rarities
// the character's reward may have and the boss spoken of in its gender, and
// those of the Mapa it goes on using (the chests, the gifts, the fights, the
// Kronika).
const SHARED = ['title', 'heart', 'level', 'loot', 'chronicle', 'none', 'rules', 'watch', 'won', 'lost', 'did', 'choice', 'claim', 'claimTwo', 'chestTwo', 'chestFrom', 'chestUntil', 'fight', 'guardFight', 'companion', 'echo', 'opening', 'giftsTitle', 'giftsOpened', 'giftNext', 'giftAt', 'giftTaken', 'giftTitle', 'greatShort'];
function teamTexts(row, key, boss = null) {
  const shared = mapTexts();
  const { errors, ...own } = words(key);
  const drawn = Object.entries(rewardRarities(row.level, content())).filter(([, weight]) => weight > 0).map(([id]) => rules().texts.rarities[id]);
  const numbers = { ...errorVars(), hours: rules().hours, ...bandWords(), silent: teamRules().silentDays, from: drawn[0], to: drawn.at(-1), ...makeupNumbers() };
  const gender = teamRules().genders[boss] ?? 'm';
  const { sunday } = own;
  return {
    ...Object.fromEntries(SHARED.map((key) => [key, shared[key]])),
    ...own,
    dismissAway: errors.dismissAway,
    how: rulesFor(own.how, numbers),
    next: { ...own.next, text: filled(own.next.text, numbers) },
    loot: { ...own.loot, title: shared.loot, reward: filled(own.loot.reward, numbers) },
    sunday: { ...sunday, prize: filled(sunday.prize, numbers), what: filled(sunday.what, numbers), ...Object.fromEntries(['text', 'won', 'lost', 'left'].map((key) => [key, sunday[key][gender]])) },
  };
}

// Everything the tab shows (GET /api/guild/map where GUILD_TEAMS is on): the
// week's road with its land, the guild's teams, the character's own, what
// waits in the Serce or how it ended there, for a guild that can make no team
// whom it lacks, and the character's chests. Outside a guild the chests and
// the words alone. `map` and `noGuild` are for a page of before the teams
// still open: it says so and shows the chests.
export async function teamsPage(db, player, guild, now) {
  const { row } = player;
  if (!guild) {
    const weeks = weeksAround(now);
    const found = chestsFrom(row, weeks, await db.batch(chestReads(db, row, weeks)));
    return { map: null, week: null, chests: waitingChests(row, found, now), gifts: [], road: found.road, texts: teamTexts(row, dayNow(now).key), noGuild: words().errors.noGuild };
  }
  const week = { ...(await weekOf(db, row, guild, now, { chests: true, way: true })), now };
  const { map, date, teams, roster, won, great, road } = week;
  const own = ownTeam(teams, row);
  const lacks = own || map.heart ? null : guildLacks(roster.map((one) => ({ ...classOf(one), classLevel: one.class_level })), on(date.key));
  const land = content().regionsById[map.land_id];
  const complete = teams.filter((team) => teamLacks(classesOf(team.people), on(dayNow(map.heart_at).key)).length === 0).length;
  const percent = numberText(Math.round((1000 * teamRules().heart.deed) / Math.max(1, complete)) / 10);
  const view = {
    key: map.week,
    day: date.day,
    midnight: date.endsAt,
    due: teamDue(now),
    heartAt: map.heart_at,
    land: { id: map.land_id, name: land?.name ?? map.land_id, board: land?.fightBoard ?? null },
    places: map.road.places.map((_, index) => placeView(map, OWN + index)),
    boss: { id: map.road.boss.monsterId, name: content().monstersById[map.road.boss.monsterId]?.name ?? null },
    teams: teams.map((team) => (team === own ? { own: true, ...teamView(map, team, row, false, date.key) } : teamView(map, team, row, !own, date.key))),
    // Whether every seat is for anybody.
    ...(on(date.key) !== content() && { anyone: true }),
    ...(own && { own: ownView(week, own, row, percent) }),
    ...(map.heart ? { result: resultView(week, row) } : { heart: heartView(week) }),
    ...(lacks && { small: await smallView(db, week, row, guild, lacks) }),
  };
  if (view.own?.asking?.length > 0 && simpleOn(row)) await withPower(db, view.own.asking);
  return {
    map: null,
    noGuild: rules().texts.errors.changed,
    week: view,
    chests: waitingChests(row, { won, great }, now),
    gifts: [],
    road,
    holds: chestWords(row, null, teamRules().chest.itemChance),
    // The great chest of a boss beaten; none in a week of a Sunday alone.
    great: map.road.days > 0 ? chestWords(row, heartShare({ left: 0, days: map.road.days })) : null,
    short: map.road.days > 0 && map.road.days < 6,
    texts: teamTexts(row, date.key, map.road.boss.monsterId),
  };
}

// In the simple mode the leader sees the Moc of each who asks too, as of those
// who apply to the guild (guild-applications.js).
async function withPower(db, asking) {
  const { results } = await db.prepare('SELECT * FROM characters WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(asking.map((one) => one.id))).all();
  const powers = await powersOf(db, results);
  for (const one of asking) one.power = powers.get(one.id);
}

// Whether something of the teams waits for the character (the guild's dots,
// guild-todo.js): a chest or its reward; for a leader somebody who asks to
// join or a trip it may send off now; for one without a team one it may ask
// to join, until it has.
export async function teamsTodo(db, row, guild, now) {
  const { map, date, teams, won, great } = await weekOf(db, row, guild, now, { chests: true });
  if (won.length > 0 || great.length > 0) return true;
  if (map.heart) return false;
  const own = ownTeam(teams, row);
  if (own) return own.leader_id === row.id && (stops(map, own, date, now) === null || own.asking.some((one) => shutTo(own, one, date.key) === null));
  return !teams.some((team) => team.asking.some((one) => one.character_id === row.id)) && teams.some((team) => shutTo(team, asSeat(row), date.key) === null);
}
