// What the migration of the members' cards (migrations/0378_guild_card.sql, GUILD_PEOPLE)
// would write, tried on the game's base before it is let loose there: each of its SELECTs run
// by itself, without its INSERT, summed by the week. So that its first run is not on real
// rows: whether every query works on them, how long it takes, whether it gives a member of a
// guild twice in a week, and from which day each square of the card would say it counts.
// Beside them what the game itself counts of the same weeks, where it still can.
//
// Nothing is changed by it. Only reading, with the deploy's Cloudflare token. The repository
// and its logs are public: sums over the whole game alone, a count of one or two as "<3", no
// guild, no name, no id. Run by .github/workflows/evening-census.yml, `what` "card".
//
//   node tools/card-census.mjs [--file <sqlite>]

import { readFileSync } from 'node:fs';

const LEAST = 3;
const option = (name) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : null);

function stop(error) {
  const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
  console.log(`stopped: ${error?.name ?? 'error'} at ${places.slice(0, 5).join(', ') || 'an unknown place'}`);
  process.exit(1);
}
process.on('uncaughtException', stop);
process.on('unhandledRejection', stop);

const few = (n) => (n > 0 && n < LEAST ? `<${LEAST}` : String(n ?? 0));

/** @returns {Promise<(sql: string) => Promise<{ rows: any[], took: number, read: number }>>} */
async function openDatabase() {
  const file = option('file');
  if (file) {
    const { DatabaseSync } = await import('node:sqlite');
    const local = new DatabaseSync(file, { readOnly: true });
    return async (sql) => {
      const from = performance.now();
      const rows = local.prepare(sql).all();
      return { rows, took: performance.now() - from, read: 0 };
    };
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
      // The base's own words of what is wrong with a query, which has nothing of a player in it.
      if (response.status !== 429 || attempt >= 8) throw Object.assign(new Error('no answer'), { name: `D1 ${response.status} ${String(answer?.errors?.[0]?.message ?? '').slice(0, 160)}` });
    }
  };
  const base = ((await ask('/d1/database?name=wzrost'))?.result ?? []).find((one) => one.name === 'wzrost')?.uuid;
  if (!base) throw new Error('no database');
  return async (sql) => {
    const [found] = (await ask(`/d1/database/${base}/query`, { method: 'POST', body: JSON.stringify({ sql }) }))?.result ?? [];
    return { rows: found?.results ?? [], took: found?.meta?.duration ?? 0, read: found?.meta?.rows_read ?? 0 };
  };
}

const text = readFileSync(new URL('../migrations/0378_guild_card.sql', import.meta.url), 'utf8').replace(/^\s*--.*$/gm, '');
const statements = text.split(';').map((one) => one.trim()).filter(Boolean);
const base = await openDatabase();
const query = async (sql) => {
  if (!/^\s*(?:SELECT|WITH)\b/i.test(sql) || sql.includes(';') || /\b(?:INSERT|UPDATE|DELETE|REPLACE|DROP|ALTER|CREATE)\b/i.test(sql)) throw new Error('only SELECT');
  return base(sql);
};

