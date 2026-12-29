// What the horses above the Rumak would give the live game's characters on
// their explorations (the author, 29.12.2026: „wierzchowiec bojowy […] da
// jakiś bonus do obrażeń i ich redukcji”, „Wszechstronny daje obydwa bonusy,
// ale w mniejszym stopniu”; DECISIONS.md, „Trzy nowe wierzchowce w Stajni”).
//
// Every character of the level `from` or above, and for comparison of the
// level `compared` or above, with an exploration under way
// (tools/risk-census.mjs), in its gear and with the companions, the echoes and
// the potions it took on it, plays the highest place open to it (`najwyższa`),
// the one that holds its level (`własna`) and the one below that (`niższa`), on
// every difficulty, and the place and difficulty it really chose (`wybrana`),
// `minutes` long, with each of the plan's `bonuses`: so many percent more
// damage and as many less taken, for itself alone. The same draws for every
// bonus. It plays them over and over, everybody as many times, for `budget`
// minutes in all.
//
// Printed, by bands of levels, without a bonus and with each:
//   - explorations lost of 100;
//   - what a real hour brings on a horse that makes the journey `shorter`
//     shorter, as the Rumak and those above it do: the experience, where 1 is
//     the usual hour of the character's level, and the gold. A lost
//     exploration brings neither and takes the experience a defeat takes, less
//     with the character's Kapliczka;
//   - the same for each on the difficulty best for it, which a stronger one
//     may change for a harder: picked on one half of the explorations and
//     counted on the other, so that a lucky one does not pass for a good one;
//   - the lost ones by class and by whom one goes with.
//
// It needs the engine that knows `riding` (src/engine/combatant.js and
// src/engine/combat.js) and says so without it. Takes nothing but SELECT.
// The repository and its logs are public: only sums over at least LEAST
// characters, no name, no id. An error is told by its place in the code alone.
// `MADE_UP=40 node tools/mount-census.mjs`: as many made-up characters instead
// of the live ones, without the database (`BUDGET=0.5`: half a minute).
import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

import * as engine from '../src/engine/index.js';
import { content } from '../src/server/content.js';
import { readFeatures } from '../src/server/features.js';
import { engineCharacter } from '../src/server/characters.js';
import { keptWeek } from '../src/server/weeks.js';
import { bestPlayerOf, companionsOf, playerOf, roadKit } from './difficulty-sim.mjs';
import { varsOf } from './legal-pages.mjs';

const LEAST = 8;
const BANDS = [[200, 249], [250, 299], [300, 999]];
const PLACES = ['najwyższa', 'własna', 'niższa'];
const CHOSEN = 'wybrana';
const DIFFS = [['zwykła', false], ['Trudna', true], ['Piekielna', 'hell']];
function stop(error) {
  const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
  console.log(`stopped: ${error?.name ?? 'error'}${error?.said ? ` (${error.message})` : ''} at ${places.slice(0, 5).join(', ') || 'an unknown place'}`);
  process.exit(1);
}
const { since, from, compared, minutes, bonuses, shorter, budget } = JSON.parse(readFileSync(new URL(process.env.MOUNT_PLAN || 'mount-census.json', import.meta.url), 'utf8'));
readFeatures(varsOf());
const game = content();

function placesOf(character) {
  const open = game.areas.filter((area) => !area.safe && engine.areaOpenFor(area, character.classLevel, null, game));
  const own = open.findIndex((area) => area.maxLevel >= character.level);
  return { najwyższa: open.at(-1) ?? null, własna: open[own] ?? null, niższa: own > 0 ? open[own - 1] : null };
}

