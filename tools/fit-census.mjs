// What the Labirynt Systemu and the Wieża Przymierzy still fit to the one who
// plays, on the live game's own characters (28.12.2026; the author: „Labirynt
// może zależeć nie tyle od siły drużyny co być jakoś proceduralnie generowany
// pod poziom klasy”, „Wieża Przymierzy z kolei mogłaby bez problemu być na
// sztywno ustawiona, tak samo jak Wieża Solo”), and what a strength of their
// own, the same for everyone, would change:
//   labirynt   how far the characters of the last 7 days really came (their
//              reports), how strongly the game fits it to them today
//              (labyrinthFit), and whole days played by their own parties as
//              they are, under today's rules and under each fixed set of
//              fit-census.json: how far they come, how hard the creatures
//              strike and how long the fights last;
//   wieze      where they stand in the Wieża Przymierzy, how many times
//              stronger their helpers make it (towerHelp), and how far each
//              gets from there under today's rules and under each set.
// A set of the Labirynt with `scales` is played with its table so many times
// over, band by band, to see which strength brings the same parties as far
// as today's rules do.
// Takes nothing but SELECT. The repository and its logs are public: only sums
// and middles of groups of at least GROUP characters, no name, no id, nothing
// of one player. An error is told by its place in the code alone.
// Run by .github/workflows/evening-census.yml (what: fit); `--file <sqlite>`
// on a local database, `--part labirynt` or `--part wieze` for one of them.
import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';

import { bestBlessing } from '../src/client/labyrinth-walk.js';
import * as engine from '../src/engine/index.js';
import { engineCharacter } from '../src/server/characters.js';
import { content } from '../src/server/content.js';
import { readFeatures } from '../src/server/features.js';
import { varsOf } from './legal-pages.mjs';

const GROUP = 8;
const HOUR = 3600000;
const DAY = 24 * HOUR;
const option = (name, fallback) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : fallback);
function stop(error) {
  const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
  console.log(`stopped: ${error?.name ?? 'error'} at ${places.slice(0, 5).join(', ') || 'an unknown place'}`);
  process.exit(1);
}
readFeatures(varsOf());
const plain = content();
const setup = JSON.parse(readFileSync(new URL('./fit-census.json', import.meta.url), 'utf8'));

// The Labirynt of a set for a class level: today's, or without the fit and
// with a table of its own by the class level (`table`, [blow, HP] `times`
// over), an elite's and a guardian's blow a part of it (`lone`, by the class
// level), the rest of its rules as in the data or as the set says (`rules`).
const labyrinthOf = (set, classLevel) => {
  if (set.today) return plain;
  // The table as the game would have it: `groups` for the ordinary fights,
  // `lone` for the elites and the guardians.
  if (set.groups) {
    const [groups, lone] = [set.groups, set.lone].map((table) => engine.strengthAt(classLevel, table).map((one) => one * (set.times ?? 1)));
    const part = lone.map((one, index) => one / groups[index]);
    return { ...plain, labyrinth: { ...plain.labyrinth, ...(set.rules ?? {}), fit: undefined, strengthByLevel: [[1, ...groups]], eliteStrength: part, guardianStrength: part } };
  }
  const { eliteStrength, guardianStrength } = { ...plain.labyrinth, ...(set.rules ?? {}) };
  const [blow, hp] = engine.strengthAt(classLevel, set.table).map((one) => one * (set.times ?? 1));
  const [part] = engine.strengthAt(classLevel, set.lone);
  const alone = ([damage, health]) => [damage * part, health];
  return { ...plain, labyrinth: { ...plain.labyrinth, ...(set.rules ?? {}), fit: undefined, strengthByLevel: [[1, blow, hp]], eliteStrength: alone(eliteStrength), guardianStrength: alone(guardianStrength) } };
};
const towerOf = (set) => (set.today ? plain : { ...plain, towers: { ...plain.towers, perFighter: 0, strengthByLevel: { ...plain.towers.strengthByLevel, party: set.party } } });
// A set with `scales` is one set for each of them, its table so many times over.
const labyrinths = setup.labyrinth.flatMap((set) => (set.scales ? set.scales.map((times) => ({ ...set, name: `${set.name} ×${times}`, times })) : [set]));
const towers = setup.tower.map((set) => ({ ...set, game: towerOf(set) }));

