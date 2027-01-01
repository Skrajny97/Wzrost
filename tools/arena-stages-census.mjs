// The Arena by the stages of evolution, in sums (a player through the
// author, 1.01.2027: „areny i ligi powinny być podzielone według ewolucji. A
// gdy jest mało graczy np poniżej 10 na danej ewolucji to powinny być
// wstrzymane areny”): how many characters there are at each stage and how
// many of them fight in each of the three Arenas, how often a duel sets two
// stages against each other and who wins it, how the week's leagues mix them,
// what tables of fifty class levels each hold (the game's since 4.01.2027: the
// author, 1.01.2027) and what their prizes sum up to, and how many rivals of its
// own stage and a near level each fighter would have. Only reading, with the
// deploy's Cloudflare token. The repository and its logs are public, so it
// prints no name, no id and nothing of one character: counts (one or two as
// "<3"), shares over at least MIN and sums.
// Run by .github/workflows/evening-census.yml (what=stages), or by hand with
// the variables; `--self-test` runs it on made-up characters without a base.
//
//   node tools/arena-stages-census.mjs [--days 14]

import * as engine from '../src/engine/index.js';
import { loadData } from './validate-data.mjs';

const selfTest = process.argv.includes('--self-test');
const days = Number(process.argv[process.argv.indexOf('--days') + 1]) || 14;
const content = engine.buildContent(loadData());
const MIN = 10;
const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();
const stageOf = (evolution) => (evolution ? (content.evolutionsById[evolution]?.stage ?? 0) : 0);
const STAGES = [0, 1, 2, 3, 4, 5];
const NAMES = ['przed ewolucją', '1. ewolucja', '2. ewolucja', '3. ewolucja', '4. ewolucja', '5. ewolucja'];
const { levelShare, levelMin } = engine.arenaRules(content).rivals;
const arenaLevel = content.unlocksById.arena.level;

let sql;
if (selfTest) {
  const rng = engine.createRng('stages');
  const forms = STAGES.map((stage) => content.evolutions.filter((one) => one.stage === stage).map((one) => one.id));
  const people = Array.from({ length: 300 }, (_, id) => {
    const level = Math.max(25, Math.round(25 + 330 * rng.next() ** 2));
    const stage = [50, 100, 200, 300, 400].filter((from) => level * 1.05 >= from).length;
    return { id: id + 1, owner: id + 1, level, cl: Math.round(level * 1.05), e: stage ? rng.pick(forms[stage]) : null, seen: now - rng.int(0, 30) * DAY };
  });
  sql = async (place) => {
    if (place === 'postacie') return people;
    if (place.startsWith('tabela')) return people.filter(() => rng.next() < 0.4).map((one) => ({ id: one.id, rating: 1000, week: '2026-12-28', wl: one.level }));
    if (place === 'ligi') return [{ arena: 'duels', week: '2026-12-28', floors: '[201,101,51,1]' }];
    if (place === 'pojedynki') return Array.from({ length: 400 }, () => [rng.pick(people), rng.pick(people)]).map(([a, d]) => ({ ae: a.e, al: a.level, de: d.e, dl: d.level, result: rng.next() < 0.5 ? 'win' : 'loss' }));
    return [];
  };
} else {
  const token = String(process.env.CLOUDFLARE_API_TOKEN ?? '').trim();
  const account = String(process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
  if (!token || !account) {
    console.log('no Cloudflare token or account');
    process.exit(1);
  }
  const cf = async (path, init = {}) => {
    const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    });
    return { status: response.status, answer: await response.json().catch(() => null) };
  };
  const found = await cf('/d1/database?name=wzrost');
  const base = (found.answer?.result ?? []).find((one) => one.name === 'wzrost');
  if (!base) {
    console.log(`database not found: ${found.status}`);
    process.exit(1);
  }
  // The rows of a query: an error is told by its place and number alone.
  sql = async (place, text, params = []) => {
    const read = await cf(`/d1/database/${base.uuid}/query`, { method: 'POST', body: JSON.stringify({ sql: text, params }) });
    if (read.status !== 200) {
      console.log(`  błąd ${read.status} przy: ${place}`);
      return [];
    }
    return read.answer?.result?.[0]?.results ?? [];
  };
}

const few = (count) => (count > 0 && count < 3 ? '<3' : String(count));
const pct = (part, whole) => (whole >= MIN ? `${Math.round((100 * part) / whole)}%` : 'za mało');
const mean = (values) => values.reduce((sum, one) => sum + one, 0) / values.length;
const row = (cells, widths) => cells.map((cell, index) => String(cell).padEnd(widths[index] ?? 12)).join(' ');

