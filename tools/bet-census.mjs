// What a guild's members do in three days, in sums: the numbers the goals of
// the „Zakład z Czartem” are set by (DECISIONS.md, 4016–4025; the author's
// word is that an easy bet is won by most guilds and a hard one by the best).
// From the reports of finished work and the fights of the Arena: creatures
// beaten (on every kind of trip, on the Piekielne ones, by night), minutes of
// exploring, herbs, minerals, fish, crops, potions, dishes, items, duels,
// rooms of the Labirynt and floors of the Wieże. A character keeps its last 50
// reports of work, so who does more in the days counts a little low. Only
// reading, with the deploy's Cloudflare token. The repository and its logs are
// public, so it prints no name, no id and nothing of one character: medians
// and quarters over at least MIN of them, counts of one or two as "<3".
// Run by .github/workflows/evening-census.yml (what=bet); `--self-test` runs
// it on made-up rows without a base.
//
//   node tools/bet-census.mjs [--from 2026-12-29T00:00:00+01:00] [--days 3]

const selfTest = process.argv.includes('--self-test');
const option = (name, fallback) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : fallback);
const MIN = 5;
const DAY = 24 * 60 * 60 * 1000;
const days = Number(option('days', 3));
const from = Date.parse(option('from', '2026-12-29T00:00:00+01:00'));
const to = from + days * DAY;
const now = Date.now();

let sql;
if (selfTest) {
  let seed = 7;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const people = Array.from({ length: 200 }, (_, id) => ({ id: id + 1, level: 25 + Math.floor(300 * next() ** 2), guild: 1 + Math.floor(next() * 12) }));
  let asked = 0;
  sql = async (place) => {
    if (place === 'członkowie') return people;
    if (place === 'wyprawy') return asked++ ? [] : Array.from({ length: 900 }, (_, id) => ({ id, c: 1 + Math.floor(next() * 200), at: from + next() * days * DAY, minutes: 240, hell: next() < 0.3 ? 1 : null, hard: null, kills: Math.floor(40 * next()) }));
    if (place === 'praca') return Array.from({ length: 400 }, () => ({ c: 1 + Math.floor(next() * 200), kind: ['herbs', 'minerals', 'fish', 'crops'][Math.floor(next() * 4)], n: Math.floor(60 * next()), night: 5, minutes: 120 }));
    if (place === 'walki') return people.filter(() => next() < 0.5).map((one) => ({ c: one.id, n: 1 + Math.floor(next() * 15) }));
    return [];
  };
} else {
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
  sql = async (place, text, params = []) => {
    // 429: too much read within a few seconds (arena-replay.mjs). A wait and another try, and a
    // short rest after every answer, so the game's own reading goes first.
    let read;
    for (let attempt = 0; ; attempt++) {
      read = await cf(`/d1/database/${base.uuid}/query`, { method: 'POST', body: JSON.stringify({ sql: text, params }) });
      await new Promise((rested) => setTimeout(rested, read.status === 429 && attempt < 10 ? 15000 : 500));
      if (read.status !== 429 || attempt >= 10) break;
    }
    if (read.status !== 200) {
      console.log(`  błąd ${read.status} przy: ${place}`);
      return [];
    }
    return read.answer?.result?.[0]?.results ?? [];
  };
}

const few = (count) => (count > 0 && count < 3 ? '<3' : String(count));
const sorted = (values) => [...values].sort((a, b) => a - b);
const at = (values, share) => sorted(values)[Math.min(values.length - 1, Math.floor(values.length * share))];
// A night's hour in Poland (winter time): from 22 to 6.
const NIGHT = "((CAST(strftime('%H', created_at / 1000 + 3600, 'unixepoch') AS INTEGER) + 2) % 24) < 8";

