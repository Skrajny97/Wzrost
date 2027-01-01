// The Brama Wypraw's bosses in the live game, in sums (the author,
// 23.12.2026, after a player's words that the boss of the day lay dead at
// nine in the morning): for the bosses that came so far, how many fell and
// how long after midnight, how many of the members got to hit them, how many
// attacks they took and how hard an attack hits against the strength
// measured as the boss came; when in the day and on how many days of the
// week the members of the guilds come (from the times of their fights,
// trials, items and messages); and the week of 14 to 20.12.2026 played over
// with the members' real days, hours and strengths under other lengths of
// the bar. Only reading, with the deploy's Cloudflare token.
// The repository and its logs are public, so it prints no name, no id and
// nothing of one guild or one player: counts, quartiles and shares, only
// over at least MIN_GUILDS guilds, and a count of one or two as "<3".
// Run by .github/workflows/gate-census.yml, or by hand with the variables.
//
//   node tools/gate-census.mjs

import * as engine from '../src/engine/index.js';
import { loadData } from './validate-data.mjs';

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
const sql = async (place, text, params = []) => {
  const read = await cf(`/d1/database/${base.uuid}/query`, { method: 'POST', body: JSON.stringify({ sql: text, params }) });
  if (read.status !== 200) {
    console.log(`  błąd ${read.status} przy: ${place}`);
    return [];
  }
  return read.answer?.result?.[0]?.results ?? [];
};

const content = engine.buildContent(loadData());
const rules = content.guilds.gate;
// 0.8.69 (24.12.2026, 12:32 UTC) changed how hard everybody hits and, by the
// same measure, what is a usual attack (`typical`). A boss that came before
// it keeps the bar and the strengths of the old usual, and the attacks on it
// after the release are of another measure, so they are left out.
const RELEASE = Date.parse('2026-12-24T12:32:00Z');
const BEFORE = { ...content, guilds: { ...content.guilds, gate: { ...rules, typical: [[5, 581], [10, 866], [20, 2660], [30, 5940], [40, 7920], [50, 19500], [60, 23500], [75, 24300], [90, 49700], [100, 60400], [125, 92200], [150, 152000], [175, 230000], [200, 299000], [225, 404000], [250, 553000], [300, 1260000], [350, 1450000], [400, 1990000], [450, 2280000], [500, 2520000]] } } };
const typicalOf = (boss) => engine.gateTypical(boss.level, boss.came < RELEASE ? BEFORE : content);
// A blow of the class's day takes as much more as its bonus says, and two
// attacks of one character differ by about 4.5% (both measured, 24.12.2026).
const POWER = 1;
const NOISE = 0.045;
const HOUR = 3600000;
const DAY = 24 * HOUR;
const MIN_GUILDS = 3;
const now = Date.now();
const midnight = (day) => Date.parse(`2026-12-${day}T00:00:00+01:00`);
const dayOf = (at) => Math.floor((at + HOUR) / DAY);
const today = dayOf(now) * DAY - HOUR;
// The days of December so far with bosses of the week of bosses.
const DATES = Array.from({ length: 31 - 21 }, (_, index) => String(22 + index)).filter((date) => midnight(date) <= now);

const quantile = (values, share) => {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (sorted.length - 1) * share;
  const low = Math.floor(at);
  return sorted[low] + (sorted[Math.min(low + 1, sorted.length - 1)] - sorted[low]) * (at - low);
};
const mean = (values) => (values.length === 0 ? NaN : values.reduce((sum, one) => sum + one, 0) / values.length);
const few = (count) => (count > 0 && count < MIN_GUILDS ? '<3' : String(count));
const pct = (value) => (Number.isFinite(value) ? `${Math.round(100 * value)}%` : '-');
const plain = (value) => value.toFixed(2);
const clock = (value) => `${String(Math.floor(value)).padStart(2, '0')}:${String(Math.floor((value % 1) * 60)).padStart(2, '0')}`;
// The quartiles of `list` ([guild, value]) when at least three guilds are in it.
const quartiles = (list, show = plain) => {
  if (new Set(list.map(([guild]) => guild)).size < MIN_GUILDS) return 'mniej niż 3 gildie';
  const values = list.map(([, value]) => value);
  return `${show(quantile(values, 0.25))} / ${show(quantile(values, 0.5))} / ${show(quantile(values, 0.75))}`;
};
const share = (list) => (new Set(list.map(([guild]) => guild)).size < MIN_GUILDS ? 'mniej niż 3 gildie' : pct(mean(list.map(([, value]) => value))));

const members = await sql('członkowie', "SELECT m.character_id AS id, m.guild_id AS guild, m.joined_at AS joined, c.seen_at AS seen, c.class_id AS class, c.level FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE c.role IN ('player', 'aside')");
const bosses = await sql(
  'bossowie',
  `SELECT g.id, g.stage - ${engine.GATE_STAGE} AS stage, e.guild_id AS guild, e.starts, g.monster_id AS monster, g.level, g.max_hp AS max, g.hp, g.created_at AS came, g.fallen_at AS fell, g.strengths FROM guild_expedition_guardians g JOIN guild_expeditions e ON e.id = g.expedition_id WHERE g.stage > ${engine.GATE_STAGE}`,
);
const hits = await sql('ataki', `SELECT h.guardian_id AS boss, h.character_id AS id, h.damage, h.created_at AS at FROM guild_expedition_hits h JOIN guild_expedition_guardians g ON g.id = h.guardian_id WHERE g.stage > ${engine.GATE_STAGE} ORDER BY h.id`);
const rallies = await sql('zbiórki', 'SELECT guild_id AS guild, starts_at AS starts, ends_at AS ends FROM guild_rallies WHERE ends_at >= ?', [midnight(14)]);
const [cuts] = await sql('podcięcia', "SELECT COUNT(*) AS n, COUNT(DISTINCT guild_id) AS guilds FROM guild_undercuts WHERE target LIKE 'guardian:%' AND created_at >= ?", [midnight(22)]);

// The hours each member did something in: a fight of a guild's, of the
// Arena, a trial, an item that came, a message. A query a table, as D1
// takes few parts of a UNION.
const events = [];
const strikes = [];
for (const [table, column, id, own = ''] of [
  ['guild_expedition_hits', 'created_at', 'character_id'],
  ['guild_beast_hits', 'created_at', 'character_id'],
  ['arena_fights', 'created_at', 'attacker_id'],
  ['team_arena_fights', 'created_at', 'attacker_id'],
  ['guild_trials', 'done_at', 'character_id'],
  ['conquest_attacks', 'at', 'character_id'],
  ['chat_messages', 'created_at', 'character_id'],
  ['items', 'created_at', 'character_id', 'e.character_id IN (SELECT character_id FROM guild_members) AND '],
]) {
  const rows = await sql(
    table,
    `SELECT e.${id} AS id, MIN(e.${column}) AS at, MAX(e.${column}) AS last, COUNT(*) AS n FROM ${table} e JOIN guild_members m ON m.character_id = e.${id} WHERE ${own}e.${column} >= ? AND (e.${column} + 3600000) % 86400000 <> 0 GROUP BY e.${id}, CAST((e.${column} + 3600000) / 3600000 AS INTEGER)`,
    [midnight(11)],
  );
  events.push(...rows);
  if (table === 'guild_expedition_hits' || table === 'guild_beast_hits') strikes.push(...rows.map((row) => ({ ...row, beast: table === 'guild_beast_hits' })));
}
const beasts = await sql('Bestie', 'SELECT guild_id AS guild, created_at AS came, fallen_at AS fell, week FROM guild_beasts WHERE created_at >= ?', [midnight(11)]);

const memberById = new Map(members.map((one) => [one.id, one]));
const guilds = new Map();
for (const one of members) guilds.set(one.guild, [...(guilds.get(one.guild) ?? []), one]);
// Each member's days: the first moment of each, and the hours of it.
const days = new Map();
for (const { id, at, last } of events) {
  const own = days.get(id) ?? days.set(id, new Map()).get(id);
  const day = own.get(dayOf(at)) ?? own.set(dayOf(at), { first: at, last, hours: new Set() }).get(dayOf(at));
  day.first = Math.min(day.first, at);
  day.last = Math.max(day.last, last);
  day.hours.add(new Date(at + HOUR).getUTCHours());
}
const came = (id, at) => days.get(id)?.get(dayOf(at)) ?? null;
// Whether a member was in the game on that day: by its traces, or (today and
// yesterday, nearly exact) by its last visit.
const present = (one, day) => Boolean(days.get(one.id)?.has(day)) || (day >= dayOf(now) - 1 && one.seen >= day * DAY - HOUR);
const inRally = (guild, at) => rallies.some((one) => one.guild === guild && one.starts <= at && at < one.ends);

