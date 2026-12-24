// How the live game's Arena goes, class by class and form by form (the
// author, 9.12.2026: in the Arena too, those who deal magic damage outclass
// the rest, while tools/pvp-arena-sim.mjs, with equal gear, has the Mag
// winning less than the other classes). Only reading, with the deploy's
// Cloudflare token, the live database's Arena:
//   - the duels fought since a moment (the fight each keeps, with both
//     sides' class, form and level as they were then): how often each form
//     wins as the attacker and as the defender, and each class against each
//     class, all of them and those of near levels (15 or fewer apart);
//   - the same duels by the level of each side, in bands of 50 levels
//     (the author, 10.12.2026, of an Archer lost to a Licz: „Dlaczego
//     Łucznika nie wzmacniasz tylko te klasy które sobie lepiej radzą do
//     cholery”): each class at its level, and the Archer against each
//     class at its level;
//   - the characters of the Arena now: how many of each class, and the
//     classes and forms of the best 10, 20 and 50 by Arena Points.
// The repository is public, so it prints no name, no id and nothing of a
// player: only classes, forms, counts, shares and levels in sums.
// Run by .github/workflows/arena-census.yml, or by hand with the variables.
//
//   node tools/arena-census.mjs

import { sealed } from './seal.mjs';
import { givenPoints } from './given-points.mjs';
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
  ['0.6.91 (judge by HP bars, Kleryk and mages up) → now', '2026-12-10T10:11:19Z', null, 4],
  ['0.7.2 (Wola ×2) → 0.7.23', '2026-12-10T21:47:53Z', '2026-12-11T21:38:24Z', 4],
  ['0.7.23 (armour gives Odporność na magię as Pancerz, spells pierce 70%) → 0.7.26', '2026-12-11T21:38:24Z', '2026-12-12T02:15:25Z', 2],
  ['0.7.26 (spells ×1.5 instead of the pierce, the Łucznik pierces up to 30%, nine forms evened out) → 0.7.27', '2026-12-12T02:15:25Z', '2026-12-12T08:19:21Z', 2],
  ['0.7.27 (weapon forms ×1.1, six magic forms ×0.9) → 0.7.28', '2026-12-12T08:19:21Z', '2026-12-12T08:46:52Z', 2],
  ['0.7.28 (the nine test-driven magic buffs of 0.7.26 taken back) → 0.7.32', '2026-12-12T08:46:52Z', '2026-12-12T19:02:55Z', 2],
  ['0.7.32 (rivals of a similar level, leagues, the Kleryk and reflection in duels, summons at 70%) → 0.7.50', '2026-12-12T19:02:55Z', '2026-12-13T19:46:12Z', 2],
  ['0.7.50 (the Kleryk\'s skills ×1.1) → 0.7.60', '2026-12-13T19:46:12Z', '2026-12-15T11:51:31Z', 2],
  ['0.7.60 (Skrytobójca ×1.2, Licz and the Cień without an evolution ×1.1) → 0.7.63', '2026-12-15T11:51:31Z', '2026-12-15T13:35:42Z', 2],
  ['0.7.63 (Mistrz Łuku, Inkwizytor ×1.2, Prorok ×1.11, Pan Zimy\'s Wieczna zima 35%) → now', '2026-12-15T13:35:42Z', null, 2],
];
// SINCE (and TO): only the duels between two moments, a form from 30 of them,
// and nothing more is read (the look right after a change of the balance).
const { SINCE, TO } = process.env;
if (SINCE) PERIODS.splice(0, PERIODS.length, [`${SINCE} → ${TO ?? 'teraz'}`, SINCE, TO ?? null, 30]);

const evolutions = JSON.parse(readFileSync(new URL('../data/evolutions.json', import.meta.url), 'utf8'));
const classes = JSON.parse(readFileSync(new URL('../data/classes.json', import.meta.url), 'utf8'));
const classList = Array.isArray(classes) ? classes : (classes.classes ?? []);
const className = Object.fromEntries(classList.map((one) => [one.id, one.name]));
const formName = Object.fromEntries(evolutions.evolutions.map((one) => [one.id, one.name]));
const classOrder = ['warrior', 'archer', 'mage', 'cleric', 'shadow'];
const nameOf = (classId, form) => (form ? `${formName[form] ?? form} (${className[classId] ?? classId})` : `${className[classId] ?? classId}, bez ewolucji`);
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

