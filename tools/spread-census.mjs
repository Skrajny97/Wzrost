// The spread of the free points „Rozdaj według klasy” (`autoPoints`), form by
// form (the author, 23.12.2026, of a player's question why the Arcydruid has
// no dot by Mądrość: „to nie powinien Arcydruid robic głównie Intelekt i
// Madrosc zeby przywolance bily jak najmocniej i wytrzymywaly jak
// najwiecej?”). For a line of forms (LINE, its class and its first form's
// path: „mage:2”) every spread of ten parts over at most four of the stats
// the line lives by (ownStatsOf), the main one always among them, on the same
// characters in the same gear:
//   Solo, Przymierzy   the share of the floors won around the highest one
//                      today's spread climbs to;
//   wyprawy            alone and with two companions, against creatures as
//                      strong as those that fell the character with today's
//                      spread half of the time: the HP left, a faint as none;
//   pojedynki          the share won against every form of the stage in the
//                      same gear, spread as today;
//   boss               the damage of one attack on the Brama's bosses,
//                      against today's.
// First all of the spreads on a few characters, then the best eight and
// today's on more of them. ROSTER=real: the live characters of the stage, as
// every form of it in their own gear (tools/forms-after.mjs), the fourth and
// fifth stage those of the third with their class level raised;
// ROSTER=model: the realistic players of tools/difficulty-sim.mjs.
// Only reads. The repository and its logs are public: only spreads, forms and
// means over at least 3 characters. An error says only where it was.
// Run by .github/workflows/spread-census.yml.

import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';

import * as engine from '../src/engine/index.js';
import { companionsOf, playerOf } from './difficulty-sim.mjs';
import { evolvedSkills } from './evolution-sim.mjs';
import { areaForLevel } from './simulate.mjs';
import { loadData } from './validate-data.mjs';

const LINE = process.env.LINE ?? 'mage:2';
const ROSTER = process.env.ROSTER ?? 'model';
const FEW = Number(process.env.FEW ?? 3);
const MANY = Number(process.env.MANY ?? 9);
const BEST = Number(process.env.BEST ?? 8);
const STAGES = (process.env.STAGES ?? '1,2,3,4,5').split(',').map(Number);
const LEAST = 3;
const DAY = 24 * 3600000;

function stop(error) {
  const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
  console.log(`stopped: ${error?.name ?? 'error'} at ${places.slice(0, 5).join(', ') || 'an unknown place'}`);
  process.exit(1);
}
process.on('uncaughtException', stop);
process.on('unhandledRejection', stop);

const content = engine.buildContent(loadData());
const stageOf = (formId) => {
  let stage = 0;
  for (let form = formId ? content.evolutionsById[formId] : null; form; form = form.from ? content.evolutionsById[form.from] : null) stage += 1;
  return stage;
};
const mean = (values) => values.reduce((sum, one) => sum + one, 0) / values.length;
const formsAt = (stage) => content.evolutions.filter((form) => stageOf(form.id) === stage).map((form) => form.id);

// --- A character as a form, its points spread by `weights` ----------------

const orderOf = (key) => {
  const auto = engine.autoPointsOf(key, content);
  const taken = Object.keys(auto).filter((stat) => stat !== 'vitality').sort((a, b) => auto[b] - auto[a] || content.statIds.indexOf(a) - content.statIds.indexOf(b));
  return [...taken, ...content.statIds.filter((stat) => stat !== 'vitality' && !taken.includes(stat))];
};
function asForm({ character: own, equipped }, formId, classLevel, weights = null) {
  const form = content.evolutionsById[formId];
  const key = engine.gearKey(form.classId, form.id, content);
  const [from, to] = [orderOf(engine.gearKey(own.classId, own.evolution, content)), orderOf(key)];
  const stat = Object.fromEntries(from.map((id, index) => [id, to[index]]));
  const character = { ...own, classId: form.classId, evolution: form.id, classLevel, position: content.classesById[form.classId].position, skills: evolvedSkills(form, classLevel, content), points: {} };
  character.points = engine.autoDistribute(character, content);
  if (weights) {
    const all = Object.values(character.points).reduce((sum, one) => sum + one, 0);
    const parts = Object.values(weights).reduce((sum, one) => sum + one, 0);
    character.points = Object.fromEntries(Object.entries(weights).map(([id, part]) => [id, Math.floor((all * part) / parts)]));
    const first = Object.keys(weights)[0];
    character.points[first] += all - Object.values(character.points).reduce((sum, one) => sum + one, 0);
  }
  return {
    character,
    name: 'x',
    equipped: equipped.map((item) => {
      const made = engine.regearItem(item, key, content) ?? item;
      return { ...made, affixes: (made.affixes ?? []).map((affix) => (stat[affix.stat] ? { ...affix, stat: stat[affix.stat] } : affix)) };
    }),
  };
}

