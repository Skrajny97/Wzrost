// The Opiekun Grodu (data/keeper.json; the rules in src/engine/keeper.js; the
// page in src/client/guild-keeper.js; DECISIONS.md, „Opiekun Grodu”; the author,
// 30.12.2026: „Opiekun Grodu to super pomysł, ale najlepiej by tych opiekunów
// było losowo kilkanaście i by każda gildia na początku modułu miała jajko”),
// where GUILD_KEEPER is on: one beast for each guild, raised together from an
// egg.
//
// Its row (guild_keepers, 0367) keeps it as it stood when it was last touched
// (`state`); what has fallen or grown since follows from the hours passed
// (keeperAt), so nothing ticks. `due_at` is the next moment something happens
// to it with nobody there: a new form, the rage's toll, or its leaving. Then the
// minute's work (settleKeepers) or whoever looks first (standing) writes it
// down, once, as every write goes only on the version read (atomic.js). Of two
// members tending it at one moment the second is counted again on what the
// first left, so no help is lost.
//
// A member's helps, the last one and what the rage has taken from it stand in
// guild_keeper_cares: the helps are the character's own, so a change of the guild
// brings no new ones, and two characters of one account have five each. A training and a
// large enough payment for the gear give what a help gives, and take none of them
// (helpDone). Whoever has not helped in the last day may help though nothing is lacking
// (takesNoMore).

import {
  careLeft,
  careWorth,
  countedForm,
  feedKeeper,
  gearCost,
  gearHelp,
  keeperAt,
  keeperBonus,
  keeperDueAt,
  keeperEvent,
  keeperForce,
  keeperGifts,
  keeperNeeds,
  keeperPlay,
  keeperRelieved,
  keeperSkill,
  keeperStage,
  keeperStrength,
  keeperTaste,
  newKeeper,
  questPeriod,
  skillsPassed,
  tendKeeper,
  trainKeeper,
} from '../engine/index.js';
import { featGains } from './achievements.js';
import { PHONES } from './apns.js';
import { goodsAtHand } from './at-hand.js';
import { assertion, atomically } from './atomic.js';
import { characterView, loadPlayer } from './characters.js';
import { GOODS_COLUMNS, chestStocks } from './chest.js';
import { content } from './content.js';
import { guildKeeperOn, guildPeopleOn } from './features.js';
import { chronicle, hourText } from './guild-chronicle.js';
import { deedDone } from './guild-deeds.js';
import { rulesFor } from './guild-how.js';
import { costPaid, costView } from './guild-keeper-cost.js';
import { keeperLootNotices, keeperLootWaits, keeperNightView, lastKeeperNight, settleKeeperNight, takeKeeperLoot } from './guild-keeper-night.js';
import { calledOf, duelForKeeper, gearRanks, keeperWeek, keeperWeekView, keeperWeekWaits, lastKeeperFight, openKeeperChest, settleKeeperWeek } from './guild-keeper-week.js';
import { mayIn, requireRight, stillMay } from './guild-rights.js';
import { guildPlayer, requireMember } from './guild-trials.js';
import { ApiError, json, readJson } from './http.js';
import { accountLanguage, numberText, runInLanguage } from './i18n.js';
import { takenOff } from './market.js';
import { checkedName } from './names.js';

const HOUR = 3600000;
const DAY = 24 * HOUR;
// How many times a help is counted anew when others tend the Opiekun at the
// same moment.
const TRIES = 5;

const rules = () => content().keeper;
const words = () => rules().texts;
const errors = () => words().errors;
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
const percent = (value) => numberText(Math.round(value * 1000) / 10);
// Who names it and decides about its leaving: the leader and the deputies, or whoever has
// the right "keeper" (guild-rights.js), still held as it is written where ranks may change.
const decides = (guild, now) => mayIn(guild, 'keeper', now);
const stillDecides = (db, player, guild, now) => (guildPeopleOn() ? [stillMay(db, 'keeper', player.row.id, guild.id, now)] : []);
const changed = () => new ApiError(409, 'changed', errors().changed);
const kindOf = (id) => rules().kinds.find((kind) => kind.id === id);
const midnight = (now) => questPeriod('daily', now, content()).startsAt;
const weekOf = (now) => questPeriod('weekly', now, content()).key;

