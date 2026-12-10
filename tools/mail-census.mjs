// Whether the mails that confirm an account reach the players (a player's
// report, 10.12.2026: the confirmation mail does not come): of the
// accounts made with a password since e-mails are confirmed, how many
// confirmed their address and how soon, by the mail service the address
// is at (the big public ones by name, every other domain together) and by
// the day the account was made. Only reading, with the deploy's Cloudflare
// token, the live database.
// The repository is public, so it prints no address, no domain outside the
// big services, no name and no id: only counts and times.
// Run by .github/workflows/game-census.yml, or by hand with the variables.
//
//   node tools/mail-census.mjs

const token = String(process.env.CLOUDFLARE_API_TOKEN ?? '').trim();
const account = String(process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
if (!token || !account) {
  console.log('no Cloudflare token or account');
  process.exit(1);
}
const clean = (text) => String(text ?? '').replace(/[^\s@]+@[^\s@]+/g, '[e-mail]').replace(/\d{6,}/g, '[number]').slice(0, 600);
const pct = (part, whole) => (whole ? `${((100 * part) / whole).toFixed(0)}%` : '-');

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

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const now = Date.now();

// The big public mail services; every other domain is "inne", so that no
// small domain points at a player.
const SERVICES = {
  Gmail: ['gmail.com', 'googlemail.com'],
  'WP, o2': ['wp.pl', 'o2.pl', 'tlen.pl', 'go2.pl'],
  Onet: ['onet.pl', 'op.pl', 'vp.pl', 'onet.eu', 'poczta.onet.pl', 'autograf.pl', 'spoko.pl', 'buziaczek.pl', 'amorki.pl'],
  Interia: ['interia.pl', 'interia.eu', 'interia.com', 'poczta.fm'],
  Gazeta: ['gazeta.pl'],
  Outlook: ['outlook.com', 'hotmail.com', 'live.com', 'msn.com', 'outlook.pl', 'hotmail.pl'],
  iCloud: ['icloud.com', 'me.com', 'mac.com'],
  Yahoo: ['yahoo.com', 'yahoo.pl'],
  Proton: ['proton.me', 'protonmail.com', 'pm.me'],
};
const serviceOf = new Map(Object.entries(SERVICES).flatMap(([name, domains]) => domains.map((domain) => [domain, name])));
const service = (domain) => (domain === null ? 'bez adresu' : (serviceOf.get(domain) ?? 'inne'));
const ORDER = [...Object.keys(SERVICES), 'inne', 'bez adresu'];

const median = (values) => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
const minutes = (ms) => (ms === null ? '-' : ms < 90 * MINUTE ? `${Math.round(ms / MINUTE)} min` : `${(ms / (60 * MINUTE)).toFixed(1)} h`);

// Accounts that must confirm their e-mail (email_required) and have no
// Google, which confirms by itself. An account whose address went to an
// account made with Google (google.js) has no address now ("bez adresu").
const rows = await sql(
  `SELECT CASE WHEN email IS NULL THEN NULL ELSE lower(substr(email, instr(email, '@') + 1)) END AS domain,
     created_at AS made, email_confirmed_at AS confirmed
   FROM users WHERE email_required = 1 AND google_sub IS NULL`,
);
const accounts = rows.map((row) => ({ service: service(row.domain), made: row.made, confirmed: row.confirmed }));
const first = accounts.reduce((least, one) => Math.min(least, one.made), Infinity);
console.log(`== Konta z hasłem, które muszą potwierdzić e-mail (stan na ${new Date(now).toISOString().slice(0, 16)}Z)`);
console.log(`  od ${Number.isFinite(first) ? new Date(first).toISOString().slice(0, 10) : '-'}: ${accounts.length} kont`);
console.log('  poczta        wszystkie: kont potw. udział mediana    14 dni: kont potw. udział    3 dni: kont potw. udział');
const line = (name, group) => {
  const confirmed = group.filter((one) => one.confirmed !== null);
  const recent = (days) => {
    const within = group.filter((one) => one.made > now - days * DAY);
    const done = within.filter((one) => one.confirmed !== null).length;
    return `${String(within.length).padStart(5)} ${String(done).padStart(5)} ${pct(done, within.length).padStart(6)}`;
  };
  const wait = median(confirmed.map((one) => one.confirmed - one.made));
  console.log(
    `  ${name.padEnd(12)} ${String(group.length).padStart(11)} ${String(confirmed.length).padStart(5)} ${pct(confirmed.length, group.length).padStart(6)} ${minutes(wait).padStart(7)}   ${recent(14)}   ${recent(3)}`,
  );
};
for (const name of ORDER) {
  const group = accounts.filter((one) => one.service === name);
  if (group.length > 0) line(name, group);
}
line('razem', accounts);

console.log('== Dzień założenia konta (UTC), ostatnie 14 dni: kont, potwierdzonych, w tym w ciągu godziny, bez adresu');
const days = new Map();
for (const one of accounts.filter((each) => each.made > now - 14 * DAY)) {
  const day = new Date(one.made).toISOString().slice(0, 10);
  const counts = days.get(day) ?? { made: 0, confirmed: 0, hour: 0, gone: 0 };
  counts.made += 1;
  if (one.confirmed !== null) counts.confirmed += 1;
  if (one.confirmed !== null && one.confirmed - one.made < 60 * MINUTE) counts.hour += 1;
  if (one.service === 'bez adresu') counts.gone += 1;
  days.set(day, counts);
}
for (const [day, counts] of [...days].sort(([a], [b]) => a.localeCompare(b))) {
  console.log(`  ${day}  ${String(counts.made).padStart(4)}  ${String(counts.confirmed).padStart(4)}  ${String(counts.hour).padStart(4)}  ${String(counts.gone).padStart(4)}`);
}

// Links sent in the last day and not opened yet (a confirmed account's
// links are removed, email.js), by the service the link went to.
console.log('== Linki z ostatniej doby, wciąż nieotwarte: poczta, linków, kont');
const links = await sql(
  `SELECT lower(substr(email, instr(email, '@') + 1)) AS domain, COUNT(*) AS links, COUNT(DISTINCT user_id) AS users
   FROM email_links WHERE created_at > ? GROUP BY domain`,
  [now - DAY],
);
const waiting = new Map();
for (const row of links) {
  const name = service(row.domain);
  const counts = waiting.get(name) ?? { links: 0, users: 0 };
  counts.links += row.links;
  counts.users += row.users;
  waiting.set(name, counts);
}
for (const name of ORDER.filter((one) => waiting.has(one))) {
  const counts = waiting.get(name);
  console.log(`  ${name.padEnd(12)} ${String(counts.links).padStart(4)} ${String(counts.users).padStart(4)}`);
}
if (waiting.size === 0) console.log('  brak');
