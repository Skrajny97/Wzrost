// Whether anything of the first, never released Bractwa module is left in the
// characters' Osada (DECISIONS.md, "W dniu, w którym autor powie włącz",
// point 2), before the module is switched on in the game: masters and
// meetings of old, and rewards above the fourth standing. Takes nothing but
// SELECT and says only "none" or "some", never how many (the repository and
// its logs are public). Run by .github/workflows/brotherhood-traces.yml;
// `--file <sqlite>` on a local database.
//
//   node tools/brotherhood-traces.mjs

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

const [found] = await select(`SELECT COUNT(json_extract(settlement, '$.masters')) AS masters,
  COUNT(json_extract(settlement, '$.meetings')) AS meetings,
  COALESCE(SUM((SELECT MAX(value) FROM json_each(settlement, '$.rewarded')) > 4), 0) AS rewarded FROM characters`);
for (const [name, count] of Object.entries(found)) console.log(`${name}: ${count > 0 ? 'some' : 'none'}`);

// How many characters hold which standing with the Bractwa of the game today,
// for the author's choice between moving the standings to the glade and
// starting anew with a reward (25.12.2026): those of players seen in the last
// 14 days, by the highest standing of the four and with each Bractwo. Counts
// from three on.
const LEAST = 3;
const few = (n) => (n > 0 && n < LEAST ? `<${LEAST}` : String(n ?? 0));
const BRACTWA = { hunters: 'Łowcy', herbalists: 'Zielarze', smiths: 'Kowale', merchants: 'Kupcy' };
const STANDINGS = [['Obcy', 0], ['Znajomy', 50], ['Stały klient', 250], ['Zaufany', 700], ['Przyjaciel', 1400]];
const points = (id) => `COALESCE(json_extract(settlement, '$.reputation.${id}'), 0)`;
const seen = "role IN ('player', 'aside') AND seen_at > ?";
const since = Date.now() - 14 * 86400000;
const within = (value) => STANDINGS.map(([, from], index) => `COALESCE(SUM(${value} >= ${from}${index + 1 < STANDINGS.length ? ` AND ${value} < ${STANDINGS[index + 1][1]}` : ''}), 0) AS s${index}`).join(', ');
const told = (row) => STANDINGS.map(([name], index) => `${name} ${few(row[`s${index}`])}`).join(', ');
const highest = `MAX(${Object.keys(BRACTWA).map(points).join(', ')})`;
const [people] = await select(`SELECT COUNT(*) AS n, ${within('top')} FROM (SELECT ${highest} AS top FROM characters WHERE ${seen})`, [since]);
console.log(`postaci w grze przez ostatnie 14 dni: ${few(people.n)}`);
console.log(`  najwyższy stopień z czterech: ${told(people)}`);
for (const [id, name] of Object.entries(BRACTWA)) {
  const [row] = await select(`SELECT ${within('mine')} FROM (SELECT ${points(id)} AS mine FROM characters WHERE ${seen})`, [since]);
  console.log(`  ${name}: ${told(row)}`);
}
const [levels] = await select(`SELECT COALESCE(SUM(level < 50), 0) AS low, COALESCE(SUM(level >= 50 AND level < 150), 0) AS middle, COALESCE(SUM(level >= 150), 0) AS high FROM (SELECT level, ${highest} AS top FROM characters WHERE ${seen}) WHERE top >= 1400`, [since]);
console.log(`  Przyjaciele według poziomu: do 49. ${few(levels.low)}, 50–149 ${few(levels.middle)}, od 150. ${few(levels.high)}`);
