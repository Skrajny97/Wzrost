// How the players of the live game play what came with 0.8.73 and 0.8.74, in
// sums: the Mapa za Bramą (guilds on it, trips, seats, wins), the Leże Bestii
// (attacks, bosses down) and the Najazdy (who opened the Szczelina, invasions
// and who won them), today and this week. Nothing is played out here: it
// counts what the database holds, and takes nothing but SELECT.
// The repository and its logs are public, so it prints no name, no id and
// nothing of one guild or one player: counts from LEAST on, shares over at
// least LEAST. An error is told by its place in the code alone.
// Run by .github/workflows/evening-census.yml; `--file <sqlite>` on a local
// database (a test of the tool itself).
//
//   node tools/evening-census.mjs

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

console.log(`== Wieczór w liczbach (${today}, ${new Date(now + HOUR).toISOString().slice(11, 16)})`);

const guilds = await one("SELECT COUNT(DISTINCT m.guild_id) AS guilds, COUNT(*) AS members FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE c.role IN ('player', 'aside') AND c.seen_at > ?", [now - DAY]);
console.log(`  gildii z kimś w grze przez ostatnią dobę: ${few(guilds.guilds)}, ich członków w grze: ${few(guilds.members)}`);

// The newest entries of „Co nowego?”: published or not, and their votes (sums).
for (const row of await select("SELECT draft, big, name IS NOT NULL AND art IS NOT NULL AND question IS NOT NULL AND body_en IS NOT NULL AS whole, (SELECT COUNT(*) FROM news_votes v WHERE v.news_id = n.id) AS votes, (SELECT COUNT(*) FROM news_votes v WHERE v.news_id = n.id AND v.vote = 1) AS up FROM news n ORDER BY id DESC LIMIT 4")) {
  console.log(`„Co nowego?” ${row.draft ?? 'własny wpis'}: opublikowane, ${row.big ? 'większa zmiana' : 'zwykły wpis'}${row.big ? (row.whole ? ', cała' : ', niepełna') : ''}; głosów ${row.votes >= 8 ? `${row.votes}, w górę ${Math.round((100 * row.up) / row.votes)}%` : '<8'}`);
}

const map = await one('SELECT COUNT(*) AS maps FROM guild_maps WHERE week = ?', [week]);
const fives = await one(
  `SELECT COUNT(*) AS fives, COUNT(DISTINCT f.guild_id) AS guilds, COALESCE(SUM(f.state = 'waiting'), 0) AS waiting, COALESCE(SUM(f.state = 'road'), 0) AS road, COALESCE(SUM(f.state = 'home'), 0) AS home, COALESCE(SUM(f.state = 'home' AND f.won = 1), 0) AS won
   FROM guild_fives f JOIN guild_maps m ON m.id = f.map_id WHERE m.week = ?`,
  [week],
);
const seats = await one(
  `SELECT COUNT(*) AS seats, COUNT(DISTINCT p.character_id) AS people, COALESCE(SUM(p.day = ?), 0) AS today, COALESCE(SUM(p.vote = 'guild'), 0) AS forGuild
   FROM guild_five_members p JOIN guild_fives f ON f.id = p.five_id JOIN guild_maps m ON m.id = f.map_id WHERE m.week = ?`,
  [today, week],
);
const crews = await select(
  `SELECT n, COUNT(*) AS fives FROM (SELECT COUNT(*) AS n FROM guild_five_members p JOIN guild_fives f ON f.id = p.five_id JOIN guild_maps m ON m.id = f.map_id WHERE m.week = ? AND f.state <> 'waiting' GROUP BY f.id) GROUP BY n ORDER BY n`,
  [week],
);
const places = await one('SELECT COUNT(*) AS done FROM guild_map_places p JOIN guild_maps m ON m.id = p.map_id WHERE m.week = ? AND p.done_at IS NOT NULL', [week]);
console.log('== Mapa za Bramą, ten tydzień');
console.log(`  gildii z mapą ${few(map.maps)}, z co najmniej jedną wyprawą ${few(fives.guilds)}`);
console.log(`  wypraw ${few(fives.fives)}: czeka na ludzi ${few(fives.waiting)}, w drodze ${few(fives.road)}, wróciło ${few(fives.home)}, z tego wygrało ${share(fives.won, fives.home)}`);
console.log(`  zajętych miejsc ${few(seats.seats)} przez ${few(seats.people)} postaci, dziś ${few(seats.today)}; głos na gildię ${share(seats.forGuild, seats.seats)}`);
console.log(`  ile osób w wyprawach, które wyszły: ${crews.map((row) => `${row.n}: ${few(row.fives)}`).join(', ') || 'jeszcze żadna'}; zdobytych miejsc ${few(places.done)}`);