// Who has the Arena: the played and set aside characters from its level (and
// those who kept it from before, as the game has it).
const people = (
  await sql(
    'postacie',
    `SELECT c.id, c.user_id AS owner, c.level, c.class_level AS cl, c.evolution AS e, c.seen_at AS seen FROM characters c
     WHERE c.role IN ('player', 'aside') AND c.level >= ?`,
    [arenaLevel],
  )
).map((one) => ({ ...one, stage: stageOf(one.e) }));
const byId = new Map(people.map((one) => [one.id, one]));
const seen = (one, span) => Number(one.seen) >= now - span * DAY;

const TABLES = [
  ['pojedynki', 'duels', 'arena_ratings'],
  ['drużyny', 'teams', 'team_arena_ratings'],
  ['karty', 'cards', 'card_arena_ratings'],
];
const tables = {};
// The class level the week counts (week_class) is kept for the duels and the
// teams since their leagues go by it (migration 0385); a base from before it is
// asked again without.
const tableOf = (name, table, kept) => sql(`tabela: ${name}`, `SELECT character_id AS id, rating, week, week_level AS wl, ${kept} AS wc FROM ${table} WHERE week IS NOT NULL`);
for (const [name, arena, table] of TABLES) {
  const counted = arena === 'cards' ? [] : await tableOf(name, table, 'week_class');
  tables[name] = (counted.length > 0 ? counted : await tableOf(name, table, 'NULL')).filter((one) => byId.has(one.id));
}
// The league a row plays in of a week's `floors`, by the characters' levels or
// by the class levels.
const leagueOf = (one, floors) => engine.leagueOf(one.wl ?? byId.get(one.id).level, floors, one.wc ?? byId.get(one.id).cl);
const last = Object.values(tables)
  .flat()
  .map((one) => one.week)
  .sort()
  .at(-1);

console.log(`=== Postacie z Areną (od ${arenaLevel}. poziomu): ${people.length} ===`);
const widths = [16, 9, 13, 13, 12, 12, 12];
console.log(row(['stopień', 'postaci', 'w grze 7 dni', 'w grze 14 dni', 'pojedynki', 'drużyny', 'karty'], widths));
for (const stage of STAGES) {
  const mine = people.filter((one) => one.stage === stage);
  if (mine.length === 0) continue;
  const fights = TABLES.map(([name]) => few(tables[name].filter((one) => one.week === last && byId.get(one.id).stage === stage).length));
  console.log(row([NAMES[stage], few(mine.length), few(mine.filter((one) => seen(one, 7)).length), few(mine.filter((one) => seen(one, 14)).length), ...fights], widths));
}
console.log(`(trzy ostatnie kolumny: kto walczył w tygodniu od ${last})`);

// The levels the stages take: where they overlap, a league by level mixes them.
console.log('\n=== Poziomy postaci na stopniu (od, środek, do; bez skrajnej postaci z każdej strony) ===');
for (const stage of STAGES) {
  const levels = people.filter((one) => one.stage === stage && seen(one, 14)).map((one) => one.level).sort((a, b) => a - b);
  if (levels.length < MIN) console.log(`${NAMES[stage]}: ${few(levels.length)} w grze przez 14 dni`);
  else console.log(`${NAMES[stage]}: ${levels[1]}–${levels.at(-2)}, połowa do ${levels[Math.floor(levels.length / 2)]}`);
}

