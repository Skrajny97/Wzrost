// How dangerous the explorations are for the live game's characters, by
// difficulty and place (the author, 27.12.2026: „bez problemu robię
// Piekielne wyprawy na najwyższy dostępny dla mnie region, mimo że nie mam
// jakiejś super najlepszej postaci”). First what they went on in the last
// day and how it ended; then each of them, with the gear, the companions and
// the potions of its last exploration, plays the highest place open to it
// (`najwyższa`), the one that holds its level (`własna`) and the one below
// that (`niższa`), with the game's numbers and with those of
// tools/risk-census.json: `k` makes every creature so many times stronger, in
// its blows and its HP, `hard` and `hell` stand in for balance.challenge's,
// `only` the difficulties to play, `alone` without the companions too, and
// `since` leaves out the explorations begun before it (a release), `from` the characters
// below that level. Its strength among those of its levels is told by how
// many times stronger creatures of the usual difficulty it stands in the
// place of its level, four hours, half of the time.
// Takes nothing but SELECT. The repository and its logs are public: only
// sums over at least LEAST characters or explorations, no name, no id. An
// error is told by its place in the code alone.
// Run by .github/workflows/evening-census.yml (what: risk).
import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';

import * as engine from '../src/engine/index.js';
import { content } from '../src/server/content.js';
import { readFeatures } from '../src/server/features.js';
import { engineCharacter } from '../src/server/characters.js';
import { keptWeek } from '../src/server/weeks.js';
import { varsOf } from './legal-pages.mjs';

const LEAST = 8;
const DAY = 24 * 3600000;
const BANDS = [[30, 64], [65, 99], [100, 149], [150, 219], [220, 999]];
const PLACES = ['najwyższa', 'własna', 'niższa'];
const DIFFS = [['zwykła', false], ['Trudna', true], ['Piekielna', 'hell']];
function stop(error) {
  const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
  console.log(`stopped: ${error?.name ?? 'error'} at ${places.slice(0, 5).join(', ') || 'an unknown place'}`);
  process.exit(1);
}
readFeatures(varsOf());
const plain = content();
const { sets, smooth = null, since, from = 0, curve = null, trips = 4, minutes: LENGTHS = [60, 240, 480] } = JSON.parse(readFileSync(new URL(process.env.RISK_PLAN || 'risk-census.json', import.meta.url), 'utf8'));
const stronger = (k, blow = k) => (one) => ({ ...one, hpFactor: one.hpFactor * k, attack: { ...one.attack, damageFactor: one.attack.damageFactor * blow } });
// The lowest level a creature is met at, by its lands.
const metFrom = new Map();
for (const area of plain.areas) {
  const met = [...(area.encounters ?? []), ...(area.tough ?? [])].flatMap(({ monsters }) => monsters);
  for (const id of [...met, area.elite, area.champion].filter(Boolean)) metFrom.set(id, Math.min(area.minLevel, metFrom.get(id) ?? Infinity));
}
// How strong the creatures of a land are: the middle of the HP and the blows of its average
// fight, at its level.
const blowOf = ({ damage, min, max }) => { const n = damage ?? [min, max]; return Array.isArray(n) ? (n[0] + n[1]) / 2 : n; };
function strengthOf(area) {
  const sum = { hp: 0, blow: 0, weight: 0 };
  for (const { monsters, weight } of area.encounters) {
    sum.weight += weight;
    for (const id of monsters) {
      const one = engine.monsterCombatant({ monsterId: id, level: area.maxLevel, id: 'e', name: id }, plain);
      sum.hp += weight * one.maxHp;
      sum.blow += weight * one.damageScale * blowOf(one.weapon);
    }
  }
  return Math.sqrt((sum.hp / sum.weight) * (sum.blow / sum.weight));
}
// `lands`: each land's strength from a curve of points ([[level, strength], ...], straight between
// them on the logarithm's scale, the ends' own beyond them), as how many times stronger each of
// its creatures gets, HP and blow alike; one of several lands takes their middle.
const onCurve = (points, level) => {
  const at = points.findIndex(([one]) => one >= level);
  if (at <= 0) return points.at(at)[1];
  const [[from, low], [to, high]] = [points[at - 1], points[at]];
  return Math.exp(Math.log(low) + ((Math.log(high) - Math.log(low)) * (level - from)) / (to - from));
};
function factorsOf(points) {
  const found = new Map();
  for (const area of plain.areas.filter((one) => !one.safe && one.maxLevel >= points[0][0])) {
    const k = Math.log(onCurve(points, area.maxLevel) / strengthOf(area));
    const met = [...(area.encounters ?? []), ...(area.tough ?? [])].flatMap(({ monsters }) => monsters);
    for (const id of new Set([...met, area.elite, area.champion].filter((one) => typeof one === 'string'))) found.set(id, [...(found.get(id) ?? []), k]);
  }
  return new Map([...found].map(([id, ks]) => [id, Math.exp(ks.reduce((sum, k) => sum + k, 0) / ks.length)]));
}
// `creatures`: each one's own times stronger, its HP and its blow apart.
function gameWith({ k = 1, hard = {}, hell = {}, ramp = null, lands = null, creatures: own = null }) {
  const { balance, monstersById } = plain;
  // `ramp`: from ×1 in the lands of the level `from` to ×k in those of `to` and above.
  const factors = lands && factorsOf(lands);
  const kOf = (id) => (factors ? (factors.get(id) ?? 1) : ramp ? 1 + (ramp.k - 1) * Math.min(1, Math.max(0, ((metFrom.get(id) ?? 0) - ramp.from) / (ramp.to - ramp.from))) : k);
  const creatures = own ? { monstersById: Object.fromEntries(Object.entries(monstersById).map(([id, one]) => [id, one.attack && own[id] ? stronger(...own[id])(one) : one])) } : k === 1 && !ramp && !lands ? {} : { monstersById: Object.fromEntries(Object.entries(monstersById).map(([id, one]) => [id, one.attack ? stronger(kOf(id))(one) : one])) };
  return { ...plain, ...creatures, balance: { ...balance, challenge: { ...balance.challenge, hard: { ...balance.challenge.hard, ...hard }, hell: { ...balance.challenge.hell, ...hell } } } };
}
const games = sets.map((set) => gameWith(set));
const SMOOTH = [['zwykła', 0, false], ['Trudna', 0, true], ['Trudna −10', 2, true], ['Piekielna', 0, 'hell'], ['−10', 2, 'hell'], ['−20', 4, 'hell'], ['−30', 6, 'hell']];
const curves = smooth ? smooth.map((set) => gameWith(set)) : [];
function placesOf(character) {
  const open = plain.areas.filter((area) => !area.safe && engine.areaOpenFor(area, character.classLevel, null, plain));
  const own = open.findIndex((area) => area.maxLevel >= character.level);
  return { open, najwyższa: open.at(-1) ?? null, własna: open[own] ?? null, niższa: own > 0 ? open[own - 1] : null };
}