// What the server's task of each minute should have settled by now.
const LATE = 5 * 60000;
const late = await one("SELECT COALESCE(SUM(state = 'waiting' AND leaves_by < ?), 0) AS waiting, COALESCE(SUM(state = 'road' AND back_at < ?), 0) AS road FROM guild_fives", [now - LATE, now - LATE]);
const chests = await one("SELECT COUNT(*) AS won, COALESCE(SUM(p.claimed_at IS NOT NULL), 0) AS opened FROM guild_five_members p JOIN guild_fives f ON f.id = p.five_id JOIN guild_maps m ON m.id = f.map_id WHERE m.week = ? AND f.state = 'home' AND f.won = 1", [week]);
const sizes = await select(
  `SELECT n, COUNT(*) AS trips, SUM(won) AS won FROM (SELECT f.won, COUNT(*) AS n FROM guild_five_members p JOIN guild_fives f ON f.id = p.five_id JOIN guild_maps m ON m.id = f.map_id WHERE m.week = ? AND f.state = 'home' GROUP BY f.id) GROUP BY n ORDER BY n`,
  [week],
);
console.log(`  skrzynie z wygranych wypraw: ${few(chests.won)}, otwarte ${share(chests.opened, chests.won)}; spóźnione ponad 5 minut: czekające ${few(late.waiting)}, w drodze ${few(late.road)}`);
console.log(`  wygrane według liczby osób: ${sizes.map((row) => `${row.n}: ${row.trips < LEAST ? `<${LEAST}` : `${row.trips}, wygrało ${share(row.won, row.trips)}`}`).join('; ') || 'jeszcze nic nie wróciło'}`);

// The Brama with teams (0.8.97): who is in one, whether a team has the two it
// needs (a Wojownik and a Kleryk), who has no way into one in its guild, and
// how the trips along the road and the boss in the Serce end.
const teams = await select(
  "SELECT t.guild_id, COUNT(*) AS n, SUM(c.class_id = 'warrior') AS guards, SUM(c.class_id = 'cleric') AS healers FROM guild_teams t JOIN guild_team_members m ON m.team_id = t.id JOIN characters c ON c.id = m.character_id GROUP BY t.id",
);
const awake = await select(
  "SELECT m.guild_id, COUNT(*) AS n, SUM(c.class_id = 'warrior') AS guards, SUM(c.class_id = 'cleric') AS healers, SUM(t.character_id IS NOT NULL) AS seated FROM guild_members m JOIN characters c ON c.id = m.character_id LEFT JOIN guild_team_members t ON t.character_id = c.id WHERE c.role IN ('player', 'aside') AND c.seen_at > ? GROUP BY m.guild_id",
  [now - DAY],
);
const asking = await one('SELECT COUNT(DISTINCT character_id) AS people FROM guild_team_requests');
const roads = await select(
  "SELECT f.place % 10 AS step, f.state, f.won, (SELECT COUNT(*) FROM guild_five_members p WHERE p.five_id = f.id) AS n FROM guild_fives f JOIN guild_maps m ON m.id = f.map_id WHERE m.week = ? AND f.place >= 1000",
  [week],
);
const hearts = (await select('SELECT heart FROM guild_maps WHERE week = ? AND heart IS NOT NULL', [week])).map(({ heart }) => JSON.parse(heart)).filter((heart) => heart.teams.length > 0);
const total = (rows, key) => rows.reduce((sum, row) => sum + row[key], 0);
const both = ({ guards, healers }) => guards > 0 && healers > 0;
const tally = (rows, key) => [...new Set(rows.map((row) => row[key]))].sort((x, y) => x - y).map((value) => [value, rows.filter((row) => row[key] === value)]);
console.log('== Brama Wypraw z drużynami, ten tydzień');
console.log(`  drużyn ${few(teams.length)} w ${few(new Set(teams.map((team) => team.guild_id)).size)} gildiach, z obrońcą i uzdrowicielem ${share(teams.filter(both).length, teams.length)}; ile osób: ${tally(teams, 'n').map(([n, rows]) => `${n}: ${few(rows.length)}`).join(', ') || '-'}`);
console.log(`  członków w grze przez ostatnią dobę ${few(total(awake, 'n'))}, w drużynie ${share(total(awake, 'seated'), total(awake, 'n'))}, zgłoszonych ${few(asking.people)}; w gildiach bez Wojownika albo Kleryka w grze ${few(total(awake.filter((guild) => !both(guild)), 'n'))} (gildii ${few(awake.filter((guild) => !both(guild)).length)})`);
const back = roads.filter((trip) => trip.state === 'home');
console.log(`  wypraw ${few(roads.length)}, w drodze ${few(roads.length - back.length)}, wróciło ${few(back.length)}, z tego wygrało ${share(back.filter((trip) => trip.won).length, back.length)}`);
for (const [name, key] of [['miejsce na drodze', 'step'], ['ile osób poszło', 'n']]) {
  if (back.length > 0) console.log(`  ${name}: ${tally(back, key).map(([value, rows]) => `${key === 'step' ? value + 1 : value}: ${rows.length < LEAST ? `<${LEAST}` : `${rows.length}, wygrało ${share(rows.filter((trip) => trip.won).length, rows.length)}`}`).join('; ')}`);
}
if (hearts.length > 0) console.log(`  Serce: walczyło gildii ${few(hearts.length)}, boss padł u ${share(hearts.filter((heart) => heart.won).length, hearts.length)}`);

