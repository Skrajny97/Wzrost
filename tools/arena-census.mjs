// How the live game's Arena goes, class by class and form by form (the
// author, 9.12.2026: in the Arena too, those who deal magic damage outclass
// the rest, while tools/pvp-arena-sim.mjs, with equal gear, has the Mag
// winning less than the other classes). Only reading, with the deploy's
// Cloudflare token, the live database's Arena:
//   - the duels fought since a moment (the fight each keeps, with both
//     sides' class, form and level as they were then): how often each form
//     wins as the attacker and as the defender, and each class against each
//     class, all of them and those of near levels (15 or fewer apart);
//   - the characters of the Arena now: how many of each class, and the
//     classes and forms of the best 10, 20 and 50 by Arena Points.
// The repository is public, so it prints no name, no id and nothing of a
// player: only classes, forms, counts, shares and levels in sums.
// Run by .github/workflows/arena-census.yml, or by hand with the variables.
//
//   node tools/arena-census.mjs

import { readFileSync } from 'node:fs';

const token = String(process.env.CLOUDFLARE_API_TOKEN ?? '').trim();
const account = String(process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
if (!token || !account) {
  console.log('no Cloudflare token or account');
  process.exit(1);
}
const clean = (text) => String(text ?? '').replace(/[^\s@]+@[^\s@]+/g, '[e-mail]').replace(/\d{6,}/g, '[number]').slice(0, 600);

// The moments the Arena's rules changed (deploys of the game, UTC).
// A form is listed from `least` duels in the period.
const PERIODS = [
  ['0.6.57 (Arena on real stats) → now', '2026-12-08T11:14:05Z', null, 10],
  ['0.6.57 → 0.6.74 (Wola gives Odporność na magię)', '2026-12-08T11:14:05Z', '2026-12-09T10:34:37Z', 10],
  ['0.6.74 → now', '2026-12-09T10:34:37Z', null, 6],
  ['0.6.79 (magic as everywhere) → now', '2026-12-09T15:31:11Z', null, 6],
];

const evolutions = JSON.parse(readFileSync(new URL('../data/evolutions.json', import.meta.url), 'utf8'));
const classes = JSON.parse(readFileSync(new URL('../data/classes.json', import.meta.url), 'utf8'));
const classList = Array.isArray(classes) ? classes : (classes.classes ?? []);
const className = Object.fromEntries(classList.map((one) => [one.id, one.name]));
const formName = Object.fromEntries(evolutions.evolutions.map((one) => [one.id, one.name]));
const classOrder = ['warrior', 'archer', 'mage', 'cleric', 'shadow'];
const nameOf = (classId, form) => (form ? `${formName[form] ?? form} (${className[classId] ?? classId})` : `${className[classId] ?? classId}, bez ewolucji`);
const pct = (part, whole) => (whole ? `${((100 * part) / whole).toFixed(1)}%` : '-');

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

// Both sides of every duel since `from` (to `to`), as the fight kept them.
const duels = (from, to) =>
  sql(
    `WITH f AS (
       SELECT result,
         json_extract(fight, '$.allies[0].classId') AS ac, COALESCE(json_extract(fight, '$.allies[0].evolution'), '') AS ae,
         json_extract(fight, '$.allies[0].level') AS al,
         json_extract(fight, '$.enemies[0].classId') AS dc, COALESCE(json_extract(fight, '$.enemies[0].evolution'), '') AS de,
         json_extract(fight, '$.enemies[0].level') AS dl
       FROM arena_fights WHERE created_at >= ? AND created_at < ? AND fight IS NOT NULL
     )
     SELECT ac, ae, dc, de, COUNT(*) AS n, SUM(result = 'win') AS w, SUM(result = 'draw') AS d,
       SUM(ABS(al - dl) <= 15) AS nn, SUM(ABS(al - dl) <= 15 AND result = 'win') AS nw, SUM(ABS(al - dl) <= 15 AND result = 'draw') AS nd,
       SUM(al) AS als, SUM(dl) AS dls
     FROM f GROUP BY ac, ae, dc, de`,
    [Date.parse(from), to ? Date.parse(to) : Date.now() + 86400000],
  );

for (const [label, from, to, least] of PERIODS) {
  const rows = await duels(from, to);
  const total = rows.reduce((sum, row) => sum + row.n, 0);
  console.log(`\n=== ${label}: ${total} pojedynków ===`);
  if (!total) continue;
  // A form's score: its wins as the attacker and as the defender, a draw
  // as half, of all its duels; levels as the average of its sides.
  const forms = new Map();
  const add = (classId, form, fights, wins, draws, levels) => {
    const key = `${classId}|${form}`;
    const one = forms.get(key) ?? { classId, form, fights: 0, wins: 0, draws: 0, levels: 0 };
    one.fights += fights;
    one.wins += wins;
    one.draws += draws;
    one.levels += levels;
    forms.set(key, one);
  };
  const matrix = {};
  const near = {};
  for (const row of rows) {
    add(row.ac, row.ae, row.n, row.w, row.d, row.als);
    add(row.dc, row.de, row.n, row.n - row.w - row.d, row.d, row.dls);
    for (const [table, n, w, d] of [[matrix, row.n, row.w, row.d], [near, row.nn, row.nw, row.nd]]) {
      for (const [mine, theirs, won] of [[row.ac, row.dc, w], [row.dc, row.ac, n - w - d]]) {
        table[mine] ??= {};
        table[mine][theirs] ??= { n: 0, score: 0 };
        table[mine][theirs].n += n;
        table[mine][theirs].score += won + d / 2;
      }
    }
  }
  const byClass = {};
  for (const one of forms.values()) {
    byClass[one.classId] ??= { fights: 0, score: 0 };
    byClass[one.classId].fights += one.fights;
    byClass[one.classId].score += one.wins + one.draws / 2;
  }
  console.log('Klasy (wygrane jako atakujący i obrońca, remis za pół):');
  for (const id of classOrder) if (byClass[id]) console.log(`  ${className[id]}: ${pct(byClass[id].score, byClass[id].fights)} z ${byClass[id].fights}`);
  for (const [title, table] of [['Klasa z klasą, wszystkie pojedynki', matrix], ['Klasa z klasą, poziomy różne najwyżej o 15', near]]) {
    console.log(`${title} (wygrane klasy z wiersza, liczba pojedynków):`);
    for (const mine of classOrder) {
      if (!table[mine]) continue;
      const cells = classOrder.map((theirs) => {
        const cell = table[mine][theirs];
        return `${className[theirs]} ${cell?.n ? `${pct(cell.score, cell.n)}/${cell.n}` : '-'}`;
      });
      console.log(`  ${className[mine]}: ${cells.join(', ')}`);
    }
  }
  console.log(`Formy z co najmniej ${least} pojedynkami (wygrane, liczba, średni poziom):`);
  [...forms.values()]
    .filter((one) => one.fights >= least)
    .sort((a, b) => (b.wins + b.draws / 2) / b.fights - (a.wins + a.draws / 2) / a.fights)
    .forEach((one) => console.log(`  ${nameOf(one.classId, one.form)}: ${pct(one.wins + one.draws / 2, one.fights)} z ${one.fights}, poziom ${Math.round(one.levels / one.fights)}`));
  const few = [...forms.values()].filter((one) => one.fights < least).reduce((sum, one) => sum + one.fights, 0);
  if (few) console.log(`  (formy z mniej niż ${least} pojedynkami: razem ${few} udziałów)`);
}

// The judge's verdicts (the author, 10.12.2026, of a duel lost „4% wobec
// 0%” with 43% of the HP bar left: „takie błędy są często”): of the duels
// the judge ended, those whose verdict goes against the HP bars at the end
// (the side with clearly more of its bar left did not win), and whether
// the blows the summons took (1496 A: counted as if they hit the summoner)
// made it so. The bars as the playback shows them: each side's last HP in
// the fight's events. Only counts, shares, classes and forms.
const JUDGED = [
  ['0.6.57 (Arena on real stats) → now', '2026-12-08T11:14:05Z'],
  ['0.6.79 → now', '2026-12-09T15:31:11Z'],
];
const judged = (from) =>
  sql(
    `WITH lim AS MATERIALIZED (
       SELECT id, result, fight, json_extract(fight, '$.allies[0].id') AS aid, json_extract(fight, '$.enemies[0].id') AS eid
       FROM arena_fights WHERE created_at >= ? AND fight IS NOT NULL AND json_extract(fight, '$.events[#-1].kind') = 'limit'
     ),
     ev AS MATERIALIZED (
       SELECT lim.id AS fid, lim.aid, lim.eid, CAST(e.key AS INTEGER) AS k,
         json_extract(e.value, '$.target') AS target, json_extract(e.value, '$.hp') AS hp,
         json_extract(e.value, '$.kind') AS kind, json_extract(e.value, '$.state') AS state, json_extract(e.value, '$.damage') AS damage
       FROM lim, json_each(lim.fight, '$.events') AS e
     ),
     ahp AS (SELECT fid, MAX(k) AS mk, hp FROM ev WHERE target = aid AND hp IS NOT NULL GROUP BY fid),
     ehp AS (SELECT fid, MAX(k) AS mk, hp FROM ev WHERE target = eid AND hp IS NOT NULL GROUP BY fid),
     soak AS (
       SELECT fid, SUM(CASE WHEN target = aid THEN damage ELSE 0 END) AS atook, SUM(CASE WHEN target = eid THEN damage ELSE 0 END) AS etook
       FROM ev WHERE kind = 'summon' AND state = 'hit' GROUP BY fid
     )
     SELECT lim.result AS r,
       json_extract(lim.fight, '$.allies[0].classId') AS ac, COALESCE(json_extract(lim.fight, '$.allies[0].evolution'), '') AS ae,
       json_extract(lim.fight, '$.enemies[0].classId') AS dc, COALESCE(json_extract(lim.fight, '$.enemies[0].evolution'), '') AS de,
       json_extract(lim.fight, '$.allies[0].maxHp') AS amax, json_extract(lim.fight, '$.enemies[0].maxHp') AS emax,
       ahp.hp AS ahp, ehp.hp AS ehp, COALESCE(soak.atook, 0) AS atook, COALESCE(soak.etook, 0) AS etook
     FROM lim LEFT JOIN ahp ON ahp.fid = lim.id LEFT JOIN ehp ON ehp.fid = lim.id LEFT JOIN soak ON soak.fid = lim.id`,
    [Date.parse(from)],
  );
for (const [label, from] of JUDGED) {
  const all = (await sql('SELECT COUNT(*) AS n FROM arena_fights WHERE created_at >= ? AND fight IS NOT NULL', [Date.parse(from)]))[0]?.n ?? 0;
  const rows = await judged(from);
  console.log(`\n=== Sędzia, ${label}: ${all} pojedynków, ${rows.length} zakończył sędzia (${pct(rows.length, all)}) ===`);
  if (!rows.length) continue;
  let against = 0;
  let evenBars = 0;
  let bySummons = 0;
  let withSummons = 0;
  let barLeft = 0;
  let tookShare = 0;
  const losers = new Map();
  for (const row of rows) {
    const bars = { a: (row.ahp ?? row.amax) / row.amax, d: (row.ehp ?? row.emax) / row.emax };
    const took = { a: row.atook / row.amax, d: row.etook / row.emax };
    if (row.atook > 0 || row.etook > 0) withSummons += 1;
    const ahead = bars.a - bars.d > 0.02 ? 'a' : bars.d - bars.a > 0.02 ? 'd' : null;
    const won = row.r === 'win' ? 'a' : row.r === 'loss' ? 'd' : null;
    if (!ahead) {
      if (won) evenBars += 1;
      continue;
    }
    if (won === ahead) continue;
    against += 1;
    if (took[ahead] > 0) {
      bySummons += 1;
      barLeft += bars[ahead];
      tookShare += took[ahead];
    }
    const key = ahead === 'a' ? `${row.ac}|${row.ae}` : `${row.dc}|${row.de}`;
    losers.set(key, (losers.get(key) ?? 0) + 1);
  }
  console.log(`  z przywołańcami, które przyjęły ciosy: ${withSummons} (${pct(withSummons, rows.length)})`);
  console.log(`  werdykt wbrew paskom HP (wyraźnie dłuższy pasek nie wygrał): ${against} (${pct(against, rows.length)} walk sędziego, ${pct(against, all)} wszystkich)`);
  console.log(`    w tym przez ciosy przyjęte przez przywołańce: ${bySummons}; bez przywołańców: ${against - bySummons}`);
  if (bySummons) console.log(`    średnio u przegranego przez przywołańce: pasek HP ${pct(barLeft, bySummons)}, ciosy przyjęte przez przywołańce ${pct(tookShare, bySummons)} jego HP`);
  console.log(`  prawie równe paski, a sędzia dał wygraną: ${evenBars}`);
  const list = [...losers].sort((a, b) => b[1] - a[1]).map(([key, n]) => `${nameOf(...key.split('|'))} ${n}`);
  if (list.length) console.log(`  kto przegrał wbrew paskom: ${list.join(', ')}`);
}

// The Arena now: its characters by class, and the best by Arena Points.
const all = await sql('SELECT c.class_id AS c, COUNT(*) AS n, AVG(c.level) AS lv, AVG(r.rating) AS rt FROM arena_ratings r JOIN characters c ON c.id = r.character_id GROUP BY c.class_id');
console.log('\n=== Postacie na Arenie teraz ===');
for (const row of all) console.log(`  ${className[row.c] ?? row.c}: ${row.n}, średni poziom ${Math.round(row.lv)}, średnio ${Math.round(row.rt)} Punktów Areny`);
const best = await sql('SELECT c.class_id AS c, COALESCE(c.evolution, \'\') AS e, c.level AS lv FROM arena_ratings r JOIN characters c ON c.id = r.character_id ORDER BY r.rating DESC LIMIT 50');
for (const size of [10, 20, 50]) {
  const top = best.slice(0, size);
  const count = (key) => top.reduce((map, row) => map.set(key(row), (map.get(key(row)) ?? 0) + 1), new Map());
  const classes = [...count((row) => row.c)].sort((a, b) => b[1] - a[1]).map(([id, n]) => `${className[id] ?? id} ${n}`);
  const levels = top.map((row) => row.lv).sort((a, b) => a - b);
  console.log(`Najlepsze ${size} (poziomy ${levels[0] ?? '-'}–${levels.at(-1) ?? '-'}): ${classes.join(', ')}`);
  if (size === 20) {
    const formsTop = [...count((row) => `${row.c}|${row.e}`)].sort((a, b) => b[1] - a[1]).map(([key, n]) => `${nameOf(...key.split('|'))} ${n}`);
    console.log(`  formy: ${formsTop.join(', ')}`);
  }
}