// One character: its trips, by set, place, difficulty, length and company.
function play({ self, row, items: worn, activity, real: chosen }) {
  const options = JSON.parse(activity.options ?? '{}');
  const trip = options.party?.seed && options.party.roster?.length > 1 ? options.party : null;
  const me = trip && trip.roster.find((one) => one.id === self);
  if (options.party && !me) return null;
  const character = me ? me.character : engineCharacter(row);
  if (character.level < from) return null;
  const items = me ? me.equipped : worn;
  // A trip's places and creatures go by its leader's level.
  const lead = trip ? trip.roster[0].character : character;
  const places = placesOf(lead);
  if (!places.własna || !places.najwyższa) return null;
  const companions = trip ? [] : (options.companions ?? []);
  const { potions = {}, healBelow, trophies = {} } = me ?? options;
  const encounter = trip?.encounter ?? {};
  const input = {
    character, equipped: items, name: 'x', potions, healBelow, week: keptWeek(options), buffs: options.buffs ?? {}, trophies,
    meal: options.meal ?? null, sign: options.sign ?? 0, banner: options.banner ?? 0, seat: options.seat ?? null,
    ...(trip && { roster: trip.roster, self, tracked: encounter.tracked ?? [], unknown: encounter.unknown ?? [], met: encounter.met ?? [] }),
  };
  const hp = engine.playerCombatant({ character, equipped: items, name: 'x' }, plain).maxHp;
  const go = (game, area, minutes, hard, company, times, tag) => {
    const sum = { all: 0, lost: 0, hp: 0, xp: 0, fights: 0 };
    for (let turn = 0; turn < times; turn++) {
      const hunt = engine.simulateHunt({ ...input, hp, areaId: area.id, minutes, hard, companions: company, brief: true, seed: `risk:${tag}:${turn}:${activity.seed}`, ...(trip && { lootSeed: `risk-loot:${turn}` }) }, game);
      const lost = hunt.result === 'fainted';
      sum.all += 1;
      sum.lost += lost ? 1 : 0;
      sum.hp += lost ? 0 : hunt.hpEnd / hunt.maxHp;
      sum.xp += hunt.xp ?? 0;
      sum.fights += hunt.fights.length;
    }
    return sum;
  };
  // How many times stronger creatures it stands (its blows and HP alike).
  let [low, high] = [0.25, 32];
  for (let step = 0; step < (smooth ? 0 : 7); step++) {
    const middle = Math.sqrt(low * high);
    if (go(gameWith({ k: middle }), places.własna, 240, false, companions, 6, 'hold').lost >= 3) high = middle; else low = middle;
  }
  // Each curve of `smooth` on the lands the character has: the highest, and those two, four and
  // six lands (10, 20 and 30 levels) below.
  if (smooth) {
    const cells = curves.map((game) => SMOOTH.map(([, below, hard]) => {
      const area = places.open.at(-1 - below);
      return area ? go(game, area, 240, hard, companions, trips, `smooth:${below}`) : null;
    }));
    // What the exploration they really chose brings an hour, against the usual hour of their level.
    const hour = engine.xpPerHour(character.level, plain);
    const area = plain.areasById[chosen.area];
    const went = area && !area.safe ? go(plain, area, chosen.minutes, chosen.hard, companions, trips, 'went') : null;
    return { level: lead.level, own: character.level, party: Boolean(trip), size: trip ? trip.roster.length : 0, with: companions.length, cells, hour, went: went && { hard: chosen.hard, lost: went.lost / went.all, xp: went.xp / went.all / (chosen.minutes / 60) / hour } };
  }
  const rows = [];
  for (const [index, set] of sets.entries()) {
    if (set.party && !trip) continue;
    for (const [place, area] of Object.entries(places).filter(([one]) => one !== 'open')) {
      if (!area || (index > 0 && place === 'niższa' && !set.hard && !set.hell)) continue;
      if (place === 'własna' && area === places.najwyższa) { continue; }
      for (const [name, hard] of DIFFS.filter(([one]) => !set.only || set.only.includes(one))) {
        for (const minutes of LENGTHS) {
          for (const company of set.alone && !trip ? [companions, []] : [companions]) {
            if (company !== companions && companions.length === 0) continue;
            rows.push({ set: set.name, place, name, minutes, company: trip ? 'z Przymierzem' : company.length > 0 ? 'z towarzyszami' : 'samotnie', ...go(games[index], area, minutes, hard, company, trips, `${place}:${minutes}`) });
          }
        }
      }
    }
  }
  return { level: lead.level, party: Boolean(trip), size: trip ? trip.roster.length : 0, stands: Math.sqrt(low * high), power: Math.sqrt(low * high) * strengthOf(places.własna), top: places.najwyższa.maxLevel, with: companions.length, form: character.evolution ?? null, one: places.najwyższa === places.własna, rows };
}