// --- The measures ------------------------------------------------------------

const champion = (floor) => engine.towerFloor(floor, content).encounter.champion === true;
const enter = (one, floor, seed, partners) => engine.towerFight({ character: one.character, equipped: one.equipped, name: 'x', floor, seed, ...(partners.length > 0 && { partners }) }, content).result === 'success';
function climb(one, set, partners) {
  const wins = (floor) => {
    for (let attempt = 0; attempt < (champion(floor) ? 6 : 2); attempt++) if (enter(one, floor, `tower:${set}:${floor}:${attempt}`, partners)) return true;
    return false;
  };
  let floor = Math.max(1, one.character.level - 40 - content.towers.firstFloorLevel + 1);
  while (floor > 1 && (champion(floor) || !wins(floor))) floor = Math.max(1, floor - 7);
  let top = floor;
  while (top < floor + 700 && wins(top)) top += 1;
  return top - 1;
}
// Ordinary floors around `top`, `count` of them.
function around(top, count) {
  const found = [];
  for (let step = 0; found.length < count && step < 200; step++) {
    const floor = top + (step % 2 ? (step + 1) / 2 : -step / 2);
    if (floor >= 1 && !champion(floor)) found.push(floor);
  }
  return found;
}
// The game with the creatures of the newest place `k` steps of a tenth
// stronger (balance.challenge.strength).
const harder = new Map();
function stronger(k) {
  if (!harder.has(k)) {
    const data = loadData();
    const by = 0.3 * 1.1 ** k;
    data.balance.challenge.strength = { ...data.balance.challenge.strength, fromLevel: 30, damage: by, hp: by };
    if (harder.size > 40) harder.clear();
    harder.set(k, engine.buildContent(data));
  }
  return harder.get(k);
}
function explore(one, k, seed, companions) {
  const game = stronger(k);
  const area = areaForLevel(one.character.level, game);
  const place = game.areasById[area.id] ? game : { ...game, areasById: { ...game.areasById, [area.id]: area } };
  const hp = engine.playerCombatant({ character: one.character, equipped: one.equipped, name: 'x' }, game).maxHp;
  const hunt = engine.simulateHunt({ character: one.character, equipped: one.equipped, hp, name: 'x', areaId: area.id, minutes: 240, seed, companions }, place);
  return hunt.result === 'fainted' ? 0 : hunt.hpEnd / hunt.maxHp;
}
function hardest(one, tag, companions) {
  let [low, high] = [0, 36];
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    const stood = [0, 1, 2, 3].filter((at) => explore(one, middle, `${tag}:${at}`, companions) > 0).length;
    if (stood >= 2) low = middle;
    else high = middle;
  }
  return low;
}
function bosses() {
  const found = new Map();
  for (const area of content.areas) if (area.elite && !found.has(area.elite)) found.set(area.elite, { monsterId: area.elite, areaId: area.id });
  return [...found.values()].filter((_, index) => index % 3 === 0);
}
const SCORE = { win: 1, draw: 0.5, loss: 0 };

