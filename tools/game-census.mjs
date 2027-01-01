// How the live game is played, in sums (the author, 9.12.2026: a review of
// the game after the code review, with proposals of what to improve): how
// many characters play, how many new ones come back after their first day,
// at which levels the players stop, which parts of the game the active
// ones use and which classes they play. Only reading, with the deploy's
// Cloudflare token, the live database.
// The repository is public, so it prints no name, no id and nothing of a
// player: only counts, shares and levels in bands. A row of fewer than 3
// characters goes into one line with the other such rows, and a count of
// one or two inside a row shows as "<3".
// Run by .github/workflows/game-census.yml, and of server 1 (SERVER=1;
// tools/servers.mjs) by first-days.yml, or by hand with the variables.
//
//   node tools/game-census.mjs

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
const SERVER = process.env.SERVER || '0';
const NAME = SERVER === '0' ? 'wzrost' : `wzrost-s${SERVER}`;
const found = await cf(`/d1/database?name=${NAME}`);
const base = (found.answer?.result ?? []).find((one) => one.name === NAME);
if (!base) {
  console.log(`database not found: ${found.status} ${clean(JSON.stringify(found.answer?.errors ?? []))}`);
  // Another server may not be there yet.
  process.exit(SERVER !== '0' && found.status === 200 ? 0 : 1);
}
const sql = async (text, params = []) => {
  const read = await cf(`/d1/database/${base.uuid}/query`, { method: 'POST', body: JSON.stringify({ sql: text, params }) });
  if (read.status !== 200) {
    console.log(`  error ${read.status}: ${clean(JSON.stringify(read.answer?.errors ?? []))}`);
    return [];
  }
  return read.answer?.result?.[0]?.results ?? [];
};

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const now = Date.now();
const PLAYER = "c.role = 'player'";
const BAND = `CASE WHEN c.level < 5 THEN ' 1-4' WHEN c.level < 10 THEN ' 5-9' WHEN c.level < 20 THEN '10-19' WHEN c.level < 50 THEN '20-49'
  WHEN c.level < 100 THEN '50-99' WHEN c.level < 200 THEN '100-199' WHEN c.level < 300 THEN '200-299' WHEN c.level < 400 THEN '300-399' ELSE '400+' END`;
const LEAST = 3;
const few = (count) => (count > 0 && count < LEAST ? `<${LEAST}` : String(count ?? ''));
// The rows of at least LEAST characters (`size` is their count's column);
// the smaller ones only as one sum.
const grouped = (rows, size = 'n') => {
  const small = rows.filter((row) => (row[size] ?? 0) < LEAST);
  if (small.length > 0) console.log(`  (wiersze z mniej niż ${LEAST} postaciami: ${small.length}, razem postaci ${few(small.reduce((sum, row) => sum + (row[size] ?? 0), 0))})`);
  return rows.filter((row) => (row[size] ?? 0) >= LEAST);
};
// `counts`: the columns that count characters, beside the row's own size.
const table = (rows, columns, { size = 'n', counts = [] } = {}) => {
  for (const row of grouped(rows, size)) console.log(`  ${columns.map(([key, width]) => (counts.includes(key) ? few(row[key]) : String(row[key] ?? '')).padStart(width)).join('  ')}`);
};

