// Who takes part in the Oblężenia (the author, 30.12.2026: „Gracze nie mają z tego modułu za
// wiele benefitów, olewają często ten moduł … tak naprawdę całkowicie prawie losowy”): how many
// guilds and members gave an order, how often, how much of it was given again by itself, and
// how often more people meant more rings; beside the guild's other modules of the same days.
// The repository and its logs are public: sums over all guilds only, groups of at least 3, no
// name, no id. Run by .github/workflows/evening-census.yml, `what` "sieges".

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

const now = Date.now();
const pct = (part, all) => (all > 0 ? `${Math.round((100 * part) / all)}%` : '–');
const few = (n) => (n > 0 && n < LEAST ? '<3' : `${n}`);
const middle = (list) => { const l = [...list].sort((a, b) => a - b); return l.length ? l[Math.floor(l.length / 2)] : 0; };
const quarter = (list, q) => { const l = [...list].sort((a, b) => a - b); return l.length ? l[Math.min(l.length - 1, Math.floor(l.length * q))] : 0; };
const members = await select('SELECT m.guild_id AS guild, m.character_id AS id, c.level AS level, COALESCE(c.seen_at, 0) AS seen, m.joined_at AS joined FROM guild_members m JOIN characters c ON c.id = m.character_id');
const active = members.filter((one) => one.seen >= now - 7 * DAY);
const guilds = Map.groupBy(active, (one) => one.guild);
console.log(`== gildie: ${new Set(members.map((one) => one.guild)).size}, w tym z kimś czynnym w 7 dni ${guilds.size}; czynnych członków ${active.length} z ${members.length}; na gildię: połowa ma ${middle([...guilds.values()].map((l) => l.length))}, trzy czwarte najwyżej ${quarter([...guilds.values()].map((l) => l.length), 0.75)}`);
const sieges = await select('SELECT id, week, phase, attacker_id AS a, defender_id AS d, starts_at AS start, turns, turn, result, rings_taken AS taken, ended_at AS ended FROM guild_sieges');
const orders = await select('SELECT siege_id AS siege, turn, character_id AS id, guild_id AS guild, side, way, at FROM guild_siege_orders');
const repeats = await select('SELECT siege_id AS siege, character_id AS id FROM guild_siege_repeats');
for (const week of [...new Set(sieges.map((one) => one.week))].sort()) {
  const own = sieges.filter((one) => one.week === week);
  const ids = new Set(own.map((one) => one.id));
  const given = orders.filter((one) => ids.has(one.siege));
  const who = Map.groupBy(given, (one) => one.id);
  const byGuild = Map.groupBy(given, (one) => one.guild);
  const drawn = new Set(own.flatMap((one) => [one.a, one.d]));
  const done = own.filter((one) => one.ended !== null);
  console.log(`== tydzień ${week}: gildii ${drawn.size}, oblężeń ${own.length}, zakończonych ${done.length}`);
  console.log(`  gildie, w których ktokolwiek wydał rozkaz: ${few(byGuild.size)} (${pct(byGuild.size, drawn.size)}); ludzi z rozkazem ${few(who.size)}, czyli ${pct(who.size, active.length)} czynnych członków gildii`);
  const heads = [...byGuild.values()].map((list) => new Set(list.map((one) => one.id)).size);
  console.log(`  ilu ludzi z rozkazem na gildię (tam, gdzie ktoś był): 1–2: ${few(heads.filter((n) => n <= 2).length)}, 3–5: ${few(heads.filter((n) => n >= 3 && n <= 5).length)}, 6–10: ${few(heads.filter((n) => n >= 6 && n <= 10).length)}, ponad 10: ${few(heads.filter((n) => n > 10).length)}`);
  const turns = [...who.values()].map((list) => list.length);
  const most = middle(own.map((one) => one.turns)) * 2;
  if (turns.length >= LEAST) console.log(`  rozkazów na człowieka w tygodniu (najwięcej ${most}): połowa wydała najwyżej ${middle(turns)}, trzy czwarte najwyżej ${quarter(turns, 0.75)}; tylko jeden rozkaz: ${pct(turns.filter((n) => n === 1).length, turns.length)}`);
  const again = new Set(repeats.filter((one) => ids.has(one.siege)).map((one) => one.id));
  // Orders given again by the server share one moment with others of the same siege and turn.
  const same = Map.groupBy(given, (one) => `${one.siege}:${one.turn}:${one.at}`);
  const alone = [...same.values()].filter((list) => list.length > 1).reduce((sum, list) => sum + list.length, 0);
  console.log(`  „Powtarzaj mój rozkaz” włączyło ${few(again.size)} ludzi (${pct(again.size, who.size)}); rozkazów powtórzonych razem przez serwer co najmniej ${pct(alone, given.length)}`);
  const ways = Object.entries(Object.groupBy(given, (one) => one.way)).map(([way, list]) => `${way} ${pct(list.length, given.length)}`);
  console.log(`  rozkazy: ${given.length}; ${ways.join(', ')}`);
  // More orders, more rings?
  const told = done.map((one) => { const mine = given.filter((x) => x.siege === one.id); const at = mine.filter((x) => x.side === 'attack' || x.guild === one.a).length; return { attack: at, defend: mine.length - at, taken: one.taken ?? 0 }; });
  const rings = [0, 1, 2, 3].map((n) => `${n}: ${few(told.filter((one) => one.taken === n).length)}`);
  console.log(`  zdobyte kręgi: ${rings.join(', ')}`);
  for (const [name, list] of [['nikt po żadnej stronie', told.filter((x) => x.attack + x.defend === 0)], ['tylko atak', told.filter((x) => x.attack > 0 && x.defend === 0)], ['tylko obrona', told.filter((x) => x.attack === 0 && x.defend > 0)], ['obie, więcej rozkazów ataku', told.filter((x) => x.attack > x.defend && x.defend > 0)], ['obie, więcej rozkazów obrony', told.filter((x) => x.defend >= x.attack && x.attack > 0)]]) {
    if (list.length > 0) console.log(`  ${name}: oblężeń ${few(list.length)}${list.length >= LEAST ? `, średnio zdobytych kręgów ${(list.reduce((sum, x) => sum + x.taken, 0) / list.length).toFixed(1)}` : ''}`);
  }
}
const week = now - 7 * DAY;
const count = async (sql) => (await select(sql, [week]))[0]?.n ?? 0;
const [den, land, gate] = [
  await count('SELECT COUNT(DISTINCT character_id) AS n FROM guild_expedition_hits WHERE created_at > ?').catch(() => null),
  await count('SELECT COUNT(DISTINCT character_id) AS n FROM conquest_attacks WHERE at > ?').catch(() => null),
  await count('SELECT COUNT(DISTINCT m.character_id) AS n FROM guild_five_members m JOIN guild_fives f ON f.id = m.five_id WHERE f.created_at > ?').catch(() => null),
];
console.log(`== dla porównania, ludzi z udziałem w 7 dni: Leże Bestii ${den ?? '?'} (${pct(den, active.length)}), Podbój ${land ?? '?'} (${pct(land, active.length)}), Brama Wypraw ${gate ?? '?'} (${pct(gate, active.length)})`);