// One character ready to go: `go(cell, bonus, turn)`, one exploration of it.
function rider({ character, equipped, xp, camp, self, seed, options, chosen }) {
  const trip = options.party?.seed && options.party.roster?.length > 1 ? options.party : null;
  const me = trip ? trip.roster.find((one) => one.id === self) : { character, equipped, ...options };
  if (!me) return null;
  // A trip's places and creatures go by its leader's level.
  const lead = trip ? trip.roster[0].character : character;
  const places = placesOf(lead);
  if (!places.własna || !places.najwyższa) return null;
  const companions = trip ? [] : (options.companions ?? []);
  const { potions = {}, healBelow, trophies = {} } = me;
  const encounter = trip?.encounter ?? {};
  const plain = {
    character: me.character, equipped: me.equipped, name: 'x', potions, healBelow, week: keptWeek(options), buffs: options.buffs ?? {}, trophies, companions,
    meal: options.meal ?? null, sign: options.sign ?? 0, banner: options.banner ?? 0, seat: options.seat ?? null, minutes, brief: true,
    hp: engine.playerCombatant({ character: me.character, equipped: me.equipped, name: 'x' }, game).maxHp,
    ...(trip && { roster: trip.roster, self, tracked: encounter.tracked ?? [], unknown: encounter.unknown ?? [], met: encounter.met ?? [] }),
  };
  const inputs = bonuses.map((bonus) => {
    if (bonus === 0) return plain;
    const mounted = { ...me.character, riding: { id: 'war', damage: bonus / 100, taken: bonus / 100 } };
    return { ...plain, character: mounted, ...(trip && { roster: trip.roster.map((one) => (one === me ? { ...one, character: mounted } : one)) }) };
  });
  // The highest place counts as its own too, where they are one.
  const cells = PLACES.filter((place) => places[place] && !(place === 'własna' && places.własna === places.najwyższa)).flatMap((place) => DIFFS.map(([name, hard]) => ({ place, name, hard, area: places[place].id })));
  if (chosen && game.areasById[chosen.area] && !game.areasById[chosen.area].safe) cells.push({ place: CHOSEN, name: DIFFS.find(([, hard]) => hard === chosen.hard)[0], hard: chosen.hard, area: chosen.area });
  const penalty = engine.faintPenalty(me.character.level, xp ?? 0, game, engine.faintShare(engine.campLevels(camp ?? {}, Date.now(), game), game));
  return {
    who: { classId: me.character.classId, level: lead.level, size: trip ? trip.roster.length : 0, with: companions.length, one: places.własna === places.najwyższa, hour: engine.xpPerHour(me.character.level, game), penalty, cells: cells.map(({ place, name }) => ({ place, name })) },
    go({ hard, area }, index, turn) {
      const hunt = engine.simulateHunt({ ...inputs[index], areaId: area, hard, seed: `mount:${area}:${turn}:${seed}`, ...(trip && { lootSeed: `mount-loot:${turn}` }) }, game);
      return hunt.result === 'fainted' ? [1, 0, 0] : [0, hunt.xp, hunt.gold];
    },
    cells,
  };
}

if (!isMainThread) {
  const riders = new Map();
  parentPort.on('message', ({ job, turn }) => {
    try {
      if (!riders.has(job)) riders.set(job, rider(workerData[job]));
      const one = riders.get(job);
      // By cell and bonus: [lost, experience, gold].
      parentPort.postMessage({ job, turn, who: one?.who ?? null, went: one ? one.cells.map((cell) => bonuses.map((_, index) => one.go(cell, index, turn))) : null });
    } catch (error) {
      const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
      parentPort.postMessage({ job, turn, wrong: `${error?.name}:${places[0] ?? ''}` });
    }
  });
} else {
  process.on('uncaughtException', stop);
  process.on('unhandledRejection', stop);
  await main();
}

