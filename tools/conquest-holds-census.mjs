// How long the guilds hold the territories of the Podbój and what the chests of those
// holds held, for a fairer loot of the short ones (a player, 30.12.2026: „nagrody za
// podbicie terenu w namiocie wojennym gildii potrafią być komiczne”, of 1,9 hours of the
// Ołtarz with one common material in the chest). Of the holds that ended in the last
// days (conquest_chests keeps each of them, a row a member; those of one moment are a
// taking's or an attack's loot, since 0.8.124): how long they were by the guild's active
// members, how many chests came of the short ones and what was in them till 0.8.124, how
// often two guilds take one territory from each other, how many people and attacks a
// taking needs (conquest_attacks) and how many a guild makes a day. And what the same
// holds would have given by the two proposals of 4032: a quarter of the day's loot for
// the taking, three times a guild's day at most and each time for another kind, the rest
// evenly by the hour, and two hours of loot for every attack, won or lost (A, in the game
// since 0.8.124, where the three a day are each member's own); beside it the player's
// own, where each next hour gives a tenth less (B, rejected). Nothing is changed by it.
// Only reading, with the deploy's Cloudflare token. The repository and its
// logs are public: sums over guilds alone, a count of one or two as "<3", a size with
// fewer than three guilds joins the next one, no guild, no name, no id. Run by
// .github/workflows/evening-census.yml, `what` "holds".
//
//   node tools/conquest-holds-census.mjs [--file <sqlite>] [--days 28] [--now <ms>]

import { readFileSync } from 'node:fs';

const HOUR = 3600000;
const DAY = 24 * HOUR;
const LEAST = 3;
// The least holds or chests a mean or a quartile is told of.
const MIN = 5;
const option = (name, fallback) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : fallback);
const NOW = Number(option('now', Date.now()));
const DAYS = Number(option('days', 28));
const FROM = NOW - DAYS * DAY;
// A chest is drawn as it opens: one opened from here on held the loot of today (#535,
// in the game from 0.8.37, 20.12.2026).
const LOOT_SINCE = Date.parse('2026-12-21T00:00:00+01:00');
// By the active members of the guild as the hold ended, and by the hours of the hold.
const SIZES = [[1, 5], [6, 15], [16, 30], [31, Infinity]];
const LENGTHS = [['poniżej 1 h', 0, 1], ['1–3 h', 1, 3], ['3–8 h', 3, 8], ['8–23 h', 8, 23], ['doba', 23, Infinity]];
// The proposal, A: this part of a whole hold's loot for the taking, for so many takings of
// a guild's Polish day, each of another kind, and so many hours of today's loot for an
// attack. B: each next hour of a hold gives this part of the one before, without a limit.
const TAKING = 0.25;
const A_DAY = 3;
const AN_ATTACK = 2;
const NEXT = 0.9;

function stop(error) {
  const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
  console.log(`stopped: ${error?.name ?? 'error'} at ${places.slice(0, 5).join(', ') || 'an unknown place'}`);
  process.exit(1);
}
process.on('uncaughtException', stop);
process.on('unhandledRejection', stop);

const { conquest } = JSON.parse(readFileSync(new URL('../data/guilds.json', import.meta.url), 'utf8'));
const WHOLE = conquest.holdHours;

const sum = (list) => list.reduce((all, one) => all + one, 0);
const few = (n) => (n > 0 && n < LEAST ? `<${LEAST}` : String(n));
// A count with its share of the whole; one or two without it.
const part = (n, whole) => (n > 0 && n < LEAST ? few(n) : `${n} (${Math.round((100 * n) / Math.max(1, whole))}%)`);
const mean = (list, digits = 1) => (list.length < MIN ? '-' : (sum(list) / list.length).toFixed(digits));
const quarters = (list, digits = 1) => {
  const sorted = [...list].sort((a, b) => a - b);
  return sorted.length < MIN ? 'za mało' : [0.25, 0.5, 0.75].map((share) => sorted[Math.floor((sorted.length - 1) * share)].toFixed(digits)).join(' / ');
};
const guildsOf = (rows) => new Set(rows.map((row) => row.guild)).size;
const polish = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw' });
const dayOf = (at) => polish.format(new Date(at));
const dated = (at) => dayOf(at).slice(5).split('-').reverse().join('.');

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
      await new Promise((done) => setTimeout(done, response.status === 429 && attempt < 8 ? 15000 : 500));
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

