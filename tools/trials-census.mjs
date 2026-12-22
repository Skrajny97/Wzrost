// The Próby Gildii's chests in the live game, in sums (a player's report,
// 10.12.2026: a threshold's chest showed "Odebrana" on their characters
// though they say they never opened it). For each chest opened this week
// and the last one: whether its character had finished a trial in that
// guild by then, whether the guild's bar had the threshold by then, and
// whether the bar has it now (members who joined since raise the
// thresholds). Only reading, with the deploy's Cloudflare token.
// The repository is public, so it prints no name, no id and nothing of a
// player or of one guild: only sums over all of them, no group of fewer
// than 3, and a count of one or two as "<3".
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
const members = new Map(
  (await sql('SELECT character_id, guild_id FROM guild_members')).map((one) => [one.character_id, one]),
);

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
const LEAST = 3;
const few = (count) => (count > 0 && count < LEAST ? `<${LEAST}` : String(count ?? 0));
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
  if (sum.n < LEAST) continue;
  console.log(
    `  ${sum.week}  ${String(sum.threshold + 1).padStart(4)}  ${String(sum.n).padStart(7)}  ${few(sum.noTrial).padStart(15)}  ${few(sum.noBar).padStart(15)}  ${few(sum.elsewhere).padStart(14)}  ${few(sum.lostNow).padStart(24)}`,
  );
}

// The guilds of this week, only in sums (a guild's own numbers tell which
// one it is, so none goes out alone): how many have at least 3 members on
// the board, how many of them reached each threshold, how many lost one
// again as members joined, and how many chests were opened.
const guilds = [...boards.values()].filter((one) => one.week === thisWeek && one.active + (one.joined ?? 0) >= LEAST);
console.log(`\n== Gildie w tym tygodniu, razem (z co najmniej ${LEAST} liczonymi członkami): ${few(guilds.length)}`);
if (guilds.length >= LEAST) {
  steps.forEach((_, index) => {
    const reached = (board, count) => pointsAt(`${board.guild_id}|${thisWeek}`, thisWeek, now) >= need(index, count);
    const now_ = guilds.filter((board) => reached(board, board.active + (board.joined ?? 0))).length;
    const lost = guilds.filter((board) => reached(board, board.active) && !reached(board, board.active + (board.joined ?? 0))).length;
    const opened = chests.filter((chest) => chest.week === thisWeek && chest.threshold === index).length;
    console.log(`  próg ${index + 1}: osiągnęło ${few(now_)}, cofnięty przez dochodzących ${few(lost)}, otwartych skrzyń ${few(opened)}`);
  });
}
