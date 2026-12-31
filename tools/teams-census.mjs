// How hard the Brama Wypraw is for the teams that really set out since any
// classes may go together (29.12.2026), and how hard it would be with stronger
// creatures (the author, 31.12.2026: a hundred trips came back and two were
// lost, and he asked to have it counted). Each trip kept in guild_fives has its
// people as they were (`crew`), so it is played again as it was, and then many
// times over with the creatures' numbers (data/guilds.json `map.teams.creatures.
// strengthByLevel`) so many times higher: how often such a team wins, how long
// its fight with the guard is and how much of its HP a blow takes. The same for
// the boss in the Serce and the teams of this week. Nothing is changed by it.
// Only reading, with the deploy's Cloudflare token. The repository and its logs
// are public: sums over teams alone, a count of one or two as "<3", no guild, no
// name, no id. Run by .github/workflows/evening-census.yml, `what` "teams".
//
//   node tools/teams-census.mjs [--file <sqlite>] [--plays 8] [--since 2026-12-29] [--grid]
// --grid: the creatures' blows and HP changed apart, for three bands of levels and each make
// of a team (c: the middle blow in % of HP, g: how many blows in a hundred take over half, r: moves).

import * as engine from '../src/engine/index.js';
import { heartFight, teamMakeup, teamTrip, teamsOn } from '../src/engine/guild-teams.js';
import { loadData } from './validate-data.mjs';

const LEAST = 3;
// With --grid: blows and HP apart, by the teams' level and make.
const GRID = [[1, 1], [1, 1.5], [1, 2], [1, 2.5], [1.15, 1.5], [1.15, 2], [1.25, 1.25], [1.25, 1.5], [1.25, 2], [1.5, 1.25], [1.5, 1.5], [1.5, 2]];
const BANDS = [['poziom do 100', 0, 100], ['poziom 100–199', 100, 200], ['poziom od 200', 200, Infinity]];
const option = (name, fallback) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : fallback);
const PLAYS = Number(option('plays', 8));
const SINCE = option('since', '2026-12-29');
const TIMES = [1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];

const few = (n) => (n > 0 && n < LEAST ? `<${LEAST}` : String(n));
const percent = (part, whole) => `${Math.round((100 * part) / whole)}%`;
const middle = (numbers) => [...numbers].sort((x, y) => x - y)[Math.floor(numbers.length / 2)] ?? 0;

// The game with the creatures of the Brama so many times stronger: blows and HP, or
// each its own number of times.
export function withStronger(content, times, table = 'places') {
  const { guilds } = content;
  const teams = guilds.map.teams;
  const [blows, life] = [times].flat().length > 1 ? times : [times, times];
  const row = ([level, damage, hp]) => [level, damage * blows, hp * life];
  const strengthByLevel = { ...teams.creatures.strengthByLevel, [table]: teams.creatures.strengthByLevel[table].map(row) };
  return Object.create(content, { guilds: { value: { ...guilds, map: { ...guilds.map, teams: { ...teams, creatures: { ...teams.creatures, strengthByLevel } } } } } });
}

const seat = ({ character }) => ({ classId: character.classId, evolution: character.evolution });
export const makeupOf = (crew, content) => teamMakeup(crew.map(seat), content);
export const fighters = (crew) => crew.map(({ name, character, equipped, trophies }) => ({ name, character, equipped, trophies }));

// What a team is told apart by: a full one of five classes, one with its Wojownik
// and healer, any other five, and those of fewer.
export function kindOf(crew, content) {
  const { by } = makeupOf(crew, content);
  if (crew.length < 5) return 'mniej niż pięć osób';
  return by === 'classes' ? 'pięć różnych klas (+100%)' : by === 'roles' ? 'Wojownik, Kleryk i troje (+50%)' : 'inna piątka';
}

// The guard's fight of a trip kept whole: its moves, the middle blow of a creature as a
// part of the HP of the one it hits, and how many of the blows take more than half.
function felt(trip) {
  const last = trip.fights.at(-1);
  const own = new Map(last.allies.map((unit) => [unit.id, unit.maxHp]));
  const blows = last.events.filter((event) => own.has(event.target) && !own.has(event.actor) && event.damage > 0).map((event) => event.damage / own.get(event.target));
  return { moves: last.events.filter((event) => event.actor).length, blow: middle(blows), hard: blows.filter((blow) => blow > 0.5).length / Math.max(1, blows.length), kept: last.hpAfter.reduce((sum, hp) => sum + hp, 0) / last.allies.reduce((sum, unit) => sum + unit.maxHp, 0) };
}