console.log(`== Postacie (stan na ${new Date(now).toISOString().slice(0, 16)}Z)`);
const [all] = await sql(
  `SELECT COUNT(*) AS n, SUM(c.seen_at > ?) AS d1, SUM(c.seen_at > ?) AS d3, SUM(c.seen_at > ?) AS d7, SUM(c.seen_at > ?) AS d30,
     MIN(c.created_at) AS first FROM characters c WHERE ${PLAYER}`,
  [now - DAY, now - 3 * DAY, now - 7 * DAY, now - 30 * DAY],
);
if (all) {
  console.log(`  wszystkich: ${all.n}, pierwsza z ${new Date(all.first).toISOString().slice(0, 10)}`);
  console.log(`  byli w grze w ciągu: doby ${all.d1}, 3 dni ${all.d3}, 7 dni ${all.d7}, 30 dni ${all.d30}`);
}
// The same by account, as one person may play more characters than one.
const [people] = await sql(
  `SELECT COUNT(DISTINCT c.user_id) AS n, COUNT(DISTINCT CASE WHEN c.seen_at > ? THEN c.user_id END) AS d1, COUNT(DISTINCT CASE WHEN c.seen_at > ? THEN c.user_id END) AS d7,
     COUNT(DISTINCT CASE WHEN c.seen_at > ? THEN c.user_id END) AS d30 FROM characters c WHERE ${PLAYER}`,
  [now - DAY, now - 7 * DAY, now - 30 * DAY],
);
if (people) console.log(`  kont z postacią: ${people.n}; w grze w ciągu: doby ${people.d1}, 7 dni ${people.d7}, 30 dni ${people.d30}`);

console.log('\n== Nowe postacie wg tygodnia założenia: ile wróciło później (ostatnia wizyta co najmniej X po założeniu) i do jakiego poziomu doszły');
console.log('  tydzień od     nowe  >1 doba  >3 dni  >7 dni  poz.>=10  poz.>=30  poz.>=100');
const weeks = await sql(
  `SELECT date(c.created_at / 1000, 'unixepoch', 'weekday 1', '-7 days') AS week, COUNT(*) AS n,
     SUM(c.seen_at - c.created_at > ?) AS b1, SUM(c.seen_at - c.created_at > ?) AS b3, SUM(c.seen_at - c.created_at > ?) AS b7,
     SUM(c.level >= 10) AS l10, SUM(c.level >= 30) AS l30, SUM(c.level >= 100) AS l100
   FROM characters c WHERE ${PLAYER} GROUP BY week ORDER BY week`,
  [DAY, 3 * DAY, 7 * DAY],
);
for (const w of grouped(weeks)) {
  console.log(
    `  ${w.week}  ${String(w.n).padStart(5)}  ${pct(w.b1, w.n).padStart(7)}  ${pct(w.b3, w.n).padStart(6)}  ${pct(w.b7, w.n).padStart(6)}  ${pct(w.l10, w.n).padStart(8)}  ${pct(w.l30, w.n).padStart(8)}  ${pct(w.l100, w.n).padStart(9)}`,
  );
}

console.log('\n== Poziomy: wszyscy, aktywni (7 dni) i ci, którzy odeszli (założeni ponad 7 dni temu, nie było ich 7 dni)');
console.log('  poziom     wszyscy  aktywni  odeszli');
const bands = await sql(
  `SELECT ${BAND} AS band, COUNT(*) AS n, SUM(c.seen_at > ?) AS active, SUM(c.seen_at <= ? AND c.created_at <= ?) AS gone
   FROM characters c WHERE ${PLAYER} GROUP BY band ORDER BY MIN(c.level)`,
  [now - 7 * DAY, now - 7 * DAY, now - 7 * DAY],
);
table(bands, [['band', 8], ['n', 9], ['active', 8], ['gone', 8]], { counts: ['active', 'gone'] });

