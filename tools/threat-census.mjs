// Whether the chance of a defeat shown before an exploration (threat.js) is
// true, on the live game's own explorations: a player lost twice at „ok. 1%”
// (26.12.2026). For every exploration under way it takes what it set out with
// (the character, its gear, its companions, potions and options), counts the
// chance as the server does, and plays the same exploration many times
// (simulateHunt) for the true one. Then it puts the two side by side, by
// what the player saw, with how the real ones ended. Takes nothing but
// SELECT. The repository and its logs are public: only sums over at least
// LEAST explorations, no name, no id, nothing of one player. An error is told
// by its place in the code alone.
// Run by .github/workflows/evening-census.yml (what: threat); `--file
// <sqlite>` on a local database.
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

import * as engine from '../src/engine/index.js';
import { content } from '../src/server/content.js';
import { readFeatures } from '../src/server/features.js';
import { engineCharacter } from '../src/server/characters.js';
import { keptWeek } from '../src/server/weeks.js';
import { varsOf } from './legal-pages.mjs';

const LEAST = 8;
const DAY = 24 * 3600000;
const option = (name, fallback) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : fallback);
function stop(error) {
  const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
  console.log(`stopped: ${error?.name ?? 'error'} at ${places.slice(0, 5).join(', ') || 'an unknown place'}`);
  process.exit(1);
}
readFeatures(varsOf());
const plain = content();
// `--old <folder>`: the game of another version (its checkout), under whose
// rules the same explorations are played as well: how a page not loaded
// anew since a change of the rules would mislead.
const folder = option('old', null);
let old = null;
if (folder && !isMainThread) {
  const from = (path) => import(new URL(`../${folder}/${path}`, import.meta.url));
  const [oldEngine, oldContent, oldFeatures] = await Promise.all([from('src/engine/index.js'), from('src/server/content.js'), from('src/server/features.js')]);
  oldFeatures.readFeatures(varsOf());
  old = { engine: oldEngine, plain: oldContent.content() };
}