async function main() {
  // The engine of the branch has to know the mounts, or every bonus is none.
  const bare = { classId: 'warrior', level: 200, classLevel: 200, points: {}, position: 'front' };
  const unit = (character) => engine.playerCombatant({ character, equipped: [], name: 'x' }, game);
  const [plain, riding] = [unit(bare), unit({ ...bare, riding: { id: 'war', damage: 0.1, taken: 0.1 } })];
  if (!(riding.damageScale > plain.damageScale * 1.09) || riding.takes !== 0.9) throw Object.assign(new Error('the engine knows no mounts yet: src/engine/combatant.js and src/engine/combat.js'), { said: true });

  const jobs = process.env.MADE_UP ? madeUp(Number(process.env.MADE_UP)) : await liveOnes();
  const until = Date.now() + Number(process.env.BUDGET ?? budget) * 60000;
  // Round after round, everybody once in each, till the time is over.
  const found = new Map();
  const wrong = new Map();
  let [next, turn, open] = [0, 0, jobs.length > 0];
  const deal = () => {
    if (next === jobs.length) [next, turn] = [0, turn + 1];
    // A round begun is a round done, so that nobody's count is ahead; two at least.
    if (next === 0 && turn >= 2 && Date.now() > until) open = false;
    return open ? { job: next++, turn } : null;
  };
  const crew = Array.from({ length: Math.max(1, Math.min(4, availableParallelism())) }, () => new Worker(new URL(import.meta.url), { workerData: jobs }));
  await Promise.all(
    crew.map(
      (worker) =>
        new Promise((done, fail) => {
          const ask = () => {
            const task = deal();
            if (task) worker.postMessage(task);
            else worker.terminate().then(done);
          };
          worker.on('message', ({ job, turn: at, who, went, wrong: place }) => {
            if (place) wrong.set(place, (wrong.get(place) ?? 0) + 1);
            else if (went) {
              if (!found.has(job)) found.set(job, { ...who, halves: [0, 1].map(() => who.cells.map(() => bonuses.map(() => ({ all: 0, lost: 0, xp: 0, gold: 0 })))) });
              const half = found.get(job).halves[at % 2];
              went.forEach((cell, index) =>
                cell.forEach(([lost, xp, gold], bonus) => {
                  const sum = half[index][bonus];
                  sum.all += 1;
                  sum.lost += lost;
                  sum.xp += xp;
                  sum.gold += gold;
                }),
              );
            }
            ask();
          });
          worker.on('error', fail);
          ask();
        }),
    ),
  );
  const results = [...found.values()];
  const count = (n) => (n > 0 && n < 3 ? '<3' : `${n}`);
  for (const [place, n] of wrong) console.log(`  nie policzone: ${count(n)} (${place})`);
  const chief = results.filter((one) => one.level >= from);
  if (chief.length < LEAST) return console.log(`za mało postaci od ${from}. poziomu: ${count(chief.length)}`);
  tell(chief, results.filter((one) => one.level < from), turn);
}

