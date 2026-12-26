// The forms measured on the Arena's own characters (the author, 22.12.2026:
// „Chodzi o to, by postaci zawsze miały wyraźnie silniejsze ewolucje od
// poprzednich form oraz by na tym samym stopniu ewolucji nie było jakichś
// drastycznych przewag”). The model of tools/difficulty-sim.mjs has less HP
// and weaker blows than the live characters of the same level, and a form
// that wins with the model may lose with a player's build, so here:
// - part 1, the ladder: each character as each form of its class at a stage
//   and as the form that one evolved from (the same character, level, items
//   remade for the form; the points spread by the form's path, the skill
//   points of its class level spread evenly), duel by the Arena's rules both
//   ways: how many duels the higher form wins;
// - part 2, the stage's matrix: the forms of one stage against each other,
//   each character against the ones nearest to it of the other class, as
//   those forms. Nearest by its Moc (gearPower) as its class without an
//   evolution, which is the same for every form: a form's own Moc counts a
//   summoner's weaker weapon, but not its summons.
// Both parts also tell by how much a form is stronger: the share by which
// its HP and blows could be raised or lowered for it to win half its duels
// (a duel has little chance in it, so a form 10% stronger wins far more
// than half, and the shares alone say little of by how much).
// The first three stages take the characters that have reached them, at
// their own class level; the fourth and the fifth, which hardly anyone has,
// take those of the third and above with their class level raised (LIFTS).
// - part 3, sealed (tools/seal.mjs): the forms of fewer than 3 characters as
//   they are, and the Król Nawii against the Niebiański Łucznik.
// With PROPOSAL=1 on a copy of the game with a proposal's patches applied
// (.github/workflows/form-census.yml) the same measured under the proposal.
// The repository is public: only forms, counts and shares of groups of at
// least 3 characters are printed, nothing of a player.
//
//   node tools/form-census.mjs

import { loadData } from './validate-data.mjs';
import { evolvedSkills } from './evolution-sim.mjs';
import { givenPoints } from './given-points.mjs';
import * as engine from '../src/engine/index.js';
import { sealed } from './seal.mjs';

const token = String(process.env.CLOUDFLARE_API_TOKEN ?? '').trim();
const account = String(process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
if (!token || !account) {
  console.log('no Cloudflare token or account');
  process.exit(1);
}
const clean = (text) => String(text ?? '').replace(/[^\s@]+@[^\s@]+/g, '[e-mail]').replace(/\d{6,}/g, '[number]').slice(0, 600);
// D1 is the live game's own database: a pause after each query, a longer
// one when it answers 429 (as in tools/arena-replay.mjs).
const cf = async (path, init = {}) => {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
    const read = { status: response.status, answer: await response.json().catch(() => null) };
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
    process.exit(1);
  }
  return read.answer?.result?.[0]?.results ?? [];
};

const content = engine.buildContent(loadData());
const name = (formId) => content.evolutionsById[formId]?.name ?? '-';
const className = (classId) => content.classesById[classId].name;
const parse = (text, fallback) => {
  try {
    return JSON.parse(text ?? '') ?? fallback;
  } catch {
    return fallback;
  }
};
const statPoints = (stored) => Object.fromEntries(Object.entries(givenPoints(stored)).filter(([stat, value]) => Object.hasOwn(content.statsById, stat) && Number.isInteger(value)));
const coreOf = (text) => {
  const stored = parse(text, {});
  const absorbed = (Array.isArray(stored.absorbed) ? stored.absorbed : []).filter((artifact) => engine.knownArtifact(artifact, content));
  return absorbed.length > 0 ? { absorbed, gem: typeof stored.gem === 'string' ? stored.gem : null } : null;
};
const lineage = (formId) => {
  const list = [];
  for (let form = content.evolutionsById[formId]; form; form = form.from ? content.evolutionsById[form.from] : null) list.unshift(form.id);
  return list;
};
const stageOf = (formId) => lineage(formId).length;