// One exploration: what the player saw, and how often it is lost.
function weigh({ row, items: worn, activity, self }) {
  const options = JSON.parse(activity.options ?? '{}');
  if (options.quarry || options.quick) return null;
  // With the Przymierze: the trip as it set out (parties.js), its fights by
  // its roster, the chance as the page asks for it (threatCrew: the echoes
  // at full HP, without potions).
  const trip = options.party?.seed && options.party.roster?.length > 1 ? options.party : null;
  if (options.party && !trip) return null;
  const me = trip && trip.roster.find((one) => one.id === self);
  if (trip && !me) return null;
  const own = me ? me.character : { ...engineCharacter(row), ...(options.professions && { professions: options.professions }) };
  const encounter = trip?.encounter ?? {};
  const avoids = trip ? encounter.avoidRare === true : activity.avoid_rare === 1;
  const seeks = trip ? encounter.seekRare === true : activity.seek_rare === 1;
  const character = options.levels ? { ...own, level: options.levels.level, classLevel: options.levels.classLevel } : own;
  const area = plain.areasById[activity.region_id];
  if (!area) return null;
  const week = keptWeek(options);
  const items = me ? me.equipped : worn;
  const { potions = {}, healBelow, trophies = {} } = me ?? options;
  const companions = trip ? [] : (options.companions ?? []);
  const wanted = (trip ? encounter.wanted : options.wanted) ?? null;
  const { rumor = 1, rareMore = 0 } = trip ? encounter : options;
  const hard = (trip ?? options).hell === true ? 'hell' : (trip ?? options).hard === true;
  const partners = trip ? trip.roster.filter((one) => one !== me).map((one) => ({ character: one.character, equipped: one.equipped, name: 'x', hpShare: 1, potions: {}, trophies: one.trophies ?? {} })) : [];
  const build = { character, equipped: items, areaId: area.id, companions, partners, hard, healing: Object.keys(potions).length > 0 ? { count: 0, amount: 0, below: healBelow, potions } : null, wanted, week, trophies };
  const full = engine.threatParty({ ...build, hpShare: 1 }, plain).player.maxHp;
  const hpShare = Math.min(1, Math.max(0.05, Math.floor((activity.hp_at_start / full) * 10) / 10));
  const longest = engine.durationsUpTo(plain.balance.hunt.maxMinutes, plain).filter((minutes) => minutes >= activity.minutes)[0] ?? activity.minutes;
  const chances = (poster, share = hpShare) => {
    const samples = engine.threatSamples({ ...build, wanted: poster, hpShare: share, longest }, plain);
    const input = { character, equipped: items, areaId: area.id, longest };
    const at = (more) => engine.faintChances({ ...input, ...more }, plain, samples)[activity.minutes] ?? null;
    const whole = at({ rumor, rareMore });
    if (whole === null) return null;
    // Whether the first of the trials left no doubt (QUICK_TRIPS): all came
    // home with more than half of their HP after every fight.
    const went = samples.trips.find((one) => one.fights >= engine.explorationPace(activity.minutes, plain, character.level).fights) ?? samples.trips.at(-1);
    const easy = (avoids || !went.meeting ? went.avoiding : went.meeting).length === engine.QUICK_TRIPS;
    return { easy, foe: samples.foe, shown: avoids ? Math.min(whole, at({ avoidRare: true })) : seeks ? Math.max(whole, at({ seekRare: true, rumor, rareMore })) : whole };
  };
  const found = chances(wanted && !area.safe ? wanted : null);
  if (!found) return null;
  if (wanted && !area.safe) {
    const without = chances(null);
    found.shown = Math.max(found.shown, without.shown);
    found.easy = found.easy && without.easy;
  }
  // What the same page says at full HP, as a player who sets out again from
  // the report („Wyrusz ponownie”, which says no chance) last saw it.
  const rested = hpShare > 0.95 ? found.shown : Math.max(chances(wanted && !area.safe ? wanted : null, 1).shown, wanted && !area.safe ? chances(null, 1).shown : 0);
  const runs = found.shown < 0.06 || rested < 0.06 ? 400 : 60;
  const input = {
    character, equipped: items, hp: activity.hp_at_start, name: 'x', areaId: area.id, minutes: activity.minutes, avoidRare: avoids, seekRare: seeks, rumor, rareMore,
    companions, tracked: JSON.parse(activity.tracked ?? '[]'), unknown: options.unknown ?? [], met: JSON.parse(row.met ?? '[]'), potions, healBelow, buffs: options.buffs ?? {}, trophies, blessing: options.blessing ?? null,
    scouted: options.scouted ?? null, wanted, hard, week, meal: options.meal ?? null, sign: options.sign ?? 0, banner: options.banner ?? 0, seat: options.seat ?? null, brief: true,
    ...(trip && { roster: trip.roster, self, tracked: encounter.tracked ?? [], unknown: encounter.unknown ?? [], met: encounter.met ?? [], scouted: null }),
  };
  let lost = 0;
  let met = 0;
  let metLost = 0;
  let early = 0;
  for (let run = 0; run < runs; run++) {
    const hunt = engine.simulateHunt({ ...input, seed: `threat-census:${run}:${activity.seed}`, ...(trip && { lootSeed: `threat-census-loot:${run}` }) }, plain);
    const fell = hunt.result === 'fainted';
    const rare = hunt.fights.some((fight) => fight.elite || fight.champion);
    lost += fell ? 1 : 0;
    met += rare ? 1 : 0;
    metLost += rare && fell ? 1 : 0;
    early += fell && !rare ? 1 : 0;
  }
  let then = null;
  if (old && found.shown < 0.05) {
    const seen = { lost: 0, met: 0, metLost: 0 };
    for (let run = 0; run < 200; run++) {
      const hunt = old.engine.simulateHunt({ ...input, seed: `threat-census:${run}:${activity.seed}`, ...(trip && { lootSeed: `threat-census-loot:${run}` }) }, old.plain);
      const fell = hunt.result === 'fainted';
      const rare = hunt.fights.some((fight) => fight.elite || fight.champion);
      seen.lost += fell ? 1 : 0;
      seen.met += rare ? 1 : 0;
      seen.metLost += rare && fell ? 1 : 0;
    }
    then = { any: seen.lost / 200, true: Boolean(found.foe) && !avoids ? (seen.met >= 20 ? seen.metLost / seen.met : null) : seen.lost / 200 };
  }
  // The kind of the sentence the page says: of an exploration that meets the
  // elite or the champion, or of any.
  const sure = Boolean(found.foe) && !avoids;
  return {
    then, form: character.evolution ?? character.classId, shown: found.shown, easy: found.easy && found.shown === 0, runs, lost, rested, hp: hpShare, sure, hard: Boolean(hard), minutes: activity.minutes, companions: companions.length, party: partners.length, wanted: Boolean(wanted), buffs: Object.keys(options.buffs ?? {}).length > 0,
    any: lost / runs, true: sure ? (met >= 20 ? metLost / met : null) : lost / runs, early: early / runs, fell: activity.faint_at !== null && activity.faint_at !== undefined,
    metReal: activity.metReal, version: activity.after ? 'now' : 'before',
  };
}