// The holds that ended since two days before `FROM` (for the takings of its first day): a
// chest for each member there as it ended, with its hours and its bonus. Active: the
// account was in the game within activeDays of the end, or since.
const ended = await select(
  `SELECT h.kind, h.copy, h.guild_id AS guild, h.held_from AS since, h.held_to AS till, COUNT(*) AS chests, SUM(h.hours) AS hours, SUM(h.bonus) AS bonuses,
     SUM(CASE WHEN h.opened_at IS NOT NULL THEN 1 ELSE 0 END) AS opened,
     SUM(CASE WHEN h.hours < (h.held_to - h.held_from) / 3600000.0 - 0.02 THEN 1 ELSE 0 END) AS late,
     SUM(CASE WHEN COALESCE(u.seen_at, 0) >= h.held_to - ? THEN 1 ELSE 0 END) AS active
   FROM conquest_chests h LEFT JOIN characters c ON c.id = h.character_id AND c.created_at <= h.created_at LEFT JOIN users u ON u.id = c.user_id
   WHERE h.held_to >= ? AND h.held_to <= ? AND h.held_to > h.held_from GROUP BY h.kind, h.copy, h.guild_id, h.held_from, h.held_to`,
  [conquest.activeDays * DAY, FROM - 2 * DAY, NOW],
);
const going = await select('SELECT kind, copy, guild_id AS guild, since FROM conquest_territories WHERE guild_id IS NOT NULL AND since <= ?', [NOW]);
// The guilds' active members now.
const guilds = await select(
  `SELECT m.guild_id AS guild, COUNT(*) AS active FROM guild_members m JOIN characters c ON c.id = m.character_id JOIN users u ON u.id = c.user_id
   WHERE COALESCE(u.seen_at, 0) >= ? GROUP BY m.guild_id`,
  [NOW - conquest.activeDays * DAY],
);
// What each guild struck of each territory in each tenure. The blow that takes it is the
// hold's first moment.
const struck = await select(
  `SELECT t.kind, t.copy, a.guild_id AS guild, MAX(a.at) AS last, COUNT(*) AS attacks, COUNT(DISTINCT a.character_id) AS people, MAX(CASE WHEN a.defender_id IS NULL THEN 0 ELSE 1 END) AS held
   FROM conquest_attacks a LEFT JOIN conquest_territories t ON t.id = a.territory_id WHERE a.at >= ? AND a.at <= ? GROUP BY a.territory_id, a.tenure, a.guild_id`,
  [FROM - 2 * DAY, NOW],
);

const blows = new Map(struck.map((one) => [`${one.kind}:${one.copy}:${one.guild}:${one.last}`, one]));
const activeNow = new Map(guilds.map((one) => [one.guild, one.active]));
// Every taking, the territories held now among them, in the order of time.
const takings = [...ended, ...going.map((one) => ({ ...one, till: null, active: activeNow.get(one.guild) }))].sort((a, b) => a.since - b.since);
for (const one of takings) {
  one.day = dayOf(one.since);
  one.long = one.till === null ? null : (one.till - one.since) / HOUR;
  one.size = Math.max(1, one.active ?? 1);
  one.blow = blows.get(`${one.kind}:${one.copy}:${one.guild}:${one.since}`) ?? null;
}
// Who took a territory from whom: the next hold of the same copy begins as this one ends.
for (const line of Map.groupBy(takings, (one) => `${one.kind}:${one.copy}`).values()) {
  line.forEach((one, at) => {
    const next = line[at + 1];
    if (one.till === null || next?.since !== one.till) return;
    one.lostTo = next;
    next.tookFrom = one;
  });
}
// The takings of a guild's Polish day: whether one is of a kind taken that day already
// (`again`), and which kind of that day it is, the first one 1 (`nth`).
for (const list of Map.groupBy(takings, (one) => `${one.guild}:${one.day}`).values()) {
  const kinds = new Set();
  for (const one of list) {
    one.again = kinds.has(one.kind);
    kinds.add(one.kind);
    one.nth = kinds.size;
  }
}
// Whether a taking brings its loot, where at most `n` of a day do, each of another kind.
const upTo = (n) => (one) => !one.again && one.nth <= n;
const within = upTo(A_DAY);
const holds = takings.filter((one) => one.till !== null && one.till >= FROM);

