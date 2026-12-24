// The winter set bought before all the 24 windows were taken, in sums (the
// author, 24.12.2026: a player who paid Punkty Systemu for the winter set and
// then took every window of the calendar, which gives it for free, gets the
// points back): how many characters took every window already, how many still
// may today, how many of them own pieces of the set, and in what order the
// pieces stand among their cosmetics, as the window's pieces are written at
// the end, after the bought ones.
// The repository and its logs are public, so it prints no name and no id:
// counts only, one or two as "<3".
// Run by .github/workflows/gate-census.yml, or by hand with the variables.
//
//   node tools/winter-census.mjs

import * as engine from '../src/engine/index.js';
import { loadData } from './validate-data.mjs';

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
// The rows of a query: an error is told by its place and number alone.
const sql = async (place, text, params = []) => {
  const read = await cf(`/d1/database/${base.uuid}/query`, { method: 'POST', body: JSON.stringify({ sql: text, params }) });
  if (read.status !== 200) {
    console.log(`  błąd ${read.status} przy: ${place}`);
    return [];
  }
  return read.answer?.result?.[0]?.results ?? [];
};

const SET = ['frame-szron', 'bg-szczodre', 'aura-sniezyca'];
const LETTER = { 'frame-szron': 'R', 'bg-szczodre': 'T', 'aura-sniezyca': 'A' };
const few = (count) => (count > 0 && count < 3 ? '<3' : String(count));
const read = (text) => {
  try {
    return JSON.parse(text ?? 'null') ?? {};
  } catch {
    return {};
  }
};
const rows = await sql('kosmetyki', "SELECT winter, cosmetics FROM characters WHERE role = 'player' AND (winter IS NOT NULL OR cosmetics LIKE '%frame-szron%' OR cosmetics LIKE '%bg-szczodre%' OR cosmetics LIKE '%aura-sniezyca%')");
console.log(`postacie z kalendarzem albo z częścią zestawu: ${few(rows.length)}`);
const people = rows.map((row) => {
  const winter = read(row.winter);
  const owned = Array.isArray(read(row.cosmetics).owned) ? read(row.cosmetics).owned : [];
  const taken = winter.period === '2026-12' && Array.isArray(winter.taken) ? winter.taken : [];
  const early = Array.from({ length: 23 }, (_, index) => index + 1).every((day) => taken.includes(day));
  const pieces = owned.filter((id) => SET.includes(id));
  const places = pieces.map((id) => owned.indexOf(id));
  return {
    group: early ? (taken.includes(24) ? 'wszystkie 24 okienka' : '23 okienka, 24. jeszcze czeka') : 'opuszczony dzień',
    order: pieces.map((id) => LETTER[id]).join('') || 'nic',
    together: places.every((place, index) => index === 0 || place === places[index - 1] + 1),
    last: places.length > 0 && places.at(-1) === owned.length - 1,
  };
});
for (const group of ['wszystkie 24 okienka', '23 okienka, 24. jeszcze czeka', 'opuszczony dzień']) {
  const those = people.filter((one) => one.group === group);
  console.log(`\n${group}: ${few(those.length)}`);
  const count = {};
  for (const one of those) {
    const key = `${one.order}${one.order.length > 1 ? (one.together ? ' obok siebie' : ' rozdzielone') : ''}${one.order === 'nic' ? '' : one.last ? ', na końcu listy' : ', po nich inne'}`;
    count[key] = (count[key] ?? 0) + 1;
  }
  for (const [key, n] of Object.entries(count).sort((a, b) => b[1] - a[1])) console.log(`  ${key}: ${few(n)}`);
}