console.log('\n== Odeszli przed poziomem 10 (założeni ponad 3 dni temu, nie było ich 3 dni): jak długo grali i ile kart wprowadzenia przeszli');
const short = await sql(
  `SELECT CASE WHEN c.seen_at - c.created_at < ? THEN ' <10 min' WHEN c.seen_at - c.created_at < ? THEN '10-60 min'
     WHEN c.seen_at - c.created_at < ? THEN ' 1-24 h' ELSE ' >1 doba' END AS span,
     COUNT(*) AS n, ROUND(AVG(c.level), 1) AS level, ROUND(AVG(COALESCE(json_array_length(c.tutorial), 0)), 1) AS cards,
     SUM(c.tutorial IS NULL) AS skipped
   FROM characters c WHERE ${PLAYER} AND c.level < 10 AND c.created_at <= ? AND c.seen_at <= ?
   GROUP BY span ORDER BY MIN(c.seen_at - c.created_at)`,
  [10 * 60000, HOUR, DAY, now - 3 * DAY, now - 3 * DAY],
);
console.log('  czas gry   ilu  śr. poziom  śr. kart wprowadzenia  bez wprowadzenia');
table(short, [['span', 9], ['n', 5], ['level', 11], ['cards', 22], ['skipped', 17]], { counts: ['skipped'] });

console.log('\n== Ostatnia przeczytana karta narratora tych, którzy odeszli przed poziomem 10,, i co zostawili w toku');
const lastCards = await sql(
  `SELECT json_extract(c.tutorial, '$[#-1]') AS card, COUNT(*) AS n, ROUND(AVG(c.level), 1) AS level
   FROM characters c WHERE ${PLAYER} AND c.level < 10 AND c.created_at <= ? AND c.seen_at <= ? AND c.tutorial IS NOT NULL
   GROUP BY card ORDER BY n DESC LIMIT 20`,
  [now - 3 * DAY, now - 3 * DAY],
);
table(lastCards, [['card', 28], ['n', 5], ['level', 5]]);
const lastHunts = await sql(
  `SELECT COUNT(*) AS n, SUM(EXISTS (SELECT 1 FROM reports r WHERE r.character_id = c.id AND r.kind = 'hunt')) AS hunted,
     SUM(EXISTS (SELECT 1 FROM activities a WHERE a.character_id = c.id)) AS busy,
     SUM(EXISTS (SELECT 1 FROM activities a WHERE a.character_id = c.id AND a.ends_at <= c.seen_at)) AS ready
   FROM characters c WHERE ${PLAYER} AND c.level < 10 AND c.created_at <= ? AND c.seen_at <= ?`,
  [now - 3 * DAY, now - 3 * DAY],
);
for (const h of grouped(lastHunts)) {
  console.log(`  z ${h.n}: z raportem wyprawy ${few(h.hunted)}, z zajęciem w toku ${few(h.busy)} (z nich ${few(h.ready)} skończonym już przy ostatniej wizycie, nieodebranym)`);
}
const waits = await sql(
  `SELECT a.kind AS kind, a.minutes AS minutes, COUNT(*) AS n FROM activities a JOIN characters c ON c.id = a.character_id
   WHERE ${PLAYER} AND c.level < 10 AND c.created_at <= ? AND c.seen_at <= ? GROUP BY a.kind, a.minutes ORDER BY n DESC LIMIT 10`,
  [now - 3 * DAY, now - 3 * DAY],
);
console.log('  zajęcie w toku przy odejściu (rodzaj, minuty, ilu):');
table(waits, [['kind', 14], ['minutes', 7], ['n', 5]]);

console.log('\n== Klasy aktywnych (7 dni)');
const classes = await sql(
  `SELECT c.class_id AS cls, COUNT(*) AS n, ROUND(AVG(c.level)) AS level FROM characters c WHERE ${PLAYER} AND c.seen_at > ? GROUP BY cls ORDER BY n DESC`,
  [now - 7 * DAY],
);
table(classes, [['cls', 8], ['n', 6], ['level', 6]]);