// The Arena's characters with an evolution, as the server makes them for a
// duel (as in tools/arena-review.mjs).
const rows = await sql(
  `SELECT c.id, c.class_id, c.level, c.xp, c.class_level, c.class_xp, c.points, c.bonus_points, c.position, c.appearance, c.skin,
     c.skills, c.evolution, c.professions, c.core, c.prefs
   FROM arena_ratings r JOIN characters c ON c.id = r.character_id WHERE c.evolution IS NOT NULL`,
);
const fighters = [];
const byId = new Map();
for (const row of rows) {
  if (!content.evolutionsById[row.evolution]) continue;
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
    evolution: row.evolution,
    professions: parse(row.professions, {}),
    ...(core && { core }),
  };
  if (parse(row.prefs, {}).simple === true) {
    character.simple = true;
    if (engine.freePoints(character, content) > 0) character.points = engine.autoDistribute(character, content);
  }
  const fighter = { id: row.id, name: 'x', character, equipped: [] };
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
console.log(`\n${process.env.PROPOSAL === '1' ? '##### PROPOZYCJA #####\n' : ''}=== Formy na prawdziwych postaciach Areny: ${fighters.length} postaci z ewolucją ===`);

// The character as `form` at a class level: its points spread by the form's
// path, its items remade for the form's gear. The base class (`form` null)
// has its path's skill and one more at their top.
const asForm = (fighter, form, classLevel, path = null) => {
  const { classId } = fighter.character;
  const character = { ...fighter.character, classLevel, evolution: form?.id ?? null, points: {} };
  if (form) character.skills = evolvedSkills(form, classLevel, content);
  else {
    const own = content.skills.filter((skill) => skill.classId === classId && !skill.evolution);
    const side = own.find((skill) => skill.id !== path);
    character.skills = { [path]: content.balance.skills.maxLevel, [side.id]: content.balance.skills.maxLevel };
  }
  character.points = engine.autoDistribute(character, content);
  const key = engine.gearKey(classId, form?.id ?? null, content);
  return { name: 'x', character, equipped: fighter.equipped.map((item) => engine.regearItem(item, key, content) ?? item) };
};
const neutralMoc = (fighter) => {
  const bare = asForm(fighter, null, fighter.character.classLevel, content.skills.find((skill) => skill.classId === fighter.character.classId && !skill.evolution).id);
  return engine.gearPower(bare.character, bare.equipped, content);
};
const formsAt = (classId, stage) => content.evolutions.filter((form) => form.classId === classId && stageOf(form.id) === stage);
const SCORE = { win: 1, draw: 0.5, loss: 0 };
const duel = (one, two, seed) => {
  const forth = engine.arenaDuel({ attacker: one, defender: two, seed: `${seed}:a` }, content, { record: false });
  const back = engine.arenaDuel({ attacker: two, defender: one, seed: `${seed}:d` }, content, { record: false });
  return { score: (SCORE[forth.result] + 1 - SCORE[back.result]) / 2, limit: (forth.limit + back.limit) / 2 };
};
// A duel by the Arena's rules with the first one's HP and blows `factor`
// times as large (src/engine/pvp-arena.js arenaDuel, only the score).
const rulesNow = engine.arenaRules(content).duel;
const scaledDuel = (one, two, seed, factor, first) => {
  const [ally, enemy] = first ? [one, two] : [two, one];
  const tempo = engine.duelTempo(ally.character.level, enemy.character.level, content);
  const units = [engine.duelist(ally, 'a0', 'ally', tempo, content), engine.duelist(enemy, 'e0', 'enemy', tempo, content)];
  const [mine, theirs] = first ? units : [units[1], units[0]];
  mine.maxHp = Math.round(mine.maxHp * factor);
  mine.hp = mine.maxHp;
  mine.damageScale *= factor;
  const fight = engine.simulateFight({ allies: [units[0]], enemies: [units[1]], rng: engine.createRng(`arena:${seed}`), content, record: false, maxActions: rulesNow.maxMoves, duel: engine.duelRules(content) });
  if (fight.won !== null) return fight.won === first ? 1 : 0;
  const gap = engine.judgeShare(fight, [mine]) - engine.judgeShare(fight, [theirs]);
  return Math.abs(gap) <= rulesNow.drawMargin ? 0.5 : gap > 0 ? 1 : 0;
};
// By how much one is stronger: 1 over the factor at which `pairs` ([one,
// two, seed]) come out even.
const strength = (pairs) => {
  let low = -1.1;
  let high = 1.1;
  for (let step = 0; step < 7; step++) {
    const middle = (low + high) / 2;
    let score = 0;
    for (const [one, two, seed] of pairs) for (const first of [true, false]) score += scaledDuel(one, two, seed, Math.exp(middle), first);
    if (score >= pairs.length) high = middle;
    else low = middle;
  }
  return Math.exp(-(low + high) / 2);
};
const more = (value) => `${value >= 1 ? '+' : ''}${Math.round(100 * (value - 1))}%`;
const pct = (value) => `${(100 * value).toFixed(0)}`;
const started = performance.now();
const seconds = () => `${((performance.now() - started) / 1000).toFixed(0)} s`;