function requireKeeper() {
  if (!guildKeeperOn()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
}

// --- The Opiekun as it stands ---------------------------------------------

// The members of a guild in the game in the last days, by whom a help's worth
// goes: a subquery with the guild's id in `column` and one bound moment.
const activeSql = (column) =>
  `(SELECT COUNT(*) FROM guild_members m JOIN characters c ON c.id = m.character_id JOIN users u ON u.id = c.user_id
     WHERE m.guild_id = ${column} AND COALESCE(u.seen_at, 0) >= ?)`;

const activeSince = (now) => now - rules().care.activeDays * DAY;

const rowAsked = (db, guildId, now) => db.prepare(`SELECT k.*, ${activeSql('k.guild_id')} AS active FROM guild_keepers k WHERE k.guild_id = ?`).bind(activeSince(now), guildId);

// A new egg for a guild, never of a kind it has raised while there is another, and one no
// other guild has if there is such: laid (`row` null) or in the place of the one that has
// left or has been let go.
async function eggFor(db, guildId, now, row = null) {
  const { results } = await db.prepare('SELECT kind FROM guild_keepers').all();
  const own = row ? [row.kind, ...raisedOf(row).map((one) => one.kind), ...(row.old ? [JSON.parse(row.old).kind] : [])] : [];
  const taken = [...results.map((one) => one.kind), ...own];
  return newKeeper(crypto.randomUUID(), now, content(), rules().kinds.some((kind) => !taken.includes(kind.id)) ? taken : own);
}

// Those the guild has raised and let go, the first first: { kind, name, at }.
const raisedOf = (row) => JSON.parse(row.raised ?? '[]');
// The one still on guard while the young one is growing, or null.
const oldOf = (row) => (row.old ? JSON.parse(row.old) : null);

// The first egg of the whole game comes with the module: the members' cards count the helps
// since that day (guild-card.js), not since the one the migration 0378 wrote down before it.
const layEgg = async (db, guildId, now) => {
  const egg = await eggFor(db, guildId, now);
  return db.batch([
    db.prepare("UPDATE server_settings SET value = json_set(value, '$.keeper', ?) WHERE key = 'guild_card_since' AND NOT EXISTS (SELECT 1 FROM guild_keepers)").bind(questPeriod('daily', now, content()).key),
    db
      .prepare('INSERT INTO guild_keepers (guild_id, kind, state, due_at) SELECT id, ?, ?, ? FROM guilds WHERE id = ? ON CONFLICT (guild_id) DO NOTHING')
      .bind(egg.kind, JSON.stringify(egg), keeperDueAt(egg, content()), guildId),
  ]);
};

// Whether its members' phones have yet to hear that it is hungry (`told`: what they heard
// last): one that grew hungry again soon after a word of it waits till that has had its rest
// (`restHours`), which is always before the rage, so none comes without a warning.
const heardAt = (told) => JSON.parse(told ?? '{}').hungry ?? 0;
const unheard = (keeper, told) => keeper.hungryAt !== null && keeper.rageAt === null && heardAt(told) < keeper.hungryAt;
const restsTill = (told) => heardAt(told) + rules().notices.restHours * HOUR;
// That word: with the gold at stake, or without, when the last toll is too near the rage to come
// for another one.
function hungerWord({ tolled_at: tolledAt }, { hungryAt }) {
  const { hours, restDays } = rules().rage;
  return tolledAt !== null && hungryAt + hours * HOUR - tolledAt < restDays * DAY ? 'hungryAgain' : 'hungry';
}
const ofHunger = (what) => what === 'hungry' || what === 'hungryAgain';

// When the server has something to do next: what comes to it by itself (keeperDueAt), or
// that word.
function dueOf(keeper, told) {
  const due = keeperDueAt(keeper, content());
  return unheard(keeper, told) ? Math.min(due, Math.max(keeper.at, restsTill(told))) : due;
}

// The statements that write the Opiekun down as it stands now, only over the
// row as it was read.
const saved = (db, row, keeper, { name = row.name, eventDone = row.event_done, tolledAt = row.tolled_at, told = row.told, old = row.old, raised = row.raised } = {}) => [
  assertion(db, '(SELECT version FROM guild_keepers WHERE guild_id = ?) = ?', [row.guild_id, row.version]),
  db
    .prepare('UPDATE guild_keepers SET kind = ?, name = ?, state = ?, due_at = ?, event_done = ?, tolled_at = ?, told = ?, old = ?, raised = ?, version = version + 1 WHERE guild_id = ?')
    .bind(keeper.kind, name, JSON.stringify(keeper), dueOf(keeper, told), eventDone, tolledAt, told, old, raised, row.guild_id),
];

// What the rage takes: `toll` of the gold and of the camp's resources of every
// member in the game in the last days and in the guild since before it grew
// hungry; of one who has helped in the last week only the part `helped`. Each
// one's loss is kept for its own page.
async function tollOf(db, row, keeper, now) {
  const { toll, helped } = rules().rage;
  const { results } = await db
    .prepare(
      `SELECT c.id, c.gold, c.resources, k.helped_at FROM guild_members m JOIN characters c ON c.id = m.character_id JOIN users u ON u.id = c.user_id
       LEFT JOIN guild_keeper_cares k ON k.character_id = m.character_id AND k.guild_id = m.guild_id
       WHERE m.guild_id = ? AND m.joined_at <= ? AND COALESCE(u.seen_at, 0) >= ?`,
    )
    .bind(row.guild_id, keeper.hungryAt, activeSince(now))
    .all();
  return results.flatMap((member) => {
    const share = toll * (member.helped_at !== null && member.helped_at >= now - 7 * DAY ? helped : 1);
    const gold = Math.floor(member.gold * share);
    const stock = JSON.parse(member.resources ?? '{}');
    const resources = Object.fromEntries(content().resources.map((one) => [one.id, Math.floor((stock[one.id] ?? 0) * share)]).filter(([, count]) => count > 0));
    if (gold === 0 && Object.keys(resources).length === 0) return [];
    const paths = Object.entries(resources).map(([id, count]) => [`$."${id}"`, count]);
    const less = paths.map(() => ', ?, MAX(0, COALESCE(json_extract(resources, ?), 0) - ?)').join('');
    return [
      db
        .prepare(`UPDATE characters SET gold = MAX(0, gold - ?)${paths.length ? `, resources = json_set(resources${less})` : ''}, version = version + 1 WHERE id = ?`)
        .bind(gold, ...paths.flatMap(([path, count]) => [path, path, count]), member.id),
      db
        .prepare(
          `INSERT INTO guild_keeper_cares (character_id, guild_id, kept, at, week, helps, toll) VALUES (?, ?, ?, ?, ?, 0, ?)
           ON CONFLICT (character_id) DO UPDATE SET toll = excluded.toll`,
        )
        .bind(member.id, row.guild_id, rules().care.kept, now, weekOf(now), JSON.stringify({ at: now, guild: row.guild_id, gold, resources })),
    ];
  });
}

// One more raised for the achievements of those who have been in the guild for a week at least
// as it leaves; it stays theirs in any other guild.
const raisedBy = (db, guildId, now) =>
  db
    .prepare(
      `UPDATE characters SET feats = json_set(COALESCE(feats, '{}'), '$.keeperRaised', COALESCE(json_extract(feats, '$.keeperRaised'), 0) + 1)
       WHERE id IN (SELECT character_id FROM guild_members WHERE guild_id = ? AND joined_at <= ?)`,
    )
    .bind(guildId, now - 7 * DAY);

// What came to the Opiekun by itself since its row was written: its new forms,
// a rage with its toll (at most one in `restDays`), or its leaving, with a new
// egg in its place, each told in the guild's Kronika, and what the members' phones
// hear of it (keeperNotices). Its row after it.
async function settle(db, row, now) {
  const before = JSON.parse(row.state);
  let keeper = keeperAt(before, now, content());
  const beast = { beast: keeper.kind, ...(row.name && { name: row.name }) };
  const { stages, rage } = rules();
  const [from, to] = [before.stage, keeper.stage].map((id) => stages.findIndex((stage) => stage.id === id));
  const lines = stages.slice(from + 1, to + 1).map((stage) => [stage.id === 'baby' ? 'keeperHatched' : 'keeperGrew', { ...beast, form: stage.id }, `${keeper.seed}:${stage.id}`]);
  const statements = [];
  let { name: given, tolled_at: tolledAt, event_done: eventDone, old, raised } = row;
  let what = lines.length > 0 ? (keeper.stage === 'baby' ? 'hatched' : 'grown') : null;
  if (what === null && unheard(keeper, row.told) && now >= restsTill(row.told)) what = hungerWord(row, keeper);
  if (keeper.rageAt !== null && before.rageAt === null) {
    const tolled = tolledAt === null || now - tolledAt >= rage.restDays * DAY;
    lines.push([tolled ? 'keeperRage' : 'keeperRageAgain', { ...beast, form: keeper.stage }, `${keeper.seed}:${keeper.rageAt}`]);
    what = tolled ? 'rage' : 'rageAgain';
    if (tolled) {
      statements.push(...(await tollOf(db, row, keeper, now)));
      tolledAt = now;
    }
  }
  // The young one is grown: the old one goes, and its gift stays.
  if (old && !keeper.gone && keeperRelieved(keeper.stage, content())) {
    const { kind, name } = JSON.parse(old);
    lines.push(['keeperGift', { beast: kind, ...(name && { name }), gift: kind }, `${keeper.seed}:gift`]);
    raised = JSON.stringify([...raisedOf(row), { kind, name, at: now }]);
    old = null;
    statements.push(raisedBy(db, row.guild_id, now));
  }
  if (keeper.gone) {
    lines.push(['keeperLeft', { ...beast, form: keeper.stage }, `${keeper.seed}:gone`]);
    keeper = await eggFor(db, row.guild_id, now, row);
    [given, eventDone] = [null, null];
    what = 'left';
  }
  // Told a moment later than now: the notices of this very minute may have gone out.
  const told = what === null ? row.told : JSON.stringify({ what, at: now + 1, hungry: ofHunger(what) ? now : heardAt(row.told) });
  await db.batch([
    ...saved(db, row, keeper, { name: given, tolledAt, eventDone, told, old, raised }),
    ...statements,
    ...lines.map(([key, params, once]) => chronicle(db, row.guild_id, key, params, now, { once: `keeper:${once}` })),
  ]);
}

// The guild's Opiekun now: { row, keeper }, laid if the guild has none yet and
// with what came to it by itself written down first.
async function standing(db, guildId, now) {
  for (let turn = 0; ; turn += 1) {
    const row = await rowAsked(db, guildId, now).first();
    if (row && (row.due_at === null || row.due_at > now)) return { row, keeper: keeperAt(JSON.parse(row.state), now, content()) };
    if (turn >= TRIES) throw changed();
    // Another one may have been first: then this changes nothing, and the next
    // reading sees what it wrote.
    if (row) await settle(db, row, now).catch((error) => turn === TRIES - 1 && Promise.reject(error));
    else await layEgg(db, guildId, now);
  }
}

// The minute's work: an egg for every guild without one, and what came to the
// others by itself.
export async function settleKeepers(db, now) {
  if (!guildKeeperOn()) return;
  const { results: without } = await db.prepare('SELECT g.id FROM guilds g WHERE NOT EXISTS (SELECT 1 FROM guild_keepers k WHERE k.guild_id = g.id) LIMIT 20').all();
  for (const guild of without) await layEgg(db, guild.id, now);
  const { results: due } = await db.prepare('SELECT * FROM guild_keepers WHERE due_at <= ? ORDER BY due_at LIMIT 20').bind(now).all();
  for (const row of due) await settle(db, row, now).catch((error) => console.error(error));
  await settleKeeperWeek(db, now);
  await settleKeeperNight(db, keeperWeek(now), now);
}

// The notices of the guilds' Opiekunowie told after `from`, up to `to` (settle), for
// the phones of their members (push.js): Map of user id → notices.
export async function keeperNotices(db, from, to) {
  const due = new Map();
  if (!guildKeeperOn()) return due;
  for (const [id, notice] of await keeperLootNotices(db, from, to)) due.set(id, [notice]);
  const { results } = await db
    .prepare(
      `SELECT k.guild_id, k.kind, k.name, k.state, k.told, c.user_id, (SELECT u.language FROM users u WHERE u.id = c.user_id) AS language
       FROM guild_keepers k JOIN guild_members m ON m.guild_id = k.guild_id JOIN characters c ON c.id = m.character_id
       WHERE json_extract(k.told, '$.at') > ? AND json_extract(k.told, '$.at') <= ? AND c.role = 'player' AND c.user_id IN (${PHONES})`,
    )
    .bind(from, to)
    .all();
  for (const row of results) {
    const { what, at } = JSON.parse(row.told);
    const keeper = JSON.parse(row.state);
    // Fed in the minute since: nothing to warn of.
    if (ofHunger(what) && keeper.hungryAt === null) continue;
    const notice = runInLanguage(accountLanguage(row.language), () => {
      const { title, body } = rules().notices[what];
      const vars = {
        name: row.name ?? kindOf(row.kind).name,
        kind: kindOf(row.kind).name,
        ...ragesAt(keeper, at),
        toll: Math.round(rules().rage.toll * 100),
        dearer: Math.round(rules().rage.laboratory * 100),
      };
      return { tag: `keeper-${row.guild_id}`, url: '#/gildia/keeper', at, title: filled(title, vars), body: filled(body, vars) };
    });
    due.set(row.user_id, [...(due.get(row.user_id) ?? []), notice]);
  }
  return due;
}

// --- What it gives ----------------------------------------------------------

// The Opiekun of a character's guild with the character's last help and what a rage
// took from it, for the query that loads the character (characters.js); nothing where
// it is off.
export const guildKeeperSql = (column) =>
  guildKeeperOn()
    ? `, (SELECT json_object('state', json(k.state), 'old', k.old IS NOT NULL, 'raised', json(k.raised), 'helped', (SELECT helped_at FROM guild_keeper_cares WHERE character_id = m.character_id AND guild_id = m.guild_id),
            'toll', (SELECT json(toll) FROM guild_keeper_cares WHERE character_id = m.character_id), 'tolled', k.tolled_at, 'joined', m.joined_at)
          FROM guild_members m JOIN guild_keepers k ON k.guild_id = m.guild_id WHERE m.character_id = ${column}) AS guild_keeper`
    : '';

// What the character's page tells wherever it is (src/client/keeper-news.js), each once by its
// `mark`, for whoever never looks at the Opiekun: that it is hungry and when it rages, while
// that would take gold from the character and it has not helped lately, once a day; and what
// the last rage took, for a week after it. An empty list without any (`read` as above).
export function keeperNews(read, now) {
  if (!read) return [];
  const { state, toll, helped, tolled, joined } = JSON.parse(read);
  const keeper = keeperAt(state, now, content());
  const nears = keeper.hungryAt !== null && keeper.rageAt === null && !keeper.gone && joined <= keeper.hungryAt && hungerWord({ tolled_at: tolled }, keeper) === 'hungry';
  const knows = helped !== null && helped > now - rules().helper.hours * HOUR;
  return [
    nears && !knows && { mark: `hungry:${questPeriod('daily', now, content()).key}`, text: filled(words().hungryTold, ragesAt(keeper, now)) },
    toll && now - toll.at < 7 * DAY && { mark: `toll:${toll.at}`, text: filled(words().tollTold, { amounts: tollText(toll) }) },
  ].filter(Boolean);
}

// A member's part of the bonus: whole for `helper.hours` after a help, `others`
// of it for the rest.
const helpedLately = (helpedAt, now) => helpedAt !== null && helpedAt !== undefined && now - helpedAt < rules().helper.hours * HOUR;
const shareOf = (helpedAt, now) => (helpedLately(helpedAt, now) ? 1 : rules().helper.others);
const partOf = (bonus, share) => Object.fromEntries(Object.entries(bonus).map(([kind, value]) => [kind, Math.round(value * share * 10000) / 10000]));

// The bonus of the guild now: its Opiekun's, or the old one's while that is on guard.
const bonusOf = (keeper, old) => keeperBonus(keeper, content(), old ? LAST() : keeper.stage);
const LAST = () => rules().stages.at(-1).id;

// What an exploration takes along of the guild's bonuses (laboratoryHuntBonus).
const ON_HUNT = ['gold', 'xp', 'classXp', 'rarity', 'materials'];

// The guild's bonuses with its Opiekun's and the gifts of those it has raised added
// (`read`: what guildKeeperSql read), as the Laboratorium's are had (guildPerks in
// guild-lab.js). What of them is the Opiekun's own stands beside them (`keeper`), so that no
// word gives it to the technologies: in the report (keeperLine) and with the works.
export function withKeeper(perks, read, now) {
  if (!read) return perks;
  const { state, old, raised, helped } = JSON.parse(read);
  const more = partOf(bonusOf(keeperAt(state, now, content()), Boolean(old)), shareOf(helped, now));
  for (const [kind, value] of Object.entries(keeperGifts((raised ?? []).map((one) => one.kind), content()))) more[kind] = (more[kind] ?? 0) + value;
  const given = Object.entries(more).filter(([, value]) => value > 0);
  if (given.length === 0) return perks;
  const added = (to, kinds) => ({ ...to, ...Object.fromEntries(kinds.map(([kind, value]) => [kind, Math.round(((to?.[kind] ?? 0) + value) * 10000) / 10000])) });
  const hunted = given.filter(([kind]) => ON_HUNT.includes(kind));
  return {
    ...perks,
    bonuses: added(perks.bonuses, given),
    hunt: hunted.length ? { ...added(perks.hunt, hunted), keeper: Object.fromEntries(hunted) } : perks.hunt,
    keeper: Object.fromEntries(given),
  };
}

// How much dearer the guild's Laboratorium is now: a part more while its Opiekun
// rages, nothing otherwise.
export async function keeperDearer(db, guildId, now) {
  if (!guildKeeperOn()) return 0;
  const row = await db.prepare('SELECT state FROM guild_keepers WHERE guild_id = ?').bind(guildId).first();
  return row && keeperAt(JSON.parse(row.state), now, content()).rageAt !== null ? rules().rage.laboratory : 0;
}

// When a hungry one rages, as told at `now`: the day („dziś”, „jutro”) and the hour; null
// for one that is fed.
function ragesAt({ hungryAt }, now) {
  if (hungryAt === null) return null;
  const at = hungryAt + rules().rage.hours * HOUR;
  const { today, tomorrow } = rules().notices.days;
  return { day: midnight(at) === midnight(now) ? today : tomorrow, hour: hourText(at) };
}

// --- The page ---------------------------------------------------------------

// The adventure on now, or null: none in this window, its hour not come, or
// answered already.
function eventNow(row, keeper, now) {
  const event = keeperEvent(keeper, now, midnight(now), content());
  if (!event || row.event_done === event.slot) return null;
  return { ...rules().events.list.find((one) => one.id === event.id), slot: event.slot };
}

// A gift in words: „Bursztynowa Łuska (+2% złota z wypraw)”.
export function keeperGiftText(id) {
  const { name, bonus } = kindOf(id).gift;
  return `${name} (${filled(words().gifts[bonus], { value: percent(rules().generations.gift) })})`;
}

const nameOf = (row, keeper) => (keeper.stage === 'egg' ? words().egg : (row.name ?? kindOf(keeper.kind).name));

// How it feels, and what it asks for: its lowest need, once below `good`.
function moodOf(keeper, away) {
  const { good, rage } = { good: rules().good, rage: keeper.rageAt !== null };
  const needs = keeperNeeds(keeper.stage, content());
  const lowest = needs.reduce((least, need) => (keeper.needs[need.id] < keeper.needs[least.id] ? need : least));
  const value = keeper.needs[lowest.id];
  if (away) return { id: 'away', text: words().away, wish: null };
  if (rage) {
    const food = needs.find((need) => need.id === 'food');
    return { id: 'rage', text: words().rage, wish: { need: food.id, text: food.wish } };
  }
  if (value < good) return { id: lowest.id, text: lowest.low, wish: { need: lowest.id, text: lowest.wish } };
  if (keeper.stage === 'egg') return { id: 'well', text: words().eggWarm, wish: null };
  return { id: value >= 70 ? 'well' : 'fine', text: value >= 70 ? words().well : words().fine, wish: null };
}

const amountsText = (parts) => parts.filter(Boolean).reduce((text, part, index, all) => (index === 0 ? part : `${text}${index === all.length - 1 ? words().and : ', '}${part}`), '');
const goldText = (count) => count > 0 && filled(words().goldAmount, { count: numberText(count) });

function tollText({ gold, resources }) {
  return amountsText([
    goldText(gold),
    ...Object.entries(resources).map(([id, count]) => filled(words().resourceAmount, { count: numberText(count), genitive: content().resourcesById[id].genitive })),
  ]);
}

// The character's food for it: what it has in the Spiżarnia (fish, crops and
// dishes), its own and in the Skrzynia Konta, with how the Opiekun likes each as
// far as the guild has found out. The dishes first, as they are had by the
// character's own cooking.
// Asked when needed, never as the files load: they reach one another in a circle.
const pantryColumn = () => GOODS_COLUMNS.pantry;
const pathOf = (food) => rules().paths.find((path) => path.food === food.group).id;
const portionOf = (food) => rules().portions[food.group];

function foodsOf(row, chest, keeper) {
  const tasted = new Set(keeper.tasted ?? []);
  const own = JSON.parse(row[pantryColumn()] ?? '{}');
  const order = rules().paths.map((path) => path.food);
  return content()
    .pantry.map((food) => ({ food, count: (own[food.id] ?? 0) + (chest?.pantry?.[food.id] ?? 0) }))
    .filter(({ food, count }) => count >= portionOf(food))
    .sort((one, other) => order.indexOf(one.food.group) - order.indexOf(other.food.group))
    .map(({ food, count }) => ({ id: food.id, group: food.group, name: food.name, count, eats: portionOf(food), path: pathOf(food), taste: tasted.has(food.id) ? keeperTaste(keeper, food.id, content()) : null }));
}

// The guild's gear: each piece by its id, its rank and what is given for the next one.
const gearOf = (row) => JSON.parse(row.gear ?? '{}');

// What it has learnt and wears, for the page: each skill with its level, how far the next
// one is and about how many trainings that takes, each piece of gear with what is given for
// its next rank and what the character could give. An egg learns nothing yet.
function growthView(row, chest, at, keeper, now) {
  const { skills, gear } = rules();
  const worth = careWorth(at.active, content());
  const own = gearOf(at);
  const stock = JSON.parse(row.resources ?? '{}');
  const force = keeperForce({ skills: keeper.skills, gear: gearRanks(at) }, content());
  const least = gearHelp(row.level, content());
  const value = (count) => numberText(Math.round(count * 1000) / 10);
  return {
    percent: Math.round(keeperStrength(force) * 100),
    egg: keeper.stage === 'egg',
    left: trainingsLeft(keeper, row.id, now),
    perDay: skills.perDay,
    gold: skills.goldPerLevel * row.level,
    skills: skills.list.map(({ id, name, perLevel, text, takes }) => {
      const { level, part, left } = keeperSkill(keeper.skills?.[id] ?? 0, content());
      return { id, name, level, part, text: level > 0 ? filled(text, { value: value(level * perLevel) }) : words().skillNone, cost: costView(takes, row, chest), trainings: left > 0 ? filled(countedForm(Math.ceil(left / worth), words().trainings.split('|')), { count: numberText(Math.ceil(left / worth)) }) : null };
    }),
    gear: gear.list.map(({ id, name, resource, perRank, text }) => {
      const { rank = 0, ...given } = own[id] ?? {};
      const cost = gearCost(rank, content());
      const { name: called, genitive } = content().resourcesById[resource];
      const need = (kind, have, inChest = 0) => ({ given: given[kind] ?? 0, cost: cost[kind], have, inChest });
      return {
        id,
        name,
        rank,
        part: cost ? (Math.min(1, (given.gold ?? 0) / cost.gold) + Math.min(1, (given.resource ?? 0) / cost.resource)) / 2 : 1,
        text: rank > 0 ? filled(text, { value: value(rank * perRank) }) : words().gearNone,
        resource: { id: resource, name: called, genitive },
        helps: filled(words().gearHelps, { gold: goldText(least.gold), resource: filled(words().resourceAmount, { count: numberText(least.resource), genitive }) }),
        next: cost && { gold: need('gold', row.gold), resource: need('resource', stock[resource] ?? 0, chest?.resource?.[resource] ?? 0) },
      };
    }),
  };
}

// The Opiekun for the page. An egg tells nobody whose it is: neither its kind
// nor its drawing's name.
async function keeperView(db, player, guild, { row, keeper }, now) {
  const { stages, care, paths, kinds: _kinds, rage, ...rest } = rules();
  const id = player.row.id;
  const [week, night, helpers, chest] = await Promise.all([
    keeperWeekView(db, guild.id, id, now),
    keeperNightView(db, { row, keeper }, id, now),
    db
      .prepare(
        `SELECT c.id, c.name, k.kept, k.at, k.helps, k.week, k.helped_at, k.toll FROM guild_keeper_cares k JOIN characters c ON c.id = k.character_id
         WHERE k.guild_id = ? AND (k.week = ? OR k.character_id = ?) ORDER BY k.helps DESC, k.helped_at`,
      )
      .bind(guild.id, weekOf(now), id)
      .all(),
    chestStocks(db, player.row.user_id, player.row),
  ]);
  // Its helps are its own in any guild, but one done in another gives nothing in this.
  const own = helpers.results.find((one) => one.id === id) ?? (await db.prepare('SELECT kept, at, NULL AS helped_at, toll FROM guild_keeper_cares WHERE character_id = ?').bind(id).first());
  const left = careLeft(own && { left: own.kept, at: own.at }, now, content());
  const event = eventNow(row, keeper, now);
  const egg = keeper.stage === 'egg';
  const kind = kindOf(keeper.kind);
  const stage = keeperStage(keeper.stage, content());
  const old = oldOf(row);
  const raised = raisedOf(row);
  const last = keeper.stage === LAST();
  const bonus = bonusOf(keeper, old);
  const toll = own?.toll ? JSON.parse(own.toll) : null;
  const eaten = Object.values(keeper.path).reduce((sum, value) => sum + value, 0);
  return {
    guild: { name: guild.name, tag: guild.tag },
    now,
    canName: decides(guild, now) && !egg,
    keeper: {
      stage: keeper.stage,
      name: nameOf(row, keeper),
      look: egg ? words().eggLook : filled(words().look, { kind: kind.name, stage: stage.name }),
      line: egg ? null : kind.line,
      art: egg ? kind.egg : `${kind.id}-${keeper.stage}`,
      size: kind.sizes[keeper.stage],
      play: keeperPlay(kind, keeper.stage),
      mood: moodOf(keeper, Boolean(event?.away)),
      growth: stage.hours ? { value: Math.min(100, Math.floor((keeper.growth / (stage.hours * HOUR)) * 100)) } : null,
      latest: stage.latest ? keeper.stageAt + stage.latest * HOUR : null,
      paths: egg ? [] : paths.map((path) => ({ id: path.id, name: path.name, value: eaten > 0 ? Math.round((keeper.path[path.id] / eaten) * 100) : 0 })),
    },
    needs: keeperNeeds(keeper.stage, content()).map((need) => ({ id: need.id, name: need.name, action: need.action, cost: need.takes ? costView(need.takes, player.row, chest) : null, value: keeper.needs[need.id], hours: need.hours, after: Boolean(need.after), low: keeper.needs[need.id] < rest.good })),
    // What comes of its hunger if nobody feeds it, till it does.
    warning: keeper.hungryAt !== null && keeper.rageAt === null ? filled(words().hungry, ragesAt(keeper, now)) : null,
    care: { left: left.left, of: care.kept, next: left.next, worth: careWorth(row.active, content()), hours: care.hours, helped: helpedLately(own?.helped_at, now) },
    event: event && { id: event.id, away: Boolean(event.away), text: filled(event.text, { name: nameOf(row, keeper) }), action: event.action ?? null },
    bonus: { whole: bonus, share: shareOf(own?.helped_at, now), low: !egg && keeper.rageAt === null && bonus.gold < keeperStage(old ? LAST() : keeper.stage, content()).bonus.gold, rage: keeper.rageAt !== null },
    old: old && { name: calledOf(old), art: `${old.kind}-${old.stage}`, size: kindOf(old.kind).sizes[old.stage], play: keeperPlay(kindOf(old.kind), old.stage), gift: keeperGiftText(old.kind) },
    next: last && !old && decides(guild, now) ? { gift: keeperGiftText(keeper.kind), ready: keeper.rageAt === null } : null,
    raised: raised.map((one) => ({ name: calledOf(one), art: `${one.kind}-${LAST()}`, size: kindOf(one.kind).sizes[LAST()], play: keeperPlay(kindOf(one.kind), LAST()), gift: keeperGiftText(one.kind) })),
    kinds: rules().kinds.length,
    toll: keeper.rageAt !== null && row.tolled_at !== null && row.tolled_at >= keeper.rageAt ? (toll && toll.at === row.tolled_at && toll.guild === guild.id ? tollText(toll) : '') : null,
    helpers: helpers.results.filter((one) => one.helps > 0 && one.week === weekOf(now)).map((one) => ({ name: one.name, helps: one.helps, text: filled(countedForm(one.helps, words().helped.split('|')), { count: one.helps }), me: one.id === id })),
    foods: egg ? [] : foodsOf(player.row, chest, keeper),
    stages: stages.filter((one) => one.id !== 'egg').map((one) => ({ id: one.id, name: one.name, bonus: one.bonus })),
    week,
    night,
    laboratory: rage.laboratory,
    growth: growthView(player.row, chest, row, keeper, now),
    texts: { ...words(), how: rulesFor(words().how, { careHours: care.hours, kept: care.kept, toll: percent(rage.toll), laboratory: percent(rage.laboratory) }), wild: rules().week.wild.name, errors: undefined },
  };
}

// What lights the gold dot of its home on the board (guild-todo.js): an egg nobody has
// seen, an adventure to answer, a need under `asks` while the character has a help
// left, a duel, a chest or the loot of a night. None while it is away.
export async function keeperTodo(db, characterId, guildId, now) {
  if (!guildKeeperOn()) return false;
  const row = await db
    .prepare('SELECT k.state, k.event_done, c.kept, c.at FROM guild_keepers k LEFT JOIN guild_keeper_cares c ON c.character_id = ? WHERE k.guild_id = ?')
    .bind(characterId, guildId)
    .first();
  if (!row) return true;
  const keeper = keeperAt(JSON.parse(row.state), now, content());
  const event = eventNow(row, keeper, now);
  if (event && !event.away) return true;
  const { left } = careLeft(row.kept === null ? null : { left: row.kept, at: row.at }, now, content());
  if (!event && left > 0 && Object.values(keeper.needs).some((value) => value < rules().care.asks)) return true;
  return (await keeperLootWaits(db, characterId, now)) || keeperWeekWaits(db, guildId, characterId, now);
}

// GET /api/guild/keeper: outside a guild, only the words.
export async function getGuildKeeper(context) {
  requireKeeper();
  const { player, guild, db } = await guildPlayer(context, errors());
  if (!guild) return json({ guild: null, texts: { ...words(), errors: undefined } });
  return json(await keeperView(db, player, guild, await standing(db, guild.id, context.now), context.now));
}

// --- Helping ------------------------------------------------------------------

// The character's helps, and the last one it gave in this guild.
const careAsked = (db, characterId, guildId) => db.prepare('SELECT kept, at, CASE WHEN guild_id = ? THEN helped_at END AS helped_at FROM guild_keeper_cares WHERE character_id = ?').bind(guildId, characterId).first();

// A full need takes no more from whoever has helped in the last day, so that a stray tap
// wastes nothing. Who has not still gives its help, which counts as any other and leaves the
// need full: otherwise the one who comes just after the others were there has nothing to do and
// stays with half of the bonus (a player with two characters, 1.01.2027: „każda moja postać może
// dać drewno i materiał, a nie konto?”, and the author: „Tak powinno”).
const takesNoMore = (value, lately) => lately && value >= 99.5;

// What a member did for the Opiekun, written down as a help: the whole bonus, the loot of a
// night and half of a toll hang on `helped_at`, the Sunday's chest, „Kto pomógł”, the member's
// card and the achievements on its count. `left`: what is left of the member's helps after one
// of them; null for a training and a payment for the gear, which use none (the author,
// 1.01.2027: „1 A”). `counted`: 0 for one that gives the same but is not counted again.
function helpDone(db, characterId, guildId, now, { left = null, counted = 1 } = {}) {
  const { left: kept, at } = left ?? { left: rules().care.kept, at: now };
  return [
    db
      .prepare(
        `INSERT INTO guild_keeper_cares (character_id, guild_id, kept, at, helped_at, week, helps) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1)
         ON CONFLICT (character_id) DO UPDATE SET helps = CASE WHEN week = excluded.week AND guild_id = excluded.guild_id THEN helps + ?7 ELSE 1 END,
           guild_id = excluded.guild_id, ${left ? 'kept = excluded.kept, at = excluded.at, ' : ''}helped_at = excluded.helped_at, week = excluded.week`,
      )
      .bind(characterId, guildId, kept, at, now, weekOf(now), counted),
    // For the member's card, as the row above forgets the week with the first help of the next.
    ...(counted > 0 ? [deedDone(db, guildId, characterId, 'keeper', counted, now), ...featGains(db, characterId, { keeperHelps: counted })] : []),
  ];
}

// The statements that take one help from the character, only while its helps are
// as read.
function helpTaken(db, characterId, guildId, care, left, now) {
  return [
    care
      ? assertion(db, '(SELECT kept || \':\' || at FROM guild_keeper_cares WHERE character_id = ?) = ?', [characterId, `${care.kept}:${care.at}`])
      : assertion(db, 'NOT EXISTS (SELECT 1 FROM guild_keeper_cares WHERE character_id = ?)', [characterId]),
    ...helpDone(db, characterId, guildId, now, { left: { left: left.left - 1, at: left.at } }),
  ];
}

const hourAt = (ms) => new Intl.DateTimeFormat('pl-PL', { timeZone: content().quests.timeZone, hour: '2-digit', minute: '2-digit' }).format(new Date(ms));

// One help of a member, whatever it is: `turn` makes of what stands now the
// Opiekun after it with the statements of its own (`run` runs the batch, for
// goods out of the Skrzynia Konta) and the words told; `lately`: whether the member
// has helped in the last day. Counted anew while others tend it at the same moment.
async function help(context, turn) {
  requireKeeper();
  const { session, player, guild, db } = await requireMember(context, errors());
  const { now } = context;
  const id = player.row.id;
  for (let count = 1; ; count += 1) {
    const [at, care] = await Promise.all([standing(db, guild.id, now), careAsked(db, id, guild.id)]);
    const left = careLeft(care && { left: care.kept, at: care.at }, now, content());
    if (left.left < 1) throw new ApiError(409, 'tired', filled(errors().tired, { when: hourAt(left.next) }));
    if (eventNow(at.row, at.keeper, now)?.away) throw new ApiError(409, 'away', errors().away);
    const { keeper, statements = [], run = (list) => atomically(db, list, changed), text } = await turn({ ...at, player, worth: careWorth(at.row.active, content()), lately: helpedLately(care?.helped_at, now) });
    try {
      await run([...saved(db, at.row, keeper), ...helpTaken(db, id, guild.id, care, left, now), ...statements], changed);
    } catch (error) {
      if (error.code === 'changed' && count < TRIES) continue;
      throw error;
    }
    const after = await loadPlayer(db, session.userId, now);
    return json({ ...(await keeperView(db, after, guild, await standing(db, guild.id, now), now)), text, character: characterView(after, now) });
  }
}

// POST /api/guild/keeper/care { need }: a help on any need but its food, for what it takes.
export async function careForKeeper(context) {
  const { need: asked } = await readJson(context.request);
  return help(context, async ({ keeper, player, worth, lately }) => {
    const need = keeperNeeds(keeper.stage, content()).find((one) => one.id === asked && one.id !== 'food');
    if (!need) throw new ApiError(400, 'invalid_need', errors().noNeed);
    if (takesNoMore(keeper.needs[need.id], lately)) throw new ApiError(409, 'full', errors().full);
    const paid = await costPaid(context.env.DB, player, need.takes, context.now);
    if (!paid) throw new ApiError(409, 'no_goods', filled(errors().lacks, { amount: costView(need.takes, player.row, null).text }));
    return { keeper: tendKeeper(keeper, need.id, worth, content()), run: paid.run, statements: paid.statements, text: need.done };
  });
}

// The trainings of today by the members' ids (the state's `trainings`), and how many are
// left for one of them.
const dayOf = (now) => questPeriod('daily', now, content()).key;
const trainedToday = (keeper, now) => (keeper.trainings?.day === dayOf(now) ? keeper.trainings.by : {});
const trainingsLeft = (keeper, id, now) => Math.max(0, rules().skills.perDay - (trainedToday(keeper, now)[id] ?? 0));

// POST /api/guild/keeper/train { skill }: a training, once it has hatched: gold by the
// character's level and the goods the skill asks for, some a day for each member. What it
// has learnt it keeps for as long as it stays.
export async function trainForKeeper(context) {
  requireKeeper();
  const { skill: asked } = await readJson(context.request);
  const skill = rules().skills.list.find((one) => one.id === asked);
  if (!skill) throw new ApiError(400, 'invalid_skill', errors().noSkill);
  const { session, player, guild, db } = await requireMember(context, errors());
  const { now } = context;
  const { id, level } = player.row;
  const gold = rules().skills.goldPerLevel * level;
  for (let count = 1; ; count += 1) {
    const { row, keeper } = await standing(db, guild.id, now);
    if (keeper.stage === 'egg') throw new ApiError(409, 'unhatched', errors().eggSkill);
    if (eventNow(row, keeper, now)?.away) throw new ApiError(409, 'away', errors().away);
    if (trainingsLeft(keeper, id, now) < 1) throw new ApiError(409, 'tired', errors().trainedToday);
    const trained = trainKeeper(keeper, skill.id, careWorth(row.active, content()), content());
    if (!trained) throw new ApiError(409, 'full', errors().skillTop);
    if (player.row.gold < gold) throw new ApiError(409, 'not_enough', filled(errors().lacks, { amount: goldText(gold) }));
    const paid = await costPaid(db, player, skill.takes, now);
    if (!paid) throw new ApiError(409, 'not_enough', filled(errors().lacks, { amount: costView(skill.takes, player.row, null).text }));
    const by = trainedToday(keeper, now);
    const next = { ...trained, trainings: { day: dayOf(now), by: { ...by, [id]: (by[id] ?? 0) + 1 } } };
    try {
      await paid.run(
        [
          ...saved(db, row, next),
          assertion(db, '(SELECT gold FROM characters WHERE id = ?) >= ?', [id, gold]),
          db.prepare('UPDATE characters SET gold = gold - ? WHERE id = ?').bind(gold, id),
          ...paid.statements,
          ...helpDone(db, id, guild.id, now),
          ...featGains(db, id, { keeperTrainings: 1 }),
        ],
        changed,
      );
    } catch (error) {
      if (error.code === 'changed' && count < TRIES) continue;
      throw error;
    }
    const { level: risenTo } = keeperSkill(trained.skills[skill.id], content());
    const risen = risenTo > keeperSkill(keeper.skills?.[skill.id] ?? 0, content()).level;
    const after = await loadPlayer(db, session.userId, now);
    return json({ ...(await keeperView(db, after, guild, await standing(db, guild.id, now), now)), text: risen ? filled(words().skillRisen, { name: skill.name, level: risenTo }) : skill.done, character: characterView(after, now), ...paid.told });
  }
}

// POST /api/guild/keeper/feed { id }: a portion of a dish, a fish or a crop, the
// character's own first and then the Skrzynia Konta's (at-hand.js).
export async function feedGuildKeeper(context) {
  const { id } = await readJson(context.request);
  const food = typeof id === 'string' && Object.hasOwn(content().pantryById, id) ? content().pantryById[id] : null;
  if (!food) throw new ApiError(400, 'invalid_food', errors().noFood);
  return help(context, async ({ keeper, player, worth, lately }) => {
    if (keeper.stage === 'egg') throw new ApiError(409, 'invalid_need', errors().noNeed);
    if (takesNoMore(keeper.needs.food, lately)) throw new ApiError(409, 'full', errors().full);
    const count = portionOf(food);
    const hand = await goodsAtHand(context.env.DB, player, [{ kind: 'pantry', ids: [id], count }], context.now);
    if ((JSON.parse(hand.player.row[pantryColumn()] ?? '{}')[id] ?? 0) < count) throw new ApiError(409, 'no_goods', filled(errors().noGoods, { count }));
    const gone = takenOff(pantryColumn(), { [id]: count });
    const { taste, ...fed } = feedKeeper(keeper, { id, path: pathOf(food) }, worth, content());
    return {
      keeper: { ...fed, tasted: [...new Set([...(keeper.tasted ?? []), id])] },
      run: hand.run,
      statements: [
        assertion(context.env.DB, `(SELECT ${gone.enough} FROM characters WHERE id = ?)`, [...gone.enoughBinds, player.row.id]),
        context.env.DB.prepare(`UPDATE characters SET ${pantryColumn()} = ${gone.sql}, version = version + 1 WHERE id = ?`).bind(...gone.binds, player.row.id),
      ],
      text: words().fed[taste],
    };
  });
}

// --- Its adventures -------------------------------------------------------------

// The reward of the first to answer: gold by the character's level and Punkty
// Czasu.
function rewardOf(event, level) {
  const { goldPerLevel, timePoints } = rules().events.rewards[event.reward];
  return { gold: goldPerLevel * level, timePoints };
}
const rewardText = ({ gold, timePoints }) => filled(words().reward, { amounts: amountsText([goldText(gold), filled(words().timePointsAmount, { count: timePoints })]) });

// The adventure answered by a character of the guild: its need grows and the
// reward is the character's, if nobody was faster. The words told, or null.
async function answered(db, { row, keeper }, event, player, now) {
  const reward = rewardOf(event, player.row.level);
  const need = keeperNeeds(keeper.stage, content()).some((one) => one.id === event.need) ? event.need : null;
  await atomically(
    db,
    [
      ...saved(db, row, need ? tendKeeper(keeper, need, event.gives, content()) : keeper, { eventDone: event.slot }),
      db.prepare('UPDATE characters SET gold = gold + ?, time_points = time_points + ?, version = version + 1 WHERE id = ?').bind(reward.gold, reward.timePoints, player.row.id),
    ],
    () => new ApiError(409, 'too_late', errors().noEvent),
  );
  return `${filled(event.done, { name: nameOf(row, keeper) })} ${rewardText(reward)}`;
}

// POST /api/guild/keeper/event: the first to answer has the reward. A runaway
// is found by who comes back from an exploration (keeperFound).
export async function answerKeeper(context) {
  requireKeeper();
  const { session, player, guild, db } = await requireMember(context, errors());
  const { now } = context;
  const at = await standing(db, guild.id, now);
  const event = eventNow(at.row, at.keeper, now);
  if (!event || event.away) throw new ApiError(409, 'too_late', errors().noEvent);
  const text = await answered(db, at, event, player, now);
  const after = await loadPlayer(db, session.userId, now);
  return json({ ...(await keeperView(db, after, guild, await standing(db, guild.id, now), now)), text, character: characterView(after, now) });
}

// A character back from an exploration brings the Opiekun of its guild back, if
// it has run away: the words for the report, or null.
export async function keeperFound(db, player, now) {
  if (!guildKeeperOn()) return null;
  const member = await db.prepare('SELECT m.guild_id FROM guild_members m JOIN guild_keepers k ON k.guild_id = m.guild_id WHERE m.character_id = ?').bind(player.row.id).first();
  if (!member) return null;
  const at = await standing(db, member.guild_id, now);
  const event = eventNow(at.row, at.keeper, now);
  if (!event?.away) return null;
  return answered(db, at, event, player, now).catch((error) => (error.code === 'too_late' ? null : Promise.reject(error)));
}

// --- Its week ---------------------------------------------------------------------

// POST /api/guild/keeper/duel: a duel for the guild's Opiekun, with its playback.
export async function fightForKeeper(context) {
  requireKeeper();
  const { session, player, guild, db } = await requireMember(context, errors());
  const { now } = context;
  const duel = await duelForKeeper(db, player.row, guild.id, now);
  const after = await loadPlayer(db, session.userId, now);
  return json({ ...(await keeperView(db, after, guild, await standing(db, guild.id, now), now)), duel, text: duel.text });
}

// GET /api/guild/keeper/fight: the guild's last Sunday's fight to watch.
export async function getKeeperFight(context) {
  requireKeeper();
  const { guild, db } = await requireMember(context, errors());
  const fight = await lastKeeperFight(db, guild.id);
  if (!fight) throw new ApiError(404, 'no_fight', errors().noFight);
  return json({ fight });
}

// POST /api/guild/keeper/chest: the oldest waiting Skrzynia Opiekuna opened. It is
// the character's, wherever it is a member now.
export async function openChestOfKeeper(context) {
  requireKeeper();
  const { session, player, guild, db } = await guildPlayer(context, errors());
  const { now } = context;
  const reward = await openKeeperChest(db, player.row, now);
  if (!reward) throw new ApiError(409, 'no_chest', errors().noChest);
  const text = filled(words().chestHeld, {
    amounts: amountsText([goldText(reward.gold), filled(words().timePointsAmount, { count: reward.timePoints }), filled(words().systemPointsAmount, { count: reward.systemPoints })]),
  });
  const after = await loadPlayer(db, session.userId, now);
  const view = guild ? await keeperView(db, after, guild, await standing(db, guild.id, now), now) : { guild: null };
  return json({ ...view, reward, text, character: characterView(after, now) });
}

// GET /api/guild/keeper/night: the guild's last Nocna straż to watch.
export async function getKeeperNight(context) {
  requireKeeper();
  const { guild, db } = await requireMember(context, errors());
  const night = await lastKeeperNight(db, guild.id);
  if (!night) throw new ApiError(404, 'no_night', errors().noNight);
  return json({ night });
}

// POST /api/guild/keeper/loot: the loot of every night waiting for the character, its own
// wherever it is a member now.
export async function takeLootOfKeeper(context) {
  requireKeeper();
  const { session, player, guild, db } = await guildPlayer(context, errors());
  const { now } = context;
  const loot = await takeKeeperLoot(db, player.row, now);
  if (!loot) throw new ApiError(409, 'no_loot', errors().noLoot);
  const text = filled(words().nightHeld, { amounts: amountsText([goldText(loot.gold), filled(words().timePointsAmount, { count: loot.timePoints }), loot.materials, loot.goods]) });
  const after = await loadPlayer(db, session.userId, now);
  const view = guild ? await keeperView(db, after, guild, await standing(db, guild.id, now), now) : { guild: null };
  return json({ ...view, text, character: characterView(after, now) });
}

// --- The next generation ------------------------------------------------------------

// POST /api/guild/keeper/next: one who decides lets the ancient Opiekun go. A new
// egg lies in the nest, of a kind the guild has not raised and with half of the levels the old
// one has learnt (skillsPassed), and the old one guards the gród till the young one is grown
// (settle).
export async function letKeeperGo(context) {
  requireKeeper();
  const { player, guild, db } = await requireMember(context, errors());
  const { now } = context;
  requireRight(guild, 'keeper', now, () => new ApiError(403, 'not_leader', errors().leaderGoes));
  const { row, keeper } = await standing(db, guild.id, now);
  if (keeper.stage !== LAST() || row.old || keeper.rageAt !== null) throw new ApiError(409, 'not_old', errors().notOld);
  const { kind, stage, path, skills, growth } = keeper;
  const old = JSON.stringify({ kind, name: row.name, stage, path, skills, growth });
  const egg = { ...(await eggFor(db, guild.id, now, row)), skills: skillsPassed(skills, content()) };
  await atomically(
    db,
    [
      ...stillDecides(db, player, guild, now),
      ...saved(db, row, egg, { name: null, eventDone: null, told: row.told, old }),
      chronicle(db, guild.id, 'keeperLetGo', { beast: kind, ...(row.name && { name: row.name }) }, now, { once: `keeper:${keeper.seed}:next` }),
    ],
    changed,
  );
  return json({ ...(await keeperView(db, player, guild, await standing(db, guild.id, now), now)), text: words().nextDone });
}

// --- Its gear --------------------------------------------------------------------------

// An amount given: a whole number from 0 up; none is 0.
function amountOf(value) {
  if (value === undefined || value === null) return 0;
  if (!Number.isInteger(value) || value < 0) throw new ApiError(400, 'invalid_amount', errors().invalidAmount);
  return value;
}

// POST /api/guild/keeper/gear { id, gold, resource }: what a member gives for the next rank
// of a piece, gold of its own and the piece's resource with what lies in the Skrzynia Konta,
// no more than the rank still takes. With the last of it the piece has the rank at once.
export async function giveForGear(context) {
  requireKeeper();
  const { session, player, guild, db } = await requireMember(context, errors());
  const { now } = context;
  const body = await readJson(context.request);
  const piece = rules().gear.list.find((one) => one.id === body.id);
  if (!piece) throw new ApiError(400, 'invalid_piece', errors().noPiece);
  const gives = { gold: amountOf(body.gold), resource: amountOf(body.resource) };
  if (gives.gold + gives.resource === 0) throw new ApiError(400, 'nothing', errors().nothing);
  const { row } = await standing(db, guild.id, now);
  const own = gearOf(row);
  const { rank = 0, gold = 0, resource = 0 } = own[piece.id] ?? {};
  const cost = gearCost(rank, content());
  if (!cost) throw new ApiError(409, 'top', errors().gearTop);
  const room = { gold: cost.gold - gold, resource: cost.resource - resource };
  const { genitive } = content().resourcesById[piece.resource];
  const text = { gold: goldText, resource: (count) => count > 0 && filled(words().resourceAmount, { count: numberText(count), genitive }) };
  for (const kind of ['gold', 'resource']) {
    if (gives[kind] > room[kind]) throw new ApiError(409, 'too_much', room[kind] > 0 ? filled(errors().tooMuch, { amount: text[kind](room[kind]) }) : errors().enough);
  }
  const hand = await goodsAtHand(db, player, gives.resource > 0 ? [{ kind: 'resource', ids: [piece.resource], count: gives.resource }] : [], now);
  const held = { gold: hand.player.row.gold, resource: JSON.parse(hand.player.row.resources ?? '{}')[piece.resource] ?? 0 };
  for (const kind of ['gold', 'resource']) {
    if (gives[kind] > held[kind]) throw new ApiError(409, 'not_enough', filled(errors().notEnough, { amount: text[kind](held[kind]) || '0' }));
  }
  const whole = gives.gold === room.gold && gives.resource === room.resource;
  // A payment that is large enough is a help too, and the first of the member's that day is
  // counted: whose have been is kept with the gear (`helped`).
  const { id } = player.row;
  const least = gearHelp(player.row.level, content());
  const helps = gives.gold >= least.gold || gives.resource >= least.resource;
  const today = own.helped?.day === dayOf(now) ? own.helped.by : [];
  const counted = helps && !today.includes(id) ? 1 : 0;
  const next = {
    ...own,
    ...(counted && { helped: { day: dayOf(now), by: [...today, id] } }),
    [piece.id]: whole ? { rank: rank + 1 } : { rank, gold: gold + gives.gold, resource: resource + gives.resource },
  };
  const at = `$."${piece.resource}"`;
  await hand.run(
    [
      assertion(db, '(SELECT version FROM guild_keepers WHERE guild_id = ?) = ?', [guild.id, row.version]),
      assertion(db, 'EXISTS (SELECT 1 FROM characters WHERE id = ? AND gold >= ? AND COALESCE(json_extract(resources, ?), 0) >= ?)', [player.row.id, gives.gold, at, gives.resource]),
      db.prepare('UPDATE guild_keepers SET gear = ?, version = version + 1 WHERE guild_id = ?').bind(JSON.stringify(next), guild.id),
      db
        .prepare('UPDATE characters SET gold = gold - ?, resources = json_set(resources, ?, COALESCE(json_extract(resources, ?), 0) - ?), version = version + 1 WHERE id = ?')
        .bind(gives.gold, at, at, gives.resource, id),
      ...(helps ? helpDone(db, id, guild.id, now, { counted }) : []),
      ...(whole ? [chronicle(db, guild.id, 'keeperGear', { gear: piece.id, rank: rank + 1 }, now, { characterId: player.row.id, once: `gear:${piece.id}:${rank + 1}` })] : []),
    ],
    changed,
  );
  const after = await loadPlayer(db, session.userId, now);
  const said = whole ? filled(words().gearRisen, { name: piece.name, rank: rank + 1 }) : filled(words().gearGiven, { amounts: amountsText([text.gold(gives.gold), text.resource(gives.resource)]) });
  return json({ ...(await keeperView(db, after, guild, await standing(db, guild.id, now), now)), text: said, character: characterView(after, now), ...hand.told });
}

// --- Its name ---------------------------------------------------------------------

// POST /api/guild/keeper/name { name }: one who decides names the hatched
// Opiekun, by the rules of the characters' names (names.js).
export async function nameGuildKeeper(context) {
  requireKeeper();
  const { player, guild, db } = await requireMember(context, errors());
  const { now } = context;
  requireRight(guild, 'keeper', now, () => new ApiError(403, 'not_leader', errors().notLeader));
  const { name: asked } = await readJson(context.request);
  const name = checkedName(asked, words().naming);
  const at = await standing(db, guild.id, now);
  if (at.keeper.stage === 'egg') throw new ApiError(409, 'unhatched', errors().unhatched);
  await atomically(db, [...stillDecides(db, player, guild, now), ...saved(db, at.row, at.keeper, { name })], changed);
  return json({ ...(await keeperView(db, player, guild, await standing(db, guild.id, now), now)), text: filled(words().named, { name }) });
}
