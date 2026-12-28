// How much is written in the live game's public chat, what the reports and the silences do
// there, and how many accounts the rank "weteran" is for (the author, 28.12.2026). Only
// reading. The repository is public, so it prints counts alone, a group under 3 as "<3":
// no name, no id, no word of a message. Run by .github/workflows/evening-census.yml
// (what: chat), or by hand with the variables.
//
//   node tools/chat-census.mjs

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

const few = (count) => (count > 0 && count < 3 ? '<3' : String(count ?? '?'));
const DAY = 86400000;
const now = Date.now();
const one = async (text, params) => (await sql(text, params))?.[0] ?? {};

console.log(`== Czat w liczbach (stan na ${new Date(now).toISOString().slice(0, 16)}Z)`);
const PUBLIC = "(m.channel IN ('global', 'trade', 'english') OR m.channel LIKE 'news:%')";
for (const [name, where] of [['Globalny', "m.channel = 'global'"], ['Wymiana', "m.channel = 'trade'"], ['English', "m.channel = 'english'"], ['komentarze', "m.channel LIKE 'news:%'"]]) {
  const row = await one(`SELECT COUNT(*) AS kept, MIN(m.created_at) AS first, SUM(m.created_at >= ?) AS day FROM chat_messages m WHERE ${where} AND m.system = 0`, [now - DAY]);
  const days = row.first ? (now - row.first) / DAY : 0;
  console.log(`  ${name}: w bazie ${few(row.kept)}, najstarsza sprzed ${days.toFixed(1)} dnia, z ostatniej doby ${few(row.day)}, średnio ${days > 0 ? Math.round(row.kept / days) : 0} dziennie`);
}
const all = await one('SELECT MAX(id) AS last, (SELECT MIN(id) FROM chat_messages WHERE created_at >= ?) AS first FROM chat_messages', [now - DAY]);
console.log(`  wszystkich wiadomości w ostatniej dobie, z prywatnymi i gildii: około ${all.first ? all.last - all.first + 1 : 0}`);
const length = await one(`SELECT ROUND(AVG(LENGTH(m.text))) AS signs FROM chat_messages m WHERE ${PUBLIC} AND m.system = 0`);
console.log(`  średnia długość wiadomości publicznej: ${length.signs} znaków`);
const night = await one(
  `SELECT COUNT(*) AS written, SUM(m.hidden_at IS NOT NULL AND m.deleted_at IS NULL) AS down, SUM(m.deleted_at IS NOT NULL) AS own,
     SUM(EXISTS (SELECT 1 FROM chat_reports r WHERE r.message_id = m.id)) AS reported
   FROM chat_messages m WHERE m.channel = 'global' AND m.system = 0 AND m.created_at >= ? AND m.created_at < ?`,
  [Date.parse('2026-12-27T21:00:00Z'), Date.parse('2026-12-28T07:00:00Z')],
);
console.log(`  noc 27/28.12 (22-8 w Polsce), Globalny: zostało w bazie ${few(night.written)}, zgłoszonych ${few(night.reported)}, zdjętych ${few(night.down)}, usuniętych przez autora wpisu ${few(night.own)}`);
const reports = await one('SELECT COUNT(*) AS week, SUM(created_at >= ?) AS day, SUM(closed_at IS NULL) AS open FROM chat_reports WHERE created_at >= ?', [now - DAY, now - 7 * DAY]);
console.log(`  zgłoszenia: z tygodnia ${few(reports.week)}, z doby ${few(reports.day)}, czekające ${few(reports.open)}`);
const ranks = await one('SELECT SUM(chat_moderator = 1) AS moderators, SUM(chat_moderator = 1 AND seen_at >= ?) AS active, SUM(chat_muted_until > ?) AS silent FROM users', [now - 7 * DAY, now]);
console.log(`  moderatorów ${few(ranks.moderators)}, z nich w grze w ostatnim tygodniu ${few(ranks.active)}; kont z wyciszonym czatem ${few(ranks.silent)}`);
const old = Date.parse('2026-11-19T23:00:00Z');
const veterans = await one(
  `SELECT COUNT(*) AS made, SUM(seen_at >= ?) AS week, SUM(seen_at >= ?) AS fortnight FROM users u
   WHERE created_at < ? AND EXISTS (SELECT 1 FROM characters c WHERE c.user_id = u.id)`,
  [now - 7 * DAY, now - 14 * DAY, old],
);
const active = await one('SELECT COUNT(*) AS week FROM users WHERE seen_at >= ?', [now - 7 * DAY]);
console.log(`  weterani: kont z postacią założonych do 19.11 jest ${few(veterans.made)}, w grze w ostatnich 7 dniach ${few(veterans.week)} (w 14 dniach ${few(veterans.fortnight)}); wszystkich kont w grze w 7 dniach ${few(active.week)}`);