// Each stage's characters of a class: at most MOST, spread over the levels.
const MOST = 12;
const LEAST = 3;
const spreadOver = (list) => {
  const sorted = [...list].sort((a, b) => a.character.level - b.character.level);
  return sorted.length <= MOST ? sorted : Array.from({ length: MOST }, (_, i) => sorted[Math.round((i * (sorted.length - 1)) / (MOST - 1))]);
};
const LIFTS = [
  { stage: 1, own: true },
  { stage: 2, own: true },
  { stage: 3, own: true },
  { stage: 4, levels: [305, 350, 395] },
  { stage: 5, levels: [405, 450, 495] },
];
const rostersOf = ({ stage, own }) =>
  content.classes.map((cls) => ({ classId: cls.id, list: spreadOver(fighters.filter((one) => one.character.classId === cls.id && (own ? stageOf(one.character.evolution) === stage : stageOf(one.character.evolution) >= 3))) }));

console.log('\n=== 1. Forma przeciw swojej poprzedniej formie: ta sama postać (ile pojedynków wygrywa wyższa forma, w %; o ile jest silniejsza w HP i ciosach; j: ponad 30% rozstrzyga sędzia) ===');
for (const lift of LIFTS) {
  const lines = [];
  for (const { classId, list } of rostersOf(lift)) {
    if (list.length < LEAST) continue;
    for (const form of formsAt(classId, lift.stage)) {
      const previous = form.from ? content.evolutionsById[form.from] : null;
      const shares = (lift.levels ?? [null]).map((level) => {
        let score = 0;
        let limit = 0;
        let n = 0;
        const pairs = [];
        for (const [index, fighter] of list.entries()) {
          const classLevel = level ?? fighter.character.classLevel;
          const now = asForm(fighter, form, classLevel);
          const before = asForm(fighter, previous, classLevel, form.path);
          for (let seed = 0; seed < 3; seed++) pairs.push([now, before, `ladder:${form.id}:${index}:${seed}`]);
          for (let seed = 0; seed < 5; seed++) {
            const one = duel(now, before, `ladder:${form.id}:${index}:${seed}`);
            score += one.score;
            limit += one.limit;
            n += 1;
          }
        }
        return [score / n, limit / n, strength(pairs)];
      });
      lines.push([Math.min(...shares.map(([share]) => share)), `${form.name} ${shares.map(([share, limit, by]) => `${pct(share)}${limit > 0.3 ? 'j' : ''} ${more(by)}`).join(' / ')} (${list.length})`]);
    }
  }
  console.log(`  ${lift.stage}. forma${lift.levels ? ` (poziom klasy ${lift.levels.join('/')})` : ''}: ${lines.sort((a, b) => a[0] - b[0]).map(([, line]) => line).join(', ')}`);
}
console.log(`  (${seconds()})`);

