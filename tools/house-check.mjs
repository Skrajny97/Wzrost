// How many characters have a Chata, how many of these their card does not show (the
// author, 28.12.2026: „nie na wszystkich kartach wyświetlało do tej pory Chate”), and how
// often one looks into another's. Sums only, small ones as „<5”. Reads only,
// .github/workflows/evening-census.yml, `what` "house".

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

const few = (n) => (!n ? '0' : n >= 5 ? String(n) : '<5');
const now = Date.now();
const DAY = 86400000;
const share = (part, all) => (all > 0 ? `${few(part)} (${Math.round((100 * part) / all)}%)` : few(part));
// A building's row tells the level it goes to; until it ends the one before stands.
const [all] = await select(
  `SELECT COUNT(*) AS n,
     SUM(COALESCE(b.level - (b.ends_at > ?1), 0) >= 1) AS standing,
     SUM(b.level = 1 AND b.ends_at > ?1) AS coming,
     SUM(COALESCE(b.level - (b.ends_at > ?1), 0) >= 1 AND COALESCE(h.decor, 0) <= 0) AS unseen,
     SUM(COALESCE(b.level - (b.ends_at > ?1), 0) < 1 AND COALESCE(h.decor, 0) > 0) AS early
   FROM characters c JOIN users u ON u.id = c.user_id
     LEFT JOIN buildings b ON b.character_id = c.id AND b.building_id = 'house' LEFT JOIN houses h ON h.character_id = c.id
   WHERE c.role = 'player' AND u.seen_at > ?2 AND c.level >= 30`,
  [now, now - 7 * DAY],
);
console.log(`== Chaty postaci od 30. poziomu, których gracze grali w ostatnich 7 dniach: ${few(all.n)}`);
console.log(`  Chata stoi: ${share(all.standing, all.n)}; pierwsza budowa trwa: ${share(all.coming, all.n)}`);
console.log(`  Chata stoi, a karta postaci jej nie pokazuje: ${few(all.unseen)}; karta pokazuje, a Chaty nie ma: ${few(all.early)}`);
const levels = await select(
  `SELECT b.level - (b.ends_at > ?1) AS level, COUNT(*) AS n FROM buildings b JOIN characters c ON c.id = b.character_id JOIN users u ON u.id = c.user_id
   WHERE b.building_id = 'house' AND c.role = 'player' AND u.seen_at > ?2 GROUP BY 1 ORDER BY 1`,
  [now, now - 7 * DAY],
);
console.log(`  poziomy Chaty: ${levels.map((one) => `${one.level}: ${few(one.n)}`).join(', ')}`);
const [visits] = await select('SELECT COUNT(*) AS n, COUNT(DISTINCT user_id) AS who, COUNT(DISTINCT house_id) AS homes FROM house_visits');
const [likes] = await select('SELECT COUNT(*) AS n, COUNT(DISTINCT user_id) AS who FROM house_likes');
console.log(`  odwiedziny zapisane (Świetlica): ${few(visits.n)}, od ${few(visits.who)} kont w ${few(visits.homes)} Chatach; „Podoba mi się”: ${few(likes.n)} od ${few(likes.who)} kont`);