if (!isMainThread) {
  parentPort.on('message', (one) => {
    try {
      parentPort.postMessage({ found: weigh(one) });
    } catch (error) {
      const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
      parentPort.postMessage({ wrong: `${error?.name}:${places[0] ?? ''}` });
    }
  });
} else {
  process.on('uncaughtException', stop);
  process.on('unhandledRejection', stop);
  await main();
}

async function main() {
  const query = await openDatabase();
  const select = async (sql, params = []) => {
    if (!/^\s*SELECT\b/i.test(sql) || sql.includes(';')) throw new Error('only SELECT');
    return query(sql, params);
  };
  const since = Number(option('since', Date.parse('2026-12-27T17:45:00Z')));
  const under = await select(
    `SELECT a.character_id, a.region_id, a.minutes, a.started_at, a.seed, a.hp_at_start, a.avoid_rare, a.seek_rare, a.tracked, a.options, r.faint_at, (r.hunt LIKE '%"elite":true%' OR r.hunt LIKE '%"champion":true%') AS rare
     FROM activities a JOIN hunt_runs r ON r.character_id = a.character_id AND r.seed = a.seed WHERE a.kind = 'hunt' AND a.started_at > ?`,
    [Date.now() - DAY],
  );
  console.log(`== Szansa porażki: ${under.length} wypraw w drodze albo czekających na raport, z ostatniej doby`);
  const jobs = [];
  const gone = [];
  for (let start = 0; start < under.length; start += 40) {
    const batch = under.slice(start, start + 40);
    const ids = batch.map((one) => one.character_id);
    const marks = ids.map(() => '?').join(', ');
    const rows = new Map((await select(`SELECT id, class_id, level, xp, class_level, class_xp, points, bonus_points, position, appearance, skin, skills, evolution, professions, core, prefs, met FROM characters WHERE id IN (${marks})`, ids)).map((row) => [row.id, row]));
    const worn = await select(`SELECT character_id AS c, slot, data FROM items WHERE slot IS NOT NULL AND character_id IN (${marks})`, ids);
    for (const one of batch) {
      const row = rows.get(one.character_id);
      if (!row) continue;
      const { rare, character_id: id, ...activity } = one;
      const items = worn.filter((item) => item.c === id).map((item, index) => ({ id: `${index}`, equippedSlot: item.slot, ...JSON.parse(item.data) }));
      gone.push({ party: (one.options ?? '').includes('"party":'), faint: one.faint_at !== null });
      jobs.push({ self: id, row: { ...row, id: 0 }, items, activity: { ...activity, metReal: rare === 1, after: one.started_at >= since } });
    }
  }
  const results = [];
  const wrong = new Map();
  const wait = [...jobs];
  const crew = Array.from({ length: Math.min(4, availableParallelism()) }, () => new Worker(new URL(import.meta.url), { argv: process.argv.slice(2) }));
  await Promise.all(crew.map((worker) => new Promise((done, fail) => {
    const next = () => (wait.length > 0 ? worker.postMessage(wait.pop()) : worker.terminate().then(done));
    worker.on('message', ({ found, wrong: place }) => {
      if (place) wrong.set(place, (wrong.get(place) ?? 0) + 1);
      else if (found) results.push(found);
      next();
    });
    worker.on('error', fail);
    next();
  })));
  for (const [place, count] of wrong) console.log(`  nie policzone: ${count >= 3 ? count : '<3'} (${place})`);
  const fallen = (list) => { const n = list.filter((one) => one.faint).length; return `${list.length}, przegrane ${n > 0 && n < 3 ? '<3' : n}`; };
  console.log(`  naprawdę w grze: same albo z towarzyszami ${fallen(gone.filter((one) => !one.party))}; z Przymierzem ${fallen(gone.filter((one) => one.party))}`);
  console.log(`  policzone, bez Łowiska: ${results.length}`);
  const percent = (value) => `${(100 * value).toFixed(1)}%`;
  const mean = (list, of) => list.reduce((sum, one) => sum + of(one), 0) / list.length;
  const STEPS = [['poniżej 1%', 0, 0.01], ['ok. 1%', 0.01, 0.015], ['ok. 2–4%', 0.015, 0.05], ['5–20%', 0.05, 0.2], ['20–50%', 0.2, 0.5], ['50% i więcej', 0.5, 1.01]];
  const table = (title, list, by = (one) => one.shown) => {
    if (list.length < LEAST) return console.log(`  ${title}: za mało (${list.length < 3 ? '<3' : list.length})`);
    console.log(`  ${title}: ${list.length}`);
    for (const [name, from, to] of STEPS) {
      const part = list.filter((one) => by(one) >= from && by(one) < to);
      if (part.length < LEAST) { if (part.length > 0) console.log(`    ${name}: za mało`); continue; }
      const known = part.filter((one) => one.true !== null);
      const worst = known.map((one) => one.true).sort((a, b) => b - a);
      const fell = part.filter((one) => one.fell).length;
      console.log(`    ${name}: ${part.length} wypraw, pokazane ${percent(mean(part, by))}, naprawdę ${known.length >= LEAST ? percent(mean(known, (one) => one.true)) : '-'} (dziewięć dziesiątych do ${known.length >= 20 ? percent(worst[Math.floor(known.length / 10)]) : '-'}), wszystkie wyprawy ${percent(mean(part, (one) => one.any))}, bez elity ${percent(mean(part, (one) => one.early))}; w grze przegrane ${fell > 0 && fell < 3 ? '<3' : fell}, spodziewane ${mean(part, (one) => one.any).toFixed(3) * part.length < 0.5 ? '<1' : Math.round(mean(part, (one) => one.any) * part.length)}`);
    }
  };
  table('wszystkie', results);
  const easy = results.filter((one) => one.easy);
  const rest = results.filter((one) => !one.easy && one.shown < 0.01);
  for (const [name, list] of [['bez wątpliwości (40 prób, po każdej walce ponad połowa HP)', easy], ['reszta „poniżej 1%”', rest]]) {
    const [lost, runs] = [list.reduce((sum, one) => sum + one.lost, 0), list.reduce((sum, one) => sum + one.runs, 0)];
    console.log(`  ${name}: ${list.length < LEAST ? 'za mało' : `${list.length} wypraw, przegranych ${lost} z ${runs} rozegranych`}`);
  }
  table('od 0.8.96', results.filter((one) => one.version === 'now'));
  if (folder) {
    const both = results.filter((one) => one.then);
    console.log(`  te same wyprawy na zasadach wersji „${folder}”: ${both.length}`);
    for (const [name, from, to] of STEPS.slice(0, 3)) {
      const part = both.filter((one) => one.shown >= from && one.shown < to);
      if (part.length < LEAST) continue;
      const count = (least) => { const n = part.filter((one) => Math.max(one.then.any, one.then.true ?? 0) >= least).length; return n > 0 && n < 3 ? '<3' : n; };
      console.log(`    ${name}: ${part.length}, dziś przegrywa ${percent(mean(part, (one) => one.any))}, wtedy ${percent(mean(part, (one) => one.then.any))}; wtedy co najmniej 5%: ${count(0.05)}, co najmniej 20%: ${count(0.2)}`);
    }
  }
  table('z elitą albo czempionem', results.filter((one) => one.sure));
  table('bez nich', results.filter((one) => !one.sure));
  table('Trudne i Piekielne', results.filter((one) => one.hard));
  table('z listem gończym', results.filter((one) => one.wanted));
  table('z towarzyszami', results.filter((one) => one.companions > 0));
  table('samotnie', results.filter((one) => one.companions === 0 && one.party === 0));
  table('z Przymierzem', results.filter((one) => one.party > 0));
  table('z Przymierzem na Trudnych i Piekielnych', results.filter((one) => one.party > 0 && one.hard));
  table('do godziny', results.filter((one) => one.minutes <= 60));
  table('od czterech godzin', results.filter((one) => one.minutes >= 240));
  for (const [name, from, to] of [['pełne HP', 0.95, 2], ['HP 70–90%', 0.65, 0.95], ['HP poniżej 70%', 0, 0.65]]) {
    const part = results.filter((one) => one.hp >= from && one.hp < to);
    console.log(`  ruszyły z „${name}”: ${part.length < LEAST ? 'za mało' : part.length}`);
  }
  table('ruszyły z HP poniżej 95%, a szansa jak przy pełnym HP', results.filter((one) => one.hp < 0.95), (one) => one.rested);
}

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
