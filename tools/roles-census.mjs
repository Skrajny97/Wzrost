// How many teams with a tank and a healer the guilds could build today (the
// author, 27.12.2026, of the map behind the Brama: „wyrusza tyle drużyn ile
// może i musi być uzdrowiciel i obrońca”), before that is built. By the class
// alone, and by the line of evolutions. The repository and its logs are
// public: sums over guilds only, a count of one or two as "<3", no guild, no
// name, no id. Run by .github/workflows/evening-census.yml, `what` "roles".
// Before the teams it counts who goes with whom on the explorations (3733,
// 27.12.2026): how many companions the characters of the last 7 days have by
// level, and with whom the explorations of the last day went. There a group
// of fewer than 8 is left out.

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

// The companions of the characters seen in the last 7 days, by their level:
// `hired` in the Kwatery, `going` those not told to stay there (two at most
// go on a trip). The database sums them up; nothing of one character leaves it.
const GROUP = 8;
const bandOf = (level) => {
  const width = level < 100 ? 10 : level < 200 ? 20 : 50;
  const from = Math.floor(level / width) * width;
  return [Math.max(1, from), from + width - 1];
};
const settled = "CASE WHEN json_valid(c.settlement) THEN c.settlement ELSE '{}' END";
const owners = await select(
  `SELECT level, hired, going, COUNT(*) AS n FROM (
     SELECT c.level AS level, COALESCE(json_array_length(${settled}, '$.companions'), 0) AS hired,
       (SELECT COUNT(*) FROM json_each(${settled}, '$.companions') AS j WHERE COALESCE(json_extract(j.value, '$.stays'), 0) = 0) AS going
     FROM characters c WHERE c.role = 'player' AND c.seen_at > ?
   ) GROUP BY level, hired, going`,
  [now - 7 * DAY],
);
const part = (rows, test, whole) => {
  const n = rows.filter(test).reduce((sum, row) => sum + row.n, 0);
  return n === 0 ? '0' : n < GROUP ? `<${GROUP}` : `${n} (${Math.round((100 * n) / whole)}%)`;
};
const banded = (rows, line) => {
  const bands = new Map();
  for (const row of rows) {
    const key = bandOf(row.level).join('–');
    bands.set(key, [...(bands.get(key) ?? []), row]);
  }
  for (const [key, list] of [...bands].sort((a, b) => parseInt(a[0], 10) - parseInt(b[0], 10))) {
    const whole = list.reduce((sum, row) => sum + row.n, 0);
    console.log(whole < GROUP ? `  ${key}: mniej niż ${GROUP}` : `  ${key}: ${whole}, ${line(list, whole)}`);
  }
};
const total = owners.reduce((sum, row) => sum + row.n, 0);
console.log(`Towarzysze postaci, które grały w ostatnich 7 dniach (${total}), według poziomu postaci:`);
banded(owners, (list, whole) => `na wyprawy idzie: nikt ${part(list, (row) => row.going === 0, whole)}, jeden ${part(list, (row) => row.going === 1, whole)}, dwóch ${part(list, (row) => row.going >= 2, whole)}; zwerbowani: nikt ${part(list, (row) => row.hired === 0, whole)}, jeden ${part(list, (row) => row.hired === 1, whole)}, dwóch i więcej ${part(list, (row) => row.hired >= 2, whole)}`);
// With whom the explorations under way or waiting for their report went.
const went = await select(
  `SELECT c.level AS level, COALESCE(json_array_length(a.options, '$.companions'), 0) AS companions, COALESCE(json_array_length(a.options, '$.party.roster'), 0) AS party,
     CASE WHEN COALESCE(json_extract(a.options, '$.party.hell'), json_extract(a.options, '$.hell'), 0) = 1 THEN 'hell'
       WHEN COALESCE(json_extract(a.options, '$.party.hard'), json_extract(a.options, '$.hard'), 0) = 1 THEN 'hard' ELSE 'plain' END AS way, COUNT(*) AS n
   FROM activities a JOIN characters c ON c.id = a.character_id WHERE a.kind = 'hunt' AND c.role = 'player' AND a.started_at > ? GROUP BY 1, 2, 3, 4`,
  [now - DAY],
);
const WITH = [
  ['samotnie', (row) => row.party < 2 && row.companions === 0],
  ['z jednym towarzyszem', (row) => row.party < 2 && row.companions === 1],
  ['z dwoma towarzyszami', (row) => row.party < 2 && row.companions >= 2],
  ['w Przymierzu we dwoje', (row) => row.party === 2],
  ['w Przymierzu we troje', (row) => row.party >= 3],
];
const trips = went.reduce((sum, row) => sum + row.n, 0);
console.log(`Wyprawy z ostatniej doby, w drodze albo czekające na raport (${trips}):`);
for (const [name, test] of WITH) {
  const list = went.filter(test);
  const whole = list.reduce((sum, row) => sum + row.n, 0);
  console.log(whole < GROUP ? `  ${name}: mniej niż ${GROUP}` : `  ${name}: ${whole} (${Math.round((100 * whole) / trips)}%); Zwykłe ${part(list, (row) => row.way === 'plain', whole)}, Trudne ${part(list, (row) => row.way === 'hard', whole)}, Piekielne ${part(list, (row) => row.way === 'hell', whole)}`);
}
console.log('Te same wyprawy według poziomu postaci:');
banded(went, (list, whole) => WITH.map(([name, test]) => `${name} ${part(list, test, whole)}`).join(', '));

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

