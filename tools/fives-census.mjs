// The guilds of the live game in sums, before the Mapa za Bramą (the
// author, 23.12.2026: „wyprawach po 5 członków poziomowo rozdzielanych”,
// and of the vote of a five: „żeby nie zatrzymywalo na wieczność
// rozgrywki”) is built: how far apart the class levels of a guild's active
// members are and into how many bands they fall, how many characters one
// account has in one guild, how many companions the members could send in
// an empty place, how the fives of 14 to 22.12.2026 would have filled with
// the members' real hours, and how soon most of a five would have voted.
// Only reading, with the deploy's Cloudflare token.
// The repository and its logs are public, so it prints no name, no id and
// nothing of one guild or one player: counts, quartiles and shares, only
// over at least MIN_GUILDS guilds, and a count of one or two as "<3".
// Run by .github/workflows/fives-census.yml, or by hand with the variables;
// with --made <file.json> on made-up rows (a test of the tool itself).
//
//   node tools/fives-census.mjs

import { readFileSync } from 'node:fs';

const HOUR = 3600000;
const DAY = 24 * HOUR;
const MIN_GUILDS = 3;
const RUNS = 60;
const madeAt = process.argv.indexOf('--made');
const made = madeAt > 0 ? JSON.parse(readFileSync(process.argv[madeAt + 1], 'utf8')) : null;