const quantile = (list, part) => {
  const sorted = [...list].sort((a, b) => a - b);
  return sorted.length > 0 ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * part))] : NaN;
};
const mean = (list) => list.reduce((sum, one) => sum + one, 0) / list.length;

// The companions who go, as the server picks them (companionsGoing).
const companionsOf = (row) => {
  let hired = [];
  try {
    hired = JSON.parse(row.settlement ?? '{}').companions ?? [];
  } catch {
    // None.
  }
  return hired;
};
const going = (row) => companionsOf(row).filter((one) => !engine.companionStays(one)).slice(0, 2);

// One day of the Labirynt, its rooms picked by a player who reads the board's
// colours (as `colours` of labyrinth-sim.mjs), the blessings as „Idź dalej
// sam” takes them, the merchant's healing when hurt.
function playDay({ character, equipped, companions, day, seed, game, today }) {
  const party = { character, equipped, name: 'x', companions };
  let state = engine.newLabyrinth({ day, charLevel: today ? engine.labyrinthCharLevel(character) : character.classLevel, companions, seed });
  party.fit = today ? engine.labyrinthFit(state, party, game) : 1;
  const rng = engine.createRng(`${seed}:choices`);
  const order = game.labyrinth.walk.blessings.filter((id) => companions.length > 0 || game.labyrinth.blessings.find((one) => one.id === id)?.target !== 'companions');
  const fights = [];
  // What the board shows at each level's entrance: its fights by colour.
  const boards = [];
  for (let step = 0; step < 160 && !state.over; step++) {
    if (state.row < 0 && !state.pending) {
      const seen = { level: state.level, easy: 0, even: 0, deadly: 0 };
      engine.labyrinthMap(state.day, state.level, game).rows.forEach((list, row) => list.forEach((one, room) => {
        const colour = engine.roomDanger({ state, type: one.type, row, room, party, seed: `danger:${seed}` }, game);
        if (colour) seen[colour] += 1;
      }));
      boards.push(seen);
    }
    if (state.pending) {
      if (state.pending.kind === 'merchant') {
        const hurt = Object.values(state.hp).some((share) => share < 0.6);
        const bought = hurt && !state.pending.heal ? engine.buyAtMerchant(state, 'heal', game) : null;
        state = bought ?? engine.leaveMerchant(state) ?? { ...state, pending: null };
      } else state = engine.chooseBlessing(state, bestBlessing(state.pending.choices.map((id) => ({ id })), order));
      continue;
    }
    const map = engine.labyrinthMap(state.day, state.level, game);
    const rooms = engine.reachableRooms(map, state.row, state.room).map((index) => ({ index, type: map.rows[state.row + 1][index].type }));
    if (rooms.length === 0) break;
    const hp = Object.values(state.hp);
    const low = state.hp.me < 0.5 || hp.some((share) => share <= 0) || mean(hp) < 0.55;
    const wish = low ? ['spring', 'merchant', 'altar', 'treasure', 'fight', 'elite', 'guardian'] : ['altar', 'treasure', 'elite', 'fight', 'spring', 'merchant', 'guardian'];
    const healthy = state.hp.me > 0.75;
    const open = rooms.filter((one) => healthy || one.type !== 'elite' || rooms.every((other) => other.type === 'elite'));
    const colour = new Map(rooms.length > 1 ? open.map((one) => [one.index, engine.DANGER_LEVELS.indexOf(engine.roomDanger({ state, type: one.type, row: state.row + 1, room: one.index, party, seed: `danger:${seed}` }, game) ?? 'easy')]) : []);
    const best = Math.min(...open.map((one) => colour.get(one.index) ?? 0));
    const [pick] = open.filter((one) => (colour.get(one.index) ?? 0) === best).sort((x, y) => wish.indexOf(x.type) - wish.indexOf(y.type) || rng.next() - 0.5);
    const level = state.level;
    const done = engine.enterRoom(state, { row: state.row + 1, room: pick.index }, party, `${seed}:${step}`, game);
    if (done.hunt) {
      const [fight] = done.hunt.fights;
      const most = Object.fromEntries(fight.allies.map((one) => [one.id, one.maxHp]));
      const blows = fight.events.filter((event) => String(event.actor).startsWith('e') && event.damage > 0 && most[event.target]).map((event) => event.damage / most[event.target]);
      fights.push({ type: done.type, level, blow: blows.length > 0 ? quantile(blows, 0.5) : null, strikes: fight.events.filter((event) => ['hit', 'crit', 'miss', 'dodge'].includes(event.kind)).length, won: fight.won === true });
    }
    state = done.state;
  }
  return { cleared: state.cleared, fit: party.fit, fights, boards, gains: state.gains };
}

