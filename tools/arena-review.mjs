// The Arena's balance reviewed from the live game alone (the author,
// 12.12.2026, #284: „Zrób przegląd i daj propozycje co tak naprawdę byś
// poprawił, żeby było jak najbardziej sprawiedliwie. Przygotuj naprawdę
// solidne rzeczywiste symulacje, na które poświęcisz sporo uwagi, a nie po
// łebkach”). Four parts, each only reading the live database:
//   1. The duels fought: each form's strength at equal levels, from a
//      logistic model of the attacker's score by the gap of the levels and
//      both forms (held toward the middle, so that a form of few duels says
//      little), beside its plain share; how much the gap of the levels
//      decides a duel, and how often the rivals drawn are far apart.
//   2. The characters of the Arena as they are now, each as the server makes
//      it for a duel (engineCharacter in src/server/characters.js, the
//      simplified mode's points too, and the items it wears remade for its
//      gear as regearWorn does), against those of other accounts at nearly
//      its level, both ways, from fixed seeds: each form's share at equal
//      levels, beside part 1.
//   3. What those duels are made of, by the form: moves, the judge's ends,
//      the damage each side deals by its kind (its own blows and spells,
//      poisons and burns, its summons, reflected), healing and the moves
//      the rival lost to stuns.
//   4. Variants of the rules (VARIANTS) on the same pairs.
// The repository is public: it prints only classes, forms, counts, shares
// and averages of groups, nothing of a player.
// Run by .github/workflows/arena-census.yml, or by hand with the variables.
// ARENA_REVIEW_FAKE=1 runs it on model players (tools/difficulty-sim.mjs)
// and made-up duels instead of the database, to try the code.
//
//   node tools/arena-review.mjs

import { loadData } from './validate-data.mjs';
import { playerOf } from './difficulty-sim.mjs';
import { proposalVariants } from './proposal-variants.mjs';
import { givenPoints } from './given-points.mjs';
import * as engine from '../src/engine/index.js';

const FAKE = process.env.ARENA_REVIEW_FAKE === '1';
// PROPOSAL=1: run in a copy of the game with tools/proposals/*.patch applied
// (.github/workflows/arena-census.yml, #414): the same characters' duels at
// nearly their level (part 2), what they are made of (part 3) and the same
// characters in each form of their class (part 5) under the proposal, and
// nothing more (part 1 reads the same duels, the rest measures the rules).
const PROPOSAL = process.env.PROPOSAL === '1';
if (PROPOSAL) console.log('\n##### PROPOZYCJA (tools/proposals/*.patch): przegląd z nowymi umiejętnościami #####');
const STARTED = performance.now();
const seconds = () => `${((performance.now() - STARTED) / 1000).toFixed(0)} s`;
const raw = loadData();
const content = engine.buildContent(raw);