console.log('Co migracja kart członków zapisałaby na żywej bazie (tylko odczyt):');
let slowest = 0;
for (const statement of statements) {
  const weeks = statement.match(/^INSERT INTO guild_member_weeks \(([^)]+)\)\s*(SELECT[\s\S]*?)\s*ON CONFLICT/);
  const setting = statement.match(/^INSERT INTO server_settings \([^)]+\)\s*(SELECT[\s\S]*)$/);
  if (weeks) {
    const columns = weeks[1].split(',').map((one) => one.trim());
    const counted = columns.slice(3);
    const { rows, took, read } = await query(
      `WITH x (${columns.join(', ')}) AS (${weeks[2]})
       SELECT week, COUNT(*) AS members, COUNT(*) - COUNT(DISTINCT guild_id || ':' || character_id) AS twice, ${counted.map((one) => `SUM(${one}) AS ${one}, MAX(${one}) AS most_${one}`).join(', ')}
       FROM x GROUP BY week ORDER BY week`,
    );
    slowest = Math.max(slowest, took);
    console.log(`\n${counted.join(', ')}: ${rows.length} tyg., ${Math.round(took)} ms, przeczytanych wierszy ${read}`);
    for (const row of rows) {
      console.log(`  ${row.week}: osób ${few(row.members)}, powtórzeń ${row.twice}; ${counted.map((one) => (row.members < LEAST ? `${one} –` : `${one} razem ${Number(row[one]).toLocaleString('pl-PL')}, najwięcej ${one === 'damage' ? Number(row[`most_${one}`]).toExponential(1) : row[`most_${one}`]}`)).join('; ')}`);
    }
  } else if (setting) {
    const { rows, took } = await query(`SELECT * FROM (${setting[1]})`);
    slowest = Math.max(slowest, took);
    const since = Object.values(rows[0]).find((one) => typeof one === 'string' && one.startsWith('{'));
    console.log(`\nod kiedy liczy każdy kafelek (${Math.round(took)} ms): ${since}`);
  } else {
    console.log(`\npominięte (zmiana tabeli): ${statement.split('\n')[0].slice(0, 90)}`);
  }
}

// What the game itself still counts of the last week over: the Sława of the Próby and of the
// help, and the attacks in the Leże, which the cards are to agree with.
const [last] = (await query('SELECT MAX(week) AS week FROM guild_member_fame_weeks')).rows;
if (last?.week) {
  const { rows } = await query(
    `SELECT (SELECT SUM(trials) / 10 FROM guild_member_fame WHERE week = '${last.week}') AS trials,
       (SELECT COUNT(*) FROM guild_trials WHERE week = '${last.week}' AND state = 'done') AS done,
       (SELECT COUNT(*) FROM guild_helps WHERE week = '${last.week}') AS helps`,
  );
  console.log(`\nostatni zapisany tydzień ${last.week}: Próby ze Sławy ${few(rows[0].trials)}, Próby ukończone ${few(rows[0].done)}, pomocy w tabeli ${few(rows[0].helps)}`);
}
console.log(`\nnajdłuższe zapytanie: ${Math.round(slowest)} ms`);

// And what stands there now, once the migration has run (from 0.8.120): the weeks as they are
// written, and the ranks the leaders have made, in counts.
const there = new Set((await query("SELECT name FROM sqlite_master WHERE type = 'table'")).rows.map(({ name }) => name));
if (there.has('guild_member_weeks')) {
  const columns = ['den', 'trials', 'conquest', 'gate', 'siege', 'help', 'keeper', 'chest_put', 'chest_took'];
  const { rows } = await query(`SELECT week, COUNT(*) AS members, ${columns.map((one) => `SUM(${one}) AS ${one}`).join(', ')} FROM guild_member_weeks GROUP BY week ORDER BY week`);
  console.log('\nzapisane na kartach:');
  for (const row of rows) console.log(`  ${row.week}: osób ${few(row.members)}; ${row.members < LEAST ? '–' : columns.map((one) => `${one} ${row[one]}`).join(', ')}`);
  const [since] = (await query("SELECT value FROM server_settings WHERE key = 'guild_card_since'")).rows;
  console.log(`  od kiedy: ${since?.value ?? 'brak'}`);
  const [ranks] = (await query('SELECT COUNT(*) AS own, COUNT(DISTINCT guild_id) AS guilds, (SELECT COUNT(*) FROM guild_members WHERE rank_id IS NOT NULL) AS people FROM guild_ranks WHERE standing IS NULL')).rows;
  console.log(`  własne rangi: ${few(ranks.own)} w ${few(ranks.guilds)} gildiach, nadane ${few(ranks.people)} osobom`);
}
