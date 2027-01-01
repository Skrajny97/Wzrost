// How fast the acorns ripen on the Dąb Bractw in the Osada (settlement.oak, on it from
// 0.8.85, 26.12.2026) for those who play, against the pace it was made for: an acorn in
// about 0.9, 1.9 and 5.6 days (tools/brotherhood-oak-worth.mjs). By levels: the acorns'
// drops a day since that version, and the privileges taken.
// The repository and its logs are public: groups of at least 8 characters only, no
// name, no id. Run by .github/workflows/evening-census.yml, `what` "acorns".

const HOUR = 3600000;
const DAY = 24 * HOUR;
const LEAST = 3;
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

const now = Number(option('now', Date.now()));

const GROUP = 8;
// The first minute the oak stood in the game.
const SINCE = Date.parse(option('since', '2026-12-26T08:25:00Z'));
const ACORN = 1000;
const days = (now - SINCE) / DAY;
const rows = await select(
  `SELECT c.level AS level, COALESCE(json_extract(c.settlement, '$.oak.drops'), 0) AS drops, COALESCE(json_extract(c.settlement, '$.oak.bonus'), 0) AS bonus,
     json_extract(c.settlement, '$.oak.leaves') AS leaves
   FROM characters c WHERE c.role = 'player' AND c.seen_at > ? AND c.level >= 105`,
  [now - 2 * DAY],
);
const at = (list, part) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(part * list.length))];
const text = (value, digits = 1) => value.toFixed(digits).replace('.', ',');
console.log(`Dąb stoi od ${text(days)} dnia; postaci od 105. poziomu grających w ostatnich dwóch dniach: ${rows.length >= GROUP ? rows.length : 'za mało'}`);
for (const [from, to] of [[105, 149], [150, 199], [200, 999], [105, 999]]) {
  const own = rows.filter((row) => row.level >= from && row.level <= to);
  if (own.length < GROUP) {
    console.log(`poziomy ${from}–${to}: za mało postaci`);
    continue;
  }
  const pace = own.map((row) => row.drops / days / ACORN);
  const lasts = [0.9, 0.75, 0.5, 0.25].map((part) => at(pace, part)).map((one) => (one > 0 ? text(1 / one) : 'nigdy'));
  const taken = own.map((row) => JSON.parse(row.leaves ?? '[]').length);
  const none = own.filter((row) => row.drops === 0).length;
  console.log(`poziomy ${from === 105 && to === 999 ? 'wszystkie' : `${from}–${to}`}: postaci ${own.length}; żołądź co (dni): najszybsza dziesiąta część ${lasts[0]}, czwarta część ${lasts[1]}, połowa ${lasts[2]}, trzy czwarte ${lasts[3]}; bez kropli ${none < 3 ? '<3' : none}; przywilejów: połowa ma ${at(taken, 0.5)}, czwarta część co najmniej ${at(taken, 0.75)}, najszybsza dziesiąta ${at(taken, 0.9)}`);
}
// Which privileges they take, those that at least eight did.
const counts = {};
for (const row of rows) for (const id of JSON.parse(row.leaves ?? '[]')) counts[id] = (counts[id] ?? 0) + 1;
const shown = Object.entries(counts).filter(([, count]) => count >= GROUP).sort(([, one], [, other]) => other - one);
console.log(`przywileje: ${shown.map(([id, count]) => `${id} ${count}`).join(', ') || 'za mało'}`);
