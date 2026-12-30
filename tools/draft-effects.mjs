// What a draft of the forms (tools/form-fit-choice.json, its first variant) does to
// the explorations and to the attacks on the Postrachy Krainy of the live game's own
// characters, with the companions of their last exploration (the author, 30.12.2026:
// „wtedy trzeba sprawdzić balans na niższych formach itd.”, „Na niektórych levelach
// Postrach Krainy niezbalansowany kompletnie”): their last exploration again, the
// highest place open to them for four hours in each difficulty, and what one attack
// takes off a Postrach, by levels, beside what its HP counts. The repository and its
// logs are public: groups of at least 8 characters only (5 above level 200), no name, no
// id. Run by .github/workflows/evening-census.yml, `what` "draft".

import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readFileSync } from 'node:fs';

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

const DIFFS = [['zwykła', false], ['Trudna', true], ['Piekielna', 'hell']];
if (!isMainThread) {
  // One copy of the game: as it is, or with the draft's numbers.
  const { default: evolutions } = await import('../data/evolutions.json', { with: { type: 'json' } });
  const { default: skills } = await import('../data/skills.json', { with: { type: 'json' } });
  if (workerData.set) {
    const { put } = await import('./proposal-variants.mjs');
    for (const [path, value] of Object.entries(workerData.set)) put({ evolutions, skills: Array.isArray(skills) ? skills : skills.skills }, path, structuredClone(value));
  }
  const engine = await import('../src/engine/index.js');
  const { content } = await import('../src/server/content.js');
  const { readFeatures } = await import('../src/server/features.js');
  const { engineCharacter } = await import('../src/server/characters.js');
  const { varsOf } = await import('./legal-pages.mjs');
  readFeatures(varsOf());
  const game = content();
  const out = [];
  for (const [index, job] of workerData.jobs.entries()) {
    if (index % workerData.of !== workerData.turn) continue;
    const character = engineCharacter(job.row);
    const equipped = job.items;
    const companions = job.companions;
    const hp = engine.playerCombatant({ character, equipped, name: 'x' }, game).maxHp;
    const open = game.areas.filter((area) => !area.safe && engine.areaOpenFor(area, character.classLevel, null, game));
    const go = (area, minutes, hard, times, tag) => {
      let lost = 0;
      for (let turn = 0; turn < times; turn++) if (engine.simulateHunt({ character, equipped, name: 'x', potions: {}, hp, areaId: area.id, minutes, hard, companions, brief: true, seed: `draft:${tag}:${turn}:${index}` }, game).result === 'fainted') lost += 1;
      return lost / times;
    };
    const area = game.areasById[job.area];
    const found = { index, level: character.level, classId: character.classId, form: character.evolution ?? null, company: [...new Set(companions.map((one) => (one.character ?? one).evolution ?? (one.character ?? one).classId))], with: companions.length, went: area && !area.safe ? go(area, job.minutes, job.hard, 6, 'went') : null, hard: job.hard, top: {} };
    if (open.length > 0) for (const [name, hard] of DIFFS) found.top[name] = go(open.at(-1), 240, hard, 6, `top:${name}`);
    const band = engine.worldBossBand(character.level, character.classLevel, game);
    if (band && character.level >= 15) {
      const level = engine.bandLevel(band, engine.worldBossLevelOf(character.level, character.classLevel));
      let damage = 0;
      for (let turn = 0; turn < 4; turn++) damage += engine.worldBossFight({ character, equipped, name: 'x', companions, boss: { id: band.boss.id, region: band.region, level, hp: 1e14, maxHp: 1e14 }, seed: `draft:boss:${turn}:${index}` }, game).damage;
      found.boss = { level, damage: damage / 4, told: engine.worldBossDamage(level, game) };
    }
    out.push(found);
  }
  parentPort.postMessage(out);
} else {
  await main();
}

