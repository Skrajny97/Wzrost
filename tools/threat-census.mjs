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
  // A report's (--reports) keeps the share of the HP it set out with.
  const hpAtStart = activity.share ? Math.max(1, Math.round(activity.share * full)) : activity.hp_at_start;
  const hpShare = Math.min(1, Math.max(0.05, Math.floor((hpAtStart / full) * 10) / 10));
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
    character, equipped: items, hp: hpAtStart, name: 'x', areaId: area.id, minutes: activity.minutes, avoidRare: avoids, seekRare: seeks, rumor, rareMore,
    companions, tracked: JSON.parse(activity.tracked ?? '[]'), unknown: options.unknown ?? [], met: JSON.parse(row.met ?? '[]'), potions, healBelow, buffs: options.buffs ?? {}, trophies, blessing: options.blessing ?? null,
    scouted: options.scouted ?? null, wanted, hard, week, meal: options.meal ?? null, sign: options.sign ?? 0, banner: options.banner ?? 0, seat: options.seat ?? null, brief: true,
    ...(trip && { roster: trip.roster, self, tracked: encounter.tracked ?? [], unknown: encounter.unknown ?? [], met: encounter.met ?? [], scouted: null }),
  };
  let lost = 0;
  let met = 0;
  let metLost = 0;
  let early = 0;
  const target = { met: 0, lost: 0, first: 0, firstLost: 0, full: null, whole: null };
  for (let run = 0; run < runs; run++) {
    const hunt = engine.simulateHunt({ ...input, seed: `threat-census:${run}:${activity.seed}`, ...(trip && { lootSeed: `threat-census-loot:${run}` }) }, plain);
    const fell = hunt.result === 'fainted';
    const rare = hunt.fights.some((fight) => fight.elite || fight.champion);
    lost += fell ? 1 : 0;
    met += rare ? 1 : 0;
    metLost += rare && fell ? 1 : 0;
    early += fell && !rare ? 1 : 0;
    const sighted = hunt.fights.findIndex((fight) => fight.wanted);
    if (sighted >= 0) { target.met += 1; target.lost += fell ? 1 : 0; }
    if (sighted === 0) { target.first += 1; target.firstLost += fell && hunt.fights.length === 1 ? 1 : 0; }
  }
  // With a wanted: the same chance from every sample exploration (`whole`),
  // and its fight from full HP with the estimate's own fighters.
  if (wanted && !area.safe) {
    const party = engine.threatParty({ ...build, wanted, hpShare: 1 }, plain);
    const foes = engine.encounterCombatants(engine.wantedEncounter(party.target, plain), plain, { strength: party.strength });
    let fell = 0;
    for (let turn = 0; turn < 200; turn++) fell += engine.simulateFight({ allies: [party.player, ...party.partners.map((one) => one.unit), ...party.mates].map((unit) => ({ ...unit })), enemies: foes, rng: engine.createRng(`threat-census-full:${turn}:${activity.seed}`), content: plain, trait: area.trait }).won === false ? 1 : 0;
    target.full = fell / 200;
    const samples = engine.threatSamples({ ...build, wanted, hpShare, longest, whole: true }, plain);
    target.whole = engine.faintChances({ character, equipped: items, areaId: area.id, longest, ...(avoids && { avoidRare: true }) }, plain, samples)[activity.minutes];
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
    then, form: character.evolution ?? character.classId, shown: found.shown, easy: found.easy && found.shown === 0, runs, lost, rested, hp: hpShare, sure, hard: Boolean(hard), minutes: activity.minutes, companions: companions.length, party: partners.length, wanted: Boolean(wanted), harshNow: Boolean(wanted?.harsh), buffs: Object.keys(options.buffs ?? {}).length > 0,
    any: lost / runs, true: sure ? (met >= 20 ? metLost / met : null) : lost / runs, early: early / runs, fell: activity.faint_at !== null && activity.faint_at !== undefined,
    metReal: activity.metReal, version: activity.after ? 'now' : 'before',
    target,
    foe: activity.foe ?? null, first: activity.first ?? false, hell: activity.hell ?? false, poster: activity.poster ?? false, harsh: activity.harsh ?? false, grown: activity.maxThen ? full / activity.maxThen : null, went: activity.went ?? null, now: activity.now ?? null, hired: activity.hired ?? null, times: activity.times ?? null, level: character.level,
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
  const under = option('reports', null) ? [] : await select(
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
  if (option('reports', null)) await fromReports(select, jobs, gone);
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
  if (option('reports', null)) {
    const lost = results.filter((one) => one.fell);
    const count = (list) => (list.length > 0 && list.length < 3 ? '<3' : list.length);
    console.log(`  przegrane w grze: ${count(lost)}; pokazane przed nimi (z postacią, jaka jest teraz): ${STEPS.map(([name, from, to]) => `${name} ${count(lost.filter((one) => one.shown >= from && one.shown < to))}`).join(', ')}`);
    const low = lost.filter((one) => one.shown < 0.01);
    for (const name of ['zwykły stwór', 'wymagające spotkanie', 'elita', 'czempion', 'poszukiwany']) {
      const by = lost.filter((one) => one.foe === name);
      if (by.length === 0) continue;
      console.log(`    ${name} (${count(by)}${name === 'poszukiwany' ? `, groźny ${count(by.filter((one) => one.harsh))}` : ''}): ${STEPS.map(([step, from, to]) => `${step} ${count(by.filter((one) => one.shown >= from && one.shown < to))}`).join(', ')}`);
    }
    // How those lost to the wanted at „poniżej 1%” differ from those who beat
    // it there: how many fought then and would now, and the target's HP
    // against what its poster's says.
    const middle = (list, of) => (list.length < 3 ? '-' : (list.reduce((sum, one) => sum + of(one), 0) / list.length).toFixed(2));
    for (const [name, list] of [['przegrane z poszukiwanym', low.filter((one) => one.poster)], ['pokonany poszukiwany', results.filter((one) => !one.fell && one.shown < 0.01 && one.poster)]]) {
      console.log(`    ${name} przy „poniżej 1%” (${count(list)}): walczyło wtedy średnio ${middle(list, (one) => one.went)}, dziś poszłoby ${middle(list, (one) => one.now)} (z najętymi ${middle(list, (one) => Math.max(one.now, one.hired))}); mniej osób niż dziś ${count(list.filter((one) => one.went < Math.max(one.now, one.hired)))}, tyle samo ${count(list.filter((one) => one.went === one.now))}; HP celu ${middle(list, (one) => one.times ?? 1)} raza tego z listu; maks. HP postaci dziś ${middle(list, (one) => one.grown ?? 1)} raza tego co wtedy; z Przymierzem ${count(list.filter((one) => one.party > 0))}`);
    }
    console.log(`    pokazane „poniżej 1%”: w pierwszej walce ${count(low.filter((one) => one.first))}, dziś więcej HP niż wtedy o ponad 3% ${count(low.filter((one) => one.grown > 1.03))}, poziom do 29 ${count(low.filter((one) => one.level < 30))}, od 200 ${count(low.filter((one) => one.level >= 200))}, zwykły stwór ${count(low.filter((one) => one.foe === 'zwykły stwór'))}, wymagające ${count(low.filter((one) => one.foe === 'wymagające spotkanie'))}, poszukiwany ${count(low.filter((one) => one.foe === 'poszukiwany'))}`);
    const groups = { 'z Przymierzem': (one) => one.party > 0, 'z towarzyszami': (one) => one.party === 0 && one.companions > 0, samotnie: (one) => one.party === 0 && one.companions === 0, 'Trudne i Piekielne': (one) => one.hard, 'od czterech godzin': (one) => one.minutes >= 240, 'ruszyły poniżej 95% HP': (one) => one.hp < 0.95, 'rozegrane na nowo przegrywają co najmniej 5%': (one) => one.any >= 0.05 };
    console.log(`  z nich „poniżej 1%”: ${Object.entries(groups).map(([name, test]) => `${name} ${count(low.filter(test))}`).join(', ')}`);
  }
  table('z elitą albo czempionem', results.filter((one) => one.sure));
  table('bez nich', results.filter((one) => !one.sure));
  table('Trudne i Piekielne', results.filter((one) => one.hard));
  table('z listem gończym', results.filter((one) => one.wanted));
  table('spotkany groźny poszukiwany', results.filter((one) => one.harsh));
  {
    const some = (n) => (n > 0 && n < 3 ? '<3' : n);
    const share = (one) => (one.target.met >= 20 ? one.target.lost / one.target.met : null);
    const buckets = [['0', 0, 0.0001], ['do 5%', 0.0001, 0.05], ['5–20%', 0.05, 0.2], ['20–50%', 0.2, 0.5], ['50% i więcej', 0.5, 1.01]];
    for (const [name, list] of [['groźny', results.filter((one) => one.wanted && (one.harsh || one.harshNow))], ['zwykły', results.filter((one) => one.wanted && !one.harsh && !one.harshNow)]]) {
      const low = list.filter((one) => one.shown < 0.01 && share(one) !== null);
      if (low.length < 3) continue;
      const spread = (of) => buckets.map(([bucket, from, to]) => `${bucket}: ${some(low.filter((one) => of(one) >= from && of(one) < to).length)}`).join(', ');
      console.log(`  ${name} poszukiwany przy „poniżej 1%” (${low.length}): przegrana, gdy spotkany: ${spread(share)}`);
      console.log(`    ta sama walka z pełnym HP z obliczeń: ${spread((one) => one.target.full)}`);
      console.log(`    spotkany w pierwszej walce odtworzonej wyprawy: ${spread((one) => (one.target.first > 0 ? one.target.firstLost / one.target.first : 0))}`);
      console.log(`    szansa ze wszystkich prób: ${spread((one) => one.target.whole)}`);
      const wrong = low.filter((one) => share(one) >= 0.05);
      console.log(`    z nich przegrywa co najmniej 5 na 100: ${some(wrong.length)}; z Przymierzem ${some(wrong.filter((one) => one.party > 0).length)}; minutowych ${some(wrong.filter((one) => one.minutes === 1).length)}, do 10 minut ${some(wrong.filter((one) => one.minutes > 1 && one.minutes <= 10).length)}; po 40 próbach bez wątpliwości ${some(wrong.filter((one) => one.easy).length)}; unika elit ${some(wrong.filter((one) => !one.sure).length)}`);
    }
  }
  table('spotkany zwykły poszukiwany', results.filter((one) => one.poster && !one.harsh));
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

// `--reports <from>` (and `--to <until>`): the explorations finished and
// claimed, from the reports the Dziennik keeps, which are no longer among
// those under way: a lost one ends early and is claimed soon, so those under
// way hardly show it (players and the author, 29.12.2026: lost often at
// „poniżej 1%”). First all of them by how they went and by what beat them;
// then each lost one, and as many of the others as `--others` says, weighed
// with the character as it is now (its gear, its companions or the echoes of
// its Przymierze), at the levels and the share of the HP it set out with.
async function fromReports(select, jobs, gone) {
  const [from, to] = [Date.parse(option('reports')), Date.parse(option('to', '2100-01-01T00:00:00Z'))];
  const found = [];
  for (let last = 0; ; ) {
    const page = await select(
      `SELECT id, character_id AS c, json_extract(data, '$.startedAt') AS started, json_extract(data, '$.result') AS result, json_extract(data, '$.minutes') AS minutes, json_extract(data, '$.areaId') AS area,
         json_extract(data, '$.quick') AS quick, json_extract(data, '$.quarry.id') AS quarry, json_type(data, '$.party') AS party, json_extract(data, '$.again') AS again, json_extract(data, '$.hard') AS hard, json_extract(data, '$.hell') AS hell,
         json_extract(data, '$.summary.hpStart') AS hp, json_extract(data, '$.summary.maxHp') AS most, json_extract(data, '$.summary.levelBefore') AS level, json_extract(data, '$.summary.classLevelBefore') AS class_level,
         json_extract(data, '$.invasion.won') AS defended, json_array_length(data, '$.fights') AS fights, json_extract(data, '$.fights[#-1].won') AS won, json_extract(data, '$.fights[#-1].elite') AS elite,
         json_extract(data, '$.fights[#-1].champion') AS champion, json_extract(data, '$.fights[#-1].tough') AS tough, json_extract(data, '$.fights[#-1].wanted') AS wanted, json_array_length(data, '$.fights[#-1].allies') AS allies,
         json_extract(data, '$.fights[#-1].enemies[0].monsterId') AS monster, json_extract(data, '$.fights[#-1].enemies[0].level') AS foe_level, json_extract(data, '$.fights[#-1].enemies[0].maxHp') AS foe_hp,
         (SELECT json_object('won', json_extract(f.value, '$.won'), 'hp', json_extract(f.value, '$.enemies[0].maxHp'), 'monster', json_extract(f.value, '$.enemies[0].monsterId'), 'level', json_extract(f.value, '$.enemies[0].level')) FROM json_each(data, '$.fights') f WHERE json_extract(f.value, '$.wanted') = 1 LIMIT 1) AS met_wanted,
         json_type(data, '$.event') AS event
       FROM reports WHERE kind = 'hunt' AND id > ? AND created_at > ? ORDER BY id LIMIT 200`,
      [last, from],
    );
    if (page.length === 0) break;
    last = page.at(-1).id;
    found.push(...page.filter((one) => one.started >= from && one.started < to));
  }
  const some = (n) => (n > 0 && n < 3 ? '<3' : n);
  const told = (name, list) => list.length > 0 && console.log(`  ${name}: ${list.length < LEAST ? 'za mało' : `${list.length}, przegrane ${some(list.filter((one) => one.result === 'fainted').length)} (${((100 * list.filter((one) => one.result === 'fainted').length) / list.length).toFixed(1)}%)`}`);
  const kind = (one) => (one.quarry ? 'Łowisko' : one.quick ? 'szybkie' : one.hell ? 'Piekielna' : one.hard ? 'Trudna' : 'zwykła');
  const company = (one) => (one.party ? 'z Przymierzem' : one.allies > 1 ? 'z towarzyszami' : 'samotnie');
  console.log(`== Zakończone wyprawy od ${option('reports')}${option('to', null) ? ` do ${option('to')}` : ''}`);
  told('wszystkie', found);
  for (const name of ['zwykła', 'Trudna', 'Piekielna', 'szybkie', 'Łowisko']) {
    told(name, found.filter((one) => kind(one) === name));
    for (const with_ of ['samotnie', 'z towarzyszami', 'z Przymierzem']) told(`  ${name} ${with_}`, found.filter((one) => kind(one) === name && company(one) === with_));
  }
  const lost = found.filter((one) => one.result === 'fainted');
  const foe = (one) => (one.wanted ? 'poszukiwany' : one.champion ? 'czempion' : one.elite ? 'elita' : one.tough ? 'wymagające spotkanie' : 'zwykły stwór');
  console.log(`  z kim przegrane: ${['zwykły stwór', 'wymagające spotkanie', 'elita', 'czempion', 'poszukiwany'].map((name) => `${name} ${some(lost.filter((one) => foe(one) === name).length)}`).join(', ')}`);
  console.log(`  w pierwszej walce ${some(lost.filter((one) => one.fights === 1).length)}, ruszyły poniżej 95% HP ${some(lost.filter((one) => one.hp / one.most < 0.95).length)}, samotnie mimo „towarzysze” nie do sprawdzenia`);
  const invaded = found.filter((one) => one.defended !== null && one.defended !== undefined);
  console.log(`  Najazd na końcu: ${some(invaded.length)}, przegrane z Najeźdźcą ${some(invaded.filter((one) => !one.defended).length)}; ze zdarzeniem ${some(found.filter((one) => one.event).length)}`);
  const levels = [[1, 29], [30, 64], [65, 99], [100, 149], [150, 199], [200, 999]];
  for (const [low, high] of levels) told(`poziom ${low}–${high}`, found.filter((one) => one.level >= low && one.level <= high));

  // The wanted a report met, as its poster had it: the harsh one (`harsh`) is
  // told by its HP, which the report's fight keeps.
  const hpOfTarget = (one, target) => engine.encounterCombatants(engine.wantedEncounter(target, plain), plain, { strength: engine.challengeStrength(one.hell ? 'hell' : Boolean(one.hard), one.level, plain) })[0].maxHp;
  function targetOf(one, met) {
    const at = (harsh) => ({ id: 'x', kind: 'creature', areaId: one.area, monsterId: met.monster, name: 'x', female: false, level: met.level, ...(harsh && { harsh: true }) });
    const hard = one.hell ? 'hell' : Boolean(one.hard);
    const hpOf = (target) => engine.encounterCombatants(engine.wantedEncounter(target, plain), plain, { strength: engine.challengeStrength(hard, one.level, plain) })[0].maxHp;
    const near = (target) => Math.abs(Math.log(hpOf(target) / met.hp));
    return near(at(true)) < near(at(false)) ? at(true) : at(false);
  }
  const targets = found.filter((one) => one.met_wanted).map((one) => ({ one, met: JSON.parse(one.met_wanted) })).map(({ one, met }) => ({ one, met, harsh: Boolean(targetOf(one, met).harsh) }));
  for (const [name, harsh] of [['zwykły poszukiwany', false], ['groźny poszukiwany', true]]) {
    const list = targets.filter((entry) => entry.harsh === harsh);
    const line = (part) => (part.length < LEAST ? 'za mało' : `${part.length}, przegrane ${some(part.filter(({ met }) => !met.won).length)}`);
    console.log(`  ${name} spotkany: ${line(list)}; ${['zwykła', 'Trudna', 'Piekielna'].map((mode) => `${mode} ${line(list.filter(({ one }) => kind(one) === mode))}`).join('; ')}; z Przymierzem ${line(list.filter(({ one }) => one.party))}`);
  }

  // Weighed: every lost one, and some of the others, evenly over them.
  const plainOnes = found.filter((one) => !one.quarry && !one.quick);
  const others = plainOnes.filter((one) => one.result !== 'fainted');
  const step = Math.max(1, Math.ceil(others.length / Number(option('others', 250))));
  const chosen = [...new Set([...plainOnes.filter((one) => one.result === 'fainted').slice(-Number(option('lost', 400))), ...others.filter((one, index) => index % step === 0), ...targets.filter(({ harsh }) => harsh).map(({ one }) => one), ...others.filter((one) => one.met_wanted).slice(-Number(option('met', 120)))])].filter((one) => !one.quarry && !one.quick);
  const ids = [...new Set(chosen.map((one) => one.c))];
  const mates = new Map();
  const rows = new Map();
  const worn = new Map();
  const { companionsGoing } = await import('../src/server/hunts.js');
  const read = async (list) => {
    for (let start = 0; start < list.length; start += 40) {
      const batch = list.slice(start, start + 40);
      const marks = batch.map(() => '?').join(', ');
      for (const row of await select(`SELECT id, class_id, level, xp, class_level, class_xp, points, bonus_points, position, appearance, skin, skills, evolution, professions, core, prefs, met, settlement FROM characters WHERE id IN (${marks})`, batch)) rows.set(row.id, row);
      for (const item of await select(`SELECT character_id AS c, slot, data FROM items WHERE slot IS NOT NULL AND character_id IN (${marks})`, batch)) worn.set(item.c, [...(worn.get(item.c) ?? []), { id: `${worn.get(item.c)?.length ?? 0}`, equippedSlot: item.slot, ...JSON.parse(item.data) }]);
    }
  };
  await read(ids);
  for (let start = 0; start < ids.length; start += 40) {
    const batch = ids.slice(start, start + 40);
    for (const { me, other } of await select(`SELECT a.character_id AS me, b.character_id AS other FROM party_members a JOIN party_members b ON b.party_id = a.party_id AND b.character_id <> a.character_id WHERE a.character_id IN (${batch.map(() => '?').join(', ')})`, batch)) mates.set(me, [...(mates.get(me) ?? []), other]);
  }
  await read([...new Set([...mates.values()].flat())].filter((id) => !rows.has(id)));
  let alone = 0;
  for (const one of chosen) {
    const row = rows.get(one.c);
    if (!row) continue;
    const mode = one.hell ? { hell: true } : one.hard ? { hard: true } : {};
    const again = JSON.parse(one.again ?? '{}');
    const levels = { level: one.level, classLevel: one.class_level };
    const own = { ...engineCharacter(row), ...levels };
    const crew = one.party ? (mates.get(one.c) ?? []).map((id) => rows.get(id)).filter((other) => other && engine.partyFits(one.class_level, other.class_level, plain)) : [];
    // A Przymierze left since cannot be weighed.
    if (one.party && crew.length === 0) { alone += 1; continue; }
    const snap = (other, character, copy) => ({ id: other.id, name: 'x', character, equipped: worn.get(other.id) ?? [], hp: engine.playerCombatant({ character, equipped: worn.get(other.id) ?? [], name: 'x' }, plain).maxHp, windows: {}, trophies: {}, ...(copy ? { copy: true } : { potions: {} }) });
    const mine = snap(row, own, false);
    const share = Math.min(1, one.hp / one.most);
    const party = crew.length > 0 ? { party: { seed: `report:${one.id}`, roster: [{ ...mine, hp: Math.max(1, Math.round(mine.hp * share)) }, ...crew.map((other) => snap(other, engineCharacter(other), true))], encounter: { avoidRare: again.avoidRare === true, seekRare: again.seekRare === true }, ...mode } } : {};
    // As many companions as went, of those hired now.
    const going = crew.length > 0 ? [] : companionsGoing({ row, activity: null }, one.started, true).slice(0, Math.max(0, (one.allies ?? 1) - 1));
    // The poster it set out with, made again from the target it met: the page
    // counted it before the exploration set out.
    const target = one.met_wanted ? JSON.parse(one.met_wanted) : null;
    const poster = target ? targetOf(one, target) : null;
    if (poster && party.party) party.party.encounter.wanted = poster;
    const options = { levels, ...mode, ...(going.length > 0 && { companions: going }), ...(poster && !party.party && { wanted: poster }), ...party };
    gone.push({ party: Boolean(one.party), faint: one.result === 'fainted' });
    jobs.push({
      self: one.c,
      row,
      items: worn.get(one.c) ?? [],
      activity: { region_id: one.area, minutes: one.minutes, seed: `report:${one.id}`, share, avoid_rare: again.avoidRare ? 1 : 0, seek_rare: again.seekRare ? 1 : 0, tracked: null, options: JSON.stringify(options), faint_at: one.result === 'fainted' ? 1 : null, metReal: false, after: true, foe: foe(one), first: one.fights === 1, hell: Boolean(one.hell), poster: Boolean(poster), harsh: Boolean(poster?.harsh), maxThen: one.most, went: one.allies ?? 1, now: crew.length + 1 + going.length, hired: crew.length > 0 ? 0 : companionsGoing({ row, activity: null }, one.started, true).length + 1, times: target ? target.hp / hpOfTarget(one, poster) : null },
    });
  }
  console.log(`  ważone: ${jobs.length}, w tym każda przegrana; bez Przymierza, z którym poszły: ${some(alone)}`);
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