// The sizes, one with fewer than three guilds joined to the next.
function bySize(rows) {
  const bands = SIZES.map(([low, high]) => ({ low, high, rows: rows.filter((one) => one.size >= low && one.size <= high) }));
  for (let at = bands.length - 1; at >= 0 && bands.length > 1; at -= 1) {
    if (bands[at].rows.length === 0 || guildsOf(bands[at].rows) >= LEAST) continue;
    const from = Math.max(0, at - 1);
    const [one, two] = bands.slice(from, from + 2);
    bands.splice(from, 2, { low: one.low, high: two.high, rows: [...one.rows, ...two.rows] });
  }
  return bands.map(({ low, high, rows: own }) => ({ name: `${high === Infinity ? `od ${low}` : `${low}–${high}`} aktywnych`, low, high, rows: own }));
}
const withAll = (rows) => [...bySize(rows), { name: 'razem', low: 0, high: Infinity, rows }];
const lengthOf = (hours) => LENGTHS.findIndex(([, low, high]) => hours >= low && hours < high);
const lengths = (rows, count) => LENGTHS.map(([name], at) => `${name} ${part(sum(rows.filter((one) => lengthOf(one.long) === at).map(count)), sum(rows.map(count)))}`).join(', ');

const chestsOf = (rows) => sum(rows.map((one) => one.chests));
console.log(`== Podbój, ostatnie ${DAYS} dni (do ${new Date(NOW).toISOString().slice(0, 16)}Z): zakończonych władań ${few(holds.length)}, miejsc na mapie ${few(new Set(holds.map((one) => `${one.kind}:${one.copy}`)).size)}, gildii ${few(guildsOf(holds))}, skrzyń członków ${few(chestsOf(holds))}; teraz trzymanych terytoriów ${few(going.length)}`);
console.log(`   gildie dziś według aktywnych członków (w grze w ostatnich ${conquest.activeDays} dniach): ${SIZES.map(([low, high]) => `${high === Infinity ? `od ${low}` : `${low}–${high}`}: ${few(guilds.filter((one) => one.active >= low && one.active <= high).length)}`).join(', ')}`);
if (guildsOf(holds) < LEAST) {
  console.log('   za mało gildii, żeby cokolwiek powiedzieć');
  process.exit(0);
}

// 1. How long a territory is held.
console.log('== 1. Jak długo gildia trzyma terytorium (kwartyle: dolny / środkowy / górny)');
for (const { name, rows } of withAll(holds)) {
  const hours = rows.map((one) => one.long);
  console.log(rows.length === 0 ? `-- ${name}: żadnego władania` : `-- ${name}: gildii ${few(guildsOf(rows))}, władań ${few(rows.length)}, godzin ${quarters(hours)}, średnio ${mean(hours)}; ${lengths(rows, () => 1)}; odebranych przez inną gildię ${part(rows.filter((one) => one.lostTo).length, rows.length)}`);
}
const weeks = Array.from({ length: Math.ceil(DAYS / 7) }, (_, at) => NOW - (Math.ceil(DAYS / 7) - at) * 7 * DAY);
console.log(`   tydzień po tygodniu: ${weeks.map((week) => {
  const start = Math.max(week, FROM);
  const own = holds.filter((one) => one.till >= start && one.till < week + 7 * DAY);
  const share = (test) => `${Math.round((100 * own.filter(test).length) / own.length)}%`;
  return own.length < MIN || guildsOf(own) < LEAST ? `od ${dated(start)} za mało` : `od ${dated(start)} władań ${own.length}, krótszych niż 3 h ${share((one) => one.long < 3)}, krótszych niż ${conquest.bonusHours} h ${share((one) => one.long < conquest.bonusHours)}, całą dobę ${share((one) => one.long >= 23)}`;
}).join('; ')}`);

