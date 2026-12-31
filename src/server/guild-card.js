// The card of a guild's member (GUILD_PEOPLE; src/client/guild-people.js; data/guilds.json
// `people.card`; DECISIONS.md, „Gildia: członkowie, karta członka i własne rangi”, 4009): who
// it is, its Sława and its place in the guild, how much it did in each part of the guild this
// week and from the start, and the last things it did. Every member of the guild may see it
// (4011-A), nobody else.
//
// All of it is of the guild it is in now: whoever came from another one starts from nothing,
// and whoever left and came back finds what it had done here. The Sława and the place are
// those of the Ranking członków (guild-members.js), the donations those it lists by member,
// and the rest is counted by guild-deeds.js: this week from the sources, and from the start
// as the weeks written with this one.

import { GATE_STAGE, classNameOf, conquestTerritoryName, countedForm, hallRing, questPeriod, siegeClock, siegeTurnMs, trialDay, trialKind, trialShort, trialsOpen } from '../engine/index.js';
import { content, contentIn } from './content.js';
import { nameColorOf } from './cosmetics.js';
import { cardPartOn, guildPeopleOn } from './features.js';
import { goodsOf, movedView } from './guild-chest.js';
import { AS_DONE, COUNTED, memberDeeds } from './guild-deeds.js';
import { lookOf } from './guild-map.js';
import { donationsSum, fameWeeks, membersByFame } from './guild-members.js';
import { tripName } from './guild-teams.js';
import { requireMember } from './guild-trials.js';
import { ApiError, json } from './http.js';
import { numberText, shortText } from './i18n.js';

const words = () => content().guilds.people.card;
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
const counted = (count, forms) => `${numberText(count)} ${countedForm(count, forms)}`;
const HOUR = 3600000;
const DAY = 24 * HOUR;
// The last things of each kind, at most.
const MOST = 8;

