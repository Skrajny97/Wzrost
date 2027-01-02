// What an hour of exploring really brings in gold to the players of each level, and what the other
// reports with gold bring, beside the measure the chests are counted by (exploringHourGold): before
// the chests of the Leże Bestii and the others grow with the level (the author, 2.01.2027: „trzeba
// wiekszosc tych takich skrzyń skalować do poziomu, bo malo z tego leci”). The repository and its
// logs are public: medians of groups of at least five characters only, no name, no id.
// Run by .github/workflows/evening-census.yml, `what` "gold".

import * as engine from '../src/engine/index.js';
import { loadData } from './validate-data.mjs';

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

const content = engine.buildContent(loadData());
const quantile = (list, q) => (list.length ? [...list].sort((a, b) => a - b)[Math.round(q * (list.length - 1))] : 0);
const BANDS = [[1, 9], [10, 24], [25, 49], [50, 74], [75, 99], [100, 124], [125, 149], [150, 174], [175, 199], [200, 224], [225, 249], [250, 299], [300, 399], [400, 999]];
const DAYS = 3;
const query = await openDatabase();
const since = Date.now() - DAYS * 86400000;
const rows = [];
for (let last = 0; ; ) {
  const part = await query(`SELECT r.id, r.character_id AS who, r.kind, json_extract(r.summary, '$.minutes') AS minutes, json_extract(r.summary, '$.gold') AS gold, json_extract(r.summary, '$.result') AS result, c.level, c.class_level, c.gold AS purse FROM reports r JOIN characters c ON c.id = r.character_id WHERE r.id > ${last} AND r.created_at > ${since} AND json_extract(r.summary, '$.gold') > 0 ORDER BY r.id LIMIT 5000`);
  rows.push(...part);
  if (part.length < 5000) break;
  last = part.at(-1).id;
}
console.log(`== Złoto z raportów, ostatnie ${DAYS} dni: ${rows.length} raportów ==`);
for (const [from, to] of BANDS) {
  const own = rows.filter((row) => row.level >= from && row.level <= to);
  const people = new Map();
  for (const row of own) people.set(row.who, row);
  if (people.size < 5) { console.log(`poziom ${from}–${to}: <5 postaci`); continue; }
  const hunts = own.filter((row) => row.kind === 'hunt' && row.minutes > 0);
  // Each character's own hour: all its gold by all its hours, then the middle one of them.
  const sums = new Map();
  for (const { who, gold, minutes } of hunts) { const one = sums.get(who) ?? { gold: 0, minutes: 0 }; one.gold += gold; one.minutes += minutes; sums.set(who, one); }
  const hours = [...sums.values()].map((one) => (one.gold * 60) / one.minutes);
  const daily = [...sums.values()].map((one) => one.gold / DAYS);
  const measure = [...people.values()].map((row) => engine.exploringHourGold(row.level, content));
  const kinds = new Map();
  for (const row of own) if (row.kind !== 'hunt') (kinds.get(row.kind) ?? kinds.set(row.kind, []).get(row.kind)).push(row);
  const others = [...kinds].filter(([, list]) => new Set(list.map((row) => row.who)).size >= 5).map(([kind, list]) => `${kind} ${Math.round(quantile(list.map((row) => row.gold), 0.5))} (${(list.length / people.size / DAYS).toFixed(1)}/dzień)`);
  console.log(
    `poziom ${from}–${to}: ${people.size} postaci, ${hunts.length} wypraw; złoto na godzinę: środek ${Math.round(quantile(hours, 0.5))}, dolna ćwiartka ${Math.round(quantile(hours, 0.25))}, górna ${Math.round(quantile(hours, 0.75))}; ` +
      `miara gry ${Math.round(quantile(measure, 0.5))} (×${(quantile(hours, 0.5) / quantile(measure, 0.5)).toFixed(1)}); złoto z wypraw dziennie: środek ${Math.round(quantile(daily, 0.5))}, górna ćwiartka ${Math.round(quantile(daily, 0.75))}; ` +
      `w sakiewce: środek ${quantile([...people.values()].map((row) => row.purse), 0.5)}, górna ćwiartka ${quantile([...people.values()].map((row) => row.purse), 0.75)}; inne: ${others.join(', ') || '-'}`,
  );
}
