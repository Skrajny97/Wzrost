// Who has bought an epic skin (data/cosmetics.json, `living`), by the line of evolution they are of:
// the author, 2.01.2027, on „Ostatnie Cięcie”, which was to be the Barbarzyńca's line's alone:
// „sprawdź […] czy ktoś ją kupił poza Barbarzyńcami i jeśli nie to ustaw ją tylko dla linii
// Barbarzyńcy”. The repository and its logs are public: counts of one or two say "<3".
// Run by .github/workflows/evening-census.yml, `what` "skins".

import evolutions from '../data/evolutions.json' with { type: 'json' };
import cosmetics from '../data/cosmetics.json' with { type: 'json' };

function stop(error) {
  const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
  console.log(`stopped: ${error?.name ?? 'error'} at ${places.slice(0, 5).join(', ') || 'an unknown place'}`);
  process.exit(1);
}
process.on('uncaughtException', stop);
process.on('unhandledRejection', stop);

async function openDatabase() {
  const at = process.argv.indexOf('--file');
  if (at > 0) {
    const { DatabaseSync } = await import('node:sqlite');
    const local = new DatabaseSync(process.argv[at + 1], { readOnly: true });
    return async (sql) => local.prepare(sql).all();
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
  return async (sql) => (await ask(`/d1/database/${base}/query`, { method: 'POST', body: JSON.stringify({ sql }) }))?.result?.[0]?.results ?? [];
}

const few = (count) => (count > 0 && count < 3 ? '<3' : String(count));
const byId = new Map(evolutions.evolutions.map((one) => [one.id, one]));
// The first form of the line a form is of.
const rootOf = (id) => { let one = byId.get(id); while (one?.from) one = byId.get(one.from); return one?.id ?? null; };

const query = await openDatabase();
const rows = await query("SELECT class_id, evolution, class_level, cosmetics FROM characters WHERE cosmetics LIKE '%owned%'");
const items = Object.values(cosmetics).flatMap((part) => (Array.isArray(part) ? part : [])).filter((item) => item?.living);
console.log('== Epickie skórki według linii ewolucji ==');
for (const item of items) {
  const own = rows.filter((row) => { const has = JSON.parse(row.cosmetics); return (has.owned ?? []).includes(item.id); });
  const lines = new Map();
  for (const row of own) { const line = rootOf(row.evolution) ?? (row.class_id === item.classId ? 'bez ewolucji' : 'inna klasa'); lines.set(line, (lines.get(line) ?? 0) + 1); }
  const worn = own.filter((row) => JSON.parse(row.cosmetics).outfit === item.id).length;
  console.log(`${item.name} (${item.classId}): kupiło ${few(own.length)}, nosi ${few(worn)}; ${[...lines].map(([line, count]) => `${byId.get(line)?.name ?? line} ${few(count)}`).join(', ') || 'nikt'}`);
}
const warriors = await query("SELECT evolution, COUNT(*) AS count FROM characters WHERE class_id = 'warrior' GROUP BY evolution");
const sums = new Map();
for (const row of warriors) { const line = rootOf(row.evolution) ?? 'bez ewolucji'; sums.set(line, (sums.get(line) ?? 0) + row.count); }
console.log(`Wojownicy w grze: ${[...sums].map(([line, count]) => `${byId.get(line)?.name ?? line} ${few(count)}`).join(', ')}`);
