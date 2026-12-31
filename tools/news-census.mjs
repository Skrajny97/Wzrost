// Which entries of „Co nowego?” stand in the game: the last six, each with its draft, the
// hour it came out and how it begins. What every player reads anyway; nothing else.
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
