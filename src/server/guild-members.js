// The Ranking członków of the Gildia tab (the author, 13.11.2026: „Powinno
// być gdzieś wyszczególnione kto ile i czego wpłacił w Siedzibie Gildii oraz
// jakiś ranking”; mock-ups 897.1 and 897.2 accepted with 897 A; DECISIONS.md,
// "Ranking członków gildii (897 A)"): the members of the guild of the one
// who asks, by the Sława each of them brought the guild ("Aktywność") or by
// what each of them gave to the Siedziba ("Wpłaty"), this week or from the
// start. The ranking gives nothing; it only shows.
//
// A member's Sława counts as the guild's own (guild-fame.js), part by part:
// the Bestia's perPercent for each full 1% of its bar the member knocked off
// and its `fell` for the last blow; a fallen guardian of the Wyprawa's
// points (the seventh's `last`) split by the damage dealt to it; perTrial
// for each Próba done, up to the Próby's cap; perPiece for each piece given
// in the Prośby, up to its cap; perExchange for each offer taken in the
// Wymiana, up to its cap; perHelp for each help with another member's
// build or work (guild-help.js, 1196 A and B), up to its cap; a won war's
// points split evenly among the guild's fighters of that war; and the
// Sława of a land whose banner the guild raised (1200 A, guild-lands.js),
// the member's share of it by its minutes there, in the week the banner
// stands. A member gets whole points only, so the members' Sława together
// may come out a little below the guild's. A
// character removed and its id given again counts nothing of the old one's
// (the sources' times against its own, as the Bestia's "Wkład tygodnia").
//
// The week going on is counted from the sources each time; a week gone is
// written once, for every guild at once, into guild_member_fame (0127) when
// the week after it first asks (championOf, guild-fame.js, on any character
// loaded, and the ranking itself), since the sources keep a week's rows only
// until the week after it; where the guild wars are on, only once none of
// the week's wars is unfinished, as the guilds' Sława. "Od początku" is the
// weeks written and the one going on (with the week before while it waits
// to be written), from the first week the game wrote (2.11.2026, the week
// before this one came).
//
// The donations are those the game wrote by member (guild_seat_donations,
// from 0.3.4); those of before are only in the buildings' sums, shown
// together under the members of "Od początku". Only the guild's members of
// now are ranked.

import { GATE_STAGE, countedForm, gateStages, laboratoryTechnologies, questPeriod } from '../engine/index.js';
import { content } from './content.js';
import { nameColorOf } from './cosmetics.js';
import { guildGateOn, guildLeagueOn, guildTeamsOn, guildWarsOn } from './features.js';
import { deedsWritten } from './guild-deeds.js';
import { gateFame } from './guild-gate.js';
import { requireMember } from './guild-trials.js';
import { json } from './http.js';
import { numberText } from './i18n.js';

const rules = () => content().guilds.fame;
const words = () => content().guilds.members;
// A text with its {names} filled in; a name not given stays for the page
// ({since}, the date "Od początku" counts from, written in its language).
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => String(vars[name] ?? whole));

// The parts of a member's Sława, as the columns of guild_member_fame.
export const FAME_PARTS = ['beast', 'expedition', 'trials', 'requests', 'exchange', 'war', 'lands', 'help'];

// The week around `now` and the one before it.
function weeksAround(now) {
  const current = questPeriod('weekly', now, content());
  return { current, previous: questPeriod('weekly', current.startsAt - 1, content()) };
}

// SQL of a five of the Mapa za Bramą that did the guild's deed at its place
// or won at a door of the Serce (their numbers from 100 up).
const DID_IT = (five) => `${five}.state = 'home' AND ${five}.won = 1 AND (${five}.deed = 'guild' OR ${five}.place >= 100)`;