console.log('\n== Co robią aktywni (7 dni), wg poziomu: ilu ma gildię, znajomych, ocenę Areny, partie kart w 7 dni, oferty na Targowisku w 7 dni, drużynę teraz');
const parts = await sql(
  `SELECT ${BAND} AS band, COUNT(*) AS n,
     SUM(EXISTS (SELECT 1 FROM guild_members g WHERE g.character_id = c.id)) AS guild,
     SUM(EXISTS (SELECT 1 FROM friends f WHERE f.accepted_at IS NOT NULL AND (f.character_id = c.id OR f.friend_id = c.id))) AS friends,
     SUM(EXISTS (SELECT 1 FROM arena_ratings a WHERE a.character_id = c.id AND a.fights > 0)) AS arena,
     SUM(EXISTS (SELECT 1 FROM card_matches m WHERE m.character_id = c.id AND m.created_at > ?)) AS cards,
     SUM(EXISTS (SELECT 1 FROM market_offers o WHERE o.seller_id = c.id AND o.created_at > ?)) AS market,
     SUM(EXISTS (SELECT 1 FROM party_members p WHERE p.character_id = c.id)) AS party
   FROM characters c WHERE ${PLAYER} AND c.seen_at > ? GROUP BY band ORDER BY MIN(c.level)`,
  [now - 7 * DAY, now - 7 * DAY, now - 7 * DAY],
);
console.log('  poziom     ilu  gildia  znajomi  Arena  karty  Targowisko  drużyna');
for (const p of grouped(parts)) {
  console.log(
    `  ${String(p.band).padStart(8)}  ${String(p.n).padStart(4)}  ${pct(p.guild, p.n).padStart(6)}  ${pct(p.friends, p.n).padStart(7)}  ${pct(p.arena, p.n).padStart(5)}  ${pct(p.cards, p.n).padStart(5)}  ${pct(p.market, p.n).padStart(10)}  ${pct(p.party, p.n).padStart(7)}`,
  );
}

console.log('\n== Raporty z ostatnich 7 dni wg rodzaju: ile postaci (raporty są przycinane do ostatnich, więc liczy się postacie, nie raporty)');
const kinds = await sql(
  `SELECT r.kind AS kind, COUNT(DISTINCT r.character_id) AS chars FROM reports r JOIN characters c ON c.id = r.character_id
   WHERE ${PLAYER} AND r.created_at > ? GROUP BY r.kind ORDER BY chars DESC`,
  [now - 7 * DAY],
);
table(kinds, [['kind', 14], ['chars', 6]], { size: 'chars' });

console.log('\n== Czym zajęte są postacie teraz');
const doing = await sql(
  `SELECT a.kind AS kind, COUNT(*) AS n, ROUND(AVG(a.minutes)) AS minutes FROM activities a JOIN characters c ON c.id = a.character_id WHERE ${PLAYER} GROUP BY a.kind ORDER BY n DESC`,
);
table(doing, [['kind', 14], ['n', 6], ['minutes', 7]]);

// The gold the active characters hold, by level (#546: the Pustelnik's price
// of a change of evolution grows with the character): the quartiles of each
// band of at least 5, rounded to two digits, nothing of any one character.
console.log('\n== Złoto aktywnych postaci (7 dni) wg poziomu: kwartyle zaokrąglone do dwóch cyfr, tylko przedziały z co najmniej 5 postaciami');
const golds = await sql(`SELECT ${BAND} AS band, c.gold AS gold FROM characters c WHERE ${PLAYER} AND c.seen_at > ?`, [now - 7 * DAY]);
const byBand = new Map();
for (const row of golds) byBand.set(row.band, [...(byBand.get(row.band) ?? []), Number(row.gold) || 0]);
const twoDigits = (value) => (value ? Number(value.toPrecision(2)) : 0);
const quartile = (sorted, share) => twoDigits(sorted[Math.min(sorted.length - 1, Math.floor(share * (sorted.length - 1)))]);
console.log('  poziom     ilu       25%       50%       75%');
for (const [band, list] of [...byBand].sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true }))) {
  if (list.length < 5) continue;
  const sorted = list.sort((a, b) => a - b);
  console.log(`  ${String(band).padStart(8)}  ${String(list.length).padStart(4)}  ${[0.25, 0.5, 0.75].map((share) => String(quartile(sorted, share)).padStart(8)).join('  ')}`);
}