// The same duels by each side's level band (BANDS: the lowest level of
// each band).
const BANDS = [0, 150, 200, 250, 300];
const bandName = (index) => (index === 0 ? `do ${BANDS[1] - 1}` : index === BANDS.length - 1 ? `${BANDS[index]}+` : `${BANDS[index]}–${BANDS[index + 1] - 1}`);
const bandOf = (column) => `CASE ${BANDS.slice(1)
  .map((level, index) => `WHEN ${column} < ${level} THEN ${index}`)
  .join(' ')} ELSE ${BANDS.length - 1} END`;
const banded = (from, to) =>
  sql(
    `WITH f AS (
       SELECT result,
         json_extract(fight, '$.allies[0].classId') AS ac, json_extract(fight, '$.allies[0].level') AS al,
         json_extract(fight, '$.enemies[0].classId') AS dc, json_extract(fight, '$.enemies[0].level') AS dl
       FROM arena_fights WHERE created_at >= ? AND created_at < ? AND fight IS NOT NULL
     )
     SELECT ac, dc, ${bandOf('al')} AS ab, ${bandOf('dl')} AS db, COUNT(*) AS n, SUM(result = 'win') AS w, SUM(result = 'draw') AS d
     FROM f GROUP BY ac, dc, ab, db`,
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
  // Each form's characters in the period: a form's line needs at least 3
  // (the repository is public).
  const people = new Map(
    (
      await sql(
        `WITH f AS (
           SELECT attacker_id AS a, defender_id AS d,
             json_extract(fight, '$.allies[0].classId') AS ac, COALESCE(json_extract(fight, '$.allies[0].evolution'), '') AS ae,
             json_extract(fight, '$.enemies[0].classId') AS dc, COALESCE(json_extract(fight, '$.enemies[0].evolution'), '') AS de
           FROM arena_fights WHERE created_at >= ? AND created_at < ? AND fight IS NOT NULL
         )
         SELECT c, e, COUNT(DISTINCT id) AS n FROM (SELECT ac AS c, ae AS e, a AS id FROM f UNION ALL SELECT dc, de, d FROM f) GROUP BY c, e`,
        [Date.parse(from), to ? Date.parse(to) : Date.now() + 86400000],
      )
    ).map((row) => [`${row.c}|${row.e}`, row.n]),
  );
  console.log(`Formy z co najmniej ${least} pojedynkami i 3 postaciami (wygrane, liczba, średni poziom):`);
  [...forms.values()]
    .filter((one) => one.fights >= least && (people.get(`${one.classId}|${one.form}`) ?? 0) >= 3)
    .sort((a, b) => (b.wins + b.draws / 2) / b.fights - (a.wins + a.draws / 2) / a.fights)
    .forEach((one) => console.log(`  ${nameOf(one.classId, one.form)}: ${pct(one.wins + one.draws / 2, one.fights)} z ${one.fights}, poziom ${Math.round(one.levels / one.fights)}`));
  const few = [...forms.values()].filter((one) => one.fights < least || (people.get(`${one.classId}|${one.form}`) ?? 0) < 3).reduce((sum, one) => sum + one.fights, 0);
  if (few) console.log(`  (formy z mniej niż ${least} pojedynkami albo 3 postaciami: razem ${few} udziałów)`);
  // Each class by its level band, and the Archer by its level band against
  // each class (a side's score: wins, a draw as half).
  const levels = {};
  const archer = {};
  const tally = (table, key, band, n, score) => {
    table[key] ??= {};
    table[key][band] ??= { n: 0, score: 0 };
    table[key][band].n += n;
    table[key][band].score += score;
  };
  for (const row of await banded(from, to)) {
    const lost = row.n - row.w - row.d;
    for (const [mine, theirs, band, score] of [
      [row.ac, row.dc, row.ab, row.w + row.d / 2],
      [row.dc, row.ac, row.db, lost + row.d / 2],
    ]) {
      tally(levels, mine, band, row.n, score);
      if (mine === 'archer') tally(archer, theirs, band, row.n, score);
    }
  }
  const line = (table) =>
    BANDS.map((_, band) => table?.[band])
      .map((cell, band) => (cell?.n ? `${bandName(band)} ${pct(cell.score, cell.n)}/${cell.n}` : null))
      .filter(Boolean)
      .join(', ') || '-';
  console.log('Klasy według swojego poziomu (wygrane/liczba pojedynków):');
  for (const id of classOrder) if (levels[id]) console.log(`  ${className[id]}: ${line(levels[id])}`);
  console.log('Łucznik według swojego poziomu przeciw klasom (wygrane Łucznika/liczba):');
  for (const id of classOrder) if (archer[id]) console.log(`  przeciw: ${className[id]}: ${line(archer[id])}`);
}