// SQL for the Sława the characters brought their guilds in a week (`week`:
// its key and bounds), part by part, each a statement of rows (guild_id,
// character_id, points) for the characters with any of that part in a
// guild, of every guild or only of `guildId`'s, with its binds. Statements
// of their own: D1 takes no more than 5 terms of a compound SELECT. `ofOne`: one
// character's alone will be asked of them (marksOf in guild-stall.js), so its helps are
// found by the helper: without the database's statistics it would read the week's helps
// of every guild for them.
export function memberFame(week, guildId = null, { ofOne = false } = {}) {
  const { beast, expedition, trials, requests, exchange, help } = rules();
  const { fame: den } = content().guilds.den;
  const only = (column) => (guildId === null ? '' : ` AND ${column} = ?`);
  const guild = guildId === null ? [] : [guildId];
  return [
    // The Bestia: the full percents of its bar each one knocked off.
    {
      part: 'beast',
      sql: `SELECT b.guild_id, h.character_id, CAST(SUM(h.damage) * 100 / b.max_hp AS INTEGER) * ? AS points
            FROM guild_beasts b JOIN guild_beast_hits h ON h.beast_id = b.id JOIN characters c ON c.id = h.character_id AND c.created_at <= h.created_at
            WHERE b.week = ? AND b.max_hp > 0${only('b.guild_id')} GROUP BY b.id, h.character_id`,
      binds: [beast.perPercent, week.key, ...guild],
    },
    // Its last blow.
    {
      part: 'beast',
      sql: `SELECT b.guild_id, b.fallen_by AS character_id, ? AS points
            FROM guild_beasts b JOIN characters c ON c.id = b.fallen_by AND c.created_at <= b.fallen_at
            WHERE b.week = ? AND b.max_hp > 0 AND b.fallen_at IS NOT NULL${only('b.guild_id')}`,
      binds: [beast.fell, week.key, ...guild],
    },
    // The Wyprawa: each fallen guardian's points by the damage dealt to it.
    {
      part: 'expedition',
      sql: `SELECT e.guild_id, h.character_id,
                   CAST(SUM(h.damage) * (CASE s.stage WHEN ? THEN ? WHEN ? THEN ? ELSE ? END) / (SELECT SUM(a.damage) FROM guild_expedition_hits a WHERE a.guardian_id = s.id) AS INTEGER) AS points
            FROM guild_expeditions e JOIN guild_expedition_guardians s ON s.expedition_id = e.id
              JOIN guild_expedition_hits h ON h.guardian_id = s.id JOIN characters c ON c.id = h.character_id AND c.created_at <= h.created_at
            WHERE e.week = ? AND s.fallen_at IS NOT NULL AND (e.den_at IS NULL OR s.stage <= ${GATE_STAGE})${only('e.guild_id')} GROUP BY s.id, h.character_id`,
      binds: [content().guilds.expedition.guardians.length, expedition.last, GATE_STAGE + gateStages(content()), expedition.bossOfWeek, expedition.perGuardian, week.key, ...guild],
    },
    // The bosses of a week of the Leże Bestii (den_at), the same way, in the
    // Bestia's place.
    {
      part: 'beast',
      sql: `SELECT e.guild_id, h.character_id,
                   CAST(SUM(h.damage) * (CASE s.stage WHEN ? THEN ? ELSE ? END) / (SELECT SUM(a.damage) FROM guild_expedition_hits a WHERE a.guardian_id = s.id) AS INTEGER) AS points
            FROM guild_expeditions e JOIN guild_expedition_guardians s ON s.expedition_id = e.id
              JOIN guild_expedition_hits h ON h.guardian_id = s.id JOIN characters c ON c.id = h.character_id AND c.created_at <= h.created_at
            WHERE e.week = ? AND s.fallen_at IS NOT NULL AND e.den_at IS NOT NULL AND s.stage > ${GATE_STAGE}${only('e.guild_id')} GROUP BY s.id, h.character_id`,
      binds: [GATE_STAGE + gateStages(content()), den.nemesis, den.perBoss, week.key, ...guild],
    },
    // The Mapa za Bramą, in the Brama's place: what a place whose road was
    // opened and a door of the Serce brought, evenly between those who sat
    // in the fives that did it (guild-map.js).
    {
      part: 'expedition',
      sql: `SELECT m.guild_id, s.character_id,
                   CAST(SUM(CAST(p.fame AS REAL) / (SELECT COUNT(*) FROM guild_fives g JOIN guild_five_members o ON o.five_id = g.id WHERE g.map_id = p.map_id AND g.place = p.place AND ${DID_IT('g')})) AS INTEGER) AS points
            FROM guild_maps m JOIN guild_map_places p ON p.map_id = m.id AND p.done_at IS NOT NULL
              JOIN guild_fives f ON f.map_id = p.map_id AND f.place = p.place AND ${DID_IT('f')}
              JOIN guild_five_members s ON s.five_id = f.id JOIN characters c ON c.id = s.character_id AND c.created_at <= s.sat_at
            WHERE m.week = ?${only('m.guild_id')} GROUP BY m.guild_id, s.character_id`,
      binds: [week.key, ...guild],
    },
    // The Próby done, up to the cap.
    {
      part: 'trials',
      sql: `SELECT t.guild_id, t.character_id, MIN(COUNT(*), ?) * ? AS points
            FROM guild_trials t JOIN characters c ON c.id = t.character_id AND c.created_at <= COALESCE(t.done_at, t.taken_at)
            WHERE t.week = ? AND t.state = 'done'${only('t.guild_id')} GROUP BY t.guild_id, t.character_id`,
      binds: [content().guilds.trials.cap, trials.perTrial, week.key, ...guild],
    },
    // The pieces given in the Prośby, up to the cap.
    {
      part: 'requests',
      sql: `SELECT g.guild_id, g.giver_id AS character_id, MIN(SUM(g.count), ?) * ? AS points
            FROM guild_gifts g JOIN characters c ON c.id = g.giver_id AND c.created_at <= g.created_at
            WHERE g.created_at >= ? AND g.created_at < ?${only('g.guild_id')} GROUP BY g.guild_id, g.giver_id`,
      binds: [requests.cap, requests.perPiece, week.startsAt, week.endsAt, ...guild],
    },
    // The offers taken in the Wymiana, up to the cap.
    {
      part: 'exchange',
      sql: `SELECT o.guild_id, o.taker_id AS character_id, MIN(COUNT(*), ?) * ? AS points
            FROM guild_offers o JOIN characters c ON c.id = o.taker_id AND c.created_at <= o.closed_at
            WHERE o.state = 'taken' AND o.closed_at >= ? AND o.closed_at < ?${only('o.guild_id')} GROUP BY o.guild_id, o.taker_id`,
      binds: [exchange.cap, exchange.perExchange, week.startsAt, week.endsAt, ...guild],
    },
    // The helps with other members' builds and work (1196 A and B), up to
    // the cap.
    {
      part: 'help',
      sql: `SELECT h.guild_id, h.helper_id AS character_id, MIN(COUNT(*), ?) * ? AS points
            FROM guild_helps h${ofOne ? ' INDEXED BY guild_helps_helper' : ''} JOIN characters c ON c.id = h.helper_id AND c.created_at <= h.created_at
            WHERE h.week = ?${only('h.guild_id')} GROUP BY h.guild_id, h.helper_id`,
      binds: [help.cap, help.perHelp, week.key, ...guild],
    },
    // The Sława of a place in the week's league of the wars: split evenly
    // among the guild's fighters of its matches, those of their battles on
    // its side (a character removed since among them, its share no one's).
    {
      part: 'war',
      sql: `SELECT f.guild_id, f.character_id, CAST(f.fame / f.fighters AS INTEGER) AS points
            FROM (SELECT guild_id, character_id, since, fame, COUNT(*) OVER (PARTITION BY guild_id) AS fighters
                  FROM (SELECT DISTINCT p.guild_id, p.fame, json_extract(j.value, '$.id') AS character_id, json_extract(j.value, '$.since') AS since
                        FROM guild_league_places p
                        JOIN guild_wars w ON w.week = p.week AND (w.guild_a = p.guild_id OR w.guild_b = p.guild_id)
                        JOIN guild_war_battles b ON b.war_id = w.id
                        JOIN json_each(b.fighters, CASE WHEN w.guild_a = p.guild_id THEN '$.a' ELSE '$.b' END) j
                        WHERE p.week = ? AND p.fame > 0 AND json_extract(j.value, '$.id') IS NOT NULL)) f
              JOIN characters c ON c.id = f.character_id AND c.created_at = COALESCE(f.since, c.created_at)
            WHERE 1 = 1${only('f.guild_id')}`,
      binds: [week.key, ...guild],
    },
    // The lands under the guild's banner this week (1200 A): each member's
    // share, written as the banners were raised (guild-lands.js).
    {
      part: 'lands',
      sql: `SELECT f.guild_id, f.character_id, f.points FROM guild_land_fame f WHERE f.week = ?${only('f.guild_id')}`,
      binds: [week.key, ...guild],
    },
  ];
}