// 2. The chests, and what the opened ones held.
console.log('== 2. Skrzynie członków według długości władania');
console.log(`   ${lengths(holds, (one) => one.chests)}; z premią po ${conquest.bonusHours} h ${part(sum(holds.map((one) => one.bonuses)), chestsOf(holds))}; otwartych dotąd ${part(sum(holds.map((one) => one.opened)), chestsOf(holds))}; dla tych, którzy doszli w trakcie władania, ${part(sum(holds.map((one) => one.late)), chestsOf(holds))}`);
const GOODS = { gold: 'złota', resources: 'surowców', materials: 'materiałów', parts: 'części', minerals: 'minerałów', herbs: 'ziół', pantry: 'ryb albo plonów', scrolls: 'zwojów', timePoints: 'Punktów Czasu' };
const STACKS = ['resources', 'materials', 'parts', 'minerals', 'herbs', 'pantry', 'scrolls'];
const pieces = (key) => (STACKS.includes(key) ? `COALESCE((SELECT SUM(g.value) FROM json_each(h.contents, '$.${key}') g), 0)` : `COALESCE(json_extract(h.contents, '$.${key}'), 0)`);
// Since the first loot of a taking or an attack a chest holds all of its kind, twice as much.
const [{ first: merged }] = await select('SELECT MIN(created_at) AS first FROM conquest_chests WHERE held_to = held_from');
const inside = await select(
  `SELECT kind, span, COUNT(*) AS n, COUNT(DISTINCT who) AS people, ${Object.keys(GOODS).map((key) => `AVG(${key}) AS ${key}`).join(', ')},
     SUM(CASE WHEN ${Object.keys(GOODS).join(' + ')} <= 0 THEN 1 ELSE 0 END) AS hollow, SUM(CASE WHEN ${Object.keys(GOODS).join(' + ')} = 1 THEN 1 ELSE 0 END) AS lone
   FROM (SELECT h.kind, h.character_id AS who, ${Object.keys(GOODS).map((key) => `${pieces(key)} AS ${key}`).join(', ')},
       CASE ${LENGTHS.map(([, , high], at) => (high === Infinity ? `ELSE ${at}` : `WHEN h.held_to - h.held_from < ${high * HOUR} THEN ${at}`)).join(' ')} END AS span
     FROM conquest_chests h WHERE h.contents IS NOT NULL AND h.opened_at >= ? AND h.opened_at < ? AND h.held_to >= ? AND h.held_to <= ?)
   GROUP BY kind, span ORDER BY kind, span`,
  [LOOT_SINCE, merged ?? NOW + 1, FROM, NOW],
);
console.log(`   średnio w jednej skrzyni (z otwartych od ${dated(LOOT_SINCE)}${merged ? ` do ${dated(merged)}, czyli przed łupem za zdobycie i za ataki` : ', gdy łup był już taki jak dziś'}):`);
for (const kind of conquest.kinds) {
  const cells = inside.filter((one) => one.kind === kind.id && one.n >= MIN && one.people >= LEAST);
  if (cells.length === 0) continue;
  const held = (one) => Object.entries(GOODS).filter(([key]) => one[key] >= 0.05).map(([key, name]) => `${one[key] >= 20 ? Math.round(one[key]) : one[key].toFixed(1)} ${name}`).join(' i ') || 'nic';
  console.log(`   ${kind.name}: ${cells.map((one) => `${LENGTHS[one.span][0]}: ${held(one)}${one.hollow + one.lone > 0 ? `, pustych ${part(one.hollow, one.n)}, z jedną sztuką ${part(one.lone, one.n)}` : ''} (skrzyń ${one.n})`).join('; ')}`);
}

// 3. To and fro: a territory taken back by the guild that has just lost it.
console.log('== 3. Tam i z powrotem między dwiema gildiami');
const changes = takings.filter((one) => one.tookFrom && one.since >= FROM);
const back = (one) => one.tookFrom?.tookFrom?.guild === one.guild;
const backs = changes.filter(back);
// A row of takings back between the same two guilds, told by its last one.
const inRow = (one) => (back(one) ? 1 + inRow(one.tookFrom) : 0);
const series = backs.filter((one) => !(one.lostTo && back(one.lostTo))).map(inRow);
console.log(`   jedna gildia odebrała terytorium drugiej ${few(changes.length)} razy; z tego ${part(backs.length, changes.length)} to odbicie przez tę, która dopiero co je straciła, po godzinach ${quarters(backs.map((one) => one.tookFrom.long))}; serii z co najmniej dwoma odbiciami z rzędu ${few(series.filter((n) => n >= 2).length)}, z czterema i więcej ${few(series.filter((n) => n >= 4).length)}`);
// Two guilds that took something from each other on one day, whatever the territory.
const between = [...Map.groupBy(changes, (one) => `${[one.guild, one.tookFrom.guild].sort((a, b) => a - b)}:${one.day}`).values()];
console.log(`   dni, w których jedna gildia odebrała coś drugiej (liczone na parę gildii): ${few(between.length)}; z tego takie, w których odebrały coś sobie nawzajem, ${part(between.filter((list) => guildsOf(list) === 2).length, between.length)}`);
// The bonus, which two guilds both have of one territory when they swap after bonusHours:
// then the takings crowd in the hour after it, and a guild has more bonuses a day than
// the territories it may hold.
const reached = [...Map.groupBy(takings.filter((one) => (one.till ?? NOW) - one.since >= conquest.bonusHours * HOUR), (one) => `${one.guild}:${dayOf(one.since + conquest.bonusHours * HOUR)}`).entries()].filter(([key]) => key.split(':')[1] >= dayOf(FROM + DAY)).map(([, list]) => list);
const lostIn = (hour) => few(holds.filter((one) => one.lostTo && Math.floor(one.long) === hour).length);
console.log(`   premia po ${conquest.bonusHours} h: dni, w których gildia dostała ich więcej niż ${conquest.maxHeld}, ${part(reached.filter((list) => list.length > conquest.maxHeld).length, reached.length)}; władań odebranych w godzinie tuż po premii ${lostIn(conquest.bonusHours)}, w poprzedniej ${lostIn(conquest.bonusHours - 1)}, w następnej ${lostIn(conquest.bonusHours + 1)}`);