// The roles by the line of evolutions in the teams of the Brama Wypraw (the
// author, 28.12.2026: „Ścieżka Egzorcysty w bramach wypraw nie powinna mieć roli
// healera”): in how many teams nobody else would heal, and the same asked of the
// Wojownicy who are no Strażnik.
{
  const { readFileSync } = await import('node:fs');
  const { evolutions } = JSON.parse(readFileSync(new URL('../data/evolutions.json', import.meta.url), 'utf8'));
  const byId = new Map(evolutions.map((form) => [form.id, form]));
  const firstOf = (id) => {
    let form = byId.get(id);
    while (form?.from) form = byId.get(form.from);
    return form?.id ?? 'none';
  };
  const seated = (await select('SELECT m.team_id AS team, c.class_id AS class, c.evolution AS form FROM guild_team_members m JOIN characters c ON c.id = m.character_id')).map((row) => ({ ...row, line: firstOf(row.form) }));
  const teams = Object.values(Object.groupBy(seated, (row) => row.team));
  const of = (test) => few(teams.filter(test).length);
  console.log('');
  console.log(`role w drużynach Bramy: drużyn ${few(teams.length)}, osób ${few(seated.length)}`);
  for (const [name, cls, lines] of [['Kleryk', 'cleric', ['healer', 'priest', 'none']], ['Wojownik', 'warrior', ['guardian', 'none']]]) {
    const has = (team) => team.some((row) => row.class === cls);
    console.log(`  ${name}: drużyn z nim ${of(has)}, z nich bez ${name === 'Kleryk' ? 'leczącego (sam Inkwizytor)' : 'chroniącego (sam Barbarzyńca albo Gladiator)'}: ${of((team) => has(team) && !team.some((row) => row.class === cls && lines.includes(row.line)))}`);
  }
  const both = (heals, guards) => of((team) => team.some((row) => row.class === 'cleric' && heals.includes(row.line)) && team.some((row) => row.class === 'warrior' && guards.includes(row.line)));
  const [allHeal, allGuard] = [['healer', 'priest', 'inquisitor', 'none'], ['guardian', 'barbarian', 'gladiator', 'none']];
  console.log(`  z obrońcą i uzdrowicielem: dziś ${both(allHeal, allGuard)}, bez Inkwizytora ${both(['healer', 'priest', 'none'], allGuard)}, a gdyby obrońcą był tylko Strażnik ${both(['healer', 'priest', 'none'], ['guardian', 'none'])}`);
  const members = (await select("SELECT g.guild_id AS guild, c.class_id AS class, c.evolution AS form FROM guild_members g JOIN characters c ON c.id = g.character_id WHERE c.role = 'player' AND c.seen_at > ? AND c.level >= 30", [now - 7 * DAY])).map((row) => ({ ...row, line: firstOf(row.form) }));
  const guilds = Object.values(Object.groupBy(members, (row) => row.guild)).filter((list) => list.length >= 3);
  const lineWords = (cls) => Object.entries(Object.groupBy(members.filter((row) => row.class === cls), (row) => row.line)).map(([line, list]) => `${line === 'none' ? 'bez ewolucji' : byId.get(line).name} ${few(list.length)}`).join(', ');
  console.log(`  członkowie gildii od 30. poziomu z ostatnich 7 dni: Klerycy: ${lineWords('cleric')}; Wojownicy: ${lineWords('warrior')}`);
  const can = (heals, guards) => few(guilds.filter((list) => list.some((row) => row.class === 'cleric' && heals.includes(row.line)) && list.some((row) => row.class === 'warrior' && guards.includes(row.line))).length);
  console.log(`  gildii z co najmniej trzema takimi osobami ${few(guilds.length)}: z kompletem ról dziś ${can(allHeal, allGuard)}, bez Inkwizytora ${can(['healer', 'priest', 'none'], allGuard)}, z samym Strażnikiem jako obrońcą ${can(['healer', 'priest', 'none'], ['guardian', 'none'])}`);
}