// One character as one form: today's marks, then each spread by them.
function measure({ fighter, index, form, classLevel, spreads, whole }) {
  const now = asForm(fighter, form, classLevel);
  const stage = stageOf(form);
  const mates = ['warrior', 'archer'].map((classId, at) => {
    const own = formsAt(stage).filter((id) => content.evolutionsById[id].classId === classId);
    return asForm(fighter, own[at === 0 ? own.length - 1 : 0], classLevel);
  });
  const rivals = formsAt(stage).filter((id) => id !== form).map((id) => asForm(fighter, id, classLevel));
  const plan = playerOf('realistic', now.character.classId, Math.max(30, now.character.level), content, 0).plan;
  const companions = companionsOf(plan, now.character.level, index, content);
  const floors = around(climb(now, index, []), whole ? 24 : 14);
  const high = whole ? around(climb(now, index, mates), 16) : [];
  const alone = hardest(now, `lone:${index}`, []);
  const together = whole ? hardest(now, `team:${index}`, companions) : 0;
  const foes = whole ? bosses() : bosses().slice(0, 4);
  const marks = (one) => ({
    solo: mean(floors.map((floor, at) => (enter(one, floor, `window:${index}:${floor}:${at}`, []) ? 1 : 0))),
    ...(whole && { party: mean(high.map((floor, at) => (enter(one, floor, `window:${index}:${floor}:${at}`, mates) ? 1 : 0))) }),
    lone: mean(Array.from({ length: whole ? 12 : 6 }, (_, at) => explore(one, alone, `lone:${index}:${at}`, []))),
    ...(whole && { team: mean(Array.from({ length: 10 }, (_, at) => explore(one, together, `team:${index}:${at}`, companions))) }),
    duels: mean(rivals.flatMap((rival, at) => [
      SCORE[engine.arenaDuel({ attacker: one, defender: rival, seed: `spread:${index}:${at}` }, content, { record: false }).result],
      1 - SCORE[engine.arenaDuel({ attacker: rival, defender: one, seed: `spread:${index}:${at}:d` }, content, { record: false }).result],
    ])),
    boss: mean(foes.map((boss, at) => engine.guildBeastFight({ character: one.character, equipped: one.equipped, name: 'x', beast: { ...boss, level: one.character.level, hp: 1e12, maxHp: 1e12 }, seed: `boss:${index}:${at}` }, content).damage)),
  });
  const today = marks(now);
  return spreads.map((weights) => {
    const own = marks(asForm(fighter, form, classLevel, weights));
    return Object.fromEntries(Object.entries(own).map(([key, value]) => [key, key === 'boss' ? value / today.boss - 1 : value - today[key]]));
  });
}

if (!isMainThread) {
  parentPort.on('message', (job) => {
    if (!job) return process.exit(0);
    try {
      parentPort.postMessage({ key: job.key, out: measure(job) });
    } catch (error) {
      const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
      parentPort.postMessage({ key: job.key, failed: places.slice(0, 5).join(', ') });
    }
  });
}

async function run(jobs) {
  const out = new Map();
  let failed = null;
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.max(1, Math.min(Number(process.env.THREADS ?? availableParallelism()), jobs.length)) }, () => new Promise((done, broken) => {
      const worker = new Worker(fileURLToPath(import.meta.url), { workerData: {} });
      const give = () => worker.postMessage(next < jobs.length ? { ...jobs[next], key: next++ } : null);
      worker.on('message', ({ key, out: result, failed: places }) => {
        if (places !== undefined) failed ??= places;
        else out.set(key, result);
        give();
      });
      worker.on('error', broken);
      worker.on('exit', done);
      give();
    })),
  );
  if (failed !== null) console.log(`  (błąd w: ${failed})`);
  return jobs.map((_, index) => out.get(index));
}

// --- The spreads tried ---------------------------------------------------------

const SHORT = { strength: 'Sił', dexterity: 'Zr', vitality: 'Wit', endurance: 'Wyt', intellect: 'Int', wisdom: 'Mąd', perception: 'Per', will: 'Wol' };
const words = (weights) => Object.entries(weights).filter(([, part]) => part > 0).map(([id, part]) => `${SHORT[id]} ${part}`).join(' ');
// Ten parts over at most four of `own`, `main` first with 2 to 8, Witalność
// at most 7, any other at most 7 (over four stats in steps that end in ten).
function spreadsOver(own, main) {
  const rest = own.filter((id) => id !== main);
  const found = [];
  const give = (at, left, taken) => {
    if (at === rest.length) {
      if (left === 0 && Object.values(taken).filter((part) => part > 0).length <= 4) found.push({ ...taken });
      return;
    }
    for (let part = 0; part <= Math.min(left, 7); part++) give(at + 1, left - part, { ...taken, [rest[at]]: part });
  };
  for (let part = 2; part <= 8; part++) give(0, 10 - part, { [main]: part });
  return found;
}

