// The forms after the balance of 0.8.64 (23.12.2026, 11:30 UTC), from a
// player's words sent on by the author that day: „prorok i pogromca demonów
// ewidentnie trochę odstają od reszty. Wystarczy spojrzeć w rankingi np.
// wieży”, one of them taking 40% of the guild's boss and the others 9%. The
// rankings keep climbs of long ago, so this measures instead:
//   PART=real    the live game's own: the highest floors by when they were
//                won, the attacks on the Brama's bosses, the Bestia and the
//                Postrach against the level and the gear of who hits, the
//                Arena's duels; before the balance and after it apart;
//   PART=replay STAGE=3   the characters of a stage, each as every form of
//                it in its own gear (the statistics of the affixes by their
//                part in the build), by the rules of 0.8.62 (the copy of the
//                game in OLD) and by today's: how high it climbs the Wieża
//                Solo and the Wieża Przymierzy, what one attack takes off a
//                boss of the Brama, and how much of it comes from what works
//                only with nobody at one's side;
//   PART=across  the characters of the third stage and up as every third,
//                fourth and fifth form, at class levels of those stages: does
//                a form of a later stage climb lower than a Prorok;
//   PART=duels STAGE=3    the same characters as every form of the stage,
//                fighting themselves by the Arena's rules, as they are and
//                with the rival's Głębokie rany or its pierces at their most.
//   PART=kinds STAGE=3    what the traits against a kind of creatures give on
//                the bosses of the Brama (most of them spirits), with all of
//                it, half and none, and in the Wieże with the same;
//   PART=guilds  the members of the live guilds, three attacks each on a boss
//                of the Brama, by the old rules and bars and by today's: the
//                greatest share of the bar and the middle one.
// The fourth and fifth stage, which hardly anyone has reached, take the
// characters of the third with their class level raised to 350 and 450.
// Only reads. The repository and its logs are public: only forms, counts and
// shares or middles of groups of at least 3 characters; what is of fewer goes
// out sealed (tools/seal.mjs). An error says only where it was.
// FAKE=1: model players in place of the live ones, to try the code.
// Run by .github/workflows/forms-after.yml.

import { availableParallelism } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

import { givenPoints } from './given-points.mjs';
import { sealed } from './seal.mjs';

const RELEASE = Date.parse('2026-12-23T11:30:00Z');
const PART = process.env.PART ?? 'real';
const STAGE = Number(process.env.STAGE ?? 3);
const FAKE = process.env.FAKE === '1';
const SAMPLE = Number(process.env.SAMPLE ?? 12);
const LEAST = 3;
const DAY = 24 * 3600000;
const HERE = fileURLToPath(new URL('..', import.meta.url));

function stop(error) {
  const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
  console.log(`stopped: ${error?.name ?? 'error'} at ${places.slice(0, 5).join(', ') || 'an unknown place'}`);
  process.exit(1);
}
process.on('uncaughtException', stop);
process.on('unhandledRejection', stop);

// --- A game: its engine and its data -------------------------------------

async function gameAt(root) {
  const from = (file) => import(pathToFileURL(path.join(root, file)).href);
  const engine = await from('src/engine/index.js');
  const { loadData } = await from('tools/validate-data.mjs');
  const { evolvedSkills } = await from('tools/evolution-sim.mjs');
  return { engine, content: engine.buildContent(loadData()), evolvedSkills };
}
const stageIn = (content, formId) => {
  let stage = 0;
  for (let form = formId ? content.evolutionsById[formId] : null; form; form = form.from ? content.evolutionsById[form.from] : null) stage += 1;
  return stage;
};

// The statistics by their part in a build, and a character as a form of any
// class with all it has (as tools/equal-gear.mjs makes them).
const orderOf = (key, { engine, content }) => {
  const auto = engine.autoPointsOf(key, content);
  const taken = Object.keys(auto).filter((stat) => stat !== 'vitality').sort((a, b) => auto[b] - auto[a] || content.statIds.indexOf(a) - content.statIds.indexOf(b));
  return [...taken, ...content.statIds.filter((stat) => stat !== 'vitality' && !taken.includes(stat))];
};
function asForm({ character: own, equipped }, formId, classLevel, game) {
  const { engine, content, evolvedSkills } = game;
  const form = content.evolutionsById[formId];
  const key = engine.gearKey(form.classId, form.id, content);
  const [from, to] = [orderOf(engine.gearKey(own.classId, own.evolution, content), game), orderOf(key, game)];
  const stat = Object.fromEntries(from.map((id, index) => [id, to[index]]));
  const character = { ...own, classId: form.classId, evolution: form.id, classLevel, position: content.classesById[form.classId].position, skills: evolvedSkills(form, classLevel, content), points: {} };
  character.points = engine.autoDistribute(character, content);
  return {
    character,
    name: 'x',
    equipped: equipped.map((item) => {
      const made = engine.regearItem(item, key, content) ?? item;
      return { ...made, affixes: (made.affixes ?? []).map((affix) => (stat[affix.stat] ? { ...affix, stat: stat[affix.stat] } : affix)) };
    }),
  };
}
// The game without what a trait does only with nobody at one's side.
function withoutAlone(game) {
  const content = { ...game.content, evolutionsById: { ...game.content.evolutionsById } };
  for (const form of game.content.evolutions) {
    const params = form.trait?.params;
    if (!params || !(params.alone || params.aloneSmite || params.aloneSteal)) continue;
    const { alone, aloneSmite, aloneSteal, ...rest } = params;
    content.evolutionsById[form.id] = { ...form, trait: { ...form.trait, params: rest } };
  }
  content.evolutions = game.content.evolutions.map((form) => content.evolutionsById[form.id]);
  return { ...game, content };
}

// The game with `part` of what the traits, Sąd, Sąd ostateczny and the
// skills grown from it give against a kind of creatures, over what they give
// against any other.
const cut = (value, part) => (Array.isArray(value) ? value.map((one) => one * part) : value * part);
function withKinds(game, part) {
  const content = { ...game.content, evolutionsById: { ...game.content.evolutionsById }, skillsById: { ...game.content.skillsById } };
  for (const form of game.content.evolutions) {
    const params = form.trait?.params ?? {};
    if (params.spirits !== undefined) content.evolutionsById[form.id] = { ...form, trait: { ...form.trait, params: { ...params, spirits: params.damage + part * (params.spirits - params.damage), burn: (params.burn ?? 0) * part } } };
    else if (params.families) content.evolutionsById[form.id] = { ...form, trait: { ...form.trait, params: { ...params, damage: params.damage * part } } };
  }
  for (const skill of game.content.skills) {
    const params = skill.params ?? {};
    if (params.familyBonus === undefined && !params.markFamily) continue;
    content.skillsById[skill.id] = { ...skill, params: { ...params, ...(params.familyBonus !== undefined && { familyBonus: cut(params.familyBonus, part) }), ...(params.markFamily && { mark: cut(params.mark, part) }) } };
  }
  return { ...game, content };
}
const KINDS = { dziś: 1, pół: 0.5, bez: 0 };
const giftOf = (form) => form.trait?.params?.spirits !== undefined || form.trait?.params?.families !== undefined;

