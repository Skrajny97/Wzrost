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
const HOUR = 3600000;
const DAY = 24 * HOUR;
const MIN_GUILDS = 3;
const now = Date.now();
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
const plain = (value) => value.toFixed(2);
const clock = (value) => `${String(Math.floor(value)).padStart(2, '0')}:${String(Math.floor((value % 1) * 60)).padStart(2, '0')}`;
// The quartiles of `list` ([guild, value]) when at least three guilds are in it.
const quartiles = (list, show = plain) => {
  if (new Set(list.map(([guild]) => guild)).size < MIN_GUILDS) return 'mniej niż 3 gildie';
  const values = list.map(([, value]) => value);
  return `${show(quantile(values, 0.25))} / ${show(quantile(values, 0.5))} / ${show(quantile(values, 0.75))}`;
};
const share = (list) => (new Set(list.map(([guild]) => guild)).size < MIN_GUILDS ? 'mniej niż 3 gildie' : pct(mean(list.map(([, value]) => value))));

const members = await sql('członkowie', "SELECT m.character_id AS id, m.guild_id AS guild, m.joined_at AS joined, c.seen_at AS seen, c.class_id AS class, c.level FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE c.role = 'player'");
const bosses = await sql(
  'bossowie',
  `SELECT g.id, g.stage - ${engine.GATE_STAGE} AS stage, e.guild_id AS guild, e.starts, g.monster_id AS monster, g.level, g.max_hp AS max, g.hp, g.created_at AS came, g.fallen_at AS fell, g.strengths FROM guild_expedition_guardians g JOIN guild_expeditions e ON e.id = g.expedition_id WHERE g.stage > ${engine.GATE_STAGE}`,
);
const hits = await sql('ataki', `SELECT h.guardian_id AS boss, h.character_id AS id, h.damage, h.created_at AS at FROM guild_expedition_hits h JOIN guild_expedition_guardians g ON g.id = h.guardian_id WHERE g.stage > ${engine.GATE_STAGE} ORDER BY h.id`);
const rallies = await sql('zbiórki', 'SELECT guild_id AS guild, starts_at AS starts, ends_at AS ends FROM guild_rallies WHERE ends_at >= ?', [midnight(14)]);
const [cuts] = await sql('podcięcia', "SELECT COUNT(*) AS n, COUNT(DISTINCT guild_id) AS guilds FROM guild_undercuts WHERE target LIKE 'guardian:%' AND created_at >= ?", [midnight(22)]);

// The hours each member did something in: a fight of a guild's, of the
// Arena, a trial, an item that came, a message.
const events = await sql(
  'obecność',
  `WITH e AS (
     SELECT character_id AS id, created_at AS at FROM guild_expedition_hits
     UNION ALL SELECT character_id, created_at FROM guild_beast_hits
     UNION ALL SELECT attacker_id, created_at FROM arena_fights
     UNION ALL SELECT attacker_id, created_at FROM team_arena_fights
     UNION ALL SELECT character_id, taken_at FROM guild_trials
     UNION ALL SELECT character_id, done_at FROM guild_trials WHERE done_at IS NOT NULL
     UNION ALL SELECT character_id, at FROM conquest_attacks
     UNION ALL SELECT character_id, created_at FROM chat_messages
     UNION ALL SELECT i.character_id, i.created_at FROM guild_members m JOIN items i ON i.character_id = m.character_id)
   SELECT e.id, MIN(e.at) AS at, MAX(e.at) AS last FROM e JOIN guild_members m ON m.character_id = e.id WHERE e.at >= ? GROUP BY e.id, (e.at + 3600000) / 3600000`,
  [midnight(11)],
);
const struck = await sql(
  'dni ataków',
  'SELECT id, day FROM (SELECT character_id AS id, (created_at + 3600000) / 86400000 AS day FROM guild_beast_hits UNION SELECT character_id, (created_at + 3600000) / 86400000 FROM guild_expedition_hits) GROUP BY id, day',
);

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
console.log(`  członków w grze dziś (ostatnia wizyta): ${members.filter((one) => one.seen >= midnight(23)).length}, dziś z jakimś śladem w bazie: ${members.filter((one) => came(one.id, now)).length}`);
console.log(`  podcięć na bossach: ${cuts?.guilds >= MIN_GUILDS ? cuts.n : '<3 gildie'}, zbiórek od 22.12: ${few(new Set(rallies.filter((one) => one.starts >= midnight(22)).map((one) => one.guild)).size)} gildii`);