async function main() {
  const [classId, which] = LINE.split(':');
  const first = content.evolutions.filter((form) => form.classId === classId && !form.from)[Number(which)];
  const line = [];
  for (let form = first; form; form = content.evolutions.find((other) => other.from === form.id)) line.push(form.id);
  const started = performance.now();
  const people = ROSTER === 'real' ? await live() : [];
  const LIFTED = { 4: 350, 5: 450 };
  const LEVELS = { 1: [58, 66, 80], 2: [108, 126, 150], 3: [205, 232, 262], 4: [288, 305, 330], 5: [385, 410, 440] };
  const roster = (stage, count) => {
    if (ROSTER !== 'real') {
      return LEVELS[stage].flatMap((level) => [0, 1, 2].map((set) => ({ level, set }))).sort((a, b) => a.set - b.set).slice(0, count).map(({ level, set }) => {
        const one = playerOf('realistic', classId, level, content, set, first.path);
        return { fighter: { character: one.character, equipped: one.equipped }, classLevel: one.character.classLevel };
      });
    }
    const own = people.filter((one) => (stage > 3 ? one.stage >= 3 : one.stage === stage)).sort((a, b) => a.fighter.character.classLevel - b.fighter.character.classLevel);
    const some = own.length <= count ? own : Array.from({ length: count }, (_, at) => own[Math.floor(((at + 0.5) * own.length) / count)]);
    return some.map(({ fighter }) => ({ fighter, classLevel: Math.max(LIFTED[stage] ?? 0, fighter.character.classLevel) }));
  };
  // The stages of the line that live by the same stats together: a line that
  // changes its weapon has its own spread from there.
  const segments = [];
  for (const [at, form] of line.entries()) {
    if (!STAGES.includes(at + 1)) continue;
    const own = engine.ownStatsOf({ classId, evolution: form, level: 100 }, content);
    const today = engine.autoPointsOf(engine.gearKey(classId, form, content), content);
    const main = Object.entries(today).sort((a, b) => b[1] - a[1])[0][0];
    const key = `${main}:${own.join(',')}`;
    if (segments.at(-1)?.key !== key) segments.push({ key, own, main, today, forms: [] });
    segments.at(-1).forms.push(form);
  }
  // What a spread is worth over the measures: the mean of its gains in the
  // shares, and a quarter of the boss's.
  const KEYS = ['solo', 'party', 'lone', 'team', 'duels'];
  const worth = (gain) => mean(KEYS.filter((key) => gain[key] !== undefined).map((key) => gain[key])) + 0.1 * gain.boss;
  const joined = (gains) => Object.fromEntries(Object.keys(gains[0]).map((key) => [key, mean(gains.map((gain) => gain[key]))]));
  for (const { own, main, today, forms } of segments) {
    const all = spreadsOver(own, main);
    const tried = async (spreads, count, whole) => {
      const jobs = forms.flatMap((form) => roster(stageOf(form), count).map(({ fighter, classLevel }, index) => ({ fighter, index, form, classLevel, spreads, whole })));
      const out = await run(jobs);
      return spreads.map((weights, at) => {
        const byForm = Object.fromEntries(forms.map((form) => [form, jobs.flatMap((job, place) => (job.form === form && out[place] ? [out[place][at]] : []))]).filter(([, gains]) => gains.length >= LEAST).map(([form, gains]) => [form, joined(gains)]));
        return { weights, byForm, gain: joined(Object.values(byForm)) };
      });
    };
    const rough = (await tried(all, FEW, false)).sort((a, b) => worth(b.gain) - worth(a.gain));
    // The best over the line, and the best of each form's own.
    const picked = new Map(rough.slice(0, BEST).map((one) => [words(one.weights), one.weights]));
    for (const form of forms) for (const one of [...rough].filter((other) => other.byForm[form]).sort((a, b) => worth(b.byForm[form]) - worth(a.byForm[form])).slice(0, 2)) picked.set(words(one.weights), one.weights);
    const fine = (await tried([...picked.values()], MANY, true)).sort((a, b) => worth(b.gain) - worth(a.gain));
    const show = (gain) => [['Solo', 'solo'], ['Przymierzy', 'party'], ['samotnie', 'lone'], ['z towarzyszami', 'team'], ['pojedynki', 'duels']].map(([label, key]) => `${label} ${gain[key] >= 0 ? '+' : ''}${(100 * gain[key]).toFixed(1)}`).join(', ') + `, boss ${gain.boss >= 0 ? '+' : ''}${(100 * gain.boss).toFixed(0)}%`;
    console.log(`=== ${ROSTER} ${LINE}: ${forms.map((form) => content.evolutionsById[form].name).join(', ')}; dziś ${words(today)}; sprawdzonych podziałów ${all.length}`);
    console.log('  zysk wobec dzisiejszego podziału w punktach procentowych, średnio po formach; w nawiasie razem dla każdej formy');
    for (const one of fine) console.log(`  ${words(one.weights).padEnd(28)} razem ${(100 * worth(one.gain)).toFixed(1).padStart(5)} | ${show(one.gain)} | (${forms.map((form) => (one.byForm[form] ? (100 * worth(one.byForm[form])).toFixed(1) : '-')).join(' ')})`);
    for (const form of forms) {
      const best = fine.filter((one) => one.byForm[form]).sort((a, b) => worth(b.byForm[form]) - worth(a.byForm[form]))[0];
      if (best) console.log(`    ${content.evolutionsById[form].name}: najlepiej ${words(best.weights)}: ${show(best.byForm[form])}`);
    }
  }
  console.log(`  (${Math.round((performance.now() - started) / 1000)} s)`);
}