// The highest floor won, climbing from about 40 levels below the character's
// level (tools/form-climbs.mjs), the same first floor for every form.
function climb(one, set, { engine, content }, partners = []) {
  const champion = (floor) => engine.towerFloor(floor, content).encounter.champion === true;
  const wins = (floor) => {
    for (let attempt = 0; attempt < (champion(floor) ? 15 : 3); attempt++) {
      if (engine.towerFight({ character: one.character, equipped: one.equipped, name: 'x', floor, seed: `tower:${set}:${floor}:${attempt}`, ...(partners.length > 0 && { partners }) }, content).result === 'success') return true;
    }
    return false;
  };
  let floor = Math.max(1, one.character.level - 40 - content.towers.firstFloorLevel + 1);
  while (floor > 1 && (champion(floor) || !wins(floor))) floor = Math.max(1, floor - 7);
  let top = floor;
  while (top < floor + 700 && wins(top)) top += 1;
  return top - 1;
}
// The Brama's bosses (every elite and champion of the game).
function bossesOf(content) {
  const found = new Map();
  for (const area of content.areas) for (const id of [area.elite, area.champion]) if (id && !found.has(id)) found.set(id, { monsterId: id, areaId: area.id });
  return [...found.values()];
}
const attackOn = (one, boss, seed, { engine, content }) =>
  engine.guildBeastFight({ character: one.character, equipped: one.equipped, name: 'x', beast: { ...boss, level: one.character.level, hp: 1e12, maxHp: 1e12 }, seed }, content).damage;

// --- The work of a thread --------------------------------------------------

const SCORE = { win: 1, draw: 0.5, loss: 0 };
function duel(one, two, seed, change, { engine, content }) {
  if (!change) return SCORE[engine.arenaDuel({ attacker: one, defender: two, seed }, content, { record: false }).result];
  // The same fight with `change` made to the second one's unit (arenaDuel).
  const tempo = engine.duelTempo(one.character.level, two.character.level, content);
  const units = [engine.duelist(one, 'a0', 'ally', tempo, content), engine.duelist(two, 'e0', 'enemy', tempo, content)];
  Object.assign(units[1], change);
  const rules = engine.arenaRules(content).duel;
  const fight = engine.simulateFight({ allies: [units[0]], enemies: [units[1]], rng: engine.createRng(`arena:${seed}`), content, record: false, maxActions: rules.maxMoves, duel: engine.duelRules(content) });
  if (fight.won !== null) return fight.won ? 1 : 0;
  const gap = engine.judgeShare(fight, [units[0]]) - engine.judgeShare(fight, [units[1]]);
  return Math.abs(gap) <= rules.drawMargin ? 0.5 : gap > 0 ? 1 : 0;
}
const CHANGES = { plain: null, rany: { wound: 0.35 }, przebicie: { coreArmorPierce: 0.25, coreMagicPierce: 0.25 } };

if (!isMainThread) {
  const games = { now: await gameAt(HERE), old: workerData.old ? await gameAt(workerData.old) : null };
  const lone = { now: withoutAlone(games.now), old: games.old && withoutAlone(games.old) };
  const kinds = Object.fromEntries(Object.entries(KINDS).map(([name, part]) => [name, withKinds(games.now, part)]));
  const work = {
    climb({ fighter, index, form, classLevel, rules, party, bare, gift }) {
      const game = gift ? kinds[gift] : (bare ? lone : games)[rules];
      const one = asForm(fighter, form, classLevel, game);
      const stage = stageIn(game.content, form);
      // Two partners of the stage, the same for every form: the character
      // itself as the shield of the Wojownik and as the Łucznik's first path.
      const partners = party
        ? ['warrior', 'archer'].map((classId, at) => {
            const mates = game.content.evolutions.filter((other) => other.classId === classId && stageIn(game.content, other.id) === stage);
            return asForm(fighter, mates[at === 0 ? mates.length - 1 : 0].id, classLevel, game);
          })
        : [];
      return climb(one, index, game, partners);
    },
    strike({ fighter, index, form, classLevel, rules }) {
      const game = games[rules];
      const one = asForm(fighter, form, classLevel, game);
      const bare = asForm(fighter, form, classLevel, lone[rules]);
      const bosses = bossesOf(game.content);
      const all = bosses.map((boss, at) => attackOn(one, boss, `gate:${index}:${at}`, game));
      const same = bosses.every((boss, at) => attackOn(bare, boss, `gate:${index}:${at}`, lone[rules]) === all[at]);
      return { mean: all.reduce((sum, one) => sum + one, 0) / all.length, all, same, holy: bosses.map((boss) => game.content.monstersById[boss.monsterId].family === 'spirit') };
    },
    kinds({ fighter, index, form, classLevel }) {
      const bosses = bossesOf(games.now.content);
      const family = (boss) => games.now.content.monstersById[boss.monsterId].family;
      return Object.fromEntries(Object.entries(kinds).map(([name, game]) => {
        const one = asForm(fighter, form, classLevel, game);
        const all = bosses.map((boss, at) => [family(boss) === 'spirit' ? 'duchy' : ['beast', 'bird', 'snake'].includes(family(boss)) ? 'zwierzęta' : 'inne', attackOn(one, boss, `gate:${index}:${at}`, game)]);
        const of = (kind) => { const some = all.filter(([own]) => !kind || own === kind).map(([, damage]) => damage); return some.reduce((sum, damage) => sum + damage, 0) / some.length; };
        return [name, { wszystkie: of(null), duchy: of('duchy'), zwierzęta: of('zwierzęta'), inne: of('inne') }];
      }));
    },
    // A member's one attack on some spirits and some other bosses, against
    // the usual of its level.
    member({ fighter, index, rules }) {
      const game = games[rules];
      const one = asForm(fighter, fighter.character.evolution, fighter.character.classLevel, game);
      const usual = game.engine.gateTypical(one.character.level, game.content);
      const some = bossesOf(game.content);
      const of = (spirit) => {
        const picked = some.filter((boss) => (game.content.monstersById[boss.monsterId].family === 'spirit') === spirit).slice(0, 4);
        return picked.reduce((sum, boss, at) => sum + attackOn(one, boss, `member:${index}:${at}`, game), 0) / picked.length / usual;
      };
      return { duchy: of(true), inne: of(false) };
    },
    duels({ fighter, index, form, others, classLevel }) {
      const game = games.now;
      const one = asForm(fighter, form, classLevel, game);
      return others.map((other) => {
        const two = asForm(fighter, other, classLevel, game);
        return Object.fromEntries(Object.entries(CHANGES).map(([name, change]) => [name, (duel(one, two, `duel:${index}:${form}:${other}:0`, change, game) + duel(one, two, `duel:${index}:${form}:${other}:1`, change, game)) / 2]));
      });
    },
  };
  parentPort.on('message', (job) => {
    if (!job) return process.exit(0);
    try {
      parentPort.postMessage({ key: job.key, out: work[job.kind](job) });
    } catch (error) {
      const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
      parentPort.postMessage({ key: job.key, failed: places.slice(0, 5).join(', ') });
    }
  });
} else await main();