// SQL for the Sława each member brought the guild `guildId` in the week
// around `now`, as "Ten tydzień" of "Aktywność" counts it, for the Gildia's
// list of members (guilds.js; a player, 24.11.2026: „widać kiedy byli
// online i widać też pkt sławy każdego gracza jaki wkład ma, choć mogło by
// to być w jednym miejscu widoczne”): `joins`, a LEFT JOIN of each part
// summed by character on the character `column` holds, and `points`, their
// sum, 0 for none, with the joins' binds, so the members come with it in
// one statement, no compound SELECT (D1 takes no more than 5 terms of one).
export function weekFameJoins(guildId, now, column) {
  const parts = memberFame(weeksAround(now).current, guildId);
  return {
    joins: parts.map(({ sql }, index) => `LEFT JOIN (SELECT character_id, SUM(points) AS points FROM (${sql}) GROUP BY character_id) fame${index} ON fame${index}.character_id = ${column}`).join('\n'),
    points: parts.map((_, index) => `COALESCE(fame${index}.points, 0)`).join(' + '),
    binds: parts.flatMap(({ binds }) => binds),
  };
}

// The condition, with its binds, that a week's league of the wars has
// ended, where the wars are on (a match still being fought would lose its
// Sława).
function warsOver(week) {
  if (!guildWarsOn()) return { sql: '', binds: [] };
  return { sql: ' AND NOT EXISTS (SELECT 1 FROM guild_war_weeks WHERE week = ? AND ended_at IS NULL)', binds: [week.key] };
}