for (const boss of bosses) {
  boss.measured = new Map(JSON.parse(boss.strengths ?? '[]'));
  boss.hits = hits.filter((one) => one.boss === boss.id);
  boss.size = boss.measured.size;
}
// The mean of a member's measured strengths.
const strengthOf = new Map();
for (const boss of bosses) for (const [id, strength] of boss.measured) strengthOf.set(id, [...(strengthOf.get(id) ?? []), strength]);
for (const [id, list] of strengthOf) strengthOf.set(id, mean(list));

console.log(`== Brama Wypraw (stan na ${new Date(now + HOUR).toISOString().slice(0, 16)}, czas polski)`);
console.log(`  gildii z członkami: ${few(guilds.size)}, członków: ${members.length}, bossów, którzy przyszli: ${bosses.length}, ataków: ${hits.length}`);
console.log(`  członków w grze dziś (ostatnia wizyta): ${members.filter((one) => one.seen >= today).length}, dziś z jakimś śladem w bazie: ${members.filter((one) => came(one.id, now)).length}`);
console.log(`  podcięć na bossach: ${cuts?.guilds >= MIN_GUILDS ? cuts.n : '<3 gildie'}, zbiórek od 22.12: ${few(new Set(rallies.filter((one) => one.starts >= midnight(22)).map((one) => one.guild)).size)} gildii`);

// The bands of guilds, by the members measured: each at least three guilds.
const BANDS = [['wszystkie', 1, 99], ['1–4', 1, 4], ['5–9', 5, 9], ['10–14', 10, 14], ['15 i więcej', 15, 99], ['1–7', 1, 7], ['8 i więcej', 8, 99]];
for (const date of DATES) {
  const start = midnight(date);
  const end = Math.min(now, start + DAY);
  const stage = ((Number(date) - 21) % 7) + 1;
  const all = bosses.filter((boss) => boss.stage === stage && boss.came >= start - DAY && boss.came < start + DAY);
  if (all.length === 0) continue;
  console.log(`\n== Bossowie z ${date}.12 (${date === '22' ? 'stanęli w dniu startu, około 13:40' : 'od północy'}); kwartyle: 25% / 50% / 75%`);
  for (const [name, least, most] of BANDS) {
    const some = all.filter((boss) => boss.size >= least && boss.size <= most);
    if (some.length < MIN_GUILDS) {
      if (some.length > 0) console.log(`  ${name}: mniej niż 3 gildie`);
      continue;
    }
    const down = some.filter((boss) => boss.hp <= 0);
    const onDay = down.filter((boss) => boss.fell < start + DAY);
    console.log(`  ${name}: przyszło ${some.length}, nietkniętych ${few(some.filter((boss) => boss.hits.length === 0).length)}, padło ${few(down.length)}, w swoim dniu ${few(onDay.length)}; policzonych członków ${quartiles(some.map((boss) => [boss.guild, boss.size]), (value) => value.toFixed(0))}`);
    if (onDay.length >= MIN_GUILDS) {
      console.log(`    godzina upadku: ${quartiles(onDay.map((boss) => [boss.guild, (boss.fell - start) / HOUR]), clock)}; od przyjścia do upadku (h): ${quartiles(onDay.map((boss) => [boss.guild, (boss.fell - boss.came) / HOUR]))}`);
      console.log(`    od pierwszego ciosu do upadku (h): ${quartiles(onDay.map((boss) => [boss.guild, (boss.fell - boss.hits[0].at) / HOUR]))}`);
      console.log(`    ataków do upadku na policzonego członka: ${quartiles(onDay.map((boss) => [boss.guild, boss.hits.length / boss.size]))}; atakujących: ${quartiles(onDay.map((boss) => [boss.guild, new Set(boss.hits.map((one) => one.id)).size]), (value) => value.toFixed(0))}`);
    }
    const rows = some.map((boss) => {
      const mine = guilds.get(boss.guild) ?? [];
      const attackers = new Set(boss.hits.filter((one) => one.at < end).map((one) => one.id));
      const here = mine.filter((one) => attackers.has(one.id) || (present(one, dayOf(start)) && (came(one.id, start)?.last ?? now) >= boss.came));
      const until = boss.hp <= 0 && boss.fell < end ? boss.fell : end;
      const could = here.filter((one) => attackers.has(one.id) || (came(one.id, start) && came(one.id, start).first <= until));
      const used = boss.hits.filter((one) => one.at < end).length;
      const strengths = [...boss.measured.values()];
      const strong = boss.hits.filter((one, index) => boss.hits.findIndex((other) => other.id === one.id) === index).reduce((sum, one) => sum + (boss.measured.get(one.id) ?? 0), 0);
      return { guild: boss.guild, attackers: attackers.size, measured: boss.size, here: here.length, could: could.length, used, fell: boss.hp <= 0 && boss.fell < end, strong: strong / strengths.reduce((sum, one) => sum + one, 0) };
    });
    const at = (list, value) => list.filter((one) => Number.isFinite(value(one))).map((one) => [one.guild, value(one)]);
    console.log(`    atakujący / policzeni: ${quartiles(at(rows, (one) => one.attackers / one.measured), pct)}; część zmierzonej siły, którą mają: ${quartiles(at(rows, (one) => one.strong), pct)}`);
    console.log(`    będący tego dnia w grze / policzeni: ${quartiles(at(rows, (one) => one.here / one.measured), pct)}; atakujący / będący w grze: ${quartiles(at(rows, (one) => one.attackers / one.here), pct)}`);
    const fallen = rows.filter((one) => one.fell);
    console.log(`    gdzie padł: weszli przed upadkiem / będący tego dnia w grze: ${quartiles(at(fallen, (one) => one.could / one.here), pct)}; z tych, co zdążyli, zaatakowało: ${quartiles(at(rows, (one) => one.attackers / one.could), pct)}`);
    console.log(`    ataki użyte z możliwych (3 na będącego w grze): ${quartiles(at(rows, (one) => one.used / (3 * one.here)), pct)}; (3 na policzonego): ${quartiles(at(rows, (one) => one.used / (3 * one.measured)), pct)}; ataków na atakującego: ${quartiles(at(rows, (one) => one.used / one.attackers))}`);
  }
}

// How hard the attacks hit against the measured strength, the killing blows
// left out (they take only what the bar had left).
const blows = bosses.flatMap((boss) =>
  boss.hits
    .filter((one, index) => !(boss.hp <= 0 && index === boss.hits.length - 1) && boss.measured.get(one.id) > 0 && (boss.came >= RELEASE || one.at < RELEASE))
    .map((one) => {
      const member = memberById.get(one.id);
      const ratio = one.damage / (typicalOf(boss) * boss.measured.get(one.id));
      return { guild: boss.guild, id: one.id, ratio, day: Boolean(member) && engine.classOfDay(member.class, one.at, content), rally: inRally(boss.guild, one.at) };
    }),
);
console.log('\n== Obrażenia ataku wobec zmierzonej siły (1 = zwykły atak z chwili przyjścia bossa), bez ostatnich ciosów');
for (const [name, some] of [
  ['wszystkie', blows],
  ['bez klasy dnia i bez zbiórki', blows.filter((one) => !one.day && !one.rally)],
  ['klasa dnia, bez zbiórki', blows.filter((one) => one.day && !one.rally)],
  ['w czasie zbiórki', blows.filter((one) => one.rally)],
  ['siła do 1', blows.filter((one) => strengthOf.get(one.id) <= 1)],
  ['siła ponad 1', blows.filter((one) => strengthOf.get(one.id) > 1)],
]) console.log(`  ${name}: ataków ${some.length}, ${quartiles(some.map((one) => [one.guild, one.ratio]))}`);
const strong = [...strengthOf].map(([id, strength]) => [memberById.get(id)?.guild ?? 0, strength]);
console.log(`  zmierzona siła członków: ${quartiles(strong)}, 90%: ${plain(quantile(strong.map(([, one]) => one), 0.9))} (członków ${strong.length})`);
const latest = [...new Map(bosses.map((boss) => [boss.guild, boss])).values()].filter((boss) => boss.size >= 5);
const top = (boss, part) => {
  const sorted = [...boss.measured.values()].sort((a, b) => b - a);
  const count = Math.max(1, Math.round(sorted.length * part));
  return sorted.slice(0, count).reduce((sum, one) => sum + one, 0) / sorted.reduce((sum, one) => sum + one, 0);
};
console.log(`  w gildiach z co najmniej 5 policzonymi (${few(latest.length)}): część siły, którą ma najsilniejsza trzecia członków: ${quartiles(latest.map((boss) => [boss.guild, top(boss, 1 / 3)]), pct)}`);
const barOf = bosses.map((boss) => [boss.guild, boss.max / (typicalOf(boss) * [...boss.measured.values()].reduce((sum, one) => sum + one, 0))]);
console.log(`  pasek w zwykłych atakach wszystkich policzonych: ${quartiles(barOf)}`);

