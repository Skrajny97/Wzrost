// The Podbój's map in counts (the author, 22.12.2026: one copy of every
// territory but two): how many guilds count for the copies, how many copies
// each kind has and should have, and for each copy its clock and how its
// holds followed one another in the last days, the guilds only as A, B, C.
// Only reading, with the deploy's Cloudflare token, the live database.
// The repository is public, so it prints no name and no id. Run as a step of
// .github/workflows/names-census.yml.
//
//   node tools/conquest-census.mjs

import { readFileSync } from 'node:fs';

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

const { conquest } = JSON.parse(readFileSync(new URL('../data/guilds.json', import.meta.url), 'utf8'));
const HOUR = 3600000;
const now = Date.now();
const [counted] = (await sql(
  `SELECT COUNT(*) AS n FROM (SELECT m.guild_id FROM guild_members m JOIN characters c ON c.id = m.character_id JOIN users u ON u.id = c.user_id
   WHERE COALESCE(u.seen_at, 0) >= ? GROUP BY m.guild_id HAVING COUNT(*) >= ?)`,
  [now - conquest.activeDays * 24 * HOUR, conquest.minActive],
)) ?? [{}];
const right = Math.max(1, Math.ceil((counted.n ?? 0) / conquest.guildsPerCopy));
console.log(`== Podbój (stan na ${new Date(now).toISOString().slice(0, 16)}Z): gildii z ${conquest.minActive} aktywnymi ${counted.n}, kopii powinno być ${right}`);
const lands = (await sql('SELECT id, kind, copy, tenure, guild_id, since, ends_at FROM conquest_territories ORDER BY kind, copy')) ?? [];
// A row of one moment is a taking's or an attack's loot (since 0.8.124), not a hold.
const holds = (await sql('SELECT kind, copy, guild_id, held_from, held_to FROM conquest_chests WHERE held_to > ? AND held_to > held_from GROUP BY kind, copy, guild_id, held_from ORDER BY held_from', [now - 120 * HOUR])) ?? [];
const hours = (ms) => (ms / HOUR).toFixed(1);
for (const kind of conquest.kinds) {
  const mine = lands.filter((land) => land.kind === kind.id);
  console.log(`  ${kind.name}: kopii ${mine.length}`);
  for (const land of mine) {
    const past = holds.filter((hold) => hold.kind === land.kind && hold.copy === land.copy);
    const letters = new Map();
    const letter = (id) => (letters.has(id) ? letters : letters.set(id, String.fromCharCode(65 + letters.size))).get(id);
    const line = past.map((hold) => `${letter(hold.guild_id)} ${hours(hold.held_to - hold.held_from)} h`).join(', ');
    console.log(`    nr ${land.copy}, władanie ${land.tenure}: ${land.guild_id === null ? 'wolne' : `zajęte przez ${letter(land.guild_id)} od ${hours(now - land.since)} h, wraca za ${hours(land.ends_at - now)} h`}${line ? ` | wcześniej (5 dni): ${line}` : ''}`);
  }
}