// The duels between two stages and within one.
const duels = (
  await sql(
    'pojedynki',
    `SELECT result, json_extract(fight, '$.allies[0].evolution') AS ae, json_extract(fight, '$.allies[0].level') AS al,
       json_extract(fight, '$.enemies[0].evolution') AS de, json_extract(fight, '$.enemies[0].level') AS dl
     FROM arena_fights WHERE created_at >= ? AND fight IS NOT NULL`,
    [now - days * DAY],
  )
).map((one) => ({ ...one, a: stageOf(one.ae), d: stageOf(one.de) }));
console.log(`\n=== Pojedynki z ${days} dni: ${duels.length} ===`);
const mixed = duels.filter((one) => one.a !== one.d && one.result !== 'draw');
console.log(`Między różnymi stopniami: ${few(mixed.length)} (${pct(mixed.length, duels.length)})`);
const higherWon = (list) => list.filter((one) => (one.a > one.d) === (one.result === 'win')).length;
console.log(`Wyższy stopień wygrał: ${pct(higherWon(mixed), mixed.length)}`);
for (const [label, test] of [
  ['o jeden stopień', (one) => Math.abs(one.a - one.d) === 1],
  ['o dwa i więcej', (one) => Math.abs(one.a - one.d) > 1],
]) {
  const list = mixed.filter(test);
  console.log(`  różnica ${label}: ${few(list.length)}, wyższy wygrał ${pct(higherWon(list), list.length)}, różnica poziomów średnio ${list.length >= MIN ? Math.round(mean(list.map((one) => Math.abs(one.al - one.dl)))) : '-'}`);
}
for (const low of STAGES.slice(0, -1)) {
  const list = mixed.filter((one) => Math.min(one.a, one.d) === low && Math.abs(one.a - one.d) === 1);
  if (list.length) console.log(`  ${NAMES[low]} z ${NAMES[low + 1]}: ${few(list.length)}, wyższy wygrał ${pct(higherWon(list), list.length)}`);
}
// The same between characters of near levels: how much the form alone tells.
const near = mixed.filter((one) => Math.abs(one.al - one.dl) <= 5 && Math.abs(one.a - one.d) === 1);
console.log(`  w tym poziomy różne najwyżej o 5: ${few(near.length)}, wyższy stopień wygrał ${pct(higherWon(near), near.length)}`);
const same = duels.filter((one) => one.a === one.d && one.result !== 'draw' && one.al !== one.dl);
console.log(`Na tym samym stopniu wyższy poziom wygrał: ${pct(same.filter((one) => (one.al > one.dl) === (one.result === 'win')).length, same.length)} z ${few(same.length)}`);

// This week's leagues and the stages in each.
const floorsOf = new Map((await sql('ligi', 'SELECT arena, week, floors FROM arena_leagues')).filter((one) => one.week === last).map((one) => [one.arena, JSON.parse(one.floors)]));
for (const [name, arena] of TABLES) {
  const floors = floorsOf.get(arena);
  const mine = tables[name].filter((one) => one.week === last);
  if (!floors || mine.length === 0) continue;
  console.log(`\n=== Ligi tygodnia od ${last}: ${name} (${mine.length}) ===`);
  floors.forEach((floor, index) => {
    const there = mine.filter((one) => leagueOf(one, floors) === index + 1);
    const parts = STAGES.map((stage) => [stage, there.filter((one) => byId.get(one.id).stage === stage).length]).filter(([, count]) => count > 0);
    const from = Array.isArray(floor) ? `poziomy klasy ${floor.join('–')}` : `od ${floor}. poziomu`;
    console.log(`  Liga ${index + 1}, ${from}: ${few(there.length)} (${parts.map(([stage, count]) => `${NAMES[stage]} ${few(count)}`).join(', ')})`);
  });
  const without = mine.filter((one) => leagueOf(one, floors) === null).length;
  if (without > 0) console.log(`  bez ligi (za mało osób na tych poziomach klasy): ${few(without)}`);
}

// Rivals of the same stage for each who fought in the week: the whole
// stage's, and those of a near level as the game draws them now.
console.log('\n=== Rywale z tego samego stopnia, dla walczących w tygodniu (wszystkie postacie z Areną, także nieobecne) ===');
for (const [name] of TABLES.slice(0, 1)) {
  for (const stage of STAGES) {
    const mine = tables[name].filter((one) => one.week === last && byId.get(one.id).stage === stage).map((one) => byId.get(one.id));
    if (mine.length === 0) continue;
    const counts = mine.map((one) => {
      const others = people.filter((other) => other.stage === stage && other.owner !== one.owner);
      return [others.length, others.filter((other) => Math.abs(other.level - one.level) <= Math.max(levelMin, levelShare * Math.max(one.level, other.level))).length];
    });
    const nears = counts.map(([, count]) => count).sort((a, b) => a - b);
    console.log(`  ${NAMES[stage]}: ${few(mine.length)} walczących, rywali na stopniu ${few(Math.min(...counts.map(([all]) => all)))}, z bliskim poziomem najmniej ${few(nears[0])}, zwykle ${few(nears[Math.floor(nears.length / 2)])}; mniej niż 3 bliskich ma ${few(nears.filter((count) => count < 3).length)}`);
  }
}