// The statements that write the members' Sława of `week` (one gone) for
// every guild at once, part by part, with the mark that it was written;
// nothing once it was, or while its wars go on. In one batch: also of two
// requests at once each part is written once. With them each character's
// Znaki Gildii of that week (1202 A, guild-stall.js), a Znak for each
// point of its Sława in every guild, credited before the mark, so they are
// counted live until this batch and stored after it, never twice; and what
// each member did that week, for its card (guild-deeds.js).
export function memberFameFreeze(db, week, now) {
  const over = warsOver(week);
  const unwritten = `NOT EXISTS (SELECT 1 FROM guild_member_fame_weeks WHERE week = ?)${over.sql}`;
  const points = FAME_PARTS.map((part) => `f.${part}`).join(' + ');
  return [
    ...memberFame(week).map(({ part, sql, binds }) =>
      db
        .prepare(
          `INSERT INTO guild_member_fame (guild_id, character_id, week, ${part})
           SELECT guild_id, character_id, ?, points FROM (${sql}) WHERE points > 0 AND ${unwritten}
           ON CONFLICT (guild_id, character_id, week) DO UPDATE SET ${part} = ${part} + excluded.${part}`,
        )
        .bind(week.key, ...binds, week.key, ...over.binds),
    ),
    db
      .prepare(
        `INSERT INTO guild_marks (character_id, earned, version)
         SELECT f.character_id, SUM(${points}), 1 FROM guild_member_fame f JOIN characters c ON c.id = f.character_id
         WHERE f.week = ? AND ${unwritten} GROUP BY f.character_id HAVING SUM(${points}) > 0
         ON CONFLICT (character_id) DO UPDATE SET earned = earned + excluded.earned, version = version + 1`,
      )
      .bind(week.key, week.key, ...over.binds),
    ...deedsWritten(db, week, { sql: unwritten, binds: [week.key, ...over.binds] }),
    db.prepare(`INSERT OR IGNORE INTO guild_member_fame_weeks (week, frozen_at) SELECT ?, ? WHERE ${unwritten}`).bind(week.key, now, week.key, ...over.binds),
  ];
}

// Whether the members' Sława of `week` is written, writing it first when
// it is not yet (and may be).
async function frozen(db, week, now) {
  const marked = () => db.prepare('SELECT 1 AS done FROM guild_member_fame_weeks WHERE week = ?').bind(week.key).first();
  if (await marked()) return true;
  await db.batch(memberFameFreeze(db, week, now));
  return Boolean(await marked());
}

