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
import * as engine from '../src/engine/index.js';

const FAKE = process.env.ARENA_REVIEW_FAKE === '1';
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
           json_extract(fight, '$.enemies[0].level') AS dl, json_extract(fight, '$.enemies[0].maxHp') AS dhp
         FROM arena_fights WHERE created_at >= ? AND fight IS NOT NULL`,
        [Date.parse(from)],
      );
const SCORE = { win: 1, draw: 0.5, loss: 0 };
// The forms' strength at equal levels from the duels of each period; kept
// for part 2's comparison (the first period's).
const fought = new Map();
for (const [label, from] of PERIODS) {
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
  const listed = forms
    .filter((key) => counts.get(key).n >= 12)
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

const statPoints = (stored) => Object.fromEntries(Object.entries(stored ?? {}).filter(([stat, value]) => Object.hasOwn(content.statsById, stat) && Number.isInteger(value)));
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
  const rows = await sql(
    `SELECT c.id, c.user_id, c.class_id, c.level, c.xp, c.class_level, c.class_xp, c.points, c.bonus_points, c.position, c.appearance, c.skin,
       c.skills, c.evolution, c.professions, c.core, c.prefs, r.rating
     FROM arena_ratings r JOIN characters c ON c.id = r.character_id`,
  );
  const byId = new Map();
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
    const fighter = { user: row.user_id, rating: row.rating, character, equipped: [] };
    byId.set(row.id, fighter);
    fighters.push(fighter);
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
const SEEDS = 4;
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
          if (record) addMade(made, key, duel, side);
        }
      }
    }
  }
  return { perForm, perClassBand, perCharacter, perPair, rows, made };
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
console.log(`(runda: ${now.rows.length} walk, ${seconds()} od startu)`);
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
console.log('Formy z co najmniej 16 walkami: wynik przy prawie równym poziomie (walki); z modelu przy równym poziomie; przy równej Mocy; z prawdziwych pojedynków przy równym poziomie');
for (const [key, one] of formLine(now.perForm, 16)) {
  const real = fought.get(key);
  const characters = named.filter((fighter) => formKey(fighter.character.classId, fighter.character.evolution) === key).length;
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
console.log('\n=== 3. Z czego są te pojedynki (formy z co najmniej 12 walkami; średnio na walkę) ===');
console.log('  forma: wynik; ruchów; sędzia; zadane obrażenia w tys. HP [z tego: własne ciosy i czary / trucizny i oparzenia / przywołańce / odbite]; otrzymane; przyjęte przez przywołańce; leczenie; ogłuszenia rywala; ogłuszony; przywołań');
for (const [key, one] of [...recorded.made].filter(([, one]) => one.duels >= 12).sort(([a], [b]) => (nameOfKey(a) < nameOfKey(b) ? -1 : 1))) {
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
// to see which forms each one moves. Those of balance.combat change every
// fight of the game, not only duels.
const scaleTempo = (factor) => (data) => {
  data.settlement.arena.duel.tempo = data.settlement.arena.duel.tempo.map(([level, value]) => [level, value * factor]);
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
console.log(`\ngra teraz: ${spread(now.perForm)}`);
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
console.log(`\n=== 5. Te same postacie w każdej formie swojej klasy (punkty rozdane według formy, przedmioty przerobione na formę; ${seconds()} od startu) ===`);
// class|stage → { n, asIs, own, byPath: Map(path → sum) }
const swaps = new Map();
for (const [index, fighter] of named.entries()) {
  const formId = fighter.character.evolution;
  if (!formId || !content.evolutionsById[formId]) continue;
  const rivals = rivalsOf.get(index);
  if (rivals.length === 0) continue;
  const classId = fighter.character.classId;
  const stage = stageOf(formId);
  const key = `${classId}|${stage}`;
  const one = swaps.get(key) ?? { n: 0, asIs: 0, byPath: new Map(), ownPath: new Map() };
  one.n += 1;
  one.asIs += scoreAgainst(fighter, index, rivals);
  const ownPath = (() => {
    let form = content.evolutionsById[formId];
    while (form.from) form = content.evolutionsById[form.from];
    return form.path;
  })();
  one.ownPath.set(ownPath, (one.ownPath.get(ownPath) ?? 0) + 1);
  for (const first of content.evolutions.filter((form) => form.classId === classId && !form.from)) {
    const form = formAt(first, stage);
    if (!form) continue;
    const score = scoreAgainst(inForm(fighter, form), index, rivals);
    const sums = one.byPath.get(first.path) ?? { form: form.id, score: 0, n: 0 };
    sums.score += score;
    sums.n += 1;
    one.byPath.set(first.path, sums);
  }
  swaps.set(key, one);
}
for (const classId of classOrder) {
  for (const stage of [1, 2, 3, 4, 5]) {
    const one = swaps.get(`${classId}|${stage}`);
    if (!one) continue;
    const paths = [...one.byPath.values()].map((sums) => `${formName[sums.form] ?? sums.form} ${pct(sums.score, sums.n)}`);
    const chosen = [...one.ownPath].map(([path, count]) => `${formName[formAt(content.evolutions.find((form) => form.classId === classId && !form.from && form.path === path), stage)?.id] ?? path} ${count}`);
    console.log(`  ${className[classId]}, ${stage}. forma (postaci ${one.n}; jak są ${pct(one.asIs, one.n)}; wybrały: ${chosen.join(', ')}): ${paths.join('; ')}`);
  }
}

// --- Part 6: ways of drawing the rivals ---

// Each character attacks each rival of its pool, SEEDS fights each: the
// game's pool now (POOL_SIZE nearest by Arena Points, other accounts) and
// pools of the same size nearest by Arena Points among the rivals of nearly
// its level, or of nearly its Moc (the Moc of part 7, fairer to spells),
// filled with the nearest by level or by that Moc when there are too few.
// How many of the fights offered were decided before they began (the same
// side won all SEEDS), how the characters fared and each class.
const LEVEL_WINDOW = 0.1;
const MOC_WINDOW = 0.2;
const spellPowerOf = content.balance.combat.spellPower ?? 1;
for (const fighter of named) {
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
    const others = named.map((two, j) => [two, j]).filter(([two, j]) => j !== i && two.user !== one.user);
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
        const duel = engine.arenaDuel({ attacker: one, defender: rival, seed: `pool:${i}:${j}:${seed}` }, content, { record: false });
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
  const magicShare = named.filter((fighter) => fighter.magical).length;
  console.log(`Postacie z bronią magiczną: ${magicShare} z ${named.length}`);
}