// Whether the stage decides in the teams and the cards too. Both sides as
// the characters are now: the cards keep no form, and few evolve in the days.
console.log('\n=== Drużyny i karty: różne stopnie (ewolucje i poziomy z dziś) ===');
for (const [name, table] of [
  ['drużyny', 'team_arena_fights'],
  ['karty', 'card_arena_results'],
]) {
  const fights = (await sql(`walki: ${name}`, `SELECT attacker_id AS a, defender_id AS d, result FROM ${table} WHERE created_at >= ? AND defender_id IS NOT NULL`, [now - days * DAY]))
    .map((one) => ({ result: one.result, a: byId.get(one.a), d: byId.get(one.d) }))
    .filter((one) => one.a && one.d);
  const other = fights.filter((one) => one.a.stage !== one.d.stage && one.result !== 'draw');
  const won = (list) => list.filter((one) => one.a.stage > one.d.stage === (one.result === 'win')).length;
  const close = other.filter((one) => Math.abs(one.a.level - one.d.level) <= 5);
  console.log(`${name}: ${fights.length} walk, między różnymi stopniami ${few(other.length)} (${pct(other.length, fights.length)}), wyższy wygrał ${pct(won(other), other.length)}; przy poziomach różnych najwyżej o 5: ${few(close.length)}, wyższy wygrał ${pct(won(close), close.length)}`);
}

// The week's tables as they are and with leagues of fifty class levels each:
// their sizes and what their prizes sum up to, those without a league with none.
const prizes = (parts) => {
  const all = { points: 0, gold: 0, podium: 0 };
  parts.forEach((part, index) =>
    [...part]
      .sort((a, b) => b.rating - a.rating || a.id - b.id)
      .forEach((one, place) => {
        const reward = engine.arenaReward(place + 1, one.level, content);
        all.points += Math.round(reward.systemPoints * engine.leagueShare(index + 1, parts.length, content));
        all.gold += reward.gold;
        if (reward.itemRarity) all.podium += 1;
      }),
  );
  return `lig ${parts.length}, Punkty Systemu ${all.points}, złoto ${(all.gold / 1e6).toFixed(1)} mln, przedmioty za podium ${all.podium}`;
};
const ofEach = new Map();
for (const one of people) ofEach.set(one.cl, (ofEach.get(one.cl) ?? 0) + 1);
const byClass = engine.classLeagues(ofEach, content);
console.log('\n=== Ligi dziś i co 50 poziomów klasy (pełne nagrody pojedynków, do porównania) ===');
for (const [name, arena] of TABLES) {
  const floors = floorsOf.get(arena);
  const mine = tables[name].filter((one) => one.week === last).map((one) => ({ ...one, level: one.wl ?? byId.get(one.id).level }));
  if (!floors || mine.length === 0) continue;
  const split = (leagues, of) => leagues.map((_, index) => mine.filter((one) => of(one) === index + 1));
  const cut = split(byClass, (one) => engine.leagueOf(one.level, byClass, byId.get(one.id).cl));
  console.log(`${name}, dziś: ${prizes(split(floors, (one) => leagueOf(one, floors)))}`);
  console.log(`${name}, co 50 poziomów klasy: ${prizes(cut)}; bez ligi ${few(mine.length - cut.flat().length)}`);
  console.log(`  ${byClass.map((range, index) => `${range.join('–')}: ${few(cut[index].length)}`).join('; ')}`);
}
// What they would be with the places of the prizes counted so many times over,
// the first three excepted.
const wider = (times) => ({ ...content, settlement: { ...content.settlement, arena: { ...content.settlement.arena, rewards: content.settlement.arena.rewards.map((one) => ({ ...one, ...(one.upTo > 3 && { upTo: one.upTo * times }) })) } } });
const duelists = tables.pojedynki.filter((one) => one.week === last).map((one) => ({ ...one, level: one.wl ?? byId.get(one.id).level }));
for (const times of [2, 3]) {
  const other = wider(times);
  let points = 0;
  byClass.forEach((_, index) =>
    duelists
      .filter((one) => engine.leagueOf(one.level, byClass, byId.get(one.id).cl) === index + 1)
      .sort((a, b) => b.rating - a.rating || a.id - b.id)
      .forEach((one, place) => {
        points += Math.round(engine.arenaReward(place + 1, one.level, other).systemPoints * engine.leagueShare(index + 1, byClass.length, content));
      }),
  );
  console.log(`pojedynki, miejsca nagród poza podium razy ${times}: Punkty Systemu ${points}`);
}

// How near the third forms are to the fourth, by their class level.
const third = people.filter((one) => one.stage === 3 && seen(one, 7));
console.log(`\n=== Trzecie ewolucje w grze 7 dni: ${third.length}; poziom klasy co najmniej ${[295, 290, 280, 270].map((from) => `${from}: ${few(third.filter((one) => one.cl >= from).length)}`).join(', ')} ===`);