// "310 000 złota, 4200 drewna i 900 rudy żelaza": the amounts above
// nothing in words, or null.
function amountsText(gold, resources) {
  const { goldAmount, resourceAmount } = content().guilds.seat.texts;
  const parts = [
    gold > 0 && filled(goldAmount, { count: numberText(gold) }),
    ...resources.filter((one) => one.count > 0).map((one) => filled(resourceAmount, { count: numberText(one.count), genitive: content().resourcesById[one.id].genitive })),
  ].filter(Boolean);
  if (parts.length === 0) return null;
  const { comma, and } = words().list;
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(comma)}${and}${parts.at(-1)}`;
}

// The ranking's words, with the rules' numbers filled in; the war's line
// only where the guild wars are on.
function rankingTexts() {
  const texts = words();
  const vars = fameNumbers();
  const { $comment: _comment, howWar, list: _list, ...rest } = texts;
  const lands = filled(content().guilds.lands.texts.howMembers, vars);
  const how = [...texts.how.slice(0, 5), ...(guildLeagueOn() ? [howWar] : []), lands, ...texts.how.slice(5)];
  return { ...rest, how: how.map((line) => filled(line, vars)) };
}

// The numbers of the Sława's sources in words ("2 punkty"), and the caps,
// for the "Jak to działa?" of both rankings, the guilds' (guild-fame.js)
// and this one.
export function fameNumbers() {
  const { beast, expedition, trials, requests, exchange, war, help, texts } = rules();
  const points = (count) => `${count} ${countedForm(count, texts.pointForms)}`;
  return {
    beastPercent: points(beast.perPercent),
    beastFell: points(beast.fell),
    perGuardian: points(guildGateOn() ? gateFame().perBoss : expedition.perGuardian),
    lastGuardian: points(guildGateOn() ? gateFame().nemesis : expedition.last),
    perTrial: points(trials.perTrial),
    trialCap: content().guilds.trials.cap,
    perPiece: points(requests.perPiece),
    giftCap: requests.cap,
    perExchange: points(exchange.perExchange),
    exchangeCap: exchange.cap,
    perHelp: points(help.perHelp),
    helpCap: help.cap,
    warFirst: points(war.places[0]),
    warSecond: points(war.places[1]),
    warThird: points(war.places[2]),
    landFame: points(content().guilds.lands.fame),
    mapPlace: points(mapFame().place),
    mapHeart: points(mapFame().heart),
  };
}

// What the Brama Wypraw brings: a place and the Serce of the Mapa, or of the
// teams where they are on (guild-teams.js).
const mapFame = () => (guildTeamsOn() ? content().guilds.map.teams : content().guilds.map).fame;

// The resources of the Siedziba's buildings and the Laboratorium's
// technologies, each once, in their order.
const seatResources = () => [...new Set(laboratoryTechnologies(content()).map((technology) => technology.resource))];

// What rows of donations come to: their gold and the pieces of each resource,
// by the building of the Siedziba or the technology of the Laboratorium
// (guild-lab.js), which keeps the buildings' ids.
export function donationsSum(rows) {
  const resourceOf = Object.fromEntries(laboratoryTechnologies(content()).map((technology) => [technology.id, technology.resource]));
  const sum = { gold: 0, ...Object.fromEntries(seatResources().map((id) => [id, 0])) };
  for (const row of rows) {
    sum.gold += row.gold;
    const resource = resourceOf[row.building_id];
    if (resource) sum[resource] += row.resource;
  }
  return sum;
}

// The weeks of `now`: the one going on and the one before it, which is
// written now if it may be, else `waiting` and counted from its sources.
export async function fameWeeks(db, now) {
  const { current, previous } = weeksAround(now);
  return { current, previous, waiting: !(await frozen(db, previous, now)) };
}

// The members of a guild, each with its class, name and its frame's colour,
// and ranked by the Sława each brought it, this week ("week") and from the
// start ("all"): its place, its Sława and the parts of it above nothing. Of
// two with as much, by name. `since`: the first week "Od początku" counts.
export async function membersByFame(db, guildId, { current, previous, waiting }) {
  // The parts of this week, and of the week before while it waits to be
  // written, each statement with its week.
  const live = [current, ...(waiting ? [previous] : [])].flatMap((week) => memberFame(week, guildId).map((one) => ({ ...one, week })));
  const [members, weeks, kept, ...counted] = await db.batch([
    db
      .prepare(
        `SELECT c.id, c.name, c.class_id, c.cosmetics FROM guild_members m JOIN characters c ON c.id = m.character_id
         WHERE m.guild_id = ? ORDER BY m.joined_at, m.character_id`,
      )
      .bind(guildId),
    db.prepare('SELECT week FROM guild_member_fame_weeks ORDER BY week LIMIT 1'),
    // The weeks written; the week before counted live while it waits, never
    // both (should another request write it in between).
    db
      .prepare(`SELECT character_id, ${FAME_PARTS.map((part) => `SUM(${part}) AS ${part}`).join(', ')} FROM guild_member_fame WHERE guild_id = ? AND week != ? GROUP BY character_id`)
      .bind(guildId, waiting ? previous.key : ''),
    ...live.map(({ sql, binds }) => db.prepare(sql).bind(...binds)),
  ]);
  const people = members.results.map((row) => ({ id: row.id, name: row.name, classId: row.class_id, nameColor: nameColorOf(row.cosmetics) }));
  const ids = new Set(people.map((one) => one.id));
  const empty = () => Object.fromEntries(FAME_PARTS.map((part) => [part, 0]));
  const fame = { week: new Map(people.map((one) => [one.id, empty()])), all: new Map(people.map((one) => [one.id, empty()])) };
  const add = (map, character, part, points) => {
    if (ids.has(character)) map.get(character)[part] += points ?? 0;
  };
  for (const row of kept.results) for (const part of FAME_PARTS) add(fame.all, row.character_id, part, row[part]);
  counted.forEach((result, index) => {
    const { part, week } = live[index];
    for (const row of result.results) {
      if (week === current) add(fame.week, row.character_id, part, row.points);
      add(fame.all, row.character_id, part, row.points);
    }
  });
  const names = words().parts;
  const activity = (period) =>
    placed(
      people
        .map((one) => {
          const parts = fame[period].get(one.id);
          return {
            ...one,
            fame: FAME_PARTS.reduce((sum, part) => sum + parts[part], 0),
            parts: FAME_PARTS.filter((part) => parts[part] > 0).map((part) => ({ id: part, name: names[part], points: parts[part] })),
          };
        })
        .sort((a, b) => b.fame - a.fame || byName(a, b)),
    );
  const since = [weeks.results[0]?.week, waiting ? previous.key : null, current.key].filter(Boolean).sort()[0];
  return { people, activity: { week: activity('week'), all: activity('all') }, since };
}
const byName = (a, b) => a.name.localeCompare(b.name, 'pl');
const placed = (rows) => rows.map((row, index) => ({ place: index + 1, ...row }));

// GET /api/guild/ranking: the members of the guild of the one who asks
// (membersByFame) by their Sława and by their donations, this week ("week")
// and from the start ("all"): a row's place, its Sława with its parts, or its
// gold and the pieces of each resource; the line of the donations before the
// game wrote them by member; the day "Od początku" counts from; and the words.
export async function getGuildRanking(context) {
  const { player, guild, db } = await requireMember(context);
  const weeks = await fameWeeks(db, context.now);
  const [{ people, activity, since }, [donations, seat]] = await Promise.all([
    membersByFame(db, guild.id, weeks),
    db.batch([
      db.prepare('SELECT character_id, week, building_id, gold, resource FROM guild_seat_donations WHERE guild_id = ?').bind(guild.id),
      db.prepare('SELECT building_id, gold, resource FROM guild_seat WHERE guild_id = ?').bind(guild.id),
    ]),
  ]);
  const marked = (rows) => rows.map((row) => ({ ...row, own: row.id === player.row.id }));
  const resources = seatResources();
  const pieces = (row) => resources.reduce((sum, id) => sum + row.sum[id], 0);
  const donated = (period) =>
    placed(
      marked(people)
        .map((one) => ({ ...one, sum: donationsSum(donations.results.filter((row) => row.character_id === one.id && (period === 'all' || row.week === weeks.current.key))) }))
        .sort((a, b) => b.sum.gold - a.sum.gold || pieces(b) - pieces(a) || byName(a, b))
        .map(({ sum, ...one }) => ({ ...one, gold: sum.gold, resources: resources.map((id) => ({ id, name: content().resourcesById[id].name, count: sum[id] })) })),
    );
  const texts = rankingTexts();
  const recorded = donationsSum(donations.results);
  const total = donationsSum(seat.results);
  const earlier = amountsText(
    Math.max(0, total.gold - recorded.gold),
    resources.map((id) => ({ id, count: Math.max(0, total[id] - recorded[id]) })),
  );
  return json({
    activity: { week: marked(activity.week), all: marked(activity.all) },
    donations: { week: donated('week'), all: donated('all') },
    earlier: earlier && filled(texts.earlier, { amounts: earlier }),
    since,
    texts,
  });
}