// When the members come and on how many days: the whole week of 14–20.12.
const week = Array.from({ length: 7 }, (_, index) => dayOf(midnight(14) + index * DAY));
const settled = members.filter((one) => one.joined <= midnight(14) && [...week].some((day) => days.get(one.id)?.has(day)));
const playing = [...guilds.values()].filter((list) => list.filter((one) => settled.includes(one)).length >= 2).length;
console.log(`\n== Kiedy członkowie gildii są w grze (14–20.12; członków z choć jednym dniem: ${settled.length}, gildii: ${few(playing)})`);
const firsts = settled.flatMap((one) => week.flatMap((day) => (days.get(one.id).get(day) ? [{ day, hour: (days.get(one.id).get(day).first + HOUR - day * DAY) / HOUR, last: (days.get(one.id).get(day).last + HOUR - day * DAY) / HOUR, hours: days.get(one.id).get(day).hours.size, id: one.id }] : [])));
const spread = (list, value) => Array.from({ length: 8 }, (_, slot) => `${String(slot * 3).padStart(2, '0')}–${String(slot * 3 + 3).padStart(2, '0')} ${pct(list.filter((one) => value(one) >= slot * 3 && value(one) < slot * 3 + 3).length / list.length)}`).join(', ');
console.log(`  pierwszy ślad dnia: ${spread(firsts, (one) => one.hour)}`);
console.log(`  pierwszy ślad, pn–pt: ${spread(firsts.filter((one) => one.day < week[5]), (one) => one.hour)}`);
console.log(`  pierwszy ślad, sb–nd: ${spread(firsts.filter((one) => one.day >= week[5]), (one) => one.hour)}`);
console.log(`  ostatni ślad dnia: ${spread(firsts, (one) => one.last)}`);
console.log(`  po godzinach, ilu z będących danego dnia już było: ${[1, 3, 6, 8, 9, 10, 12, 15, 18, 20, 22].map((hour) => `do ${hour}:00 ${pct(firsts.filter((one) => one.hour < hour).length / firsts.length)}`).join(', ')}`);
console.log(`  godzin z jakimś śladem w dniu: ${[0.25, 0.5, 0.75].map((part) => quantile(firsts.map((one) => one.hours), part).toFixed(0)).join(' / ')}`);
const known = firsts.filter((one) => strengthOf.has(one.id));
const middle = quantile(known.map((one) => strengthOf.get(one.id)), 0.5);
console.log(`  silniejsza połowa: do 3:00 ${pct(mean(known.filter((one) => strengthOf.get(one.id) >= middle).map((one) => (one.hour < 3 ? 1 : 0))))}, do 9:00 ${pct(mean(known.filter((one) => strengthOf.get(one.id) >= middle).map((one) => (one.hour < 9 ? 1 : 0))))}; słabsza połowa: do 3:00 ${pct(mean(known.filter((one) => strengthOf.get(one.id) < middle).map((one) => (one.hour < 3 ? 1 : 0))))}, do 9:00 ${pct(mean(known.filter((one) => strengthOf.get(one.id) < middle).map((one) => (one.hour < 9 ? 1 : 0))))}`);
const dayCount = settled.map((one) => week.filter((day) => days.get(one.id).has(day)).length);
console.log(`  dni w grze z 7: ${[1, 2, 3, 4, 5, 6, 7].map((count) => `${count}: ${pct(dayCount.filter((one) => one === count).length / dayCount.length)}`).join(', ')}`);
// The kinds of guild: the guilds with at least 3 such members, in thirds by
// the share of their members' days in the game.
const kinds = [...guilds]
  .map(([guild, list]) => {
    const own = list.filter((one) => settled.includes(one));
    return { guild, size: own.length, perDay: mean(week.map((day) => own.filter((one) => days.get(one.id).has(day)).length)), steady: mean(own.map((one) => (week.filter((day) => days.get(one.id).has(day)).length >= 6 ? 1 : 0))), rare: mean(own.map((one) => (week.filter((day) => days.get(one.id).has(day)).length <= 2 ? 1 : 0))) };
  })
  .filter((one) => one.size >= 3)
  .sort((a, b) => b.perDay / b.size - a.perDay / a.size);
const third = Math.max(MIN_GUILDS, Math.ceil(kinds.length / 3));
for (let at = 0; at < kinds.length; at += third) {
  const some = kinds.slice(at, at + third);
  if (some.length < MIN_GUILDS) {
    console.log(`  reszta gildii (${few(some.length)}): mniej niż 3`);
    continue;
  }
  console.log(`  ${some.length} gildii: członków ${quartiles(some.map((one) => [one.guild, one.size]), (value) => value.toFixed(0))}, w grze danego dnia ${quartiles(some.map((one) => [one.guild, one.perDay / one.size]), pct)}, grają 6–7 dni ${pct(mean(some.map((one) => one.steady)))}, 1–2 dni ${pct(mean(some.map((one) => one.rare)))}`);
}

// Who strikes on a day when something stands to be struck, whole: the days
// a guild's Bestia stood from midnight to midnight, and 22.12, when it had
// the Bestia or the boss of the Brama (or both) to strike.
const strikeDays = new Map();
for (const one of strikes) {
  const key = `${one.id}:${dayOf(one.at)}`;
  const own = strikeDays.get(key) ?? strikeDays.set(key, { beast: 0, gate: 0 }).get(key);
  own[one.beast ? 'beast' : 'gate'] += one.n;
}
const beastStood = (guild, day) => beasts.some((one) => one.guild === guild && one.came < day * DAY - HOUR + 6 * HOUR && (one.fell === null || one.fell >= (day + 1) * DAY - HOUR));
const activeOn = (one, day) => present(one, day - 1) || present(one, day - 2);
console.log('\n== Ilu członków bije, gdy jest co bić cały dzień (Bestia stała od północy do północy), przez dni 14–22.12');
const chanceRows = [];
for (let day = week[0]; day < dayOf(now); day++) {
  for (const [guild, list] of guilds) {
    if (!beastStood(guild, day)) continue;
    const own = list.filter((one) => one.joined <= day * DAY - HOUR);
    const active = own.filter((one) => activeOn(one, day));
    const here = own.filter((one) => present(one, day));
    const struckNow = own.filter((one) => strikeDays.has(`${one.id}:${day}`));
    if (active.length < 2) continue;
    chanceRows.push({ guild, day, size: active.length, active: struckNow.length / active.length, here: here.length / active.length, of: here.length > 0 ? struckNow.length / here.length : 0, hits: struckNow.map((one) => strikeDays.get(`${one.id}:${day}`).beast).filter((count) => count > 0) });
  }
}
for (const [name, some] of [['wszystkie', chanceRows], ['2–9 aktywnych', chanceRows.filter((one) => one.size < 10)], ['10 i więcej', chanceRows.filter((one) => one.size >= 10)]]) {
  if (new Set(some.map((one) => one.guild)).size < MIN_GUILDS) {
    console.log(`  ${name}: mniej niż 3 gildie`);
    continue;
  }
  console.log(`  ${name}: dni gildii ${some.length}; bijący / aktywni (2 dni): ${quartiles(some.map((one) => [one.guild, one.active]), pct)}; będący w grze / aktywni: ${quartiles(some.map((one) => [one.guild, one.here]), pct)}; bijący / będący w grze: ${quartiles(some.map((one) => [one.guild, one.of]), pct)}; ataków na Bestię na bijącego średnio ${plain(mean(some.flatMap((one) => one.hits)))}`);
}

// The least of it on any day: the members of the last days who attacked
// anything of the guild's, whether or not it stood all day.
const podboj = new Set((await sql('Podbój', 'SELECT DISTINCT character_id AS id, CAST((at + 3600000) / 86400000 AS INTEGER) AS day FROM conquest_attacks WHERE at >= ?', [midnight(14)])).map((one) => `${one.id}:${one.day}`));
for (const date of ['19', '20', '21', '22', '23']) {
  const day = dayOf(midnight(date));
  const rows = [...guilds].flatMap(([guild, list]) => {
    const own = list.filter((one) => one.joined <= day * DAY - HOUR && activeOn(one, day));
    if (own.length < 10) return [];
    const at = (test) => own.filter(test).length / own.length;
    return [{ guild, brama: at((one) => strikeDays.has(`${one.id}:${day}`)), any: at((one) => strikeDays.has(`${one.id}:${day}`) || podboj.has(`${one.id}:${day}`)) }];
  });
  console.log(`  ${date}.12, gildie z 10 i więcej aktywnymi (${few(rows.length)}): Bestię albo bossa zaatakowało ${quartiles(rows.map((one) => [one.guild, one.brama]), pct)} aktywnych; Bestię, bossa albo Podbój ${quartiles(rows.map((one) => [one.guild, one.any]), pct)}`);
}
const opened = await sql(
  'skrzynie',
  `SELECT x.character_id AS id, m.guild_id AS guild, EXISTS (SELECT 1 FROM guild_expedition_hits h JOIN guild_expedition_guardians g ON g.id = h.guardian_id JOIN guild_expeditions e ON e.id = g.expedition_id WHERE h.character_id = x.character_id AND g.stage = x.stage AND e.week = x.week) AS struck
   FROM guild_expedition_chests x LEFT JOIN guild_members m ON m.character_id = x.character_id WHERE x.stage > ${engine.GATE_STAGE}`,
);
if (new Set(opened.map((one) => one.guild)).size >= MIN_GUILDS) console.log(`  skrzyń bossów otwartych: ${opened.length}, w tym połówek (bez ataku): ${few(opened.filter((one) => !one.struck).length)}`);

