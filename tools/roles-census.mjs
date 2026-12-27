// How many teams with a tank and a healer the guilds could build today (the
// author, 27.12.2026, of the map behind the Brama: „wyrusza tyle drużyn ile
// może i musi być uzdrowiciel i obrońca”), before that is built. By the class
// alone, and by the line of evolutions. The repository and its logs are
// public: sums over guilds only, a count of one or two as "<3", no guild, no
// name, no id. Run by .github/workflows/evening-census.yml, `what` "roles".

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

const { evolutions } = JSON.parse(await (await import('node:fs/promises')).readFile(new URL('../data/evolutions.json', import.meta.url), 'utf8'));
const byId = Object.fromEntries((Array.isArray(evolutions) ? evolutions : Object.values(evolutions)).map((form) => [form.id, form]));
const lineOf = (id) => {
  let form = byId[id];
  while (form?.from) form = byId[form.from];
  return form?.id ?? null;
};
// Who may stand where: by the class, or by the line taken at the first evolution (before it, by the class).
const RULES = {
  'według klasy': { tank: (one) => one.class === 'warrior', healer: (one) => one.class === 'cleric' },
  'według linii ewolucji': {
    tank: (one) => one.class === 'warrior' && (!one.line || one.line === 'guardian'),
    healer: (one) => one.class === 'cleric' && (!one.line || one.line === 'healer' || one.line === 'priest'),
  },
};
const members = (
  await select(
    "SELECT m.guild_id AS guild, c.class_id AS class, c.class_level AS level, c.evolution AS form FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE c.role IN ('player', 'aside') AND c.seen_at > ?",
    [now - 2 * DAY],
  )
).map((one) => ({ ...one, line: one.form ? lineOf(one.form) : null }));
const by = new Map();
for (const one of members) by.set(one.guild, [...(by.get(one.guild) ?? []), one]);
const all = [...by.values()].filter((list) => list.length >= 5);
console.log(`Gildie z co najmniej pięcioma grającymi (2 dni): ${few(all.length)}, w nich postaci ${all.flat().length}; wszystkich grających w gildiach ${members.length}`);
const people = all.flat();
for (const [name, test] of [
  ['Wojownik', (one) => one.class === 'warrior'], ['Kleryk', (one) => one.class === 'cleric'], ['Łucznik', (one) => one.class === 'archer'], ['Mag', (one) => one.class === 'mage'], ['Cień', (one) => one.class === 'shadow'],
  ['linia Strażnika', (one) => one.line === 'guardian'], ['linia Uzdrowiciela', (one) => one.line === 'healer'], ['linia Kapłana', (one) => one.line === 'priest'],
]) console.log(`  ${name}: ${share(people.filter(test).length, people.length)}`);
// The most teams of a guild: each healer takes the nearest free tank within the spread, then the three nearest others.
const near = (a, b) => Math.abs(a.level - b.level) <= (Math.min(a.level, b.level) > 100 ? 75 : 50);
function teamsOf(list, rule) {
  const free = new Set(list);
  const teams = [];
  for (const healer of list.filter(rule.healer).sort((a, b) => b.level - a.level)) {
    const tanks = [...free].filter((one) => one !== healer && rule.tank(one) && near(one, healer)).sort((a, b) => Math.abs(a.level - healer.level) - Math.abs(b.level - healer.level));
    if (tanks.length === 0) continue;
    const pair = [healer, tanks[0]];
    pair.forEach((one) => free.delete(one));
    teams.push(pair);
  }
  // The attackers: everyone left, the spare tanks and healers too, the nearest first.
  for (let seat = 0; seat < 3; seat++)
    for (const team of teams) {
      const next = [...free].filter((one) => team.every((mate) => near(one, mate))).sort((a, b) => Math.abs(a.level - team[0].level) - Math.abs(b.level - team[0].level))[0];
      if (next) {
        team.push(next);
        free.delete(next);
      }
    }
  return teams;
}
for (const [name, rule] of Object.entries(RULES)) {
  const made = all.map((list) => ({ list, teams: teamsOf(list, rule) }));
  const count = (test) => few(made.filter(test).length);
  const seated = made.reduce((sum, { teams }) => sum + teams.flat().length, 0);
  const full = made.reduce((sum, { teams }) => sum + teams.filter((team) => team.length === 5).length, 0);
  const every = made.reduce((sum, { teams }) => sum + teams.length, 0);
  console.log(`${name}: gildii bez drużyny ${count(({ teams }) => teams.length === 0)}, z jedną ${count(({ teams }) => teams.length === 1)}, z dwiema lub trzema ${count(({ teams }) => teams.length === 2 || teams.length === 3)}, z czterema i więcej ${count(({ teams }) => teams.length >= 4)}`);
  console.log(`  drużyn razem ${few(every)}, pełnych ${few(full)}; miejsce ma ${share(seated, people.length)} grających w tych gildiach`);
}
const small = [...by.values()].filter((list) => list.length < 5);
console.log(`Gildie z mniej niż pięcioma grającymi: ${few(small.length)}, w nich postaci ${few(small.flat().length)}`);