if (SINCE) process.exit(0);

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

// The live characters beside the model of tools/pvp-arena-sim.mjs (1617,
// the author, 10.12.2026: „Wzmocnij Łucznika i jego formy skoro tak
// przegrywa”, while the simulation, with equal gear, has the Archer win
// about half its duels): each side of each duel since 0.6.74 as its fight
// keeps it (HP, damage, armour, dodge, crit, speed), beside the
// simulation's realistic players (tools/difficulty-sim.mjs) of the same
// class, path and level in the same pairing, and the duel's score beside
// the score those players make; then the Arena's characters now, their
// class levels and stat points beside the model's. Only sums and shares by
// class and form, and weapon families by count.
{
  const { loadData } = await import('./validate-data.mjs');
  const { GEAR_SETS, playerOf } = await import('./difficulty-sim.mjs');
  const engine = await import('../src/engine/index.js');
  const content = engine.buildContent(loadData());
  // Each form's path (the skill leading its line, null for the class's
  // first), as tools/pvp-arena-sim.mjs builds its players.
  const pathOf = new Map();
  for (const cls of content.classes) {
    content.skills
      .filter((skill) => skill.classId === cls.id)
      .forEach((skill, index) => {
        for (let form = content.evolutions.find((one) => one.classId === cls.id && !one.from && one.path === skill.id); form; form = engine.nextFormOf(form, content)) {
          pathOf.set(`${cls.id}|${form.id}`, index === 0 ? null : skill.id);
        }
      });
  }
  const players = new Map();
  const modelOf = (classId, level, form) => {
    const path = pathOf.get(`${classId}|${form}`) ?? null;
    const key = `${classId}:${level}:${path}`;
    if (!players.has(key)) {
      players.set(
        key,
        Array.from({ length: GEAR_SETS }, (_, set) => {
          const { character, equipped } = playerOf('realistic', classId, level, content, set, path);
          return { character, equipped, name: `${classId}${set}` };
        }),
      );
    }
    return players.get(key);
  };
  const METRICS = [['hp', 'HP'], ['damage', 'obrażenia'], ['armor', 'pancerz'], ['dodge', 'unik'], ['crit', 'kryt.'], ['speed', 'szybkość']];
  const numbers = (view) => {
    const [low, high] = String(view.damage ?? '0–0').split('–').map(Number);
    return { hp: Number(view.maxHp) || 0, damage: ((low || 0) + (high || 0)) / 2, armor: Number(view.armor) || 0, dodge: Number(view.dodge) || 0, crit: Number(view.crit) || 0, speed: Number(view.speed) || 0 };
  };
  const side = (prefix) =>
    ['classId', 'level', 'maxHp', 'damage', 'armor', 'dodge', 'crit', 'speed'].map((field) => `json_extract(fight, '$.${prefix}[0].${field}') AS ${prefix[0]}_${field}`).join(', ') +
    `, COALESCE(json_extract(fight, '$.${prefix}[0].evolution'), '') AS ${prefix[0]}_evolution, COALESCE(json_extract(fight, '$.${prefix}[0].weaponFamily'), '') AS ${prefix[0]}_family`;
  const [label, from] = ['0.6.74 → now', '2026-12-09T10:34:37Z'];
  const rows = await sql(`SELECT result, attacker_id AS a_id, defender_id AS e_id, ${side('allies')}, ${side('enemies')} FROM arena_fights WHERE created_at >= ? AND fight IS NOT NULL`, [Date.parse(from)]);
  const tallies = new Map();
  const tally = (key) => {
    if (!tallies.has(key)) tallies.set(key, { sides: 0, score: 0, model: 0, people: new Set(), ratio: Object.fromEntries(METRICS.map(([metric]) => [metric, { sum: 0, n: 0 }])) });
    return tallies.get(key);
  };
  const families = new Map();
  const countFamily = (classId, kind, family) => {
    const map = families.get(classId) ?? { live: new Map(), model: new Map() };
    map[kind].set(family || '-', (map[kind].get(family || '-') ?? 0) + 1);
    families.set(classId, map);
  };
  for (const [index, row] of rows.entries()) {
    const sides = { a: { classId: row.a_classId, form: row.a_evolution, level: row.a_level }, e: { classId: row.e_classId, form: row.e_evolution, level: row.e_level } };
    const attackers = modelOf(sides.a.classId, sides.a.level, sides.a.form);
    const defenders = modelOf(sides.e.classId, sides.e.level, sides.e.form);
    const model = { a: Object.fromEntries(METRICS.map(([metric]) => [metric, 0])), e: Object.fromEntries(METRICS.map(([metric]) => [metric, 0])) };
    let modelScore = 0;
    for (let set = 0; set < GEAR_SETS; set++) {
      const duel = engine.arenaDuel({ attacker: attackers[set], defender: defenders[(set + 1) % GEAR_SETS], seed: `census:${index}:${set}` }, content, { record: false });
      modelScore += duel.result === 'win' ? 1 : duel.result === 'draw' ? 0.5 : 0;
      for (const [key, view] of [['a', duel.fight.allies[0]], ['e', duel.fight.enemies[0]]]) {
        const values = numbers(view);
        for (const [metric] of METRICS) model[key][metric] += values[metric] / GEAR_SETS;
        countFamily(sides[key].classId, 'model', view.weaponFamily);
      }
    }
    const score = row.result === 'win' ? 1 : row.result === 'draw' ? 0.5 : 0;
    const expected = modelScore / GEAR_SETS;
    for (const [key, mine, theirs] of [['a', score, expected], ['e', 1 - score, 1 - expected]]) {
      const live = numbers({ maxHp: row[`${key}_maxHp`], damage: row[`${key}_damage`], armor: row[`${key}_armor`], dodge: row[`${key}_dodge`], crit: row[`${key}_crit`], speed: row[`${key}_speed`] });
      for (const name of [sides[key].classId, `${sides[key].classId}|${sides[key].form}`]) {
        const one = tally(name);
        one.sides += 1;
        one.score += mine;
        one.model += theirs;
        one.people.add(row[`${key}_id`]);
        for (const [metric] of METRICS) {
          if (model[key][metric] <= 0) continue;
          one.ratio[metric].sum += live[metric] / model[key][metric];
          one.ratio[metric].n += 1;
        }
      }
      countFamily(sides[key].classId, 'live', row[`${key}_family`]);
    }
  }
  const ratioText = (one) => METRICS.map(([metric, name]) => `${name} ×${one.ratio[metric].n ? (one.ratio[metric].sum / one.ratio[metric].n).toFixed(2) : '-'}`).join(', ');
  const line = (one) => `${one.sides} udziałów, wygrane ${pct(one.score, one.sides)} (model ${pct(one.model, one.sides)}); ${ratioText(one)}`;
  console.log(`\n=== Prawdziwe postacie a model symulacji, ${label}: ${rows.length} pojedynków ===`);
  console.log('(model: gracze symulacji tej samej klasy, ścieżki i poziomu w tych samych parach; liczby prawdziwe jako wielokrotność modelu)');
  for (const id of classOrder) if (tallies.has(id)) console.log(`  ${className[id]}: ${line(tallies.get(id))}`);
  console.log('Formy z co najmniej 6 udziałami i 3 postaciami:');
  [...tallies]
    .filter(([key, one]) => key.includes('|') && one.sides >= 6 && one.people.size >= 3)
    .sort(([, a], [, b]) => b.score / b.sides - a.score / a.sides)
    .forEach(([key, one]) => console.log(`  ${nameOf(...key.split('|'))}: ${line(one)}`));
  console.log('Broń (rodzina: udziały prawdziwe; model):');
  const listed = (map) => [...map].sort((a, b) => b[1] - a[1]).map(([family, n]) => `${family} ${n}`).join(', ');
  for (const id of classOrder) if (families.has(id)) console.log(`  ${className[id]}: ${listed(families.get(id).live)}; model: ${listed(families.get(id).model)}`);

  // The characters of the Arena now: class level and stat points beside the
  // model's of the same class, level and path.
  const characters = await sql("SELECT c.class_id AS c, c.level AS lv, c.class_level AS cl, COALESCE(c.evolution, '') AS e, c.points AS p FROM arena_ratings r JOIN characters c ON c.id = r.character_id");
  const byClass = new Map();
  for (const row of characters) {
    const [model] = modelOf(row.c, row.lv, row.e);
    let points = {};
    try {
      points = givenPoints(JSON.parse(row.p ?? '{}'));
    } catch {
      points = {};
    }
    const share = (stored) => {
      const known = Object.entries(stored ?? {}).filter(([stat, value]) => Object.hasOwn(content.statsById, stat) && Number.isFinite(value) && value > 0);
      const total = known.reduce((sum, [, value]) => sum + value, 0);
      return Object.fromEntries(known.map(([stat, value]) => [stat, total ? value / total : 0]));
    };
    const one = byClass.get(row.c) ?? { n: 0, classLevel: 0, modelLevel: 0, live: {}, model: {} };
    one.n += 1;
    one.classLevel += row.cl ?? 0;
    one.modelLevel += model.character.classLevel ?? 0;
    for (const [kind, stored] of [['live', points], ['model', model.character.points]]) {
      for (const [stat, value] of Object.entries(share(stored))) one[kind][stat] = (one[kind][stat] ?? 0) + value;
    }
    byClass.set(row.c, one);
  }
  console.log('\n=== Postacie na Arenie teraz a model symulacji: poziom klasy i punkty statystyk ===');
  for (const id of classOrder) {
    const one = byClass.get(id);
    if (!one) continue;
    const stats = [...new Set([...Object.keys(one.live), ...Object.keys(one.model)])]
      .sort((a, b) => (one.model[b] ?? 0) + (one.live[b] ?? 0) - (one.model[a] ?? 0) - (one.live[a] ?? 0))
      .map((stat) => `${content.statsById[stat]?.name ?? stat} ${pct(one.live[stat] ?? 0, one.n)} (model ${pct(one.model[stat] ?? 0, one.n)})`);
    console.log(`  ${className[id]}: ${one.n} postaci, poziom klasy średnio ${Math.round(one.classLevel / one.n)} (model ${Math.round(one.modelLevel / one.n)}); punkty: ${stats.join(', ')}`);
  }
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

// Form against form (3003, the author, 20.12.2026: „Niebiański Łucznik
// przegrywa ze słabszym od siebie Królem Nawii na prawdziwej Arenie, więc
// coś te Twoje obliczenia chuja mają do prawdy”): the duels as they were
// fought, since Król Nawii's summons have their whole HP in duels (0.8.23)
// and since his skills grow like the others' (0.8.33), each form's score
// against each other form. Only pairs of forms with at least 3 characters
// on each side (the repository is public), with the sides' mean levels.
{
  const WINDOWS = [
    ['od 0.8.23 (przywołańce w pojedynkach z całym HP)', '2026-12-19T05:40:00Z'],
    ['od 0.8.33 (Legion i Mgła Nawii rosną jak inne umiejętności)', '2026-12-20T07:35:00Z'],
  ];
  for (const [label, from] of WINDOWS) {
    const rows = await sql(
      `WITH f AS (
         SELECT attacker_id AS a, defender_id AS d, result,
           json_extract(fight, '$.allies[0].classId') AS ac, COALESCE(json_extract(fight, '$.allies[0].evolution'), '') AS ae,
           json_extract(fight, '$.allies[0].level') AS al,
           json_extract(fight, '$.enemies[0].classId') AS dc, COALESCE(json_extract(fight, '$.enemies[0].evolution'), '') AS de,
           json_extract(fight, '$.enemies[0].level') AS dl
         FROM arena_fights WHERE created_at >= ? AND fight IS NOT NULL
       ),
       s AS (
         SELECT ac AS mc, ae AS mf, dc AS tc, de AS tf, a AS me, d AS them, al AS ml, dl AS tl,
           CASE result WHEN 'win' THEN 1.0 WHEN 'draw' THEN 0.5 ELSE 0 END AS score FROM f
         UNION ALL
         SELECT dc, de, ac, ae, d, a, dl, al,
           CASE result WHEN 'win' THEN 0 WHEN 'draw' THEN 0.5 ELSE 1.0 END FROM f
       )
       SELECT mc, mf, tc, tf, COUNT(*) AS n, SUM(score) AS score, COUNT(DISTINCT me) AS mine, COUNT(DISTINCT them) AS theirs,
         AVG(ml) AS ml, AVG(tl) AS tl
       FROM s GROUP BY mc, mf, tc, tf`,
      [Date.parse(from)],
    );
    // Each form's characters and score in the window, of all its duels.
    const forms = await sql(
      `WITH f AS (
         SELECT attacker_id AS a, defender_id AS d, result,
           json_extract(fight, '$.allies[0].classId') AS ac, COALESCE(json_extract(fight, '$.allies[0].evolution'), '') AS ae,
           json_extract(fight, '$.enemies[0].classId') AS dc, COALESCE(json_extract(fight, '$.enemies[0].evolution'), '') AS de
         FROM arena_fights WHERE created_at >= ? AND fight IS NOT NULL
       ),
       s AS (
         SELECT ac AS c, ae AS e, a AS id, CASE result WHEN 'win' THEN 1.0 WHEN 'draw' THEN 0.5 ELSE 0 END AS score FROM f
         UNION ALL
         SELECT dc, de, d, CASE result WHEN 'win' THEN 0 WHEN 'draw' THEN 0.5 ELSE 1.0 END FROM f
       )
       SELECT c, e, COUNT(*) AS n, SUM(score) AS score, COUNT(DISTINCT id) AS people FROM s GROUP BY c, e`,
      [Date.parse(from)],
    );
    const total = forms.reduce((sum, row) => sum + row.n, 0) / 2;
    console.log(`\n=== Forma z formą, ${label}: ${Math.round(total)} pojedynków ===`);
    const shown = forms.filter((row) => row.people >= 3 && row.n >= 6).sort((a, b) => b.score / b.n - a.score / a.n);
    console.log(`Formy z co najmniej 3 postaciami (wygrane, liczba walk, postaci): ${shown.map((row) => `${nameOf(row.c, row.e)} ${pct(row.score, row.n)}/${row.n}/${row.people}`).join(', ') || '-'}`);
    const fewer = forms.filter((row) => row.people < 3 && row.e).map((row) => `${nameOf(row.c, row.e)} ${row.people}`);
    if (fewer.length) console.log(`  formy z mniej niż 3 postaciami (tylko ich liczba): ${fewer.join(', ')}`);
    // Their recorded results only sealed (tools/seal.mjs): whole, and against
    // each form they met.
    const alone = forms.filter((row) => row.people < 3 && row.e);
    const told = alone.map((row) => `${nameOf(row.c, row.e)} [postaci ${row.people}]: ${pct(row.score, row.n)} z ${row.n}; ${rows.filter((one) => one.mc === row.c && one.mf === row.e).map((one) => `${nameOf(one.tc, one.tf)} ${one.score}/${one.n}`).join(', ')}`);
    for (const line of sealed(`zapisane ${label}`.replace(/[^A-Za-z0-9. ąćęłńóśźż-]/g, ''), told.join('\n'))) console.log(line);
    const pairs = rows.filter((row) => row.mine >= 3 && row.theirs >= 3 && row.n >= 6 && row.mf && row.tf);
    console.log('Forma przeciw formie (wygrane formy z wiersza / liczba walk; średni poziom: jej i rywala):');
    const byForm = new Map();
    for (const row of pairs) {
      const key = `${row.mc}|${row.mf}`;
      byForm.set(key, [...(byForm.get(key) ?? []), row]);
    }
    for (const [key, list] of [...byForm].sort(([a], [b]) => (nameOf(...a.split('|')) < nameOf(...b.split('|')) ? -1 : 1))) {
      const cells = list.sort((a, b) => b.n - a.n).map((row) => `${nameOf(row.tc, row.tf)} ${pct(row.score, row.n)}/${row.n} (${Math.round(row.ml)} z ${Math.round(row.tl)})`);
      console.log(`  ${nameOf(...key.split('|'))}: ${cells.join('; ')}`);
    }
  }
}