// Those who were in the game before the boss of 23.12 fell and did not
// attack it: how many of them were in the game after the fall too.
const idle = bosses.filter((boss) => boss.stage === 3 && boss.hp <= 0).flatMap((boss) => {
  const struckIt = new Set(boss.hits.map((one) => one.id));
  return (guilds.get(boss.guild) ?? []).flatMap((one) => {
    const day = days.get(one.id)?.get(dayOf(boss.fell));
    return day && day.first <= boss.fell && !struckIt.has(one.id) ? [[boss.guild, Math.max(day.last, one.seen ?? 0) > boss.fell + HOUR ? 1 : 0]] : [];
  });
});
console.log(`  weszli 23.12 przed upadkiem bossa i nie zaatakowali: ${idle.length}, z nich w grze także ponad godzinę po upadku: ${share(idle)}`);

// Each member's habit: how often it strikes on a day in the game with
// something to strike, drawn towards its guild's; and the attacks it makes.
const habit = new Map();
const guildHabit = new Map();
const tally = (one, day) => (beastStood(one.guild, day) && present(one, day) ? [strikeDays.has(`${one.id}:${day}`) ? 1 : 0] : []);
for (const [guild, list] of guilds) guildHabit.set(guild, list.flatMap((one) => Array.from({ length: dayOf(now) - week[0] }, (_, index) => tally(one, week[0] + index)).flat()));
const every = mean([...guildHabit.values()].flat());
for (const [guild, list] of guilds) {
  const some = guildHabit.get(guild);
  const usual = (some.reduce((sum, one) => sum + one, 0) + 5 * every) / (some.length + 5);
  for (const one of list) {
    const own = Array.from({ length: dayOf(now) - week[0] }, (_, index) => tally(one, week[0] + index)).flat();
    habit.set(one.id, (own.reduce((sum, hit) => sum + hit, 0) + 2 * usual) / (own.length + 2));
  }
}
// The attacks a member who attacks a boss makes on it (some stop as it falls).
const triesMean = hits.length / new Set(hits.map((one) => `${one.id}:${one.boss}`)).size;
const residual = new Map();
for (const one of blows) residual.set(one.guild, [...(residual.get(one.guild) ?? []), one.ratio / (one.day ? content.guilds.classDay.power ** POWER : 1)]);
const pooled = mean([...residual.values()].flat());
const tactic = (guild) => ((residual.get(guild)?.length ?? 0) * mean(residual.get(guild) ?? [0]) + 6 * pooled) / ((residual.get(guild)?.length ?? 0) + 6);
console.log(`  dalej przyjęte: ataków na bijącego ${plain(triesMean)}, premie poza klasą dnia (podcięcia, zbiórki, rozwój od pomiaru): średnio ×${plain(pooled)}, po gildiach ${quartiles([...residual].filter(([, list]) => list.length >= 5).map(([guild, list]) => [guild, mean(list)]))}`);

// How many of the members counted have to attack for a boss to fall, under
// other lengths of the bar: they come one after another at random, each
// with its measured strength, its class's day and its guild's bonuses.
const LENGTHS = [1, 1.25, 1.4, 1.5, 1.6, 1.7, 1.75, 2];
const NEMESIS = [2, 2.25, 2.5, 2.75, 3];
const crews = [...new Map(bosses.map((boss) => [boss.guild, boss])).values()].map((boss) => ({ guild: boss.guild, list: [...boss.measured].map(([id, strength]) => ({ id, strength, class: memberById.get(id)?.class ?? 'warrior' })) }));
const big = crews.filter((crew) => crew.list.length >= 8);
const noon = (stage) => midnight(20 + stage) + 12 * HOUR;
function needed(crew, stage, attacks, perHead, bonus, rng) {
  let left = attacks * engine.strikeHpGrowth(content) * crew.list.reduce((sum, one) => sum + engine.gateStrength(one.strength, [], content), 0);
  const order = crew.list.map((one) => [rng.next(), one]).sort((a, b) => a[0] - b[0]).map(([, one]) => one);
  for (const [index, one] of order.entries()) {
    left -= perHead * one.strength * (engine.classOfDay(one.class, noon(stage), content) ? content.guilds.classDay.power ** POWER : 1) * bonus;
    if (left <= 0) return (index + 1 + left / (perHead * one.strength * bonus)) / order.length;
  }
  return NaN;
}
const stagesDay = [1, 2, 3, 4, 5, 6];
const table = (crewList, stages, attacksOf, perHead, plainBonus) =>
  crewList.flatMap((crew) => {
    const rng = engine.createRng(`needed:${crew.guild}`);
    const tries = stages.flatMap((stage) => Array.from({ length: 60 }, () => needed(crew, stage, attacksOf(stage), perHead, plainBonus ? 1 : tactic(crew.guild), rng)));
    return [[crew.guild, tries.filter(Number.isFinite).length / tries.length < 0.5 ? 1.01 : quantile(tries.map((one) => (Number.isFinite(one) ? one : 1.01)), 0.5)]];
  });
const over = (value) => (value > 1 ? '>100%' : pct(value));
for (const [name, some] of [['wszystkie gildie', crews.filter((crew) => crew.list.length >= 2)], ['gildie z co najmniej 8 policzonymi', big]]) {
  if (some.length < MIN_GUILDS) continue;
  console.log(`\n== Jaka część policzonych członków musi zaatakować, żeby boss padł (${name}: ${some.length}; kwartyle)`);
  console.log(`  pasek               3 ataki każdy            prawdziwa średnia (${plain(triesMean)})     3 ataki, bez podcięć i zbiórek`);
  for (const length of LENGTHS) {
    const of = (stage) => length * rules.days[stage - 1].attacks;
    console.log(`  dni ×${String(length).padEnd(5)}       ${quartiles(table(some, stagesDay, of, 3, false), over).padEnd(24)} ${quartiles(table(some, stagesDay, of, triesMean, false), over).padEnd(28)} ${quartiles(table(some, stagesDay, of, 3, true), over)}`);
  }
  for (const [title, bars] of [['dziś', rules.days.map((one) => one.attacks)], ['×1,5', [1.8, 1.9, 2, 2, 2.1, 2.2]], ['×1,6', [1.9, 2, 2.1, 2.2, 2.25, 2.3]], ['×1,75', [2.1, 2.2, 2.3, 2.35, 2.45, 2.5]]]) {
    console.log(`  po dniach pn → sb, ${title} (${bars.join(' / ')}), prawdziwa średnia, mediana gildii: ${stagesDay.map((stage) => over(quantile(table(some, [stage], (at) => bars[at - 1], triesMean, false).map(([, one]) => one), 0.5))).join(' / ')}`);
  }
  for (const attacks of NEMESIS) {
    console.log(`  Nemezis ${String(attacks).padEnd(5)}       ${quartiles(table(some, [7], () => attacks, 3, false), over).padEnd(24)} ${quartiles(table(some, [7], () => attacks, triesMean, false), over).padEnd(28)} ${quartiles(table(some, [7], () => attacks, 3, true), over)}`);
  }
}

