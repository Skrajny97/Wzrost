// How quickly the guardians of the Podbój fall in the live game (the author,
// 27.12.2026, of what the new balance does to the rest of the game): for the
// bars the guilds began on free territories, how many of their members struck
// and how many attacks it took till the guardian fell, and how much of the bar
// one attack takes. Before 0.8.91 and since. The repository and its logs are
// public: medians and quartiles over at least eight bars, no guild, no name,
// no id. Run by .github/workflows/evening-census.yml, `what` "guards".

const HOUR = 3600000;
const DAY = 24 * HOUR;
const LEAST = 3;
const option = (name, fallback) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : fallback);

function stop(error) {
  const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
  console.log(`stopped: ${error?.name ?? 'error'} at ${places.slice(0, 5).join(', ') || 'an unknown place'}`);
  process.exit(1);
}
process.on('uncaughtException', stop);
process.on('unhandledRejection', stop);


async function openDatabase() {
  const file = option('file', null);
  if (file) {
    const { DatabaseSync } = await import('node:sqlite');
    const local = new DatabaseSync(file, { readOnly: true });
    return async (sql, params) => local.prepare(sql).all(...params);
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
  return async (sql, params) => (await ask(`/d1/database/${base}/query`, { method: 'POST', body: JSON.stringify({ sql, params }) }))?.result?.[0]?.results ?? [];
}

const query = await openDatabase();
const select = async (sql, params = []) => {
  if (!/^\s*SELECT\b/i.test(sql) || sql.includes(';')) throw new Error('only SELECT');
  return query(sql, params);
};

const now = Number(option('now', Date.now()));
// The Polish winter's day (UTC+1) and the week's Monday, as the server keys them.
const dayOf = (at) => new Date(at + HOUR).toISOString().slice(0, 10);
const today = dayOf(now);
const midnight = Math.floor((now + HOUR) / DAY) * DAY - HOUR;
const weekday = (new Date(now + HOUR).getUTCDay() + 6) % 7;
const week = dayOf(now - weekday * DAY);
const one = async (sql, params = []) => (await select(sql, params))[0] ?? {};
const few = (n) => (n > 0 && n < LEAST ? `<${LEAST}` : String(n ?? 0));
const share = (part, whole) => (whole >= LEAST ? `${Math.round((100 * part) / whole)}%` : '-');


const { conquest } = JSON.parse(await (await import('node:fs/promises')).readFile(new URL('../data/guilds.json', import.meta.url), 'utf8'));
const kinds = Object.fromEntries(conquest.kinds.map((kind) => [kind.id, kind]));
const BARS = 8;
const quantile = (values, part) => {
  const sorted = [...values].sort((one, other) => one - other);
  const at = (sorted.length - 1) * part;
  const low = Math.floor(at);
  return sorted[low] + (sorted[Math.min(low + 1, sorted.length - 1)] - sorted[low]) * (at - low);
};
const spread = (values, digits = 0) => (values.length < BARS ? 'za mało' : [0.25, 0.5, 0.75].map((part) => quantile(values, part).toFixed(digits)).join(' / '));
// 0.8.69 changed how hard everybody hits; 0.8.91 the balance of the forms, the HP and the blows.
const HARDER = Date.parse('2026-12-27T13:00:00Z');
const TIMES = [
  ['od 0.8.69 do 0.8.90', Date.parse('2026-12-24T12:32:00Z'), Date.parse('2026-12-27T09:10:00Z')],
  ['od 0.8.91 do 0.8.94', Date.parse('2026-12-27T09:10:00Z'), HARDER],
  ['od 0.8.95 (strażnicy mocniejsi)', HARDER, now + 1],
];
// A bar goes with its tenure, but its attacks stay, and their damage sums up
// to it. The guardian fell to the guild that held the territory from its last
// blow on.
const struck = await select(
  `SELECT t.kind, t.copy, a.territory_id AS territory, a.tenure, a.guild_id AS guild, MIN(a.at) AS first, MAX(a.at) AS last,
     COUNT(*) AS attacks, COUNT(DISTINCT a.character_id) AS people, SUM(a.damage) AS most, MAX(a.damage) AS top
   FROM conquest_attacks a JOIN conquest_territories t ON t.id = a.territory_id
   WHERE a.at >= ? AND a.kind IN ('strike', 'undercut') AND a.defender_id IS NULL GROUP BY a.territory_id, a.tenure, a.guild_id`,
  [TIMES[0][1]],
);
// The holds ended, of their members' chests; a taking's or an attack's loot (since 0.8.124)
// is a row of one moment there.
const holds = [
  ...(await select('SELECT kind, copy, guild_id AS guild, held_from AS since FROM conquest_chests WHERE held_from >= ? AND held_to > held_from GROUP BY kind, copy, guild_id, held_from', [TIMES[0][1]])),
  ...(await select('SELECT kind, copy, guild_id AS guild, since FROM conquest_territories WHERE guild_id IS NOT NULL')),
];
const held = new Set(holds.map((hold) => `${hold.kind}:${hold.copy}:${hold.guild}:${Math.round(hold.since / 1000)}`));
const active = Object.fromEntries(
  (
    await select(
      `SELECT m.guild_id AS guild, COUNT(*) AS members, AVG(c.level) AS level FROM guild_members m JOIN characters c ON c.id = m.character_id JOIN users u ON u.id = c.user_id
       WHERE COALESCE(u.seen_at, 0) >= ? GROUP BY m.guild_id`,
      [now - conquest.activeDays * DAY],
    )
  ).map((one) => [one.guild, one]),
);
const bars = struck.map((bar) => ({
  ...bar,
  begun: bar.first,
  members: active[bar.guild]?.members ?? 0,
  level: active[bar.guild]?.level ?? 0,
  hp: [-1, 0, 1].some((off) => held.has(`${bar.kind}:${bar.copy}:${bar.guild}:${Math.round(bar.last / 1000) + off}`)) ? 0 : 1,
}));
console.log(`== Strażnicy Podboju (stan na ${new Date(now).toISOString().slice(0, 16)}Z), pasków: ${few(bars.length)}`);
console.log('kwartyle: dolny / środkowy / górny');
for (const [name, from, to] of TIMES) {
  const mine = bars.filter((bar) => bar.begun >= from && bar.begun < to && bar.attacks > 0);
  console.log(`\n${name}: zaczętych ${few(mine.length)}`);
  for (const size of [...new Set(conquest.kinds.map((kind) => kind.attacks))].sort((one, other) => one - other)) {
    const of = mine.filter((bar) => kinds[bar.kind]?.attacks === size);
    const fallen = of.filter((bar) => bar.hp <= 0);
    console.log(`  strażnik za ${size} typowe ataki na osobę (${conquest.kinds.filter((kind) => kind.attacks === size).map((kind) => kind.name).join(', ')}): pasków ${few(of.length)}, padł ${share(fallen.length, of.length)}`);
    if (fallen.length < BARS) continue;
    console.log(`    aktywnych w gildii (dziś): ${spread(fallen.map((bar) => bar.members))}`);
    console.log(`    ilu członków uderzyło, zanim padł: ${spread(fallen.map((bar) => bar.people))}`);
    console.log(`    to część aktywnych: ${spread(fallen.map((bar) => (100 * bar.people) / Math.max(1, bar.members)))}%`);
    console.log(`    ile ataków: ${spread(fallen.map((bar) => bar.attacks))}`);
    console.log(`    minut od pierwszego do ostatniego ataku: ${spread(fallen.map((bar) => (bar.last - bar.first) / 60000))}`);
    console.log(`    część paska jednym atakiem: ${spread(fallen.map((bar) => 100 / bar.attacks), 1)}%, najmocniejszym: ${spread(fallen.map((bar) => (100 * bar.top) / Math.max(1, bar.most)), 1)}%`);
  }
  const levels = [[1, 99], [100, 199], [200, 999]];
  for (const [low, high] of levels) {
    const fallen = mine.filter((bar) => bar.level >= low && bar.level <= high && bar.hp <= 0);
    if (fallen.length < BARS) continue;
    console.log(`  średni poziom gildii ${low}–${high}: padło ${few(fallen.length)}, ataków ${spread(fallen.map((bar) => bar.attacks))}, osób ${spread(fallen.map((bar) => bar.people))}, aktywnych ${spread(fallen.map((bar) => bar.members))}`);
  }
}

// What one attack takes of the bars that stand now, so how many of them a whole bar is; and
// the same for a territory another guild holds: the three bars of its defenders, players
// (the author, 29.12.2026: „Strażnicy Podboju nie mogą być tak silni, skoro graczy tak
// łatwo tłuc”).
const standing = await select(
  `SELECT b.max_hp AS full, b.hp, b.members, t.kind, COUNT(a.id) AS attacks, SUM(a.damage) AS damage, COUNT(DISTINCT a.character_id) AS people
   FROM conquest_bars b JOIN conquest_territories t ON t.id = b.territory_id
   JOIN conquest_attacks a ON a.territory_id = b.territory_id AND a.tenure = b.tenure AND a.guild_id = b.guild_id AND a.defender_id IS NULL AND a.kind IN ('strike', 'undercut')
   WHERE b.created_at >= ? GROUP BY b.territory_id, b.tenure, b.guild_id`,
  [HARDER],
);
console.log('\n== Paski strażników, które stoją (od 0.8.95)');
for (const size of [0.7, 1, 1.3]) {
  const of = standing.filter((bar) => kinds[bar.kind]?.attacks === size && bar.damage > 0);
  console.log(`  ${size}: pasków ${few(of.length)}, cały pasek to ataków ${spread(of.map((bar) => (bar.full * bar.attacks) / bar.damage))}; przy członkach ${spread(of.map((bar) => bar.members))}; uderzyło osób ${spread(of.map((bar) => bar.people))}; zbite ${spread(of.map((bar) => (100 * (bar.full - bar.hp)) / bar.full))}%`);
}
const duels = await select(
  `SELECT a.territory_id AS territory, a.tenure, a.guild_id AS guild, MIN(a.at) AS first, MAX(a.at) AS last, COUNT(*) AS attacks, COUNT(DISTINCT a.character_id) AS people,
     COUNT(DISTINCT a.defender_id) AS struck, t.kind, t.copy
   FROM conquest_attacks a JOIN conquest_territories t ON t.id = a.territory_id WHERE a.at >= ? AND a.defender_id IS NOT NULL AND a.kind IN ('strike', 'undercut') GROUP BY a.territory_id, a.tenure, a.guild_id`,
  [TIMES[0][1]],
);
for (const [name, from, to] of TIMES) {
  const mine = duels.filter((one) => one.first >= from && one.first < to);
  // The guild that emptied the last bar holds the territory from that blow on.
  const taken = mine.filter((one) => [-1, 0, 1].some((off) => held.has(`${one.kind}:${one.copy}:${one.guild}:${Math.round(one.last / 1000) + off}`)));
  console.log(`\n== Terytoria innych gildii, trzech obrońców-graczy, ${name}: zaczętych ${few(mine.length)}, zdobytych ${share(taken.length, mine.length)}`);
  console.log(`  ile ataków na zdobyte: ${spread(taken.map((one) => one.attacks))}; osób ${spread(taken.map((one) => one.people))}; aktywnych ${spread(taken.map((one) => active[one.guild]?.members ?? 0))}; minut ${spread(taken.map((one) => (one.last - one.first) / 60000))}`);
  for (const size of [0.7, 1, 1.3]) {
    const of = mine.filter((one) => kinds[one.kind]?.attacks === size);
    const won = of.filter((one) => taken.includes(one));
    console.log(`    ${size}: zaczętych ${few(of.length)}, zdobytych ${share(won.length, of.length)}, ataków ${spread(won.map((one) => one.attacks))}`);
  }
}

// How high the characters have climbed in both Wieże (the author, 29.12.2026: „Mieliśmy też od
// 1 stycznia zwiększyć zasięg Wież”): those in the game within the last 14 days, by class level;
// the highest is that of the third from the top, so nobody's own.
const climbers = await select(
  `SELECT c.class_level AS level, CAST(COALESCE(json_extract(c.towers, '$.best.solo'), 0) AS INTEGER) AS solo, CAST(COALESCE(json_extract(c.towers, '$.best.party'), 0) AS INTEGER) AS party
   FROM characters c JOIN users u ON u.id = c.user_id WHERE c.level >= 50 AND COALESCE(u.seen_at, 0) >= ?`,
  [now - 14 * DAY],
);
console.log('\n== Wieże: najwyższe zdobyte piętro postaci grających w ostatnich 14 dniach (kwartyle; trzecie od góry)');
for (const [low, high] of [[50, 999], [50, 99], [100, 199], [200, 299], [300, 999]]) {
  for (const tower of ['solo', 'party']) {
    const of = climbers.filter((one) => one.level >= low && one.level <= high && one[tower] > 0).map((one) => one[tower]).sort((one, other) => other - one);
    console.log(`  poziom klasy ${low}–${high > 900 ? '' : high}, ${tower === 'solo' ? 'Solo' : 'Przymierzy'}: postaci ${few(of.length)}, ${spread(of)}; trzecie od góry ${of.length >= BARS ? of[2] : '-'}`);
  }
}

// How high the items' main numbers were drawn (itemRoll, 0.8.103), and of how many the number
// lies out of the range of its base, so that their cards say nothing: a sample of the items.
{
  const engine = await import('../src/engine/index.js');
  const { content: game } = await import('../src/server/content.js');
  const content = game();
  const [{ top }] = await select('SELECT MAX(id) AS top FROM items');
  const sums = new Map();
  for (let part = 0; part < 12; part++) {
    const rows = await select('SELECT data FROM items WHERE id >= ? ORDER BY id LIMIT 500', [Math.floor((top * part) / 12)]);
    for (const { data } of rows) {
      const item = JSON.parse(data);
      const base = content.basesById[item.base];
      if (!base) continue;
      const key = base.bonus ? `Ranga od ${base.classLevel}. poziomu` : 'Ranga I';
      const sum = sums.get(key) ?? { from: base.classLevel ?? 0, all: 0, said: 0, share: 0 };
      sums.set(key, sum);
      const roll = engine.itemRoll(item, content);
      sum.all += 1;
      if (roll !== null) { sum.said += 1; sum.share += roll; }
    }
  }
  console.log('\n== Wylosowana wartość przedmiotów (próbka)');
  for (const [key, sum] of [...sums].sort((one, other) => one[1].from - other[1].from)) if (sum.all >= BARS) console.log(`  ${key}: przedmiotów ${sum.all}, w zakresie ${share(sum.said, sum.all)}, średnio ${sum.said ? Math.round((100 * sum.share) / sum.said) : '-'}% zakresu`);
}

// Whether „Autorski Wgląd” can be bought now: how many more payments of it fit in the limit
// of this quarter, only as „brak”, „1–9” or „10 i więcej”, never a sum (0.8.103).
{
  const { quarterAt } = await import('../src/engine/payments.js');
  const { readFileSync } = await import('node:fs');
  const read = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
  const [limits, insight] = [read('payments'), read('insight')];
  const quarter = quarterAt(now, limits);
  const [{ taken }] = await select(
    "SELECT COALESCE(SUM(price - CASE status WHEN 'refunded' THEN COALESCE(refund_amount, price) ELSE 0 END), 0) AS taken FROM purchases WHERE sandbox = 0 AND ((status IN ('paid', 'refunding', 'refunded') AND paid_at >= ?) OR (status IN ('pending', 'failed') AND created_at >= ? AND created_at > ?))",
    [quarter.startsAt, quarter.startsAt, now - limits.pendingHours * 3600000],
  );
  const room = Math.floor((limits.quarterLimit - taken) / insight.price);
  console.log(`\n== Autorski Wgląd: miejsce w limicie tego kwartału na kolejne płatności: ${room < 1 ? 'brak' : room < 10 ? '1–9' : '10 i więcej'}`);
}