async function main() {
  const query = await openDatabase();
  const select = async (sql, params = []) => {
    if (!/^\s*SELECT\b/i.test(sql) || sql.includes(';')) throw new Error('only SELECT');
    return query(sql, params);
  };
  const under = await select(
    `SELECT a.character_id, a.region_id, a.minutes, a.options FROM activities a JOIN hunt_runs r ON r.character_id = a.character_id AND r.seed = a.seed WHERE a.kind = 'hunt' AND a.started_at > ?`,
    [Date.now() - 3 * DAY],
  );
  const jobs = [];
  for (let start = 0; start < under.length; start += 40) {
    const batch = under.slice(start, start + 40);
    const ids = batch.map((one) => one.character_id);
    const marks = ids.map(() => '?').join(', ');
    const rows = new Map((await select(`SELECT id, class_id, level, xp, class_level, class_xp, points, bonus_points, position, appearance, skin, skills, evolution, professions, core, prefs, met FROM characters WHERE id IN (${marks})`, ids)).map((row) => [row.id, row]));
    const worn = await select(`SELECT character_id AS c, slot, data FROM items WHERE slot IS NOT NULL AND character_id IN (${marks})`, ids);
    for (const one of batch) {
      const row = rows.get(one.character_id);
      const options = JSON.parse(one.options ?? '{}');
      if (!row || row.level < 15 || options.quarry || options.party) continue;
      const hard = options.hell === true ? 'hell' : options.hard === true;
      jobs.push({ row: { ...row, id: 0 }, items: worn.filter((item) => item.c === one.character_id).map((item, index) => ({ id: `${index}`, equippedSlot: item.slot, ...JSON.parse(item.data) })), companions: options.companions ?? [], area: one.region_id, minutes: one.minutes, hard });
    }
  }
  const plan = JSON.parse(readFileSync(new URL('form-fit-choice.json', import.meta.url), 'utf8'));
  const sets = [['gra', null], ['szkic', plan.variants[0].set]];
  const runs = await Promise.all(sets.map(async ([name, set]) => [name, (await Promise.all([0, 1].map((turn) => new Promise((done, failed) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { jobs, set, of: 2, turn } });
    worker.on('message', done); worker.on('error', failed);
  })))).flat().sort((a, b) => a.index - b.index)]));
  const [[, game], [, draft]] = runs;
  const mean = (list) => list.reduce((sum, one) => sum + one, 0) / Math.max(1, list.length);
  const pct = (value) => `${(100 * value).toFixed(0)}%`;
  console.log(`== eksploracje: ${jobs.length} postaci z towarzyszami albo samotnie, gra → szkic, przegrane`);
  for (const [from, to] of [[15, 49], [50, 99], [100, 149], [150, 199], [200, 249], [250, 999]]) {
    const own = game.map((one, at) => [one, draft[at]]).filter(([one]) => one.level >= from && one.level <= to);
    if (own.length < (from >= 200 ? 5 : 8)) { console.log(`${from}-${to}: za mało postaci`); continue; }
    const went = own.filter(([one]) => one.went !== null);
    const cells = DIFFS.map(([name]) => { const list = own.filter(([one]) => name in one.top); return `${name} ${pct(mean(list.map(([one]) => one.top[name])))} → ${pct(mean(list.map(([, two]) => two.top[name])))}`; });
    console.log(`${from}-${to}: n=${own.length}, z towarzyszami ${pct(mean(own.map(([one]) => (one.with > 0 ? 1 : 0))))}; ich własna ostatnia wyprawa ${pct(mean(went.map(([one]) => one.went)))} → ${pct(mean(went.map(([, two]) => two.went)))}; najwyższe miejsce, 4 godziny: ${cells.join(', ')}`);
  }
  // Whom it changes: by the class of the character, and by a class among
  // its companions (groups of at least 8, a trip counted under each class it takes along).
  for (const [from, to] of [[15, 49], [50, 99], [100, 249]]) {
    const own = game.map((one, at) => [one, draft[at]]).filter(([one]) => one.level >= from && one.level <= to);
    const line = (name, list) => {
      if (list.length < 8) return;
      const went = list.filter(([one]) => one.went !== null);
      const cell = (kind) => { const has = list.filter(([one]) => kind in one.top); return `${kind} ${pct(mean(has.map(([one]) => one.top[kind])))} → ${pct(mean(has.map(([, two]) => two.top[kind])))}`; };
      console.log(`${from}-${to}: ${name} n=${list.length}: własna ${pct(mean(went.map(([one]) => one.went)))} → ${pct(mean(went.map(([, two]) => two.went)))}, ${cell('Trudna')}, ${cell('Piekielna')}`);
    };
    for (const id of new Set(own.map(([one]) => one.classId))) line(`klasa ${id}`, own.filter(([one]) => one.classId === id));
    for (const id of new Set(own.flatMap(([one]) => one.company))) line(`z towarzyszem ${id}`, own.filter(([one]) => one.company.includes(id)));
    line('bez zmian w składzie', own.filter(([one]) => one.with === 0));
  }
  console.log('== atak na Postrach: średnio przy poziomie, gra → szkic, i ile liczy tabela');
  for (let from = 15; from <= 500; from += 25) {
    const own = game.map((one, at) => [one.boss, draft[at].boss]).filter(([one]) => one && one.level >= from && one.level < from + 25);
    if (own.length < 3) continue;
    const at = mean(own.map(([one]) => one.level));
    console.log(`${from}-${from + 24}: n=${own.length} poziom ${at.toFixed(0)}: ${Math.round(mean(own.map(([one]) => one.damage)))} → ${Math.round(mean(own.map(([, two]) => two.damage)))}, tabela ${Math.round(mean(own.map(([one]) => one.told)))}, razy ${(mean(own.map(([one]) => one.damage / one.told))).toFixed(2)} → ${(mean(own.map(([, two]) => two.damage / two.told))).toFixed(2)}`);
  }
}