// The live game's characters with an evolution, seen in the last two weeks,
// as an Arena of the server would make them.
async function live() {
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
  const select = async (text, params) => (await ask(`/d1/database/${base}/query`, { method: 'POST', body: JSON.stringify({ sql: text, params }) }))?.result?.[0]?.results ?? [];
  const parse = (text, fallback) => {
    try {
      return JSON.parse(String(text ?? '')) ?? fallback;
    } catch {
      return fallback;
    }
  };
  const rows = await select(
    `SELECT id, class_id, level, xp, class_level, class_xp, bonus_points, skills, evolution, professions, core
     FROM characters WHERE role = 'player' AND evolution IS NOT NULL AND seen_at > ?`,
    [Date.now() - 14 * DAY],
  );
  const byId = new Map();
  for (const row of rows) {
    if (!content.evolutionsById[row.evolution]) continue;
    const stored = parse(row.core, {});
    const absorbed = (Array.isArray(stored.absorbed) ? stored.absorbed : []).filter((artifact) => engine.knownArtifact(artifact, content));
    byId.set(row.id, {
      stage: stageOf(row.evolution),
      fighter: {
        character: {
          classId: row.class_id,
          level: row.level,
          xp: row.xp,
          classLevel: row.class_level,
          classXp: row.class_xp,
          points: {},
          bonusPoints: row.bonus_points ?? 0,
          skills: parse(row.skills, {}),
          evolution: row.evolution,
          professions: parse(row.professions, {}),
          ...(absorbed.length > 0 && { core: { absorbed, gem: typeof stored.gem === 'string' ? stored.gem : null } }),
        },
        equipped: [],
      },
    });
  }
  const ids = [...byId.keys()];
  for (let start = 0; start < ids.length; start += 50) {
    const batch = ids.slice(start, start + 50);
    const worn = await select(`SELECT character_id AS c, slot, data FROM items WHERE slot IS NOT NULL AND character_id IN (${batch.map(() => '?').join(', ')})`, batch);
    for (const item of worn) {
      const data = parse(item.data, null);
      if (data) byId.get(item.c)?.fighter.equipped.push({ id: `${start}`, equippedSlot: item.slot, ...data });
    }
  }
  return [...byId.values()];
}

if (isMainThread) await main();