// --labyrinth: only the levels of the Labirynt passed (their guardians beaten), a day at a time,
// as the last 40 reports of its fights hold little more than two full days.
if (process.argv.includes('--labyrinth')) {
  const people = await sql('członkowie', `SELECT c.id, c.level, m.guild_id AS guild FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE c.role IN ('player', 'aside') AND c.seen_at >= ? AND c.level >= 30`, [from]);
  const passed = await sql(
    'labirynt',
    `SELECT character_id AS c, CAST((created_at - ?1) / 86400000 AS INTEGER) AS day, COUNT(*) AS n FROM reports
     WHERE kind = 'labyrinth' AND created_at >= ?1 AND created_at < ?2 AND json_extract(summary, '$.labyrinth.typeName') = 'Strażnik' AND json_extract(summary, '$.result') = 'success' GROUP BY 1, 2`,
    [from, to],
  );
  const own = new Map(people.map((one) => [one.id, { ...one, days: Array(days).fill(0) }]));
  for (const { c, day, n } of passed) if (own.has(c)) own.get(c).days[day] = n;
  const share = (list, test) => Math.round((100 * list.filter(test).length) / list.length);
  console.log(`=== Labirynt od ${new Date(from + DAY / 24).toISOString().slice(0, 10)} przez ${days} dni: ${own.size} członków gildii od 30. poziomu było w grze ===`);
  const everyone = [...own.values()];
  for (let day = 0; day < days; day++) {
    const counts = [0, 1, 2, 3, 4].map((n) => share(everyone, (one) => (n === 4 ? one.days[day] >= 4 : one.days[day] === n)));
    console.log(`  dzień ${day + 1}: 0 poziomów ${counts[0]}%, 1: ${counts[1]}%, 2: ${counts[2]}%, 3: ${counts[3]}%, 4: ${counts[4]}%; średnio na członka ${(everyone.reduce((sum, one) => sum + one.days[day], 0) / everyone.length).toFixed(2)}`);
  }
  for (const [low, high] of [[30, 99], [100, 199], [200, 999]]) {
    const mine = everyone.filter((one) => one.level >= low && one.level <= high);
    if (mine.length >= MIN) console.log(`  poziomy ${low}–${high === 999 ? '' : high}: ${mine.length} członków, razem przez te dni średnio ${(mine.reduce((sum, one) => sum + one.days.reduce((a, b) => a + b, 0), 0) / mine.length).toFixed(1)}`);
  }
  const all = new Map();
  for (const one of everyone) all.set(one.guild, [...(all.get(one.guild) ?? []), one.days.reduce((a, b) => a + b, 0)]);
  const means = [...all.values()].filter((list) => list.length >= 5).map((list) => list.reduce((a, b) => a + b, 0) / list.length);
  if (means.length >= MIN) console.log(`  gildie z co najmniej 5 takimi (${means.length}), na członka przez te dni: ćwierć do ${at(means, 0.25).toFixed(1)}, połowa do ${at(means, 0.5).toFixed(1)}, trzy czwarte do ${at(means, 0.75).toFixed(1)}, 9 na 10 do ${at(means, 0.9).toFixed(1)}`);
  // Who plays it at all, as those would sign such a bet.
  const some = everyone.map((one) => one.days.reduce((a, b) => a + b, 0)).filter((n) => n > 0);
  if (some.length >= MIN) console.log(`  kto w ogóle przeszedł choć jeden (${some.length}): ćwierć do ${at(some, 0.25)}, połowa do ${at(some, 0.5)}, trzy czwarte do ${at(some, 0.75)}, 9 na 10 do ${at(some, 0.9)}`);
  process.exit(0);
}