export function playOver(trips, content, plays = PLAYS, tried = TIMES) {
  return tried.map((times) => {
    const harder = withStronger(content, times);
    const results = trips.map(({ crew, guard, seed }) => {
      const power = makeupOf(crew, content).all;
      let won = 0;
      for (let turn = 0; turn < plays; turn++) if (teamTrip({ fighters: fighters(crew), guard, seed: `${seed}:${turn}`, power }, harder).won) won += 1;
      return { won, plays, ...felt(teamTrip({ fighters: fighters(crew), guard, seed: `${seed}:0`, power, record: true }, harder)) };
    });
    return { times, won: results.reduce((sum, one) => sum + one.won, 0), plays: results.reduce((sum, one) => sum + one.plays, 0), moves: middle(results.map((one) => one.moves)), blow: middle(results.map((one) => one.blow)), hard: results.reduce((sum, one) => sum + one.hard, 0) / results.length, kept: middle(results.map((one) => one.kept)) };
  });
}

export function strikeOver(teams, content, plays = PLAYS, weaker = 0.18, tried = TIMES) {
  return tried.map((times) => {
    const harder = withStronger(content, times, 'boss');
    let won = 0;
    for (const { crew, boss, seed } of teams) {
      for (let turn = 0; turn < plays; turn++) if (heartFight({ fighters: fighters(crew), boss, teams: 1, weaker, seed: `${seed}:${turn}`, power: makeupOf(crew, content).all }, harder).took >= 1) won += 1;
    }
    return { times, won, plays: teams.length * plays };
  });
}