// The week of 14–20.12 over again: the guilds as they are now with the days
// and the first hours their members were really in the game, their measured
// strengths, their habit of striking, and the bosses as the game would send
// them; the bars of the days `bar` times as long, the Nemezis's `nemesis`.
function playGuild(guild, own, { bars = rules.days.map((one) => one.attacks), nemesis = rules.week.attacks, most = 1, growth = null }, seed) {
  const rng = engine.createRng(seed);
  const stages = engine.gateStages(content);
  const noise = () => Math.exp(NOISE * Math.sqrt(-2 * Math.log(1 - rng.next())) * Math.cos(2 * Math.PI * rng.next()));
  const usual = quantile(own.map((one) => strengthOf.get(one.id)).filter(Boolean).concat(0.5), 0.5);
  const power = (one) => strengthOf.get(one.id) ?? usual;
  const left = new Map();
  const counts = new Map();
  const fell = new Map();
  const rows = [];
  const come = (stage, day) => {
    const counted = own.filter((one) => [1, 2].some((back) => days.get(one.id).has(week[day] - back)));
    counts.set(stage, Math.max(1, counted.length));
    const attacks = stage === stages ? nemesis : bars[stage - 1];
    left.set(stage, attacks * (counted.length > 0 ? counted : own.slice(0, 1)).reduce((sum, one) => sum + engine.gateStrength(power(one) * noise(), [], content), 0) * (growth ? growth(Math.max(1, counted.length)) : engine.strikeHpGrowth(content)));
  };
  for (let day = 0; day < 7; day++) {
    if (day < stages - 1) come(day + 1, day);
    const here = own.flatMap((one) => (days.get(one.id).get(week[day]) ? [{ one, first: days.get(one.id).get(week[day]).first }] : [])).sort((a, b) => a.first - b.first);
    const struckBy = new Map();
    for (const { one, first } of here) {
      if (!rng.chance(most < 0 ? Math.max(-most, habit.get(one.id)) : Math.min(most, habit.get(one.id)))) continue;
      const count = rng.chance((triesMean - 1.5) / 1.5) ? 3 : rng.int(1, 2);
      for (let attack = 0; attack < count; attack++) {
        const states = engine.gateStates({ day, fallen: fell.keys() }, content);
        // The boss of the day first, then the missed ones.
        const open = states.flatMap((state, index) => (state === 'late' || state === 'today' ? [index + 1] : []));
        const stage = open[0];
        if (!stage) break;
        if (!left.has(stage)) come(stage, day);
        const strike = (engine.classOfDay(one.class, first, content) ? content.guilds.classDay.power ** POWER : 1) * tactic(guild);
        left.set(stage, left.get(stage) - power(one) * noise() * strike);
        struckBy.set(stage, (struckBy.get(stage) ?? new Set()).add(one.id));
        if (left.get(stage) <= 0) fell.set(stage, { day, at: first });
      }
    }
    const stage = day + 1;
    if (day < stages - 1 && here.length > 0) {
      const end = fell.get(stage)?.day === day ? fell.get(stage).at : Infinity;
      rows.push({ guild, onDay: end < Infinity ? 1 : 0, hour: end < Infinity ? (end + HOUR - week[day] * DAY) / HOUR : null, could: here.filter((one) => one.first <= end).length / here.length, by: (struckBy.get(stage)?.size ?? 0) / counts.get(stage) });
    }
  }
  const beaten = Array.from({ length: stages - 1 }, (_, index) => (fell.has(index + 1) ? 1 : 0)).reduce((sum, one) => sum + one, 0);
  return { rows, guild, came: beaten === stages - 1 ? 1 : 0, fell: fell.has(stages) ? 1 : 0, beaten };
}
const played = [...guilds].map(([guild, list]) => [guild, list.filter((one) => settled.includes(one))]).filter(([, own]) => own.length >= 2);
const groups = [['wszystkie', played], ['2–9 grających członków', played.filter(([, own]) => own.length < 10)], ['2–14 grających członków', played.filter(([, own]) => own.length < 15)], ['10 i więcej', played.filter(([, own]) => own.length >= 10)]];
console.log('\n== Tydzień 14–20.12 rozegrany na nowo z prawdziwymi dniami, godzinami, siłą i zwyczajem członków (60 razy na gildię)');
for (const [name, some] of groups) {
  if (some.length < MIN_GUILDS) {
    console.log(`  ${name}: mniej niż 3 gildie`);
    continue;
  }
  console.log(`  ${name} (gildii ${some.length}): weszło przed upadkiem | atakujący / policzeni | boss w swoim dniu | godzina upadku (25/50/75%) | pokonanych z 6 | Nemezis przychodzi | pada, gdy przyszła`);
  // The days' bars as they are now (rules.days) times these, and the
  // Nemezis's, with the members' habit of striking as it was, or at least
  // `eager` of those who come where the boss still stands (24.12.2026: of
  // those who came in time 74% struck, the Bestia, which stands all day,
  // 93%).
  const NOW = rules.days.map((one) => one.attacks);
  // The podcięcia's and the classes' part grows with the members counted:
  // none for one, whole from five (24.12.2026).
  const small = (count) => 1 + (engine.strikeHpGrowth(content) - 1) * Math.min(1, (count - 1) / 4);
  for (const [title, bars, nemesis, most, growth] of [
    ...[1, -0.75, -0.85, -0.95].map((most) => ['dziś', NOW, rules.week.attacks, most, small]),
  ]) {
    const all = some.flatMap(([guild, own]) => Array.from({ length: 60 }, (_, index) => playGuild(guild, own, { bars, nemesis, most, growth }, `census:${guild}:${index}`)));
    const rows = all.flatMap((one) => one.rows);
    const fallen = rows.filter((one) => one.hour !== null).map((one) => [one.guild, one.hour]);
    const met = all.filter((one) => one.came);
    console.log(`    dni ${title.padEnd(5)} Nemezis ${String(nemesis).padEnd(4)} bije ${most === 1 ? 'jak zwykle ' : `${most < 0 ? 'od' : 'do'} ${pct(Math.abs(most))} będących`.padEnd(11)} ${pct(mean(rows.map((one) => one.could))).padStart(5)} ${pct(mean(rows.map((one) => one.by))).padStart(5)} ${pct(mean(rows.map((one) => one.onDay))).padStart(5)}   ${quartiles(fallen, clock)}   ${mean(all.map((one) => one.beaten)).toFixed(1)}  ${pct(mean(all.map((one) => one.came))).padStart(5)}  ${new Set(met.map((one) => one.guild)).size >= MIN_GUILDS ? pct(mean(met.map((one) => one.fell))).padStart(5) : 'mniej niż 3 gildie'}`);
  }
}