if (!isMainThread) {
  parentPort.on('message', (one) => {
    try {
      parentPort.postMessage({ found: play(one) });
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
  const under = await select(
    `SELECT a.character_id, a.region_id, a.minutes, a.started_at, a.seed, a.options, r.faint_at
     FROM activities a JOIN hunt_runs r ON r.character_id = a.character_id AND r.seed = a.seed WHERE a.kind = 'hunt' AND a.started_at > ?`,
    [since ? Date.parse(since) : Date.now() - 2 * DAY],
  );
  const jobs = [];
  const real = [];
  const parties = new Set();
  for (let start = 0; start < under.length; start += 40) {
    const batch = under.slice(start, start + 40);
    const ids = batch.map((one) => one.character_id);
    const marks = ids.map(() => '?').join(', ');
    const rows = new Map((await select(`SELECT id, class_id, level, xp, class_level, class_xp, points, bonus_points, position, appearance, skin, skills, evolution, professions, core, prefs, met FROM characters WHERE id IN (${marks})`, ids)).map((row) => [row.id, row]));
    const worn = await select(`SELECT character_id AS c, slot, data FROM items WHERE slot IS NOT NULL AND character_id IN (${marks})`, ids);
    for (const one of batch) {
      const row = rows.get(one.character_id);
      if (!row || row.level < (smooth ? 11 : BANDS[0][0])) continue;
      const items = worn.filter((item) => item.c === one.character_id).map((item, index) => ({ id: `${index}`, equippedSlot: item.slot, ...JSON.parse(item.data) }));
      const options = JSON.parse(one.options ?? '{}');
      const character = engineCharacter({ ...row, id: 0 });
      const places = placesOf(character);
      const area = plain.areasById[one.region_id];
      const party = options.party?.roster?.length > 1;
      const hard = (options.party ?? options).hell === true ? 'Piekielna' : (options.party ?? options).hard === true ? 'Trudna' : 'zwykła';
      if (area && !options.quarry) {
        const place = area === places.najwyższa ? 'najwyższa' : area.maxLevel >= row.level ? 'własna albo wyższa' : area === places.niższa ? 'niższa' : 'jeszcze niższa';
        real.push({ level: row.level, hard, place, minutes: one.minutes, party, with: options.companions?.length ?? 0, faint: one.faint_at !== null });
      }
      // Each member of a trip has its own row: the trip once.
      if (options.quarry || (options.party?.seed && parties.has(options.party.seed))) continue;
      if (options.party?.seed) parties.add(options.party.seed);
      jobs.push({ self: one.character_id, row: { ...row, id: 0 }, items, activity: { seed: one.seed, options: one.options }, real: { area: one.region_id, minutes: one.minutes, hard: hard === 'Piekielna' ? 'hell' : hard === 'Trudna' } });
    }
  }
  const count = (n) => (n > 0 && n < 3 ? '<3' : `${n}`);
  const percent = (value) => `${(100 * value).toFixed(0)}%`;
  const mean = (list, of) => list.reduce((sum, one) => sum + of(one), 0) / list.length;
  const bandName = ([from, to]) => `${from}–${to > 900 ? '' : to}`;
  console.log(`== Ostatnie wyprawy postaci od ${BANDS[0][0]}. poziomu, ${since ? `od ${since}` : 'z dwóch dób'}: ${real.length}`);
  for (const band of [[30, 999], ...BANDS]) {
    const own = real.filter((one) => one.level >= band[0] && one.level <= band[1]);
    if (own.length < LEAST) { console.log(`  ${bandName(band)}: za mało`); continue; }
    const share = (test) => { const n = own.filter(test).length; return n >= 3 ? percent(n / own.length) : n > 0 ? '<3' : '0%'; };
    console.log(`  ${bandName(band)}: ${own.length} wypraw; Przymierze ${share((one) => one.party)}, z towarzyszami ${share((one) => one.with > 0)}, samotnie ${share((one) => !one.party && one.with === 0)}; do 1 h ${share((one) => one.minutes <= 60)}, od 8 h ${share((one) => one.minutes >= 480)}`);
    for (const [name] of DIFFS) {
      const some = own.filter((one) => one.hard === name);
      const parts = ['najwyższa', 'własna albo wyższa', 'niższa', 'jeszcze niższa'].map((place) => { const list = some.filter((one) => one.place === place); return `${place} ${count(list.length)}${list.length >= LEAST ? ` (przegrane ${count(list.filter((one) => one.faint).length)})` : ''}`; });
      console.log(`    ${name.padEnd(9)} ${count(some.length).padStart(3)}: ${parts.join(', ')}`);
    }
  }

  const results = [];
  const wrong = new Map();
  const wait = [...jobs];
  const crew = Array.from({ length: Math.min(4, availableParallelism()) }, () => new Worker(new URL(import.meta.url)));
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
  for (const [place, n] of wrong) console.log(`  nie policzone: ${count(n)} (${place})`);
  // How many times stronger creatures those near each level of `curve` stand (an eighth of it
  // to either side, the nearer the more), so that the creatures can follow it without steps.
  for (const party of curve ? [false, true] : []) {
    console.log(`== Ile razy silniejsze stwory wytrzymują, ${party ? 'w Przymierzu' : 'bez Przymierza'}, poziom po poziomie (środek; słabsza ćwiartka; ilu)`);
    for (const level of curve) {
      const near = results.filter((one) => one.party === party).map((one) => ({ ...one, weight: Math.max(0, 1 - Math.abs(one.level - level) / (0.12 * level)) })).filter((one) => one.weight > 0);
      if (near.length < LEAST) { console.log(`  ${level}: za mało`); continue; }
      const whole = near.reduce((sum, one) => sum + one.weight, 0);
      const share = (part) => { let sum = 0; for (const one of [...near].sort((a, b) => a.stands - b.stands)) { sum += one.weight; if (sum >= part * whole) return one.stands; } return near.at(-1).stands; };
      const middle = (of) => Math.exp(near.reduce((sum, one) => sum + one.weight * Math.log(of(one)), 0) / whole);
      console.log(`  ${level}: ×${middle((one) => one.stands).toFixed(2)}; ×${share(0.25).toFixed(2)}; ${near.length}; siła ${middle((one) => one.power).toFixed(0)}; najwyższa kraina ${middle((one) => one.top).toFixed(0)}`);
    }
  }
  if (smooth) {
    // Experience an hour with companions and in a Przymierze (the author, 29.12.2026: „czy z
    // towarzyszami jest więcej expa niż z przymierzem?”): in the same place and difficulty, and
    // of the exploration each really chose; 1 is the usual hour of the character's level.
    for (const [low, high] of [[30, 59], [60, 99], [100, 199], [200, 999], [30, 999]]) {
      const line = [false, true].map((party) => {
        const own = results.filter((one) => one.party === party && one.level >= low && one.level <= high && (party || one.with > 0));
        const at = (cell, set) => { const list = own.filter((one) => one.cells[set]?.[cell]); return list.length >= LEAST ? mean(list, (one) => one.cells[set][cell].xp / one.cells[set][cell].all / 4 / one.hour).toFixed(2) : '-'; };
        const went = own.filter((one) => one.went);
        const share = (hard) => `${Math.round(100 * mean(went, (one) => (one.went.hard === hard ? 1 : 0)))}%`;
        return `${party ? 'w Przymierzu' : 'z towarzyszami'} (${own.length}): ta sama najwyższa kraina ${[0, 1, 3].map((cell) => at(cell, 0)).join(' / ')}, po zmianie ${[0, 1, 3].map((cell) => at(cell, 1)).join(' / ')}; naprawdę wybrane ${went.length >= LEAST ? `${mean(went, (one) => one.went.xp).toFixed(2)}, zwykła ${share(false)}, Trudna ${share(true)}, Piekielna ${share('hell')}` : '-'}`;
      });
      console.log(`== Doświadczenie na godzinę, poziomy ${low}–${high > 900 ? '' : high} (zwykła / Trudna / Piekielna)\n  ${line.join('\n  ')}`);
    }
    // By narrower bands of levels: explorations lost of 100, and the best experience of an
    // exploration among the cells (a lost one gives none) against that of the first curve.
    for (const party of [false, true]) {
      const steps = [[11, 15], [16, 20], [21, 25], [26, 29], [30, 39], [40, 49], [50, 59], [60, 69], [70, 84], [85, 99], [100, 124], [125, 199], ...(party ? [[200, 239], [240, 269], [270, 999]] : [[200, 249], [250, 999], [200, 999]])];
      console.log(`== Gładka krzywa, 4 h, ${party ? 'w Przymierzu' : 'bez Przymierza'}: przegrane ze 100; ${SMOOTH.map(([name]) => name).join(' / ')}; doświadczenie najlepszej wyprawy`);
      for (const band of steps) {
        const own = results.filter((one) => one.party === party && one.level >= band[0] && one.level <= band[1]);
        if (own.length < LEAST) { console.log(`  ${bandName(band)}: za mało`); continue; }
        const lost = (one, set, cell) => (one.cells[set][cell] ? one.cells[set][cell].lost / one.cells[set][cell].all : null);
        const weaker = [...own].sort((a, b) => lost(b, 0, 3) - lost(a, 0, 3)).slice(0, Math.ceil(own.length / 2));
        const best = (one, set) => Math.max(...one.cells[set].filter(Boolean).map((cell) => (cell.xp / cell.all) * (1 - cell.lost / cell.all)));
        console.log(`  Poziomy ${bandName(band)}: ${own.length}`);
        for (const [set, { name }] of smooth.entries()) {
          const cells = (crowd) => SMOOTH.map((_, cell) => { const list = crowd.map((one) => lost(one, set, cell)).filter((one) => one !== null); return list.length >= LEAST ? `${Math.round(100 * mean(list, (one) => one))}` : '-'; }).join(' / ');
          const pace = own.filter((one) => best(one, 0) > 0 && best(one, set) > 0);
          console.log(`    ${name.padEnd(12)} ${cells(own)}${weaker.length >= LEAST ? `; słabsza połowa ${cells(weaker)}` : ''}; XP ×${pace.length >= LEAST ? Math.exp(mean(pace, (one) => Math.log(best(one, set) / best(one, 0)))).toFixed(2) : '-'}`);
        }
      }
    }
    return;
  }
  for (const party of [false, true]) {
  console.log(`== Te same postacie, każda na swoich krainach: ${results.filter((one) => one.party === party).length} (${party ? 'z Przymierzem, w składzie, w którym poszły' : 'bez Przymierza'}); przegrane ze 100, w nawiasie HP tych, które wróciły`);
  for (const band of BANDS) {
    const own = results.filter((one) => one.party === party && one.level >= band[0] && one.level <= band[1]).sort((a, b) => a.stands - b.stands);
    if (own.length < LEAST) { console.log(`  ${bandName(band)}: za mało`); continue; }
    const cut = Math.floor(own.length / 4);
    const crowds = [['wszystkie', own], ...(cut >= LEAST ? [['najsłabsza ćwiartka', own.slice(0, cut)], ['środkowa połowa', own.slice(cut, own.length - cut)], ['najsilniejsza ćwiartka', own.slice(-cut)]] : own.length >= 2 * LEAST ? [['słabsza połowa', own.slice(0, own.length >> 1)], ['silniejsza połowa', own.slice(own.length >> 1)]] : [])];
    console.log(`  Poziomy ${bandName(band)}: ${own.length} postaci, najwyższa kraina to własna u ${percent(mean(own, (one) => (one.one ? 1 : 0)))}`);
    for (const [title, crowd] of crowds) {
      console.log(`   ${title} (${crowd.length}): ${party ? `w składzie ${mean(crowd, (one) => one.size).toFixed(1)}` : `towarzyszy ${mean(crowd, (one) => one.with).toFixed(1)}`}, wytrzymuje stwory ×${Math.exp(mean(crowd, (one) => Math.log(one.stands))).toFixed(1)} (w ćwiartkach ×${crowd[Math.floor(crowd.length / 4)].stands.toFixed(1)}, ×${crowd[Math.floor(crowd.length / 2)].stands.toFixed(1)}, ×${crowd[Math.floor((3 * crowd.length) / 4)].stands.toFixed(1)})`);
      // The highest place counts as its own too, where they are one.
      const cell = (set, name, place, minutes, company) => {
        const list = crowd.flatMap((one) => one.rows.filter((line) => line.set === set && line.company === company && line.name === name && line.minutes === minutes && (line.place === place || (place === 'własna' && one.one && line.place === 'najwyższa'))));
        if (list.length < LEAST) return null;
        const sum = (key) => list.reduce((total, one) => total + one[key], 0);
        return { lost: sum('lost') / sum('all'), hp: sum('hp') / Math.max(1, sum('all') - sum('lost')), xp: sum('xp') / sum('all') };
      };
      const ours = sets.filter((set) => party || !set.party);
      const [swept, whole] = [ours.filter((set) => set.only?.length === 1), ours.filter((set) => set.only?.length !== 1)];
      if (swept.length > 0) console.log(`     stwory zwykłej mocniejsze: ${' '.repeat(16)}${ours.filter((set) => !set.hard && !set.hell && (set.only || !set.k)).map((set) => set.name.padStart(5)).join('')}`);
      for (const company of swept.length > 0 ? (party ? ['z Przymierzem'] : ['z towarzyszami', 'samotnie']) : []) {
        for (const place of ['własna', 'najwyższa']) {
          for (const minutes of LENGTHS) {
            const cells = ours.filter((set) => !set.hard && !set.hell && (set.only || !set.k)).map((set) => cell(set.name, 'zwykła', place, minutes, company));
            if (cells.some(Boolean)) console.log(`       ${company.padEnd(14)} ${place.padEnd(9)} ${String(minutes / 60).padStart(2)} h ${' '.repeat(12)}${cells.map((one) => (one ? (100 * one.lost).toFixed(0) : '-').padStart(5)).join('')}`);
          }
        }
      }
      for (const { name: set, alone } of whole) {
        for (const company of party ? ['z Przymierzem'] : alone ? ['z towarzyszami', 'samotnie'] : ['z towarzyszami']) {
          for (const place of PLACES) {
            const cells = DIFFS.map(([name]) => LENGTHS.map((minutes) => cell(set, name, place, minutes, company)));
            if (!cells.flat().some(Boolean)) continue;
            console.log(`     ${set.padEnd(18)} ${company === 'samotnie' ? 'samotnie ' : ''}${place.padEnd(9)} | ${cells.map((line, index) => `${DIFFS[index][0]} ${line.map((one) => (one ? `${(100 * one.lost).toFixed(0)} (${(100 * one.hp).toFixed(0)}) xp${(one.xp / 1000).toFixed(1)}` : '-')).join(' / ')}`).join(' | ')}`);
          }
        }
      }
    }
  }
  }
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
