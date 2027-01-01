// How many explorations each character with an open Szczelina could invade
// now, by today's rules of the Najazdy and by wider ones: whose list is
// empty, and what keeps the others off it (the levels, the strength, the
// guild). With the game's own code for the strength and the penalty; takes
// nothing but SELECT.
// The repository and its logs are public, so it prints no name, no id and
// nothing of one player: counts from LEAST on, shares over at least LEAST.
// Run by .github/workflows/rift-census.yml; `--file <sqlite>` on a local
// database (a test of the tool itself).
//
//   node tools/rift-census.mjs

import { readFileSync } from 'node:fs';

import * as invasions from '../src/engine/invasions.js';
import { fightersOf } from '../src/server/conquest.js';
import { content as contentNow } from '../src/server/content.js';
import { readFeatures } from '../src/server/features.js';

const HOUR = 3600000;
const LEAST = 5;
const option = (name, fallback) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : fallback);

function stop(error) {
  const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
  console.log(`stopped: ${error?.name ?? 'error'} at ${places.slice(0, 5).join(', ') || 'an unknown place'}`);
  process.exit(1);
}
process.on('uncaughtException', stop);
process.on('unhandledRejection', stop);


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
      await new Promise((done) => setTimeout(done, response.status === 429 && attempt < 8 ? 15000 : 400));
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