// `results`: the characters of the level `from` or above; `beside`: those below it, told last for comparison.
function tell(results, beside, turns) {
  const sumOf = (list) => list.reduce((sum, one) => ({ all: sum.all + one.all, lost: sum.lost + one.lost, xp: sum.xp + one.xp, gold: sum.gold + one.gold }), { all: 0, lost: 0, xp: 0, gold: 0 });
  const wholeOf = (one, cell, bonus) => sumOf(one.halves.map((half) => half[cell][bonus]));
  // The bands, one joined with the next below while it has too few.
  const bands = [];
  for (const [low, high] of [...BANDS].reverse()) {
    const own = results.filter((one) => one.level >= low && one.level <= high);
    if (bands.length > 0 && bands.at(-1).own.length < LEAST) Object.assign(bands.at(-1), { low, own: [...bands.at(-1).own, ...own] });
    else bands.push({ low, high, own });
  }
  while (bands.length > 1 && bands.at(-1).own.length < LEAST) {
    const last = bands.pop();
    Object.assign(bands.at(-1), { low: last.low, own: [...bands.at(-1).own, ...last.own] });
  }
  bands.reverse();
  const nameOf = ({ low, high }) => `${low}${high > 900 ? '+' : `–${high}`}`;
  const crowds = [...bands.map((band) => ({ title: `Poziomy ${nameOf(band)}`, own: band.own })), ...(bands.length > 1 ? [{ title: `Wszystkie od ${from}. poziomu`, own: results }] : []), ...(beside.length >= LEAST ? [{ title: `Dla porównania poziomy ${compared}–${from - 1}`, own: beside }] : [])];
  const pad = (text) => String(text).padStart(7);
  const signed = bonuses.map((bonus) => pad(bonus === 0 ? 'bez' : `±${bonus}`)).join('');
  // The cells of a character at a place; the highest is its own too, where they are one.
  const cellsAt = (one, place) => one.cells.flatMap((cell, index) => ((place === null && cell.place !== CHOSEN) || cell.place === place || (place === 'własna' && one.one && cell.place === 'najwyższa') ? [index] : []));

  // What an hour brings, the lost ones counted as they are lost.
  const hours = (minutes / 60) * (1 - shorter);
  const KINDS = {
    lost: ({ lost, all }) => (100 * lost) / all,
    xp: ({ xp, lost, all }, one) => (xp - lost * one.penalty) / all / one.hour / hours,
    gold: ({ gold, all }) => gold / all / hours,
  };
  const FORM = { lost: (value) => value.toFixed(1), xp: (value) => value.toFixed(2), gold: (value) => `${Math.round(value)}` };
  const LABELS = { lost: 'przegrane ze 100', xp: 'XP na godzinę', gold: 'złoto na godzinę' };
  // The mean over the characters of `list` ([character, cell]) for each bonus.
  const meansOf = (list, kind) => bonuses.map((_, bonus) => list.reduce((sum, [one, index]) => sum + KINDS[kind](wholeOf(one, index, bonus), one), 0) / list.length);
  const line = (label, values, form) => `    ${label.padEnd(40)}${values.map((value) => pad(form(value))).join('')}`;
  const head = `    ${' '.repeat(40)}${signed}`;
  const cellsOf = (own, place, name = null) => own.flatMap((one) => cellsAt(one, place).filter((index) => name === null || one.cells[index].name === name).map((index) => [one, index]));

  console.log(`== Konie ponad Rumakiem: ${results.length} postaci od ${from}. poziomu, wyprawy ${minutes / 60} h, każde pole po ${turns} razy. „±10” to +10% zadawanych i −10% otrzymywanych obrażeń, tylko dla tego, kto wyrusza (bojowy: ±4, ±6, ±8, ±10; wszechstronny: połowa z tego). Podróż zawsze krótsza o ${Math.round(100 * shorter)}%. XP: 1 to zwykła godzina poziomu postaci; przegrana nic nie daje i zabiera XP jak w grze.`);
  for (const { title, own } of crowds) {
    console.log(`\n  ${title}: ${own.length} postaci, z towarzyszami ${count3(own, (one) => one.with > 0)}, w Przymierzu ${count3(own, (one) => one.size > 1)}\n${head}`);
    for (const place of [...PLACES, CHOSEN]) {
      for (const name of place === CHOSEN ? [null] : DIFFS.map(([each]) => each)) {
        const list = cellsOf(own, place, name);
        if (list.length < LEAST) continue;
        for (const kind of ['lost', 'xp', 'gold']) console.log(line(`${(kind === 'lost' ? (name === null ? 'ta, którą wybrali' : `${place}, ${name}`) : '').padEnd(21)} ${LABELS[kind]}`, meansOf(list, kind), FORM[kind]));
      }
    }
  }

  // Each on the difficulty best for it at `place` (or anywhere), picked on the one half and counted on the other.
  const bestOf = (one, half, place, bonus, kind) => {
    const worth = (side, index) => { const cell = one.halves[side][index][bonus]; return cell.all > 0 ? KINDS[kind](cell, one) : -Infinity; };
    const best = cellsAt(one, place).reduce((top, index) => (top === null || worth(1 - half, index) > worth(1 - half, top) ? index : top), null);
    return best === null ? null : [worth(half, best), one.cells[best].name === 'Piekielna' ? 100 : 0];
  };
  const share = (value) => `${value >= 0 ? '+' : ''}${value.toFixed(1)}%`;
  console.log(`\n== Każdy na najlepszej dla siebie trudności (i o ile więcej niż bez premii)\n${head}`);
  for (const { title, own } of crowds) {
    for (const [place, name] of [['własna', 'własna kraina'], [null, 'gdzie najlepiej']]) {
      const pairs = own.filter((one) => cellsAt(one, place).length > 0).flatMap((one) => [[one, 0], [one, 1]]);
      if (pairs.length < 2 * LEAST) continue;
      console.log(`  ${title}, ${name}`);
      for (const kind of ['xp', 'gold']) {
        const found = bonuses.map((_, bonus) => pairs.map(([one, half]) => bestOf(one, half, place, bonus, kind)).filter((value) => value !== null && Number.isFinite(value[0])));
        const mean = (at) => found.map((list) => list.reduce((sum, value) => sum + value[at], 0) / list.length);
        const values = mean(0);
        console.log(line(LABELS[kind], values, FORM[kind]));
        if (values[0] > 0) console.log(line('  o ile więcej', values.map((value) => 100 * (value / values[0] - 1)), share));
        if (kind === 'xp') console.log(line('  ilu ze 100 wybiera wtedy Piekielną', mean(1), (value) => value.toFixed(0)));
      }
    }
  }

  console.log(`\n== Przegrane ze 100 od ${from}. poziomu, wszystkie krainy i trudności razem\n${head}`);
  const groups = [
    ...game.classes.map((cls) => [cls.name, (one) => one.classId === cls.id]),
    ['samotnie', (one) => one.size <= 1 && one.with === 0], ['z towarzyszami', (one) => one.with > 0], ['w Przymierzu', (one) => one.size > 1],
  ];
  for (const [name, test] of groups) {
    const own = results.filter(test);
    if (own.length < LEAST) console.log(`    ${name}: za mało`);
    else console.log(line(`${name} (${own.length})`, meansOf(own.flatMap((one) => PLACES.flatMap((place) => one.cells.flatMap((cell, index) => (cell.place === place ? [[one, index]] : [])))), 'lost'), FORM.lost));
  }
}

