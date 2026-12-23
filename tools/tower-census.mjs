// How high the live game's characters have climbed the Wieże Systemu, form
// by form (#526, the author, 20.12.2026: „Sprawdź rzeczywiste Areny i
// Wieże”, of a player's word that the Władca Puszczy climbs the Wieża Solo
// worse than the form before it). The characters seen in the last 14 days,
// each one's highest floor won in each tower; for each form with at least
// three such characters: how many, their middle class level, the middle
// highest floor and the middle floor above the one of their class level
// (its creatures' level is the character's class level: floor class level
// − 49), and how many stop just below a floor of three champions (every
// 100th). The repository is public, so it prints no name, no id and
// nothing of a player: only counts and middles of groups of three or more.
// Run by .github/workflows/game-census.yml, or by hand with the variables.
//
//   node tools/tower-census.mjs

import { sealed } from './seal.mjs';
import { readFileSync } from 'node:fs';
import { givenPoints } from './given-points.mjs';

const token = String(process.env.CLOUDFLARE_API_TOKEN ?? '').trim();
const account = String(process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
if (!token || !account) {
  console.log('no Cloudflare token or account');
  process.exit(1);
}
const clean = (text) => String(text ?? '').replace(/[^\s@]+@[^\s@]+/g, '[e-mail]').replace(/\d{6,}/g, '[number]').slice(0, 600);
const pct = (part, whole) => (whole ? `${((100 * part) / whole).toFixed(1)}%` : '-');

const cfOnce = async (path, init = {}) => {
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
  return { status: response.status, answer: await response.json().catch(() => null) };
};
// D1 is the live game's own database: a pause after each query, and when
// it answers 429 (too much read within 10 seconds) a wait and another try
// (#539: the census of 21.12.2026 stopped on „D1 DB is overloaded”).
const cf = async (path, init = {}) => {
  for (let attempt = 1; ; attempt++) {
    const read = await cfOnce(path, init);
    await new Promise((done) => setTimeout(done, read.status === 429 && attempt < 8 ? 15000 : 400));
    if (read.status !== 429 || attempt >= 8) return read;
  }
};
const found = await cf('/d1/database?name=wzrost');
const base = (found.answer?.result ?? []).find((one) => one.name === 'wzrost');
if (!base) {
  console.log(`database not found: ${found.status} ${clean(JSON.stringify(found.answer?.errors ?? []))}`);
  process.exit(1);
}
const sql = async (text, params = []) => {
  const read = await cf(`/d1/database/${base.uuid}/query`, { method: 'POST', body: JSON.stringify({ sql: text, params }) });
  if (read.status !== 200) {
    console.log(`  error ${read.status}: ${clean(JSON.stringify(read.answer?.errors ?? []))}`);
    return [];
  }
  return read.answer?.result?.[0]?.results ?? [];
};

const DAY = 24 * 3600 * 1000;
// A count of one or two characters shows as "<3" (the repository is public).
const few = (count) => (count > 0 && count < 3 ? '<3' : String(count));
const now = Date.now();
const evolutions = JSON.parse(readFileSync(new URL('../data/evolutions.json', import.meta.url), 'utf8'));
const classes = JSON.parse(readFileSync(new URL('../data/classes.json', import.meta.url), 'utf8'));
const towersData = JSON.parse(readFileSync(new URL('../data/towers.json', import.meta.url), 'utf8'));
const formName = Object.fromEntries(evolutions.evolutions.map((one) => [one.id, one.name]));
const className = Object.fromEntries(classes.map((one) => [one.id, one.name]));
const nameOf = (row) => (row.form ? `${formName[row.form] ?? row.form} (${className[row.cls] ?? row.cls})` : `${className[row.cls] ?? row.cls}, bez ewolucji`);
const middle = (list) => {
  const sorted = [...list].sort((a, b) => a - b);
  const at = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[at] : (sorted[at - 1] + sorted[at]) / 2;
};
const firstLevel = towersData.firstFloorLevel ?? 50;

const rows = await sql(
  `SELECT c.class_id AS cls, COALESCE(c.evolution, '') AS form, c.class_level AS cl,
     COALESCE(json_extract(c.towers, '$.best.solo'), 0) AS solo, COALESCE(json_extract(c.towers, '$.best.party'), 0) AS party
   FROM characters c WHERE c.role = 'player' AND c.seen_at > ? AND json_valid(c.towers)`,
  [now - 14 * DAY],
);
console.log(`== Wieże (stan na ${new Date(now).toISOString().slice(0, 16)}Z): postacie z ostatnich 14 dni, które wygrały choć jedno piętro: Solo ${rows.filter((r) => r.solo > 0).length}, Drużynowa ${rows.filter((r) => r.party > 0).length}`);
for (const [tower, label] of [['solo', 'Wieża Solo'], ['party', 'Wieża Drużynowa']]) {
  const groups = new Map();
  for (const row of rows.filter((one) => one[tower] > 0)) {
    const key = nameOf(row);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  console.log(`\n== ${label}, formy z co najmniej 3 postaciami (liczba, środkowy poziom klasy, środkowe najwyższe piętro, środkowe piętro ponad piętrem poziomu klasy, ile stoi tuż pod piętrem setnym):`);
  const lines = [];
  let hidden = 0;
  /** The forms of fewer than 3 characters, only sealed (tools/seal.mjs). */
  const secret = [];
  for (const [key, list] of groups) {
    if (list.length < 3) {
      hidden += list.length;
      secret.push(`${key}: ${list.map((one) => `klasa ${one.cl}, piętro ${one[tower]}`).join('; ')}`);
      continue;
    }
    const above = middle(list.map((one) => one[tower] - (one.cl - firstLevel + 1)));
    const stuck = list.filter((one) => (one[tower] + 1) % 100 === 0).length;
    lines.push({ key, n: list.length, cl: middle(list.map((one) => one.cl)), floor: middle(list.map((one) => one[tower])), above, stuck });
  }
  lines.sort((a, b) => b.above - a.above);
  for (const line of lines) console.log(`  ${line.key.padEnd(34)} ${String(line.n).padStart(4)}  klasa ${String(line.cl).padStart(5)}  piętro ${String(line.floor).padStart(6)}  ponad ${String(line.above).padStart(6)}  pod setnym ${line.stuck}`);
  console.log(`  (formy z mniej niż 3 postaciami: razem ${hidden})`);
  for (const line of sealed(`wieże ${tower}`, secret.join('\n'))) console.log(line);
  // The forms of the class levels 250 and up alone, where the 3rd and
  // 4th forms stand.
  const high = new Map();
  for (const row of rows.filter((one) => one[tower] > 0 && one.cl >= 250)) {
    const key = nameOf(row);
    if (!high.has(key)) high.set(key, []);
    high.get(key).push(row);
  }
  const highLines = [...high].filter(([, list]) => list.length >= 3).map(([key, list]) => ({ key, n: list.length, cl: middle(list.map((one) => one.cl)), floor: middle(list.map((one) => one[tower])), above: middle(list.map((one) => one[tower] - (one.cl - firstLevel + 1))) }));
  highLines.sort((a, b) => b.above - a.above);
  console.log(`  -- tylko poziom klasy 250 i wyżej:`);
  for (const line of highLines) console.log(`  ${line.key.padEnd(34)} ${String(line.n).padStart(4)}  klasa ${String(line.cl).padStart(5)}  piętro ${String(line.floor).padStart(6)}  ponad ${String(line.above).padStart(6)}`);
}

// The explorations the forms of fewer than 3 characters read last, only
// sealed: how many, their fights and faints, for an answer to the author.
const rare = await sql(
  `SELECT c.class_id AS cls, COALESCE(c.evolution, '') AS form, COUNT(DISTINCT c.id) AS people, COUNT(*) AS n, GROUP_CONCAT(r.summary, char(10)) AS summaries
   FROM reports r JOIN characters c ON c.id = r.character_id
   WHERE c.role = 'player' AND c.class_level >= 200 AND r.kind = 'hunt' AND r.created_at > ? GROUP BY c.class_id, c.evolution HAVING people < 3`,
  [now - 7 * DAY],
);
for (const line of sealed('wyprawy', rare.map((row) => `${nameOf(row)} [postaci ${row.people}] wypraw ${row.n}: ${row.summaries}`).join('\n\n').slice(0, 24000))) console.log(line);

// Which statistics the players put their points in (the author, 22.12.2026,
// about the side stats): the characters of the last 14 days from level 30
// on, by class and by form, each group of at least 3: the mean share of its
// handed-out points in each statistic, and how many of the group have at
// least a twentieth of their points in it.
const stats = JSON.parse(readFileSync(new URL('../data/stats.json', import.meta.url), 'utf8'));
const statList = (Array.isArray(stats) ? stats : (stats.stats ?? [])).map((one) => [one.id, one.name]);
const spread = await sql(
  "SELECT c.class_id AS cls, COALESCE(c.evolution, '') AS form, c.points AS points FROM characters c WHERE c.role = 'player' AND c.seen_at > ? AND c.level >= 30 AND json_valid(c.points)",
  [now - 14 * DAY],
);
const byGroup = new Map();
for (const row of spread) {
  const points = givenPoints(JSON.parse(row.points ?? '{}'));
  const total = statList.reduce((sum, [id]) => sum + (Number(points[id]) || 0), 0);
  if (total <= 0) continue;
  const shares = Object.fromEntries(statList.map(([id]) => [id, (Number(points[id]) || 0) / total]));
  for (const key of [`${className[row.cls] ?? row.cls} (cała klasa)`, nameOf(row)]) {
    if (!byGroup.has(key)) byGroup.set(key, []);
    byGroup.get(key).push(shares);
  }
}
console.log('\n== Rozdane punkty (postacie z ostatnich 14 dni od 30. poziomu, grupy od 3 postaci): średnia część punktów w statystyce / ile postaci ma w niej co najmniej 5% punktów');
for (const [key, list] of [...byGroup].sort((a, b) => a[0].localeCompare(b[0], 'pl'))) {
  if (list.length < 3) continue;
  console.log(`  ${key} (${list.length}): ${statList.map(([id, name]) => `${name} ${Math.round((100 * list.reduce((sum, one) => sum + one[id], 0)) / list.length)}%/${few(list.filter((one) => one[id] >= 0.05).length)}`).join(', ')}`);
}

