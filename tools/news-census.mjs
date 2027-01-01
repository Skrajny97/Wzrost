// Which entries of „Co nowego?” stand in the game: the last six, each with its draft, the
// hour it came out and how it begins. What every player reads anyway. And whether the
// attacks in the Leże Bestii have all come to the achievements (migration 0374): sums.
// Only reading, with the deploy's Cloudflare token. Run by
// .github/workflows/evening-census.yml, `what` "news".

const token = String(process.env.CLOUDFLARE_API_TOKEN ?? '').trim();
const account = String(process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
if (!token || !account) throw new Error('no access');
const ask = async (address, init = {}) => {
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}${address}`, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
  if (response.status !== 200) throw new Error(`no answer: ${response.status}`);
  return response.json();
};
const base = ((await ask('/d1/database?name=wzrost')).result ?? []).find((one) => one.name === 'wzrost')?.uuid;
const sql = 'SELECT draft, title, published_at, big, substr(body, 1, 90) AS start, length(body) AS long, length(body_en) AS english FROM news ORDER BY published_at DESC LIMIT 6';
const rows = (await ask(`/d1/database/${base}/query`, { method: 'POST', body: JSON.stringify({ sql, params: [] }) })).result?.[0]?.results ?? [];
for (const row of rows) console.log(`== ${row.draft ?? '-'} | ${row.title} | ${new Date(row.published_at).toISOString()} | ${row.big ? 'większa' : 'zwykły'} | ${row.long}/${row.english ?? 0} | ${row.start.replaceAll('\n', ' ')}`);
const one = async (query) => (await ask(`/d1/database/${base}/query`, { method: 'POST', body: JSON.stringify({ sql: query, params: [] }) })).result?.[0]?.results?.[0] ?? {};
const feats = await one("SELECT COUNT(*) AS people, SUM(json_extract(feats, '$.beastHits')) AS hits FROM characters WHERE json_extract(feats, '$.beastHits') > 0");
const den = await one('SELECT COUNT(DISTINCT h.character_id) AS people, COUNT(*) AS hits FROM guild_expedition_hits h JOIN guild_expedition_guardians g ON g.id = h.guardian_id JOIN guild_expeditions e ON e.id = g.expedition_id JOIN characters c ON c.id = h.character_id WHERE e.den_at IS NOT NULL AND h.created_at >= e.den_at AND h.created_at >= c.created_at');
const short = await one("SELECT COUNT(*) AS people FROM (SELECT c.id, COUNT(*) AS n, json_extract(c.feats, '$.beastHits') AS kept FROM guild_expedition_hits h JOIN guild_expedition_guardians g ON g.id = h.guardian_id JOIN guild_expeditions e ON e.id = g.expedition_id JOIN characters c ON c.id = h.character_id WHERE e.den_at IS NOT NULL AND h.created_at >= e.den_at AND h.created_at >= c.created_at GROUP BY c.id) WHERE COALESCE(kept, 0) < n");
console.log(`== Ataki w Leżu: w osiągnięciach ${feats.hits} u ${feats.people} postaci; w bazie od Leża ${den.hits} u ${den.people}; postaci, którym czegoś brakuje: ${short.people}`);