// The strength a character meets today against the creatures' own numbers at
// its class level, [blow, HP]: today's table halfway between its levels times
// its fit, and what a creature grows from there to its class level.
function metToday(character, fit) {
  const rules = plain.labyrinth;
  const half = engine.labyrinthCharLevel(character);
  const [damage, hp] = engine.strengthAt(half, rules.strengthByLevel);
  const at = (level) => {
    const [unit] = engine.encounterCombatants({ members: [{ monsterId: plain.towers.group.reference, level }] }, plain, { outside: true });
    return [((unit.weapon.min + unit.weapon.max) / 2) * unit.damageScale, unit.maxHp];
  };
  const [then, now] = [at(half), at(character.classLevel)];
  return { damage: (fit * damage * then[0]) / now[0], hp: (fit * hp * then[1]) / now[1], single: engine.singleBlows(fit, plain) / fit };
}

function labyrinthJob({ row, items, days }) {
  const character = engineCharacter(row);
  const companions = going(row);
  const power = engine.gearPower(character, items, plain, { bare: true });
  const found = labyrinths.map((set) => {
    const game = labyrinthOf(set, character.classLevel);
    return days.map((day, index) => playDay({ character, equipped: items, companions, day, seed: `fit-census:${index}`, game, today: Boolean(set.today) }));
  });
  const now = labyrinths.findIndex((set) => set.today);
  const fit = now >= 0 ? quantile(found[now].map((one) => one.fit), 0.5) : 1;
  return {
    part: 'labyrinth', classLevel: character.classLevel, level: character.level, classId: character.classId, companions: companions.length, power, fit, met: metToday(character, fit),
    sets: found.map((list) => ({ cleared: list.map((one) => one.cleared), fights: list.flatMap((one) => one.fights), boards: list.flatMap((one) => one.boards), gains: list.map((one) => one.gains) })),
  };
}

// How far a side gets from floor `from` on: the last floor of those in a row
// it wins at least once in 24 fights, REACH floors at most.
const REACH = 90;
function reach(side, from, game) {
  let floor = from;
  for (; floor < from + REACH; floor++) {
    const { allies, enemies } = engine.towerSides({ ...side, floor }, game);
    let won = false;
    for (let n = 0; n < 24 && !won; n++) won = engine.simulateFight({ allies, enemies, rng: engine.createRng(`fit-census:${floor}:${n}`), content: game, trait: null }).won === true;
    if (!won) break;
  }
  return floor - from;
}
function look(side, floor, game) {
  const { allies, enemies } = engine.towerSides({ ...side, floor }, game);
  const most = Object.fromEntries(allies.map((one) => [one.id, one.maxHp]));
  const blows = [];
  const strikes = [];
  let won = 0;
  for (let n = 0; n < 40; n++) {
    const fight = engine.simulateFight({ allies, enemies, rng: engine.createRng(`fit-census-look:${floor}:${n}`), content: game, trait: null, record: n < 8 });
    won += fight.won === true ? 1 : 0;
    if (n >= 8) continue;
    for (const event of fight.events) if (String(event.actor).startsWith('e') && event.damage > 0 && most[event.target]) blows.push(event.damage / most[event.target]);
    strikes.push(fight.events.filter((event) => ['hit', 'crit', 'miss', 'dodge'].includes(event.kind)).length);
  }
  return { won: won / 40, blow: quantile(blows, 0.5), strikes: quantile(strikes, 0.5) };
}
function towerJob({ row, items, partners, best }) {
  const character = engineCharacter(row);
  const ready = companionsOf(row);
  const hired = [...ready.filter((one) => !engine.companionStays(one)), ...ready.filter((one) => engine.companionStays(one))];
  const crew = partners.map((one) => ({ character: engineCharacter(one.row), equipped: one.items, name: 'x' })).filter((one) => engine.partyFits(character.classLevel, one.character.classLevel, plain)).slice(0, 2);
  const ways = {};
  if (crew.length > 0) ways.party = { partners: crew, companions: hired.slice(0, 2 - crew.length) };
  if (hired.length > 0) ways.companions = { partners: [], companions: hired.slice(0, 2) };
  const out = {};
  for (const [way, helpers] of Object.entries(ways)) {
    const side = { character, equipped: items, name: 'x', ...helpers };
    const floor = engine.towerTop(best);
    out[way] = {
      helpers: helpers.partners.length + helpers.companions.length, players: helpers.partners.length, times: engine.towerHelp(side, plain).times, floor,
      sets: towers.map((set) => ({ more: reach(side, floor, set.game), ...look(side, floor, set.game) })),
    };
  }
  return { part: 'tower', classLevel: character.classLevel, level: character.level, best, ways: out };
}

