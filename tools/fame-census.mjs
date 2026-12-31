// How much Sława the guilds gather in a week, for more tiers of the Skrzynia Sławy
// (a player, 30.12.2026: „Potrzeba więcej progów sławy dla gildii. Jest środa, a u nas
// jak jest 40 aktywnych osób jest ponad 3000 sławy przy maksymalnym progu 2000”). Of each
// week that ended since the chest came in (guild_fame): how many guilds reached each tier
// there is and each thousand above, the most any had, and how many members with a chest
// each tier has. How the Sława grows with the members who brought any (guild_member_fame).
// What part of it each source gives in the largest guilds and in the others. And this week
// so far, counted from its sources as the game counts it (weekStanding), beside the last
// week at the same hour, for where the guilds will stand on Sunday if from this hour on
// each member does what it did in the last week, up to its caps. Nothing is changed by it.
// Only reading, with the deploy's Cloudflare token. The repository and its logs are public:
// sums over guilds alone, a count of one or two as "<3", the most to the nearest hundred,
// no guild, no name, no id. Run by .github/workflows/evening-census.yml, `what` "fame".
//
//   node tools/fame-census.mjs [--file <sqlite>] [--since 2026-11-23] [--now <ms>]

import { GATE_STAGE, gateStages, questPeriod } from '../src/engine/index.js';
import { content as contentNow } from '../src/server/content.js';
import { readFeatures } from '../src/server/features.js';
import { weekStanding } from '../src/server/guild-fame.js';
import { varsOf } from './legal-pages.mjs';

const LEAST = 3;
const HOUR = 3600000;
const option = (name, fallback) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : fallback);
const NOW = Number(option('now', Date.now()));
// The week of the first chests (in the game from 0.6.10, 2.12.2026).
const SINCE = option('since', '2026-11-23');
// The guilds called the largest: from this much Sława a week on, three of them at least.
const LARGE = 2000;
// The least members of each band; one with too few guilds joins the next.
const BANDS = [1, 5, 10, 15, 20, 25, 30, 35, 40];
const DAYS = ['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'];
const NAMES = { trials: 'Próby', requests: 'Prośby', exchange: 'Wymiana', help: 'pomoc', beast: 'Bestia i Leże', expedition: 'Brama i Wyprawa', lands: 'Krainy', war: 'liga wojen', siege: 'Oblężenia' };

function stop(error) {
  const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
  console.log(`stopped: ${error?.name ?? 'error'} at ${places.slice(0, 5).join(', ') || 'an unknown place'}`);
  process.exit(1);
}
process.on('uncaughtException', stop);
process.on('unhandledRejection', stop);

readFeatures(varsOf());
const content = contentNow();
const { guilds } = content;
const TIERS = [...new Set([...guilds.fameChest.tiers.map((tier) => tier.fame), ...Array.from({ length: 10 }, (_, index) => (index + 1) * 1000)])].sort((a, b) => a - b);

const few = (n) => (n > 0 && n < LEAST ? `<${LEAST}` : String(n));
const sum = (list) => list.reduce((all, one) => all + one, 0);
const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;
const hundreds = (n) => Math.round(n / 100) * 100;
const percent = (part, whole) => `${Math.round((100 * part) / Math.max(1, whole))}%`;