const token = String(process.env.CLOUDFLARE_API_TOKEN ?? '').trim();
const account = String(process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
if (!made && (!token || !account)) {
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
let base = null;
if (!made) {
  const found = await cf('/d1/database?name=wzrost');
  base = (found.answer?.result ?? []).find((one) => one.name === 'wzrost');
  if (!base) {
    console.log(`database not found: ${found.status}`);
    process.exit(1);
  }
}
// The rows of a query: an error is told by its place and number alone.
const sql = async (place, text, params = []) => {
  if (made) return made[place] ?? [];
  const read = await cf(`/d1/database/${base.uuid}/query`, { method: 'POST', body: JSON.stringify({ sql: text, params }) });
  if (read.status !== 200) {
    console.log(`  błąd ${read.status} przy: ${place}`);
    return [];
  }
  return read.answer?.result?.[0]?.results ?? [];
};

const now = made?.now ?? Date.now();
const midnight = (day) => Date.parse(`2026-12-${day}T00:00:00+01:00`);
const dayOf = (at) => Math.floor((at + HOUR) / DAY);
const quantile = (values, share) => {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (sorted.length - 1) * share;
  const low = Math.floor(at);
  return sorted[low] + (sorted[Math.min(low + 1, sorted.length - 1)] - sorted[low]) * (at - low);
};
const mean = (values) => (values.length === 0 ? NaN : values.reduce((sum, one) => sum + one, 0) / values.length);
const few = (count) => (count > 0 && count < MIN_GUILDS ? '<3' : String(count));
const pct = (value) => (Number.isFinite(value) ? `${Math.round(100 * value)}%` : '-');
const whole = (value) => value.toFixed(0);
const tenth = (value) => value.toFixed(1);
// A level to the nearest five, so no line gives one character's.
const level = (value) => String(5 * Math.round(value / 5));
const enough = (list) => new Set(list.map(([guild]) => guild)).size >= MIN_GUILDS;
// The quartiles, and the mean, of `list` ([guild, value]) over at least
// three guilds.
const quartiles = (list, show = tenth) => {
  if (!enough(list)) return 'mniej niż 3 gildie';
  const values = list.map(([, value]) => value);
  return `${show(quantile(values, 0.25))} / ${show(quantile(values, 0.5))} / ${show(quantile(values, 0.75))}`;
};
const share = (list) => (enough(list) ? pct(mean(list.map(([, value]) => value))) : 'mniej niż 3 gildie');

// A seeded draw, the same on every run.
function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

const members = await sql(
  'członkowie',
  "SELECT m.character_id AS id, m.guild_id AS guild, m.joined_at AS joined, c.user_id AS account, c.role, c.seen_at AS seen, c.class_id AS class, c.level, c.class_level AS classLevel, CASE WHEN json_valid(c.settlement) THEN (SELECT COUNT(*) FROM json_each(json_extract(c.settlement, '$.companions'))) ELSE 0 END AS companions FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE c.role IN ('player', 'aside')",
);
const events = [];
for (const [table, column, id] of [
  ['guild_expedition_hits', 'created_at', 'character_id'],
  ['guild_beast_hits', 'created_at', 'character_id'],
  ['arena_fights', 'created_at', 'attacker_id'],
  ['team_arena_fights', 'created_at', 'attacker_id'],
  ['guild_trials', 'done_at', 'character_id'],
  ['conquest_attacks', 'at', 'character_id'],
  ['chat_messages', 'created_at', 'character_id'],
  ['items', 'created_at', 'character_id'],
  ['reports', 'created_at', 'character_id'],
]) {
  events.push(
    ...(await sql(
      table,
      `SELECT e.${id} AS id, CAST((e.${column} + 3600000) / 3600000 AS INTEGER) AS hour, MIN(e.${column}) AS at FROM ${table} e JOIN guild_members m ON m.character_id = e.${id} WHERE e.${column} >= ? AND (e.${column} + 3600000) % 86400000 <> 0 GROUP BY e.${id}, 2`,
      [midnight(14)],
    )),
  );
}

// Each member's moments in the game, in order, one an hour.
const moments = new Map();
for (const { id, hour, at } of events) {
  const own = moments.get(id) ?? moments.set(id, new Map()).get(id);
  own.set(hour, Math.min(own.get(hour) ?? Infinity, at));
}
for (const [id, own] of moments) moments.set(id, [...own.values()].sort((a, b) => a - b));
const seenIn = (one, from, to) => (moments.get(one.id) ?? []).some((at) => at >= from && at < to);
const guilds = new Map();
for (const one of members) guilds.set(one.guild, [...(guilds.get(one.guild) ?? []), one]);
const active = new Map([...guilds].map(([guild, list]) => [guild, list.filter((one) => one.seen >= now - 7 * DAY || seenIn(one, now - 7 * DAY, now))]));
const KINDS = [['wszystkie', 1, 99], ['1–4 aktywnych', 1, 4], ['5–14', 5, 14], ['1–9', 1, 9], ['10 i więcej', 10, 99], ['20 i więcej', 20, 99]];
const kindOf = (least, most) => [...active].filter(([, list]) => list.length >= least && list.length <= most);

console.log(`== Piątki gildii (stan na ${new Date(now + HOUR).toISOString().slice(0, 16)}, czas polski)`);
console.log(`  gildii z członkami: ${few(guilds.size)}, postaci w gildiach: ${members.length}, aktywnych w 7 dniach: ${[...active.values()].flat().length}`);

console.log('\n== Poziomy klasy aktywnych członków w jednej gildii; po gildiach 25% / 50% / 75%');
for (const [name, least, most] of KINDS) {
  const some = kindOf(least, most).filter(([, list]) => list.length > 0);
  if (some.length < MIN_GUILDS) {
    console.log(`  ${name}: mniej niż 3 gildie`);
    continue;
  }
  const of = (value) => quartiles(some.map(([guild, list]) => [guild, value(list.map((one) => one.classLevel))]), level);
  console.log(`  ${name} (${some.length}): aktywnych ${quartiles(some.map(([guild, list]) => [guild, list.length]), whole)}; najniższy ${of((levels) => Math.min(...levels))}; ćwierć ${of((levels) => quantile(levels, 0.25))}; środek ${of((levels) => quantile(levels, 0.5))}; trzy czwarte ${of((levels) => quantile(levels, 0.75))}; najwyższy ${of((levels) => Math.max(...levels))}; rozpiętość ${of((levels) => Math.max(...levels) - Math.min(...levels))}`);
}
const everyone = [...active].flatMap(([guild, list]) => list.map((one) => [guild, one]));
const STEPS = [[1, 29], [30, 49], [50, 99], [100, 149], [150, 199], [200, 249], [250, 299], [300, 600]];
console.log(`  aktywni po poziomie klasy: ${STEPS.map(([from, to]) => {
  const some = everyone.filter(([, one]) => one.classLevel >= from && one.classLevel <= to);
  return `${from}–${to}: ${enough(some.map(([guild]) => [guild])) ? some.length : some.length === 0 ? 0 : 'mniej niż 3 gildie'}`;
}).join(', ')}`);

// The bands of a guild: its members' class levels cut into groups whose
// ends lie at most `wide` apart (`high` when the lower end is above 100),
// so that the fewest stay in groups under five, then under three, and the
// groups are as few as may be.
export function bands(levels, wide, high) {
  const sorted = [...levels].sort((a, b) => a - b);
  const best = [{ cost: 0, cut: null }];
  for (let end = 1; end <= sorted.length; end++) {
    best[end] = { cost: Infinity, cut: null };
    for (let start = end - 1; start >= 0; start--) {
      if (sorted[end - 1] - sorted[start] > (sorted[start] > 100 ? high : wide)) break;
      const size = end - start;
      const cost = best[start].cost + (size >= 5 ? 0 : size >= 3 ? size : 2.5 * size) + 0.5;
      if (cost < best[end].cost) best[end] = { cost, cut: start };
    }
  }
  const groups = [];
  for (let end = sorted.length; end > 0; end = best[end].cut) groups.unshift(sorted.slice(best[end].cut, end));
  return groups;
}
console.log('\n== Zakresy poziomów: ile grup i ilu członków zostaje w za małych');
for (const [wide, high] of [[30, 50], [50, 50], [50, 75], [60, 100], [100, 150]]) {
  for (const [name, least, most] of [['1–9', 1, 9], ['10 i więcej', 10, 99]]) {
    const some = kindOf(least, most).filter(([, list]) => list.length > 0).map(([guild, list]) => ({ guild, count: list.length, groups: bands(list.map((one) => one.classLevel), wide, high) }));
    if (some.length < MIN_GUILDS) continue;
    const inSmall = (limit) => quartiles(some.map((one) => [one.guild, one.groups.filter((group) => group.length < limit).flat().length / one.count]), pct);
    console.log(`  do 100. poz. ${wide}, wyżej ${high}; gildie ${name} (${some.length}): grup ${quartiles(some.map((one) => [one.guild, one.groups.length]), whole)}; członków w grupach poniżej 5: ${inSmall(5)}, poniżej 3: ${inSmall(3)}`);
  }
}

console.log('\n== Postacie jednego konta w jednej gildii');
for (const [name, list] of [['wszystkie postacie', guilds], ['aktywne w 7 dniach', active]]) {
  const some = [...list].filter(([, own]) => own.length > 0);
  const accounts = some.map(([guild, own]) => {
    const count = new Map();
    for (const one of own) count.set(one.account, (count.get(one.account) ?? 0) + 1);
    return { guild, own, count };
  });
  const all = accounts.flatMap((one) => [...one.count.values()].map((value) => [one.guild, value]));
  const by = (test) => all.filter(([, value]) => test(value));
  console.log(`  ${name}: kont ${all.length}, postaci na konto średnio ${tenth(mean(all.map(([, value]) => value)))}; kont z 1: ${pct(by((value) => value === 1).length / all.length)}, z 2: ${pct(by((value) => value === 2).length / all.length)}, z 3 i więcej: ${pct(by((value) => value >= 3).length / all.length)}`);
  for (const [kind, least, most] of [['1–9 aktywnych', 1, 9], ['10 i więcej', 10, 99]]) {
    const part = accounts.filter((one) => (active.get(one.guild)?.length ?? 0) >= least && (active.get(one.guild)?.length ?? 0) <= most);
    console.log(`    gildie ${kind}: różnych kont ${quartiles(part.map((one) => [one.guild, one.count.size]), whole)}, postaci ${quartiles(part.map((one) => [one.guild, one.own.length]), whole)}`);
  }
}
console.log('\n== Towarzysze aktywnych członków (na puste miejsca)');
for (const [name, least, most] of [['1–9 aktywnych', 1, 9], ['10 i więcej', 10, 99]]) {
  const some = kindOf(least, most).flatMap(([guild, list]) => list.map((one) => [guild, one.companions ?? 0]));
  console.log(`  gildie ${name}: ma choć jednego ${share(some.map(([guild, count]) => [guild, count >= 1 ? 1 : 0]))}, dwóch albo więcej ${share(some.map(([guild, count]) => [guild, count >= 2 ? 1 : 0]))}`);
}

// The fives of the days gone by: every member in the game that day (`part`
// of them) sits down in its band at its first moment of the day, in the
// first five of the band with a place and nobody of its account. A full
// five sets out at once, the rest at midnight.
const DAYS = Array.from({ length: Math.min(9, dayOf(now) - dayOf(midnight(14))) }, (_, index) => dayOf(midnight(14)) + index);
function played(part, wide, high, seed) {
  const draw = random(seed);
  const fives = [];
  for (const [guild, list] of active) {
    const groups = bands(list.map((one) => one.classLevel), wide, high);
    const bandOf = (one) => groups.findIndex((group) => one.classLevel >= group[0] && one.classLevel <= group.at(-1));
    for (const day of DAYS) {
      const start = day * DAY - HOUR;
      const here = list
        .filter((one) => one.joined <= start)
        .map((one) => ({ one, at: (moments.get(one.id) ?? []).find((at) => at >= start && at < start + DAY) }))
        .filter(({ at }) => at !== undefined && draw() < part)
        .sort((a, b) => a.at - b.at);
      const open = [];
      for (const { one, at } of here) {
        const band = bandOf(one);
        let five = open.find((each) => each.band === band && each.left === null && each.seats.every((seat) => seat.one.account !== one.account));
        if (!five) {
          five = { guild, day, band, bandSize: groups[band].length, size: list.length, seats: [], left: null };
          open.push(five);
          fives.push(five);
        }
        five.seats.push({ one, at });
        if (five.seats.length === 5) five.left = at;
      }
      for (const five of open) {
        five.full = five.left !== null;
        five.left ??= start + DAY;
      }
    }
  }
  return fives;
}
const runs = (part, wide, high) => Array.from({ length: part === 1 ? 1 : RUNS }, (_, run) => played(part, wide, high, 1000 + run)).flat();

console.log('\n== Jak zapełniałyby się piątki 14–22.12 (każdy siada przy pierwszej wizycie dnia)');
for (const [wide, high] of [[30, 50], [50, 75], [100, 150]]) {
  for (const part of [1, 0.75, 0.5]) {
    const all = runs(part, wide, high);
    for (const [name, least, most] of [['1–9 aktywnych', 1, 9], ['10 i więcej', 10, 99]]) {
      const some = all.filter((five) => five.size >= least && five.size <= most);
      if (new Set(some.map((five) => five.guild)).size < MIN_GUILDS) {
        console.log(`  zakres ${wide}/${high}, gra ${pct(part)}, gildie ${name}: mniej niż 3 gildie`);
        continue;
      }
      const seats = some.flatMap((five) => five.seats.map(() => [five.guild, five.full ? 1 : 0]));
      const full = some.filter((five) => five.full);
      const perDay = [...new Set(some.map((five) => five.guild))].map((guild) => [guild, some.filter((five) => five.guild === guild).length / (DAYS.length * (part === 1 ? 1 : RUNS))]);
      const wait = full.flatMap((five) => five.seats.map((seat) => [five.guild, (five.left - seat.at) / HOUR]));
      const rest = some.filter((five) => !five.full);
      console.log(`  zakres ${wide}/${high}, gra ${pct(part)}, gildie ${name}: piątek dziennie na gildię ${quartiles(perDay)}; członków w pełnych piątkach ${share(seats)}; od zajęcia miejsca do wyruszenia pełnej (h) ${quartiles(wait)}; o północy czekało osób: 1 w ${pct(rest.filter((five) => five.seats.length === 1).length / rest.length)}, 2 w ${pct(rest.filter((five) => five.seats.length === 2).length / rest.length)}, 3–4 w ${pct(rest.filter((five) => five.seats.length >= 3).length / rest.length)} niepełnych`);
    }
  }
}

// The vote: a five that set out at `left`; each of it votes at its next
// moment in the game (the one who filled it at once), for one of two with
// the chance `agree` for the same. Most of those who went ends it. `ahead`:
// the choice may be made from the start; else only from `opens` hours on.
console.log('\n== Głosowanie: kiedy większość piątki jest zgodna (od wyruszenia, h)');
const fives = [...runs(0.75, 50, 75)].filter((five) => five.seats.length >= 2 && five.left < now - 14 * HOUR);
const draw = random(7);
for (const opens of [0, 2, 4]) {
  for (const agree of [0.5, 0.7]) {
    const ended = fives.map((five) => {
      const need = Math.floor(five.seats.length / 2) + 1;
      const from = five.left + opens * HOUR;
      const votes = five.seats
        .map(({ one }) => ({ at: (moments.get(one.id) ?? []).find((at) => at >= from) ?? Infinity, yes: draw() < agree }))
        .sort((a, b) => a.at - b.at);
      const count = { true: 0, false: 0 };
      for (const { at, yes } of votes) if (++count[yes] >= need) return [five.guild, (at - five.left) / HOUR, votes];
      return [five.guild, Infinity, votes];
    });
    const by = (hours) => share(ended.map(([guild, value]) => [guild, value <= hours ? 1 : 0]));
    const three = (hours) => share(ended.map(([guild, , votes], index) => [guild, votes.filter((vote) => (vote.at - fives[index].left) / HOUR <= hours).length >= Math.floor(votes.length / 2) + 1 ? 1 : 0]));
    console.log(`  głosy od ${opens}. godziny, zgodność ${pct(agree)}: większość do 2 h ${by(2)}, 3 h ${by(3)}, 4 h ${by(4)}, 6 h ${by(6)}, 8 h ${by(8)}, 12 h ${by(12)}; choć połowa była w grze do 2 h ${three(2)}, 4 h ${three(4)}, 6 h ${three(6)}, 8 h ${three(8)}`);
  }
}
const night = (five) => { const hour = (((five.left + HOUR) % DAY) + DAY) % DAY / HOUR; return hour >= 22 || hour < 6; };
for (const [name, test] of [['wyruszyły 6:00–22:00', (five) => !night(five)], ['wyruszyły 22:00–6:00', night]]) {
  const some = fives.filter(test);
  if (new Set(some.map((five) => five.guild)).size < MIN_GUILDS) continue;
  const seen = (hours) => share(some.map((five) => [five.guild, five.seats.filter(({ one }) => seenIn(one, five.left, five.left + hours * HOUR)).length / five.seats.length]));
  console.log(`  ${name} (${pct(some.length / fives.length)} piątek): z piątki zajrzało do 2 h ${seen(2)}, 4 h ${seen(4)}, 6 h ${seen(6)}, 8 h ${seen(8)}`);
}
