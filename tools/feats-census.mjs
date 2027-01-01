// What the players have done so far, for the goals of new achievements (the author,
// 31.12.2026: „Można tych osiągnięć i w ogole wielu innnych zrobić więcej.”): of each count the
// game keeps already (characters.feats and a few columns beside it) how much the middle
// player, the best quarter, the best tenth and the best hundredth have. Of those who played
// in the last seven days, from the 30th level.
// The repository and its logs are public: only of thirty characters or more, rounded to two
// digits, no name, no id. Run by .github/workflows/evening-census.yml, `what` "feats".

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
const GROUP = 30;
const rows = await select(
  `SELECT c.id AS id, c.level AS level, c.class_level AS class_level, COALESCE(c.cultivation_level, 0) AS cultivation, c.feats AS feats, json_array_length(COALESCE(c.met, '[]')) AS met,
     json_array_length(COALESCE(json_extract(c.settlement, '$.oak.leaves'), '[]')) AS leaves, json_extract(c.towers, '$.best') AS towers, COALESCE(c.streak_done, 0) AS streaks, c.achievements AS claimed
   FROM characters c WHERE c.role = 'player' AND c.seen_at > ? AND c.level >= 30`,
  [now - 7 * DAY],
);
if (rows.length < GROUP) throw new Error('too few');
const known = new Set(rows.map((row) => row.id));
const beside = async (sql) => new Map((await select(sql)).filter((row) => known.has(row.id)).map((row) => [row.id, Number(row.n) || 0]));
const others = {
  'Wystrój Chaty': await beside('SELECT character_id AS id, decor AS n FROM houses'),
  'wielkie skrzynie z mapy': await beside('SELECT character_id AS id, COUNT(*) AS n FROM guild_map_chests GROUP BY character_id'),
  'Honor z Najazdów': await beside('SELECT character_id AS id, honor AS n FROM rifts'),
  'różne karty': await beside('SELECT character_id AS id, COUNT(*) AS n FROM cards WHERE copies > traded GROUP BY character_id'),
  'ocena na Arenie': await beside('SELECT character_id AS id, rating AS n FROM arena_ratings'),
  'znajomi': await beside('SELECT id, COUNT(*) AS n FROM (SELECT character_id AS id FROM friends WHERE accepted_at IS NOT NULL UNION ALL SELECT friend_id AS id FROM friends WHERE accepted_at IS NOT NULL) GROUP BY id'),
};
const lists = {
  'poziom postaci': rows.map((row) => row.level),
  'poziom klasy': rows.map((row) => row.class_level),
  Kultywacja: rows.map((row) => row.cultivation),
  Bestiariusz: rows.map((row) => row.met),
  'przywileje Dębu': rows.map((row) => row.leaves),
  'piętro Wieży': rows.map((row) => Math.max(0, ...Object.values(JSON.parse(row.towers ?? '{}')).map(Number).filter(Number.isFinite))),
  'serie dni': rows.map((row) => row.streaks),
  'odebrane osiągnięcia': rows.map((row) => Object.keys(JSON.parse(row.claimed ?? '{}')).length),
};
for (const [name, of] of Object.entries(others)) lists[name] = rows.map((row) => of.get(row.id) ?? 0);
const feats = rows.map((row) => JSON.parse(row.feats ?? '{}'));
for (const key of [...new Set(feats.flatMap(Object.keys))].sort()) lists[`feats ${key}`] = feats.map((one) => Number(one[key]) || 0);
const at = (list, part) => list[Math.min(list.length - 1, Math.floor(part * list.length))];
const round = (value) => (value < 100 ? Math.round(value) : Number(value.toPrecision(2)));
console.log(`postaci od 30. poziomu, grających w ostatnich siedmiu dniach: ${round(rows.length)}`);
for (const [name, values] of Object.entries(lists)) {
  const some = values.filter((value) => value > 0).length;
  if (some < GROUP) {
    console.log(`${name}: ma to mniej niż ${GROUP} postaci`);
    continue;
  }
  const sorted = [...values].sort((a, b) => a - b);
  console.log(`${name}: ma ${Math.round((some / rows.length) * 100)}% | połowa ${round(at(sorted, 0.5))} | najlepsza czwarta część ${round(at(sorted, 0.75))} | dziesiąta ${round(at(sorted, 0.9))} | setna ${round(at(sorted, 0.99))}`);
}
