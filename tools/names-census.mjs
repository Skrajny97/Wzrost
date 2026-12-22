// How many names of the live game its filter refuses (data/names.json; the
// author, 22.12.2026), in counts only: characters, accounts, guilds and
// their tags, by the chat's words alone (the filter until 0.8.42) and by the
// whole lists, by kind, and what waits for a new name. Only reading, with
// the deploy's Cloudflare token, the live database.
// The repository is public, so it prints no name, no id and nothing of a
// player. Run by .github/workflows/names-census.yml, or by hand with the
// variables.
//
//   node tools/names-census.mjs

import { readFileSync } from 'node:fs';
import { blockedName, refusedNameKind } from '../src/engine/names.js';

const token = String(process.env.CLOUDFLARE_API_TOKEN ?? '').trim();
const account = String(process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
if (!token || !account) {
  console.log('no Cloudflare token or account');
  process.exit(1);
}
const cf = async (path, init = {}) => {
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
  return { status: response.status, answer: await response.json().catch(() => null) };
};
const found = await cf('/d1/database?name=wzrost');
const base = (found.answer?.result ?? []).find((one) => one.name === 'wzrost');
if (!base) {
  console.log(`database not found: ${found.status}`);
  process.exit(1);
}
// The rows of a query, or null: an error is told by its number alone.
const sql = async (text, params = []) => {
  const read = await cf(`/d1/database/${base.uuid}/query`, { method: 'POST', body: JSON.stringify({ sql: text, params }) });
  if (read.status !== 200) {
    console.log(`  błąd ${read.status}`);
    return null;
  }
  return read.answer?.result?.[0]?.results ?? [];
};

const data = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const lists = { chat: data('chat'), names: data('names') };
const PAGE = 5000;

console.log(`== Nazwy w grze (stan na ${new Date().toISOString().slice(0, 16)}Z): ile zatrzymuje filtr`);
console.log(`  ${''.padEnd(16)}${['wszystkich', 'stary filtr', 'nowy filtr', ...lists.names.kinds.map((kind) => kind.id)].map((label) => label.padStart(13)).join('')}`);
for (const [label, table, column, tag] of [
  ['postacie', 'characters', 'name', false],
  ['konta', 'users', 'account_name', false],
  ['nazwy Gildii', 'guilds', 'name', false],
  ['skróty Gildii', 'guilds', 'tag', true],
]) {
  const counts = { all: 0, old: 0, now: 0, ...Object.fromEntries(lists.names.kinds.map((kind) => [kind.id, 0])) };
  for (let last = 0; ; ) {
    const rows = await sql(`SELECT id, ${column} AS name FROM ${table} WHERE id > ? AND ${column} IS NOT NULL ORDER BY id LIMIT ${PAGE}`, [last]);
    for (const { name } of rows ?? []) {
      counts.all += 1;
      if (blockedName(name, { chat: lists.chat })) counts.old += 1;
      const kind = refusedNameKind(name, lists, { tag });
      if (kind !== null) {
        counts.now += 1;
        counts[kind] += 1;
      }
    }
    if (!rows || rows.length < PAGE) break;
    last = rows.at(-1).id;
  }
  console.log(`  ${label.padEnd(16)}${Object.values(counts).map((count) => String(count).padStart(13)).join('')}`);
}

console.log('\n== Nazwy zabrane przez filtr i na polecenie autora: rodzaj, skąd, jak się skończyło (czeka: jeszcze bez nowej), ile');
const taken = await sql("SELECT kind, source, COALESCE(outcome, 'czeka') AS outcome, COUNT(*) AS n FROM refused_names GROUP BY kind, source, outcome ORDER BY kind, source, outcome");
for (const row of taken ?? []) console.log(`  ${row.kind.padEnd(10)} ${row.source.padEnd(7)} ${row.outcome.padEnd(10)} ${String(row.n).padStart(5)}`);