// The bands of guilds, by the members measured: each at least three guilds.
const BANDS = [['wszystkie', 1, 99], ['1–4', 1, 4], ['5–9', 5, 9], ['10–14', 10, 14], ['15 i więcej', 15, 99], ['1–7', 1, 7], ['8 i więcej', 8, 99]];
for (const date of ['22', '23']) {
  const start = midnight(date);
  const end = Math.min(now, start + DAY);
  const stage = Number(date) - 20;
  const all = bosses.filter((boss) => boss.stage === stage);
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
      const here = mine.filter((one) => attackers.has(one.id) || (came(one.id, start) && came(one.id, start).last >= boss.came));
      const until = boss.hp <= 0 && boss.fell < end ? boss.fell : end;
      const could = here.filter((one) => attackers.has(one.id) || came(one.id, start).first <= until);
      const used = boss.hits.filter((one) => one.at < end).length;
      return { guild: boss.guild, attackers: attackers.size, measured: boss.size, here: here.length, could: could.length, used, fell: boss.hp <= 0 && boss.fell < end };
    });
    const at = (list, value) => list.filter((one) => Number.isFinite(value(one))).map((one) => [one.guild, value(one)]);
    console.log(`    atakujący / policzeni: ${quartiles(at(rows, (one) => one.attackers / one.measured), pct)}; atakujący / będący tego dnia w grze: ${quartiles(at(rows, (one) => one.attackers / one.here), pct)}`);
    const fallen = rows.filter((one) => one.fell);
    console.log(`    gdzie padł: weszli przed upadkiem / będący tego dnia w grze: ${quartiles(at(fallen, (one) => one.could / one.here), pct)}; z tych, co zdążyli, zaatakowało: ${quartiles(at(rows, (one) => one.attackers / one.could), pct)}`);
    console.log(`    ataki użyte z możliwych (3 na będącego w grze): ${quartiles(at(rows, (one) => one.used / (3 * one.here)), pct)}; (3 na policzonego): ${quartiles(at(rows, (one) => one.used / (3 * one.measured)), pct)}; ataków na atakującego: ${quartiles(at(rows, (one) => one.used / one.attackers))}`);
  }
}