if (!isMainThread) {
  parentPort.on('message', (job) => {
    try {
      parentPort.postMessage({ found: job.part === 'tower' ? towerJob(job) : labyrinthJob(job) });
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

async function main() {
  const query = await openDatabase();
  const select = async (sql, params = []) => {
    if (!/^\s*SELECT\b/i.test(sql) || sql.includes(';')) throw new Error('only SELECT');
    return query(sql, params);
  };
  const part = option('part', 'all');
  const now = Number(option('now', Date.now()));
  const dayOf = (at) => new Date(at + HOUR).toISOString().slice(0, 10);
  const days = setup.days ?? [1, 2, 3].map((back) => dayOf(now - back * DAY));
  const fields = 'id, class_id, level, xp, class_level, class_xp, points, bonus_points, position, appearance, skin, skills, evolution, professions, core, prefs, met, settlement, towers';
  const ids = (await select("SELECT id FROM characters WHERE role = 'player' AND level >= 30 AND seen_at > ? ORDER BY id", [now - 7 * DAY])).map((one) => one.id);
  const crews = new Map();
  for (const { p, c } of await select('SELECT party_id AS p, character_id AS c FROM party_members ORDER BY joined_at, character_id')) crews.set(p, [...(crews.get(p) ?? []), c]);
  const matesOf = new Map([...crews.values()].flatMap((list) => list.map((id) => [id, list.filter((other) => other !== id)])));
  const wanted = [...new Set([...ids, ...ids.flatMap((id) => matesOf.get(id) ?? [])])];
  const people = new Map();
  const came = new Map();
  const tried = new Map();
  const names = plain.labyrinth.levels.map((level) => level.name);
  const guardian = plain.labyrinth.rooms.find((room) => room.id === 'guardian').name;
  for (let start = 0; start < wanted.length; start += 25) {
    const batch = wanted.slice(start, start + 25);
    const marks = batch.map(() => '?').join(', ');
    for (const row of await select(`SELECT ${fields} FROM characters WHERE id IN (${marks})`, batch)) people.set(row.id, { row, items: [] });
    for (const item of await select(`SELECT character_id AS c, slot, data FROM items WHERE slot IS NOT NULL AND character_id IN (${marks})`, batch)) {
      const one = people.get(item.c);
      if (one) one.items.push({ id: `${one.items.length}`, equippedSlot: item.slot, ...JSON.parse(item.data) });
    }
    for (const report of await select(`SELECT character_id AS c, kind, created_at AS at, summary FROM reports WHERE character_id IN (${marks}) AND kind IN ('labyrinth', 'tower') AND created_at > ?`, [...batch, now - 7 * DAY])) {
      const { labyrinth, tower, result } = JSON.parse(report.summary);
      if (labyrinth) {
        const key = `${report.c}:${dayOf(report.at)}`;
        const seen = came.get(key) ?? { c: report.c, cleared: 0 };
        if (labyrinth.typeName === guardian && result === 'success') seen.cleared = Math.max(seen.cleared, names.indexOf(labyrinth.levelName) + 1);
        came.set(key, seen);
      } else if (tower && tower.name === plain.towers.towers.find((one) => one.id === 'party').name) {
        const seen = tried.get(report.c) ?? { tries: 0, won: 0 };
        seen.tries += 1;
        seen.won += result === 'success' ? 1 : 0;
        tried.set(report.c, seen);
      }
    }
  }
  const small = (n) => (n > 0 && n < GROUP ? `<${GROUP}` : String(n));
  // Who really goes into the Wieża Przymierzy, by its reports of 3 days.
  const entries = [];
  if (part !== 'labirynt') {
    for (let start = 0; start < ids.length; start += 25) {
      const batch = ids.slice(start, start + 25);
      entries.push(...await select(`SELECT character_id AS c, json_extract(data, '$.tower.id') AS tower, json_array_length(data, '$.tower.partners') AS partners, json_array_length(data, '$.tower.companions') AS companions, json_extract(data, '$.tower.floor') AS floor, json_extract(data, '$.tower.won') AS won FROM reports WHERE kind = 'tower' AND character_id IN (${batch.map(() => '?').join(', ')}) AND created_at > ?`, [...batch, now - 3 * DAY]));
    }
  }
  console.log(`Postacie od 30. poziomu z ostatnich 7 dni: ${ids.length}; dni Labiryntu w raportach: ${came.size}; mapy dni ${days.join(', ')}`);

  const jobs = [];
  if (part !== 'wieze') for (const id of ids) if (people.has(id)) jobs.push({ part: 'labyrinth', ...people.get(id), row: { ...people.get(id).row, id: 0 }, days });
  if (part !== 'labirynt') {
    for (const id of ids) {
      const one = people.get(id);
      if (!one || one.row.level < plain.unlocksById.towers.level) continue;
      let best = 0;
      try {
        best = JSON.parse(one.row.towers ?? '{}').best?.party ?? 0;
      } catch {
        // None won.
      }
      jobs.push({ part: 'tower', row: { ...one.row, id: 0 }, items: one.items, best, partners: (matesOf.get(id) ?? []).map((other) => people.get(other)).filter(Boolean) });
    }
  }
  const results = [];
  const wrong = new Map();
  const wait = [...jobs];
  const crew = Array.from({ length: Number(option('threads', Math.min(4, availableParallelism()))) }, () => new Worker(new URL(import.meta.url), { argv: process.argv.slice(2) }));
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
  for (const [place, count] of wrong) console.log(`  nie policzone: ${small(count)} (${place})`);

  const BANDS = [[30, 44], [45, 59], [60, 79], [80, 109], [110, 149], [150, 199], [200, 239], [240, 269], [270, 299], [300, 999]];
  const label = ([from, to]) => (to === 999 ? `${from}+` : `${from}–${to}`);
  const inBand = (list, [from, to]) => list.filter((one) => one.classLevel >= from && one.classLevel <= to);
  const number = (value, digits = 2) => (Number.isFinite(value) ? value.toFixed(digits) : '-');
  const quarters = (list, digits = 2) => `${number(quantile(list, 0.25), digits)} / ${number(quantile(list, 0.5), digits)} / ${number(quantile(list, 0.75), digits)}`;
  const cleared = (list) => [1, 2, 3, 4].map((level) => `${Math.round((100 * list.filter((one) => one >= level).length) / list.length)}`).join('/');

  const lab = results.filter((one) => one.part === 'labyrinth');
  if (lab.length > 0) {
    console.log('== LABIRYNT');
    console.log('Naprawdę w grze, według poziomu klasy: postaci, dni, % dni z ukończonym 1./2./3./Piekielnym');
    const real = [...came.values()].map((one) => ({ ...one, classLevel: people.get(one.c)?.row.class_level ?? 0, companions: people.has(one.c) ? going(people.get(one.c).row).length : 0 }));
    for (const band of BANDS) {
      const list = inBand(real, band);
      const who = new Set(list.map((one) => one.c)).size;
      console.log(who < GROUP ? `  NA ${label(band)}: mniej niż ${GROUP} postaci` : `  NA ${label(band)}: ${who}, ${list.length}, ${cleared(list.map((one) => one.cleared))}`);
    }
    for (const count of [0, 1, 2]) {
      const list = real.filter((one) => one.companions === count);
      const who = new Set(list.map((one) => one.c)).size;
      console.log(who < GROUP ? `  NA towarzyszy ${count}: mniej niż ${GROUP} postaci` : `  NA towarzyszy ${count}: ${who}, ${list.length}, ${cleared(list.map((one) => one.cleared))}`);
    }
    console.log('Miara dzisiejsza, ćwiartki (25/50/75%): fit; cios i HP wobec własnych liczb stwora na poziomie klasy; część ciosu elity i strażnika');
    const measured = (title, list) => console.log(list.length < GROUP ? `  MI ${title}: mniej niż ${GROUP}` : `  MI ${title}: ${list.length}, fit ${quarters(list.map((one) => one.fit))}; cios ${quarters(list.map((one) => one.met.damage))}; HP ${quarters(list.map((one) => one.met.hp))}; elita ${number(quantile(list.map((one) => one.met.single), 0.5))}; poziom klasy ${quantile(list.map((one) => one.classLevel), 0.5)}, postaci ${quantile(list.map((one) => one.level), 0.5)}`);
    for (const band of [[270, 999], [285, 999]]) measured(label(band), inBand(lab, band));
    for (const band of BANDS) {
      const list = inBand(lab, band);
      measured(label(band), list);
      for (const count of [0, 1, 2]) if (list.filter((one) => one.companions === count).length >= GROUP) measured(`${label(band)} towarzyszy ${count}`, list.filter((one) => one.companions === count));
    }
    // Each scale of a table, band by band: how far the same parties come.
    const FINE = [[30, 36], [37, 44], [45, 52], [53, 59], [60, 68], [69, 79], [80, 94], [95, 109], [80, 109], [110, 149], [150, 199], [200, 239], [240, 269], [270, 299], [200, 999], [240, 999]];
    const far = (list, index) => `${cleared(list.flatMap((one) => one.sets[index].cleared))} ${number(mean(list.map((one) => mean(one.sets[index].cleared))))}`;
    for (const band of FINE) {
      const list = inBand(lab, band);
      const groups = [['', list], ...[0, 1, 2].map((count) => [` towarzyszy ${count}`, list.filter((one) => one.companions === count)])];
      for (const [name, some] of groups) {
        if (some.length < GROUP) continue;
        labyrinths.forEach((set, index) => { if (set.today || set.times) console.log(`  SI ${label(band)}${name} (${some.length}, poziom klasy ${quantile(some.map((one) => one.classLevel), 0.5)}) | ${set.name}: ${far(some, index)}`); });
      }
    }
    console.log('Całe dni tych samych drużyn, % dni z ukończonym 1./2./3./Piekielnym');
    labyrinths.forEach((set, index) => {
      if (set.times) return;
      const days_ = (list) => list.flatMap((one) => one.sets[index].cleared);
      const line = (title, list) => (list.length < GROUP ? null : console.log(`  DN ${set.name} | ${title}: ${list.length}, ${cleared(days_(list))}`));
      for (const band of BANDS) {
        const list = inBand(lab, band);
        line(label(band), list);
        for (const count of [0, 1, 2]) line(`${label(band)} towarzyszy ${count}`, list.filter((one) => one.companions === count));
        // The weaker and the stronger half of the band by Moc.
        if (list.length >= 2 * GROUP) {
          const middle = quantile(list.map((one) => one.power / one.classLevel ** 2), 0.5);
          line(`${label(band)} słabsza połowa`, list.filter((one) => one.power / one.classLevel ** 2 < middle));
          line(`${label(band)} mocniejsza połowa`, list.filter((one) => one.power / one.classLevel ** 2 >= middle));
        }
      }
      for (const cls of plain.classes) line(cls.name ?? cls.id, lab.filter((one) => one.classId === cls.id));
      for (const count of [0, 1, 2]) line(`towarzyszy ${count}`, lab.filter((one) => one.companions === count));
      line('razem', lab);
      const WIDE = [[30, 59], [60, 109], [110, 199], [200, 999]];
      for (const band of WIDE) {
        const list = inBand(lab, band);
        if (list.length < GROUP) continue;
        const fights = list.flatMap((one) => one.sets[index].fights);
        const middle = quantile(list.map((one) => one.power / one.classLevel ** 2), 0.5);
        for (const [name, some] of [['', list], [' słabsza połowa', list.filter((one) => one.power / one.classLevel ** 2 < middle)], [' mocniejsza połowa', list.filter((one) => one.power / one.classLevel ** 2 >= middle)]]) {
          const told = [1, 2, 3, 4].map((level) => {
            const seen = some.flatMap((one) => one.sets[index].boards).filter((one) => one.level === level);
            const all = seen.reduce((sum, one) => sum + one.easy + one.even + one.deadly, 0);
            return seen.length < 20 ? `${level}: -` : `${level}: ${['easy', 'even', 'deadly'].map((colour) => Math.round((100 * seen.reduce((sum, one) => sum + one[colour], 0)) / all)).join('/')}`;
          });
          console.log(`  PL ${set.name} | ${label(band)}${name}, walki zielone/żółte/czerwone na planszy: ${told.join('; ')}`);
        }
        for (const type of ['fight', 'elite', 'guardian']) {
          const told = [1, 2, 3, 4].map((level) => {
            const some = fights.filter((one) => one.type === type && one.level === level);
            if (some.length < 20) return `${level}: -`;
            return `${level}: ${number(100 * quantile(some.map((one) => one.blow).filter((one) => one !== null), 0.5), 0)}% ${quantile(some.map((one) => one.strikes), 0.5)} (${quantile(some.map((one) => one.strikes), 0.95)}) ${Math.round((100 * some.filter((one) => one.won).length) / some.length)}`;
          });
          console.log(`  CI ${set.name} | ${label(band)} ${type}, środkowy cios, ciosów (95%), wygrane: ${told.join('; ')}`);
        }
      }
    });
    const base = labyrinths.findIndex((set) => set.today);
    if (base >= 0) labyrinths.forEach((set, index) => {
      if (index === base || set.times) return;
      const change = (list) => list.map((one) => mean(one.sets[index].cleared) - mean(one.sets[base].cleared));
      const line = (title, list) => {
        if (list.length < GROUP) return;
        const moves = change(list);
        const [then, after] = [base, index].map((at) => cleared(list.flatMap((one) => one.sets[at].cleared)));
        const more = ['xp', 'gold', 'shards'].map((kind) => {
          const [was, now_] = [base, index].map((at) => list.flatMap((one) => one.sets[at].gains).reduce((sum, one) => sum + one[kind], 0));
          return `${Math.round((100 * now_) / was)}%`;
        });
        console.log(`  NG ${set.name} | ${title}: nagrody dnia wobec dzisiejszych: PD ${more[0]}, złoto ${more[1]}, Odłamki ${more[2]}`);
        console.log(`  ZM ${set.name} | ${title}: ${list.length}, średnio ${number(mean(moves))} poziomu, zyskuje pół i więcej ${small(moves.filter((one) => one >= 0.5).length)}, traci pół i więcej ${small(moves.filter((one) => one <= -0.5).length)}; dni ${then} -> ${after}`);
      };
      for (const band of BANDS) line(label(band), inBand(lab, band));
      for (const count of [0, 1, 2]) line(`towarzyszy ${count}`, lab.filter((one) => one.companions === count));
      for (const cls of plain.classes) line(cls.name ?? cls.id, lab.filter((one) => one.classId === cls.id));
      const WIDE = [[30, 44], [45, 79], [80, 199], [200, 999]];
      for (const band of WIDE) {
        const list = inBand(lab, band);
        for (const count of [0, 1, 2]) line(`${label(band)} towarzyszy ${count}`, list.filter((one) => one.companions === count));
        const might = (one) => one.power / one.classLevel ** 2;
        const [low, high] = [0.25, 0.75].map((at) => quantile(list.map(might), at));
        line(`${label(band)} najsłabsza ćwiartka`, list.filter((one) => might(one) < low));
        line(`${label(band)} najmocniejsza ćwiartka`, list.filter((one) => might(one) >= high));
      }
      const ratio = (one) => one.classLevel / one.level;
      line('poziom klasy dużo wyższy (1,15 raza i więcej)', lab.filter((one) => ratio(one) >= 1.15));
      line('poziom klasy niższy od postaci', lab.filter((one) => ratio(one) < 1));
      line('razem', lab);
    });
    const ratios = lab.map((one) => one.classLevel / one.level);
    console.log(`  PK poziom klasy wobec poziomu postaci, ćwiartki: ${quarters(ratios)}, najniższa i najwyższa dwudziesta: ${number(quantile(ratios, 0.05))} i ${number(quantile(ratios, 0.95))}; wobec ustawienia (różnica poziomów) ${quarters(lab.map((one) => one.classLevel - one.level), 0)}`);
  }

  const climbs = results.filter((one) => one.part === 'tower');
  if (climbs.length > 0) {
    console.log('== WIEŻA PRZYMIERZY');
    const FLOORS = [[1, 25], [26, 50], [51, 100], [101, 150], [151, 200], [201, 250], [251, 300], [301, 350], [351, 420], [421, 9999]];
    const floorLabel = ([from, to]) => (to === 9999 ? `${from}+` : `${from}–${to}`);
    console.log(`  W0 postaci od ${plain.unlocksById.towers.level}. poziomu: ${climbs.length}, z choć jednym piętrem ${climbs.filter((one) => one.best > 0).length}; wejść w 7 dni ${[...tried.values()].reduce((sum, one) => sum + one.tries, 0)}, wygranych ${[...tried.values()].reduce((sum, one) => sum + one.won, 0)}, postaci ${tried.size}`);
    const real = entries.filter((one) => one.tower === 'party');
    for (const band of [[1, 9999], [1, 50], [51, 150], [151, 300], [301, 9999]]) {
      for (const [partners, companions] of [[0, 1], [0, 2], [1, 0], [1, 1], [2, 0]]) {
        const list = real.filter((one) => one.floor >= band[0] && one.floor <= band[1] && one.partners === partners && one.companions === companions);
        const who = new Set(list.map((one) => one.c)).size;
        if (who > 0) console.log(who < GROUP ? `  WE piętra ${band.join('–')}, graczy obok ${partners}, towarzyszy ${companions}: mniej niż ${GROUP} postaci` : `  WE piętra ${band.join('–')}, graczy obok ${partners}, towarzyszy ${companions}: postaci ${who}, wejść ${list.length}, wygranych ${Math.round((100 * list.filter((one) => one.won).length) / list.length)}%`);
      }
    }
    console.log('Ile razy pomocnicy wzmacniają dziś stwory (ćwiartki), według piętra, na które postać teraz wchodzi');
    const all = climbs.flatMap((one) => Object.entries(one.ways).map(([way, what]) => ({ way, classLevel: one.classLevel, best: one.best, ...what })));
    for (const way of ['party', 'companions']) {
      for (const band of FLOORS) {
        const list = all.filter((one) => one.way === way && one.floor >= band[0] && one.floor <= band[1] && one.best > 0);
        console.log(list.length < GROUP ? `  RA ${way} ${floorLabel(band)}: mniej niż ${GROUP}` : `  RA ${way} ${floorLabel(band)}: ${list.length}, ×${quarters(list.map((one) => one.times))}; poziom klasy ${quantile(list.map((one) => one.classLevel), 0.5)}, piętro ${quantile(list.map((one) => one.floor), 0.5)}`);
      }
      for (const helpers of [1, 2]) {
        const list = all.filter((one) => one.way === way && one.helpers === helpers);
        if (list.length >= GROUP) console.log(`  RA ${way}, pomocników ${helpers}: ${list.length}, ×${quarters(list.map((one) => one.times))}`);
      }
    }
    console.log('Jak daleko dojdzie stąd ta sama drużyna (pięter więcej, ćwiartki), szansa na następne piętro, środkowy cios i ciosów');
    towers.forEach((set, index) => {
      for (const way of ['party', 'companions']) {
        for (const [name, some] of [['z jednym pomocnikiem', (one) => one.helpers === 1], ['gracz i towarzysz', (one) => one.players === 1 && one.helpers === 2], ['dwóch graczy', (one) => one.players === 2]]) {
          const list = all.filter((one) => one.way === way && one.best > 0 && some(one));
          if (list.length < GROUP) continue;
          const of = (key) => list.map((one) => one.sets[index][key]).filter(Number.isFinite);
          console.log(`  WI ${set.name} | ${way} ${name}: ${list.length}, ×${quarters(list.map((one) => one.times))}, piętro ${quantile(list.map((one) => one.floor), 0.5)}, +${quarters(of('more'), 0)}; szansa ${Math.round(100 * mean(of('won')))}%; cios ${number(100 * quantile(of('blow'), 0.5), 0)}%, ciosów ${quantile(of('strikes'), 0.5)}; nie wygra następnego ${small(list.filter((one) => one.sets[index].more === 0).length)}`);
        }
        for (const band of [[0, 0], ...FLOORS]) {
          const list = all.filter((one) => one.way === way && (band[1] === 0 ? true : one.floor >= band[0] && one.floor <= band[1]) && one.best > 0);
          if (list.length < GROUP) continue;
          const of = (key) => list.map((one) => one.sets[index][key]).filter(Number.isFinite);
          console.log(`  WI ${set.name} | ${way} ${band[1] === 0 ? 'razem' : floorLabel(band)}: ${list.length}, +${quarters(of('more'), 0)}; szansa ${Math.round(100 * mean(of('won')))}%; cios ${number(100 * quantile(of('blow'), 0.5), 0)}%, ciosów ${quantile(of('strikes'), 0.5)}; nie wygra następnego ${small(list.filter((one) => one.sets[index].more === 0).length)}`);
        }
      }
    });
  }
  console.log('koniec');
}