// --- The week over again with the habits of 25 and 26.12 -------------------
// (the author, 27.12.2026: „zdecydowanie za szybko padają te Bestie,
// szczególnie Nemezis”). On those two days the bars were the present ones
// and the bosses stood long enough for nearly everybody to strike, so each
// day of the week is played as one of the two, drawn by guild: who struck,
// at what hour, how many times and how hard. Those who came only after the
// boss lay dead, or had attacks left as it fell, strike as often as the
// others of their guild did. `arrive`: the days the bosses come on, `bars`
// their attacks, `from` the first day of the Nemezis (once the others
// fell), `nemesis` its attacks, `above` the part of the strength over the
// usual that counts. Whoever comes strikes the boss that waits the longest.
const HABITS = ['25', '26'];
const WORKDAY = '23';
const NEW_RULES = Date.parse('2026-12-27T09:12:00Z');
const killing = (boss, one) => boss.hp <= 0 && one === boss.hits.at(-1);
const unitsOf = (boss, one) => one.damage / typicalOf(boss);
const bossById = new Map(bosses.map((boss) => [boss.id, boss]));
const steadyHits = bosses.filter((boss) => boss.came >= midnight(25) && boss.came < midnight(27)).flatMap((boss) => boss.hits.filter((one) => !killing(boss, one) && one.at < midnight(27) && boss.measured.get(one.id) > 0).map((one) => ({ guild: boss.guild, id: one.id, at: one.at, units: unitsOf(boss, one), ratio: unitsOf(boss, one) / boss.measured.get(one.id) })));
const byKey = (list, key) => list.reduce((all, one) => all.set(one[key], [...(all.get(one[key]) ?? []), one]), new Map());
const [hitsOfMember, hitsOfGuild] = [byKey(steadyHits, 'id'), byKey(steadyHits, 'guild')];
const allRatio = mean(steadyHits.map((one) => one.ratio));
const guildRatio = (guild) => { const own = hitsOfGuild.get(guild) ?? []; return (own.reduce((sum, one) => sum + one.ratio, 0) + 10 * allRatio) / (own.length + 10); };
// One attack of a member, in usual attacks: as its own of that day were
// (the class of the day, the rallies and the undercuts in them), or else of
// both days.
const attackOf = (guild, id, measured, start) => { const all = hitsOfMember.get(id) ?? []; const own = all.filter((one) => one.at >= start && one.at < start + DAY); if (own.length > 0) return mean(own.map((one) => one.units)); return all.length >= 2 ? mean(all.map((one) => one.units)) : (measured ?? strengthOf.get(id) ?? 0.5) * guildRatio(guild); };
const habits = new Map();
const workdays = new Map();
const lateness = [];
for (const [guild, list] of guilds) {
  for (const date of [...HABITS, WORKDAY]) {
    const [start, end] = [midnight(date), midnight(date) + DAY];
    const boss = bosses.find((one) => one.guild === guild && one.came >= start && one.came < end);
    // (Its strengths were still of the measure before 0.8.69.)
    const measured = date === WORKDAY ? bosses.find((one) => one.guild === guild && one.came >= midnight(25))?.measured : boss?.measured;
    if (!boss || !measured) continue;
    const own = bosses.filter((one) => one.guild === guild && one.came < end);
    const closed = own.some((one) => one.hp > 0 || one.fell >= end) ? end : Math.max(...own.map((one) => one.fell));
    const struckAt = byKey(own.flatMap((one) => one.hits).filter((one) => one.at >= start && one.at < end), 'id');
    const gone = [...struckAt.keys()].filter((id) => !list.some((one) => one.id === id)).map((id) => ({ id, class: null, joined: 0 }));
    const crew = [...list, ...gone].filter((one) => one.joined < end && (struckAt.has(one.id) || came(one.id, start))).map((one) => {
      const seen = came(one.id, start);
      const at = (struckAt.get(one.id) ?? []).map((hit) => hit.at).sort((a, b) => a - b);
      return { id: one.id, class: one.class, at, first: Math.min(seen?.first ?? Infinity, at[0] ?? Infinity), last: Math.max(seen?.last ?? 0, at.at(-1) ?? 0) };
    });
    const inTime = crew.filter((one) => one.first < closed - HOUR);
    // What stood at midnight, in usual attacks, and the day's own boss as it was.
    const before = own.filter((one) => one !== boss && one.came < start && (one.hp > 0 || one.fell >= start)).map((one) => (one.max - one.hits.filter((hit) => hit.at < start).reduce((sum, hit) => sum + hit.damage, 0)) / typicalOf(one));
    const kept = { start, closed, crew, before, real: boss.max / typicalOf(boss), stage: boss.stage, fellAt: boss.hp <= 0 ? boss.fell - start : Infinity, counted: [...measured], inTime: inTime.length, struck: inTime.filter((one) => one.at.length > 0).length };
    if (date === WORKDAY) { workdays.set(guild, [kept]); continue; }
    lateness.push([guild, inTime.length > 0 ? kept.struck / inTime.length : NaN]);
    habits.set(guild, [...(habits.get(guild) ?? []), kept]);
  }
}
const strikeShare = (guild) => { const own = habits.get(guild); const every2 = [...habits.values()].flat(); const pool = every2.reduce((sum, one) => sum + one.struck, 0) / Math.max(1, every2.reduce((sum, one) => sum + one.inTime, 0)); return (own.reduce((sum, one) => sum + one.struck, 0) + 6 * pool) / (own.reduce((sum, one) => sum + one.inTime, 0) + 6); };
const rulesWith = (above) => ({ ...content, guilds: { ...content.guilds, gate: { ...rules, strength: { ...rules.strength, above } } } });
const contentOf = new Map([0.7, 0.85, 1].map((above) => [above, rulesWith(above)]));
// A day's strikes in order: the real ones, and those that would still come
// had the boss not fallen.
function strikesOf(habit, often, rng) {
  return habit.crew.flatMap((one) => {
      const count = 3 - one.at.length;
      const later = Math.max(habit.closed, one.at.at(-1) ?? one.first);
      const more = count <= 0 ? [] : one.at.length > 0 ? (one.last > habit.closed && rng.chance(0.9) ? Array(count).fill(later) : []) : one.first > habit.closed ? (rng.chance(often) ? Array(3).fill(one.first) : []) : one.last > habit.closed + HOUR / 2 && rng.chance(often / 2) ? Array(3).fill(one.last) : [];
      return [...one.at, ...more].map((at) => ({ id: one.id, class: one.class, at: at - habit.start }));
    }).sort((a, b) => a.at - b.at);
}
const blow = (guild, id, habit, rng) => attackOf(guild, id, new Map(habit.counted).get(id), habit.start) * Math.exp(NOISE * Math.sqrt(-2 * Math.log(1 - rng.next())) * Math.cos(2 * Math.PI * rng.next()));
const barFor = (habit, attacks, game) => attacks * habit.counted.reduce((sum, [id, measured]) => sum + engine.gateStrength(measured, strengthOf.has(id) ? [strengthOf.get(id)] : [], game), 0) * engine.gateHpGrowth(habit.counted.length, content);
function replay(guild, { arrive = [0, 1, 2, 3, 4, 5], bars, from = 6, nemesis, above = rules.strength.above, work = false }, seed) {
  const rng = engine.createRng(seed);
  const own = (work && workdays.get(guild)) || habits.get(guild);
  // How many days a boss of the days stands alone, till the next one comes.
  const alone = arrive.length > 1 ? arrive[1] - arrive[0] : 1;
  const often = strikeShare(guild);
  const game = contentOf.get(above);
  const standing = [];
  const out = { guild, onDay: [], waits: [], hours: [], fallen: 0, nemesis: null };
  const bar = (habit, attacks) => barFor(habit, attacks, game);
  let used = 0;
  let could = 0;
  for (let day = 0; day < 7; day++) {
    const habit = rng.pick(own);
    if (arrive.includes(day)) standing.push({ day, left: bar(habit, bars[arrive.indexOf(day)]), kind: 'day' });
    const strikes = strikesOf(habit, often, rng);
    could += (3 * habit.counted.length) || 0;
    const come = () => { if (day >= from && out.nemesis === null && standing.every((one) => one.left <= 0) && standing.length === arrive.length) { out.nemesis = { day, at: null }; standing.push({ day, left: bar(habit, nemesis), kind: 'nemesis' }); } };
    for (const { id, at } of strikes) {
      come();
      const boss = standing.find((one) => one.left > 0);
      if (!boss) continue;
      used += 1;
      boss.left -= blow(guild, id, habit, rng);
      if (boss.left > 0) continue;
      if (boss.kind === 'nemesis') out.nemesis = { ...out.nemesis, at: day + at / DAY };
      else { out.fallen += 1; out.waits.push((day - boss.day) * 24 + at / HOUR); if (day === boss.day) out.hours.push(at / HOUR); out.onDay.push(day - boss.day < alone ? 1 : 0); }
    }
    come();
  }
  while (out.onDay.length < arrive.length) out.onDay.push(0);
  return { ...out, saturday: arrive.length === out.fallen && standing.filter((one) => one.kind === 'day').every((one) => one.left <= 0), used: used / could };
}
const DAYS = rules.days.map((one) => one.attacks);
const longer = (by) => DAYS.map((one) => one * by);
const CASES = [
  ['dziś', { bars: DAYS, nemesis: rules.week.attacks }],
  ['dni ×1,04, N 2,85', { bars: [2.55, 2.58, 2.61, 2.64, 2.67, 2.7], nemesis: 2.85 }],
  ['dziś, ponad 1', { bars: DAYS, nemesis: rules.week.attacks, above: 1 }],
  ['dni ×1,1, N 3,2', { bars: longer(1.1), nemesis: 3.2 }],
  ['dni ×1,2, N 3,5', { bars: longer(1.2), nemesis: 3.5 }],
  ['dni ×1,3, N 3,75', { bars: longer(1.3), nemesis: 3.75 }],
  ['dni ×1,5, N 4,2', { bars: longer(1.5), nemesis: 4.2 }],
  ['4 dni pn–cz, N od pt 6,5', { arrive: [0, 1, 2, 3], bars: DAYS.slice(2), from: 4, nemesis: 6.5 }],
  ['4 dni pn–cz, N od pt 7', { arrive: [0, 1, 2, 3], bars: DAYS.slice(2), from: 4, nemesis: 7 }],
  ['4 dni pn–cz, N od pt 7,5', { arrive: [0, 1, 2, 3], bars: DAYS.slice(2), from: 4, nemesis: 7.5 }],
  ['4 dni, N od pt 6,5, ponad 1', { arrive: [0, 1, 2, 3], bars: DAYS.slice(2), from: 4, nemesis: 6.5, above: 1 }],
  ['5 dni pn–pt, N od sb 4,5', { arrive: [0, 1, 2, 3, 4], bars: DAYS.slice(1), from: 5, nemesis: 4.5 }],
  ['3 po 2 dni ×2, N nd 2,75', { arrive: [0, 2, 4], bars: [4.9, 5, 5.1], nemesis: rules.week.attacks }],
  ['2 po 2 dni ×2, N od pt 6,5', { arrive: [0, 2], bars: [4.9, 5.1], from: 4, nemesis: 6.5 }],
];
const ready = [...habits.keys()].filter((guild) => habits.get(guild).some((one) => one.counted.length >= 2 && one.crew.length > 0));
const mightOf = (guild) => { const some = habits.get(guild).flatMap((one) => one.counted.map(([, measured]) => measured)); return mean(some); };
const sizeOf = (guild) => mean(habits.get(guild).map((one) => one.counted.length));
const byMight = [...ready].sort((a, b) => mightOf(b) - mightOf(a));
const half = Math.floor(byMight.length / 2);
const CROWDS = [['wszystkie', ready], ['8 i więcej policzonych', ready.filter((guild) => sizeOf(guild) >= 8)], ['1–7 policzonych', ready.filter((guild) => sizeOf(guild) < 8)], ['silniejsza połowa', byMight.slice(0, half)], ['słabsza połowa', byMight.slice(half)]];
console.log(`\n== Tydzień na nowo z nawykami z 25 i 26.12 (${ready.length >= MIN_GUILDS ? ready.length : '<3'} gildii, 200 razy każda)`);
console.log(`  atak wobec zmierzonej siły: średnio ×${plain(allRatio)}; z będących w porę biło: ${quartiles(lateness.filter(([, value]) => Number.isFinite(value)), pct)}`);
for (const [title, stage] of [['bossowie dni', (one) => one < 7], ['Nemezis', (one) => one === 7]]) {
  const some = bosses.filter((boss) => boss.came >= midnight(27) && stage(boss.stage)).concat(stage(1) ? bosses.filter((boss) => boss.came >= midnight(25) && boss.came < midnight(27)) : []).flatMap((boss) => boss.hits.filter((one) => !killing(boss, one) && one.at >= midnight(27) && boss.measured.get(one.id) > 0).map((one) => [boss.guild, unitsOf(boss, one) / boss.measured.get(one.id), one.at]));
  console.log(`  27.12, ${title}: atak wobec siły zmierzonej o północy przed 0.8.91 (10:12): ${quartiles(some.filter(([, , at]) => at < NEW_RULES))}; po: ${quartiles(some.filter(([, , at]) => at >= NEW_RULES))}`);
}
// The check: the real days over again, with the boss's real bar and what
// stood before it, and with the bar as the replay counts it.
{
  const rows = ready.flatMap((guild) => habits.get(guild).map((habit) => {
    const often = strikeShare(guild);
    const model = barFor(habit, engine.gateTuning(habit.stage, content).attacks, content);
    const day = (boss, before) => Array.from({ length: 100 }, (_, index) => {
      const rng = engine.createRng(`check:${guild}:${habit.start}:${index}`);
      const left = [...before, boss];
      for (const { id, at } of strikesOf(habit, often, rng)) {
        const one = left.findIndex((hp) => hp > 0);
        if (one < 0) break;
        left[one] -= blow(guild, id, habit, rng);
        if (one === left.length - 1 && left[one] <= 0) return at;
      }
      return Infinity;
    });
    const real = habit.crew.flatMap((one) => one.at.map((at) => ({ id: one.id, at: at - habit.start }))).filter((one) => one.at <= habit.fellAt);
    return { guild, habit, model, as: day(habit.real, habit.before), counted: day(model, habit.before), dealt: real.reduce((sum, one) => sum + attackOf(guild, one.id, new Map(habit.counted).get(one.id), habit.start), 0) };
  }));
  const share = (list) => pct(mean(list));
  const hours = (key) => quartiles(rows.flatMap((one) => one[key].filter((at) => at < DAY).map((at) => [one.guild, at / HOUR])), clock);
  console.log(`  sprawdzenie, 25 i 26.12: w swoim dniu naprawdę ${share(rows.map((one) => (one.habit.fellAt < DAY ? 1 : 0)))}, powtórka z prawdziwym paskiem ${share(rows.flatMap((one) => one.as.map((at) => (at < DAY ? 1 : 0))))}, z paskiem powtórki ${share(rows.flatMap((one) => one.counted.map((at) => (at < DAY ? 1 : 0))))}`);
  console.log(`    godzina: naprawdę ${quartiles(rows.filter((one) => one.habit.fellAt < DAY).map((one) => [one.guild, one.habit.fellAt / HOUR]), clock)}, powtórka ${hours('as')}, z paskiem powtórki ${hours('counted')}; pasek powtórki wobec prawdziwego ${quartiles(rows.map((one) => [one.guild, one.model / one.habit.real]))}; zadane do upadku wobec pasków ${quartiles(rows.filter((one) => one.habit.fellAt < DAY).map((one) => [one.guild, one.dealt / (one.habit.real + one.habit.before.reduce((sum, hp) => sum + hp, 0))]))}; czekało na północ ${mean(rows.map((one) => one.habit.before.length)).toFixed(2)} bossa`);
}
console.log('  boss w swoim czasie | godzina tych, co padli w swoim dniu | od przyjścia do upadku wszystkich, co padli (h) | nigdy nie padło | Nemezis przyszła | padła (z wszystkich tygodni) | kiedy 25/50/75% | użyte ataki');
const DAY_NAMES = ['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'];
const moment = (value) => `${DAY_NAMES[Math.floor(value)]} ${clock((value % 1) * 24)}`;
const RUNS = 150;
const kept = new Map();
const runsOf = (guild, title, set) => { const key = `${guild}|${title}`; if (!kept.has(key)) kept.set(key, Array.from({ length: RUNS }, (_, index) => replay(guild, set, `habit:${guild}:${index}`))); return kept.get(key); };
const tell = (some, title, set) => {
  const runs = some.flatMap((guild) => runsOf(guild, title, set));
  const [waits, ends] = [runs.flatMap((one) => one.waits.map((hours) => [one.guild, hours])), runs.filter((one) => one.nemesis?.at != null).map((one) => [one.guild, one.nemesis.at])];
  console.log(`    ${title.padEnd(30)} ${pct(mean(runs.flatMap((one) => one.onDay))).padStart(4)} | ${quartiles(runs.flatMap((one) => one.hours.map((hour) => [one.guild, hour])), clock)} | ${quartiles(waits, (value) => value.toFixed(1))} | ${pct(1 - mean(runs.map((one) => one.fallen)) / (set.arrive?.length ?? 6)).padStart(4)} | ${pct(mean(runs.map((one) => (one.nemesis ? 1 : 0)))).padStart(4)} | ${pct(mean(runs.map((one) => (one.nemesis?.at != null ? 1 : 0)))).padStart(4)} | ${quartiles(ends, moment)} | ${pct(mean(runs.map((one) => one.used)))}`);
};
for (const [name, some] of CROWDS) {
  if (some.length < MIN_GUILDS) { console.log(`  ${name}: mniej niż 3 gildie`); continue; }
  console.log(`  ${name} (${some.length}); średnia siła ${quartiles(some.map((guild) => [guild, mightOf(guild)]))}, policzonych ${quartiles(some.map((guild) => [guild, sizeOf(guild)]), (value) => value.toFixed(0))}`);
  for (const [title, set] of CASES) tell(some, title, set);
}
const workers = ready.filter((guild) => workdays.has(guild));
if (workers.length >= MIN_GUILDS) {
  console.log(`  wszystkie, każdy dzień jak roboczy (śr 23.12) (${workers.length})`);
  for (const [title, set] of CASES) tell(workers, `${title} `, { ...set, work: true });
}
// Whether a guild of strong characters has it easier: how much of what it
// hits with goes into the bar, and how many attacks a member its bosses of
// 25–26.12 took, by halves of the guilds.
console.log('\n== Czy silne gildie mają łatwiej (bossowie z 25 i 26.12)');
for (const [name, some] of CROWDS.slice(0, 1).concat(CROWDS.slice(3))) {
  if (some.length < MIN_GUILDS) { console.log(`  ${name}: mniej niż 3 gildie`); continue; }
  const own = bosses.filter((boss) => some.includes(boss.guild) && boss.came >= midnight(25) && boss.came < midnight(27) && boss.size >= 2);
  const counts = (above) => own.map((boss) => { const all = [...boss.measured.values()]; return [boss.guild, all.reduce((sum, one) => sum + engine.gateStrength(one, [], contentOf.get(above)), 0) / all.reduce((sum, one) => sum + one, 0)]; });
  const fell = own.filter((boss) => boss.hp <= 0);
  console.log(`  ${name} (${some.length}): siła wliczona do paska: dziś ${quartiles(counts(0.85), pct)}, przy „ponad” 1: ${quartiles(counts(1), pct)}; atak wobec siły ×${plain(mean(some.map(guildRatio)))}; ataków na policzonego do upadku ${quartiles(fell.map((boss) => [boss.guild, boss.hits.length / boss.size]))}; w swoim dniu ${pct(mean(own.map((boss) => (boss.hp <= 0 && boss.fell < Math.floor((boss.came + HOUR) / DAY) * DAY - HOUR + DAY ? 1 : 0))))}; godzina ${quartiles(fell.filter((boss) => boss.fell - midnight(25) < 2 * DAY).map((boss) => [boss.guild, ((boss.fell + HOUR) % DAY) / HOUR]), clock)}`);
}