// How hard the attacks hit against the measured strength, the killing blows
// left out (they take only what the bar had left).
const blows = bosses.flatMap((boss) =>
  boss.hits
    .filter((one, index) => !(boss.hp <= 0 && index === boss.hits.length - 1) && boss.measured.get(one.id) > 0)
    .map((one) => {
      const member = memberById.get(one.id);
      const ratio = one.damage / (engine.gateTypical(boss.level, content) * boss.measured.get(one.id));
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
const barOf = bosses.map((boss) => [boss.guild, boss.max / (engine.gateTypical(boss.level, content) * [...boss.measured.values()].reduce((sum, one) => sum + one, 0))]);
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

// The habits the week below is played with: who attacks at all, how often a
// member who does attacks a standing boss on a day in the game, how many of
// its three attacks it makes, and how much harder than plain a guild's
// attacks hit (podcięcia, zbiórka) beside the class of the day.
const strikers = new Set(struck.map((one) => one.id));
const chances = [];
const tries = [];
for (const boss of bosses) {
  const day = dayOf(boss.came);
  const until = boss.hp <= 0 ? boss.fell : now;
  for (const one of guilds.get(boss.guild) ?? []) {
    const seen = days.get(one.id)?.get(day);
    if (!strikers.has(one.id) || !seen || seen.first > until || seen.last < boss.came) continue;
    const count = hits.filter((hit) => hit.id === one.id && dayOf(hit.at) === day).length;
    chances.push([boss.guild, count > 0 ? 1 : 0]);
    if (count > 0 && boss.hp > 0) tries.push([boss.guild, count]);
  }
}
const chance = mean(chances.map(([, one]) => one));
const triesMean = tries.length > 5 ? mean(tries.map(([, one]) => one)) : 2.75;
const residual = new Map();
for (const one of blows) residual.set(one.guild, [...(residual.get(one.guild) ?? []), Math.log(one.ratio / (one.day ? content.guilds.classDay.power ** 1.1 : 1))]);
const pooled = mean([...residual.values()].flat());
const tactic = (guild) => Math.exp(((residual.get(guild)?.length ?? 0) * mean(residual.get(guild) ?? [0]) + 6 * pooled) / ((residual.get(guild)?.length ?? 0) + 6));
console.log(`\n== Nawyki: członków, którzy w tych tygodniach atakowali Bestię albo bossa: ${pct(settled.filter((one) => strikers.has(one.id)).length / settled.length)}; z nich, będąc w grze, gdy boss stał, zaatakowało ${share(chances)}; ataków na dzień, gdy boss przetrwał: ${quartiles(tries)}, średnio ${plain(triesMean)}; premie poza klasą dnia: ×${plain(Math.exp(pooled))}`);

// The week of 14–20.12 over again: the guilds as they are now with the days
// and the first hours their members were really in the game, their measured
// strengths, and the bosses as the game would send them; under a bar `bar`
// times as long, attacks `bite` times as hard from `from`:00 on, and the
// members counted who came in the last `active` days.
function playGuild(guild, list, { bar = 1, nemesis = bar, from = 24, bite = 1, active = rules.activeDays }, seed) {
  const rng = engine.createRng(seed);
  const bosses_ = engine.gateBosses({ seed }, content);
  const stages = bosses_.length;
  const noise = () => Math.exp(0.06 * Math.sqrt(-2 * Math.log(1 - rng.next())) * Math.cos(2 * Math.PI * rng.next()));
  const own = list.filter((one) => settled.includes(one));
  const usual = quantile(own.map((one) => strengthOf.get(one.id)).filter(Boolean).concat(0.5), 0.5);
  const power = (one) => strengthOf.get(one.id) ?? usual;
  const left = new Map();
  const fell = new Map();
  const rows = [];
  const come = (stage, day) => {
    const counted = own.filter((one) => Array.from({ length: active }, (_, back) => week[day] - 1 - back).some((other) => days.get(one.id).has(other)));
    const strengths = (counted.length > 0 ? counted : own.slice(0, 1)).map((one) => engine.gateStrength(power(one) * noise(), [], content));
    const longer = stage === stages ? nemesis : bar;
    left.set(stage, longer * engine.gateTuning(stage, content).attacks * strengths.reduce((sum, one) => sum + one, 0) * engine.strikeHpGrowth(content));
  };
  for (let day = 0; day < 7; day++) {
    if (day < stages - 1) come(day + 1, day);
    const here = own.flatMap((one) => (days.get(one.id).get(week[day]) ? [{ one, first: days.get(one.id).get(week[day]).first, last: days.get(one.id).get(week[day]).last }] : [])).sort((a, b) => a.first - b.first);
    for (const { one, first } of here) {
      if (!strikers.has(one.id) || !rng.chance(chance)) continue;
      const count = rng.chance((triesMean - 1) / 2) ? 3 : rng.int(1, 2);
      for (let attack = 0; attack < count; attack++) {
        const states = engine.gateStates({ day, fallen: fell.keys() }, content);
        const stage = states.findIndex((state) => state === 'late' || state === 'today') + 1;
        if (stage === 0) break;
        if (!left.has(stage)) come(stage, day);
        const late = (first + HOUR - week[day] * DAY) / HOUR >= from ? bite : 1;
        const strike = (engine.classOfDay(one.class, first, content) ? content.guilds.classDay.power ** 1.1 : 1) * tactic(guild) * late;
        left.set(stage, left.get(stage) - power(one) * noise() * strike);
        if (left.get(stage) <= 0) fell.set(stage, { day, at: first });
      }
    }
    const stage = day + 1;
    if (day < stages - 1 && here.length > 0) {
      const end = fell.get(stage)?.day === day ? fell.get(stage).at : Infinity;
      rows.push({ guild, onDay: end < Infinity ? 1 : 0, hour: end < Infinity ? (end + HOUR - week[day] * DAY) / HOUR : null, could: here.filter((one) => one.first <= end).length / here.length });
    }
  }
  const nemesisCame = Array.from({ length: stages - 1 }, (_, index) => fell.has(index + 1)).every(Boolean);
  return { rows, guild, came: nemesisCame ? 1 : 0, fell: fell.has(stages) ? 1 : 0, beaten: Array.from({ length: stages - 1 }, (_, index) => (fell.has(index + 1) ? 1 : 0)).reduce((sum, one) => sum + one, 0) };
}
const active = [...guilds].filter(([, list]) => list.filter((one) => settled.includes(one)).length >= 3 && list.filter((one) => settled.includes(one) && strikers.has(one.id)).length >= 2);
const groups = [
  ['wszystkie', active],
  ['3–7 grających członków', active.filter(([, list]) => list.filter((one) => settled.includes(one)).length < 8)],
  ['8 i więcej', active.filter(([, list]) => list.filter((one) => settled.includes(one)).length >= 8)],
];
const variants = [
  ['dziś', {}],
  ['×1,15', { bar: 1.15 }],
  ['×1,3', { bar: 1.3 }],
  ['×1,6', { bar: 1.6 }],
  ['×2', { bar: 2 }],
  ['×2,5', { bar: 2.5 }],
  ['×1,3, od 18 ×1,5', { bar: 1.3, from: 18, bite: 1.5 }],
  ['×1,6, od 18 ×1,5', { bar: 1.6, from: 18, bite: 1.5 }],
  ['×1,6, od 18 ×2', { bar: 1.6, from: 18, bite: 2 }],
  ['×2, od 18 ×2', { bar: 2, from: 18, bite: 2 }],
  ['×2, od 18 ×3', { bar: 2, from: 18, bite: 3 }],
  ['×2,5, od 18 ×3', { bar: 2.5, from: 18, bite: 3 }],
  ['liczeni z wczoraj', { active: 1 }],
  ['×1,3, liczeni z wczoraj', { bar: 1.3, active: 1 }],
  ['×1,6, liczeni z wczoraj', { bar: 1.6, active: 1 }],
  ['×1,6, liczeni z wczoraj, od 18 ×2', { bar: 1.6, active: 1, from: 18, bite: 2 }],
];
console.log('\n== Tydzień 14–20.12 rozegrany na nowo z prawdziwymi dniami, godzinami i siłą członków (40 razy na gildię)');
for (const [name, some] of groups) {
  if (some.length < MIN_GUILDS) {
    console.log(`  ${name}: mniej niż 3 gildie`);
    continue;
  }
  console.log(`  ${name} (gildii ${some.length}): zdążyło przed upadkiem / boss w swoim dniu / godzina upadku (25/50/75%) / pokonanych z 6 / Nemezis przychodzi / pada`);
  for (const [title, variant] of variants) {
    const played = some.flatMap(([guild, list]) => Array.from({ length: 40 }, (_, index) => playGuild(guild, list, variant, `census:${guild}:${index}`)));
    const rows = played.flatMap((one) => one.rows);
    const fallen = rows.filter((one) => one.hour !== null).map((one) => [one.guild, one.hour]);
    console.log(`    ${title.padEnd(34)} ${pct(mean(rows.map((one) => one.could))).padStart(5)} ${pct(mean(rows.map((one) => one.onDay))).padStart(5)}   ${quartiles(fallen, clock)}   ${mean(played.map((one) => one.beaten)).toFixed(1)}  ${pct(mean(played.map((one) => one.came))).padStart(5)} ${pct(mean(played.map((one) => one.fell))).padStart(5)}`);
  }
}