// The teams by who is in them, by the rules in force from 29 December (the author,
// 28.12.2026: any five may set out, +50% with the roles, +100% with five classes, −25% for
// each repeated form): those there now, and those that set out since, with how many won.
{
  const { teamMakeup, teamsOn } = await import('../src/engine/index.js');
  const { content } = await import('../src/server/content.js');
  const game = teamsOn('2026-12-29', content());
  const kindOf = (people) => {
    const { by, penalty } = teamMakeup(people, game);
    return { kind: people.length < 5 ? (people.length < 2 ? 'jedna osoba' : 'od dwóch do czterech osób') : by === 'classes' ? 'pięć klas' : by === 'roles' ? 'z rolami' : 'inna piątka', penalty };
  };
  const KINDS = ['pięć klas', 'z rolami', 'inna piątka', 'od dwóch do czterech osób', 'jedna osoba'];
  const told = (list) => KINDS.map((kind) => [kind, list.filter((one) => one.kind === kind)]).filter(([, found]) => found.length > 0);
  const seats = await select('SELECT m.team_id AS team, c.class_id AS classId, c.evolution AS evolution FROM guild_team_members m JOIN characters c ON c.id = m.character_id');
  const now = Object.values(Object.groupBy(seats, (row) => row.team)).map(kindOf);
  console.log('');
  console.log(`drużyny Bramy według składu: ${told(now).map(([kind, found]) => `${kind} ${few(found.length)}`).join(', ')}; z Karą ${few(now.filter((one) => one.penalty > 0).length)}`);
  const went = (
    await select(
      "SELECT f.won AS won, f.state AS state, (SELECT json_group_array(json_object('classId', json_extract(one.value, '$.character.classId'), 'evolution', json_extract(one.value, '$.character.evolution'))) FROM json_each(f.crew) one) AS people FROM guild_fives f WHERE f.place > 999 AND f.day >= '2026-12-29' AND f.crew IS NOT NULL",
    )
  ).map((row) => ({ ...row, ...kindOf(JSON.parse(row.people)) }));
  const wonOf = (list) => {
    const home = list.filter((one) => one.state === 'home');
    return home.length < LEAST ? `wróciło ${few(home.length)}` : `wróciło ${home.length}, wygrało ${Math.round((100 * home.filter((one) => one.won === 1).length) / home.length)}%`;
  };
  console.log(`wyprawy drużyn od 29.12: ${few(went.length)}`);
  for (const [kind, found] of told(went)) console.log(`  ${kind}: ${few(found.length)}, ${wonOf(found)}; z Karą ${few(found.filter((one) => one.penalty > 0).length)}`);
}
