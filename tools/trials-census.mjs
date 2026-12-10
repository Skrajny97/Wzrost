// The Próby Gildii's chests in the live game, in sums (a player's report,
// 10.12.2026: a threshold's chest showed "Odebrana" on their characters
// though they say they never opened it). For each chest opened this week
// and the last one: whether its character had finished a trial in that
// guild by then, whether the guild's bar had the threshold by then, and
// whether the bar has it now (members who joined since raise the
// thresholds). Only reading, with the deploy's Cloudflare token.
// The repository is public, so it prints no name, no id and nothing of a
// player: only counts, and guilds by a number.
// Run by .github/workflows/game-census.yml, or by hand with the variables.
//
//   node tools/trials-census.mjs

import { readFileSync } from 'node:fs';

const token = String(process.env.CLOUDFLARE_API_TOKEN ?? '').trim();
const account = String(process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
if (!token || !account) {
  console.log('no Cloudflare token or account');
  process.exit(1);
}
const clean = (text) => String(text ?? '').replace(/[^\s@]+@[^\s@]+/g, '[e-mail]').replace(/\d{6,}/g, '[number]').slice(0, 600);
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
  console.log(`database not found: ${found.status} ${clean(JSON.stringify(found.answer?.errors ?? []))}`);
  process.exit(1);
}
const sql = async (text, params = []) => {
  const read = await cf(`/d1/database/${base.uuid}/query`, { method: 'POST', body: JSON.stringify({ sql: text, params }) });
  if (read.status !== 200) {
    console.log(`  error ${read.status}: ${clean(JSON.stringify(read.answer?.errors ?? []))}`);
    return [];
  }
  return read.answer?.result?.[0]?.results ?? [];
};

const rules = JSON.parse(readFileSync(new URL('../data/guilds.json', import.meta.url), 'utf8')).trials;
const { cap, steps, perDay, board: boardSize } = rules;
const ZONE = 'Europe/Warsaw';
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
const parts = (at) => Object.fromEntries(clock.formatToParts(new Date(at)).map((part) => [part.type, part.value]));
// The day of the week on the quests' clock, Monday 0, and the week's key
// (the date of its Monday), as questPeriod has them.
const weekday = (at) => DAYS.indexOf(parts(at).weekday);
const weekOf = (at) => {
  const monday = new Date(at - weekday(at) * 24 * 3600 * 1000);
  const { year, month, day } = parts(monday.getTime());
  return `${year}-${month}-${day}`;
};
const now = Date.now();
const thisWeek = weekOf(now);

const boards = new Map(
  (await sql('SELECT guild_id, week, active, joined, json_array_length(trials) AS size FROM guild_trial_boards')).map((one) => [`${one.guild_id}|${one.week}`, one]),
);
const done = await sql("SELECT id, guild_id, week, character_id, done_at FROM guild_trials WHERE state = 'done'");
const chests = await sql('SELECT character_id, week, threshold, guild_id, claimed_at FROM guild_trial_chests ORDER BY week, claimed_at');
const members = new Map((await sql('SELECT m.character_id, m.guild_id, c.level FROM guild_members m JOIN characters c ON c.id = m.character_id')).map((one) => [one.character_id, one]));

// Each guild's finished trials of a week, by member.
const finished = new Map();
for (const one of done) {
  const key = `${one.guild_id}|${one.week}`;
  if (!finished.has(key)) finished.set(key, new Map());
  const member = one.character_id ?? `gone:${one.id}`;
  const list = finished.get(key);
  if (!list.has(member)) list.set(member, []);
  list.get(member).push(one.done_at ?? 0);
}

// The bar's points at `at` (the trials finished by then, each member's up
// to the cap and, in the week of `at` itself, to that day's limit).
function pointsAt(key, week, at) {
  const board = boards.get(key);
  const limit = board && board.size >= boardSize && week === weekOf(at) ? perDay * (weekday(at) + 1) : Infinity;
  let points = 0;
  for (const times of finished.get(key)?.values() ?? []) points += Math.min(times.filter((time) => time <= at).length, cap, limit);
  return points;
}
const need = (index, count) => Math.ceil(Math.max(1, count) * steps[index] - 1e-9);

