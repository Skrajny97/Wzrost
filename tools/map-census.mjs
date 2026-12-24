// The Mapa za Bramą played out by the live game's guilds, in sums (the
// numbers of 0.8.69; tools/guild-map-sim.mjs plays the same weeks with made
// up guilds): each guild with its real members as they are now, their gear,
// companions and the days they were in the game on, a few weeks each. How
// many trips are won, when the way to the Serce opens and what part of the
// great chest the guild gets.
// Only reading, with the deploy's Cloudflare token: the database it hands to
// the server's code takes nothing but SELECT.
// The repository and its logs are public, so it prints no name, no id and
// nothing of one guild or one player: means and shares over at least
// MIN_GUILDS guilds. An error is told by its place in the code alone.
// Run by .github/workflows/map-census.yml; `--file <sqlite>` on a local
// database (a test of the tool itself).
//
//   node tools/map-census.mjs [--weeks 3]

import { readFileSync } from 'node:fs';

import * as engine from '../src/engine/index.js';
import { fightersOf } from '../src/server/conquest.js';
import { content as contentNow } from '../src/server/content.js';
import { readFeatures } from '../src/server/features.js';
import { weekOf } from './guild-map-sim.mjs';

const HOUR = 3600000;
const DAY = 24 * HOUR;
const MIN_GUILDS = 3;
const option = (name, fallback) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : fallback);

function stop(error) {
  const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
  console.log(`stopped: ${error?.name ?? 'error'} at ${places.slice(0, 5).join(', ') || 'an unknown place'}`);
  process.exit(1);
}
process.on('uncaughtException', stop);
process.on('unhandledRejection', stop);

// The game's own switches, with the Leże and the Mapa on.
const settings = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
const vars = Object.fromEntries([...settings.slice(0, settings.indexOf('"env"')).matchAll(/^\s*"([A-Z_]+)": "([^"]*)"/gm)].map(([, key, value]) => [key, value]));
readFeatures({ ...vars, GUILD_DEN: 'on', GUILD_MAP: 'on' });
const content = contentNow();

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
// What the server's code reads with, over it.
const db = { prepare: (sql) => ({ bind: (...params) => ({ all: async () => ({ results: await select(sql, params) }), first: async () => (await select(sql, params))[0] ?? null }) }) };

const now = Number(option('now', Date.now()));
const today = Math.floor((now + HOUR) / DAY);
const members = await select("SELECT m.guild_id AS guild, c.* FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE c.role IN ('player', 'aside') AND c.seen_at > ?", [now - 8 * DAY]);
// The days of the last week each was in the game on, by the traces it left.
const days = new Map(members.map((one) => [one.id, new Set()]));
for (const [table, column, id] of [
  ['guild_expedition_hits', 'created_at', 'character_id'],
  ['guild_beast_hits', 'created_at', 'character_id'],
  ['arena_fights', 'created_at', 'attacker_id'],
  ['guild_trials', 'done_at', 'character_id'],
  ['conquest_attacks', 'at', 'character_id'],
  ['chat_messages', 'created_at', 'character_id'],
  ['items', 'created_at', 'character_id'],
  ['reports', 'created_at', 'character_id'],
]) {
  const rows = await select(`SELECT e.${id} AS id, CAST((e.${column} + 3600000) / 86400000 AS INTEGER) AS day FROM ${table} e JOIN guild_members m ON m.character_id = e.${id} WHERE e.${column} >= ? AND (e.${column} + 3600000) % 86400000 <> 0 GROUP BY e.${id}, 2`, [now - 9 * DAY]).catch(() => []);
  for (const { id: character, day } of rows) if (day >= today - 7 && day < today) days.get(character)?.add(day);
}

const guilds = new Map();
for (const one of members) guilds.set(one.guild, [...(guilds.get(one.guild) ?? []), one]);
const weeks = Number(option('weeks', 3));
const parse = (text, fallback) => {
  try {
    return JSON.parse(String(text ?? '')) ?? fallback;
  } catch {
    return fallback;
  }
};
const mean = (values) => (values.length === 0 ? NaN : values.reduce((sum, one) => sum + one, 0) / values.length);
const found = [];
for (const [guild, rows] of guilds) {
  const active = rows.filter((row) => row.seen_at > now - 3 * DAY);
  if (active.length < 2) continue;
  const fighters = await fightersOf(db, rows);
  const people = rows.map((row, index) => ({
    id: index + 1,
    name: `P${index + 1}`,
    classLevel: row.class_level,
    // At least one day of the week for who was here in it.
    days: Math.max(1, days.get(row.id).size) / 7,
    character: fighters.get(row.id).character,
    equipped: fighters.get(row.id).equipped,
    companions: engine.teamCompanions(parse(row.settlement, {}).companions ?? [], content),
  }));
  const played = [];
  for (let week = 0; week < weeks; week++) played.push(weekOf({ members: people, key: `census:${found.length}:${guild}`, seed: `census:${guild}:${week}` }, content));
  found.push({ active: active.length, played });
}

const pct = (value) => (Number.isFinite(value) ? `${Math.round(100 * value)}%` : '-');
console.log(`== Mapa za Bramą na prawdziwych gildiach (stan na ${new Date(now + HOUR).toISOString().slice(0, 10)}, po ${weeks} tygodnie na gildię)`);
console.log(`  gildii z co najmniej 2 grającymi: ${found.length < MIN_GUILDS ? '<3' : found.length}`);
for (const [name, least, most] of [['wszystkie', 2, 99], ['2–9 grających', 2, 9], ['10 i więcej', 10, 99]]) {
  const some = found.filter((one) => one.active >= least && one.active <= most);
  if (some.length < MIN_GUILDS) {
    console.log(`  ${name}: mniej niż 3 gildie`);
    continue;
  }
  // Each guild counts once, however many its trips.
  const of = (value) => mean(some.map((one) => mean(one.played.map(value).filter(Number.isFinite))).filter(Number.isFinite));
  const trips = (test, value) => of((week) => mean(week.trips.filter(test).map(value)));
  const by = (from, to) => pct(of((week) => (week.reached !== null && week.reached >= from && week.reached < to ? 1 : 0)));
  console.log(`  ${name} (gildii ${some.length}): zakresów ${of((week) => week.bands).toFixed(1)}, miejsc ${of((week) => week.places).toFixed(1)} po ${of((week) => week.work).toFixed(1)} wypraw`);
  console.log(`    wygrane wyprawy ${pct(trips((trip) => !trip.door, (trip) => (trip.won ? 1 : 0)))}, przy drzwiach Serca ${pct(trips((trip) => trip.door, (trip) => (trip.won ? 1 : 0)))}; w drużynie ${trips(() => true, (trip) => trip.seated).toFixed(1)} osób, ${trips(() => true, (trip) => trip.echoes).toFixed(1)} ech, ${trips(() => true, (trip) => trip.companions).toFixed(1)} towarzyszy`);
  console.log(`    droga do Serca otwarta do czwartku ${by(0, 4)}, w piątek ${by(4, 5)}, w sobotę ${by(5, 6)}, w niedzielę ${by(6, 9)}; część wielkiej skrzyni ${pct(of((week) => week.doors))}`);
  console.log(`    zadania gildii zrobione ${pct(of((week) => week.done))}, drugie skrzynie wzięte ${pct(of((week) => week.second))}, z tego do czwartku ${pct(of((week) => week.byFriday))}`);
}