async function openDatabase() {
  const file = option('file', null);
  if (file) {
    const { DatabaseSync } = await import('node:sqlite');
    const local = new DatabaseSync(file, { readOnly: true });
    return async (sql, params) => local.prepare(sql).all(...params);
  }
  const token = String(process.env.CLOUDFLARE_API_TOKEN ?? '').trim();
  const account = String(process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
  if (!token || !account) throw new Error('no access');
  const ask = async (address, init = {}) => {
    for (let attempt = 1; ; attempt++) {
      const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}${address}`, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
      const answer = await response.json().catch(() => null);
      await new Promise((done) => setTimeout(done, response.status === 429 && attempt < 8 ? 15000 : 300));
      if (response.status === 200) return answer;
      if (response.status !== 429 || attempt >= 8) throw new Error('no answer');
    }
  };
  const base = ((await ask('/d1/database?name=wzrost'))?.result ?? []).find((one) => one.name === 'wzrost')?.uuid;
  if (!base) throw new Error('no database');
  return async (sql, params) => (await ask(`/d1/database/${base}/query`, { method: 'POST', body: JSON.stringify({ sql, params }) }))?.result?.[0]?.results ?? [];
}

const query = await openDatabase();
const select = async (sql, params = []) => {
  if (!/^\s*SELECT\b/i.test(sql) || sql.includes(';')) throw new Error('only SELECT');
  return query(sql, params);
};
// What the server's own count reads with, over it. The live base may be older than this
// branch: a source whose table it has not got yet (the Opiekun Grodu's) gave no Sława.
const tables = new Set((await select("SELECT name FROM sqlite_master WHERE type = 'table'")).map((row) => row.name));
const there = (sql) => sql.replace(/FROM (guild_keeper_\w+)/g, (whole, table) => (tables.has(table) ? whole : "FROM (SELECT 0 AS guild_id, 0 AS fame, '' AS week WHERE 0)"));
const db = { prepare: (sql) => ({ bind: (...params) => ({ all: async () => ({ results: await select(there(sql), params) }), first: async () => (await select(there(sql), params))[0] ?? null }) }) };

// The Sława of every guild in a week, piece by piece from its sources (as weekFame,
// guild-fame.js, adds it up): the guild, the source, the points and the hour of the week
// they came in; and what each member did of the sources with a cap (`done`), above it too.
// The sources keep a week's rows only until the week after it ends.
async function piecesOf(week) {
  const { beast, expedition, trials, requests, exchange, help } = guilds.fame;
  const { den } = guilds;
  const hour = (column) => `CAST((${column} - ${week.startsAt}) / ${HOUR} AS INTEGER)`;
  const pieces = [];
  const done = [];
  const put = (source, guild, at, points) => points > 0 && pieces.push({ source, guild, at, points });
  // Each member's up to its cap, the earliest first.
  const capped = (source, rows, cap, points) => {
    const left = new Map();
    for (const row of [...rows].sort((a, b) => a.hour - b.hour)) {
      const who = `${row.guild_id}:${row.who}`;
      done.push({ source, guild: row.guild_id, who, at: row.hour, n: row.n, cap, points });
      const counted = Math.min(row.n, left.get(who) ?? cap);
      left.set(who, (left.get(who) ?? cap) - counted);
      put(source, row.guild_id, row.hour, counted * points);
    }
  };
  const weekly = (table, who, at, where) => select(`SELECT guild_id, ${who} AS who, ${hour(at)} AS hour, COUNT(*) AS n FROM ${table} WHERE week = ? ${where} GROUP BY 1, 2, 3`, [week.key]);
  const timed = (table, who, at, n, where) => select(`SELECT guild_id, ${who} AS who, ${hour(at)} AS hour, ${n} AS n FROM ${table} WHERE ${at} >= ? AND ${at} < ? ${where} GROUP BY 1, 2, 3`, [week.startsAt, week.endsAt]);
  capped('trials', await weekly('guild_trials', 'COALESCE(character_id, -id)', 'COALESCE(done_at, taken_at)', "AND state = 'done'"), guilds.trials.cap, trials.perTrial);
  capped('help', await weekly('guild_helps', 'helper_id', 'created_at', ''), help.cap, help.perHelp);
  capped('requests', await timed('guild_gifts', 'giver_id', 'created_at', 'SUM(count)', ''), requests.cap, requests.perPiece);
  capped('exchange', await timed('guild_offers', 'COALESCE(taker_id, -id)', 'closed_at', 'COUNT(*)', "AND state = 'taken'"), exchange.cap, exchange.perExchange);
  // The Bestia: each full 1% of its bar, by the hits so far.
  const taken = new Map();
  for (const row of await select(`SELECT b.guild_id, b.max_hp, ${hour('h.created_at')} AS hour, SUM(h.damage) AS damage FROM guild_beasts b JOIN guild_beast_hits h ON h.beast_id = b.id WHERE b.week = ? AND b.max_hp > 0 GROUP BY 1, 2, 3 ORDER BY 3`, [week.key])) {
    const before = taken.get(row.guild_id) ?? 0;
    const after = Math.min(row.max_hp, before + row.damage);
    taken.set(row.guild_id, after);
    put('beast', row.guild_id, row.hour, (Math.floor((after * 100) / row.max_hp) - Math.floor((before * 100) / row.max_hp)) * beast.perPercent);
  }
  for (const row of await select(`SELECT guild_id, ${hour('fallen_at')} AS hour FROM guild_beasts WHERE week = ? AND max_hp > 0 AND fallen_at IS NOT NULL`, [week.key])) put('beast', row.guild_id, row.hour, beast.fell);
  // The guardians of the Wyprawa and the bosses of the Brama, or of the Leże.
  for (const row of await select(`SELECT e.guild_id, s.stage, e.den_at IS NOT NULL AS den, ${hour('s.fallen_at')} AS hour FROM guild_expedition_guardians s JOIN guild_expeditions e ON e.id = s.expedition_id WHERE e.week = ? AND s.fallen_at IS NOT NULL`, [week.key])) {
    const nemesis = row.stage === GATE_STAGE + gateStages(content);
    const boss = row.stage > GATE_STAGE;
    const points = row.stage === guilds.expedition.guardians.length ? expedition.last : nemesis ? (row.den ? den.fame.nemesis : expedition.bossOfWeek) : boss && row.den ? den.fame.perBoss : expedition.perGuardian;
    put(boss && row.den ? 'beast' : 'expedition', row.guild_id, row.hour, points);
  }
  for (const row of await select(`SELECT m.guild_id, s.fame, ${hour('s.done_at')} AS hour FROM guild_map_places s JOIN guild_maps m ON m.id = s.map_id WHERE m.week = ? AND s.done_at IS NOT NULL`, [week.key])) put('expedition', row.guild_id, row.hour, row.fame);
  for (const row of await select('SELECT guild_id, COUNT(*) AS n FROM guild_land_banners WHERE week = ? GROUP BY guild_id', [week.key])) put('lands', row.guild_id, 0, row.n * guilds.lands.fame);
  for (const row of await select('SELECT guild_id, fame FROM guild_league_places WHERE week = ?', [week.key])) put('war', row.guild_id, 164, row.fame);
  for (const row of await select(`SELECT r.guild_id, r.fame, ${hour('s.ended_at')} AS hour FROM guild_siege_results r JOIN guild_sieges s ON s.id = r.siege_id WHERE r.week = ?`, [week.key])) put('siege', row.guild_id, row.hour, row.fame);
  return { pieces, done };
}

// Where the guilds will stand at the end of this week if from the hour `until` on each
// member does what it did in the last week, up to its caps, and the rest comes as it came.
function outlook(last, live, until) {
  const members = new Map();
  for (const one of [...live.done, ...last.done.filter((row) => row.at >= until)]) {
    const key = `${one.source}:${one.who}`;
    members.set(key, { ...one, n: (members.get(key)?.n ?? 0) + one.n });
  }
  const all = new Map();
  const add = (guild, points) => all.set(guild, (all.get(guild) ?? 0) + points);
  for (const one of members.values()) add(one.guild, Math.min(one.n, one.cap) * one.points);
  const capped = new Set(last.done.map((one) => one.source));
  for (const one of [...live.pieces, ...last.pieces.filter((piece) => piece.at >= until)]) if (!capped.has(one.source)) add(one.guild, one.points);
  return all;
}

// The Sława of each guild of `pieces` that came in before the hour `until`.
const standing = (pieces, until = Infinity) => {
  const all = new Map();
  for (const one of pieces) if (one.at < until) all.set(one.guild, (all.get(one.guild) ?? 0) + one.points);
  return all;
};

// How many guilds reached each tier, and the most any had.
const reached = (points) => `${TIERS.map((tier) => [tier, points.filter((fame) => fame >= tier).length]).filter(([, n], index, all) => index < 5 || n > 0 || all[index - 1][1] > 0).map(([tier, n]) => `od ${tier}: ${few(n)}`).join(', ')}; najwięcej około ${hundreds(Math.max(0, ...points))}`;

// How many members with any Sława the guilds of each tier have (`members` by guild): those a
// chest of that tier waits for. A tier of fewer than three guilds tells no number.
function chests(byGuild, members) {
  return TIERS.map((tier, index) => {
    const own = [...byGuild].filter(([, fame]) => fame >= tier && fame < (TIERS[index + 1] ?? Infinity));
    return own.length === 0 ? null : `${tier}: ${own.length < LEAST ? `<${LEAST} gildii` : `${sum(own.map(([id]) => members(id)))} w ${own.length}`}`;
  }).filter(Boolean).join(', ');
}

// The guilds of a week from LARGE on, or its first three.
function largest(byGuild) {
  const sorted = [...byGuild].sort((a, b) => b[1] - a[1]);
  const large = sorted.filter(([, fame]) => fame >= LARGE);
  return new Set((large.length >= LEAST ? large : sorted.slice(0, LEAST)).map(([id]) => id));
}

// What part of the Sława each source gave, and how much of it a member brought.
function parts(name, sums, members) {
  const all = sum(Object.values(sums));
  const told = Object.entries(sums).filter(([, points]) => points > 0).sort((a, b) => b[1] - a[1]);
  console.log(`   ${name}: ${told.map(([id, points]) => `${NAMES[id] ?? id} ${percent(points, all)}`).join(', ')}${members > 0 ? `; na członka ze Sławą ${Math.round(all / members)}, z tego Próby ${Math.round((sums.trials ?? 0) / members)}` : ''}`);
}

const current = questPeriod('weekly', NOW, content);
const previous = questPeriod('weekly', current.startsAt - 1, content);

// 1. The weeks that ended.
const fame = await select('SELECT week, guild_id, points FROM guild_fame WHERE week >= ? AND week < ? AND points > 0 ORDER BY week', [SINCE, current.key]);
const KEPT = ['beast', 'expedition', 'trials', 'requests', 'exchange', 'war', 'lands', 'help'];
const people = await select(`SELECT f.week, f.guild_id, COUNT(*) AS members, SUM(CASE WHEN c.level < 150 THEN 1 ELSE 0 END) AS low, SUM(CASE WHEN c.level >= 300 THEN 1 ELSE 0 END) AS high, ${KEPT.map((part) => `SUM(f.${part}) AS ${part}`).join(', ')} FROM guild_member_fame f LEFT JOIN characters c ON c.id = f.character_id WHERE f.week >= ? AND f.week < ? GROUP BY f.week, f.guild_id`, [SINCE, current.key]);
const crowd = new Map(people.map((row) => [`${row.week}:${row.guild_id}`, row]));
const weeks = [...new Set(fame.map((row) => row.week))];
console.log(`== Zakończone tygodnie od ${SINCE}: ile gildii doszło do progu`);
for (const week of weeks) {
  const own = fame.filter((row) => row.week === week);
  console.log(`-- ${week}: gildii ze Sławą ${few(own.length)}, środkowa około ${own.length >= LEAST ? hundreds(middle(own.map((row) => row.points))) : '-'}; ${reached(own.map((row) => row.points))}`);
  console.log(`   członków ze Sławą w gildiach na progu ${chests(new Map(own.map((row) => [row.guild_id, row.points])), (id) => crowd.get(`${week}:${id}`)?.members ?? 0)}`);
}

// 2. The Sława by the number of members who brought any.
console.log('== Sława a liczba członków, którzy przynieśli choć trochę');
const guildWeeks = fame.map((row) => ({ guild: row.guild_id, week: row.week, points: row.points, ...(crowd.get(`${row.week}:${row.guild_id}`) ?? { members: 0 }) })).filter((row) => row.members > 0);
const different = (rows) => new Set(rows.map((row) => row.guild)).size;
const bands = BANDS.map((from, index) => ({ from, to: (BANDS[index + 1] ?? Infinity) - 1, rows: guildWeeks.filter((row) => row.members >= from && row.members < (BANDS[index + 1] ?? Infinity)) }));
for (let at = bands.length - 1; at > 0; at -= 1) {
  if (different(bands[at].rows) >= LEAST) continue;
  bands[at - 1] = { from: bands[at - 1].from, to: bands[at].to, rows: [...bands[at - 1].rows, ...bands[at].rows] };
  bands.splice(at, 1);
}
for (const { from, to, rows } of bands) {
  const name = to === Infinity ? `od ${from} członków` : `${from}–${to} członków`;
  if (different(rows) < LEAST) console.log(`-- ${name}: gildii ${few(different(rows))}`);
  else console.log(`-- ${name}: gildii ${different(rows)}, tygodni ${rows.length}, środkowa Sława około ${hundreds(middle(rows.map((row) => row.points)))}, najwięcej około ${hundreds(Math.max(...rows.map((row) => row.points)))}, na członka ${Math.round(sum(rows.map((row) => row.points)) / sum(rows.map((row) => row.members)))}`);
}
if (guildWeeks.length >= 8) {
  const x = sum(guildWeeks.map((row) => row.members)) / guildWeeks.length;
  const y = sum(guildWeeks.map((row) => row.points)) / guildWeeks.length;
  const slope = sum(guildWeeks.map((row) => (row.members - x) * (row.points - y))) / Math.max(1, sum(guildWeeks.map((row) => (row.members - x) ** 2)));
  console.log(`   każdy kolejny członek ze Sławą to średnio +${Math.round(slope)} Sławy tygodniowo`);
}

// 3. The sources, in the largest guilds and in the others.
console.log(`== Źródła Sławy: gildie od ${LARGE} (co najmniej trzy pierwsze) i pozostałe`);
for (const week of weeks) {
  const byGuild = new Map(fame.filter((row) => row.week === week).map((row) => [row.guild_id, row.points]));
  const large = largest(byGuild);
  for (const [name, ids] of [['największe', [...large]], ['pozostałe', [...byGuild.keys()].filter((id) => !large.has(id))]]) {
    const rows = ids.map((id) => crowd.get(`${week}:${id}`)).filter(Boolean);
    if (rows.length < LEAST) continue;
    const sums = Object.fromEntries(KEPT.map((part) => [part, sum(rows.map((row) => row[part]))]));
    // What no member's part holds: the Oblężenia, and the points a share leaves over.
    sums['Oblężenia i reszta'] = Math.max(0, sum(ids.map((id) => byGuild.get(id))) - sum(Object.values(sums)));
    const members = sum(rows.map((row) => row.members));
    parts(`${week}, ${name} (${rows.length}, członków ze Sławą ${members}: poniżej 150. poziomu ${percent(sum(rows.map((row) => row.low)), members)}, od 300. ${percent(sum(rows.map((row) => row.high)), members)})`, sums, members);
  }
}

// 4. The chests of the last week opened so far, by tier.
const opened = await select('SELECT tier, COUNT(*) AS n FROM guild_fame_chests WHERE week = ? GROUP BY tier ORDER BY tier', [previous.key]);
console.log(`== Otwarte skrzynie za ${previous.key}: ${opened.map((row) => `próg ${row.tier}: ${few(row.n)}`).join(', ') || 'żadna'}`);

// 5. This week so far, beside the last one at the same hour.
const [lastWeek, thisWeek] = [await piecesOf(previous), await piecesOf(current)];
const [before, now] = [lastWeek.pieces, thisWeek.pieces];
const frozen = new Map(fame.filter((row) => row.week === previous.key).map((row) => [row.guild_id, row.points]));
const live = new Map([...(await weekStanding(db, NOW))].filter(([, one]) => one.fame > 0).map(([id, one]) => [id, one.fame]));
const same = (counted, told) => `${percent([...told].filter(([id, points]) => counted.get(id) === points).length, told.size)} gildii, a cała różnica to ${(100 * sum([...told].map(([id, points]) => Math.abs(points - (counted.get(id) ?? 0)))) / Math.max(1, sum([...told.values()]))).toFixed(1)}% Sławy`;
const until = Math.ceil((NOW - current.startsAt) / HOUR);
console.log(`== Ten tydzień (${current.key}) po ${until} z 168 godzin; policzone ze źródeł zgadza się z grą: zeszły tydzień u ${same(standing(before), frozen)}, ten u ${same(standing(now), live)}`);
console.log(`-- dotąd: gildii ze Sławą ${few(live.size)}; ${reached([...live.values()])}`);
const whole = standing(before);
const strong = [...whole].filter(([, points]) => points >= 1000).map(([id]) => id);
if (strong.length >= LEAST) {
  const share = (hours) => sum(strong.map((id) => standing(before, hours).get(id) ?? 0)) / sum(strong.map((id) => whole.get(id)));
  console.log(`-- zeszły tydzień w gildiach od 1000 (${strong.length}): do końca dnia ${DAYS.map((day, index) => `${day} ${Math.round(100 * share((index + 1) * 24))}%`).join(', ')}; o tej godzinie ${Math.round(100 * share(until))}%`);
  const ahead = outlook(lastWeek, thisWeek, until);
  console.log(`-- gdy od tej godziny każdy zrobi to, co w zeszłym tygodniu, do swoich limitów, w niedzielę: ${reached([...live.keys()].map((id) => ahead.get(id) ?? 0))}`);
}
// The hour the largest guilds had the top tier of today at, last week.
const top = guilds.fameChest.tiers.at(-1).fame;
const hoursTo = [...whole].filter(([, points]) => points >= top).map(([id]) => {
  let points = 0;
  return before.filter((one) => one.guild === id).sort((a, b) => a.at - b.at).find((one) => (points += one.points) >= top).at;
});
if (hoursTo.length >= LEAST) console.log(`-- zeszły tydzień: ${top} Sławy gildie (${hoursTo.length}) miały środkowo po ${middle(hoursTo)} godzinach (${DAYS[Math.min(6, Math.floor(middle(hoursTo) / 24))]}), a co czwarta już po ${[...hoursTo].sort((a, b) => a - b)[Math.floor(hoursTo.length / 4)]}`);
const strongest = [...largest(live)];
const other = [...live.keys()].filter((id) => !strongest.includes(id));
for (const [name, ids] of [['największe dotąd', strongest], ['pozostałe dotąd', other]]) {
  if (ids.length < LEAST) continue;
  const own = now.filter((one) => ids.includes(one.guild));
  // The members with anything of the capped sources: nearly all who brought any Sława.
  const members = new Set(thisWeek.done.filter((one) => ids.includes(one.guild)).map((one) => one.who)).size;
  parts(`${name} (${ids.length}, członków ${members})`, Object.fromEntries(Object.keys(NAMES).map((source) => [source, sum(own.filter((one) => one.source === source).map((one) => one.points))])), members);
}