console.log('\n=== 2. Formy jednego etapu między sobą: postacie najbliższe sobie Mocą (wygrane w %; o ile silniejsza od średniej etapu w HP i ciosach) ===');
for (const lift of [...LIFTS.slice(0, 3), { stage: 4, levels: [350] }, { stage: 5, levels: [450] }]) {
  const sides = [];
  for (const { classId, list } of rostersOf(lift)) {
    if (list.length < LEAST) continue;
    for (const form of formsAt(classId, lift.stage)) {
      sides.push({
        form: form.id,
        classId,
        list: list.map((fighter) => {
          const made = asForm(fighter, form, lift.levels?.[0] ?? fighter.character.classLevel);
          return { made, moc: neutralMoc(fighter) };
        }),
      });
    }
  }
  const table = new Map();
  const pairsOf = new Map(sides.map((side) => [side, []]));
  let limits = 0;
  let fights = 0;
  for (let i = 0; i < sides.length; i++) {
    for (let j = i + 1; j < sides.length; j++) {
      const [a, b] = [sides[i], sides[j]];
      let score = 0;
      let n = 0;
      for (const [one, others] of [
        [a, b],
        [b, a],
      ]) {
        for (const [index, mine] of one.list.entries()) {
          const near = [...others.list].sort((x, y) => Math.abs(Math.log(x.moc / mine.moc)) - Math.abs(Math.log(y.moc / mine.moc))).slice(0, 2);
          for (const [place, rival] of near.entries()) {
            const each = duel(mine.made, rival.made, `stage:${a.form}:${b.form}:${one === a}:${index}:${place}`);
            score += one === a ? each.score : 1 - each.score;
            if (place === 0) pairsOf.get(one).push([mine.made, rival.made, `stage:${one.form}:${others.form}:${index}`]);
            limits += each.limit;
            fights += 1;
            n += 1;
          }
        }
      }
      table.set(`${a.form}>${b.form}`, score / n);
      table.set(`${b.form}>${a.form}`, 1 - score / n);
    }
  }
  if (!sides.length) continue;
  const average = (side) => {
    const rest = sides.filter((other) => other !== side);
    return rest.reduce((sum, other) => sum + table.get(`${side.form}>${other.form}`), 0) / rest.length;
  };
  console.log(`-- ${lift.stage}. forma${lift.levels ? `, poziom klasy ${lift.levels[0]}` : ''}: postaci ${sides.filter((side, index) => index % 3 === 0).map((side) => `${className(side.classId)} ${side.list.length}`).join(', ')}; sędzia ${pct(limits / fights)}% (${seconds()})`);
  for (const side of sides) console.log(`  ${name(side.form).padEnd(20)} ${pct(average(side)).padStart(3)} ${more(strength(pairsOf.get(side))).padStart(5)} | ${sides.map((other) => (other === side ? '  -' : pct(table.get(`${side.form}>${other.form}`)).padStart(3))).join(' ')}`);
}

