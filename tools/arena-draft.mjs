// The Arena's characters as they are now against others of nearly their level
// (part 2 of tools/arena-review.mjs), under the rules of this copy of the
// game, twice: with the points of each as its player gave them, and with all
// of them spread as „Rozdaj według klasy” does (POINTS). Each form's share,
// each class's by its level, before and after the evolution, those who
// strike with blows against those who cast spells, and line against line.
// Run by .github/workflows/form-balance.yml (`tool: arena`), under the
// draft's rules and under those of the live game. Since 26.12.2026 also how
// much the mana or the Percepcja of those who summon gives their summons
// (`summonForce`) beside a usual character of their form and level (GI: the
// form, how many, their mean, the usual one's, and how many times harder
// their summons strike than the usual one's: the mean of all and, from nine
// of them on, of each third). Only reads; prints only
// forms, classes, counts and shares, and nothing of a group of fewer than
// three characters (the repository is public).
//   POINTS  now, auto or both (the default)
//   SEEDS   fights of a pair each way (4)
//   SWAP    1: also every evolved character in each of the fifteen forms of its
//           stage against the same rivals (points by the class), so that a
//           form is told apart from the gear of those who play it
//   THREADS workers
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { loadData } from './validate-data.mjs';
import { givenPoints } from './given-points.mjs';
import { playerOf } from './difficulty-sim.mjs';
import { evolvedSkills } from './evolution-sim.mjs';
import * as engine from '../src/engine/index.js';

const content = engine.buildContent(loadData());
const SEEDS = Number(process.env.SEEDS || 4);
const NEAREST = 10;
const SCORE = { win: 1, draw: 0.5, loss: 0 };

// A character as another form of its stage, as tools/form-balance.mjs makes
// one: its gear remade, its points by the class, its skills those of the form.
const orderOf = (key) => {
  const auto = engine.autoPointsOf(key, content);
  const taken = Object.keys(auto).filter((stat) => stat !== 'vitality').sort((a, b) => auto[b] - auto[a] || content.statIds.indexOf(a) - content.statIds.indexOf(b));
  return [...taken, ...content.statIds.filter((stat) => stat !== 'vitality' && !taken.includes(stat))];
};
// Before the evolution the forms are the classes themselves („class:mage”),
// each with the skills of one of its paths, its own first.
function skillsBefore(classId, classLevel, turn) {
  const own = content.skills.filter((skill) => skill.classId === classId && !skill.evolution).map((skill) => skill.id);
  const points = Math.max(0, Math.min(classLevel, 49) - 9);
  const top = content.balance.skills.maxLevel;
  return { ...(points > 0 && { [own[turn % 3]]: Math.min(top, points) }), ...(points > top && { [own[(turn + 1) % 3]]: Math.min(top, points - top) }) };
}
function asForm({ character: own, equipped }, formId, turn = 0) {
  const form = content.evolutionsById[formId] ?? { classId: formId.slice(6), id: undefined };
  const key = engine.gearKey(form.classId, form.id, content);
  const [from, to] = [orderOf(engine.gearKey(own.classId, own.evolution, content)), orderOf(key)];
  const stat = Object.fromEntries(from.map((id, index) => [id, to[index]]));
  const character = { ...own, classId: form.classId, evolution: form.id ?? null, position: content.classesById[form.classId].position, skills: form.id ? evolvedSkills(form, own.classLevel, content) : skillsBefore(form.classId, own.classLevel, turn), points: {} };
  character.points = engine.autoDistribute(character, content);
  return { character, equipped: equipped.map((item) => { const fit = engine.regearItem(item, key, content) ?? item; return { ...fit, affixes: (fit.affixes ?? []).map((affix) => (stat[affix.stat] ? { ...affix, stat: stat[affix.stat] } : affix)) }; }) };
}
const LEAST = 3;