function stop(error) {
  const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
  console.log(`stopped: ${error?.name ?? 'error'} at ${places.slice(0, 5).join(', ') || 'an unknown place'}`);
  process.exit(1);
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
      await new Promise((done) => setTimeout(done, response.status === 429 && attempt < 8 ? 15000 : 300));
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
  const game = engine.buildContent(loadData());
  // The rules of the first day counted; from 4.01.2027 the creatures have more HP
  // (`creatures.tougher`), so count the weeks after it with --since 2027-01-04.
  const content = teamsOn(SINCE, game);
  const roads = new Map((await select('SELECT id, road FROM guild_maps WHERE road IS NOT NULL AND id IN (SELECT map_id FROM guild_fives WHERE place >= 1000 AND day >= ?)', [SINCE])).map((map) => [map.id, JSON.parse(map.road)]));
  // A few rows at a time: a crew is long.
  const trips = [];
  for (let after = 0; ; ) {
    const rows = await select("SELECT id, map_id, team_id, place, day, state, won, seed, crew FROM guild_fives WHERE place >= 1000 AND day >= ? AND crew IS NOT NULL AND id > ? ORDER BY id LIMIT 25", [SINCE, after]);
    if (rows.length === 0) break;
    after = rows.at(-1).id;
    for (const row of rows) {
      const guard = roads.get(row.map_id)?.places[row.place % 10];
      const crew = JSON.parse(row.crew).filter((one) => one.character);
      if (guard && crew.length > 0) trips.push({ team: row.team_id, map: row.map_id, won: row.won === 1, day: row.day, seed: row.seed, crew, guard });
    }
  }
  const same = trips.filter((trip) => teamTrip({ fighters: fighters(trip.crew), guard: trip.guard, seed: trip.seed, power: makeupOf(trip.crew, content).all }, teamsOn(trip.day, game)).won === trip.won).length;
  console.log(`== Wyprawy Bramy od ${SINCE}: ${few(trips.length)}, drużyn ${few(new Set(trips.map((trip) => trip.team)).size)}, wygrane ${percent(trips.filter((trip) => trip.won).length, trips.length)}; rozegrane jeszcze raz kończą się tak samo: ${percent(same, trips.length)}`);
  const levelOf = (crew) => crew.reduce((sum, one) => sum + one.character.level, 0) / crew.length;
  if (process.argv.includes('--grid')) {
    const makes = (crew) => [kindOf(crew, content).includes('+') ? 'ze Wzmocnieniem' : crew.length === 5 ? 'piątka bez Wzmocnienia' : 'mniej niż pięć'];
    const last = new Map(trips.map((trip) => [trip.team, { crew: trip.crew, boss: roads.get(trip.map).boss, seed: trip.seed, team: trip.team }]));
    for (const [name, from, to] of BANDS) {
      const band = (one) => levelOf(one.crew) >= from && levelOf(one.crew) < to;
      for (const [what, all, play] of [['wyprawy', trips.filter(band), (own) => playOver(own, content, PLAYS, GRID)], ['boss', [...last.values()].filter(band), (own) => strikeOver(own, content, PLAYS, 0.18, GRID)]]) {
        for (const make of ['ze Wzmocnieniem', 'piątka bez Wzmocnienia', 'mniej niż pięć']) {
          const own = all.filter((one) => makes(one.crew).includes(make));
          if (own.length < LEAST || new Set(own.map((one) => one.team)).size < LEAST) console.log(`-- ${what}, ${name}, ${make}: ${few(own.length)}`);
          else console.log(`-- ${what}, ${name}, ${make} (${own.length}): ${play(own).map((one) => `[${one.times.join('/')}] ${percent(one.won, one.plays)}${one.blow === undefined ? '' : ` c${(100 * one.blow).toFixed(0)} g${(100 * one.hard).toFixed(0)} r${one.moves}`}`).join('  ')}`);
        }
      }
    }
    return;
  }
  const groups = new Map([['wszystkie', trips]]);
  for (const trip of trips) {
    const kind = kindOf(trip.crew, content);
    groups.set(kind, [...(groups.get(kind) ?? []), trip]);
    const level = levelOf(trip.crew);
    const band = level < 100 ? 'poziom do 100' : level < 200 ? 'poziom 100–199' : 'poziom od 200';
    groups.set(band, [...(groups.get(band) ?? []), trip]);
    if (makeupOf(trip.crew, content).penalty > 0) groups.set('z Karą za tę samą formę', [...(groups.get('z Karą za tę samą formę') ?? []), trip]);
  }
  for (const [name, own] of groups) {
    const teams = new Set(own.map((trip) => trip.team)).size;
    if (own.length < LEAST || teams < LEAST) {
      console.log(`-- ${name}: wypraw ${few(own.length)}`);
      continue;
    }
    console.log(`-- ${name}: wypraw ${own.length}, drużyn ${teams}, naprawdę wygrane ${percent(own.filter((trip) => trip.won).length, own.length)}`);
    for (const one of playOver(own, content)) console.log(`   stwory ×${one.times}: wygrywa ${percent(one.won, one.plays)}; walka ze strażnikiem ${one.moves} ruchów, zwykły cios stwora ${(100 * one.blow).toFixed(1)}% HP, na koniec zostaje ${percent(one.kept, 1)} HP`);
  }
  // The boss in the Serce, for the teams of the last week as they last went, one team against one.
  const week = Math.max(...trips.map((trip) => trip.map));
  const last = new Map(trips.filter((trip) => roads.get(trip.map)?.boss).map((trip) => [trip.team, { crew: trip.crew, boss: roads.get(trip.map).boss, seed: trip.seed }]));
  console.log(`== Boss w Sercu, jedna drużyna na jednego, osłabiony o 18% (drużyn ${few(last.size)}; ostatnia mapa ${week > 0 ? 'jest' : 'brak'})`);
  const striking = new Map([['wszystkie', [...last.values()]]]);
  for (const team of last.values()) {
    const kind = kindOf(team.crew, content);
    striking.set(kind, [...(striking.get(kind) ?? []), team]);
  }
  for (const [name, own] of striking) {
    if (own.length < LEAST) console.log(`-- ${name}: ${few(own.length)}`);
    else console.log(`-- ${name} (${own.length}): ${strikeOver(own, content).map((one) => `×${one.times} ${percent(one.won, one.plays)}`).join(', ')}`);
  }
}

if (process.argv[1]?.endsWith('teams-census.mjs')) {
  process.on('uncaughtException', stop);
  process.on('unhandledRejection', stop);
  await main();
}