// 4. How many people a taking needs.
console.log('== 4. Ilu ludzi i ataków kosztuje jedno terytorium (kwartyle)');
const known = holds.filter((one) => one.blow);
for (const [name, rows] of [['od strażnika Systemu', known.filter((one) => !one.blow.held)], ['od innej gildii', known.filter((one) => one.blow.held)]]) {
  console.log(`-- ${name}: zdobytych ${few(rows.length)}, ludzi ${quarters(rows.map((one) => one.blow.people), 0)}, ataków ${quarters(rows.map((one) => one.blow.attacks), 0)}`);
}
for (const { name, rows } of bySize(known)) {
  if (rows.length >= MIN) console.log(`   ${name}: ludzi średnio ${mean(rows.map((one) => one.blow.people))}, ataków ${mean(rows.map((one) => one.blow.attacks))}; walczy ${Math.round((100 * sum(rows.map((one) => one.blow.people))) / sum(rows.map((one) => one.size)))}% aktywnych członków`);
}
const tries = struck.filter((one) => one.last >= FROM && one.kind !== null);
const won = new Set(takings.map((one) => one.blow));
console.log(`   zaczętych szturmów (gildia na jedno terytorium) ${few(tries.length)}, udanych ${part(tries.filter((one) => won.has(one)).length, tries.length)}; na jedno zdobyte terytorium przypada ${(sum(tries.map((one) => one.attacks)) / Math.max(1, takings.filter((one) => one.since >= FROM && one.blow).length)).toFixed(1)} ataku razem z nieudanymi; władań, których szturmu nie widać (kopii już nie ma albo zajęta później), ${part(holds.length - known.length, holds.length)}`);

// 5. The takings of a guild's day.
console.log('== 5. Ile terytoriów gildia zdobywa jednego dnia (od północy, tylko dni, w których coś zdobyła)');
const days = [...Map.groupBy(takings.filter((one) => one.day >= dayOf(FROM + DAY) && one.day < dayOf(NOW)), (one) => `${one.guild}:${one.day}`).values()].map((list) => ({ guild: list[0].guild, size: Math.max(...list.map((one) => one.size)), n: list.length, again: list.filter((one) => one.again).length, over: list.filter((one) => !one.again && one.nth > A_DAY).length }));
for (const { name, rows } of withAll(days)) {
  if (rows.length === 0) continue;
  const all = sum(rows.map((one) => one.n));
  const ofDays = (test) => part(rows.filter((one) => test(one.n)).length, rows.length);
  console.log(`-- ${name}: dni ${few(rows.length)}, terytoriów ${few(all)}; jedno ${ofDays((n) => n === 1)}, dwa ${ofDays((n) => n === 2)}, trzy ${ofDays((n) => n === 3)}, cztery ${ofDays((n) => n === 4)}, więcej ${ofDays((n) => n > 4)}; z terytoriów: ten sam rodzaj drugi raz tego dnia ${part(sum(rows.map((one) => one.again)), all)}, czwarty rodzaj i dalsze ${part(sum(rows.map((one) => one.over)), all)}`);
}