async function run(jobs) {
  const out = new Map();
  let failed = null;
  const threads = Math.max(1, Math.min(Number(process.env.THREADS ?? availableParallelism()), jobs.length));
  let next = 0;
  await Promise.all(
    Array.from({ length: threads }, () => new Promise((done, broken) => {
      const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { old: process.env.OLD ? path.resolve(process.env.OLD) : null } });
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

// --- Numbers ---------------------------------------------------------------

function quantile(values, share) {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (sorted.length - 1) * share;
  const low = Math.floor(at);
  return sorted[low] + (sorted[Math.min(low + 1, sorted.length - 1)] - sorted[low]) * (at - low);
}
function group(list, keyOf) {
  const out = new Map();
  for (const one of list) out.set(keyOf(one), [...(out.get(keyOf(one)) ?? []), one]);
  return out;
}

async function main() {
  const now = await gameAt(HERE);
  const { engine, content } = now;
  const middle = (values) => quantile(values, 0.5);
  const mean = (values) => values.reduce((sum, one) => sum + one, 0) / values.length;
  const few = (count) => (count > 0 && count < LEAST ? '<3' : String(count));
  const name = (formId) => content.evolutionsById[formId]?.name ?? '-';
  const parse = (text, fallback) => {
    try {
      return JSON.parse(String(text ?? '')) ?? fallback;
    } catch {
      return fallback;
    }
  };

  // --- The live database, read with care ---
  const token = String(process.env.CLOUDFLARE_API_TOKEN ?? '').trim();
  const account = String(process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
  const ask = async (address, init = {}) => {
    for (let attempt = 1; ; attempt++) {
      const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}${address}`, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
      const answer = await response.json().catch(() => null);
      await new Promise((done) => setTimeout(done, response.status === 429 && attempt < 8 ? 15000 : 400));
      if (response.status === 200) return answer;
      if (response.status !== 429 || attempt >= 8) return null;
    }
  };
  let base = null;
  const select = async (place, text, params = []) => {
    const answer = await ask(`/d1/database/${base}/query`, { method: 'POST', body: JSON.stringify({ sql: text, params }) });
    if (!answer) console.log(`  (bez odpowiedzi: ${place})`);
    return answer?.result?.[0]?.results ?? [];
  };
  let people = [];
  if (FAKE) {
    const { playerOf } = await import('./difficulty-sim.mjs');
    const levels = [[60, 80], [110, 150], [210, 260], [300, 330], [390, 420]];
    let id = 0;
    for (const [stage, list] of levels.entries())
      for (const cls of content.classes)
        for (const form of content.evolutions.filter((one) => one.classId === cls.id && !one.from))
          for (const [set, level] of list.entries()) {
            const one = playerOf('realistic', cls.id, level, content, set, form.path);
            people.push({ id: ++id, stage: stage + 1, towers: { best: { solo: level, party: level }, reached: { solo: RELEASE + (id % 3 ? -DAY : DAY) } }, character: one.character, equipped: one.equipped });
          }
    people = people.filter((one) => one.character.evolution);
    for (const one of people) one.stage = stageIn(content, one.character.evolution);
  } else {
    if (!token || !account) throw new Error('no access');
    const found = await ask('/d1/database?name=wzrost');
    base = (found?.result ?? []).find((one) => one.name === 'wzrost')?.uuid;
    if (!base) throw new Error('no database');
    const rows = await select(
      'postacie',
      `SELECT id, class_id, level, xp, class_level, class_xp, points, bonus_points, position, skills, evolution, professions, core, towers, seen_at
       FROM characters WHERE role = 'player' AND evolution IS NOT NULL AND seen_at > ?`,
      [Date.now() - 14 * DAY],
    );
    const byId = new Map();
    for (const row of rows) {
      if (!content.evolutionsById[row.evolution]) continue;
      const stored = parse(row.core, {});
      const absorbed = (Array.isArray(stored.absorbed) ? stored.absorbed : []).filter((artifact) => engine.knownArtifact(artifact, content));
      byId.set(row.id, {
        id: row.id,
        stage: stageIn(content, row.evolution),
        towers: parse(row.towers, {}),
        seen: row.seen_at,
        character: {
          classId: row.class_id,
          level: row.level,
          xp: row.xp,
          classLevel: row.class_level,
          classXp: row.class_xp,
          points: givenPoints(parse(row.points, {})),
          bonusPoints: row.bonus_points ?? 0,
          position: row.position,
          skills: parse(row.skills, {}),
          evolution: row.evolution,
          professions: parse(row.professions, {}),
          ...(absorbed.length > 0 && { core: { absorbed, gem: typeof stored.gem === 'string' ? stored.gem : null } }),
        },
        equipped: [],
      });
    }
    const ids = [...byId.keys()];
    for (let start = 0; start < ids.length; start += 50) {
      const batch = ids.slice(start, start + 50);
      const worn = await select('rzeczy', `SELECT character_id AS c, slot, data FROM items WHERE slot IS NOT NULL AND character_id IN (${batch.map(() => '?').join(', ')})`, batch);
      for (const item of worn) {
        const data = parse(item.data, null);
        if (data) byId.get(item.c)?.equipped.push({ id: `${start}`, equippedSlot: item.slot, ...data });
      }
    }
    people = [...byId.values()];
  }
  console.log(`=== ${PART}${PART === 'real' || PART === 'across' ? '' : ` ${STAGE}`}: ${people.length} postaci z ewolucją z ostatnich 14 dni, stan na ${new Date().toISOString().slice(0, 16)}Z ===`);
  const formsAt = (stage) => content.evolutions.filter((form) => stageIn(content, form.id) === stage).map((form) => form.id);
  // The characters of a stage at the class level they play at.
  const LIFTED = { 4: 350, 5: 450 };
  const roster = (stage) => {
    const own = people.filter((one) => (stage > 3 ? one.stage >= 3 : one.stage === stage)).sort((a, b) => a.character.classLevel - b.character.classLevel);
    return spread(own, SAMPLE).map((one) => ({ fighter: { character: one.character, equipped: one.equipped }, classLevel: Math.max(LIFTED[stage] ?? 0, one.character.classLevel) }));
  };
  const spread = (list, count) => (list.length <= count ? list : Array.from({ length: count }, (_, at) => list[Math.floor(((at + 0.5) * list.length) / count)]));
  const started = performance.now();
  const took = () => console.log(`  (${Math.round((performance.now() - started) / 1000)} s)`);

  if (PART === 'real') await real();
  else if (PART === 'replay') await replay();
  else if (PART === 'across') await across();
  else if (PART === 'duels') await duels();
  else if (PART === 'kinds') await kindsPart();
  else if (PART === 'guilds') await guilds();
  took();

  // --- What the players did -----------------------------------------------

  async function real() {
    const byId = new Map(people.map((one) => [one.id, one]));
    // A character's strength apart from its form: its Moc as its class
    // without an evolution, with one skill at its top.
    for (const one of people) {
      const { character, equipped } = one;
      const own = content.skills.filter((skill) => skill.classId === character.classId && !skill.evolution);
      const bare = { ...character, evolution: null, points: {}, skills: { [own[0].id]: content.balance.skills.maxLevel, [own[1].id]: content.balance.skills.maxLevel } };
      bare.points = engine.autoDistribute(bare, content);
      const key = engine.gearKey(character.classId, null, content);
      one.moc = engine.gearPower(bare, equipped.map((item) => engine.regearItem(item, key, content) ?? item), content);
    }
    // What the level and the strength alone foretell: log y = a + b log(Moc)
    // + c log(level) over all the characters.
    const fitted = (points) => {
      if (points.length < 10) return () => NaN;
      const rows = points.map(({ one }) => [1, Math.log(one.moc), Math.log(one.character.level)]);
      const y = points.map(({ value }) => value);
      const A = [0, 1, 2].map((i) => [0, 1, 2].map((j) => rows.reduce((sum, row) => sum + row[i] * row[j], i === j ? 1e-6 : 0)));
      const B = [0, 1, 2].map((i) => rows.reduce((sum, row, at) => sum + row[i] * y[at], 0));
      for (let i = 0; i < 3; i++)
        for (let k = i + 1; k < 3; k++) {
          const part = A[k][i] / A[i][i];
          for (let j = i; j < 3; j++) A[k][j] -= part * A[i][j];
          B[k] -= part * B[i];
        }
      const x = [0, 0, 0];
      for (let i = 2; i >= 0; i--) x[i] = (B[i] - [0, 1, 2].filter((j) => j > i).reduce((sum, j) => sum + A[i][j] * x[j], 0)) / A[i][i];
      return (one) => x[0] + x[1] * Math.log(one.moc) + x[2] * Math.log(one.character.level);
    };

    const count = group(people, (one) => one.character.evolution);
    console.log('\n--- Ile postaci jest w każdej formie');
    for (let stage = 1; stage <= 5; stage++) console.log(`  ${stage}. forma: ${formsAt(stage).map((form) => `${name(form)} ${few(count.get(form)?.length ?? 0)}`).join(', ')}`);

    const first = content.towers.firstFloorLevel;
    for (const [tower, label] of [['solo', 'Wieża Solo'], ['party', 'Wieża Przymierzy']]) {
      const climbers = people.filter((one) => (one.towers.best?.[tower] ?? 0) > 0);
      const after = (one) => (one.towers.reached?.[tower] ?? 0) >= RELEASE;
      const above = (one) => one.towers.best[tower] - (one.character.classLevel - first + 1);
      const expected = fitted(climbers.map((one) => ({ one, value: above(one) })));
      console.log(`\n--- ${label}: ${climbers.length} postaci; najwyższe piętro zdobyte po zmianie: ${few(climbers.filter(after).length)}, bez zapisanej chwili: ${few(climbers.filter((one) => !one.towers.reached?.[tower]).length)}`);
      console.log('  forma: ile postaci, środkowy poziom klasy, środkowe piętro, piętro ponad piętrem swojego poziomu klasy, o ile pięter wyżej, niż wskazują poziom i siła bez ewolucji | ile z nich zdobyło je po zmianie i ile ponad');
      const secret = [];
      for (let stage = 1; stage <= 5; stage++) {
        for (const form of formsAt(stage)) {
          const list = climbers.filter((one) => one.character.evolution === form);
          if (list.length === 0) continue;
          const late = list.filter(after);
          const words = (some) => `${some.length}, klasa ${middle(some.map((one) => one.character.classLevel)).toFixed(0)}, piętro ${middle(some.map((one) => one.towers.best[tower])).toFixed(0)}, ponad ${middle(some.map(above)).toFixed(0)}, wobec siły ${middle(some.map((one) => above(one) - expected(one))).toFixed(0)}`;
          if (list.length >= LEAST) console.log(`  ${stage} ${name(form).padEnd(20)} ${words(list)} | po zmianie ${late.length >= LEAST ? words(late) : few(late.length)}`);
          else secret.push(`${stage} ${name(form)}: ${words(list)}; po ${late.length}`);
        }
      }
      for (const line of sealed(`wieża ${tower}`, secret.join('\n'))) console.log(line);
      // The player's words: a form of a later stage under the Prorok's.
      for (const form of ['prophet', 'demon-slayer']) {
        const own = climbers.filter((one) => one.character.evolution === form);
        if (own.length < LEAST) continue;
        const floor = middle(own.map((one) => one.towers.best[tower]));
        const higher = climbers.filter((one) => one.stage >= 4);
        const under = higher.filter((one) => one.towers.best[tower] < floor);
        if (higher.length >= LEAST) console.log(`  czwartych i piątych form niżej niż środkowe piętro formy ${name(form)}: ${few(under.length)} z ${higher.length}, z tego z piętrem sprzed zmiany ${few(under.filter((one) => !after(one)).length)}`);
      }
    }
    if (FAKE) return;

    // Every entry kept in the reports: the wins by form, before and after.
    const entries = await select(
      'wejścia do Wież',
      `SELECT character_id AS c, created_at AS at, json_extract(summary, '$.tower.floor') AS floor, json_extract(summary, '$.tower.name') AS tower, json_extract(summary, '$.result') AS result
       FROM reports WHERE kind = 'tower' AND created_at >= ?`,
      [RELEASE - 3 * DAY],
    );
    console.log(`\n--- Wejścia do Wież w raportach: 3 dni przed zmianą ${entries.filter((one) => one.at < RELEASE).length}, po zmianie ${entries.filter((one) => one.at >= RELEASE).length} (postaci ${few(new Set(entries.filter((one) => one.at >= RELEASE).map((one) => one.c)).size)})`);
    for (const [label, some] of [['przed', entries.filter((one) => one.at < RELEASE)], ['po', entries.filter((one) => one.at >= RELEASE)]]) {
      const lines = [];
      for (let stage = 2; stage <= 5; stage++)
        for (const form of formsAt(stage)) {
          const list = some.filter((one) => byId.get(one.c)?.character.evolution === form);
          if (new Set(list.map((one) => one.c)).size >= LEAST) lines.push(`${name(form)} ${list.length} (${Math.round((100 * list.filter((one) => one.result === 'success').length) / list.length)}%)`);
        }
      console.log(`  ${label}: ${lines.join(', ') || 'żadna forma nie ma 3 postaci'}`);
    }

    // The attacks on the bosses everybody fights for a bar.
    const day = content.guilds.classDay?.power ?? 1;
    const rally = content.guilds.rally?.power ?? 1;
    const rallies = await select('zbiórki', 'SELECT guild_id AS guild, starts_at AS starts, ends_at AS ends FROM guild_rallies WHERE ends_at >= ?', [RELEASE - 10 * DAY]);
    const gate = await select(
      'Brama',
      `SELECT h.character_id AS c, h.damage, h.created_at AS at, g.id AS boss, g.level, g.max_hp AS max, g.hp, g.strengths, g.monster_id AS monster, e.guild_id AS guild
       FROM guild_expedition_hits h JOIN guild_expedition_guardians g ON g.id = h.guardian_id JOIN guild_expeditions e ON e.id = g.expedition_id WHERE g.stage > ? ORDER BY h.id`,
      [engine.GATE_STAGE],
    );
    const beast = await select('Bestia', 'SELECT h.character_id AS c, h.damage, h.created_at AS at, b.id AS boss, b.level, b.max_hp AS max, b.hp, b.monster_id AS monster, b.guild_id AS guild FROM guild_beast_hits h JOIN guild_beasts b ON b.id = h.beast_id WHERE h.created_at >= ? ORDER BY h.id', [RELEASE - 10 * DAY]);
    const usual = { gate: (hit) => engine.gateTypical(hit.level, content), beast: (hit) => engine.beastAttackDamage(hit.level, content) };
    const holy = (id) => content.monstersById[id]?.family === 'spirit';
    for (const [label, hits, kind] of [['Bossowie Bramy (od 22.12)', gate, 'gate'], ['Bestia Gildii (od 13.12)', beast, 'beast']]) {
      const last = new Map(hits.map((hit) => [hit.boss, hit]));
      const clean = [];
      for (const hit of hits) {
        const one = byId.get(hit.c);
        if (!one || !(hit.damage > 0) || (hit.hp <= 0 && last.get(hit.boss) === hit)) continue;
        const dayOn = engine.classOfDay(one.character.classId, hit.at, content);
        const rallyOn = rallies.some((other) => other.guild === hit.guild && other.starts <= hit.at && hit.at < other.ends);
        const measured = new Map(parse(hit.strengths, [])).get(hit.c) ?? null;
        clean.push({ one, at: hit.at, boss: hit.boss, guild: hit.guild, form: one.character.evolution, dayOn, rallyOn, raw: hit.damage / usual[kind](hit), value: Math.log(hit.damage / usual[kind](hit) / ((dayOn ? day : 1) * (rallyOn ? rally : 1)) ** 1.1), measured, holy: holy(hit.monster), share: hit.damage / hit.max });
      }
      const expected = fitted(clean);
      console.log(`\n--- ${label}: ataków ${clean.length}, po zmianie ${clean.filter((hit) => hit.at >= RELEASE).length}; bez ostatnich ciosów; podzielone przez klasę dnia i zbiórkę`);
      console.log('  forma: postaci, ataków, ile zwykłych ataków swojego poziomu bije jeden, i ile razy tyle, co wskazują poziom i siła bez ewolucji');
      const secret = [];
      for (const [when, some] of [['przed zmianą', clean.filter((hit) => hit.at < RELEASE)], ['po zmianie', clean.filter((hit) => hit.at >= RELEASE)]]) {
        const lines = [];
        for (let stage = 1; stage <= 5; stage++)
          for (const form of formsAt(stage)) {
            const list = some.filter((hit) => hit.form === form);
            if (list.length === 0) continue;
            const each = [...group(list, (hit) => hit.one.id).values()].map((own) => ({ usual: Math.exp(mean(own.map((hit) => hit.value))), over: Math.exp(mean(own.map((hit) => hit.value - expected(hit.one)))) }));
            const line = `${stage} ${name(form)}: ${each.length}, ${list.length}, ×${middle(each.map((own) => own.usual)).toFixed(2)}, ×${middle(each.map((own) => own.over)).toFixed(2)}`;
            if (each.length >= LEAST) lines.push(line);
            else secret.push(`${when} ${line}`);
          }
        console.log(`  ${when}:\n${lines.map((line) => `    ${line}`).join('\n') || '    żadna forma nie ma 3 postaci'}`);
      }
      // The Inkwizytor's line hits spirits and demons harder yet.
      for (const [what, some] of [['duchy i demony', clean.filter((hit) => hit.holy)], ['inne stwory', clean.filter((hit) => !hit.holy)]]) {
        const lines = formsAt(3).concat(formsAt(4)).flatMap((form) => {
          const each = [...group(some.filter((hit) => hit.form === form), (hit) => hit.one.id).values()].map((own) => Math.exp(mean(own.map((hit) => hit.value - expected(hit.one)))));
          return each.length >= LEAST ? [`${name(form)} (${each.length}) ×${middle(each).toFixed(2)}`] : [];
        });
        console.log(`  ${what} (${some.length} ataków), wobec poziomu i siły: ${lines.join(', ') || 'żadna forma nie ma 3 postaci'}`);
      }
      for (const line of sealed(kind === 'gate' ? 'brama' : 'bestia', secret.join('\n'))) console.log(line);
      if (kind !== 'gate') continue;
      // Where one member's great share of a boss comes from.
      const byBoss = [...group(hits, (hit) => hit.boss).values()].map((list) => {
        const each = [...group(list, (hit) => hit.c).entries()].map(([id, own]) => ({ id, own, share: own.reduce((sum, hit) => sum + hit.damage, 0) / list[0].max }));
        const measured = parse(list[0].strengths, []);
        return { guild: list[0].guild, size: measured.length, total: measured.reduce((sum, [, one]) => sum + one, 0), measured: new Map(measured), each };
      });
      for (const [size, least, most] of [['1–4 policzonych', 1, 4], ['5–9', 5, 9], ['10 i więcej', 10, 99]]) {
        const some = byBoss.filter((boss) => boss.size >= least && boss.size <= most);
        if (new Set(some.map((boss) => boss.guild)).size < LEAST) continue;
        const tops = some.map((boss) => Math.max(...boss.each.map((one) => one.share)));
        console.log(`  gildie z ${size}: bossów ${some.length}; największa część paska jednego członka: ${[0.25, 0.5, 0.75].map((part) => `${Math.round(100 * quantile(tops, part))}%`).join(' / ')}; bossów z kimś od 40%: ${few(tops.filter((one) => one >= 0.4).length)}`);
      }
      const great = byBoss.flatMap((boss) => boss.each.filter((one) => one.share >= 0.3).map((one) => ({ ...one, boss })));
      const ratio = (list, value) => (list.length >= LEAST ? middle(list.map(value)).toFixed(2) : 'mniej niż 3');
      console.log(`  członków z co najmniej 30% paska: ${few(new Set(great.map((one) => one.id)).size)} (razy ${great.length}); środkowo: część zmierzonej siły gildii ${ratio(great, (one) => (one.boss.measured.get(one.id) ?? 0) / one.boss.total)}, zmierzona siła ${ratio(great, (one) => one.boss.measured.get(one.id) ?? 0)}, ataków ${ratio(great, (one) => one.own.length)}, z klasą dnia ${ratio(great, (one) => mean(one.own.map((hit) => (engine.classOfDay(byId.get(one.id)?.character.classId, hit.at, content) ? 1 : 0))))}, policzonych w gildii ${ratio(great, (one) => one.boss.size)}`);
      const forms = group(great.filter((one) => byId.has(one.id)), (one) => byId.get(one.id).character.evolution);
      const shown = [...forms].filter(([, list]) => new Set(list.map((one) => one.id)).size >= LEAST).map(([form, list]) => `${name(form)} ${new Set(list.map((one) => one.id)).size}`);
      console.log(`  w tym formy z co najmniej 3 takimi członkami: ${shown.join(', ') || 'żadna'}`);
      for (const line of sealed('czterdzieści procent', great.map((one) => `${name(byId.get(one.id)?.character.evolution)} poz. ${byId.get(one.id)?.character.level}/${byId.get(one.id)?.character.classLevel}: ${Math.round(100 * one.share)}% paska, ataków ${one.own.length}, siła ${(one.boss.measured.get(one.id) ?? 0).toFixed(2)} z ${one.boss.total.toFixed(2)} (${one.boss.size} policzonych), klasa dnia ${one.own.filter((hit) => engine.classOfDay(byId.get(one.id)?.character.classId, hit.at, content)).length}, po zmianie ${one.own.filter((hit) => hit.at >= RELEASE).length}`).join('\n'))) console.log(line);
      // An attack against the strength measured of the same character: what
      // the day, the rally and the podcięcia add, by form.
      const used = clean.filter((hit) => hit.measured > 0);
      for (const [what, some] of [['bez klasy dnia i zbiórki', used.filter((hit) => !hit.dayOn && !hit.rallyOn)], ['w dniu swojej klasy, bez zbiórki', used.filter((hit) => hit.dayOn && !hit.rallyOn)], ['w zbiórce, bez klasy dnia', used.filter((hit) => !hit.dayOn && hit.rallyOn)], ['w obu', used.filter((hit) => hit.dayOn && hit.rallyOn)]]) {
        if (new Set(some.map((hit) => hit.one.id)).size >= LEAST) console.log(`  atak wobec zmierzonej siły ${what}: ${[0.25, 0.5, 0.75].map((part) => quantile(some.map((hit) => hit.raw / hit.measured), part).toFixed(2)).join(' / ')} (${some.length})`);
      }
    }

    // The Postrach Krainy: the attacks of a period come together, so the one
    // under way at the change stands apart.
    const wild = await select('Postrach', 'SELECT f.week, f.character_id AS c, f.damage, f.hits, f.created_at AS at FROM world_boss_fighters f JOIN world_bosses b ON b.id = f.boss_id WHERE f.hits > 0 AND f.created_at >= ?', [RELEASE - 14 * DAY]);
    const list = wild.filter((one) => byId.has(one.c)).map((one) => {
      const own = byId.get(one.c);
      return { one: own, week: one.week, late: one.at >= RELEASE, form: own.character.evolution, value: Math.log(Math.max(1, one.damage / one.hits) / engine.worldBossDamage(Math.max(own.character.level, own.character.classLevel), content)) };
    });
    const guess = fitted(list);
    console.log(`\n--- Postrach Krainy, 14 dni przed zmianą i po niej (z towarzyszami): walczących ${list.length}, z pierwszym atakiem po zmianie ${few(list.filter((one) => one.late).length)}`);
    for (const [when, some] of [['przed (okresy zaczęte przed zmianą)', list.filter((one) => !one.late)], ['po', list.filter((one) => one.late)]]) {
      const lines = [];
      for (let stage = 1; stage <= 5; stage++)
        for (const form of formsAt(stage)) {
          const each = [...group(some.filter((one) => one.form === form), (one) => one.one.id).values()].map((own) => [Math.exp(mean(own.map((hit) => hit.value))), Math.exp(mean(own.map((hit) => hit.value - guess(hit.one))))]);
          if (each.length >= LEAST) lines.push(`${stage} ${name(form)} (${each.length}) ×${middle(each.map(([value]) => value)).toFixed(2)}, wobec siły ×${middle(each.map(([, value]) => value)).toFixed(2)}`);
        }
      console.log(`  ${when}: ${lines.join('; ') || 'żadna forma nie ma 3 postaci'}`);
    }

    // The Arena's duels, both sides, by the rivals' strength.
    const fights = await select(
      'pojedynki',
      `SELECT attacker_id AS a, defender_id AS d, created_at AS at, result, json_extract(fight, '$.allies[0].evolution') AS af, json_extract(fight, '$.enemies[0].evolution') AS df,
         json_extract(fight, '$.allies[0].level') AS al, json_extract(fight, '$.enemies[0].level') AS dl FROM arena_fights WHERE created_at >= ? AND fight IS NOT NULL`,
      [RELEASE - 4 * DAY],
    );
    for (const [when, some] of [['4 dni przed zmianą', fights.filter((one) => one.at < RELEASE)], ['po zmianie', fights.filter((one) => one.at >= RELEASE)]]) {
      const sides = some.flatMap((one) => [{ id: one.a, other: one.d, form: one.af, gap: one.al - one.dl, score: SCORE[one.result] }, { id: one.d, other: one.a, form: one.df, gap: one.dl - one.al, score: 1 - SCORE[one.result] }]);
      const near = (side) => {
        const [mine, theirs] = [byId.get(side.id)?.moc, byId.get(side.other)?.moc];
        return mine && theirs && Math.abs(Math.log(mine / theirs)) < Math.log(1.15);
      };
      console.log(`\n--- Pojedynki Areny, ${when}: ${some.length}; forma: walk, wygranych; z rywalem podobnej siły bez ewolucji (do 15%): walk, wygranych`);
      const lines = [];
      const secret = [];
      for (let stage = 1; stage <= 5; stage++)
        for (const form of formsAt(stage)) {
          const own = sides.filter((side) => side.form === form);
          if (own.length === 0) continue;
          const close = own.filter(near);
          const line = `${stage} ${name(form)}: ${own.length}, ${Math.round(100 * mean(own.map((side) => side.score)))}%; ${close.length >= 5 ? `${close.length}, ${Math.round(100 * mean(close.map((side) => side.score)))}%` : `${close.length < 3 ? '<3' : close.length}`}`;
          if (new Set(own.map((side) => side.id)).size >= LEAST) lines.push(line);
          else secret.push(line);
        }
      console.log(lines.map((line) => `  ${line}`).join('\n'));
      for (const line of sealed('pojedynki', secret.join('\n'))) console.log(line);
    }

    // The Rdzeń against armour and healing, as the characters have it.
    for (const [label, least] of [['poziom klasy 100–199', 100], ['200 i więcej', 200]]) {
      const some = people.filter((one) => one.character.classLevel >= least && one.character.classLevel < (least === 100 ? 200 : 1e9));
      const units = some.map((one) => engine.playerCombatant({ character: one.character, equipped: one.equipped, name: 'x' }, content));
      const words = [['Głębokie rany', 'wound'], ['Przebicie pancerza', 'coreArmorPierce'], ['Przebicie odporności', 'coreMagicPierce']].map(([title, key]) => {
        const has = units.map((unit) => unit[key] ?? 0).filter((value) => value > 0);
        return `${title}: ${few(has.length)} z ${units.length}${has.length >= LEAST ? `, środkowo ${(100 * middle(has)).toFixed(1)}%, najwięcej z czwartej części ${(100 * quantile(has, 0.75)).toFixed(1)}%` : ''}`;
      });
      if (some.length >= LEAST) console.log(`\n--- Rdzeń, ${label}: ${words.join('; ')}`);
    }
  }

  // --- The same characters by the old and the new rules ---------------------

  async function replay() {
    const some = roster(STAGE);
    if (some.length < LEAST) return console.log('  za mało postaci');
    console.log(`  grają ${some.length} postaci; poziom klasy środkowo ${middle(some.map((one) => one.classLevel)).toFixed(0)}`);
    const rules = process.env.OLD ? ['old', 'now'] : ['now'];
    const jobs = [];
    for (const form of formsAt(STAGE))
      for (const [index, { fighter, classLevel }] of some.entries())
        for (const which of rules) {
          const job = { fighter, index, form, classLevel, rules: which };
          jobs.push({ ...job, kind: 'climb', what: 'solo' }, { ...job, kind: 'climb', party: true, what: 'party' }, { ...job, kind: 'strike', what: 'strike' });
          const params = content.evolutionsById[form].trait?.params ?? {};
          if (params.alone || params.aloneSmite || params.aloneSteal) jobs.push({ ...job, kind: 'climb', bare: true, what: 'bare' });
        }
    const out = await run(jobs);
    const cell = (form, which, what) => jobs.flatMap((job, at) => (job.form === form && job.rules === which && job.what === what && out[at] !== undefined ? [out[at]] : []));
    const rows = [];
    const meanStrike = Object.fromEntries(rules.map((which) => [which, some.map((_, index) => mean(jobs.flatMap((job, at) => (job.what === 'strike' && job.rules === which && job.index === index && out[at] ? [out[at].mean] : []))))]));
    const against = (form, which, holy) =>
      middle(jobs.flatMap((job, at) => {
        if (job.form !== form || job.rules !== which || job.what !== 'strike' || !out[at]) return [];
        const picked = out[at].all.filter((_, place) => out[at].holy[place] === holy);
        const same = jobs.flatMap((other, place) => (other.what === 'strike' && other.rules === which && other.index === job.index && out[place] ? [mean(out[place].all.filter((_, spot) => out[place].holy[spot] === holy))] : []));
        return picked.length ? [mean(picked) / mean(same)] : [];
      }));
    for (const form of formsAt(STAGE)) {
      const floors = (what) => rules.map((which) => (cell(form, which, what).length ? middle(cell(form, which, what)).toFixed(0) : '-')).join(' → ');
      const strike = (which) => middle(jobs.flatMap((job, at) => (job.form === form && job.rules === which && job.what === 'strike' && out[at] ? [out[at].mean / meanStrike[which][job.index]] : [])));
      rows.push([middle(cell(form, 'now', 'solo')), `  ${name(form).padEnd(20)} Solo ${floors('solo').padEnd(10)} (bez „nikogo u boku” ${cell(form, 'now', 'bare').length ? floors('bare') : '=='}) | Przymierzy ${floors('party').padEnd(10)} | atak na bossa Bramy ${rules.map((which) => `×${strike(which).toFixed(2)}`).join(' → ')}, duchy i demony ×${against(form, 'now', true).toFixed(2)}, inne ×${against(form, 'now', false).toFixed(2)}${rules.every((which) => cell(form, which, 'strike').every((one) => one.same)) ? '' : ' | „bez nikogo u boku” DZIAŁA na bossie!'}`]);
    }
    console.log(`  zasady ${rules.length > 1 ? '0.8.62 → dziś' : 'dziś'}; piętro środkowe; atak: ile razy średnia form etapu na tej samej postaci`);
    for (const [, line] of rows.sort((a, b) => b[0] - a[0])) console.log(line);
  }

  // --- A form of a later stage against the Prorok -----------------------------

  async function across() {
    const some = spread(people.filter((one) => one.stage >= 3).sort((a, b) => a.character.classLevel - b.character.classLevel), SAMPLE);
    if (some.length < LEAST) return console.log('  za mało postaci');
    const steps = [[3, 295], [4, 305], [4, 350], [5, 405], [5, 450]];
    const rules = process.env.OLD ? ['old', 'now'] : ['now'];
    const jobs = [];
    for (const [stage, classLevel] of steps)
      for (const form of formsAt(stage))
        for (const [index, fighter] of some.entries())
          for (const which of rules) for (const party of [false, true]) jobs.push({ kind: 'climb', fighter: { character: fighter.character, equipped: fighter.equipped }, index, form, classLevel, rules: which, party });
    const out = await run(jobs);
    const floorsOf = (form, classLevel, which, party) => jobs.flatMap((job, at) => (job.form === form && job.classLevel === classLevel && job.rules === which && job.party === party && out[at] !== undefined ? [out[at]] : []));
    console.log(`  ${some.length} postaci trzeciego etapu i wyżej, te same rzeczy i poziom postaci; trzecia forma na 295. poziomie klasy, dalsze zaraz po ewolucji i w środku etapu; zasady 0.8.62 → dziś`);
    for (const [party, label] of [[false, 'Wieża Solo'], [true, 'Wieża Przymierzy']]) {
      const mine = Object.fromEntries(['prophet', 'demon-slayer'].map((form) => [form, Object.fromEntries(rules.map((which) => [which, floorsOf(form, 295, which, party)]))]));
      console.log(`  ${label}:`);
      for (const [stage, classLevel] of steps) {
        const lines = formsAt(stage).map((form) => {
          const now = floorsOf(form, classLevel, 'now', party);
          return [middle(now), `${name(form)} ${rules.map((which) => middle(floorsOf(form, classLevel, which, party)).toFixed(0)).join(' → ')}${stage > 3 ? ` (niżej niż Prorok na ${rules.map((which) => `${Math.round((100 * floorsOf(form, classLevel, which, party).filter((floor, at) => floor < mine.prophet[which][at]).length) / now.length)}%`).join(' → ')} postaci)` : ''}`];
        });
        console.log(`    ${stage}. forma, poziom klasy ${classLevel}: ${lines.sort((a, b) => b[0] - a[0]).map(([, line]) => line).join(', ')}`);
      }
    }
  }

  // --- Healing and armour against the rest -------------------------------------

  async function duels() {
    const some = roster(STAGE);
    if (some.length < LEAST) return console.log('  za mało postaci');
    const forms = formsAt(STAGE);
    const jobs = forms.flatMap((form) => some.map(({ fighter, classLevel }, index) => ({ kind: 'duels', fighter, index, form, others: forms.filter((other) => other !== form), classLevel })));
    const out = await run(jobs);
    console.log(`  ${some.length} postaci, każda w każdej formie, w swoich rzeczach; wygrane w % z pozostałymi formami: tak jak jest / gdy każdy rywal ma Głębokie rany 35% / gdy każdy rywal ma oba przebicia po 25%`);
    const rows = forms.map((form) => {
      const own = jobs.flatMap((job, at) => (job.form === form && out[at] ? out[at] : []));
      return [mean(own.map((one) => one.plain)), `  ${name(form).padEnd(20)} ${Object.keys(CHANGES).map((change) => `${Math.round(100 * mean(own.map((one) => one[change])))}%`).join(' / ')}`];
    });
    for (const [, line] of rows.sort((a, b) => b[0] - a[0])) console.log(line);
  }

  // --- What the traits against a kind give ------------------------------------

  async function kindsPart() {
    const some = roster(STAGE);
    if (some.length < LEAST) return console.log('  za mało postaci');
    const jobs = formsAt(STAGE).flatMap((form) => some.flatMap(({ fighter, classLevel }, index) => {
      const job = { fighter, index, form, classLevel, rules: 'now' };
      const gifted = giftOf(content.evolutionsById[form]);
      return [{ ...job, kind: 'kinds' }, ...(gifted ? Object.keys(KINDS).flatMap((gift) => [false, true].map((party) => ({ ...job, kind: 'climb', gift, party }))) : [])];
    }));
    const out = await run(jobs);
    const strikes = (form) => jobs.flatMap((job, at) => (job.kind === 'kinds' && job.form === form && out[at] ? [{ index: job.index, ...out[at] }] : []));
    const meanOf = (index, kind) => mean(formsAt(STAGE).flatMap((form) => strikes(form).filter((one) => one.index === index).map((one) => one.dziś[kind])));
    console.log(`  ${some.length} postaci; jeden atak na bossów Bramy, ile razy średnia form etapu na tej samej postaci: dziś / gdyby cecha i umiejętności na rodzaj stworów dawały pół / nic`);
    const rows = formsAt(STAGE).map((form) => {
      const each = strikes(form);
      const of = (gift, kind) => middle(each.map((one) => one[gift][kind] / meanOf(one.index, kind)));
      const gifted = giftOf(content.evolutionsById[form]);
      const climbs = (gift, party) => middle(jobs.flatMap((job, at) => (job.kind === 'climb' && job.form === form && job.gift === gift && job.party === party && out[at] !== undefined ? [out[at]] : []))).toFixed(0);
      const three = (kind) => (gifted ? Object.keys(KINDS).map((gift) => `×${of(gift, kind).toFixed(2)}`).join(' / ') : `×${of('dziś', kind).toFixed(2)}`);
      return [of('dziś', 'wszystkie'), `  ${name(form).padEnd(20)} wszyscy ${three('wszystkie')}; duchy i demony ${three('duchy')}; zwierzęta, ptaki i węże ${three('zwierzęta')}; inne ${three('inne')}${gifted ? ` | Wieża Solo ${Object.keys(KINDS).map((gift) => climbs(gift, false)).join(' / ')}, Przymierzy ${Object.keys(KINDS).map((gift) => climbs(gift, true)).join(' / ')}` : ''}`];
    });
    for (const [, line] of rows.sort((a, b) => b[0] - a[0])) console.log(line);
  }

  // --- A boss's bar in the live guilds ------------------------------------------

  async function guilds() {
    const old = process.env.OLD ? await gameAt(path.resolve(process.env.OLD)) : null;
    const membership = FAKE ? people.map((one) => ({ c: one.id, guild: one.id % 6 })) : await select('gildie', 'SELECT character_id AS c, guild_id AS guild FROM guild_members');
    const guildOf = new Map(membership.map((one) => [one.c, one.guild]));
    const some = people.filter((one) => guildOf.has(one.id) && (FAKE || one.seen >= Date.now() - 3 * DAY));
    const jobs = some.flatMap((one, index) => (old ? ['old', 'now'] : ['now']).map((rules) => ({ kind: 'member', fighter: { character: one.character, equipped: one.equipped }, index, rules, guild: guildOf.get(one.id), classId: one.character.classId })));
    const out = await run(jobs);
    // One day's attacks of the first day's bar: the old one 1.2 attacks of
    // everybody counted (the days 1.2–1.45 until 23.12.2026), today's as the
    // data has it; the bar with the growth for the class of the day and the
    // podcięcia (strikeHpGrowth), a strength above 1 counted by `above`.
    const growth = engine.strikeHpGrowth(content);
    const { above, floor } = content.guilds.gate.strength;
    const counted = (one) => Math.max(floor, Math.min(1, one)) + above * Math.max(0, one - 1);
    const bars = { old: 1.2, now: content.guilds.gate.days[0].attacks };
    for (const kind of ['duchy', 'inne'])
      for (const [label, rules, bar] of [['przed zmianą', 'old', bars.old], ['dziś', 'now', bars.now]]) {
        const byGuild = group(jobs.flatMap((job, at) => (job.rules === rules && out[at] ? [{ ...job, strength: out[at][kind] }] : [])), (one) => one.guild);
        for (const [size, least, most] of [['5–14', 5, 14], ['15 i więcej', 15, 99]]) {
          const lists = [...byGuild.values()].filter((list) => list.length >= least && list.length <= most);
          if (lists.length < LEAST) continue;
          const shares = lists.map((list) => {
            const max = bar * growth * list.reduce((sum, one) => sum + counted(one.strength), 0);
            const each = list.map((one) => (3 * one.strength) / max).sort((a, b) => b - a);
            return { top: each[0], middle: quantile(each, 0.5), day: 1.5 ** 1.1 };
          });
          const three = (value) => [0.25, 0.5, 0.75].map((part) => `${Math.round(100 * quantile(shares.map(value), part))}%`).join(' / ');
          console.log(`  boss ${kind === 'duchy' ? 'duch lub demon' : 'inny'}, ${label}, pasek ${bar} ataku na członka, gildie z ewolucjami ${size} (${lists.length}): trzy ataki najsilniejszego ${three((one) => one.top)}, w dniu jego klasy ${three((one) => one.top * one.day)}; środkowego członka ${three((one) => one.middle)}`);
        }
      }
  }
}
