// What a draft of the forms (tools/form-fit-choice.json, its first variant) does to
// the explorations and to the attacks on the Postrachy Krainy of the live game's own
// characters, with the companions of their last exploration (the author, 30.12.2026:
// „wtedy trzeba sprawdzić balans na niższych formach itd.”, „Na niektórych levelach
// Postrach Krainy niezbalansowany kompletnie”): their last exploration again, the
// highest place open to them for four hours in each difficulty, and what one attack
// takes off a Postrach, by levels, beside what its HP counts. The repository and its
// logs are public: groups of at least 8 characters only (5 above level 200), no name, no
// id. Run by .github/workflows/evening-census.yml, `what` "draft". With
// `--proposal <module>` a whole proposal of tools/proposals/ in place of that choice.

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
  if (workerData.set?.proposal) {
    // A whole proposal (tools/proposals/): its `apply` lays its numbers over the game's data.
    const { default: balance } = await import('../data/balance.json', { with: { type: 'json' } });
    const { default: classes } = await import('../data/classes.json', { with: { type: 'json' } });
    const { apply } = await import(new URL(`../${workerData.set.proposal}`, import.meta.url).href);
    apply({ evolutions, balance, classes, skills });
  } else if (workerData.set) {
    const { put } = await import('./proposal-variants.mjs');
    for (const [path, value] of Object.entries(workerData.set)) put({ evolutions, skills: Array.isArray(skills) ? skills : skills.skills }, path, structuredClone(value));
  }
  const engine = await import('../src/engine/index.js');
  const { content } = await import('../src/server/content.js');
  const { readFeatures } = await import('../src/server/features.js');
  const { engineCharacter } = await import('../src/server/characters.js');
  const { varsOf } = await import('./legal-pages.mjs');
  readFeatures(varsOf());
  const { partsOf } = await import('./usual-characters.mjs');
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
    const mates = companions.map((one) => { const unit = engine.companionCombatant(one, { level: character.level, classLevel: character.classLevel }, game); const at = engine.companionAt(one, { level: character.level, classLevel: character.classLevel }, game); const { totals } = engine.computeStats(engine.companionCharacter(at, game), at.gear, game); const { main, second } = partsOf(engine.companionCharacter(at, game), game); const held = at.gear.find((item) => item.slot === 'weapon'); return { built: { main: totals[main], second: totals[second], vitality: totals.vitality, weapon: held ? (held.damage.min + held.damage.max) / 2 : 0, upgrade: Math.round(at.gear.reduce((sum, item) => sum + (item.upgrade ?? 0), 0) / Math.max(1, at.gear.length)), worn: at.gear.length }, form: unit.companionForm ?? null, classId: one.classId, blow: ((unit.weapon.min + unit.weapon.max) / 2) * unit.damageScale, hp: unit.maxHp, speed: unit.speed, summons: 1 + (unit.summonForce ?? 0) }; });
    const tries = character.level >= 100 ? 4 : 1;
    const found = { index, mates, level: character.level, classId: character.classId, form: character.evolution ?? null, company: [...new Set(companions.map((one) => (one.character ?? one).evolution ?? (one.character ?? one).classId))], with: companions.length, went: area && !area.safe ? go(area, job.minutes, job.hard, 6 * tries, 'went') : null, hard: job.hard, top: {} };
    if (open.length > 0) for (const [name, hard] of DIFFS) found.top[name] = go(open.at(-1), 240, hard, 6 * tries, `top:${name}`);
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
  const proposal = option('proposal', null);
  const plan = JSON.parse(readFileSync(new URL('form-fit-choice.json', import.meta.url), 'utf8'));
  const sets = [['gra', null], ...(proposal ? [['szkic', { proposal }]] : plan.variants.filter((one) => one.set).map((one) => [one.name, one.set]))];
  const runs = await Promise.all(sets.map(async ([name, set]) => [name, (await Promise.all([0].map((turn) => new Promise((done, failed) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { jobs, set, of: 1, turn } });
    worker.on('message', done); worker.on('error', failed);
  })))).flat().sort((a, b) => a.index - b.index)]));
  const game = runs[0][1];
  // Every one's own answers under each set of numbers, in the plan's order.
  const all = (list) => list.map((_, at) => at);
  const mean = (list) => list.reduce((sum, one) => sum + one, 0) / Math.max(1, list.length);
  const pct = (value) => `${(100 * value).toFixed(0)}%`;
  console.log(`== eksploracje: ${jobs.length} postaci z towarzyszami albo samotnie, przegrane: ${runs.map(([name]) => name).join(' → ')}`);
  const own = (from, to, keep = () => true) => game.map((one, at) => at).filter((at) => game[at].level >= from && game[at].level <= to && keep(game[at]));
  const shares = (list, of) => runs.map(([, rows]) => { const has = list.map((at) => of(rows[at])).filter((value) => value !== null && value !== undefined); return pct(mean(has)); }).join(' → ');
  const line = (name, list, least = 8) => {
    if (list.length < least) return;
    console.log(`${name} n=${list.length}: własna ostatnia ${shares(list, (one) => one.went)}; najwyższe miejsce, 4 godziny: ${DIFFS.map(([kind]) => `${kind} ${shares(list, (one) => one.top[kind])}`).join(', ')}`);
  };
  for (const [from, to] of [[15, 49], [50, 99], [100, 149], [150, 199], [200, 249], [250, 999]]) line(`${from}-${to}:`, own(from, to), from >= 200 ? 5 : 8);
  // Whom it changes: by a class among its companions (a trip counted under each class it takes along).
  for (const [from, to] of [[15, 49], [50, 99], [100, 249]]) {
    for (const id of new Set(own(from, to).flatMap((at) => game[at].company))) line(`${from}-${to}: z towarzyszem ${id}`, own(from, to, (one) => one.company.includes(id)));
    line(`${from}-${to}: z towarzyszami bez maga`, own(from, to, (one) => one.with > 0 && !one.company.includes('mage')));
  }
  // What the companions on those trips see change themselves: the middle one of a class at each evolution.
  if (runs.length > 1) {
    const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor((list.length - 1) / 2)];
    const mates = game.flatMap((one, at) => one.mates.map((mate, which) => ({ mate, after: runs[1][1][at].mates[which], level: one.level })));
    console.log('== towarzysze na tych eksploracjach: środkowa zmiana ciosu, HP, szybkości i siły przywołańców');
    for (const [from, to] of [[50, 99], [100, 199], [200, 999]]) for (const classId of ['warrior', 'archer', 'mage', 'cleric', 'shadow']) {
      const own = mates.filter(({ mate, level }) => mate.classId === classId && level >= from && level <= to);
      if (own.length < LEAST) continue;
      const says = (key) => `${(100 * (middle(own.map(({ mate, after }) => after[key] / mate[key])) - 1)).toFixed(0)}%`;
      // Of what it is built, the middle one, against a player's level: points / (40 + 20 × level).
      const built = (key) => middle(own.map(({ mate, level }) => mate.built[key] / (40 + 20 * level))).toFixed(3);
      console.log(`${from}-${to} ${classId} n=${own.length}: cios ${says('blow')}, HP ${says('hp')}, szybkość ${says('speed')}, przywołańce ${says('summons')} | poz. ${middle(own.map(({ level }) => level))}, na K: główna ${built('main')}, druga ${built('second')}, Witalność ${built('vitality')}, broń ${built('weapon')}; ulepszenia +${middle(own.map(({ mate }) => mate.built.upgrade))}, rzeczy ${middle(own.map(({ mate }) => mate.built.worn))}`);
    }
  }
  console.log('== atak na Postrach: średnio przy poziomie, i ile razy więcej, niż liczy tabela');
  for (let from = 15; from <= 500; from += 25) {
    const list = all(game).filter((at) => game[at].boss && game[at].boss.level >= from && game[at].boss.level < from + 25);
    if (list.length < 3) continue;
    console.log(`${from}-${from + 24}: n=${list.length} poziom ${mean(list.map((at) => game[at].boss.level)).toFixed(0)}: ${runs.map(([, rows]) => `${Math.round(mean(list.map((at) => rows[at].boss.damage)))} (×${mean(list.map((at) => rows[at].boss.damage / rows[at].boss.told)).toFixed(2)})`).join(' → ')}`);
  }
}