// 6. The same holds by the proposals, in hours of the loot of till 0.8.124 („dziś” in the
// lines below). A member there for a part of a hold has that part of all of it.
const first = TAKING * WHOLE;
const evenly = 1 - TAKING;
const today = (rows) => sum(rows.map((one) => one.hours));
const later = (rows, brings) => sum(rows.map((one) => ((brings(one) ? first / one.long : 0) + evenly) * one.hours));
// B: the first hour so rich that the whole hold gives what it gives today.
const richest = (WHOLE * (1 - NEXT)) / (1 - NEXT ** WHOLE);
const falling = (hours) => (richest * (1 - NEXT ** Math.floor(hours))) / (1 - NEXT) + (hours % 1) * richest * NEXT ** Math.floor(hours);
const fallen = (rows) => sum(rows.map((one) => (falling(one.long) / one.long) * one.hours));
const more = (after, before) => `${after >= before ? '+' : '−'}${Math.abs((100 * (after - before)) / Math.max(1e-9, before)).toFixed(1)}%`;
// The attacks of the guilds that have so many active members now, lost assaults among
// them; null for fewer than three guilds.
const attacksOf = (low, high) => {
  const own = struck.filter((one) => one.last >= FROM && (activeNow.get(one.guild) ?? 0) >= low && (activeNow.get(one.guild) ?? 0) <= high);
  return guildsOf(own) < LEAST ? null : sum(own.map((one) => one.attacks));
};
console.log(`== 6. Te same władania według wariantów 4032 (A w grze od 0.8.124), w godzinach łupu, bez premii po ${conquest.bonusHours} h, która zostaje; „dziś” to zasada sprzed 0.8.124`);
console.log(`   A: ${100 * TAKING}% łupu doby za samo zdobycie (najwyżej ${A_DAY} razy dziennie, za każdy rodzaj raz), reszta po równo za godziny, a za każdy atak, udany czy nie, łup z ${AN_ATTACK} godzin; B: każda następna godzina daje ${Math.round(100 * (1 - NEXT))}% mniej, bez limitu; w obu cała doba jak dziś`);
for (const { name, low, high, rows } of withAll(holds)) {
  if (rows.length < MIN) continue;
  const [before, after] = [today(rows), later(rows, within)];
  const attacks = attacksOf(low, high);
  // What a member had on a day on which a hold of its guild ended.
  const ends = [...Map.groupBy(rows, (one) => `${one.guild}:${dayOf(one.till)}`).values()];
  const daily = (worth) => (sum(rows.map((one) => worth([one]) / one.chests)) / ends.length).toFixed(1);
  console.log(`-- ${name}: A: skrzynia średnio ${(before / chestsOf(rows)).toFixed(1)} → ${(after / chestsOf(rows)).toFixed(1)} h, członek w dniu, w którym kończy się jakieś władanie, ${daily(today)} → ${daily((list) => later(list, within))} h, łup gildii ${more(after, before)}${attacks === null ? '' : `, za ataki (${attacks}) jeszcze ${more(before + AN_ATTACK * attacks, before)}`}; B: łup gildii ${more(fallen(rows), before)}; zdobytych w A bez łupu za zdobycie ${part(rows.filter((one) => !within(one)).length, rows.length)}`);
}
for (const [name, brings] of [['bez limitu dziennego', () => true], ['każdy rodzaj raz dziennie', upTo(Infinity)], [`każdy rodzaj raz, najwyżej ${A_DAY + 1} dziennie`, upTo(A_DAY + 1)], [`każdy rodzaj raz, najwyżej ${A_DAY} dziennie`, within]]) {
  console.log(`   cały łup godzin w grze w A, ${name}: ${more(later(holds, brings), today(holds))}`);
}
const worse = [...Map.groupBy(holds, (one) => one.guild).values()].filter((list) => later(list, within) < today(list) - 1e-9);
const small = (worth, least) => part(chestsOf(holds.filter((one) => worth(one) < least)), chestsOf(holds));
const inA = (one) => (within(one) ? first : 0) + evenly * one.long;
console.log(`   gildii, które w A zebrałyby razem mniej niż dziś (bez ataków): ${few(worse.length)} z ${few(guildsOf(holds))}; skrzyń mniejszych niż dziś (bez łupu za zdobycie) ${part(chestsOf(holds.filter((one) => !within(one))), chestsOf(holds))}`);
console.log(`   skrzyń z łupem mniejszym niż za 2 h: dziś ${small((one) => one.long, 2)}, w A ${small(inA, 2)}, w B ${small((one) => falling(one.long), 2)}; mniejszym niż ćwierć doby: dziś ${small((one) => one.long, first)}, w A ${small(inA, first)}, w B ${small((one) => falling(one.long), first)}`);