console.log(`== Skrzynie Prób Gildii (stan na ${new Date(now).toISOString().slice(0, 16)}Z, ten tydzień: ${thisWeek})`);
console.log('  tydzień      próg  otwarte  bez próby wtedy  bez progu wtedy  z innej gildii  próg teraz nieosiągnięty');
const sums = new Map();
for (const chest of chests) {
  const key = `${chest.guild_id}|${chest.week}`;
  const board = boards.get(key);
  const own = finished.get(key)?.get(chest.character_id) ?? [];
  const sum = sums.get(`${chest.week}|${chest.threshold}`) ?? { week: chest.week, threshold: chest.threshold, n: 0, noTrial: 0, noBar: 0, elsewhere: 0, lostNow: 0 };
  sum.n += 1;
  if (!own.some((time) => time <= chest.claimed_at)) sum.noTrial += 1;
  // At the opening the members were at least the active ones at the draw.
  if (!board || pointsAt(key, chest.week, chest.claimed_at) < need(chest.threshold, board.active)) sum.noBar += 1;
  if (members.get(chest.character_id)?.guild_id !== chest.guild_id) sum.elsewhere += 1;
  if (board && pointsAt(key, chest.week, now) < need(chest.threshold, board.active + (board.joined ?? 0))) sum.lostNow += 1;
  sums.set(`${chest.week}|${chest.threshold}`, sum);
}
for (const sum of sums.values()) {
  console.log(
    `  ${sum.week}  ${String(sum.threshold + 1).padStart(4)}  ${String(sum.n).padStart(7)}  ${String(sum.noTrial).padStart(15)}  ${String(sum.noBar).padStart(15)}  ${String(sum.elsewhere).padStart(14)}  ${String(sum.lostNow).padStart(24)}`,
  );
}

// The guilds of this week, each by a number: its members now, the bar and
// each threshold (its need now and with the members at the draw alone,
// whether reached now, how many members opened its chest and on which days
// of the week). A guild with a member at level 275 is marked (the report).
console.log('\n== Gildie w tym tygodniu (numer, członkowie teraz, aktywni przy losowaniu + dochodzący, punkty paska)');
const guilds = [...boards.values()].filter((one) => one.week === thisWeek).sort((a, b) => b.active + (b.joined ?? 0) - (a.active + (a.joined ?? 0)));
let number = 0;
let lowered = 0;
for (const board of guilds) {
  number += 1;
  const key = `${board.guild_id}|${thisWeek}`;
  const inGuild = [...members.values()].filter((one) => one.guild_id === board.guild_id);
  const points = pointsAt(key, thisWeek, now);
  if (steps.some((_, index) => points < need(index, board.active + (board.joined ?? 0)) && points >= need(index, board.active))) lowered += 1;
  // The details only for a guild of the report: the rest in the sum below.
  if (!inGuild.some((one) => one.level === 275)) continue;
  const marked = '  (członek na poz. 275)';
  const contributed = [...(finished.get(key)?.keys() ?? [])].filter((id) => typeof id === 'number').length;
  console.log(
    `  Gildia ${number}${marked}: członków ${inGuild.length}, liczonych ${board.active} + ${Number(board.joined ?? 0).toFixed(2)}, wykonało próbę ${contributed}, punkty ${points}`,
  );
  const opened = chests.filter((chest) => chest.guild_id === board.guild_id && chest.week === thisWeek);
  const lines = steps.map((_, index) => {
    const now_ = need(index, board.active + (board.joined ?? 0));
    const first = need(index, board.active);
    const mine = opened.filter((chest) => chest.threshold === index);
    const days = [...new Set(mine.map((chest) => DAYS[weekday(chest.claimed_at)]))].join(',');
    return `próg ${index + 1}: potrzeba ${now_} (przy losowaniu ${first}) ${points >= now_ ? 'osiągnięty' : points >= first ? 'COFNIĘTY przez dochodzących' : '-'}, otwarło ${mine.length}${days ? ` (${days})` : ''}`;
  });
  for (const line of lines) console.log(`    ${line}`);
  // The members' own view of each threshold, as barView gives it: opened,
  // ready, reached without a trial, or not reached; in counts.
  const views = steps.map((_, index) => {
    const now_ = need(index, board.active + (board.joined ?? 0));
    let claimed = 0;
    let ready = 0;
    let noTrial = 0;
    for (const member of inGuild) {
      const opens = chests.some((chest) => chest.character_id === member.character_id && chest.week === thisWeek && chest.threshold === index);
      const did = (finished.get(key)?.get(member.character_id)?.length ?? 0) > 0;
      if (opens) claimed += 1;
      else if (points >= now_ && did) ready += 1;
      else if (points >= now_) noTrial += 1;
    }
    return `${index + 1}: Odebrana ${claimed}, Otwórz ${ready}, ✓ bez próby ${noTrial}`;
  });
  console.log(`    co widzą członkowie: ${views.join(' | ')}`);
}
console.log(`\n  gildii z tablicą w tym tygodniu: ${guilds.length}, z progiem cofniętym przez dochodzących: ${lowered}`);