// --- After how many people a boss falls -----------------------------------
// The author, 27.12.2026: „weź to sprawdź po ilu osobach pada średnio
// aktualnie w grze rzeczywiście boss i zwiększ hp procentowo po prostu”. For
// each boss that fell: at that moment the members who had struck it, out of
// all the guild's, out of those in the game that day and out of those who
// struck any boss that week; the attacks they had used and those left; and
// how much longer the bar could be, had the first three quarters of that
// day's active members (as they really came), or all of them, struck three
// times each as hard as they do.
{
  const atFall = bosses.filter((boss) => boss.hp <= 0 && boss.came >= midnight(24)).map((boss) => {
    const all = guilds.get(boss.guild) ?? [];
    const start = midnight(24) + Math.floor((boss.fell - midnight(24)) / DAY) * DAY;
    const struck = new Set(boss.hits.map((one) => one.id));
    const own = bosses.filter((one) => one.guild === boss.guild);
    const today = own.flatMap((one) => one.hits).filter((one) => one.at >= start && one.at <= boss.fell);
    const usedBy = byKey(today, 'id');
    const members = [...all.filter((one) => one.joined <= boss.fell), ...[...struck].filter((id) => !all.some((one) => one.id === id)).map((id) => ({ id }))];
    const here = (id) => came(id, start);
    const active = members.filter((one) => here(one.id) || usedBy.has(one.id));
    const week = new Set(own.flatMap((one) => one.hits).map((one) => one.id));
    const typical = typicalOf(boss);
    // An attack of a member, in usual attacks: its own of that day, else of
    // the week, else its measured strength as the guild's others strike.
    const strikes = byKey(own.flatMap((one) => one.hits.filter((hit) => !killing(one, hit)).map((hit) => ({ id: hit.id, at: hit.at, units: unitsOf(one, hit), measured: one.measured.get(hit.id) }))), 'id');
    const ratio = mean([...strikes.values()].flat().filter((one) => one.measured > 0).map((one) => one.units / one.measured));
    const blowOf = (id) => {
      const list = strikes.get(id) ?? [];
      const day = list.filter((one) => one.at >= start && one.at < start + DAY);
      if (day.length > 0) return mean(day.map((one) => one.units));
      return list.length > 0 ? mean(list.map((one) => one.units)) : (boss.measured.get(id) ?? strengthOf.get(id) ?? 0.4) * (Number.isFinite(ratio) ? ratio : 1.3);
    };
    const order = active.map((one) => ({ id: one.id, at: usedBy.get(one.id)?.[0]?.at ?? here(one.id)?.first ?? Infinity, struck: usedBy.has(one.id) })).sort((a, b) => a.at - b.at);
    const bar = boss.max / typical;
    const waiting = own.filter((one) => one !== boss && one.came < start && one.hits.some((hit) => hit.at >= start)).reduce((sum, one) => sum + one.hits.filter((hit) => hit.at >= start).reduce((total, hit) => total + hit.damage, 0) / typicalOf(one), 0);
    const could = (list) => list.reduce((sum, one) => sum + 3 * blowOf(one.id), 0);
    const three = order.slice(0, Math.max(1, Math.round(0.75 * order.length)));
    const strong = [...boss.measured.values()].reduce((sum, one) => sum + one, 0);
    const reach = (list) => could(list) / (bar + waiting) - 1;
    return {
      guild: boss.guild, stage: boss.stage, date: Math.round((midnight(24) - midnight(24)) / DAY) + 24 + Math.floor((boss.came - midnight(24) + HOUR) / DAY), sameDay: boss.fell - boss.came < DAY,
      hour: (boss.fell - start) / HOUR, struck: struck.size, members: members.length, active: active.length, counted: boss.size, week: week.size,
      ofMembers: struck.size / members.length, ofActive: struck.size / active.length, ofWeek: struck.size / week.size, ofCounted: struck.size / boss.size,
      each: today.length / usedBy.size, leftAll: 3 * members.length - today.length, leftActive: 3 * active.length - today.length, usedAll: today.length / (3 * members.length), usedActive: today.length / (3 * active.length),
      held: strong > 0 ? [...boss.measured].filter(([id]) => struck.has(id)).reduce((sum, [, one]) => sum + one, 0) / strong : NaN,
      three: reach(three), threeAt: (three.at(-1).at - start) / HOUR, whole: reach(order),
      // Every attack of that day in order, the real ones and those nobody
      // made: of who never struck as it came, of who had some left after its
      // last one; and the bars they had to take.
      strikes: order.flatMap((one) => { const at = (usedBy.get(one.id) ?? []).map((hit) => hit.at); return [...at, ...Array(Math.max(0, 3 - at.length)).fill(at.at(-1) ?? one.at)].map((when, index) => ({ at: when, units: blowOf(one.id), real: index < at.length })); }).sort((a, b) => a.at - b.at),
      start, bars: [waiting, bar],
    };
  });
  const row = (title, list, key, show = (value) => value.toFixed(0)) => {
    const values = list.map((one) => [one.guild, one[key]]).filter(([, value]) => Number.isFinite(value));
    const text = quartiles(values, show);
    console.log(`    ${title.padEnd(66)} ${text}${text.startsWith('mniej') ? '' : `; średnio ${show(mean(values.map(([, value]) => value)))}`}`);
  };
  const percent = (value) => `${value < 0 ? '−' : ''}${Math.abs(100 * value).toFixed(0)}%`;
  const plus = (value) => `${value < 0 ? '−' : '+'}${Math.abs(100 * value).toFixed(0)}%`;
  console.log(`\n== Po ilu osobach pada boss (od 24.12; stan na ${new Date(now + HOUR).toISOString().slice(11, 16)}); kwartyle: 25% / 50% / 75%`);
  // The same bosses with so many per cent more HP: in how many it would fall
  // on that day and at what hour, had everybody in the game that day struck
  // three times.
  const longerBy = (title, list, steps) => {
    if (new Set(list.map((one) => one.guild)).size < MIN_GUILDS) return;
    console.log(`  ${title}: gdyby każdy, kto był tego dnia w grze, uderzył trzy razy (${list.length} bossów)`);
    for (const more of steps) {
      const fell = list.flatMap((one) => { let left = one.bars[0] + one.bars[1] * (1 + more); for (const hit of one.strikes) { left -= hit.units; if (left <= 0) return [[one.guild, (hit.at - one.start) / HOUR]]; } return []; });
      console.log(`    HP ${plus(more).padStart(4)}: padłby tego dnia w ${percent(fell.length / list.length)}, o godzinie ${quartiles(fell, clock)}`);
    }
  };
  const big = (list) => list.filter((one) => one.counted >= 8);
  for (const [title, list] of [
    ['boss dnia z 24.12 (jeszcze z dawnym, krótszym paskiem)', atFall.filter((one) => one.date === 24)],
    ['boss dnia z 25.12', atFall.filter((one) => one.date === 25)],
    ['boss dnia z 26.12', atFall.filter((one) => one.date === 26)],
    ['bossowie dni z 25 i 26.12 razem', atFall.filter((one) => one.date === 25 || one.date === 26)],
    ['ci z nich, którzy padli w swoim dniu przed południem', atFall.filter((one) => (one.date === 25 || one.date === 26) && one.sameDay && one.hour < 12)],
    ['ci z nich, którzy padli w swoim dniu po południu', atFall.filter((one) => (one.date === 25 || one.date === 26) && one.sameDay && one.hour >= 12)],
    ['Nemezis z 27.12', atFall.filter((one) => one.date === 27 && one.stage === 7)],
    ['bossowie dni z 25 i 26.12, gildie od 8 policzonych', big(atFall.filter((one) => one.date === 25 || one.date === 26))],
  ]) {
    const known = new Set(list.map((one) => one.guild)).size;
    console.log(`  ${title}: padło ${few(list.length)}, w gildiach ${few(known)}`);
    if (known < MIN_GUILDS) continue;
    row('godzina upadku', list.filter((one) => one.sameDay), 'hour', clock);
    row('osób, które biły bossa do upadku', list, 'struck');
    row('wszystkich członków gildii', list, 'members');
    row('członków w grze tego dnia', list, 'active');
    row('członków policzonych do HP', list, 'counted');
    row('biło: część wszystkich członków', list, 'ofMembers', percent);
    row('biło: część będących w grze tego dnia', list, 'ofActive', percent);
    row('biło: część tych, którzy bili w tym tygodniu jakiegokolwiek bossa', list, 'ofWeek', percent);
    row('biło: część policzonych', list, 'ofCounted', percent);
    row('ataków na osobę, która biła', list, 'each', (value) => value.toFixed(2));
    row('niewykorzystanych ataków, licząc wszystkich członków', list, 'leftAll');
    row('niewykorzystanych ataków, licząc będących w grze', list, 'leftActive');
    row('wykorzystana część ataków wszystkich członków', list, 'usedAll', percent);
    row('wykorzystana część ataków będących w grze', list, 'usedActive', percent);
    row('część zmierzonej siły gildii u tych, którzy bili', list, 'held', percent);
    row('HP więcej, gdyby padał po trzech czwartych będących w grze', list, 'three', plus);
    row('  i o której byłoby ich tylu', list, 'threeAt', clock);
    row('HP więcej, gdyby bili wszyscy będący w grze, każdy trzy razy', list, 'whole', plus);
  }
  const usual = big(atFall.filter((one) => (one.date === 25 || one.date === 26) && one.sameDay));
  longerBy('Bossowie dni z 25 i 26.12, którzy padli w swoim dniu, gildie od 8 policzonych', usual, [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3]);
  longerBy('Nemezis z 27.12, ci, którzy przyszli do tej pory', atFall.filter((one) => one.date === 27 && one.stage === 7), [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3]);
}