const settings = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
const vars = Object.fromEntries([...settings.slice(0, settings.indexOf('"env"')).matchAll(/^\s*"([A-Z_]+)": "([^"]*)"/gm)].map(([, key, value]) => [key, value]));
readFeatures({ ...vars, INVASIONS: 'on' });
const content = contentNow();
const db = { prepare: (sql) => ({ bind: (...params) => ({ all: async () => ({ results: await select(sql, params) }), first: async () => (await select(sql, params))[0] ?? null }) }) };

const now = Number(option('now', Date.now()));
const viewers = await select("SELECT c.*, (SELECT g.guild_id FROM guild_members g WHERE g.character_id = c.id) AS guild FROM rifts r JOIN characters c ON c.id = r.character_id WHERE r.open = 1 AND c.role IN ('player', 'aside')");
const trips = await select(
  `SELECT t.character_id AS id, t.level, t.power, c.user_id AS account, (SELECT g.guild_id FROM guild_members g WHERE g.character_id = c.id) AS guild, (SELECT COUNT(*) FROM invasions x WHERE x.target_id = t.character_id AND x.seed = t.seed) AS taken
   FROM rift_trips t JOIN activities a ON a.character_id = t.character_id AND a.seed = t.seed AND a.kind = 'hunt' JOIN rifts r ON r.character_id = t.character_id AND r.open = 1 JOIN characters c ON c.id = t.character_id
   WHERE a.ends_at >= ? AND a.minutes >= ?`,
  [now + 60000, content.invasions.target.minutes],
);
const fighters = await fightersOf(db, viewers);
const people = viewers.map((row) => ({ id: row.id, account: row.user_id, guild: row.guild, level: row.level, seen: row.seen_at, power: invasions.invasionPower({ character: fighters.get(row.id).character, equipped: fighters.get(row.id).equipped }, content) }));
const share = (part, whole) => (whole >= LEAST ? `${Math.round((100 * part) / whole)}%` : '-');
const few = (n) => (n > 0 && n < LEAST ? `<${LEAST}` : String(n));
const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const others = (one) => trips.filter((trip) => trip.account !== one.account && (one.guild === null || trip.guild !== one.guild));
const ratioOf = (one, trip) => invasions.invasionRatio(one, trip, content);

console.log(`== Kogo można najechać (${new Date(now + HOUR).toISOString().slice(0, 16).replace('T', ' ')})`);
console.log(`  Szczelina otwarta u ${few(people.length)}, w grze przez ostatnią godzinę ${few(people.filter((one) => one.seen > now - HOUR).length)}; wypraw w drodze przy otwartej Szczelinie ${few(trips.length)}, z nich już najechanych ${few(trips.filter((trip) => trip.taken).length)}`);
const levels = [['wszyscy', 1, 9999], ['poziomy 25–99', 25, 99], ['100–199', 100, 199], ['200–299', 200, 299], ['od 300', 300, 9999]];
for (const [name, from, to] of levels) console.log(`  ${name}: patrzących ${few(people.filter((one) => one.level >= from && one.level <= to).length)}, wypraw ${few(trips.filter((trip) => trip.level >= from && trip.level <= to).length)}`);
// Why an exploration of somebody with an open Szczelina is not on any list.
const out = await select(
  `SELECT a.minutes, a.started_at, a.ends_at, r.changed_at, r.chosen_at, json_extract(a.options, '$.quick') AS quick, json_extract(a.options, '$.quarry') AS quarry, EXISTS (SELECT 1 FROM rift_trips t WHERE t.character_id = a.character_id AND t.seed = a.seed) AS listed
   FROM activities a JOIN rifts r ON r.character_id = a.character_id AND r.open = 1 WHERE a.kind = 'hunt' AND a.ends_at >= ?`,
  [now + 60000],
);
const why = (row) => (row.listed ? 'na liście' : row.quick || row.quarry ? 'szybka albo z listu gończego' : row.minutes < content.invasions.target.minutes ? 'krótsza niż godzina' : row.started_at < (row.changed_at ?? row.chosen_at) ? 'zaczęta przed otwarciem Szczeliny' : 'inne');
const kinds = new Map(); for (const row of out) kinds.set(why(row), (kinds.get(why(row)) ?? 0) + 1);
console.log(`  wyprawy postaci z otwartą Szczeliną teraz: ${[...kinds].sort((x, y) => y[1] - x[1]).map(([name, n]) => `${name} ${few(n)}`).join(', ') || 'żadna'}`);
// (An echo's row is made as its fight is settled: nobody's invasion.)
const made = await select("SELECT day, COUNT(*) AS n, COUNT(DISTINCT invader_id) AS who FROM invasions WHERE revenge = 0 AND settled_at IS NOT created_at GROUP BY day ORDER BY day DESC LIMIT 2");
console.log(`  najazdów: ${made.map((row) => `${row.day}: ${few(row.n)} przez ${few(row.who)}`).join('; ') || 'żaden'}`);
// The Honor gathered so far, for its rewards (28.12.2026): how much those who have any
// have, and how many of them passed each place.
const honored = (await select("SELECT r.honor FROM rifts r JOIN characters c ON c.id = r.character_id WHERE r.honor > 0 AND c.role IN ('player', 'aside')")).map((row) => row.honor).sort((x, y) => x - y);
const honorAt = (part) => honored[Math.min(honored.length - 1, Math.floor(part * honored.length))];
console.log(`  Honor: ma go ${few(honored.length)}, ${honored.length < 8 ? '-' : `środek ${honorAt(0.5)}, co czwarty co najmniej ${honorAt(0.75)}, co dziesiąty ${honorAt(0.9)}`}; ma co najmniej ${[25, 50, 100, 150, 200, 300, 500].map((mark) => `${mark}: ${few(honored.filter((one) => one >= mark).length)}`).join(', ')}`);
const pairs = people.flatMap((one) => trips.filter((trip) => trip.account !== one.account).map((trip) => ({ one, trip })));
const today = pairs.map(({ one, trip }) => {
  if (one.guild !== null && one.guild === trip.guild) return 'ta sama gildia';
  if (trip.taken) return 'już najechana';
  if (!invasions.invasionLevels(one.level, trip.level, content)) return trip.level > one.level ? 'za wysoki poziom' : 'za niski poziom';
  return { strong: 'za silna', weak: 'za słaba' }[invasions.invasionReach(ratioOf(one, trip), content)] ?? 'można najechać';
});
console.log(`  dlaczego (${pairs.length < LEAST ? '-' : `${pairs.length} par`}): ${[...new Set(today)].sort().map((why) => `${why} ${share(today.filter((one) => one === why).length, pairs.length)}`).join(', ')}`);
for (const [levelShare, most] of [[0.3, 0.6], [0.3, 0.8], [0.5, 0.6], [0.5, 0.75], [0.5, 0.85], [0.6, 0.8], [0.6, 0.9], [0.7, 0.9], [0.99, 0.95]]) {
  const wider = { ...content, invasions: { ...content.invasions, target: { ...content.invasions.target, levelShare }, penalty: { ...content.invasions.penalty, most } } };
  const lists = people.map((one) => ({ level: one.level, count: others(one).filter((trip) => !trip.taken && invasions.invasionLevels(one.level, trip.level, wider) && invasions.invasionReach(ratioOf(one, trip), wider) === null).length }));
  const row = (some) => (some.length < LEAST ? '-' : `pusta u ${share(some.filter((one) => one.count === 0).length, some.length)}, środek ${middle(some.map((one) => one.count))}`);
  console.log(`  różnica poziomów do ${Math.round(100 * levelShare)}%, kara do ${Math.round(100 * most)}%: ${levels.map(([name, from, to]) => `${name}: ${row(lists.filter((one) => one.level >= from && one.level <= to))}`).join('; ')}`);
}