function count3(list, test) {
  const n = list.filter(test).length;
  return n > 0 && n < 3 ? '<3' : `${n}`;
}

// Characters made up: every class at levels from `compared` on, poorer and richer, with companions and alone.
function madeUp(many) {
  const models = ['best', 'realistic', 'best', 'realistic-nocomp'];
  return Array.from({ length: many }, (_, index) => {
    const classId = game.classes[index % game.classes.length].id;
    const level = compared + ((index * 37) % 200);
    const model = models[Math.floor(index / 5) % models.length];
    const { character, equipped, plan } = playerOf(model === 'best' ? 'realistic' : model, classId, level, game, index % 3);
    const best = model === 'best' ? bestPlayerOf(classId, level, game, index % 3) : { character, equipped };
    const { najwyższa: area } = placesOf(best.character);
    return { ...best, xp: engine.xpToNext(level, game) / 2, self: 0, seed: `made-up:${index}`, options: { ...roadKit(plan, null, minutes, game), companions: companionsOf(plan, level, index, game) }, chosen: { area: area.id, hard: [false, true][index % 2] } };
  });
}

// The live ones, as tools/risk-census.mjs reads them.
async function liveOnes() {
  const query = await openDatabase();
  const select = async (sql, params = []) => {
    if (!/^\s*SELECT\b/i.test(sql) || sql.includes(';')) throw new Error('only SELECT');
    return query(sql, params);
  };
  const under = await select(
    `SELECT a.character_id, a.region_id, a.seed, a.options FROM activities a JOIN hunt_runs r ON r.character_id = a.character_id AND r.seed = a.seed
       JOIN characters c ON c.id = a.character_id WHERE a.kind = 'hunt' AND a.started_at > ? AND c.level >= ?`,
    [Date.parse(since), Math.min(from, compared)],
  );
  const jobs = [];
  const parties = new Set();
  for (let start = 0; start < under.length; start += 40) {
    const batch = under.slice(start, start + 40);
    const ids = batch.map((one) => one.character_id);
    const marks = ids.map(() => '?').join(', ');
    const rows = new Map((await select(`SELECT id, class_id, level, xp, class_level, class_xp, points, bonus_points, position, appearance, skin, skills, evolution, professions, core, prefs, met FROM characters WHERE id IN (${marks})`, ids)).map((row) => [row.id, row]));
    const worn = await select(`SELECT character_id AS c, slot, data FROM items WHERE slot IS NOT NULL AND character_id IN (${marks})`, ids);
    const built = await select(`SELECT character_id AS c, building_id, level, started_at, ends_at FROM buildings WHERE character_id IN (${marks})`, ids);
    for (const { character_id: id, region_id: area, seed, options: kept } of batch) {
      const row = rows.get(id);
      const options = JSON.parse(kept ?? '{}');
      // Each member of a trip of before had its own row: the trip once.
      if (!row || options.quarry || (options.party?.seed && parties.has(options.party.seed))) continue;
      if (options.party?.seed) parties.add(options.party.seed);
      const camp = Object.fromEntries(built.filter((one) => one.c === id).map((one) => [one.building_id, { level: one.level, startedAt: one.started_at, endsAt: one.ends_at }]));
      const equipped = worn.filter((item) => item.c === id).map((item, index) => ({ id: `${index}`, equippedSlot: item.slot, ...JSON.parse(item.data) }));
      const { hell, hard } = options.party ?? options;
      jobs.push({ character: engineCharacter({ ...row, id: 0 }), equipped, xp: row.xp, camp, self: id, seed, options, chosen: { area, hard: hell === true ? 'hell' : hard === true } });
    }
  }
  return jobs;
}

async function openDatabase() {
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