const members = await sql(
  'członkowie',
  `SELECT c.id, c.level, m.guild_id AS guild FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE c.role IN ('player', 'aside') AND c.seen_at >= ?`,
  [from],
);
const done = new Map(members.map((one) => [one.id, {}]));
const add = (id, what, n) => {
  const mine = done.get(id);
  if (mine && n > 0) mine[what] = (mine[what] ?? 0) + n;
};
for (let last = 0; ; ) {
  const page = await sql(
    'wyprawy',
    `SELECT id, character_id AS c, kind, json_extract(data, '$.minutes') AS minutes, json_extract(data, '$.hell') AS hell, json_extract(data, '$.hard') AS hard, ${NIGHT} AS night,
       (SELECT SUM(json_array_length(f.value, '$.enemies')) FROM json_each(data, '$.fights') f WHERE json_extract(f.value, '$.won') = 1) AS kills
     FROM reports WHERE kind IN ('hunt', 'tower', 'labyrinth') AND id > ? AND created_at >= ? AND created_at < ? ORDER BY id LIMIT 100`,
    [last, from, to],
  );
  if (page.length === 0) break;
  last = page.at(-1).id;
  for (const one of page) {
    add(one.c, 'stwory razem', one.kills);
    if (one.kind === 'hunt') add(one.c, 'minuty wypraw', one.minutes);
    if (one.hell) add(one.c, 'stwory na Piekielnych', one.kills);
    if (one.hell || one.hard) add(one.c, 'stwory na Trudnych i Piekielnych', one.kills);
    if (one.night) add(one.c, 'stwory nocą', one.kills);
    if (one.kind === 'tower') add(one.c, 'piętra Wież', 1);
    if (one.kind === 'labyrinth') add(one.c, 'walki w Labiryncie', 1);
  }
}
const WORK = { herbs: ['zioła', 'herbs'], minerals: ['minerały', 'minerals'], fish: ['ryby', 'fish'], crops: ['plony', 'crops'], potions: ['mikstury', 'potions'], dishes: ['potrawy', 'dishes'], items: ['przedmioty z Warsztatu', 'items'] };
for (const one of await sql(
  'praca',
  `SELECT character_id AS c, kind, ${NIGHT} AS night, SUM((SELECT SUM(json_extract(g.value, '$.count')) FROM json_each(summary, '$.' || kind) g)) AS n, SUM(json_extract(summary, '$.minutes')) AS minutes
   FROM reports WHERE kind IN (${Object.keys(WORK).map(() => '?').join(', ')}) AND created_at >= ? AND created_at < ? GROUP BY character_id, kind, night`,
  [...Object.keys(WORK), from, to],
)) {
  add(one.c, WORK[one.kind][0], one.n);
  add(one.c, `minuty: ${WORK[one.kind][0]}`, one.minutes);
  add(one.c, 'minuty pracy', one.minutes);
  if (one.night) add(one.c, `${WORK[one.kind][0]} nocą`, one.n);
}
for (const one of await sql(
  'walki',
  `SELECT c, SUM(n) AS n FROM (SELECT attacker_id AS c, COUNT(*) AS n FROM arena_fights WHERE created_at >= ?1 AND created_at < ?2 GROUP BY attacker_id
     UNION ALL SELECT attacker_id, COUNT(*) FROM team_arena_fights WHERE created_at >= ?1 AND created_at < ?2 GROUP BY attacker_id) GROUP BY c`,
  [from, to],
)) add(one.c, 'walki na Arenie', one.n);
for (const one of await sql(
  'wygrane',
  `SELECT c, SUM(n) AS n FROM (SELECT attacker_id AS c, COUNT(*) AS n FROM arena_fights WHERE result = 'win' AND created_at >= ?1 AND created_at < ?2 GROUP BY attacker_id
     UNION ALL SELECT attacker_id, COUNT(*) FROM team_arena_fights WHERE result = 'win' AND created_at >= ?1 AND created_at < ?2 GROUP BY attacker_id) GROUP BY c`,
  [from, to],
)) add(one.c, 'wygrane na Arenie', one.n);

