// How far behind their wearers the worn items are (players' proposal the author passed
// on, 28.12.2026, that the smith raises an item's level; „mądra propozycja mechaniki
// pewnej”), before it is designed: by levels, how many levels an item lies under its
// wearer, how much its numbers would grow raised to it, and which items are kept long.
// The repository and its logs are public: groups of at least 8 characters only, no
// name, no id. Run by .github/workflows/evening-census.yml, `what` "forge".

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
const rows = await select(
  `SELECT i.character_id AS who, c.level AS level, c.class_level AS class_level, json_extract(i.data, '$.level') AS item, json_extract(i.data, '$.rarity') AS rarity,
     COALESCE(json_extract(i.data, '$.upgrade'), 0) AS upgrade, COALESCE(json_extract(i.data, '$.stars'), 0) AS stars, COALESCE(json_extract(i.data, '$.raised'), 0) AS raised
   FROM items i JOIN characters c ON c.id = i.character_id
   WHERE i.slot IS NOT NULL AND c.role = 'player' AND c.seen_at > ? AND c.level >= 30`,
  [now - 7 * DAY],
);
const BANDS = [[30, 64], [65, 99], [100, 149], [150, 219], [220, 999]];
const at = (list, part) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(part * list.length))];
const mean = (list) => list.reduce((sum, one) => sum + one, 0) / Math.max(1, list.length);
const percent = (part, whole) => `${Math.round((100 * part) / Math.max(1, whole))}%`;
// What an item's numbers go by: 10 and 4 for each level (balance.json, items).
const grows = (from, to) => (to > from ? (10 + 4 * to) / (10 + 4 * from) - 1 : 0);
for (const [from, to] of BANDS) {
  const own = rows.filter((row) => row.level >= from && row.level <= to);
  const people = new Set(own.map((row) => row.who)).size;
  console.log('');
  if (people < GROUP) {
    console.log(`poziomy ${from}–${to}: za mało postaci`);
    continue;
  }
  const under = own.map((row) => row.level - row.item);
  const higher = own.map((row) => Math.max(row.level, row.class_level));
  const underHigher = own.map((row, index) => higher[index] - row.item);
  console.log(`poziomy ${from}–${to}: postaci ${people}, założonych przedmiotów ${own.length}`);
  console.log(`  poziomów pod postacią: środek ${at(under, 0.5)}, co czwarty ma ich co najmniej ${at(under, 0.75)}, co dziesiąty ${at(under, 0.9)}; pod wyższym z poziomów postaci i klasy: ${at(underHigher, 0.5)}, ${at(underHigher, 0.75)}, ${at(underHigher, 0.9)}`);
  console.log(`  niżej od postaci o 10 i więcej: ${percent(under.filter((one) => one >= 10).length, own.length)}, o 20 i więcej: ${percent(under.filter((one) => one >= 20).length, own.length)}; wyżej od postaci: ${percent(under.filter((one) => one < 0).length, own.length)}`);
  console.log(`  liczby wszystkich przedmiotów po przekuciu do poziomu postaci: +${(100 * mean(own.map((row) => grows(row.item, row.level)))).toFixed(1)}%, do wyższego z poziomów: +${(100 * mean(own.map((row, index) => grows(row.item, higher[index])))).toFixed(1)}%`);
  for (const [name, test] of [['mityczne i boskie', (row) => ['mythic', 'divine'].includes(row.rarity)], ['legendarne', (row) => row.rarity === 'legendary'], ['niższe', (row) => !['mythic', 'divine', 'legendary'].includes(row.rarity)], ['z +10', (row) => row.upgrade >= 10], ['z gwiazdkami', (row) => row.stars > 0], ['podniesione o rzadkość', (row) => row.raised === 1]]) {
    const some = own.filter(test);
    const owners = new Set(some.map((row) => row.who)).size;
    console.log(`  ${name}: ${owners < GROUP ? 'za mało postaci' : `${percent(some.length, own.length)} założonych, pod postacią o ${at(some.map((row) => row.level - row.item), 0.5)} (co czwarty o ${at(some.map((row) => row.level - row.item), 0.75)}), średnio +${mean(some.map((row) => row.upgrade)).toFixed(1)}`}`);
  }
}