// --- The fights, a part of the pairs in each worker ---
if (!isMainThread) {
  const { fighters, pairs, swaps } = workerData;
  if (swaps) {
    // A character in every form of its stage against its own rivals.
    parentPort.postMessage(swaps.map(({ me, stage, rivals }) => {
      const forms = stage === 0 ? content.classes.map((one) => `class:${one.id}`) : content.evolutions.filter((one) => (one.stage ?? 1) === stage).map((one) => one.id);
      return { me, stage, shares: Object.fromEntries(forms.map((form) => {
        const one = { ...asForm(fighters[me], form, me), name: fighters[me].name };
        let score = 0;
        for (const j of rivals) for (let seed = 0; seed < 2; seed++) score += SCORE[engine.arenaDuel({ attacker: one, defender: fighters[j], seed: `swap:${me}:${j}:a:${seed}` }, content, { record: false }).result] + 1 - SCORE[engine.arenaDuel({ attacker: fighters[j], defender: one, seed: `swap:${me}:${j}:d:${seed}` }, content, { record: false }).result];
        return [form, score / (4 * rivals.length)];
      })) };
    }));
  } else {
  const out = pairs.map(([i, j, index]) => {
    let score = 0;
    let judged = 0;
    for (const [one, two] of [[i, j], [j, i]]) {
      for (let seed = 0; seed < SEEDS; seed++) {
        const duel = engine.arenaDuel({ attacker: fighters[one], defender: fighters[two], seed: `draft:${index}:${one === i ? 'a' : 'd'}:${seed}` }, content, { record: false });
        score += one === i ? SCORE[duel.result] : 1 - SCORE[duel.result];
        if (duel.limit) judged += 1;
      }
    }
    return [i, j, score / (2 * SEEDS), judged / (2 * SEEDS)];
  });
  parentPort.postMessage(out);
  }
}

