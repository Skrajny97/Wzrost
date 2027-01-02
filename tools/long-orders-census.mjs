// How many works of the Profesje last longer than the hours of their character's queue
// (the author, 2.01.2027, on a player's 39 hours at the Jubilerstwo: „kolejka zleceń powinna
// obowiązywać także na jedno zadanie”), by kind and rarity, before the one limit takes them all.
// The repository and its logs are public: counts of a group of one or two say "<3", and no
// length is told of fewer than three. Run by .github/workflows/evening-census.yml, `what` "orders".

import professions from '../data/professions.json' with { type: 'json' };

const HOUR = 3600000;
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
const quantile = (list, q) => [...list].sort((a, b) => a - b)[Math.round(q * (list.length - 1))];
const hoursText = (list) => (list.length < 3 ? '' : `, godziny: środek ${quantile(list, 0.5).toFixed(1)}, górna ćwiartka ${quantile(list, 0.75).toFixed(1)}, najwięcej ${Math.max(...list).toFixed(0)}`);

const query = await openDatabase();
const made = "kind IN ('items', 'jewels')";
const piece = "json_extract(options, '$.rarity') AS rarity, json_extract(options, '$.count') AS count, json_extract(options, '$.set') AS setting, json_extract(options, '$.scroll') AS scroll";
const rows = [];
for (const table of ['activities', 'avatar_activities', 'avatar2_activities']) {
  rows.push(...(await query(`SELECT character_id, kind, (ends_at - started_at) AS span, started_at AS since, ${piece}, 'trwa' AS state FROM ${table} WHERE kind IN ('items', 'jewels', 'potions', 'dishes', 'herbs', 'minerals', 'fish', 'crops') AND ends_at > CAST(strftime('%s', 'now') AS INTEGER) * 1000`)));
}
rows.push(...(await query(`SELECT character_id, kind, span, added_at AS since, ${piece}, 'czeka' AS state FROM work_orders WHERE started_at IS NULL AND ${made}`)));
const bought = new Map((await query('SELECT character_id, COUNT(*) AS steps FROM work_places GROUP BY character_id')).map((one) => [one.character_id, one.steps]));
const { hours, spaces } = professions.orders;
const limit = (id) => (bought.get(id) ? spaces[Math.min(spaces.length, bought.get(id)) - 1].hours : hours);

console.log('== Zlecenia dłuższe niż kolejka ==');
const working = new Set(rows.map((row) => row.character_id));
console.log(`postaci z trwającą pracą albo czekającym wyrobem: ${few(working.size)}; trwających prac ${few(rows.filter((row) => row.state === 'trwa').length)}`);
const long = rows.filter((row) => row.span > limit(row.character_id) * HOUR);
console.log(`dłuższych niż limit własnej kolejki: ${few(long.length)}, u ${few(new Set(long.map((row) => row.character_id)).size)} postaci${hoursText(long.map((row) => row.span / HOUR))}`);
// Those set since one limit takes every order (0.8.132 in the game, 2.01.2027, 11:30 UTC): none of them may be too long.
const LIMITED_SINCE = Date.parse('2027-01-02T11:30:00Z');
const fresh = rows.filter((row) => row.since >= LIMITED_SINCE);
console.log(`zlecone od 0.8.132: ${few(fresh.length)}, dłuższych niż limit: ${few(fresh.filter((row) => long.includes(row)).length)}${hoursText(fresh.map((row) => row.span / HOUR))}`);
for (const [name, keep] of [
  ['przedmioty', (row) => row.kind === 'items' && !row.scroll],
  ['zwoje', (row) => row.kind === 'items' && row.scroll],
  ['biżuteria', (row) => row.kind === 'jewels' && !row.setting],
  ['oprawianie', (row) => row.kind === 'jewels' && row.setting],
  ['reszta profesji', (row) => !['items', 'jewels'].includes(row.kind)],
]) {
  const own = rows.filter(keep);
  const over = own.filter((row) => long.includes(row));
  console.log(`${name}: zleceń ${few(own.length)}, za długich ${few(over.length)}${hoursText(own.map((row) => row.span / HOUR))}`);
}
console.log('-- rzadkości (przedmioty i biżuteria): zleceń, sztuk, za długich --');
for (const rarity of ['common', 'rare', 'unique', 'epic', 'legendary', 'mythic', 'divine']) {
  const own = rows.filter((row) => row.rarity === rarity);
  const pieces = own.reduce((sum, row) => sum + (row.count ?? 1), 0);
  console.log(`${rarity}: ${few(own.length)}, ${own.length < 3 ? '-' : pieces}, ${few(own.filter((row) => long.includes(row)).length)}${hoursText(own.map((row) => row.span / HOUR))}`);
}
const steps = [0, 0, 0];
for (const id of working) steps[Math.min(2, bought.get(id) ?? 0)] += 1;
console.log(`kolejki tych postaci: 15 h ${few(steps[0])}, 18 h ${few(steps[1])}, 24 h ${few(steps[2])}`);