const hits = await one(
  `SELECT COUNT(*) AS hits, COUNT(DISTINCT h.character_id) AS people, COUNT(DISTINCT g.expedition_id) AS guilds, COALESCE(SUM(h.damage = 0), 0) AS zero
   FROM guild_expedition_hits h JOIN guild_expedition_guardians g ON g.id = h.guardian_id JOIN guild_expeditions e ON e.id = g.expedition_id WHERE e.den_at IS NOT NULL AND h.created_at >= ?`,
  [midnight],
);
const bosses = await one(
  `SELECT COUNT(*) AS bosses, COALESCE(SUM(g.fallen_at IS NOT NULL), 0) AS fallen FROM guild_expedition_guardians g JOIN guild_expeditions e ON e.id = g.expedition_id WHERE e.den_at IS NOT NULL AND g.stage > 10 AND EXISTS (SELECT 1 FROM guild_expedition_hits h WHERE h.guardian_id = g.id AND h.created_at >= ?)`,
  [midnight],
);
console.log('== Leże Bestii, dziś');
console.log(`  ataków ${few(hits.hits)} przez ${few(hits.people)} postaci z ${few(hits.guilds)} gildii, bez obrażeń ${few(hits.zero)}; bossów atakowanych ${few(bosses.bosses)}, z tego padło ${share(bosses.fallen, bosses.bosses)}`);

// An echo from the Szczelina is kept among the invasions too, though nobody
// invaded: its row is made as its fight is settled, an invasion's at least a
// minute before (src/server/invasions.js, settleEchoes).
const grown = await one("SELECT COUNT(*) AS people FROM characters WHERE role IN ('player', 'aside') AND level >= 25 AND seen_at > ?", [now - DAY]);
const rifts = await one('SELECT COUNT(*) AS chosen, COALESCE(SUM(open), 0) AS open, COALESCE(SUM(changed_at IS NOT NULL), 0) AS changed FROM rifts');
const trips = await one("SELECT COUNT(*) AS trips FROM rift_trips t JOIN activities a ON a.character_id = t.character_id AND a.seed = t.seed WHERE a.ends_at > ?", [now]);
const invasions = await one(
  `SELECT COUNT(*) AS invasions, COUNT(DISTINCT invader_id) AS invaders, COUNT(DISTINCT target_id) AS targets, COALESCE(SUM(revenge), 0) AS revenge, COALESCE(SUM(winner IS NULL), 0) AS waiting,
     COALESCE(SUM(winner = 'target'), 0) AS kept, COALESCE(SUM(winner = 'invader'), 0) AS taken, COALESCE(SUM(winner = 'none'), 0) AS void, COALESCE(SUM(winner IN ('target', 'invader') AND ratio > 1), 0) AS stronger, COALESCE(SUM(winner = 'target' AND ratio > 1), 0) AS keptStronger
   FROM invasions WHERE settled_at IS NOT created_at`,
);
const fought = invasions.kept + invasions.taken;
const stuck = await one('SELECT COUNT(*) AS n FROM invasions i WHERE i.winner IS NULL AND NOT EXISTS (SELECT 1 FROM activities a WHERE a.character_id = i.target_id AND a.seed = i.seed AND a.ends_at > ?)', [now - LATE]);
console.log('== Najazdy, od początku');
console.log(`  postaci od 25. poziomu w grze przez ostatnią dobę ${few(grown.people)}, wybór zrobiło ${few(rifts.chosen)} (Szczelina otwarta u ${share(rifts.open, rifts.chosen)}), zmieniło zdanie ${few(rifts.changed)}; wypraw do najechania teraz ${few(trips.trips)}`);
console.log(`  najazdów ${few(invasions.invasions)} (rewanże ${few(invasions.revenge)}), Najeźdźców ${few(invasions.invaders)}, najechanych ${few(invasions.targets)}; czeka na koniec wyprawy ${few(invasions.waiting)}, bez walki ${few(invasions.void)}`);
console.log(`  rozstrzygniętych ${few(fought)}: obrona wygrała ${share(invasions.kept, fought)}, przy silniejszym Najeźdźcy ${share(invasions.keptStronger, invasions.stronger)}; nierozstrzygnięte ponad 5 minut po wyprawie ${few(stuck.n)}`);