export async function database() {
  const token = String(process.env.CLOUDFLARE_API_TOKEN ?? '').trim();
  const account = String(process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
  if (!token || !account) throw new Error('no Cloudflare token or account');
  const clean = (text) => String(text ?? '').replace(/[^\s@]+@[^\s@]+/g, '[e-mail]').replace(/\d{6,}/g, '[number]').slice(0, 300);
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
  if (!base) throw new Error(`database not found: ${found.status}`);
  return async (text, params = []) => {
    const read = await cf(`/d1/database/${base.uuid}/query`, { method: 'POST', body: JSON.stringify({ sql: text, params }) });
    if (read.status !== 200) throw new Error(`query ${read.status}: ${clean(JSON.stringify(read.answer?.errors ?? []))}`);
    return read.answer?.result?.[0]?.results ?? [];
  };
}

// The stored points and the Rdzeń, as arena-review.mjs reads them.
const statPoints = (stored) => Object.fromEntries(Object.entries(givenPoints(stored)).filter(([stat, value]) => Object.hasOwn(content.statsById, stat) && Number.isInteger(value)));
export const parse = (text, fallback) => {
  try {
    return JSON.parse(text ?? '') ?? fallback;
  } catch {
    return fallback;
  }
};
export const coreOf = (text) => {
  const stored = parse(text, {});
  const absorbed = (Array.isArray(stored.absorbed) ? stored.absorbed : []).filter((artifact) => engine.knownArtifact(artifact, content));
  return absorbed.length > 0 ? { absorbed, gem: typeof stored.gem === 'string' ? stored.gem : null } : null;
};

// The characters of the Arena, each as the server makes it for a duel
// (engineCharacter in src/server/characters.js), as arena-review.mjs reads
// them.
export async function arena(query = null, params = []) {
  const sql = await database();
  const rows = query ? await sql(query, params) : await sql(
    `SELECT c.id, c.user_id, c.class_id, c.level, c.xp, c.class_level, c.class_xp, c.points, c.bonus_points, c.position, c.appearance, c.skin, c.skills, c.evolution, c.professions, c.core, c.prefs
     FROM arena_ratings r JOIN characters c ON c.id = r.character_id`,
  );
  const byId = new Map();
  for (const row of rows) {
    const core = coreOf(row.core);
    const character = {
      classId: row.class_id, level: row.level, xp: row.xp, classLevel: row.class_level, classXp: row.class_xp, points: statPoints(parse(row.points, {})), bonusPoints: row.bonus_points ?? 0,
      position: row.position, appearance: row.appearance, skin: row.skin ?? content.defaultSkin, skills: parse(row.skills, {}), evolution: row.evolution ?? null, professions: parse(row.professions, {}), ...(core && { core }),
    };
    character.anew = Boolean(parse(row.points, {}).anew);
    character.gives = parse(row.prefs, {}).simple === true ? 'game' : parse(row.prefs, {}).autoPoints === true ? 'game' : 'player';
    if (parse(row.prefs, {}).simple === true) {
      character.simple = true;
      if (engine.freePoints(character, content) > 0) character.points = engine.autoDistribute(character, content);
    }
    byId.set(row.id, { user: row.user_id, character, equipped: [] });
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
  return [...byId.values()];
}

const lineOf = (form) => {
  let at = form;
  while (at && content.evolutionsById[at]?.from) at = content.evolutionsById[at].from;
  return at;
};
const BANDS = [1, 25, 50, 100, 150, 200, 250, 300, 400];
const bandOf = (level) => { const place = BANDS.findLastIndex((least) => level >= least); return `${BANDS[place]}${BANDS[place + 1] ? `-${BANDS[place + 1] - 1}` : '+'}`; };

// Model players in the database's place, to try the code.
function models() {
  const all = [];
  for (const { id } of content.classes) for (const path of [0, 1, 2]) for (const level of [30, 44, 70, 120, 200, 310]) { const { character, equipped } = playerOf('realistic', id, level, content, path); all.push({ user: all.length, character, equipped }); }
  return all;
}

async function main() {
  const people = process.env.FAKE === '1' ? models() : await arena();
  const close = (one, two) => Math.abs(one.character.level - two.character.level) <= Math.max(5, 0.08 * Math.max(one.character.level, two.character.level));
  const keys = new Set();
  const pairs = [];
  for (const [i, one] of people.entries()) {
    const rivals = people.map((two, j) => [two, j]).filter(([two, j]) => j !== i && two.user !== one.user && close(one, two))
      .sort(([two, j], [three, k]) => Math.abs(two.character.level - one.character.level) - Math.abs(three.character.level - one.character.level) || j - k).slice(0, NEAREST);
    for (const [, j] of rivals) {
      const key = i < j ? `${i}:${j}` : `${j}:${i}`;
      if (keys.has(key)) continue;
      keys.add(key);
      pairs.push([Math.min(i, j), Math.max(i, j), pairs.length]);
    }
  }
  console.log(`=== arena, postaci ${people.length}, par ${pairs.length}`);
  for (const mode of (process.env.POINTS && process.env.POINTS !== 'both' ? [process.env.POINTS] : ['now', 'auto'])) {
    const fighters = people.map(({ character, equipped }, index) => ({ name: `p${index}`, equipped, character: mode === 'auto' ? { ...character, points: engine.autoDistribute({ ...character, points: {} }, content) } : character }));
    const magical = fighters.map((one) => engine.playerCombatant(one, content).weapon?.category === 'magical');
    const count = Math.max(1, Math.min(Number(process.env.THREADS || availableParallelism()), 8));
    const parts = Array.from({ length: count }, (_, place) => pairs.filter((_pair, index) => index % count === place));
    const scored = (await Promise.all(parts.map((part) => new Promise((done, broken) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: { fighters, pairs: part } });
      worker.on('message', done);
      worker.on('error', broken);
    })))).flat();
    const groups = new Map();
    const add = (key, who, score, judged) => {
      const one = groups.get(key) ?? { who: new Set(), n: 0, score: 0, judged: 0 };
      one.who.add(who);
      one.n += 1;
      one.score += score;
      one.judged += judged;
      groups.set(key, one);
    };
    const about = fighters.map(({ character }) => {
      const form = character.evolution;
      return { form: form ?? `class:${character.classId}`, classId: character.classId, line: form ? lineOf(form) : `class:${character.classId}`, stage: form ? (content.evolutionsById[form].stage ?? 1) : 0, band: bandOf(character.level) };
    });
    for (const [i, j, score, judged] of scored) {
      for (const [me, rival, mine] of [[i, j, score], [j, i, 1 - score]]) {
        const [one, two] = [about[me], about[rival]];
        add(`form|${one.form}`, me, mine, judged);
        add(`class|${one.classId}|${one.band}|${one.stage > 0 ? 'evolved' : 'before'}`, me, mine, judged);
        add(`stage|${one.stage}|${one.line}`, me, mine, judged);
        if (one.stage === two.stage && one.line !== two.line) add(`pair|${one.stage}|${one.line}|${two.line}`, me, mine, judged);
        if (one.stage === 0 && two.stage === 0 && one.classId !== two.classId) add(`pair0|${one.band}|${one.classId}|${two.classId}`, me, mine, judged);
        if (!magical[me] && magical[rival]) add(`kind|${one.band}`, me, mine, judged);
      }
    }
    if (mode === 'now' && engine.summonForceOf) {
      const { linesOf, playerAs } = await import('./form-power.mjs');
      const lines = linesOf(content);
      const forces = new Map();
      for (const one of fighters) {
        const form = one.character.evolution;
        const own = form ? engine.playerCombatant(one, content).summonForce : 0;
        if (!own) continue;
        const usual = engine.playerCombatant({ name: 'x', ...playerAs(lines.find((line) => line.id === form), one.character.level, 0, content) }, content).summonForce;
        forces.set(form, [...(forces.get(form) ?? []), { own, usual, times: (1 + own) / (1 + usual) }]);
      }
      const mean = (these, of) => Number((these.reduce((sum, one) => sum + of(one), 0) / these.length).toFixed(3));
      for (const [form, these] of forces) {
        if (these.length < LEAST) continue;
        these.sort((a, b) => a.times - b.times);
        const third = Math.floor(these.length / 3);
        const thirds = third >= LEAST ? [these.slice(0, third), these.slice(third, -third), these.slice(-third)] : [];
        console.log(`GI ${JSON.stringify([form, these.length, mean(these, (one) => one.own), mean(these, (one) => one.usual), mean(these, (one) => one.times), ...thirds.map((part) => mean(part, (one) => one.times))])}`);
      }
    }
    let played = [];
    if (mode === 'auto' && process.env.SWAP !== '0') {
      const rivalsOf = fighters.map(() => []);
      for (const [i, j] of pairs) { rivalsOf[i].push(j); rivalsOf[j].push(i); }
      const swaps = fighters.flatMap((_, me) => (rivalsOf[me].length > 0 ? [{ me, stage: about[me].stage, rivals: rivalsOf[me].slice(0, 12) }] : []));
      const shared = Array.from({ length: count }, (_, place) => swaps.filter((_one, index) => index % count === place));
      const done = (await Promise.all(shared.map((part) => new Promise((finish, broken) => { const worker = new Worker(new URL(import.meta.url), { workerData: { fighters, pairs: [], swaps: part } }); worker.on('message', finish); worker.on('error', broken); })))).flat();
      played = done;
      for (const stage of [0, 1, 2, 3, 4, 5]) {
        const these = done.filter((one) => one.stage === stage);
        if (these.length < LEAST) continue;
        for (const form of Object.keys(these[0].shares)) console.log(`SW ${JSON.stringify([stage, form, these.length, Number((these.reduce((sum, one) => sum + one.shares[form], 0) / these.length).toFixed(3))])}`);
      }
    }
    // Those who play a form, in it and in the average form of their class and of
    // the stage: what of their share is the form's and what their own gear's.
    if (mode === 'auto' && process.env.SWAP !== '0') {
      const own = new Map();
      for (const one of played) own.set(about[one.me].form, [...(own.get(about[one.me].form) ?? []), one]);
      const average = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
      for (const [form, these] of own) {
        if (these.length < LEAST) continue;
        const classId = about[these[0].me].classId;
        const same = (id) => (id.startsWith('class:') ? id.slice(6) : content.evolutionsById[id].classId) === classId;
        console.log(`SO ${JSON.stringify([form, these.length, ...[(one) => one.shares[form], (one) => average(Object.entries(one.shares).filter(([id]) => same(id)).map(([, share]) => share)), (one) => average(Object.values(one.shares))].map((of) => Number(average(these.map(of)).toFixed(3)))])}`);
      }
    }
    const rows = [...groups].map(([key, one]) => [key, one.who.size, one.n, Number((one.score / one.n).toFixed(3)), Number((one.judged / one.n).toFixed(3))]).filter(([, who]) => who >= LEAST);
    for (const row of rows.sort(([a], [b]) => (a < b ? -1 : 1))) console.log(`AR ${JSON.stringify([mode, ...row])}`);
  }
}
if (isMainThread && process.argv[1]?.endsWith('arena-draft.mjs')) {
  main().catch((error) => {
    const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
    console.log(`stopped: ${error?.name ?? 'error'} ${String(error?.message ?? '').startsWith('query') || String(error?.message ?? '').startsWith('no ') || String(error?.message ?? '').startsWith('database') ? error.message : ''} at ${places.slice(0, 5).join(', ') || 'an unknown place'}`);
    process.exit(1);
  });
}