// Part 3, sealed: the forms of fewer than 3 characters as they are, against
// the characters of a Moc within a third of theirs, by the rival's Moc; the
// Król Nawii and the Niebiański Łucznik against each other as they are, with
// the Król's HP as the archer's, each in the other's numbers of HP; what each
// is made of; and what their real duels since 0.8.39 (21.12.2026) brought.
const groupOf = new Map();
for (const fighter of fighters) groupOf.set(fighter.character.evolution, [...(groupOf.get(fighter.character.evolution) ?? []), fighter]);
const secret = [];
const mocOf = (fighter) => engine.gearPower(fighter.character, fighter.equipped, content);
const makeup = (fighter) => {
  const unit = engine.playerCombatant({ ...fighter, name: 'x' }, content);
  const { character } = fighter;
  return `poziom ${character.level}, klasa ${character.classLevel}, Moc ${mocOf(fighter)}, HP ${unit.maxHp}, cios ${Math.round(((unit.weapon.min + unit.weapon.max) / 2) * unit.damageScale)}, pancerz ${unit.armor}, odporność ${unit.magicResist}, unik ${unit.dodgeRating}, kryt. ${unit.critRating}, szybkość ${unit.speed.toFixed(2)}, przebicia Rdzenia ${unit.coreArmorPierce ?? 0}/${unit.coreMagicPierce ?? 0}, umiejętności ${JSON.stringify(character.skills)}`;
};
const against = (one, others, tag) => {
  const bands = new Map();
  const mine = mocOf(one);
  for (const [index, rival] of others.entries()) {
    const ratio = mocOf(rival) / mine;
    if (ratio < 0.6 || ratio > 1.8) continue;
    const band = ratio >= 1.25 ? 'Moc rywala ≥1,25×' : ratio >= 1.08 ? '1,08–1,25×' : ratio > 0.92 ? 'równa' : 'niższa';
    const cell = bands.get(band) ?? [0, 0];
    for (let seed = 0; seed < 3; seed++) {
      cell[0] += duel(one, rival, `${tag}:${index}:${seed}`).score;
      cell[1] += 1;
    }
    bands.set(band, cell);
  }
  return [...bands].map(([band, [score, n]]) => `${band} ${pct(score / n)}% (${n / 3} rywali)`).join(', ');
};
for (const [formId, list] of groupOf) {
  if (list.length >= LEAST) continue;
  for (const [index, fighter] of list.entries()) secret.push(`${name(formId)} [${list.length}]: ${makeup(fighter)}; ${against(fighter, fighters.filter((one) => one !== fighter), `few:${formId}:${index}`)}`);
}
const kings = groupOf.get('navia-king') ?? [];
const archers = [...(groupOf.get('celestial-archer') ?? []), ...(groupOf.get('bow-master') ?? [])];
const rules = engine.arenaRules(content).duel;
const evenHp = (king, archer, seed) => {
  const tempo = engine.duelTempo(king.character.level, archer.character.level, content);
  const one = engine.duelist({ ...king, name: 'k' }, 'a0', 'ally', tempo, content);
  const two = engine.duelist({ ...archer, name: 'l' }, 'e0', 'enemy', tempo, content);
  one.maxHp = two.maxHp;
  one.hp = two.maxHp;
  const fight = engine.simulateFight({ allies: [one], enemies: [two], rng: engine.createRng(seed), content, record: false, maxActions: rules.maxMoves, duel: engine.duelRules(content) });
  if (fight.won !== null) return fight.won ? 1 : 0;
  const gap = engine.judgeShare(fight, [one]) - engine.judgeShare(fight, [two]);
  return Math.abs(gap) <= rules.drawMargin ? 0.5 : gap > 0 ? 1 : 0;
};
for (const king of kings) {
  for (const archer of archers) {
    let score = 0;
    let limit = 0;
    let even = 0;
    for (let seed = 0; seed < 20; seed++) {
      const one = duel(king, archer, `pair:${seed}`);
      score += one.score;
      limit += one.limit;
      even += evenHp(king, archer, `even:${seed}`);
    }
    secret.push(`Król Nawii przeciw ${name(archer.character.evolution)} (Moc rywala ${(mocOf(archer) / mocOf(king)).toFixed(2)}×): ${pct(score / 20)}%, sędzia ${pct(limit / 20)}%, z HP łucznika ${pct(even / 20)}% | łucznik: ${makeup(archer)}`);
  }
}
if (kings.length) {
  const real = await sql(`SELECT attacker_id AS a, defender_id AS d, result FROM arena_fights WHERE created_at >= ? AND (attacker_id IN (${kings.map(() => '?').join(', ')}) OR defender_id IN (${kings.map(() => '?').join(', ')}))`, [Date.parse('2026-12-21T08:30:00Z'), ...kings.map((one) => one.id), ...kings.map((one) => one.id)]);
  const tally = new Map();
  for (const fight of real) {
    const attacks = kings.some((one) => one.id === fight.a);
    const king = byId.get(attacks ? fight.a : fight.d);
    const rival = byId.get(attacks ? fight.d : fight.a);
    if (!rival) continue;
    const ratio = mocOf(rival) / mocOf(king);
    const key = `${name(rival.character.evolution)}, Moc rywala ${ratio >= 1.08 ? 'wyższa' : ratio > 0.92 ? 'równa' : 'niższa'}, Król ${attacks ? 'atakuje' : 'broni się'}`;
    const cell = tally.get(key) ?? [0, 0];
    cell[0] += attacks ? SCORE[fight.result] : 1 - SCORE[fight.result];
    cell[1] += 1;
    tally.set(key, cell);
  }
  secret.push(`Prawdziwe pojedynki Króla Nawii od 0.8.39 (${real.length}): ${[...tally].map(([key, [score, n]]) => `${key}: ${score}/${n}`).join('; ')}`);
}
for (const line of sealed('formy', secret.join('\n'))) console.log(line);
console.log(`(${seconds()})`);
