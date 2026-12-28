// How the renewals of „Autorski Wgląd” stand on the server, the test purchases (Google
// Play's testers, sandbox 1) apart from the paid ones: how many of each status, whether
// Google Play was told of them, and how many payments and days they gave. Reads only,
// prints counts and the game's own words: no account, no number of a purchase. Run by
// .github/workflows/evening-census.yml, `what` "insight".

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

const few = (n, test) => (test || n === 0 || n >= 5 ? String(n) : '<5');
const purchases = await select("SELECT p.sandbox AS test, p.status, COUNT(*) AS n, COUNT(i.id) AS passes, COALESCE(SUM(i.days), 0) AS days, COALESCE(SUM(i.claimed), 0) AS claimed FROM purchases p LEFT JOIN insight_passes i ON i.purchase_id = p.id WHERE p.pack_id LIKE 'insight%' GROUP BY 1, 2");
const renewals = await select('SELECT sandbox AS test, status, acknowledged, stop, look_at IS NULL AS over, COUNT(*) AS n, MAX(CASE WHEN ended_at IS NOT NULL THEN ended_at - created_at END) AS lasted FROM insight_renewals GROUP BY 1, 2, 3, 4, 5');
for (const test of [1, 0]) {
  console.log(test ? '== Zakupy testowe Autorskiego Wglądu' : '== Zakupy prawdziwe Autorskiego Wglądu');
  for (const row of purchases.filter((one) => one.test === test)) console.log(`  płatności ${row.status}: ${few(row.n, test)}, z nich okresów ${few(row.passes, test)}${test ? `, dni punktów ${row.days}, odebranych ${row.claimed}` : ''}`);
  for (const row of renewals.filter((one) => one.test === test)) console.log(`  odnowienia ${row.status}: ${few(row.n, test)}, potwierdzone w sklepie: ${row.acknowledged ? 'tak' : 'nie'}, zatrzymane: ${row.stop ?? 'nie'}, serwer pyta dalej: ${row.over ? 'nie' : 'tak'}${test && row.lasted ? `, trwały ${Math.round(row.lasted / 60000)} min` : ''}`);
  if (![...purchases, ...renewals].some((one) => one.test === test)) console.log('  żadnych');
}