// GET /api/guild/member?id=…: { member, count, week, all, lines }: `member` who it is, `count`
// how many the guild has; `week` and `all`: its Sława, its place, and by the card's square
// what it did there (squareView); `lines`: the last things it did, the newest first.
export async function getGuildMember(context) {
  if (!guildPeopleOn()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  const { player, guild, db } = await requireMember(context);
  const { now } = context;
  const id = Number(new URL(context.request.url).searchParams.get('id'));
  const row = Number.isSafeInteger(id) ? await memberRow(db, guild.id, id) : null;
  if (!row) throw new ApiError(404, 'no_member', words().texts.noMember);

  // The week before is written first, where it may be (guild-members.js).
  const weeks = await fameWeeks(db, now);
  const live = [weeks.current, ...(weeks.waiting ? [weeks.previous] : [])].flatMap((week) => memberDeeds(week, { guildId: guild.id, characterId: id }).map((one) => ({ ...one, week })));
  const last = lately(db, guild.id, row);
  const [{ activity }, [kept, gifts, sieges, since, ...rest]] = await Promise.all([
    membersByFame(db, guild.id, weeks),
    db.batch([
      db.prepare('SELECT * FROM guild_member_weeks WHERE guild_id = ? AND character_id = ? ORDER BY week').bind(guild.id, id),
      db.prepare('SELECT week, building_id, gold, resource FROM guild_seat_donations WHERE guild_id = ? AND character_id = ? ORDER BY week').bind(guild.id, id),
      siegesAsked(db, guild.id, row, weeks.current.key),
      db.prepare("SELECT value FROM server_settings WHERE key = 'guild_card_since'"),
      ...live.map(({ sql, binds }) => db.prepare(sql).bind(...binds)),
      ...last.map(({ asked }) => asked),
    ]),
  ]);

  const empty = () => Object.fromEntries([...COUNTED, ...AS_DONE].map((column) => [column, 0]));
  const did = { week: empty(), all: empty() };
  for (const written of kept.results) {
    // A week that waits to be written is counted from its sources, whatever stands here.
    if (!(weeks.waiting && written.week === weeks.previous.key)) for (const column of COUNTED) did.all[column] += written[column];
    for (const column of AS_DONE) did.all[column] += written[column];
    if (written.week === weeks.current.key) for (const column of AS_DONE) did.week[column] += written[column];
  }
  live.forEach(({ columns, week }, index) => {
    for (const found of rest[index].results) {
      for (const column of columns) {
        did.all[column] += found[column] ?? 0;
        if (week === weeks.current) did.week[column] += found[column] ?? 0;
      }
    }
  });

  const most = mostOf(row, sieges.results, weeks.current, now);
  const starts = startsOf(row, { kept: kept.results, gifts: gifts.results, since: JSON.parse(since.results[0]?.value ?? '{}') });
  const period = (name, given) => {
    const { fame, place } = activity[name].find((one) => one.id === id) ?? { fame: 0, place: activity[name].length };
    const squares = words().tiles.filter((tile) => cardPartOn(tile.id)).map((tile) => [tile.id, squareView(tile, did[name], donationsSum(given), name === 'week' ? most[tile.id] : undefined)]);
    if (name === 'all') for (const [tile, square] of squares) square.since = starts(tile);
    return { fame, place, squares: Object.fromEntries(squares) };
  };
  return json({
    member: memberView(row, player.row.id, now),
    count: activity.week.length,
    week: period('week', gifts.results.filter((one) => one.week === weeks.current.key)),
    all: period('all', gifts.results),
    lines: last.flatMap(({ kind, view }, index) => rest[live.length + index].results.map((found) => ({ kind, at: found.at, ...view(found) }))).sort((a, b) => b.at - a.at),
  });
}

const memberRow = (db, guildId, id) =>
  db
    .prepare(
      `SELECT c.id, c.name, c.class_id, c.level, c.appearance, c.skin, c.evolution, c.cosmetics, c.role AS played, c.created_at, m.joined_at, u.seen_at
       FROM guild_members m JOIN characters c ON c.id = m.character_id JOIN users u ON u.id = c.user_id WHERE m.guild_id = ? AND m.character_id = ?`,
    )
    .bind(guildId, id)
    .first();

// Who it is, as the guild's list of members has it (guilds.js), with the name of its class
// or its form.
function memberView(row, askerId, now) {
  const look = lookOf(row);
  return {
    id: row.id,
    name: row.name,
    nameColor: nameColorOf(row.cosmetics),
    ...look,
    className: classNameOf(look, content()),
    level: row.level,
    joinedAt: row.joined_at,
    online: row.played === 'player' && (row.seen_at ?? 0) >= now - content().community.trade.onlineSeconds * 1000,
    lastSeen: row.seen_at ?? null,
    own: row.id === askerId,
  };
}

// --- The numbers -------------------------------------------------------------

// The Oblężenia of the guild's week, with the turns resolved that took orders (all but
// those at the Sala Narad, which the champions decide) and ended after the member joined.
const siegesAsked = (db, guildId, row, week) =>
  db
    .prepare(
      `SELECT s.starts_at, s.turns, s.turn, s.ring, s.ended_at,
         (SELECT COUNT(*) FROM guild_siege_turns t WHERE t.siege_id = s.id AND t.ring < ?1 AND s.starts_at + t.turn * ?2 > ?3) AS open
       FROM guild_sieges s WHERE s.week = ?4 AND (s.attacker_id = ?5 OR s.defender_id = ?5)`,
    )
    .bind(hallRing(content()), siegeTurnMs(content()), row.joined_at, week, guildId);

// How many times the member could have done each this week by now: so many attacks a day in
// the Leże and in the Podbój and a trip a day through the Brama, on the days it has been in
// the guild, today with them; as many Próby as have opened, up to those that count; and an
// order in each turn of the Oblężenia that took them.
function mostOf(row, sieges, week, now) {
  const { gate, conquest, trials } = content().guilds;
  const today = trialDay(now, content());
  const days = today - (row.joined_at >= week.startsAt ? trialDay(row.joined_at, content()) : 0) + 1;
  const orders = sieges.reduce((sum, siege) => {
    if (siege.ended_at !== null || siege.ring >= hallRing(content())) return sum + siege.open;
    const { number } = siegeClock({ startsAt: siege.starts_at, turns: siege.turns }, now, content());
    return sum + siege.open + Math.max(0, Math.min(number, siege.turns) - siege.turn);
  }, 0);
  return { den: gate.attacksPerDay * days, trials: Math.min(trials.cap, trialsOpen(today, content())), conquest: conquest.attacksPerDay * days, gate: days, siege: orders };
}

// A square of the card for a period: `count` with what it comes to in words (`said`), out of
// `most` this week where there is such a number; the donations as a list of goods; and the
// chest's two numbers. Whoever left and came back within the week may have done more than
// the days since would let it.
function squareView(tile, did, gifts, most) {
  if (tile.id === 'gifts') {
    const goods = Object.entries(gifts).filter(([, count]) => count > 0);
    return { goods: goods.map(([id, count]) => ({ id, name: id === 'gold' ? content().guilds.members.columns.gold : content().resourcesById[id].name, count })) };
  }
  if (tile.id === 'chest') {
    const [put, took] = [did.chest_put, did.chest_took];
    return { put, took, said: filled(tile.said, { put: numberText(put), took: numberText(took) }) };
  }
  const count = did[tile.id];
  const whole = Math.max(most ?? 0, count);
  const said = whole > 0 && most !== undefined ? filled(words().texts.of, { count: numberText(count), most: numberText(whole), noun: countedForm(whole, tile.of) }) : counted(count, tile.forms);
  return {
    count,
    ...(whole > 0 && most !== undefined && { most: whole }),
    said: tile.damage && did.damage > 0 ? `${said}, ${filled(tile.damage, { damage: shortText(did.damage) })}` : said,
  };
}

// Since which day each number of „Od początku” is counted (a day's key): since the game keeps
// it (`since`, written by the migration 0378 from the first rows there were), or since the
// member came, if later, unless it had been in the guild before.
function startsOf(row, { kept, gifts, since }) {
  const joined = questPeriod('daily', row.joined_at, content()).key;
  const week = questPeriod('weekly', row.joined_at, content()).key;
  const before = [...kept, ...gifts].some((one) => one.week < week);
  return (id) => {
    const start = since[id] ?? kept.find((one) => one[id] > 0)?.week ?? joined;
    return before || start > joined ? start : joined;
  };
}

// --- The last things it did --------------------------------------------------

// What is asked for them, by the square each belongs to (`rank` and `joined` to none), and
// how a row reads: attacks and helps of one hour, and a day's orders, are one line. From
// this guild alone, and nothing of a character of before with its id.
function lately(db, guildId, row) {
  const own = [row.id, guildId, row.created_at];
  const tile = Object.fromEntries(words().tiles.map((one) => [one.id, one]));
  const { texts } = words();
  const say = (kind, what) => ({ text: filled(tile[kind].line, { what }) });
  const lines = [
    {
      kind: 'chest',
      asked: db.prepare("SELECT kind AS move, data, created_at AS at FROM guild_chest_log WHERE guild_id = ? AND name = ? AND kind IN ('put', 'take') AND created_at >= ? ORDER BY id DESC LIMIT ?").bind(guildId, row.name, row.created_at, MOST),
      view: ({ move, data }) => {
        const moved = JSON.parse(data);
        const good = goodsOf(moved);
        const { name, color, base } = movedView(moved);
        return { text: tile.chest[move], name, ...(good ? { good: { kind: good.kind, key: good.key } } : { color, base }) };
      },
    },
    {
      kind: 'den',
      asked: db
        .prepare(
          `SELECT COUNT(*) AS count, MAX(h.created_at) AS at FROM guild_expedition_hits h JOIN guild_expedition_guardians s ON s.id = h.guardian_id AND s.stage > ${GATE_STAGE}
             JOIN guild_expeditions e ON e.id = s.expedition_id AND h.created_at >= e.den_at
           WHERE h.character_id = ? AND e.guild_id = ? AND h.created_at >= ? GROUP BY h.created_at / ${HOUR} ORDER BY at DESC LIMIT ?`,
        )
        .bind(...own, MOST),
      view: ({ count }) => say('den', counted(count, tile.den.forms)),
    },
    {
      kind: 'conquest',
      asked: db
        .prepare(
          `SELECT COUNT(*) AS count, MAX(a.at) AS at, t.kind AS land, t.copy FROM conquest_attacks a LEFT JOIN conquest_territories t ON t.id = a.territory_id
           WHERE a.character_id = ? AND a.guild_id = ? AND a.at >= ? GROUP BY a.territory_id, a.at / ${HOUR} ORDER BY at DESC LIMIT ?`,
        )
        .bind(...own, MOST),
      // A copy of a territory that is on the map no more has no name.
      view: ({ count, land, copy }) => say('conquest', [land && conquestTerritoryName(land, copy, content()), (count > 1 || !land) && counted(count, tile.conquest.forms)].filter(Boolean).join(', ')),
    },
    {
      kind: 'trials',
      asked: db.prepare("SELECT kind AS trial, count, COALESCE(done_at, taken_at) AS at FROM guild_trials WHERE character_id = ? AND guild_id = ? AND state = 'done' AND COALESCE(done_at, taken_at) >= ? ORDER BY at DESC LIMIT ?").bind(...own, MOST),
      view: ({ trial, count }) => say('trials', trialText(trial, count, tile.trials.kinds)),
    },
    {
      kind: 'gate',
      asked: db
        .prepare(
          `SELECT f.place, f.left_at AS at, m.map, m.road FROM guild_five_members s JOIN guild_fives f ON f.id = s.five_id AND f.state <> 'waiting' JOIN guild_maps m ON m.id = f.map_id
           WHERE s.character_id = ? AND m.guild_id = ? AND s.sat_at >= ? ORDER BY at DESC LIMIT ?`,
        )
        .bind(...own, MOST),
      // A place that is not on its map any more has no name.
      view: ({ place, map, road }) => {
        const name = tripName({ map: JSON.parse(map), road: JSON.parse(road ?? 'null') }, place);
        return name ? say('gate', name) : { text: tile.gate.name };
      },
    },
    {
      kind: 'siege',
      asked: db
        .prepare(
          `SELECT COUNT(*) AS count, MAX(o.at) AS at FROM guild_sieges s JOIN guild_siege_orders o ON o.siege_id = s.id
           WHERE o.character_id = ?1 AND o.guild_id = ?2 AND (s.attacker_id = ?2 OR s.defender_id = ?2) AND o.at >= ?3
           GROUP BY s.starts_at, (o.at - s.starts_at) / ${DAY} ORDER BY at DESC LIMIT ?4`,
        )
        .bind(...own, MOST),
      view: ({ count }) => say('siege', counted(count, tile.siege.forms)),
    },
    // Its row knows only the last one.
    {
      kind: 'keeper',
      asked: db.prepare('SELECT helped_at AS at FROM guild_keeper_cares WHERE character_id = ? AND guild_id = ? AND helped_at >= ?').bind(...own),
      view: () => say('keeper'),
    },
    {
      kind: 'help',
      asked: db
        .prepare(`SELECT COUNT(*) AS count, MAX(created_at) AS at FROM guild_helps INDEXED BY guild_helps_helper WHERE helper_id = ? AND guild_id = ? AND created_at >= ? GROUP BY created_at / ${HOUR} ORDER BY at DESC LIMIT ?`)
        .bind(...own, MOST),
      view: ({ count }) => say('help', counted(count, tile.help.times)),
    },
    {
      kind: 'rank',
      asked: db.prepare('SELECT name, created_at AS at FROM guild_rank_log WHERE character_id = ? AND guild_id = ? AND created_at >= ? ORDER BY id DESC LIMIT ?').bind(...own, MOST),
      view: ({ name }) => ({ text: filled(texts.rankGiven, { name: rankName(name) }) }),
    },
    {
      kind: 'joined',
      asked: db.prepare('SELECT joined_at AS at FROM guild_members WHERE character_id = ? AND guild_id = ?').bind(row.id, guildId),
      view: () => ({ text: texts.joinedLine[row.appearance] ?? texts.joinedLine.male }),
    },
  ];
  return lines.filter(({ kind }) => cardPartOn(kind));
}

// A rank as guild_rank_log keeps it: the guild's own by the name it had, one that every guild
// has by its Polish name, whoever gave it, read in the reader's language.
function rankName(kept) {
  const [standing] = Object.entries(contentIn('pl').guilds.ranks.names).find(([, name]) => name === kept) ?? [];
  return standing ? content().guilds.ranks.names[standing] : kept;
}

// What a Próba done was, without its verb: „12 walk na Arenie”. One of a single piece keeps
// it („Zrób 1 sztukę biżuterii”), as its noun has only the form after a verb.
function trialText(id, count, kinds) {
  const kind = trialKind(id, content());
  if (!kind) return counted(count, words().tiles.find((tile) => tile.id === 'trials').forms);
  return count === 1 ? trialShort(id, count, content()) : filled(kinds[id] ?? '{what}', { what: counted(count, kind.counted) });
}