let sql;
if (!FAKE) {
  const token = String(process.env.CLOUDFLARE_API_TOKEN ?? '').trim();
  const account = String(process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
  if (!token || !account) {
    console.log('no Cloudflare token or account');
    process.exit(1);
  }
  const clean = (text) => String(text ?? '').replace(/[^\s@]+@[^\s@]+/g, '[e-mail]').replace(/\d{6,}/g, '[number]').slice(0, 600);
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
  sql = async (text, params = []) => {
    const read = await cf(`/d1/database/${base.uuid}/query`, { method: 'POST', body: JSON.stringify({ sql: text, params }) });
    if (read.status !== 200) {
      console.log(`  error ${read.status}: ${clean(JSON.stringify(read.answer?.errors ?? []))}`);
      process.exit(1);
    }
    return read.answer?.result?.[0]?.results ?? [];
  };
}

const className = Object.fromEntries(content.classes.map((one) => [one.id, one.name]));
const formName = Object.fromEntries(content.evolutions.map((one) => [one.id, one.name]));
const classOrder = ['warrior', 'archer', 'mage', 'cleric', 'shadow'];
const formKey = (classId, evolution) => `${classId}|${evolution ?? ''}`;
const nameOfKey = (key) => {
  const [classId, form] = key.split('|');
  return form ? `${formName[form] ?? form} (${className[classId] ?? classId})` : `${className[classId] ?? classId}, bez ewolucji`;
};
const pct = (part, whole) => (whole ? `${((100 * part) / whole).toFixed(1)}%` : '-');
const sigmoid = (z) => 1 / (1 + Math.exp(-z));
const fixed = (value, digits = 2) => (Number.isFinite(value) ? value.toFixed(digits) : '-');

// --- Linear algebra for the model (small, dense) ---

// Solves A x = b by Gaussian elimination with partial pivoting.
function solve(matrix, vector) {
  const n = vector.length;
  const a = matrix.map((row, i) => [...row, vector[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
    [a[col], a[pivot]] = [a[pivot], a[col]];
    const lead = a[col][col] || 1e-12;
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = a[row][col] / lead;
      if (factor === 0) continue;
      for (let k = col; k <= n; k++) a[row][k] -= factor * a[col][k];
    }
  }
  return a.map((row, i) => row[n] / (row[i] || 1e-12));
}
const inverseDiagonal = (matrix) =>
  matrix.map((_, i) => {
    const unit = matrix.map((__, j) => (j === i ? 1 : 0));
    return solve(matrix, unit)[i];
  });

// The attacker's score y (1 a win, 0.5 a draw, 0 a loss) as
// logit P = b0 + Σ b_k x_k + f[attacker's form] − f[defender's form], by
// Newton's method with a ridge penalty: `lambda` on the forms (they lean to
// the middle, a form of few duels most), a light one on the rest.
function fitModel(rows, forms, covariates, lambda) {
  const index = new Map(forms.map((form, i) => [form, 1 + covariates + i]));
  const size = 1 + covariates + forms.length;
  const w = new Array(size).fill(0);
  let hessian = [];
  let loglik = 0;
  for (let round = 0; round < 60; round++) {
    const grad = new Array(size).fill(0);
    hessian = Array.from({ length: size }, () => new Array(size).fill(0));
    loglik = 0;
    for (const row of rows) {
      const terms = [[0, 1], ...row.x.map((value, k) => [1 + k, value])];
      if (row.a !== row.d) terms.push([index.get(row.a), 1], [index.get(row.d), -1]);
      let z = 0;
      for (const [i, v] of terms) z += w[i] * v;
      const p = sigmoid(z);
      loglik += row.y * Math.log(Math.max(p, 1e-12)) + (1 - row.y) * Math.log(Math.max(1 - p, 1e-12));
      const r = row.y - p;
      const s = p * (1 - p);
      for (const [i, v] of terms) {
        grad[i] += r * v;
        for (const [j, u] of terms) hessian[i][j] += s * v * u;
      }
    }
    for (let i = 0; i < size; i++) {
      const penalty = i <= covariates ? 0.01 : lambda;
      grad[i] -= penalty * w[i];
      hessian[i][i] += penalty;
    }
    const step = solve(hessian, grad);
    let largest = 0;
    for (let i = 0; i < size; i++) {
      w[i] += step[i];
      largest = Math.max(largest, Math.abs(step[i]));
    }
    if (largest < 1e-9) break;
  }
  const variance = inverseDiagonal(hessian);
  return {
    intercept: w[0],
    slopes: w.slice(1, 1 + covariates),
    form: new Map(forms.map((form) => [form, { value: w[index.get(form)], se: Math.sqrt(Math.max(0, variance[index.get(form)])) }])),
    loglik,
  };
}

// --- Part 1: the duels fought ---

const PERIODS = [
  ['od 0.6.74 (9.12)', '2026-12-09T10:34:37Z'],
  ['od 0.7.23 (11.12)', '2026-12-11T21:38:24Z'],
  ['od 0.7.28 (12.12)', '2026-12-12T08:46:52Z'],
  ['od 0.7.32 (12.12, 20:03)', '2026-12-12T19:02:55Z'],
  ['od 0.7.50 (13.12, 20:46)', '2026-12-13T19:46:12Z'],
];
const fakeDuels = () => {
  const rng = engine.createRng('fake-duels').next;
  const forms = [
    ['mage', 'lich'],
    ['shadow', 'lich'],
    ['archer', 'sniper'],
    ['warrior', 'berserker'],
    ['cleric', 'saint'],
    ['mage', null],
  ];
  return Array.from({ length: 600 }, () => {
    const [ac, ae] = forms[Math.floor(rng() * forms.length)];
    const [dc, de] = forms[Math.floor(rng() * forms.length)];
    const al = 30 + Math.floor(rng() * 250);
    const dl = Math.max(20, al + Math.floor((rng() - 0.5) * 120));
    const p = sigmoid(3 * Math.log(al / dl) + (ae === 'lich' ? 0.6 : 0) - (de === 'lich' ? 0.6 : 0));
    const roll = rng();
    return { result: roll < p ? 'win' : roll < p + 0.02 ? 'draw' : 'loss', ac, ae: ae ?? '', al, ahp: al * 40, dc, de: de ?? '', dl, dhp: dl * 40 };
  });
};
const readDuels = async (from) =>
  FAKE
    ? fakeDuels()
    : sql(
        `SELECT result,
           json_extract(fight, '$.allies[0].classId') AS ac, COALESCE(json_extract(fight, '$.allies[0].evolution'), '') AS ae,
           json_extract(fight, '$.allies[0].level') AS al, json_extract(fight, '$.allies[0].maxHp') AS ahp,
           json_extract(fight, '$.enemies[0].classId') AS dc, COALESCE(json_extract(fight, '$.enemies[0].evolution'), '') AS de,
           json_extract(fight, '$.enemies[0].level') AS dl, json_extract(fight, '$.enemies[0].maxHp') AS dhp,
           attacker_id AS aid, defender_id AS did
         FROM arena_fights WHERE created_at >= ? AND fight IS NOT NULL`,
        [Date.parse(from)],
      );
const SCORE = { win: 1, draw: 0.5, loss: 0 };
// The forms' strength at equal levels from the duels of each period; kept
// for part 2's comparison (the first period's).
const fought = new Map();
for (const [label, from] of PROPOSAL ? [] : PERIODS) {
  const duels = (await readDuels(from)).filter((one) => one.ac && one.dc && one.al > 0 && one.dl > 0 && one.result in SCORE);
  console.log(`\n=== 1. Prawdziwe pojedynki ${label}: ${duels.length} ===`);
  if (duels.length < 30) continue;
  const rows = duels.map((one) => ({
    a: formKey(one.ac, one.ae || null),
    d: formKey(one.dc, one.de || null),
    y: SCORE[one.result],
    gap: Math.log(one.al / one.dl),
    hp: one.ahp > 0 && one.dhp > 0 ? Math.log(one.ahp / one.dhp) : 0,
  }));
  const counts = new Map();
  for (const row of rows) {
    for (const [key, score] of [
      [row.a, row.y],
      [row.d, 1 - row.y],
    ]) {
      const one = counts.get(key) ?? { n: 0, score: 0 };
      one.n += 1;
      one.score += score;
      counts.set(key, one);
    }
  }
  const forms = [...counts.keys()].sort();
  const byLevel = fitModel(
    rows.map((row) => ({ ...row, x: [row.gap] })),
    forms,
    1,
    4,
  );
  const byLevelHp = fitModel(
    rows.map((row) => ({ ...row, x: [row.gap, row.hp] })),
    forms,
    2,
    4,
  );
  const plain = fitModel(
    rows.map((row) => ({ ...row, x: [] })),
    forms,
    0,
    4,
  );
  const [gapSlope] = byLevel.slopes;
  console.log(
    `Przewaga atakującego: ${pct(sigmoid(byLevel.intercept), 1)} przy równych poziomach i formach. Poziom wyżej o 10%: ${pct(sigmoid(gapSlope * Math.log(1.1)), 1)}, o 25%: ${pct(sigmoid(gapSlope * Math.log(1.25)), 1)}, o 50%: ${pct(sigmoid(gapSlope * Math.log(1.5)), 1)}, dwa razy: ${pct(sigmoid(gapSlope * Math.log(2)), 1)}`,
  );
  console.log(
    `Model wyjaśnia (log-wiarygodność na pojedynek): same formy ${fixed(plain.loglik / rows.length, 3)}, formy i poziom ${fixed(byLevel.loglik / rows.length, 3)}, formy, poziom i HP ${fixed(byLevelHp.loglik / rows.length, 3)} (losowo ${fixed(Math.log(0.5), 3)})`,
  );
  // How far apart the levels of the rivals were, and how the higher won.
  const GAPS = [
    ['do 10%', 0, 1.1],
    ['10–25%', 1.1, 1.25],
    ['25–50%', 1.25, 1.5],
    ['50–100%', 1.5, 2],
    ['ponad 2 razy', 2, Infinity],
  ];
  const gapLine = GAPS.map(([name, low, high]) => {
    const inside = duels.filter((one) => {
      const ratio = Math.max(one.al, one.dl) / Math.min(one.al, one.dl);
      return ratio >= low && ratio < high;
    });
    const higherScore = inside.reduce((sum, one) => sum + (one.al >= one.dl ? SCORE[one.result] : 1 - SCORE[one.result]), 0);
    return `${name}: ${pct(inside.length, duels.length)} pojedynków, wyższy wygrał ${pct(higherScore, inside.length)}`;
  });
  console.log(`Różnica poziomów rywali (wyższy przez niższy): ${gapLine.join('; ')}`);
  console.log('Formy z co najmniej 12 udziałami: zwykły wynik; siła przy równym poziomie (szansa z przeciętną formą ± błąd); przy równym poziomie i HP');
  // Only forms of at least 3 characters: with fewer, a form's line would be
  // a player's own (the repository and its logs are public).
  const people = new Map();
  for (const one of duels) {
    for (const [key, id] of [
      [formKey(one.ac, one.ae || null), one.aid],
      [formKey(one.dc, one.de || null), one.did],
    ]) {
      people.set(key, (people.get(key) ?? new Set()).add(id));
    }
  }
  const listed = forms
    .filter((key) => counts.get(key).n >= 12 && (FAKE || people.get(key).size >= 3))
    .map((key) => ({ key, n: counts.get(key).n, share: counts.get(key).score / counts.get(key).n, level: byLevel.form.get(key), hp: byLevelHp.form.get(key) }))
    .sort((one, two) => two.level.value - one.level.value);
  for (const one of listed) {
    const low = sigmoid(one.level.value - one.level.se);
    const high = sigmoid(one.level.value + one.level.se);
    console.log(
      `  ${nameOfKey(one.key)}: ${pct(one.share, 1)} z ${one.n}; równy poziom ${pct(sigmoid(one.level.value), 1)} (${pct(low, 1)}–${pct(high, 1)}); równy poziom i HP ${pct(sigmoid(one.hp.value), 1)}`,
    );
    if (label === PERIODS[0][0]) fought.set(one.key, { n: one.n, level: sigmoid(one.level.value) });
  }
  const classes = classOrder.map((classId) => {
    const keys = forms.filter((key) => key.startsWith(`${classId}|`));
    const n = keys.reduce((sum, key) => sum + counts.get(key).n, 0);
    const weighted = keys.reduce((sum, key) => sum + counts.get(key).n * sigmoid(byLevel.form.get(key).value), 0);
    return `${className[classId]} ${pct(weighted, n)} (${n})`;
  });
  console.log(`Klasy przy równym poziomie (średnia form ważona udziałami): ${classes.join(', ')}`);
}

// --- Part 2: the characters of the Arena now, at nearly equal levels ---

const statPoints = (stored) => Object.fromEntries(Object.entries(givenPoints(stored)).filter(([stat, value]) => Object.hasOwn(content.statsById, stat) && Number.isInteger(value)));
const parse = (text, fallback) => {
  try {
    return JSON.parse(text ?? '') ?? fallback;
  } catch {
    return fallback;
  }
};
const coreOf = (text) => {
  const stored = parse(text, {});
  const absorbed = (Array.isArray(stored.absorbed) ? stored.absorbed : []).filter((artifact) => engine.knownArtifact(artifact, content));
  return absorbed.length > 0 ? { absorbed, gem: typeof stored.gem === 'string' ? stored.gem : null } : null;
};
// The characters the query's FROM and WHERE (`from`, its `params`) give,
// each as the server makes it for a duel, its rating by `rating`.
async function loadFighters(from, params, rating) {
  const rows = await sql(
    `SELECT c.id, c.user_id, c.class_id, c.level, c.xp, c.class_level, c.class_xp, c.points, c.bonus_points, c.position, c.appearance, c.skin,
       c.skills, c.evolution, c.professions, c.core, c.prefs, ${rating} AS rating
     ${from}`,
    params,
  );
  const byId = new Map();
  const loaded = [];
  for (const row of rows) {
    const core = coreOf(row.core);
    const character = {
      classId: row.class_id,
      level: row.level,
      xp: row.xp,
      classLevel: row.class_level,
      classXp: row.class_xp,
      points: statPoints(parse(row.points, {})),
      bonusPoints: row.bonus_points ?? 0,
      position: row.position,
      appearance: row.appearance,
      skin: row.skin ?? content.defaultSkin,
      skills: parse(row.skills, {}),
      evolution: row.evolution ?? null,
      professions: parse(row.professions, {}),
      ...(core && { core }),
    };
    // The simplified mode spreads free points by the class's path in every
    // fight (engineCharacter, 1692 B).
    if (parse(row.prefs, {}).simple === true) {
      character.simple = true;
      if (engine.freePoints(character, content) > 0) character.points = engine.autoDistribute(character, content);
    }
    // The id only joins the character to its fights (part 9); never printed.
    const fighter = { id: row.id, user: row.user_id, rating: row.rating, character, equipped: [] };
    byId.set(row.id, fighter);
    loaded.push(fighter);
  }
  const ids = [...byId.keys()];
  for (let start = 0; start < ids.length; start += 50) {
    const batch = ids.slice(start, start + 50);
    const worn = await sql(`SELECT character_id AS c, id, slot, data FROM items WHERE slot IS NOT NULL AND character_id IN (${batch.map(() => '?').join(', ')})`, batch);
    for (const item of worn) {
      const fighter = byId.get(item.c);
      const data = parse(item.data, null);
      if (!fighter || !data) continue;
      const key = engine.gearKey(fighter.character.classId, fighter.character.evolution, content);
      fighter.equipped.push({ id: item.id, equippedSlot: item.slot, ...(engine.regearItem(data, key, content) ?? data) });
    }
  }
  return loaded;
}
const fighters = [];
if (FAKE) {
  // Every path of every class at a few levels, the ratings spread.
  let user = 0;
  for (const classId of classOrder) {
    const paths = content.evolutions.filter((one) => one.classId === classId && !one.from).map((one) => one.path);
    for (const path of paths) {
      for (const level of [40, 100, 180, 280]) {
        const { character, equipped } = playerOf('realistic', classId, level, content, 0, path);
        user += 1;
        fighters.push({ user, rating: 900 + ((user * 37) % 300), character, equipped });
      }
    }
  }
} else {
  fighters.push(...(await loadFighters('FROM arena_ratings r JOIN characters c ON c.id = r.character_id', [], 'r.rating')));
}
const named = fighters.map((fighter, index) => ({ ...fighter, name: `p${index}` }));
// Each character's Moc as the game counts it now (gearPower, the
// simplified mode's measure: all the attributes, 1698 A).
for (const fighter of named) fighter.moc = engine.gearPower(fighter.character, fighter.equipped, content);
console.log(`\n=== 2. Postacie Areny teraz (${named.length}, w trybie uproszczonym ${named.filter((one) => one.character.simple).length}) przeciw rywalom prawie ich poziomu ===`);

// Each character against the NEAREST of other accounts whose level differs
// by at most the larger of 5 levels and 8% of the higher one; each pair once,
// both ways, SEEDS fights each way.
const NEAREST = 10;
const SEEDS = 6;
const close = (one, two) => Math.abs(one.character.level - two.character.level) <= Math.max(5, 0.08 * Math.max(one.character.level, two.character.level));
const pairKeys = new Set();
const pairs = [];
for (const [i, one] of named.entries()) {
  const rivals = named
    .map((two, j) => [two, j])
    .filter(([two, j]) => j !== i && two.user !== one.user && close(one, two))
    .sort(([two, j], [three, k]) => Math.abs(two.character.level - one.character.level) - Math.abs(three.character.level - one.character.level) || j - k)
    .slice(0, NEAREST);
  for (const [, j] of rivals) {
    const key = i < j ? `${i}:${j}` : `${j}:${i}`;
    if (pairKeys.has(key)) continue;
    pairKeys.add(key);
    pairs.push([Math.min(i, j), Math.max(i, j)]);
  }
}
const alone = named.filter((_, i) => !pairs.some(([a, b]) => a === i || b === i)).length;
console.log(`${pairs.length} par (po ${SEEDS} walki w każdą stronę); bez rywala w pobliżu poziomu: ${alone} postaci`);

const LEVEL_BANDS = [0, 100, 200, 300];
const bandOf = (level) => LEVEL_BANDS.findLastIndex((least) => level >= least);
const bandName = (index) => (index === LEVEL_BANDS.length - 1 ? `${LEVEL_BANDS[index]}+` : `${LEVEL_BANDS[index]}–${LEVEL_BANDS[index + 1] - 1}`);

// One round of all the pairs under a variant's content: each character's and
// each form's score, and (with `record`) what the duels were made of.
function round(variantContent, { record = false, seeds = SEEDS, keepRows = false } = {}) {
  const perForm = new Map();
  const perClassBand = new Map();
  const perCharacter = new Map();
  // Each pair's score of its first character (named[i]) over all its fights.
  const perPair = pairs.map(() => ({ n: 0, score: 0 }));
  // Each duel's forms, attacker's score and log ratios of the levels and of
  // the Moc (keepRows), for the models of part 2.
  const rows = [];
  const made = new Map();
  // The duels the judge ended and the moves fought, per form and in all.
  const judged = new Map();
  const totals = { duels: 0, judged: 0, moves: 0 };
  const add = (map, key, score) => {
    const one = map.get(key) ?? { n: 0, score: 0 };
    one.n += 1;
    one.score += score;
    map.set(key, one);
  };
  for (const [index, [i, j]] of pairs.entries()) {
    for (const [attacker, defender] of [
      [named[i], named[j]],
      [named[j], named[i]],
    ]) {
      for (let seed = 0; seed < seeds; seed++) {
        const duel = engine.arenaDuel({ attacker, defender, seed: `review:${index}:${attacker.name}:${seed}` }, variantContent, { record });
        const score = SCORE[duel.result];
        totals.duels += 1;
        totals.moves += duel.moves;
        if (duel.limit) totals.judged += 1;
        perPair[index].n += 1;
        perPair[index].score += attacker === named[i] ? score : 1 - score;
        if (keepRows) {
          rows.push({
            a: formKey(attacker.character.classId, attacker.character.evolution),
            d: formKey(defender.character.classId, defender.character.evolution),
            y: score,
            level: Math.log(attacker.character.level / defender.character.level),
            moc: Math.log(Math.max(1, attacker.moc) / Math.max(1, defender.moc)),
          });
        }
        for (const [fighter, mine, side] of [
          [attacker, score, 'a'],
          [defender, 1 - score, 'e'],
        ]) {
          const key = formKey(fighter.character.classId, fighter.character.evolution);
          add(perForm, key, mine);
          add(perClassBand, `${fighter.character.classId}@${bandOf(fighter.character.level)}`, mine);
          add(perCharacter, fighter.name, mine);
          add(judged, key, duel.limit ? 1 : 0);
          if (record) addMade(made, key, duel, side);
        }
      }
    }
  }
  return { perForm, perClassBand, perCharacter, perPair, rows, made, judged, totals };
}

// What a duel was made of, for the side `side` ('a' the attacker's units,
// 'e' the defender's): damage it dealt by its kind, healing it got, the
// rival's moves it took with stuns, the summons it raised and the blows
// they took for it. A summon is no unit of its own: its blows are its
// owner's, marked by the summon's skill (combat.js, summonActs), and a blow
// it takes for its owner is a 'summon' event of the state 'hit'.
function addMade(made, key, duel, side) {
  const one = made.get(key) ?? { duels: 0, moves: 0, limit: 0, own: 0, dot: 0, summons: 0, reflect: 0, other: 0, taken: 0, soaked: 0, heal: 0, stuns: 0, stunned: 0, raised: 0 };
  one.duels += 1;
  one.moves += duel.moves;
  one.limit += duel.limit ? 1 : 0;
  const self = `${side}0`;
  const rival = side === 'a' ? 'e0' : 'a0';
  const { events } = duel.fight;
  const summonSkills = new Set();
  // The skill that raised a summon ('up') and the summon's own; a 'hit'
  // event's `skill` is the striker's, not the summon's.
  for (const event of events) {
    if (event.kind !== 'summon') continue;
    if (event.state === 'up' && event.skill) summonSkills.add(event.skill);
    if (event.summonSkill) summonSkills.add(event.summonSkill);
  }
  for (const event of events) {
    if (event.kind === 'summon') {
      if (event.state === 'up' && event.target === self) one.raised += 1;
      if (event.state === 'hit' && event.target === self && event.damage > 0) one.soaked += event.damage;
      continue;
    }
    const targets = event.targets ?? (event.target ? [event.target] : []);
    if (event.damage > 0 && targets.length > 0) {
      if (targets[0] === rival) {
        if (event.kind === 'tick') one.dot += event.damage;
        else if (event.kind === 'reflect') one.reflect += event.damage;
        else if (event.actor === self && event.skill && summonSkills.has(event.skill)) one.summons += event.damage;
        else if (event.actor === self) one.own += event.damage;
        else one.other += event.damage;
      } else if (targets[0] === self) one.taken += event.damage;
    }
    if ((event.kind === 'heal' || event.kind === 'drain') && event.target === self && event.amount > 0) one.heal += event.amount;
    if (event.kind === 'stun' && event.target === rival) one.stuns += 1;
    if (event.kind === 'stun' && event.target === self) one.stunned += 1;
  }
  made.set(key, one);
}

const now = round(content, { keepRows: true });
console.log(`(runda: ${now.rows.length} walk, ${seconds()} od startu; sędzia kończy ${pct(now.totals.judged, now.totals.duels)} walk, ruchów średnio ${fixed(now.totals.moves / now.totals.duels, 1)})`);
// How many of the characters now have a form: a form's own lines need at
// least 3 of them (the repository is public, its logs too).
const charactersOf = (key) => named.filter((fighter) => formKey(fighter.character.classId, fighter.character.evolution) === key).length;
// The forms' strength from the same duels by a model: at equal levels (the
// pairs differ a little) and at equal Moc (what a form wins beyond what its
// Moc tells: its stuns, summons, poisons, healing).
const formsNow = [...now.perForm.keys()].sort();
const atLevel = fitModel(now.rows.map((row) => ({ ...row, x: [row.level] })), formsNow, 1, 4);
const atMoc = fitModel(now.rows.map((row) => ({ ...row, x: [row.moc] })), formsNow, 1, 4);
console.log(`Przewaga atakującego w tych walkach: ${pct(sigmoid(atLevel.intercept), 1)}`);
const formLine = (perForm, least) =>
  [...perForm]
    .filter(([, one]) => one.n >= least)
    .sort(([, one], [, two]) => two.score / two.n - one.score / one.n);
console.log('Formy z co najmniej 16 walkami i 3 postaciami: wynik przy prawie równym poziomie (walki); z modelu przy równym poziomie; przy równej Mocy; z prawdziwych pojedynków przy równym poziomie');
for (const [key, one] of formLine(now.perForm, 16)) {
  const real = fought.get(key);
  const characters = charactersOf(key);
  if (characters < 3) continue;
  console.log(
    `  ${nameOfKey(key)} [postaci ${characters}]: ${pct(one.score, one.n)} (${one.n}); model ${pct(sigmoid(atLevel.form.get(key).value), 1)}; równa Moc ${pct(sigmoid(atMoc.form.get(key).value), 1)}; prawdziwe ${real ? `${pct(real.level, 1)} z ${real.n}` : 'brak'}`,
  );
}
for (const classId of classOrder) {
  const bands = LEVEL_BANDS.map((_, band) => [band, now.perClassBand.get(`${classId}@${band}`)])
    .filter(([, one]) => one?.n)
    .map(([band, one]) => `${bandName(band)} ${pct(one.score, one.n)} (${one.n})`);
  console.log(`  ${className[classId]} według poziomu: ${bands.join(', ') || '-'}`);
}
const buckets = new Map();
for (const fighter of named) {
  const own = now.perCharacter.get(fighter.name);
  if (!own) continue;
  const share = own.score / own.n;
  const bucket = share < 0.3 ? 'poniżej 30%' : share < 0.5 ? '30–50%' : share < 0.7 ? '50–70%' : '70% i więcej';
  buckets.set(bucket, (buckets.get(bucket) ?? 0) + 1);
}
console.log(`Postacie według wyniku przy równym poziomie: ${['poniżej 30%', '30–50%', '50–70%', '70% i więcej'].map((bucket) => `${bucket}: ${buckets.get(bucket) ?? 0}`).join(', ')}`);

// What foretells a duel better, the levels or the Moc (the simplified
// mode's measure, powerJudge), for drawing rivals: each character against
// POOL_SIZE rivals of other accounts nearest by Arena Points (the game's
// pool now), one fight each way, and a logistic model of the attacker's
// score by the log of the ratio of the levels, of the Moc, or of both.
const POOL_SIZE = content.settlement.arena.rivals.pool;
const poolPairs = [];
for (const [i, one] of named.entries()) {
  const rivals = named
    .map((two, j) => [two, j])
    .filter(([two, j]) => j !== i && two.user !== one.user)
    .sort(([two, j], [three, k]) => Math.abs(two.rating - one.rating) - Math.abs(three.rating - one.rating) || j - k)
    .slice(0, POOL_SIZE);
  for (const [, j] of rivals) poolPairs.push([i, j]);
}
const poolRows = [];
for (const [index, [i, j]] of poolPairs.entries()) {
  const [attacker, defender] = [named[i], named[j]];
  const duel = engine.arenaDuel({ attacker, defender, seed: `pool:${index}` }, content, { record: false });
  poolRows.push({
    a: 'x',
    d: 'x',
    y: SCORE[duel.result],
    level: Math.log(attacker.character.level / defender.character.level),
    moc: Math.log(Math.max(1, attacker.moc) / Math.max(1, defender.moc)),
  });
}
const levelOnly = fitModel(poolRows.map((row) => ({ ...row, x: [row.level] })), ['x'], 1, 4);
const mocOnly = fitModel(poolRows.map((row) => ({ ...row, x: [row.moc] })), ['x'], 1, 4);
const both = fitModel(poolRows.map((row) => ({ ...row, x: [row.level, row.moc] })), ['x'], 2, 4);
const farLevel = poolRows.filter((row) => Math.abs(row.level) > Math.log(1.25)).length;
const farMoc = poolRows.filter((row) => Math.abs(row.moc) > Math.log(1.25)).length;
console.log(
  `\nRywale z puli gry (${POOL_SIZE} najbliższych w Punktach Areny), ${poolRows.length} walk: poziomy różne o ponad 25% w ${pct(farLevel, poolRows.length)}, Moc w ${pct(farMoc, poolRows.length)}`,
);
console.log(
  `Co przewiduje wynik (log-wiarygodność na walkę, losowo ${fixed(Math.log(0.5), 3)}): poziom ${fixed(levelOnly.loglik / poolRows.length, 3)}, Moc ${fixed(mocOnly.loglik / poolRows.length, 3)}, oba ${fixed(both.loglik / poolRows.length, 3)}; Moc wyższa o 25%: ${pct(sigmoid(mocOnly.slopes[0] * Math.log(1.25)), 1)}, poziom wyższy o 25%: ${pct(sigmoid(levelOnly.slopes[0] * Math.log(1.25)), 1)}`,
);
// The pairs at nearly equal levels: how far apart their Moc still is, and
// how the stronger by the Moc fared in them, by how far apart.
const RATIOS = [
  ['do 10%', 1, 1.1],
  ['10–25%', 1.1, 1.25],
  ['25–50%', 1.25, 1.5],
  ['50–100%', 1.5, 2],
  ['ponad 2 razy', 2, Infinity],
];
const ratioLine = (rows, word = 'silniejszy') =>
  RATIOS.map(([name, low, high]) => {
    const inside = rows.filter((row) => row.ratio >= low && row.ratio < high);
    const score = inside.reduce((sum, row) => sum + row.stronger, 0);
    return `${name}: ${pct(inside.length, rows.length)} par, ${word} ${pct(score, inside.length)}`;
  }).join('; ');
const nearRows = pairs.map(([i, j], index) => {
  const [one, two] = [named[i], named[j]];
  const pair = now.perPair[index];
  const first = pair.n ? pair.score / pair.n : 0.5;
  return { ratio: Math.max(one.moc, two.moc) / Math.max(1, Math.min(one.moc, two.moc)), stronger: one.moc >= two.moc ? first : 1 - first };
});
console.log(`Pary prawie równego poziomu według różnicy Mocy (silniejszy według Mocy przez słabszego) i wynik silniejszego: ${ratioLine(nearRows)}`);
const poolByMoc = poolRows.map((row) => ({ ratio: Math.exp(Math.abs(row.moc)), stronger: row.moc >= 0 ? row.y : 1 - row.y }));
console.log(`Rywale z puli gry według różnicy Mocy i wynik silniejszego: ${ratioLine(poolByMoc)}`);
const poolByLevel = poolRows.map((row) => ({ ratio: Math.exp(Math.abs(row.level)), stronger: row.level >= 0 ? row.y : 1 - row.y }));
console.log(`Rywale z puli gry według różnicy poziomów i wynik wyższego: ${ratioLine(poolByLevel, 'wyższy')}`);

// --- Part 3: what the duels are made of ---

const recorded = round(content, { record: true, seeds: 1 });
console.log('\n=== 3. Z czego są te pojedynki (formy z co najmniej 12 walkami i 3 postaciami; średnio na walkę) ===');
console.log('  forma: wynik; ruchów; sędzia; zadane obrażenia w tys. HP [z tego: własne ciosy i czary / trucizny i oparzenia / przywołańce / odbite]; otrzymane; przyjęte przez przywołańce; leczenie; ogłuszenia rywala; ogłuszony; przywołań');
for (const [key, one] of [...recorded.made].filter(([key, one]) => one.duels >= 12 && charactersOf(key) >= 3).sort(([a], [b]) => (nameOfKey(a) < nameOfKey(b) ? -1 : 1))) {
  const form = recorded.perForm.get(key);
  // In HP per duel (thousands), each kind as a share of all dealt.
  const dealt = one.own + one.dot + one.summons + one.reflect + one.other;
  const part = (value) => pct(value, dealt);
  console.log(
    `  ${nameOfKey(key)}: ${pct(form.score, form.n)}; ruchów ${fixed(one.moves / one.duels, 1)}; sędzia ${pct(one.limit, one.duels)}; zadane ${fixed(dealt / one.duels / 1000, 1)} tys. [${part(one.own)} / ${part(one.dot)} / ${part(one.summons)} / ${part(one.reflect)}${one.other ? ` / inne ${part(one.other)}` : ''}]; otrzymane ${fixed(one.taken / one.duels / 1000, 1)} tys.; przywołańce ${fixed(one.soaked / one.duels / 1000, 1)} tys.; leczenie ${fixed(one.heal / one.duels / 1000, 1)} tys.; ogłuszenia ${fixed(one.stuns / one.duels, 2)}; ogłuszony ${fixed(one.stunned / one.duels, 2)}; przywołań ${fixed(one.raised / one.duels, 2)}`,
  );
}

// --- Part 4: variants of the rules on the same pairs ---

// Each a change of a copy of the game's data (raw, as loadData gives it):
// first the levers of the duels' own rules and of two caps of the fights,
// to see which forms each one moves. Those of balance.json change every
// fight of the game, not only duels: how many times more HP a character has
// at a level (and its creatures strike harder).
const scaleGrowth = (factor) => (data) => {
  data.balance.statRule.hpGrowth = data.balance.statRule.hpGrowth.map(([level, value]) => [level, value * factor]);
};
// The levers of the duels' own rules and of two caps of the fights (120
// moves, healing fading from the 10th move, tempo ×0.8 and ×1.25, reflection
// at most 30%, dodge at most 20%, crit at most 35%) moved the spread of the
// forms by at most 0.4 point on 12.12.2026 (the workflow's run 48988829114):
// the forms are not evened out by them, so none is measured again.
const VARIANTS = [];
// The variants stop when the run has taken this long (the workflow's limit
// is higher).
const BUDGET_MS = 25 * 60 * 1000;
if (VARIANTS.length > 0) console.log('\n=== 4. Warianty zasad na tych samych parach ===');
const spread = (perForm) => {
  const shares = formLine(perForm, 16).map(([, one]) => one.score / one.n);
  if (shares.length === 0) return '-';
  const mean = shares.reduce((sum, share) => sum + share, 0) / shares.length;
  const deviation = Math.sqrt(shares.reduce((sum, share) => sum + (share - mean) ** 2, 0) / shares.length);
  return `rozrzut form ${pct(deviation, 1)}, od ${pct(Math.min(...shares), 1)} do ${pct(Math.max(...shares), 1)}`;
};
console.log(`\n${PROPOSAL ? 'propozycja' : 'gra teraz'}: ${spread(now.perForm)}`);
for (const [name, change] of VARIANTS) {
  if (performance.now() - STARTED > BUDGET_MS) {
    console.log(`\n--- ${name}: pominięty (czas) ---`);
    continue;
  }
  const data = structuredClone(raw);
  change(data);
  const result = round(engine.buildContent(data));
  console.log(`\n--- ${name}: ${spread(result.perForm)} (${seconds()} od startu) ---`);
  for (const [key, one] of formLine(result.perForm, 16)) {
    const before = now.perForm.get(key);
    console.log(`  ${nameOfKey(key)}: ${pct(one.score, one.n)} (teraz ${pct(before.score, before.n)})`);
  }
}

// --- Part 5: the same characters in every form of their class ---

// Each character with an evolution, as each of the forms of its class at
// the same stage: the form's two skills at the levels its own two have (the
// same order), its points spread anew by the form's path („Rozdaj według
// klasy”, autoDistribute) and its items remade for the form's gear
// (regearItem), all else as it is. Its own form spread so too is the
// measure the others are told against; the character as it is, beside.
// Each against the same rivals as in part 2, both ways, SEEDS fights each
// way: so the forms of a class are told apart on the same characters,
// with the same items, not on the few who chose each form.
const nextForm = (form) => content.evolutions.find((one) => one.from === form.id) ?? null;
const stageOf = (formId) => {
  let stage = 0;
  for (let form = content.evolutionsById[formId]; form; form = form.from ? content.evolutionsById[form.from] : null) stage += 1;
  return stage;
};
const formAt = (first, stage) => {
  let form = first;
  for (let k = 1; k < stage && form; k++) form = nextForm(form);
  return form;
};
const inForm = (fighter, form) => {
  const own = content.evolutionsById[fighter.character.evolution];
  const skills = Object.fromEntries(form.skills.map((id, k) => [id, fighter.character.skills?.[own.skills[k]] ?? 0]));
  const character = { ...fighter.character, evolution: form.id, skills, points: {} };
  character.points = engine.autoDistribute(character, content);
  const key = engine.gearKey(character.classId, form.id, content);
  return { ...fighter, character, equipped: fighter.equipped.map((item) => engine.regearItem(item, key, content) ?? item) };
};
const rivalsOf = new Map(named.map((_, i) => [i, []]));
for (const [i, j] of pairs) {
  rivalsOf.get(i).push(j);
  rivalsOf.get(j).push(i);
}
// One character's score against its rivals, both ways, SEEDS fights each way.
const scoreAgainst = (fighter, index, rivals, variantContent = content) => {
  let score = 0;
  let n = 0;
  for (const j of rivals) {
    for (const [attacker, defender, mine] of [
      [fighter, named[j], 1],
      [named[j], fighter, 0],
    ]) {
      for (let seed = 0; seed < SEEDS; seed++) {
        const duel = engine.arenaDuel({ attacker, defender, seed: `swap:${index}:${j}:${mine}:${seed}` }, variantContent, { record: false });
        score += mine ? SCORE[duel.result] : 1 - SCORE[duel.result];
        n += 1;
      }
    }
  }
  return n ? score / n : null;
};
// The swaps of the characters of `classIds` under a variant's content
// (`variantContent`): class|stage → the characters, their score as they are,
// the paths they chose and each path's form's score.
function swapTable(classIds, variantContent = content) {
  const swaps = new Map();
  for (const [index, fighter] of named.entries()) {
    const formId = fighter.character.evolution;
    if (!formId || !content.evolutionsById[formId]) continue;
    const classId = fighter.character.classId;
    if (!classIds.includes(classId)) continue;
    const rivals = rivalsOf.get(index);
    if (rivals.length === 0) continue;
    const stage = stageOf(formId);
    const key = `${classId}|${stage}`;
    const one = swaps.get(key) ?? { n: 0, asIs: 0, byPath: new Map(), ownPath: new Map() };
    one.n += 1;
    one.asIs += scoreAgainst(fighter, index, rivals, variantContent);
    let first = content.evolutionsById[formId];
    while (first.from) first = content.evolutionsById[first.from];
    one.ownPath.set(first.path, (one.ownPath.get(first.path) ?? 0) + 1);
    for (const start of content.evolutions.filter((form) => form.classId === classId && !form.from)) {
      const form = formAt(start, stage);
      if (!form) continue;
      const score = scoreAgainst(inForm(fighter, form), index, rivals, variantContent);
      const sums = one.byPath.get(start.path) ?? { form: form.id, score: 0, n: 0 };
      sums.score += score;
      sums.n += 1;
      one.byPath.set(start.path, sums);
    }
    swaps.set(key, one);
  }
  return swaps;
}
function printSwaps(swaps, classIds) {
  for (const classId of classIds) {
    for (const stage of [1, 2, 3, 4, 5]) {
      const one = swaps.get(`${classId}|${stage}`);
      if (!one || one.n < 3) continue;
      const paths = [...one.byPath.values()].map((sums) => `${formName[sums.form] ?? sums.form} ${pct(sums.score, sums.n)}`);
      const chosen = [...one.ownPath].map(([path, count]) => `${formName[formAt(content.evolutions.find((form) => form.classId === classId && !form.from && form.path === path), stage)?.id] ?? path} ${count}`);
      console.log(`  ${className[classId]}, ${stage}. forma (postaci ${one.n}; jak są ${pct(one.asIs, one.n)}; wybrały: ${chosen.join(', ')}): ${paths.join('; ')}`);
    }
  }
}
// How far the forms of a stage are from its middle: each form's score
// against the mean of its stage's forms, on average over the classes'
// stages with at least 3 characters, weighted by their characters.
const stageSpread = (swaps) => {
  let sum = 0;
  let weight = 0;
  for (const one of swaps.values()) {
    const scores = [...one.byPath.values()].map((sums) => sums.score / sums.n);
    if (one.n < 3 || scores.length < 2) continue;
    const mean = scores.reduce((total, score) => total + score, 0) / scores.length;
    sum += (one.n * scores.reduce((total, score) => total + Math.abs(score - mean), 0)) / scores.length;
    weight += one.n;
  }
  return weight ? sum / weight : null;
};
console.log(`\n=== 5. Te same postacie w każdej formie swojej klasy (punkty rozdane według formy, przedmioty przerobione na formę; ${seconds()} od startu) ===`);
const swapsNow = swapTable(classOrder);
printSwaps(swapsNow, classOrder);
console.log(`  formy etapu średnio od środka swojego etapu: ${pct(stageSpread(swapsNow), 1)} (etapy z co najmniej 3 postaciami)`);
// The game's middle of each class's stage (its forms' mean here), for the
// proposal's tuning in the same job (part 5c, GAME_STAGES): written to the
// runner's own disk, never published; shares of groups only.
if (!PROPOSAL && process.env.STAGES_OUT) {
  const { writeFileSync } = await import('node:fs');
  const middles = {};
  for (const [key, one] of swapsNow) {
    const scores = [...one.byPath.values()].map((sums) => sums.score / sums.n);
    if (scores.length) middles[key] = { n: one.n, mean: scores.reduce((total, score) => total + score, 0) / scores.length };
  }
  writeFileSync(process.env.STAGES_OUT, JSON.stringify(middles));
}

// --- Part 5 for each variant of the proposal (tools/proposals/variants.json) ---

if (PROPOSAL) {
  for (const { name, change } of proposalVariants()) {
    const data = structuredClone(raw);
    change(data);
    console.log(`\n=== 5 (wariant: ${name}). Te same postacie w każdej formie swojej klasy (${seconds()} od startu) ===`);
    printSwaps(swapTable(classOrder, engine.buildContent(data)), classOrder);
  }
}

// --- Part 5c (TUNE=1 with PROPOSAL=1): the proposal's skills tuned here ---

// #414: the simulations tuned the proposal's skills on model players, whose
// duels part 5 found too unlike these characters' (17.12.2026: a form of a
// stage up to 14 points off its stage's middle here, the game's own 3.7).
// So the same characters in each form of their class, against the same
// rivals as in part 5, tune it further: each round moves the skills of a
// form whose score is more than 2 points off the middle of its stage's forms
// (a class's stage with at least TUNE_LEAST characters) by one scale on all
// its skills' numbers (the knobs of tools/proposals/skills-knobs.mjs, with
// its caps, its floors and its ladder: an evolution never weakens a skill),
// as much as the gap, at most 12% a round. The forms of the stages with
// fewer characters keep the proposal's numbers but for the ladder. The best
// round's scales are printed (SKALE) to be baked into the proposal; the
// repository is public, so nothing but the scales and shares of groups.
// Since the proposal's first three stages are no longer tuned on the model
// players at all (17.12.2026: the model's Kapłan won 93% of its duels where
// these characters in its form win 47%), the middle a form is moved towards
// is the game's own middle of its class's stage on these characters
// (GAME_STAGES, written by the review of the game in the same job): the
// forms of a stage come level with each other, and each class's stage keeps
// the strength it has in the game against the other classes.
const TUNE_LEAST = 4;
if (PROPOSAL && process.env.TUNE === '1') {
  const { readFileSync } = await import('node:fs');
  const { apply } = await import('./proposals/skills-knobs.mjs');
  const game = process.env.REFERENCE;
  const reference = { evolutions: JSON.parse(readFileSync(`${game}/data/evolutions.json`, 'utf8')), skills: JSON.parse(readFileSync(`${game}/data/skills.json`, 'utf8')) };
  const rounds = Number(process.env.TUNE_ROUNDS ?? 12);
  const { existsSync } = await import('node:fs');
  const middles = process.env.GAME_STAGES && existsSync(process.env.GAME_STAGES) ? JSON.parse(readFileSync(process.env.GAME_STAGES, 'utf8')) : {};
  const scale = {};
  // How far the tuned stages' forms are from where they are moved: the
  // game's middle of their class's stage, or their own middle without it.
  const offTarget = (swaps) => {
    let sum = 0;
    let weight = 0;
    for (const [key, one] of swaps) {
      const scores = [...one.byPath.values()].map((sums) => sums.score / sums.n);
      if (one.n < TUNE_LEAST || scores.length < 2) continue;
      const mean = scores.reduce((total, score) => total + score, 0) / scores.length;
      const target = middles[key]?.mean ?? mean;
      sum += (one.n * scores.reduce((total, score) => total + Math.abs(score - target), 0)) / scores.length;
      weight += one.n;
    }
    return weight ? sum / weight : null;
  };
  const knobsOf = (scales) => {
    const knobs = {};
    for (const skill of raw.evolutions.skills) {
      const s = scales[skill.evolution] ?? 1;
      if (s !== 1) knobs[skill.id] = { A: [s, s], B: [s, s], C: [s, s] };
    }
    for (const [form, s] of Object.entries(scales)) if (s !== 1) knobs[`trait:${form}`] = { B: [s, s] };
    return knobs;
  };
  const sharesOf = (perClassBand) =>
    classOrder
      .map((classId) => {
        let score = 0;
        let n = 0;
        for (const [key, one] of perClassBand) {
          if (!key.startsWith(`${classId}@`)) continue;
          score += one.score;
          n += one.n;
        }
        return `${className[classId]} ${pct(score, n)}`;
      })
      .join(', ');
  console.log(`\n=== 5c. Strojenie umiejętności propozycji na tych postaciach (${rounds} rund, etapy z co najmniej ${TUNE_LEAST} postaciami; ${seconds()} od startu) ===`);
  let best = null;
  for (let r = 0; r <= rounds; r++) {
    const { data, raised } = apply(raw, knobsOf(scale), reference);
    const tuned = engine.buildContent(data);
    const swaps = swapTable(classOrder, tuned);
    const spreadNow = stageSpread(swaps);
    const off = offTarget(swaps);
    const moved = Object.values(scale).filter((s) => Math.abs(s - 1) > 0.005).length;
    console.log(`  runda ${r}: formy etapu średnio od środka ${pct(spreadNow, 1)}, od środka etapu w grze ${pct(off, 1)}; form ze zmienioną skalą ${moved}, liczb podniesionych przez drabinkę ${raised.length} (${seconds()} od startu)`);
    if (!best || off < best.off) best = { spread: spreadNow, off, round: r, swaps, content: tuned, scale: { ...scale } };
    if (r === rounds) break;
    for (const [key, one] of swaps) {
      if (one.n < TUNE_LEAST) continue;
      const scores = [...one.byPath.values()].map((sums) => [sums.form, sums.score / sums.n]);
      if (scores.length < 2) continue;
      const mean = scores.reduce((total, [, score]) => total + score, 0) / scores.length;
      const target = middles[key]?.mean ?? mean;
      for (const [form, score] of scores) {
        const gap = score - target;
        const step = Math.max(-0.12, Math.min(0.12, -Math.sign(gap) * Math.max(0, Math.abs(gap) - 0.02)));
        scale[form] = Math.max(0.5, Math.min(2, (scale[form] ?? 1) * Math.exp(step)));
      }
    }
  }
  console.log(`\n  najlepsza runda ${best.round}: formy etapu średnio od środka ${pct(best.spread, 1)}, od środka etapu w grze ${pct(best.off, 1)} (przed strojeniem ${pct(stageSpread(swapsNow), 1)} i ${pct(offTarget(swapsNow), 1)})`);
  const stageLine = (swaps) =>
    [...swaps]
      .filter(([key, one]) => one.n >= TUNE_LEAST && middles[key])
      .map(([key, one]) => {
        const scores = [...one.byPath.values()].map((sums) => sums.score / sums.n);
        const [classId, stage] = key.split('|');
        return `${className[classId]} ${stage}. forma: gra ${pct(middles[key].mean, 1)}, propozycja ${pct(scores.reduce((total, score) => total + score, 0) / scores.length, 1)}`;
      })
      .join('; ');
  if (Object.keys(middles).length) console.log(`  środki etapów (średnia form): ${stageLine(best.swaps)}; przed strojeniem: ${stageLine(swapsNow)}`);
  printSwaps(best.swaps, classOrder);
  const scaled = Object.entries(best.scale).filter(([, s]) => Math.abs(s - 1) > 0.005);
  console.log(`  skale form: ${scaled.map(([form, s]) => `${formName[form] ?? form} ×${s.toFixed(2)}`).join(', ') || '-'}`);
  const after = round(best.content);
  console.log(`  pary jak w części 2 po strojeniu: ${spread(after.perForm)}; klasy: ${sharesOf(after.perClassBand)} (przed strojeniem: ${spread(now.perForm)}; klasy: ${sharesOf(now.perClassBand)})`);
  console.log(`SKALE ${JSON.stringify(Object.fromEntries(scaled.map(([form, s]) => [form, Number(s.toPrecision(6))])))}`);
}
if (PROPOSAL) process.exit(0);

// --- Part 5b: the weak forms one by one ---

// Question 1769 (the Cień's skills ×1.1 on the whole class) was rejected
// on 15.12.2026, the author: „Sprawdź problem z podziałem na poszczególne
// formy danych klas, bo na różnych stopniach ewolucji te wyniki mogą się
// różnić.” 1770 C strengthened the Cień's weakest forms alone (0.7.60).
// Questions 1779 and 1780 (15.12.2026). 1773 A (the Barbarzyńca's Furia
// at +60%) was accepted but held back from 0.7.63: the Berserker it grows
// into has the Szał at +50%, and the author's rule is „Czemu ewolucja ma
// zadawać mniej niż przed Ewolucją?” (30.10.2026). So the Furia alone, the
// Furia at +50% (as much as the Szał) and the Furia with the Szał both at
// +60% (the Szał bez granic stays at +70%). 0.7.63 put the Pan Zimy's
// Wieczna zima at 35%, above the 30% of the Lodowy Król's Wieczny lód it
// grows into: the Wieczny lód at 35%.
// Each variant on the pairs of part 2 and swapped on the same characters of
// its class (part 5).
const SKILL_KEYS = ['power', 'single', 'dotPower', 'chainPower', 'charge', 'counter', 'chorus', 'heal', 'hot', 'partyHeal'];
const scaled = (params, factor) => {
  for (const key of SKILL_KEYS) {
    const value = params[key];
    if (Array.isArray(value)) params[key] = value.map((one) => one * factor);
    else if (typeof value === 'number') params[key] = value * factor;
  }
  if (Array.isArray(params.pack)) for (const one of params.pack) scaled(one, factor);
};
const skillsTimes = (factors) => (data) => {
  for (const skill of data.evolutions.skills) if (factors[skill.id] && skill.params) scaled(skill.params, factors[skill.id]);
};
const skillPatch = (skillId, patch) => (data) => {
  const skill = data.evolutions.skills.find((one) => one.id === skillId);
  skill.params = { ...skill.params, ...patch };
};
const traitPatch = (formId, patch) => (data) => {
  const form = data.evolutions.evolutions.find((one) => one.id === formId);
  form.trait.params = { ...form.trait.params, ...patch };
};
const classShares = (perClassBand) =>
  classOrder
    .map((classId) => {
      let score = 0;
      let n = 0;
      for (const [key, one] of perClassBand) {
        if (!key.startsWith(`${classId}@`)) continue;
        score += one.score;
        n += one.n;
      }
      return `${className[classId]} ${pct(score, n)}`;
    })
    .join(', ');
const judgeLine = (result) => `sędzia kończy ${pct(result.totals.judged, result.totals.duels)} walk, ruchów średnio ${fixed(result.totals.moves / result.totals.duels, 1)}`;
const bandsOf = (result, classId) =>
  LEVEL_BANDS.map((_, band) => [band, result.perClassBand.get(`${classId}@${band}`)])
    .filter(([, one]) => one?.n)
    .map(([band, one]) => `${bandName(band)} ${pct(one.score, one.n)} (${one.n})`)
    .join(', ') || '-';
const outOfTime = () => performance.now() - STARTED > BUDGET_MS;
const together = (...changes) => (data) => {
  for (const change of changes) change(data);
};
const VARIANTS_5B = [
  ['Barbarzyńca: cecha Furia do +60% obrażeń zamiast +30% (sama)', ['warrior'], traitPatch('barbarian', { damage: 0.6 })],
  ['Barbarzyńca: cecha Furia do +50% obrażeń, tyle co Szał Berserkera', ['warrior'], traitPatch('barbarian', { damage: 0.5 })],
  ['Barbarzyńca: Furia do +60%, z nią Szał Berserkera do +60% zamiast +50%', ['warrior'], together(traitPatch('barbarian', { damage: 0.6 }), traitPatch('berserker', { damage: 0.6 }))],
  ['Lodowy Król: cecha Wieczny lód, wychłodzeni wrogowie zadają o 35% mniej zamiast o 30%', ['mage'], traitPatch('frost-monarch', { weaken: 0.35 })],
];
const OURS_5B = ['warrior', 'archer', 'mage', 'cleric'];
console.log(`\n=== 5b. Słabe formy osobno (${seconds()} od startu) ===`);
console.log(`  dziś: ${spread(now.perForm)}; klasy: ${classShares(now.perClassBand)}; ${judgeLine(now)}`);
for (const classId of OURS_5B) console.log(`  ${className[classId]} według poziomu dziś: ${bandsOf(now, classId)}`);
for (const [name, classes, change] of VARIANTS_5B) {
  if (outOfTime()) {
    console.log(`\n--- ${name}: pominięte (czas) ---`);
    continue;
  }
  const data = structuredClone(raw);
  change(data);
  const variant = engine.buildContent(data);
  const result = round(variant);
  const swaps = swapTable(classes, variant);
  const mine = (key) => classes.some((classId) => key.startsWith(`${classId}|`));
  const watchedNow = new Map([...swapsNow].filter(([key]) => mine(key)));
  console.log(`\n--- ${name}: ${spread(result.perForm)}; klasy: ${classShares(result.perClassBand)}; ${judgeLine(result)} (${seconds()} od startu) ---`);
  for (const classId of classes) console.log(`  ${className[classId]} według poziomu: ${bandsOf(result, classId)}`);
  console.log(`  formy etapu średnio od środka etapu (${classes.map((classId) => className[classId]).join(', ')}): ${pct(stageSpread(swaps), 1)}, dziś ${pct(stageSpread(watchedNow), 1)}`);
  for (const [key, one] of formLine(result.perForm, 16)) {
    const was = now.perForm.get(key);
    if (!mine(key) && Math.abs(one.score / one.n - was.score / was.n) < 0.01) continue;
    const judgedNow = now.judged.get(key);
    const judgedThen = result.judged.get(key);
    console.log(`  ${nameOfKey(key)}: ${pct(one.score, one.n)} (dziś ${pct(was.score, was.n)}); sędzia ${pct(judgedThen.score, judgedThen.n)} (dziś ${pct(judgedNow.score, judgedNow.n)})`);
  }
  printSwaps(swaps, classes);
}

// --- Part 6: ways of drawing the rivals ---

// Each character attacks each rival of its pool, SEEDS fights each: the
// game's pool now (POOL_SIZE nearest by Arena Points, other accounts) and
// pools of the same size nearest by Arena Points among the rivals of nearly
// its level, or of nearly its Moc (the Moc of part 7, fairer to spells),
// filled with the nearest by level or by that Moc when there are too few.
// How many of the fights offered were decided before they began (the same
// side won all SEEDS), how the characters fared and each class.
// The server draws the rivals from every character of the players' accounts
// from the Arena's level on (rivalCandidates in src/server/pvp-arena.js),
// those who never looked at the Arena at the start rating: they are rivals
// too, though they never attack.
const UNLOCK = content.unlocksById.arena.level;
const START = content.settlement.arena.rating.start;
const outsiders = FAKE
  ? []
  : (await loadFighters(`FROM characters c LEFT JOIN arena_ratings r ON r.character_id = c.id WHERE r.character_id IS NULL AND c.role IN ('player', 'aside') AND c.level >= ?`, [UNLOCK], `${START}`)).map(
      (fighter, index) => ({ ...fighter, name: `q${index}` }),
    );
const outsideBands = LEVEL_BANDS.map((_, band) => `${bandName(band)}: ${outsiders.filter((one) => bandOf(one.character.level) === band).length}`);
console.log(`\nPostacie, które nigdy nie zajrzały na Arenę, a mogą być wylosowane na rywala (${START} Punktów Areny): ${outsiders.length} (według poziomu: ${outsideBands.join(', ')})`);
const LEVEL_WINDOW = 0.1;
const MOC_WINDOW = 0.2;
const spellPowerOf = content.balance.combat.spellPower ?? 1;
const everyone = [...named, ...outsiders];
for (const fighter of everyone) {
  const gear = engine.powerGear(fighter.equipped, content);
  const values = engine.combatValues(fighter.character, gear, content);
  const unit = engine.playerCombatant({ character: fighter.character, equipped: gear, name: '' }, content);
  const magical = unit.weapon?.category === 'magical';
  const attack = values.damage * (1 + values.crit * (content.balance.combat.critMultiplier - 1)) * values.speed * values.skillPower * (magical ? spellPowerOf : 1);
  const taken = Math.max(0.05, 0.5 * (1 - values.reduction) * (1 - values.dodge) + 0.5 * (1 - values.magicResist));
  fighter.fairMoc = Math.round(Math.sqrt((attack * values.maxHp) / taken));
  fighter.magical = magical;
}
const ratio = (one, two) => Math.max(one, two) / Math.max(1, Math.min(one, two));
const POOLS = [
  ['jak teraz: najbliżsi w Punktach Areny', () => true, null],
  [`poziom różny najwyżej o ${LEVEL_WINDOW * 100}% (co najmniej 5 poziomów)`, (one, two) => Math.abs(one.character.level - two.character.level) <= Math.max(5, LEVEL_WINDOW * Math.max(one.character.level, two.character.level)), (one, two) => ratio(one.character.level, two.character.level)],
  [`Moc różna najwyżej o ${MOC_WINDOW * 100}%`, (one, two) => ratio(one.fairMoc, two.fairMoc) <= 1 + MOC_WINDOW, (one, two) => ratio(one.fairMoc, two.fairMoc)],
];
console.log(`\n=== 6. Dobór rywali: po ${POOL_SIZE} w puli, każdy atakuje każdego ze swojej puli ${SEEDS} razy (${seconds()} od startu) ===`);
for (const [name, near, distance] of POOLS) {
  let decided = 0;
  let offered = 0;
  const perClass = new Map();
  const shares = [];
  let filled = 0;
  for (const [i, one] of named.entries()) {
    const others = everyone.map((two, j) => [two, j]).filter(([two, j]) => j !== i && two.user !== one.user);
    const byRating = ([two, j], [three, k]) => Math.abs(two.rating - one.rating) - Math.abs(three.rating - one.rating) || j - k;
    let pool = others.filter(([two]) => near(one, two)).sort(byRating).slice(0, POOL_SIZE);
    if (pool.length < POOL_SIZE && distance) {
      const taken = new Set(pool.map(([, j]) => j));
      const rest = others.filter(([, j]) => !taken.has(j)).sort(([two, j], [three, k]) => distance(one, two) - distance(one, three) || j - k);
      filled += Math.min(POOL_SIZE - pool.length, rest.length);
      pool = [...pool, ...rest.slice(0, POOL_SIZE - pool.length)];
    }
    let mine = 0;
    let n = 0;
    for (const [rival, j] of pool) {
      let wins = 0;
      let losses = 0;
      for (let seed = 0; seed < SEEDS; seed++) {
        const duel = engine.arenaDuel({ attacker: one, defender: rival, seed: `pool:${i}:${rival.name}:${seed}` }, content, { record: false });
        mine += SCORE[duel.result];
        n += 1;
        if (duel.result === 'win') wins += 1;
        if (duel.result === 'loss') losses += 1;
      }
      offered += 1;
      if (wins === SEEDS || losses === SEEDS) decided += 1;
    }
    if (n === 0) continue;
    shares.push(mine / n);
    const sums = perClass.get(one.character.classId) ?? { score: 0, n: 0 };
    sums.score += mine;
    sums.n += n;
    perClass.set(one.character.classId, sums);
  }
  const band = (low, high) => shares.filter((share) => share >= low && share < high).length;
  console.log(
    `  ${name}: rozstrzygnięte z góry ${pct(decided, offered)} walk; postacie z wynikiem poniżej 30%: ${band(0, 0.3)}, 30–70%: ${band(0.3, 0.7)}, 70% i więcej: ${band(0.7, 1.01)}; spoza okna, by dopełnić pulę: ${pct(filled, named.length * POOL_SIZE)}`,
  );
  console.log(`    klasy: ${classOrder.map((classId) => `${className[classId]} ${pct(perClass.get(classId)?.score ?? 0, perClass.get(classId)?.n ?? 0)}`).join(', ')}`);
}

// --- Part 7: the Moc, fair to spells? ---

// The Moc (powerOf) counts a magic weapon's blow as a physical one, and the
// dodge against all blows. A magic blow strikes spellPower times harder and
// cannot be dodged (combat.js): the fairer Moc above (fairMoc) counts those
// two. Which tells the duels of part 2 better, and how strong each class is
// at equal Moc by each.
console.log(`\n=== 7. Moc a czary (${seconds()} od startu) ===`);
{
  // The rows of part 2 hold the attacker's score of each fight in the order
  // the pairs were fought (both ways, SEEDS each): rebuild them by class.
  const rows = [];
  let k = 0;
  for (const [i, j] of pairs) {
    for (const [attacker, defender] of [
      [named[i], named[j]],
      [named[j], named[i]],
    ]) {
      for (let seed = 0; seed < SEEDS; seed++) {
        const row = now.rows[k];
        k += 1;
        rows.push({
          a: attacker.character.classId,
          d: defender.character.classId,
          y: row.y,
          moc: row.moc,
          fair: Math.log(Math.max(1, attacker.fairMoc) / Math.max(1, defender.fairMoc)),
        });
      }
    }
  }
  const classes = classOrder.filter((classId) => rows.some((row) => row.a === classId));
  const byMoc = fitModel(rows.map((row) => ({ ...row, x: [row.moc] })), classes, 1, 4);
  const byFair = fitModel(rows.map((row) => ({ ...row, x: [row.fair] })), classes, 1, 4);
  const plainMoc = fitModel(rows.map((row) => ({ ...row, a: 'x', d: 'x', x: [row.moc] })), ['x'], 1, 4);
  const plainFair = fitModel(rows.map((row) => ({ ...row, a: 'x', d: 'x', x: [row.fair] })), ['x'], 1, 4);
  console.log(`Co przewiduje pojedynki części 2 (log-wiarygodność na walkę): Moc ${fixed(plainMoc.loglik / rows.length, 3)}, Moc liczona z czarami ${fixed(plainFair.loglik / rows.length, 3)}`);
  console.log(`Klasy przy równej Mocy: ${classes.map((classId) => `${className[classId]} ${pct(sigmoid(byMoc.form.get(classId).value), 1)}`).join(', ')}`);
  console.log(`Klasy przy równej Mocy liczonej z czarami: ${classes.map((classId) => `${className[classId]} ${pct(sigmoid(byFair.form.get(classId).value), 1)}`).join(', ')}`);
  // How often the one higher in each Moc won (a draw half).
  const higherWins = (key) => {
    const counted = rows.filter((row) => row[key] !== 0);
    return pct(counted.reduce((sum, row) => sum + (row[key] > 0 ? row.y : 1 - row.y), 0), counted.length);
  };
  console.log(`Wyższy w Mocy wygrał ${higherWins('moc')} walk, wyższy w Mocy liczonej z czarami ${higherWins('fair')}`);
  const magicShare = named.filter((fighter) => fighter.magical).length;
  console.log(`Postacie z bronią magiczną: ${magicShare} z ${named.length}`);
  // How far the Moc counted with spells would move each class's number on
  // the screen: the mean of the two Mocs' ratio over its characters.
  const moved = classes.map((classId) => {
    const own = named.filter((fighter) => fighter.character.classId === classId && fighter.moc > 0);
    const sum = own.reduce((total, fighter) => total + fighter.fairMoc / fighter.moc, 0);
    return `${className[classId]} ×${fixed(own.length ? sum / own.length : NaN, 2)}`;
  });
  console.log(`Moc liczona z czarami przez dzisiejszą Moc (średnio): ${moved.join(', ')}`);
}

// --- Part 8: what tells the weak characters from the strong at a level ---

// Each character's score against rivals of nearly its level (part 2) beside
// what it is made of: its free points and how much of the spread the game
// advises („Rozdaj według klasy”) its points hold, its items (rarity, level
// beside its own, upgrades, affixes, how many), its skill points left and
// its skills' levels, its class level beside its level. By groups of the
// score, and how each goes with the score (Spearman's rank correlation).
console.log(`\n=== 8. Co odróżnia słabe postacie od mocnych przy tym samym poziomie (${seconds()} od startu) ===`);
{
  const rarityRank = Object.fromEntries(content.rarities.map((one, k) => [one.id, k]));
  const mean = (list) => (list.length ? list.reduce((sum, value) => sum + value, 0) / list.length : 0);
  const rows = [];
  for (const [index, fighter] of named.entries()) {
    const tally = now.perCharacter.get(fighter.name);
    if (!tally || tally.n < 8) continue;
    const { character, equipped } = fighter;
    const free = engine.freePoints(character, content);
    const spent = Object.values(character.points ?? {}).reduce((sum, value) => sum + value, 0);
    const advised = engine.autoDistribute({ ...character, points: {} }, content);
    const advisedSum = Object.values(advised).reduce((sum, value) => sum + value, 0);
    const overlap = advisedSum ? Object.entries(advised).reduce((sum, [stat, value]) => sum + Math.min(value, character.points?.[stat] ?? 0), 0) / advisedSum : 1;
    const items = equipped.filter((item) => item.slot !== 'core');
    const skills = engine.skillPoints(character, content);
    const levels = Object.values(character.skills ?? {}).filter((level) => level > 0);
    const rivals = rivalsOf.get(index);
    rows.push({
      share: tally.score / tally.n,
      level: character.level,
      free: free / Math.max(1, free + spent),
      overlap,
      worn: items.length,
      rarity: mean(items.map((item) => rarityRank[item.rarity] ?? 0)),
      itemLevel: mean(items.map((item) => (item.level ?? 0) / character.level)),
      upgrade: mean(items.map((item) => item.upgrade ?? 0)),
      affixes: mean(items.map((item) => (item.affixes ?? []).length)),
      skillFree: skills.free / Math.max(1, skills.earned),
      skillLevel: mean(levels),
      classLevel: (character.classLevel ?? 0) / character.level,
      moc: rivals.length ? mean(rivals.map((j) => Math.log(Math.max(1, fighter.moc) / Math.max(1, named[j].moc)))) : 0,
    });
  }
  const FEATURES = [
    ['level', 'poziom', (value) => value.toFixed(0)],
    ['free', 'wolne punkty statystyk (część)', (value) => `${(value * 100).toFixed(1)}%`],
    ['overlap', 'punkty zgodne z „Rozdaj według klasy”', (value) => `${(value * 100).toFixed(0)}%`],
    ['worn', 'założone przedmioty', (value) => value.toFixed(1)],
    ['rarity', 'rzadkość przedmiotów (0 zwykły … 6 boski)', (value) => value.toFixed(2)],
    ['itemLevel', 'poziom przedmiotów przez poziom postaci', (value) => value.toFixed(2)],
    ['upgrade', 'ulepszenie przedmiotów (+)', (value) => value.toFixed(1)],
    ['affixes', 'cechy na przedmiocie', (value) => value.toFixed(1)],
    ['skillFree', 'wolne punkty umiejętności (część)', (value) => `${(value * 100).toFixed(1)}%`],
    ['skillLevel', 'średni poziom umiejętności', (value) => value.toFixed(1)],
    ['classLevel', 'poziom klasy przez poziom postaci', (value) => value.toFixed(2)],
    ['moc', 'Moc przez Moc rywali (średnio, ×)', (value) => Math.exp(value).toFixed(2)],
  ];
  const GROUPS = [
    ['poniżej 30%', 0, 0.3],
    ['30–50%', 0.3, 0.5],
    ['50–70%', 0.5, 0.7],
    ['70% i więcej', 0.7, 1.01],
  ];
  const ranks = (values) => {
    const order = values.map((value, k) => [value, k]).sort(([a], [b]) => a - b);
    const result = new Array(values.length);
    for (let start = 0; start < order.length; ) {
      let stop = start;
      while (stop + 1 < order.length && order[stop + 1][0] === order[start][0]) stop += 1;
      for (let k = start; k <= stop; k++) result[order[k][1]] = (start + stop) / 2;
      start = stop + 1;
    }
    return result;
  };
  const spearman = (xs, ys) => {
    const rx = ranks(xs);
    const ry = ranks(ys);
    const mx = mean(rx);
    const my = mean(ry);
    let top = 0;
    let vx = 0;
    let vy = 0;
    for (let k = 0; k < rx.length; k++) {
      top += (rx[k] - mx) * (ry[k] - my);
      vx += (rx[k] - mx) ** 2;
      vy += (ry[k] - my) ** 2;
    }
    return vx && vy ? top / Math.sqrt(vx * vy) : 0;
  };
  console.log(`Postacie: ${rows.length}; grupy według wyniku: ${GROUPS.map(([name, low, high]) => `${name} ${rows.filter((row) => row.share >= low && row.share < high).length}`).join(', ')}`);
  for (const [key, label, show] of FEATURES) {
    const groups = GROUPS.map(([name, low, high]) => `${name} ${show(mean(rows.filter((row) => row.share >= low && row.share < high).map((row) => row[key])))}`);
    console.log(`  ${label}: ${groups.join(' | ')}; zgodność z wynikiem ${spearman(rows.map((row) => row[key]), rows.map((row) => row.share)).toFixed(2)}`);
  }
}

// --- Part 9: the ladder over a season ---

// The Arena's ladder played on the characters as they are now, by the
// game's rules (drawRivals' count of a pool, the rating's changes, the
// day's fights and draws): a new season first (every rating moved its
// share of the way back to the start, as on the first of a month), then
// SEASON_DAYS days, each character of the Arena attacking as often a day as
// it did in the last ACTIVITY_DAYS days (its fights in arena_fights), at
// most the day's fights; the characters that never looked at the Arena
// only defend. Half the players take the rival of the lowest level of the
// three offered (and draw others while each is over a tenth above their
// own level), the other half any. Each way of drawing the pool from
// LADDER_RUNS runs: the attackers' wins, the level gaps of the duels
// fought, the draws where all three rivals were far above or far below,
// each class's wins, and each week's table (who attacked in that week, by
// rating): how high in level its first places are, how many of its first
// ten are of the lower half of its levels, how many characters stood on
// its podium in the season, and the same with the table cut in LEAGUES
// leagues by level, a podium each.
const SEASON_DAYS = 28;
const ACTIVITY_DAYS = 7;
const LADDER_RUNS = 3;
const LEAGUES = 4;
{
  const arena = content.settlement.arena;
  const PER_DAY = arena.fightsPerDay;
  const COUNT = arena.rivals.count;
  const REROLLS = arena.rivals.rerollsPerDay;
  const WEEKS = Math.floor(SEASON_DAYS / 7);
  const rates = new Map();
  if (FAKE) for (const [i] of named.entries()) rates.set(i, i % (PER_DAY + 1));
  else {
    const since = Date.now() - ACTIVITY_DAYS * 24 * 60 * 60 * 1000;
    const counts = await sql('SELECT attacker_id AS id, COUNT(*) AS n FROM arena_fights WHERE created_at >= ? GROUP BY attacker_id', [since]);
    const indexById = new Map(named.map((fighter, i) => [fighter.id, i]));
    for (const { id, n } of counts) {
      const i = indexById.get(id);
      if (i !== undefined) rates.set(i, Math.min(PER_DAY, n / ACTIVITY_DAYS));
    }
  }
  const perDay = [...rates.values()].reduce((sum, rate) => sum + rate, 0);
  console.log(`\n=== 9. Drabinka Punktów Areny przez sezon: nowy sezon, potem ${SEASON_DAYS} dni, ${LADDER_RUNS} przebiegi na sposób (${seconds()} od startu) ===`);
  console.log(`Atakujących: ${rates.size} postaci, razem ${perDay.toFixed(0)} walk dziennie (jak w ostatnich ${ACTIVITY_DAYS} dniach); obrońców spoza Areny: ${outsiders.length}`);
  const levelOf = (k) => everyone[k].character.level;
  const near = (i, k, share) => Math.abs(levelOf(i) - levelOf(k)) <= Math.max(5, share * Math.max(levelOf(i), levelOf(k)));
  const nearest = (i, ratings, candidates, rng) =>
    candidates
      .map((k) => [k, Math.abs(ratings[k] - ratings[i]), rng()])
      .sort((a, b) => a[1] - b[1] || a[2] - b[2])
      .slice(0, POOL_SIZE)
      .map(([k]) => k);
  const fair = (i) => everyone.map((_, k) => k).filter((k) => k !== i && everyone[k].user !== everyone[i].user);
  const windowed = (share) => (i, ratings, rng) => {
    const all = fair(i);
    for (const step of [share, share * 1.5, share * 2, share * 3, share * 5, Infinity]) {
      const inside = all.filter((k) => near(i, k, step));
      if (inside.length >= POOL_SIZE || step === Infinity) return nearest(i, ratings, inside, rng);
    }
    return [];
  };
  const SEASON = arena.season.share;
  const WAYS = [
    ['jak teraz: najbliżsi w Punktach Areny', (i, ratings, rng) => nearest(i, ratings, fair(i), rng), SEASON],
    ['najbliżsi w Punktach spośród postaci o poziomie różnym najwyżej o 10% (co najmniej 5)', windowed(0.1), SEASON],
    ['najbliżsi w Punktach spośród postaci o poziomie różnym najwyżej o 20% (co najmniej 5)', windowed(0.2), SEASON],
    ['poziom różny najwyżej o 10%, a nowy sezon od Punktów startowych dla wszystkich', windowed(0.1), 1],
  ];
  const GAPS = [
    ['do 10%', 1.1],
    ['10–25%', 1.25],
    ['ponad 25%', Infinity],
  ];
  const rank = (values) => {
    const order = values.map((value, k) => [value, k]).sort(([a], [b]) => a - b);
    const result = new Array(values.length);
    order.forEach(([, k], place) => (result[k] = place));
    return result;
  };
  const avg = (list) => (list.length ? list.reduce((sum, value) => sum + value, 0) / list.length : 0);
  for (const [wayIndex, [name, poolOf, reset]] of WAYS.entries()) {
    const sums = {
      fights: 0,
      wins: 0,
      offers: 0,
      above: 0,
      below: 0,
      gaps: GAPS.map(() => ({ n: 0, higher: 0 })),
      classes: new Map(),
      weeks: Array.from({ length: WEEKS }, () => ({ top3: [], top10: [], lower: 0, places: 0, league: [] })),
      podium: 0,
      leaguePodium: 0,
      podiumClasses: new Map(),
      corr: 0,
    };
    for (let run = 0; run < LADDER_RUNS; run++) {
      const rng = engine.createRng(`season:${wayIndex}:${run}`).next;
      // The new season: every rating `reset` of the way back to the start
      // (pvp-arena.js, seasonFactor), the outsiders at the start.
      const ratings = everyone.map((fighter, k) => (k >= named.length ? START : START + Math.round((fighter.rating - START) * (1 - reset))));
      const cautious = new Map([...rates.keys()].map((i) => [i, rng() < 0.5]));
      const lastRival = new Map();
      const podium = new Set();
      const leaguePodium = new Set();
      let week = new Set();
      let fightNo = 0;
      for (let day = 0; day < SEASON_DAYS; day++) {
        const attacks = [];
        for (const [i, rate] of rates) {
          const times = Math.min(PER_DAY, Math.floor(rate) + (rng() < rate - Math.floor(rate) ? 1 : 0));
          for (let t = 0; t < times; t++) attacks.push(i);
        }
        for (let k = attacks.length - 1; k > 0; k--) {
          const j = Math.floor(rng() * (k + 1));
          [attacks[k], attacks[j]] = [attacks[j], attacks[k]];
        }
        const rerolls = new Map();
        for (const i of attacks) {
          const draw = () => {
            const pool = poolOf(i, ratings, rng).filter((k) => k !== lastRival.get(i));
            const picked = [];
            while (picked.length < COUNT && pool.length > 0) picked.push(...pool.splice(Math.floor(rng() * pool.length), 1));
            return picked;
          };
          let offered = draw();
          if (offered.length === 0) continue;
          const lowest = () => offered.reduce((best, k) => (levelOf(k) < levelOf(best) || (levelOf(k) === levelOf(best) && ratings[k] > ratings[best]) ? k : best));
          while (cautious.get(i) && levelOf(lowest()) > 1.1 * levelOf(i) && (rerolls.get(i) ?? 0) < REROLLS) {
            rerolls.set(i, (rerolls.get(i) ?? 0) + 1);
            offered = draw();
          }
          sums.offers += 1;
          if (offered.every((k) => levelOf(k) >= 1.25 * levelOf(i))) sums.above += 1;
          if (offered.every((k) => levelOf(i) >= 1.25 * levelOf(k))) sums.below += 1;
          const k = cautious.get(i) ? lowest() : offered[Math.floor(rng() * offered.length)];
          fightNo += 1;
          const duel = engine.arenaDuel({ attacker: everyone[i], defender: everyone[k], seed: `season:${wayIndex}:${run}:${fightNo}` }, content, { record: false });
          const changes = engine.ratingChanges(ratings[i], ratings[k], duel.result, content);
          ratings[i] += changes.attacker;
          ratings[k] += changes.defender;
          lastRival.set(i, k);
          week.add(i);
          const score = SCORE[duel.result];
          sums.fights += 1;
          sums.wins += score;
          const gap = Math.max(levelOf(i), levelOf(k)) / Math.min(levelOf(i), levelOf(k));
          const g = GAPS.findIndex(([, most]) => gap <= most);
          sums.gaps[g].n += 1;
          if (levelOf(i) !== levelOf(k)) sums.gaps[g].higher += levelOf(i) > levelOf(k) ? score : 1 - score;
          else sums.gaps[g].higher += 0.5;
          for (const [fighter, mine] of [
            [everyone[i], score],
            [everyone[k], 1 - score],
          ]) {
            const tally = sums.classes.get(fighter.character.classId) ?? { n: 0, score: 0 };
            tally.n += 1;
            tally.score += mine;
            sums.classes.set(fighter.character.classId, tally);
          }
        }
        if (day % 7 !== 6) continue;
        // The week's table closes: those who attacked in it, by rating.
        const tally = sums.weeks[Math.floor(day / 7)];
        const table = [...week].sort((a, b) => ratings[b] - ratings[a] || a - b);
        const byLevel = [...week].sort((a, b) => levelOf(b) - levelOf(a) || a - b);
        const levelRank = new Map(byLevel.map((k, place) => [k, place]));
        const percentile = (k) => levelRank.get(k) / Math.max(1, table.length - 1);
        tally.top3.push(...table.slice(0, 3).map(percentile));
        tally.top10.push(...table.slice(0, 10).map(percentile));
        tally.lower += table.slice(0, 10).filter((k) => levelRank.get(k) >= table.length / 2).length;
        tally.places += Math.min(10, table.length);
        for (const k of table.slice(0, 3)) {
          podium.add(k);
          const classId = everyone[k].character.classId;
          sums.podiumClasses.set(classId, (sums.podiumClasses.get(classId) ?? 0) + 1);
        }
        // The same table cut in LEAGUES by level, each with its podium.
        const size = Math.ceil(byLevel.length / LEAGUES);
        for (let league = 0; league < LEAGUES; league++) {
          const members = byLevel.slice(league * size, (league + 1) * size);
          if (members.length === 0) continue;
          const rankIn = new Map(members.map((k, place) => [k, place]));
          const top = [...members].sort((a, b) => ratings[b] - ratings[a] || a - b).slice(0, 3);
          tally.league.push(...top.map((k) => rankIn.get(k) / Math.max(1, members.length - 1)));
          for (const k of top) leaguePodium.add(k);
        }
        week = new Set();
      }
      sums.podium += podium.size;
      sums.leaguePodium += leaguePodium.size;
      // How the ratings follow the levels at the end (Spearman's rank
      // correlation over the Arena's characters).
      const rl = rank(named.map((fighter) => fighter.character.level));
      const rr = rank(named.map((_, k) => ratings[k]));
      const m = (named.length - 1) / 2;
      let top = 0;
      let vl = 0;
      let vr = 0;
      for (let k = 0; k < named.length; k++) {
        top += (rl[k] - m) * (rr[k] - m);
        vl += (rl[k] - m) ** 2;
        vr += (rr[k] - m) ** 2;
      }
      sums.corr += vl && vr ? top / Math.sqrt(vl * vr) : 0;
    }
    const weekly = (pick) => sums.weeks.map(pick).join(' / ');
    console.log(`\n  ${name} (${seconds()} od startu):`);
    console.log(`    walk ${sums.fights}; atakujący wygrał ${pct(sums.wins, sums.fights)}; wylosowani wszyscy trzej o ponad 25% wyżej: ${pct(sums.above, sums.offers)}, wszyscy trzej o ponad 25% niżej: ${pct(sums.below, sums.offers)}`);
    console.log(`    różnica poziomów w walkach: ${GAPS.map(([label], g) => `${label} ${pct(sums.gaps[g].n, sums.fights)} (wyższy wygrał ${pct(sums.gaps[g].higher, sums.gaps[g].n)})`).join('; ')}`);
    console.log(`    klasy (ataki i obrony): ${classOrder.map((classId) => `${className[classId]} ${pct(sums.classes.get(classId)?.score ?? 0, sums.classes.get(classId)?.n ?? 0)}`).join(', ')}`);
    console.log(`    tabele tygodni 1–${WEEKS} (0% to najwyższy poziom tabeli): miejsca 1–3 średnio w ${weekly((one) => `${(100 * avg(one.top3)).toFixed(0)}%`)} od góry po poziomie; 1–10 w ${weekly((one) => `${(100 * avg(one.top10)).toFixed(0)}%`)}; z niższej połowy poziomów w pierwszej dziesiątce ${weekly((one) => pct(one.lower, one.places))}`);
    console.log(`    na podium w sezonie (${3 * WEEKS} miejsc): ${(sums.podium / LADDER_RUNS).toFixed(1)} różnych postaci; klasy na podium: ${classOrder.map((classId) => `${className[classId]} ${((sums.podiumClasses.get(classId) ?? 0) / LADDER_RUNS).toFixed(1)}`).join(', ')}`);
    console.log(`    w ${LEAGUES} ligach po poziomie: miejsca 1–3 lig średnio w ${weekly((one) => `${(100 * avg(one.league)).toFixed(0)}%`)} od góry po poziomie swojej ligi; na podium lig w sezonie (${3 * LEAGUES * WEEKS} miejsc): ${(sums.leaguePodium / LADDER_RUNS).toFixed(1)} różnych postaci`);
    console.log(`    Punkty a poziom na koniec sezonu: zgodność ${(sums.corr / LADDER_RUNS).toFixed(2)}`);
  }
}

// --- Part 10: the first places of the weeks gone by ---

// The weeks' tables frozen so far (arena_weeks): how high in level among
// that week's table its first places were (by the characters' levels now)
// and which classes held them. Counts only, no names.
console.log(`\n=== 10. Pierwsze miejsca minionych tygodni (${seconds()} od startu) ===`);
if (FAKE) console.log('(bez bazy)');
else {
  const rows = await sql('SELECT w.week, w.place, c.level, c.class_id FROM arena_weeks w JOIN characters c ON c.id = w.character_id');
  const weeks = new Map();
  for (const row of rows) {
    const list = weeks.get(row.week) ?? [];
    list.push(row);
    weeks.set(row.week, list);
  }
  const places = [3, 10];
  const sums = places.map(() => ({ n: 0, percentile: 0, highest: 0, classes: new Map() }));
  for (const list of weeks.values()) {
    const byLevel = [...list].sort((a, b) => b.level - a.level);
    const levelRank = new Map(byLevel.map((row, place) => [row, place]));
    for (const [k, most] of places.entries()) {
      for (const row of list.filter((one) => one.place <= most)) {
        sums[k].n += 1;
        sums[k].percentile += levelRank.get(row) / Math.max(1, list.length - 1);
        if (levelRank.get(row) < most) sums[k].highest += 1;
        sums[k].classes.set(row.class_id, (sums[k].classes.get(row.class_id) ?? 0) + 1);
      }
    }
  }
  console.log(`Tygodni: ${weeks.size}, postaci w tabelach średnio ${weeks.size ? (rows.length / weeks.size).toFixed(0) : 0}`);
  for (const [k, most] of places.entries()) {
    const one = sums[k];
    console.log(
      `  miejsca 1–${most}: średnio w ${one.n ? ((100 * one.percentile) / one.n).toFixed(0) : '-'}% od góry po poziomie; wśród ${most} najwyższych poziomów tabeli ${pct(one.highest, one.n)}; klasy: ${classOrder.map((classId) => `${className[classId]} ${one.classes.get(classId) ?? 0}`).join(', ')}`,
    );
  }
}