const BANDS = [[1, 49], [50, 99], [100, 199], [200, 999]];
const active = members.filter((one) => Object.keys(done.get(one.id)).length > 0);
console.log(`=== Od ${new Date(from + DAY / 24).toISOString().slice(0, 16)} przez ${days} dni: ${members.length} członków gildii było w grze, ${active.length} coś zrobiło ===`);
const kinds = [...new Set(active.flatMap((one) => Object.keys(done.get(one.id))))].sort();
for (const [low, high] of BANDS) {
  const mine = active.filter((one) => one.level >= low && one.level <= high);
  if (mine.length < MIN) continue;
  console.log(`\n== Poziomy ${low}–${high === 999 ? '' : high}: ${mine.length} członków`);
  for (const kind of kinds) {
    const all = mine.map((one) => done.get(one.id)[kind] ?? 0);
    const some = all.filter((n) => n > 0);
    if (some.length < MIN) continue;
    console.log(`  ${kind}: robiło ${some.length} (${Math.round((100 * some.length) / mine.length)}%); u nich ćwierć do ${at(some, 0.25)}, połowa do ${at(some, 0.5)}, trzy czwarte do ${at(some, 0.75)}, 9 na 10 do ${at(some, 0.9)}; średnio na czynnego ${Math.round(all.reduce((sum, n) => sum + n, 0) / mine.length)}`);
  }
}
// Whole guilds: what all of a guild's active members make together, for one.
const guilds = new Map();
for (const one of active) guilds.set(one.guild, [...(guilds.get(one.guild) ?? []), one]);
const big = [...guilds.values()].filter((list) => list.length >= 5);
console.log(`\n=== Gildie z co najmniej 5 czynnymi: ${few(big.length)}; czynnych w nich od ${Math.min(...big.map((list) => list.length))} do ${Math.max(...big.map((list) => list.length))} ===`);
if (big.length >= MIN)
  for (const kind of kinds) {
    const each = big.map((list) => list.reduce((sum, one) => sum + (done.get(one.id)[kind] ?? 0), 0) / list.length);
    console.log(`  ${kind}, na czynnego: ćwierć gildii do ${Math.round(at(each, 0.25))}, połowa do ${Math.round(at(each, 0.5))}, trzy czwarte do ${Math.round(at(each, 0.75))}, 9 na 10 do ${Math.round(at(each, 0.9))}`);
  }
// Who would sign: not the whole guild but its most diligent at the deed. What the best three, five
// and ten of each guild make, for one of them; of the professions also what they would make had all
// their hours of work gone into that one (at their own pace).
const SIGNED = ['stwory razem', 'minuty wypraw', 'zioła', 'minerały', 'ryby', 'plony', 'walki na Arenie', 'wygrane na Arenie'];
const rate = (one, kind) => (one[kind] ?? 0) / one[`minuty: ${kind}`];
console.log('\n=== Najpilniejsi w swoich gildiach, na osobę ===');
for (const kind of SIGNED) {
  const worked = (one) => one[`minuty: ${kind}`] >= 60;
  const ways = [['tyle, ile robią', (one) => one[kind] ?? 0]];
  if (active.some((one) => done.get(one.id)[`minuty: ${kind}`])) ways.push(['gdyby cała ich praca poszła w to', (one) => (worked(one) ? rate(one, kind) * one['minuty pracy'] : 0)]);
  for (const [way, of] of ways) {
    const parts = [3, 5, 10].map((many) => {
      const each = [...guilds.values()].map((list) => sorted(list.map((one) => of(done.get(one.id))).filter((n) => n > 0)).reverse()).filter((list) => list.length >= many).map((list) => list.slice(0, many).reduce((sum, n) => sum + n, 0) / many);
      return each.length >= MIN ? `${many}: ćwierć gildii do ${Math.round(at(each, 0.25))}, połowa do ${Math.round(at(each, 0.5))}, trzy czwarte do ${Math.round(at(each, 0.75))}, 9 na 10 do ${Math.round(at(each, 0.9))} (gildii ${each.length})` : `${many}: za mało gildii`;
    });
    console.log(`  ${kind}, ${way}: ${parts.join(' | ')}`);
  }
  const pace = active.map((one) => done.get(one.id)).filter((one) => worked(one)).map((one) => rate(one, kind) * 60);
  if (pace.length >= MIN) console.log(`    na godzinę pracy: ćwierć do ${at(pace, 0.25).toFixed(1)}, połowa do ${at(pace, 0.5).toFixed(1)}, trzy czwarte do ${at(pace, 0.75).toFixed(1)}, 9 na 10 do ${at(pace, 0.9).toFixed(1)}`);
}
const hours = active.map((one) => (done.get(one.id)['minuty pracy'] ?? 0) / 60).filter((n) => n > 0);
if (hours.length >= MIN) console.log(`  godziny pracy w Profesjach u tych, którzy pracują (${hours.length}): ćwierć do ${at(hours, 0.25).toFixed(0)}, połowa do ${at(hours, 0.5).toFixed(0)}, trzy czwarte do ${at(hours, 0.75).toFixed(0)}, 9 na 10 do ${at(hours, 0.9).toFixed(0)}`);
console.log(`(policzone ${new Date(now).toISOString().slice(0, 16)} UTC)`);