// The echoes of the last day: who met one, and how even they were (about half
// won, the strengthening seldom at its most).
const echoes = await select(
  `SELECT CASE WHEN c.level < 100 THEN 0 WHEN c.level < 200 THEN 1 WHEN c.level < 240 THEN 2 ELSE 3 END AS band, COUNT(*) AS n, SUM(i.winner = 'target') AS kept, SUM(i.ratio <= 0.475) AS most, SUM(json_extract(i.prize, '$.shards')) AS shards
   FROM invasions i JOIN characters c ON c.id = i.target_id WHERE i.settled_at = i.created_at AND i.created_at > ? GROUP BY band ORDER BY band`,
  [now - DAY],
);
console.log(`  echa ze Szczeliny przez ostatnią dobę: ${echoes.map((row) => `${['25–99', '100–199', '200–239', 'od 240'][row.band]}: ${row.n < LEAST ? `<${LEAST}` : `${row.n}, wygranych ${share(row.kept, row.n)}, wzmocnionych do oporu ${share(row.most, row.n)}, Odłamków razem ${row.shards ?? 0}`}`).join('; ') || 'żadne'}`);

// How often the defence wins, by how many times stronger the Najeźdźca is
// than the side it meets, before its penalty (the author, 25.12.2026:
// „sprawdź jeszcze dzisiaj i jutro jak często obrońca wygrywa żeby nie było
// wajchy w jedną lub drugą strone za bardzo przesuniętej”), against the
// chance the game itself reckons with (invasionChance); then by the day, by
// the levels' difference, and how many wins each Najeźdźca has had.
const BANDS = [0.5, 0.8, 1, 1.25, 2, 4, 10];
const bandName = (index) => (index === 0 ? `poniżej ${BANDS[0]}` : index === BANDS.length ? `od ${BANDS.at(-1)}` : `${BANDS[index - 1]}–${BANDS[index]}`);
// Each period by itself, by the first minute of its rules in the game: with the
// new numbers of 0.8.80 (the ratio of the ones before was reckoned by another
// rule), and with the one set of the fight's rules of 0.8.88.
const PERIODS = [
  ['0.8.80–0.8.87', '2026-12-25T17:37:30Z', '2026-12-26T17:43:20Z'],
  ['0.8.88, jedne zasady walki', '2026-12-26T17:43:20Z', '2026-12-26T18:49:05Z'],
  ['0.8.89–0.8.95, znowu zasady 0.8.87', '2026-12-26T18:49:05Z', '2026-12-27T17:45:00Z'],
  ['od 0.8.96, Kara i Wzmocnienie z próbnych walk', '2026-12-27T17:45:00Z', null],
].map(([name, from, to]) => ({ name, from: Date.parse(from), to: to === null ? Number.MAX_SAFE_INTEGER : Date.parse(to) }));
const line = (name, rows) => console.log(`  ${name}: ${rows.map((row) => `${row.name}: ${row.n < LEAST ? `<${LEAST}` : `${row.n}, obrona ${share(row.kept, row.n)}${row.reckoned === undefined ? '' : ` (gra liczy ${share(row.reckoned, row.n)})`}`}`).join('; ')}`);
const { invasionChance } = await import('../src/engine/invasions.js');
const rules = (await import('../src/engine/index.js')).buildContent((await import('./validate-data.mjs')).loadData());
const EDGE = rules.invasions.penalty.edge;
for (const period of PERIODS) {
  const settled = (of = '') => `${of}winner IN ('target', 'invader') AND ${of}settled_at > ${of}created_at AND ${of}created_at >= ${period.from} AND ${of}created_at < ${period.to}`;
  const { fought } = await one(`SELECT COUNT(*) AS fought FROM invasions WHERE ${settled()}`);
  console.log(`== Najazdy ${period.name} (od ${new Date(period.from + HOUR).toISOString().slice(0, 16).replace('T', ' ')})${fought < 8 ? ': jeszcze za mało walk' : ''}`);
  if (fought < 8) continue;
  const every = await select(`SELECT ratio, winner = 'target' AS kept FROM invasions WHERE ${settled()}`);
  line(
    'ile razy silniejszy Najeźdźca',
    [...BANDS, Infinity]
      .map((to, index) => {
        const rows = every.filter(({ ratio }) => ratio < to && ratio >= (BANDS[index - 1] ?? 0));
        return { name: bandName(index), n: rows.length, kept: rows.reduce((sum, row) => sum + row.kept, 0), reckoned: rows.reduce((sum, row) => sum + 1 - invasionChance(row.ratio, rules), 0) };
      })
      .filter((row) => row.n > 0),
  );
  line('razem', await select(`SELECT 'wszystkie' AS name, COUNT(*) AS n, SUM(winner = 'target') AS kept FROM invasions WHERE ${settled()}`));
  line('dzień', (await select(`SELECT day AS name, COUNT(*) AS n, SUM(winner = 'target') AS kept FROM invasions WHERE ${settled()} GROUP BY day ORDER BY day`)));
  line('rewanż', (await select(`SELECT CASE revenge WHEN 1 THEN 'tak' ELSE 'nie' END AS name, COUNT(*) AS n, SUM(winner = 'target') AS kept FROM invasions WHERE ${settled()} GROUP BY revenge`)));
  line(
    'poziom Najeźdźcy minus poziom obrońcy',
    (await select(
      `SELECT CASE WHEN d < -50 THEN 0 WHEN d < -10 THEN 1 WHEN d <= 10 THEN 2 WHEN d <= 50 THEN 3 ELSE 4 END AS band, COUNT(*) AS n, SUM(won) AS kept FROM (SELECT v.level - c.level AS d, i.winner = 'target' AS won FROM invasions i JOIN characters v ON v.id = i.invader_id JOIN characters c ON c.id = i.target_id WHERE ${settled('i.')}) GROUP BY band ORDER BY band`,
    )).map((row) => ({ ...row, name: ['niżej o ponad 50', 'niżej o 11–50', 'do 10 w obie strony', 'wyżej o 11–50', 'wyżej o ponad 50'][row.band] })),
  );
  line(
    'poziom obrońcy',
    (await select(
      `SELECT CASE WHEN c.level < 100 THEN 0 WHEN c.level < 200 THEN 1 ELSE 2 END AS band, COUNT(*) AS n, SUM(i.winner = 'target') AS kept FROM invasions i JOIN characters c ON c.id = i.target_id WHERE ${settled('i.')} GROUP BY band ORDER BY band`,
    )).map((row) => ({ ...row, name: ['25–99', '100–199', 'od 200'][row.band] })),
  );
  // How many stood on the defence's side, from the kept fights, against
  // anyone and against a stronger one; and the classes of both.
  const unpacked = async (text) => JSON.parse(await new Response(new Blob([Buffer.from(text, 'base64')]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
  const sides = [];
  for (let from = 0; ; from += 60) {
    const rows = await select(`SELECT i.id, i.ratio, i.winner = 'target' AS kept, i.fight, c.level, v.level AS other FROM invasions i JOIN characters c ON c.id = i.target_id LEFT JOIN characters v ON v.id = i.invader_id WHERE ${settled('i.')} AND i.fight IS NOT NULL ORDER BY i.id LIMIT 60 OFFSET ?`, [from]);
    for (const row of rows) sides.push({ ratio: row.ratio, kept: row.kept, high: row.level >= 100, levels: row.other ? row.other / row.level : 1, size: (await unpacked(row.fight)).allies?.length ?? 0 });
    if (rows.length < 60) break;
  }
  const bySize = (name, rows) => line(name, [1, 2, 3, 4].map((size) => {
    const some = rows.filter((row) => (size === 4 ? row.size >= 4 : row.size === size));
    return { name: size === 4 ? 'od 4' : String(size), n: some.length, kept: some.reduce((sum, row) => sum + row.kept, 0) };
  }).filter((row) => row.n > 0));
  bySize('ilu broni się naraz', sides);
  bySize('ilu broni się naraz, silniejszy Najeźdźca', sides.filter((row) => row.ratio > EDGE));
  bySize('ilu broni się naraz, obrońca od 100. poziomu', sides.filter((row) => row.high));
  // What the defence's wins hang on where the penalty evens the strengths out
  // (ratio over penalty.edge): a logistic fit on how many stand on its side and on the
  // levels, by Newton's steps, each weight with its error. Sums only.
  const fit = (rows, columns) => {
    const n = columns.length;
    let weights = Array(n).fill(0);
    let inverse = null;
    for (let step = 0; step < 25; step += 1) {
      const slope = Array(n).fill(0);
      const curve = Array.from({ length: n }, (_, at) => Array.from({ length: n }, (__, to) => (at === to ? 1e-6 : 0)));
      for (const row of rows) {
        const x = columns.map((column) => column(row));
        const p = 1 / (1 + Math.exp(-x.reduce((sum, value, at) => sum + value * weights[at], 0)));
        for (let at = 0; at < n; at += 1) {
          slope[at] += (row.kept - p) * x[at];
          for (let to = 0; to < n; to += 1) curve[at][to] += p * (1 - p) * x[at] * x[to];
        }
      }
      const wide = curve.map((one, at) => [...one, ...Array.from({ length: n }, (_, to) => (at === to ? 1 : 0))]);
      for (let at = 0; at < n; at += 1) {
        const by = wide[at][at];
        wide[at] = wide[at].map((value) => value / by);
        for (let to = 0; to < n; to += 1) if (to !== at) { const take = wide[to][at]; wide[to] = wide[to].map((value, k) => value - take * wide[at][k]); }
      }
      inverse = wide.map((one) => one.slice(n));
      weights = weights.map((value, at) => value + inverse[at].reduce((sum, one, to) => sum + one * slope[to], 0));
    }
    return weights.map((value, at) => `${value.toFixed(2)} ± ${Math.sqrt(inverse[at][at]).toFixed(2)}`);
  };
  const evened = sides.filter((row) => row.ratio > EDGE);
  if (evened.length >= 60) {
    const [one, two, three, levels] = fit(evened, [(row) => Number(row.size === 1), (row) => Number(row.size === 2), (row) => Number(row.size >= 3), (row) => Math.log(row.levels)]);
    console.log(`  od czego zależy obrona (${evened.length} walk z karą albo tuż przed nią): sam ${one}; dwoje ${two}; troje ${three}; logarytm stosunku poziomów ${levels}`);
  }
  for (const [name, who] of [['klasa obrońcy', 'target_id'], ['klasa Najeźdźcy', 'invader_id']])
    line(`${name}, silniejszy Najeźdźca`, await select(`SELECT c.class_id AS name, COUNT(*) AS n, SUM(i.winner = 'target') AS kept FROM invasions i JOIN characters c ON c.id = i.${who} WHERE ${settled('i.')} AND i.ratio > 1.2 GROUP BY c.class_id ORDER BY c.class_id`));
  const tries = await select(`SELECT n, COUNT(*) AS people, SUM(won = 0) AS none FROM (SELECT invader_id, COUNT(*) AS n, SUM(winner = 'invader') AS won FROM invasions WHERE ${settled()} AND invader_id IS NOT NULL GROUP BY invader_id) GROUP BY n ORDER BY n`);
  console.log(`  Najeźdźcy według liczby najazdów: ${tries.map((row) => `${row.n}: ${row.people < LEAST ? `<${LEAST}` : `${row.people}, bez wygranej ${share(row.none, row.people)}`}`).join('; ')}`);
}

// How fast the levels come now (the author, 26.12.2026: „wolniejszy lvl curve bo
// duzo boostów doszło”, after a player's „wybił 80 level w dwa dni a 180 w 10”):
// the levels of the characters played in the last two days, by how many days ago
// each was made. Quartiles and the ninth tenth only, of eight and more.
console.log('== Tempo: poziom postaci i klasy według wieku postaci (grający przez ostatnie 2 dni)');
const ages = await select(`SELECT (? - created_at) / 86400000.0 AS days, level, class_level FROM characters WHERE role IN ('player', 'aside') AND seen_at > ? AND created_at > ?`, [Date.now(), Date.now() - 2 * 24 * HOUR, Date.now() - 60 * 24 * HOUR]);
for (const [from, to] of [[0, 1], [1, 2], [2, 3], [3, 4], [4, 6], [6, 8], [8, 10], [10, 13], [13, 17], [17, 22], [22, 28], [28, 36], [36, 46], [46, 60]]) {
  const some = ages.filter((row) => row.days >= from && row.days < to);
  if (some.length < 8) {
    console.log(`  ${from}–${to} dni: za mało postaci`);
    continue;
  }
  const part = (key, share) => some.map((row) => row[key]).sort((a, b) => a - b)[Math.min(some.length - 1, Math.floor(share * some.length))];
  console.log(`  ${from}–${to} dni: ${some.length} postaci, poziom ${part('level', 0.25)} / ${part('level', 0.5)} / ${part('level', 0.75)} / ${part('level', 0.9)} (ćwierć, połowa, trzy czwarte, dziewięć dziesiątych), klasa ${part('class_level', 0.5)} / ${part('class_level', 0.9)}`);
}

// The Teren Bractw (brotherhood-place.js), in the game since 0.8.80: how many
// of the characters in the game in the last day from level 20 have come to
// the glade, and how many have done something there since.
const glade = await one(
  `SELECT COUNT(*) AS grown, COALESCE(SUM(p.character_id IS NOT NULL), 0) AS came, COALESCE(SUM(p.version > 3), 0) AS played
   FROM characters c LEFT JOIN brotherhood_places p ON p.character_id = c.id WHERE c.role IN ('player', 'aside') AND c.level >= 20 AND c.seen_at > ?`,
  [now - DAY],
);
console.log('== Teren Bractw');
console.log(`  postaci od 20. poziomu w grze przez ostatnią dobę ${few(glade.grown)}, na polanie było ${few(glade.came)} (${share(glade.came, glade.grown)}), coś tam zrobiło ${few(glade.played)}`);
// Who had a standing with the Bractwa before the glade, and who of them took
// its gifts (`before.paid`, or `gifted` once the glade is off again).
const known = rules.settlement.standings[1].points;
const gifts = await one(
  `SELECT COUNT(*) AS n, COALESCE(SUM(paid), 0) AS paid, COALESCE(SUM(seen), 0) AS seen, COALESCE(SUM(seen AND paid), 0) AS seenPaid FROM (
     SELECT COALESCE(json_extract(c.settlement, '$.before.paid'), json_extract(c.settlement, '$.gifted')) IS NOT NULL AS paid, c.seen_at > ? AS seen
     FROM characters c WHERE c.role IN ('player', 'aside') AND json_valid(c.settlement) AND EXISTS (
       SELECT 1 FROM json_each(COALESCE(json_extract(c.settlement, '$.before.reputation'), json_extract(c.settlement, '$.reputation'), '{}')) r WHERE r.value >= ?))`,
  [now - 7 * DAY, known],
);
console.log(`  znanych w Bractwach co najmniej jako Znajomy ${few(gifts.n)}, podarunki „Nowego początku” wzięło ${few(gifts.paid)}; z grających w ostatnim tygodniu ${few(gifts.seenPaid)} z ${few(gifts.seen)}`);
// The gifts waiting in the Osada since 0.8.82 (migration 0333), by who has
// not taken them yet; nothing before that version.
const left = await one("SELECT (SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'standing_gifts') AS there", []);
if (left.there > 0) {
  const waiting = await one('SELECT COUNT(*) AS n, COALESCE(SUM(c.seen_at > ?), 0) AS seen FROM standing_gifts g JOIN characters c ON c.id = g.character_id', [now - 7 * DAY]);
  const taken = await one("SELECT COUNT(*) AS n FROM characters c WHERE json_valid(c.settlement) AND COALESCE(json_extract(c.settlement, '$.before.paid'), json_extract(c.settlement, '$.gifted')) IS NOT NULL", []);
  console.log(`  podarunki w Osadzie: czekają na ${few(waiting.n)} postaci (z grających w ostatnim tygodniu ${few(waiting.seen)}), odebrane razem z polaną przez ${few(taken.n)}`);
}

// The Sklep Systemu's Fridays (friday-sale.js): the goods cheaper on the last
// two, by their names in the shop.
const names = Object.fromEntries((rules.cosmetics ?? []).map((good) => [good.id, good.name]));
for (const friday of await select('SELECT day, goods, percent FROM friday_sales ORDER BY day DESC LIMIT 2')) {
  console.log(`== Sklep Systemu, piątek ${friday.day}: taniej o ${friday.percent}%: ${JSON.parse(friday.goods).map((id) => names[id] ?? id).join(', ')}`);
}

// What the professions bring, for the author's question of a new source of
// gold (25.12.2026): how far those who play got in Zielarstwo, and what the
// Awatary work at now. Groups of fewer than LEAST not said.
console.log('== Zielarstwo i Awatary (grający w ostatnim tygodniu, od 20. poziomu)');
const herbal = await one(
  `SELECT COUNT(*) AS n, COALESCE(SUM(level >= 50), 0) AS fifty, COALESCE(SUM(level >= 100), 0) AS hundred, COALESCE(SUM(level >= 150), 0) AS more FROM (
     SELECT COALESCE(json_extract(c.professions, '$.herbalism.level'), 0) AS level FROM characters c WHERE c.role IN ('player', 'aside') AND c.level >= 20 AND c.seen_at > ? AND json_valid(c.professions))`,
  [now - 7 * DAY],
);
console.log(`  postaci ${few(herbal.n)}; Zielarstwo od 50. poziomu ${few(herbal.fifty)}, od 100. ${few(herbal.hundred)}, od 150. ${few(herbal.more)}`);
for (const [name, table] of [['pierwszy Awatar', 'avatar_activities'], ['drugi Awatar', 'avatar2_activities']]) {
  const kinds = await select(`SELECT a.kind AS kind, COUNT(*) AS n FROM ${table} a JOIN characters c ON c.id = a.character_id WHERE c.seen_at > ? AND a.ends_at > ? GROUP BY a.kind ORDER BY n DESC`, [now - 7 * DAY, now]);
  console.log(`  ${name} teraz: ${kinds.map(({ kind, n }) => `${kind} ${few(n)}`).join(', ') || 'nic'}`);
}

// The goods of a guild gone by itself that came to the Skrzynia Konta as
// items (till 0.8.83, guilds.js): how many there are, and what the chests of
// the guilds hold.
const broken = await one("SELECT COUNT(*) AS n FROM chest_items WHERE json_extract(data, '$.goods') IS NOT NULL", []);
const held = await one("SELECT COUNT(*) AS n, COALESCE(SUM(json_extract(data, '$.goods') IS NOT NULL), 0) AS goods, COUNT(DISTINCT guild_id) AS guilds FROM guild_chest", []);
console.log(`== Skrzynie Gildii: ${few(held.guilds)} gildii, ${few(held.n)} wierszy, z tego paczek towarów ${few(held.goods)}; towarów zapisanych w Skrzyni Konta jako przedmioty: ${broken.n === 0 ? 'żadnego' : broken.n < 3 ? 'kilka' : broken.n}`);

// What the characters keep of the camp's resources and what their camp makes
// of them, by bands of levels (for the costs of a module built of wood and
// stone; the author, 26.12.2026): medians and upper quarters rounded to two
// figures, bands of at least STOCKED characters seen these three days.
const STOCKED = 8;
const rounded = (n) => (n > 0 ? Number(n.toPrecision(2)) : 0);
const stocks = await select(
  `SELECT c.level AS level, COALESCE(json_extract(c.resources, '$.wood'), 0) AS wood, COALESCE(json_extract(c.resources, '$.stone'), 0) AS stone, c.gold AS gold,
     (SELECT MAX(b.level) FROM buildings b WHERE b.character_id = c.id AND b.building_id = 'sawmill') AS sawmill,
     (SELECT MAX(b.level) FROM buildings b WHERE b.character_id = c.id AND b.building_id = 'quarry') AS quarry,
     (SELECT COUNT(*) FROM buildings b WHERE b.character_id = c.id AND b.level >= 10) AS tens
   FROM characters c WHERE c.role IN ('player', 'aside') AND c.seen_at > ?`,
  [now - 3 * DAY],
);
console.log('== Zapasy drewna i kamienia (grający przez ostatnie 3 dni)');
for (const [from, to] of [[1, 29], [30, 59], [60, 99], [100, 149], [150, 199], [200, 999]]) {
  const rows = stocks.filter(({ level }) => level >= from && level <= to);
  if (rows.length < STOCKED) continue;
  const at = (key, share) => rounded([...rows].map((row) => Number(row[key] ?? 0)).sort((a, b) => a - b)[Math.floor(share * (rows.length - 1))]);
  console.log(`  poz. ${from}–${to}: ${rows.length} postaci; drewno ${at('wood', 0.5)} / ${at('wood', 0.75)} / ${at('wood', 0.9)}, kamień ${at('stone', 0.5)} / ${at('stone', 0.75)} / ${at('stone', 0.9)}, złoto ${at('gold', 0.5)} / ${at('gold', 0.75)} (połowa, trzy czwarte, dziewięć dziesiątych), Tartak ${at('sawmill', 0.5)}, Kamieniołom ${at('quarry', 0.5)}, budynków na 10. poziomie ${at('tens', 0.5)}`);
}
